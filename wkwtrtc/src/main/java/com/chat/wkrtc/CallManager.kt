package com.chat.wkrtc

import android.app.Activity
import android.content.Context
import android.media.AudioManager
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.LayoutInflater
import android.view.TextureView
import android.view.View
import android.widget.FrameLayout
import com.chat.base.config.WKConfig
import com.chat.base.endpoint.EndpointManager
import com.chat.base.msg.IConversationContext
import com.chat.base.entity.CallInfo
import com.chat.base.entity.CallParticipant
import com.chat.base.endpoint.entity.CreateVideoCallMenu
import com.chat.base.utils.DebugLogUtils
import com.chat.base.utils.WKLogUtils
import com.chat.wkrtc.databinding.WkLayoutCallingParticipantsBinding
import com.chat.wkrtc.service.CallForegroundService
import com.xinbida.wukongim.entity.WKChannelType

/**
 * 通话状态管理器
 * 管理当前通话状态、来电、去电、通话界面
 */
object CallManager {

    private const val TAG = "CallManager"

    // ===== 通话状态 =====
    enum class CallState {
        IDLE,           // 空闲
        CALLING_OUT,    // 正在呼出
        CALLING_IN,     // 来电响铃中
        CONNECTED,      // 已接通
        CONNECTING,     // 连接中
    }

    // ===== 当前通话信息 =====
    data class CurrentCall(
        var roomName: String = "",
        var callType: Int = 0,        // 0=语音, 1=视频
        var callState: CallState = CallState.IDLE,
        var participants: MutableList<CallParticipant> = mutableListOf(),
        var remoteUid: String = "",    // 对端用户ID（单聊）
        var remoteName: String = "",   // 对端用户名
        var channelId: String = "",     // 频道ID
        var channelType: Byte = 0,     // 频道类型
        var isGroup: Boolean = false,  // 是否群聊
        var isSpeakerOn: Boolean = false,
        var isMuted: Boolean = false,
        var isCameraOn: Boolean = true,
    )

    var currentCall: CurrentCall? = null
        private set

    val isInCall: Boolean
        get() = currentCall != null && currentCall?.callState != CallState.IDLE

    // ===== 音频/振动管理 =====
    private var audioManager: AudioManager? = null
    private var ringtone: android.media.Ringtone? = null
    private var vibrator: Vibrator? = null
    private var appContext: Context? = null

    // ===== 前台服务引用计数（防抖） =====
    private val fgRefCount = java.util.concurrent.atomic.AtomicInteger(0)
    private val fgStopHandler = Handler(Looper.getMainLooper())
    private val fgStopRunnable = Runnable {
        if (fgRefCount.decrementAndGet() <= 0 && appContext != null) {
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [fgDebouncedStop] executing deferred stop ===")
            CallForegroundService.stop(appContext!!)
        }
    }
    private val FG_STOP_DELAY_MS = 500L

    // ===== 来电超时处理 =====
    private val timeoutHandler = Handler(Looper.getMainLooper())
    private val timeoutRunnable = Runnable {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [CallManager] Call timeout! No response.")
        stopRingtone()
        stopVibration()
        currentCall?.let {
            it.callState = CallState.IDLE
            notifyStateChanged()
            WKRTCEngine.hangup(it.roomName)
        }
        WKRTCEngine.disconnectLiveKit()
        currentCall = null
        stopForegroundService()
    }
    private val CALL_TIMEOUT_MS = 60000L

    // ===== 回调接口 =====
    interface CallEventListener {
        fun onCallStateChanged(state: CallState)
        fun onRemoteUserJoined(uid: String, name: String)
        fun onRemoteUserLeft(uid: String)
        fun onError(message: String)
    }

    private var listener: CallEventListener? = null

    fun setListener(l: CallEventListener?) {
        listener = l
    }

    // ============================================================
    // 公开 API
    // ============================================================

    /**
     * 初始化引擎（在 Application 中自动调用）
     */
    fun init(context: Context) {
        appContext = context.applicationContext
        audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        WKRTCEngine.setCallback(rtcCallback)
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [CallManager.init] callback registered ===")
    }

