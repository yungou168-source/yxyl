package com.chat.wkrtc

import android.content.Context
import android.media.AudioManager
import android.view.View
import com.chat.base.config.WKConfig
import com.chat.base.endpoint.EndpointManager
import com.chat.base.endpoint.EndpointSID
import com.chat.base.net.RetrofitUtils
import com.chat.base.utils.DebugLogUtils
import com.chat.base.utils.WKLogUtils
import com.xinbida.wukongim.WKIM
import com.xinbida.wukongim.entity.WKChannelType
import com.xinbida.wukongim.entity.WKCMD
import io.livekit.android.ConnectOptions
import io.livekit.android.LiveKit
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.Room
import io.livekit.android.room.track.LocalVideoTrack
import io.livekit.android.room.track.RemoteVideoTrack
import io.livekit.android.room.track.Track
import io.reactivex.rxjava3.android.schedulers.AndroidSchedulers
import io.reactivex.rxjava3.disposables.CompositeDisposable
import io.reactivex.rxjava3.schedulers.Schedulers
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import livekit.org.webrtc.VideoSink
import org.json.JSONObject

/**
 * WuKongIM RTC 引擎封装
 * 使用 WuKongIM CMD 信令机制进行呼叫信令交换
 * 使用 LiveKit 进行音视频媒体传输
 *
 * 信令流程:
 * 1. 发起方 -> IM消息(type=99, content带action) -> 服务器 -> 接收方
 * 2. 接收方 -> IM消息(type=99, content带action) -> 服务器 -> 发起方
 *
 * 支持呼叫状态:
 * - call_invite   : 发起呼叫邀请
 * - call_accept   : 对方接受呼叫
 * - call_reject   : 对方拒绝呼叫
 * - call_cancel   : 发起方取消呼叫
 * - call_hangup   : 任意方挂断
 */
object WKRTCEngine {

    private const val TAG = "WKRTCEngine"

    // 信令动作类型
    const val ACTION_CALL_INVITE = "call_invite"
    const val ACTION_CALL_ACCEPT = "call_accept"
    const val ACTION_CALL_REJECT = "call_reject"
    const val ACTION_CALL_CANCEL = "call_cancel"
    const val ACTION_CALL_HANGUP = "call_hangup"

    private var isInitialized = false
    private var audioManager: AudioManager? = null
    private var currentContext: Context? = null
    private var rtcCallback: RTCCallback? = null
    private var syncStartTime: Long = 0L

    // LiveKit 相关
    private var livekitRoom: Room? = null
    private var localVideoTrack: LocalVideoTrack? = null
    private var pendingLocalVideoView: View? = null
    private var pendingRemoteVideoViews: MutableMap<String, View> = mutableMapOf()
    private var currentCameraPosition: io.livekit.android.room.track.CameraPosition = io.livekit.android.room.track.CameraPosition.FRONT

    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private val compositeDisposable = CompositeDisposable()

    fun init(context: Context, appId: String, token: String) {
        if (isInitialized) {
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [init] already initialized, skip ===")
            return
        }
        currentContext = context.applicationContext
        audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        isInitialized = true
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [init] WKRTCEngine initialized with appId=$appId ===")
        registerSignalingListener()
    }

    fun destroy() {
        if (!isInitialized) return
        isInitialized = false
        disconnectLiveKit()
        unregisterSignalingListener()
        currentContext = null
        WKLogUtils.d(TAG, "WKRTCEngine destroyed")
    }

