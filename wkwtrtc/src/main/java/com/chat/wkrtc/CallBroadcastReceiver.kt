package com.chat.wkrtc

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import com.chat.wkrtc.notification.CallNotificationManager
import com.chat.wkrtc.service.CallForegroundService

/**
 * 通话广播接收器
 * 用于监听来电通知的操作（接听/拒绝）
 */
class CallBroadcastReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_CALL_END = "com.chat.wkrtc.ACTION_CALL_END"
        const val ACTION_CALL_ACCEPT = "com.chat.wkrtc.ACTION_CALL_ACCEPT"
        const val ACTION_CALL_REJECT = "com.chat.wkrtc.ACTION_CALL_REJECT"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val roomName = intent.getStringExtra(CallActivity.EXTRA_ROOM_NAME) ?: ""
        when (intent.action) {
            ACTION_CALL_END -> {
                CallManager.endCall()
                CallNotificationManager.cancelAllNotifications(context)
                CallForegroundService.stop(context)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    context.stopService(Intent(context, CallForegroundService::class.java))
                }
            }
            ACTION_CALL_ACCEPT -> {
                CallNotificationManager.cancelIncomingNotification(context)
                CallManager.acceptCall()
            }
            ACTION_CALL_REJECT -> {
                CallNotificationManager.cancelIncomingNotification(context)
                CallManager.rejectCall()
            }
        }
    }
}