    /**
     * 构建通话房间ID
     * 格式: caller_callee（按UID字符串排序，确保双方生成相同ID）
     */
    fun buildRoomId(uid1: String, uid2: String): String {
        return if (uid1.compareTo(uid2) < 0) "${uid1}_${uid2}" else "${uid2}_${uid1}"
    }

    /**
     * 发起 P2P 通话（由 ChatActivity 调用）
     */
    fun startP2PCall(
        context: IConversationContext,
        callType: Int
    ) {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [CallManager.startP2PCall] ENTER callType=$callType ===")
        val channel = context.getChatChannelInfo()
        if (channel == null) {
            DebugLogUtils.logRTC(TAG, "!!! RTC DIAG [startP2PCall] FAIL: channel is null !!!")
            return
        }

        val myUid = WKConfig.getInstance().uid ?: run {
            DebugLogUtils.logRTC(TAG, "!!! startP2PCall: myUid is null !!!")
            return
        }
        val remoteUid = channel.channelID
        val roomName = buildRoomId(myUid, remoteUid)
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [startP2PCall] myUid=$myUid remoteUid=$remoteUid roomName=$roomName ===")

        currentCall = CurrentCall(
            roomName = roomName,
            callType = callType,
            callState = CallState.CALLING_OUT,
            remoteUid = remoteUid,
            remoteName = channel.channelName,
            channelId = channel.channelID,
            channelType = channel.channelType,
            isGroup = false,
        )
        notifyStateChanged()
        startCallActivity(context.getChatActivity(), false)
        startForegroundService()

        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [startP2PCall] calling WKRTCEngine.startP2PCall... ===")
        WKRTCEngine.startP2PCall(roomName, remoteUid, callType)
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [startP2PCall] EXIT ===")

        // 来电/去电超时处理（30秒无响应自动挂断）
        timeoutHandler.removeCallbacks(timeoutRunnable)
        timeoutHandler.postDelayed(timeoutRunnable, CALL_TIMEOUT_MS)
    }

    /**
     * 发起群组通话（由 ChooseVideoCallMembersActivity 调用）
     */
    fun startGroupCall(menu: CreateVideoCallMenu) {
        val participants = menu.WKChannels.map {
            CallParticipant().apply {
                uid = it.channelID
                name = it.channelName
            }
        }
        val myUid = WKConfig.getInstance().uid ?: return
        val roomName = "${myUid}_${System.currentTimeMillis()}"

        currentCall = CurrentCall(
            roomName = roomName,
            callType = 0, // 群组通话固定为语音
            callState = CallState.CALLING_OUT,
            participants = participants.toMutableList(),
            channelId = menu.channelID,
            channelType = menu.channelType,
            isGroup = true,
        )
        notifyStateChanged()
        startCallActivity(menu.activity, false)
        startForegroundService()

        val participantIds = participants.map { it.uid }
        WKRTCEngine.startGroupCall(roomName, participantIds, 0)
    }

    /**
     * 收到来电时调用（由 RTC Engine 回调触发）
     */
    fun onIncomingCall(
        context: Context,
        roomName: String,
        fromUid: String,
        fromName: String,
        callType: Int,
        channelId: String,
        channelType: Byte
    ) {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [CallManager.onIncomingCall] ENTER roomName=$roomName from=$fromUid fromName=$fromName ===")
        val myUid = WKConfig.getInstance().uid ?: ""
        // 过滤自己发送的 echo 信令
        if (fromUid == myUid) {
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [onIncomingCall] SKIP — echo from self ===")
            return
        }
        if (appContext == null) {
            appContext = context.applicationContext
        }
        // 如果已经在通话中，拒绝新来电
        if (isInCall) {
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [onIncomingCall] already in call, rejecting ===")
            WKRTCEngine.reject(roomName)
            return
        }

        currentCall = CurrentCall(
            roomName = roomName,
            callType = callType,
            callState = CallState.CALLING_IN,
            remoteUid = fromUid,
            remoteName = fromName,
            channelId = channelId,
            channelType = channelType,
            isGroup = false,
        )
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [onIncomingCall] currentCall created, state=CALLING_IN ===")
        notifyStateChanged()
        startCallActivity(context as Activity, true)
        startForegroundService()

        // 播放来电铃声和震动
        playIncomingRingtone()
        startVibration()

        // 来电超时处理（60秒无接听自动挂断）
        timeoutHandler.removeCallbacks(timeoutRunnable)
        timeoutHandler.postDelayed(timeoutRunnable, CALL_TIMEOUT_MS)
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [onIncomingCall] EXIT — ringtone started ===")
    }