    private fun registerSignalingListener() {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [registerSignalingListener] START ===")
        syncStartTime = System.currentTimeMillis()
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [registerSignalingListener] syncStartTime=$syncStartTime ===")
        WKIM.getInstance().cmdManager.addCmdListener(TAG) { cmd: WKCMD? ->
            try {
                if (cmd == null || cmd.paramJsonObject == null) return@addCmdListener
                val paramJson = cmd.paramJsonObject!!
                val action = paramJson.optString("action")
                if (action.isNullOrEmpty()) return@addCmdListener

                val roomId = paramJson.optString("room_id") ?: return@addCmdListener
                val callerUid = paramJson.optString("caller") ?: ""
                val callerName = paramJson.optString("caller_name", callerUid)
                val callType = paramJson.optInt("call_type", 0)
                val channelId = paramJson.optString("channel_id", "")
                val channelType = paramJson.optInt("channel_type", 0).toByte()
                val myUid = WKConfig.getInstance().uid ?: return@addCmdListener

                DebugLogUtils.logRTC(TAG, "RTC DIAG [signaling] action=$action roomId=$roomId from=$callerUid")

                when (action) {
                    ACTION_CALL_INVITE -> {
                        // 过滤自己发送的 echo（服务器转发时会包含自己的消息）
                        if (callerUid == myUid) {
                            DebugLogUtils.logRTC(TAG, "RTC DIAG [signaling] SKIP echo from self")
                            return@addCmdListener
                        }
                        rtcCallback?.onIncomingCall(
                            roomId = roomId,
                            fromUid = callerUid,
                            fromName = callerName,
                            callType = callType,
                            channelId = channelId,
                            channelType = channelType
                        )
                    }
                    ACTION_CALL_ACCEPT -> {
                        if (roomId.startsWith(myUid)) {
                            DebugLogUtils.logRTC(TAG, "RTC DIAG [signaling] CALL_ACCEPT matched, triggering...")
                            rtcCallback?.onCallAccepted(roomId)
                        }
                    }
                    ACTION_CALL_REJECT -> {
                        if (roomId.startsWith(myUid)) {
                            DebugLogUtils.logRTC(TAG, "RTC DIAG [signaling] CALL_REJECT matched, triggering...")
                            rtcCallback?.onCallRejected(roomId)
                        }
                    }
                    ACTION_CALL_CANCEL, ACTION_CALL_HANGUP -> {
                        DebugLogUtils.logRTC(TAG, "RTC DIAG [signaling] remote hangup/cancel roomId=$roomId")
                        rtcCallback?.onRemoteHangup(roomId)
                    }
                }
            } catch (e: Exception) {
                WKLogUtils.e(TAG, "handleSignalingMessage error: ${e.message}")
            }
        }
    }

    private fun unregisterSignalingListener() {
        WKIM.getInstance().cmdManager.removeCmdListener(TAG)
    }

    private fun sendSignal(roomId: String, action: String, calleeUid: String, callType: Int = 0, channelId: String = "", channelType: Byte = WKChannelType.PERSONAL) {
        val myUid = WKConfig.getInstance().uid ?: return
        val myName = WKConfig.getInstance().userInfo?.name ?: myUid
        val json = JSONObject().apply {
            put("action", action)
            put("room_id", roomId)
            put("caller", myUid)
            put("caller_name", myName)
            put("call_type", callType)
            put("channel_id", channelId)
            put("channel_type", channelType.toInt())
            put("callee", calleeUid)
        }
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [sendSignal] >>> sending action=$action calleeUid=$calleeUid myUid=$myUid roomId=$roomId ===")
        EndpointManager.getInstance().invoke(EndpointSID.sendRtcSignal, json)
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [sendSignal] <<< invoke completed ===")
    }

    fun startP2PCall(roomId: String, calleeUid: String, callType: Int) {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [startP2PCall] ENTER roomId=$roomId calleeUid=$calleeUid callType=$callType ===")
        sendSignal(roomId = roomId, action = ACTION_CALL_INVITE, calleeUid = calleeUid, callType = callType)
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [startP2PCall] EXIT — signal sent, waiting for accept ===")
    }

    fun startGroupCall(roomId: String, participantIds: List<String>, callType: Int) {
        DebugLogUtils.logRTC(TAG, "startGroupCall roomId=$roomId participants=$participantIds callType=$callType")
        for (uid in participantIds) {
            sendSignal(roomId = roomId, action = ACTION_CALL_INVITE, calleeUid = uid, callType = callType)
        }
    }

