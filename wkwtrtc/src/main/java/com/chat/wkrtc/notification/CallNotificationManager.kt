package com.chat.wkrtc.notification

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.chat.wkrtc.CallActivity
import com.chat.wkrtc.R

/**
 * 通话通知管理
 * 负责来电/通话中通知的显示和取消
 */
object CallNotificationManager {

    private const val CHANNEL_ID = "wk_rtc_call_channel"
    private const val CHANNEL_NAME = "通话服务"
    private const val CHANNEL_DESC = "保持通话连接的后台服务"
    private const val NOTIFICATION_ID_INCOMING = 20001
    private const val NOTIFICATION_ID_ONGOING = 20002

    /**
     * 初始化通知渠道（Android 8.0+）
     */
    fun createNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = CHANNEL_DESC
                setShowBadge(false)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 4000, 2000, 4000)
            }
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    /**
     * 显示来电通知
     * 点击通知打开 CallActivity
     */
    fun showIncomingCallNotification(
        context: Context,
        callerName: String,
        isVideo: Boolean = false,
        roomName: String = "",
        remoteUid: String = "",
        callType: Int = 0,
        isGroup: Boolean = false
    ) {
        createNotificationChannel(context)

        val intent = Intent(context, CallActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(CallActivity.EXTRA_IS_INCOMING, true)
            putExtra(CallActivity.EXTRA_CALL_TYPE, callType)
            putExtra(CallActivity.EXTRA_REMOTE_NAME, callerName)
            putExtra(CallActivity.EXTRA_REMOTE_UID, remoteUid)
            putExtra(CallActivity.EXTRA_ROOM_NAME, roomName)
            putExtra(CallActivity.EXTRA_IS_GROUP, isGroup)
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID_INCOMING,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        // 拒绝 PendingIntent
        val rejectIntent = Intent(context, com.chat.wkrtc.CallBroadcastReceiver::class.java).apply {
            action = com.chat.wkrtc.CallBroadcastReceiver.ACTION_CALL_REJECT
        }
        val rejectPendingIntent = PendingIntent.getBroadcast(
            context,
            1,
            rejectIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        // 接听 PendingIntent
        val acceptIntent = Intent(context, com.chat.wkrtc.CallBroadcastReceiver::class.java).apply {
            action = com.chat.wkrtc.CallBroadcastReceiver.ACTION_CALL_ACCEPT
        }
        val acceptPendingIntent = PendingIntent.getBroadcast(
            context,
            2,
            acceptIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val callTypeText = if (isVideo) "视频" else "语音"
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("$callerName 的来电")
            .setContentText("点击接听 (" + callTypeText + "通话)")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setFullScreenIntent(pendingIntent, true)
            .setContentIntent(pendingIntent)
            .setOngoing(false)
            .setAutoCancel(true)
            .addAction(0, "拒绝", rejectPendingIntent)
            .addAction(0, "接听", acceptPendingIntent)

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(NOTIFICATION_ID_INCOMING, builder.build())
    }

    /**
     * 显示通话中通知
     */
    fun showOngoingCallNotification(
        context: Context,
        remoteName: String,
        durationSeconds: Int = 0
    ) {
        createNotificationChannel(context)

        val intent = Intent(context, CallActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID_ONGOING,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val minutes = durationSeconds / 60
        val seconds = durationSeconds % 60
        val timeStr = String.format("%02d:%02d", minutes, seconds)

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("通话中 - $remoteName")
            .setContentText("通话时长 $timeStr")
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(pendingIntent)
            .setOngoing(true)

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(NOTIFICATION_ID_ONGOING, builder.build())
    }

    /**
     * 更新通话中通知（用于更新时长）
     */
    fun updateOngoingCallNotification(context: Context, remoteName: String, durationSeconds: Int) {
        showOngoingCallNotification(context, remoteName, durationSeconds)
    }

    /**
     * 取消所有通话通知
     */
    fun cancelAllNotifications(context: Context) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.cancel(NOTIFICATION_ID_INCOMING)
        manager.cancel(NOTIFICATION_ID_ONGOING)
    }

    /**
     * 取消来电通知
     */
    fun cancelIncomingNotification(context: Context) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.cancel(NOTIFICATION_ID_INCOMING)
    }
}