    /**
     * 接听来电
     * 🔧 关键修复：接听时自动获取 LiveKit Token 并连接媒体
     */
    fun acceptCall() {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [CallManager.acceptCall] ENTER ===")
        timeoutHandler.removeCallbacks(timeoutRunnable)
        currentCall?.let { call ->
            call.callState = CallState.CONNECTING
            notifyStateChanged()
            stopRingtone()
            stopVibration()
            // 发送 accept 信令
            WKRTCEngine.accept(call.roomName)
            // 🔧 关键：获取 LiveKit Token 并连接（这是听到彼此声音的核心步骤）
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [acceptCall] calling fetchTokenAndConnect ===")
            WKRTCEngine.fetchTokenAndConnect(call.roomName, call.callType == 1)
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [acceptCall] EXIT ===")
        }
    }

    /**
     * 拒绝来电
     */
    fun rejectCall() {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [CallManager.rejectCall] ===")
        stopRingtone()
        stopVibration()
        timeoutHandler.removeCallbacks(timeoutRunnable)
        currentCall?.let { call ->
            call.callState = CallState.IDLE
            notifyStateChanged()
            WKRTCEngine.reject(call.roomName)
            WKRTCEngine.hangup(call.roomName)
        }
        WKRTCEngine.disconnectLiveKit()
        currentCall = null
        stopForegroundService()
    }

    /**
     * 结束通话
     */
    fun endCall() {
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [CallManager.endCall] ===")
        stopRingtone()
        stopVibration()
        timeoutHandler.removeCallbacks(timeoutRunnable)
        currentCall?.let { call ->
            call.callState = CallState.IDLE
            notifyStateChanged()
            WKRTCEngine.hangup(call.roomName)
        }
        WKRTCEngine.disconnectLiveKit()
        currentCall = null
        stopForegroundService()
    }

    /**
     * 切换免提
     */
    fun toggleSpeaker() {
        currentCall?.let { call ->
            call.isSpeakerOn = !call.isSpeakerOn
            WKRTCEngine.setEnableSpeakerphone(call.isSpeakerOn)
        }
    }

    /**
     * 切换静音
     */
    fun toggleMute() {
        currentCall?.let { call ->
            call.isMuted = !call.isMuted
            WKRTCEngine.muteLocalAudio(call.isMuted)
        }
    }

    /**
     * 切换摄像头（视频通话时）
     */
    fun toggleCamera() {
        currentCall?.let { call ->
            call.isCameraOn = !call.isCameraOn
            if (call.callType == 1) {
                // 视频通话 - 切换摄像头
                WKRTCEngine.switchCamera(if (call.isCameraOn) 1 else 0)
            }
        }
    }