    fun accept(roomId: String) {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [accept] roomId=$roomId ===")
        val callerUid = roomId.substringBefore("_")
        sendSignal(roomId = roomId, action = ACTION_CALL_ACCEPT, calleeUid = callerUid)
    }

    fun reject(roomId: String) {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [reject] roomId=$roomId ===")
        val callerUid = roomId.substringBefore("_")
        sendSignal(roomId = roomId, action = ACTION_CALL_REJECT, calleeUid = callerUid)
    }

    fun hangup(roomId: String) {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [hangup] roomId=$roomId ===")
        val myUid = WKConfig.getInstance().uid ?: return
        val calleeUid = roomId.replace("${myUid}_", "").replace("_${myUid}", "")
        if (calleeUid.isNotEmpty() && calleeUid != myUid) {
            sendSignal(roomId = roomId, action = ACTION_CALL_HANGUP, calleeUid = calleeUid)
        }
    }

    fun cancel(roomId: String) {
        DebugLogUtils.logRTC(TAG, "cancel roomId=$roomId")
        val calleeUid = roomId.substringAfter("_", "")
        if (calleeUid.isNotEmpty()) {
            sendSignal(roomId = roomId, action = ACTION_CALL_CANCEL, calleeUid = calleeUid)
        }
    }

    /**
     * 设置音频模式（免提/听筒切换）
     * @param enableSpeaker true=免提(扬声器), false=听筒
     */
    private fun setAudioMode(enableSpeaker: Boolean) {
        try {
            audioManager?.let { am ->
                if (enableSpeaker) {
                    am.mode = AudioManager.MODE_NORMAL
                    am.isSpeakerphoneOn = true
                    WKLogUtils.d(TAG, "setAudioMode: speaker ON, mode=NORMAL")
                } else {
                    am.mode = AudioManager.MODE_IN_COMMUNICATION
                    am.isSpeakerphoneOn = false
                    WKLogUtils.d(TAG, "setAudioMode: speaker OFF, mode=IN_COMMUNICATION")
                }
            }
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "setAudioMode error: ${e.message}")
        }
    }

    fun setEnableSpeakerphone(enabled: Boolean) {
        WKLogUtils.d(TAG, "setEnableSpeakerphone enabled=$enabled")
        setAudioMode(enabled)
    }

    fun muteLocalAudio(muted: Boolean) {
        WKLogUtils.d(TAG, "muteLocalAudio muted=$muted")
        try {
            audioManager?.let { am -> am.isMicrophoneMute = muted }
            livekitRoom?.localParticipant?.let { participant ->
                scope.launch { participant.setMicrophoneEnabled(!muted) }
            }
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "muteLocalAudio error: ${e.message}")
        }
    }

    fun switchCamera(cameraId: Int = 1) {
        WKLogUtils.d(TAG, "switchCamera cameraId=$cameraId")
        try {
            val newPosition = if (cameraId == 0) io.livekit.android.room.track.CameraPosition.BACK else io.livekit.android.room.track.CameraPosition.FRONT
            localVideoTrack?.switchCamera()
            currentCameraPosition = newPosition
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "switchCamera error: ${e.message}")
        }
    }

    fun enableLocalVideo(enabled: Boolean) {
        WKLogUtils.d(TAG, "enableLocalVideo enabled=$enabled")
        try {
            livekitRoom?.localParticipant?.let { participant ->
                scope.launch { participant.setCameraEnabled(enabled) }
            }
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "enableLocalVideo error: ${e.message}")
        }
    }

    private fun attachLocalVideoView(view: View, track: LocalVideoTrack) {
        val sink = view as VideoSink
        track.addRenderer(sink)
    }

    private fun attachRemoteVideoView(view: View, track: RemoteVideoTrack) {
        val sink = view as VideoSink
        track.addRenderer(sink)
    }

    fun setLocalVideoView(view: View) {
        WKLogUtils.d(TAG, "setLocalVideoView")
        try {
            if (localVideoTrack != null) {
                attachLocalVideoView(view, localVideoTrack!!)
            } else {
                pendingLocalVideoView = view
                livekitRoom?.localParticipant?.let { participant ->
                    scope.launch {
                        try {
                            val track = participant.createVideoTrack()
                            localVideoTrack = track
                            track.startCapture()
                            participant.publishVideoTrack(track)
                            pendingLocalVideoView?.let { attachLocalVideoView(it, track) }
                            pendingLocalVideoView = null
                        } catch (e: Exception) {
                            WKLogUtils.e(TAG, "createVideoTrack error: ${e.message}")
                        }
                    }
                }
            }
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "setLocalVideoView error: ${e.message}")
        }
    }

    fun setRemoteVideoView(uid: String, view: View) {
        WKLogUtils.d(TAG, "setRemoteVideoView uid=$uid")
        try {
            livekitRoom?.remoteParticipants?.forEach { (_, participant) ->
                if (participant.identity?.value == uid) {
                    val camPub = participant.getTrackPublication(Track.Source.CAMERA)
                    (camPub?.track as? RemoteVideoTrack)?.let { attachRemoteVideoView(view, it) }
                }
            }
            pendingRemoteVideoViews[uid] = view
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "setRemoteVideoView error: ${e.message}")
        }
    }

    fun connectLiveKit(wsUrl: String, token: String, roomName: String, isVideo: Boolean) {
        WKLogUtils.d(TAG, "connectLiveKit wsUrl=$wsUrl roomName=$roomName isVideo=$isVideo")
        try {
            currentContext?.let {
                // 🔧 关键修复：设置音频模式（免提/听筒）
                audioManager?.let { am ->
                    am.mode = AudioManager.MODE_IN_COMMUNICATION
                    am.isMicrophoneMute = false
                    am.isSpeakerphoneOn = false
                    WKLogUtils.d(TAG, "connectLiveKit: audio mode=IN_COMMUNICATION, speaker=OFF")
                }
                livekitRoom = LiveKit.create(it)
                setupLiveKitEventCollector()
                // 连接 LiveKit，启用音频轨道
                val connectOptions = io.livekit.android.ConnectOptions(
                    autoSubscribe = true,
                    audio = true,
                    video = isVideo  // 视频通话时启用视频轨道
                )
                scope.launch {
                    try {
                        livekitRoom?.connect(wsUrl, token, connectOptions)
                    } catch (e: Exception) {
                        WKLogUtils.e(TAG, "connectLiveKit error: ${e.message}")
                        rtcCallback?.onError(-1, "连接LiveKit失败: ${e.message}")
                    }
                }
            }
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "connectLiveKit error: ${e.message}")
            rtcCallback?.onError(-1, "连接LiveKit失败: ${e.message}")
        }
    }

    /**
     * 从服务器获取 LiveKit Token 并自动连接
     * 这是拨通后听到彼此声音的关键步骤
     */
    fun fetchTokenAndConnect(roomId: String, isVideo: Boolean) {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [fetchTokenAndConnect] ENTER roomId=$roomId isVideo=$isVideo ===")
        val myUid = WKConfig.getInstance().uid ?: run {
            DebugLogUtils.logRTC(TAG, "!!! fetchTokenAndConnect: myUid is null !!!")
            return
        }
        val myName = WKConfig.getInstance().userInfo?.name ?: myUid
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [fetchTokenAndConnect] myUid=$myUid myName=$myName ===")

        val disposable = RetrofitUtils.getInstance()
            .createService(RtcService::class.java)
            .getRtcToken(roomId, myUid, myName)
            .subscribeOn(Schedulers.io())
            .observeOn(AndroidSchedulers.mainThread())
            .subscribe({ response ->
                DebugLogUtils.logRTC(TAG, "=== RTC DIAG [fetchTokenAndConnect] token fetched: ws_url=${response.ws_url} ===")
                val token = response.token
                val wsUrl = response.ws_url
                if (!token.isNullOrEmpty() && !wsUrl.isNullOrEmpty()) {
                    connectLiveKit(wsUrl, token, roomId, isVideo)
                } else {
                    WKLogUtils.e(TAG, "fetchTokenAndConnect: token or wsUrl is empty!")
                    rtcCallback?.onError(-2, "获取通话凭证失败")
                }
            }, { error ->
                WKLogUtils.e(TAG, "fetchTokenAndConnect error: ${error.message}")
                rtcCallback?.onError(-2, "获取通话凭证失败: ${error.message}")
            })
        compositeDisposable.add(disposable)
    }

    fun disconnectLiveKit() {
        WKLogUtils.d(TAG, "disconnectLiveKit")
        try {
            localVideoTrack?.let { track ->
                livekitRoom?.localParticipant?.unpublishTrack(track)
                track.stop()
            }
            localVideoTrack = null
            livekitRoom?.disconnect()
            livekitRoom = null
            pendingLocalVideoView = null
            pendingRemoteVideoViews.clear()
            // 断开时重置音频模式
            try {
                audioManager?.let { am ->
                    am.mode = AudioManager.MODE_NORMAL
                    am.isSpeakerphoneOn = false
                    WKLogUtils.d(TAG, "disconnectLiveKit: audio mode reset to NORMAL")
                }
            } catch (e: Exception) {
                WKLogUtils.e(TAG, "disconnectLiveKit: failed to reset audio mode: ${e.message}")
            }
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "disconnectLiveKit error: ${e.message}")
        }
    }

    fun getLiveKitRoom(): Room? = livekitRoom

    private fun setupLiveKitEventCollector(isVideo: Boolean = false) {
        livekitRoom?.let { room ->
            scope.launch {
                room.events.collect { event ->
                    when (event) {
                        is RoomEvent.Connected -> {
                            WKLogUtils.d(TAG, "LiveKit connected")
                            rtcCallback?.onConnected()
                            localVideoTrack?.let { track ->
                                room.localParticipant.let { participant ->
                                    launch { participant.publishVideoTrack(track) }
                                }
                            }
                        }
                        is RoomEvent.Disconnected -> {
                            WKLogUtils.d(TAG, "LiveKit disconnected")
                            rtcCallback?.onDisconnected()
                        }
                        is RoomEvent.ParticipantConnected -> {
                            val identity = event.participant.identity?.value ?: return@collect
                            WKLogUtils.d(TAG, "Participant joined: $identity")
                            rtcCallback?.onRemoteUserJoined(identity, event.participant.name ?: identity)
                            pendingRemoteVideoViews.remove(identity)?.let { view ->
                                val camPub = event.participant.getTrackPublication(Track.Source.CAMERA)
                                (camPub?.track as? RemoteVideoTrack)?.let { attachRemoteVideoView(view, it) }
                            }
                        }
                        is RoomEvent.ParticipantDisconnected -> {
                            val identity = event.participant.identity?.value ?: return@collect
                            WKLogUtils.d(TAG, "Participant left: $identity")
                            rtcCallback?.onRemoteUserLeft(identity)
                        }
                        is RoomEvent.FailedToConnect -> {
                            WKLogUtils.e(TAG, "LiveKit failed to connect: ${event.error?.message}")
                            rtcCallback?.onError(-1, "连接LiveKit失败: ${event.error?.message}")
                        }
                        else -> {}
                    }
                }
            }
        }
    }

    interface RTCCallback {
        fun onConnected()
        fun onDisconnected()
        fun onRemoteUserJoined(uid: String, name: String)
        fun onRemoteUserLeft(uid: String)
        fun onError(code: Int, message: String)
        fun onIncomingCall(roomId: String, fromUid: String, fromName: String, callType: Int, channelId: String, channelType: Byte)
        fun onCallAccepted(roomId: String)
        fun onCallRejected(roomId: String)
        fun onRemoteHangup(roomId: String)
    }

    fun setCallback(callback: RTCCallback?) {
        rtcCallback = callback
    }

    fun getSyncStartTime(): Long = syncStartTime
}
