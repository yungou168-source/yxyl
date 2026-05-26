package com.chat.wkrtc

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import androidx.appcompat.app.AppCompatActivity
import com.chat.base.ui.components.AvatarView
import com.chat.base.utils.WKLogUtils
import com.chat.base.utils.WKToastUtils
import com.chat.wkrtc.databinding.WkActivityCallBinding
import com.chat.wkrtc.notification.CallNotificationManager
import com.chat.wkrtc.service.CallForegroundService
import com.xinbida.wukongim.entity.WKChannelType

/**
 * Call main activity
 * Supports voice and video calls
 *
 * Call type (callType):
 * - 0 = Voice call
 * - 1 = Video call
 *
 * Launch parameters:
 * - EXTRA_IS_INCOMING   : Is incoming call
 * - EXTRA_CALL_TYPE     : Call type 0=voice 1=video
 * - EXTRA_REMOTE_NAME   : Remote username
 * - EXTRA_REMOTE_UID   : Remote user ID
 * - EXTRA_ROOM_NAME     : Room name/channel ID
 * - EXTRA_IS_GROUP      : Is group chat
 */
class CallActivity : AppCompatActivity() {

    private lateinit var binding: WkActivityCallBinding

    companion object {
        const val EXTRA_IS_INCOMING = "extra_is_incoming"
        const val EXTRA_CALL_TYPE = "extra_call_type"
        const val EXTRA_REMOTE_NAME = "extra_remote_name"
        const val EXTRA_REMOTE_UID = "extra_remote_uid"
        const val EXTRA_ROOM_NAME = "extra_room_name"
        const val EXTRA_IS_GROUP = "extra_is_group"

        const val CALL_TYPE_VOICE = 0
        const val CALL_TYPE_VIDEO = 1

        private const val TAG = "CallActivity"

        fun start(
            context: Context,
            isIncoming: Boolean,
            callType: Int,
            remoteName: String,
            remoteUid: String,
            roomName: String,
            isGroup: Boolean
        ) {
            val intent = Intent(context, CallActivity::class.java).apply {
                putExtra(EXTRA_IS_INCOMING, isIncoming)
                putExtra(EXTRA_CALL_TYPE, callType)
                putExtra(EXTRA_REMOTE_NAME, remoteName)
                putExtra(EXTRA_REMOTE_UID, remoteUid)
                putExtra(EXTRA_ROOM_NAME, roomName)
                putExtra(EXTRA_IS_GROUP, isGroup)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            context.startActivity(intent)
        }
    }

    private var isIncoming = false
    private var callType = CALL_TYPE_VOICE
    private var remoteName = ""
    private var remoteUid = ""
    private var roomName = ""
    private var isGroup = false

    private var isMuted = false
    private var isSpeakerOn = false

    private val handler = Handler(Looper.getMainLooper())
    private var timerSeconds = 0
    private val timerRunnable = object : Runnable {
        override fun run() {
            timerSeconds++
            updateTimerDisplay()
            handler.postDelayed(this, 1000)
        }
    }

    private var audioManager: AudioManager? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
            WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD or
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        )

        binding = WkActivityCallBinding.inflate(layoutInflater)
        setContentView(binding.root)

        parseIntent()
        initUI()
        setupListeners()
        registerCallManagerListener()