    /**
     * 获取本地视频预览视图（视频通话时由 CallActivity 调用）
     */
    fun createLocalVideoView(context: Context): View {
        val textureView = TextureView(context)
        val params = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        )
        textureView.layoutParams = params
        WKRTCEngine.setLocalVideoView(textureView)
        return textureView
    }

    /**
     * 获取远端视频预览视图（视频通话时由 CallActivity 调用）
     */
    fun createRemoteVideoView(context: Context): View {
        val textureView = TextureView(context)
        val params = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        )
        textureView.layoutParams = params
        currentCall?.let { call ->
            WKRTCEngine.setRemoteVideoView(call.remoteUid, textureView)
        }
        return textureView
    }

    // ============================================================
    // 内部方法
    // ============================================================

    private fun notifyStateChanged() {
        currentCall?.let {
            listener?.onCallStateChanged(it.callState)
        }
    }

    private fun startCallActivity(activity: Activity, isIncoming: Boolean) {
        val intent = android.content.Intent(activity, CallActivity::class.java).apply {
            putExtra(CallActivity.EXTRA_IS_INCOMING, isIncoming)
            putExtra(CallActivity.EXTRA_CALL_TYPE, currentCall?.callType ?: 0)
            putExtra(CallActivity.EXTRA_REMOTE_NAME, currentCall?.remoteName ?: "")
            putExtra(CallActivity.EXTRA_REMOTE_UID, currentCall?.remoteUid ?: "")
            putExtra(CallActivity.EXTRA_ROOM_NAME, currentCall?.roomName ?: "")
            putExtra(CallActivity.EXTRA_IS_GROUP, currentCall?.isGroup ?: false)
            flags = android.content.Intent.FLAG_ACTIVITY_NEW_TASK or
                    android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        activity.startActivity(intent)
    }

    /**
     * 启动前台服务（带引用计数防抖）
     * 防止多次调用 startForegroundService() 导致状态不一致
     */
    private fun startForegroundService() {
        fgStopHandler.removeCallbacks(fgStopRunnable)
        val count = fgRefCount.incrementAndGet()
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [startForegroundService] refCount now=$count ===")
        appContext?.let { ctx ->
            try {
                DebugLogUtils.logRTC(TAG, "=== RTC DIAG [startForegroundService] calling CallForegroundService.start() ===")
                CallForegroundService.start(ctx)
                DebugLogUtils.logRTC(TAG, "=== RTC DIAG [startForegroundService] EXIT OK ===")
            } catch (e: Throwable) {
                fgRefCount.decrementAndGet()
                WKLogUtils.e(TAG, "startForegroundService failed: ${e.message}")
            }
        }
    }

    /**
     * 停止前台服务（带引用计数防抖）
     * 延迟 500ms 停止，防止短时间内多次起停导致状态不一致
     */
    private fun stopForegroundService() {
        val count = fgRefCount.decrementAndGet()
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [stopForegroundService] refCount now=$count ===")
        if (count > 0) {
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [stopForegroundService] SKIP — refCount=$count, still in use ===")
            return
        }
        DebugLogUtils.logRTC(TAG, "=== RTC DIAG [stopForegroundService] scheduling debounced stop in ${FG_STOP_DELAY_MS}ms ===")
        fgStopHandler.postDelayed(fgStopRunnable, FG_STOP_DELAY_MS)
    }

    /**
     * 外部调用：收到服务器来电推送时触发
     * 由 WKIMUtils 或消息监听器调用
     */
    fun onIncomingCallFromServer(
        context: Context,
        roomName: String,
        fromUid: String,
        fromName: String,
        callType: Int,
        channelId: String,
        channelType: Byte
    ) {
        onIncomingCall(context, roomName, fromUid, fromName, callType, channelId, channelType)
    }

    /**
     * 构建通话参与者视图（显示在 ChatActivity 的 callLayout 中）
     * 由 "show_calling_participants" 端点返回给 ChatActivity
     */
    fun buildCallingView(context: Context, callInfo: CallInfo): View? {
        val participants = callInfo.calling_participants
        if (participants.isNullOrEmpty()) return null
        val binding = WkLayoutCallingParticipantsBinding.inflate(
            LayoutInflater.from(context), null, false
        )
        val names = participants.joinToString("、") { it.name }
        binding.descTv.text = names
        binding.root.setOnClickListener {
            // 点击跳转到通话界面
            currentCall?.let { call ->
                val intent = android.content.Intent(context, CallActivity::class.java).apply {
                    putExtra(CallActivity.EXTRA_IS_INCOMING, false)
                    putExtra(CallActivity.EXTRA_CALL_TYPE, call.callType)
                    putExtra(CallActivity.EXTRA_REMOTE_NAME, call.remoteName)
                    putExtra(CallActivity.EXTRA_REMOTE_UID, call.remoteUid)
                    putExtra(CallActivity.EXTRA_ROOM_NAME, call.roomName)
                    putExtra(CallActivity.EXTRA_IS_GROUP, call.isGroup)
                    flags = android.content.Intent.FLAG_ACTIVITY_NEW_TASK
                }
                context.startActivity(intent)
            }
        }
        return binding.root
    }

    // ============================================================
    // 来电铃声 & 震动
    // ============================================================

    private fun playIncomingRingtone() {
        try {
            val ctx = appContext ?: return
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            ringtone = RingtoneManager.getRingtone(ctx, uri)
            ringtone?.play()
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "playIncomingRingtone error: ${e.message}")
        }
    }

    private fun stopRingtone() {
        try {
            ringtone?.stop()
            ringtone = null
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "stopRingtone error: ${e.message}")
        }
    }

    private fun startVibration() {
        try {
            val ctx = appContext ?: return
            vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vibratorManager = ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vibratorManager.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                ctx.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }

            val pattern = longArrayOf(0, 1000, 500, 1000, 500, 1000)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0))
            } else {
                @Suppress("DEPRECATION")
                vibrator?.vibrate(pattern, 0)
            }
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "startVibration error: ${e.message}")
        }
    }

    private fun stopVibration() {
        try {
            vibrator?.cancel()
            vibrator = null
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "stopVibration error: ${e.message}")
        }
    }

    // ============================================================
    // RTC Engine 回调
    // ============================================================

    private val rtcCallback = object : WKRTCEngine.RTCCallback {
        override fun onConnected() {
            currentCall?.let { call ->
                call.callState = CallState.CONNECTED
                notifyStateChanged()
            }
        }

        override fun onDisconnected() {
            currentCall?.let { call ->
                call.callState = CallState.IDLE
                notifyStateChanged()
            }
            stopRingtone()
            stopVibration()
            currentCall = null
            stopForegroundService()
        }

        override fun onRemoteUserJoined(uid: String, name: String) {
            currentCall?.let { call ->
                if (!call.participants.any { it.uid == uid }) {
                    call.participants.add(CallParticipant().apply {
                        this.uid = uid
                        this.name = name
                    })
                }
            }
            listener?.onRemoteUserJoined(uid, name)
        }

        override fun onRemoteUserLeft(uid: String) {
            currentCall?.let { call ->
                call.participants.removeAll { it.uid == uid }
            }
            listener?.onRemoteUserLeft(uid)
        }

        override fun onError(code: Int, message: String) {
            WKLogUtils.e(TAG, "RTC error code=$code message=$message")
            listener?.onError(message)
        }

        override fun onIncomingCall(
            roomId: String,
            fromUid: String,
            fromName: String,
            callType: Int,
            channelId: String,
            channelType: Byte
        ) {
            appContext?.let { ctx ->
                EndpointManager.getInstance().invoke("show_rtc_notification", fromUid)
                onIncomingCall(ctx, roomId, fromUid, fromName, callType, channelId, channelType)
            }
        }

        /**
         * 🔧 关键：呼叫方收到对方接受通话后的回调
         * 此时需要获取 LiveKit Token 并连接媒体
         */
        override fun onCallAccepted(roomId: String) {
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [rtcCallback.onCallAccepted] roomId=$roomId ===")
            currentCall?.let { call ->
                if (call.roomName == roomId) {
                    call.callState = CallState.CONNECTING
                    notifyStateChanged()
                    // 🔧 关键：主动获取 LiveKit Token 并连接（听到彼此声音的核心步骤）
                    DebugLogUtils.logRTC(TAG, "=== RTC DIAG [onCallAccepted] calling fetchTokenAndConnect ===")
                    WKRTCEngine.fetchTokenAndConnect(roomId, call.callType == 1)
                }
            }
        }

        override fun onCallRejected(roomId: String) {
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [rtcCallback.onCallRejected] roomId=$roomId ===")
            currentCall?.let { call ->
                if (call.roomName == roomId) {
                    stopRingtone()
                    stopVibration()
                    timeoutHandler.removeCallbacks(timeoutRunnable)
                    call.callState = CallState.IDLE
                    notifyStateChanged()
                    WKRTCEngine.disconnectLiveKit()
                    currentCall = null
                    stopForegroundService()
                }
            }
        }

        override fun onRemoteHangup(roomId: String) {
            DebugLogUtils.logRTC(TAG, "=== RTC DIAG [rtcCallback.onRemoteHangup] roomId=$roomId ===")
            currentCall?.let { call ->
                if (call.roomName == roomId) {
                    stopRingtone()
                    stopVibration()
                    timeoutHandler.removeCallbacks(timeoutRunnable)
                    call.callState = CallState.IDLE
                    notifyStateChanged()
                    WKRTCEngine.disconnectLiveKit()
                    currentCall = null
                    stopForegroundService()
                }
            }
        }
    }
}