        // 前台服务由 CallManager 统一管理，CallActivity 不重复启动
        // 避免多起点 startForegroundService() 导致竞态条件和超时
    }

    override fun onStart() {
        super.onStart()
        // 前台服务由 CallManager 统一管理，不在 Activity 中重复启动
    }

    private fun tryStartForegroundService() {
        // 前台服务由 CallManager 统一管理，此处不再启动
    }

    private fun parseIntent() {
        isIncoming = intent.getBooleanExtra(EXTRA_IS_INCOMING, false)
        callType = intent.getIntExtra(EXTRA_CALL_TYPE, CALL_TYPE_VOICE)
        remoteName = intent.getStringExtra(EXTRA_REMOTE_NAME) ?: ""
        remoteUid = intent.getStringExtra(EXTRA_REMOTE_UID) ?: ""
        roomName = intent.getStringExtra(EXTRA_ROOM_NAME) ?: ""
        isGroup = intent.getBooleanExtra(EXTRA_IS_GROUP, false)
    }

    private fun initUI() {
        binding.remoteNameTv.text = remoteName

        if (callType == CALL_TYPE_VIDEO) {
            // Video call mode
            binding.voiceLayout.visibility = View.GONE
            binding.remoteVideoContainer.visibility = View.VISIBLE
            binding.localVideoContainer.visibility = View.VISIBLE
            binding.videoExtraLayout.visibility = View.VISIBLE
            setupVideoViews()
        } else {
            // Voice call mode
            binding.voiceLayout.visibility = View.VISIBLE
            binding.remoteVideoContainer.visibility = View.GONE
            binding.localVideoContainer.visibility = View.GONE
            binding.videoExtraLayout.visibility = View.GONE
            // Load remote user avatar
            binding.avatarView.setSize(100f)
            binding.avatarView.showAvatar(remoteUid, WKChannelType.PERSONAL)
        }

        if (isIncoming) {
            // Incoming call mode: show accept and hangup buttons
            binding.statusTv.text = getString(R.string.wkrtc_call_incoming)
            binding.hangupBtn.visibility = View.VISIBLE
            binding.acceptBtn.visibility = View.VISIBLE
            // Show incoming call notification (锁屏时点击通知进入)
            CallNotificationManager.showIncomingCallNotification(
                this,
                remoteName,
                callType == CALL_TYPE_VIDEO,
                roomName,
                remoteUid,
                callType,
                isGroup
            )
        } else {
            // Outgoing call mode: only show hangup button
            binding.statusTv.text = getString(R.string.wkrtc_calling)
            binding.hangupBtn.visibility = View.VISIBLE
            binding.acceptBtn.visibility = View.GONE
        }

        updateMuteUI()
        updateSpeakerUI()
    }

    private fun setupVideoViews() {
        // Setup local video preview
        try {
            val localView = CallManager.createLocalVideoView(this)
            binding.localVideoContainer.addView(localView)
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "setupVideoViews local error: ${e.message}")
        }

        // Setup remote video preview
        try {
            val remoteView = CallManager.createRemoteVideoView(this)
            binding.remoteVideoContainer.addView(remoteView)
        } catch (e: Exception) {
            WKLogUtils.e(TAG, "setupVideoViews remote error: ${e.message}")
        }
    }

    private fun setupListeners() {
        // Hangup button
        binding.hangupBtn.setOnClickListener {
            WKLogUtils.d(TAG, "hangup clicked")
            if (isIncoming) {
                CallManager.rejectCall()
            } else {
                CallManager.endCall()
            }
            stopTimer()
            finish()
        }

        // Accept button (incoming only)
        binding.acceptBtn.setOnClickListener {
            WKLogUtils.d(TAG, "accept clicked")
            CallManager.acceptCall()
            binding.acceptBtn.visibility = View.GONE
            binding.statusTv.text = getString(R.string.wkrtc_connecting)
        }

        // Mute button
        binding.muteBtn.setOnClickListener {
            isMuted = !isMuted
            CallManager.toggleMute()
            updateMuteUI()
        }

        // Speaker button
        binding.speakerBtn.setOnClickListener {
            isSpeakerOn = !isSpeakerOn
            CallManager.toggleSpeaker()
            updateSpeakerUI()
        }
    }

    private fun registerCallManagerListener() {
        CallManager.setListener(object : CallManager.CallEventListener {
            override fun onCallStateChanged(state: CallManager.CallState) {
                handler.post {
                    when (state) {
                        CallManager.CallState.CONNECTING -> {
                            binding.statusTv.text = getString(R.string.wkrtc_connecting)
                        }
                        CallManager.CallState.CONNECTED -> {
                            binding.statusTv.text = getString(R.string.wkrtc_connected)
                            binding.acceptBtn.visibility = View.GONE
                            binding.timerTv.visibility = View.VISIBLE
                            binding.timerTv.text = "00:00"
                            timerSeconds = 0
                            startTimer()
                        }
                        CallManager.CallState.IDLE -> {
                            // Call ended
                            stopTimer()
                            finish()
                        }
                        CallManager.CallState.CALLING_IN -> {
                            binding.statusTv.text = getString(R.string.wkrtc_call_incoming)
                        }
                        CallManager.CallState.CALLING_OUT -> {
                            binding.statusTv.text = getString(R.string.wkrtc_calling)
                        }
                    }
                }
            }

            override fun onRemoteUserJoined(uid: String, name: String) {
                handler.post {
                    binding.statusTv.text = getString(R.string.wkrtc_connected)
                    binding.acceptBtn.visibility = View.GONE
                }
            }

            override fun onRemoteUserLeft(uid: String) {
                handler.post {
                    // Remote user left, end call
                    stopTimer()
                    finish()
                }
            }

            override fun onError(message: String) {
                handler.post {
                    com.chat.base.utils.WKToastUtils.getInstance().showToastNormal(message)
                    stopTimer()
                    finish()
                }
            }
        })
    }

    private fun updateMuteUI() {
        binding.muteIv.alpha = if (isMuted) 0.5f else 1.0f
    }

    private fun updateSpeakerUI() {
        binding.speakerIv.alpha = if (isSpeakerOn) 1.0f else 0.5f
    }

    private fun startTimer() {
        handler.post(timerRunnable)
    }

    private fun stopTimer() {
        handler.removeCallbacks(timerRunnable)
    }

    @SuppressLint("SetTextI18n")
    private fun updateTimerDisplay() {
        val minutes = timerSeconds / 60
        val seconds = timerSeconds % 60
        binding.timerTv.text = String.format("%02d:%02d", minutes, seconds)
    }

    override fun onDestroy() {
        super.onDestroy()
        stopTimer()
        CallManager.setListener(null)
        CallNotificationManager.cancelAllNotifications(this)
        // Stop foreground service — use the dedicated stop() method which calls
        // stopForeground() first (Android 13+) before stopping the service.
        CallForegroundService.stop(this)
    }

    override fun onBackPressed() {
        // Disable back button during call — user must explicitly tap hangup
        // Show a toast hint instead of closing the activity
        WKToastUtils.getInstance().showToastNormal(getString(R.string.wkrtc_press_hangup_to_end))
    }
}
