package com.chat.push.push;

/**
 * Firebase messaging service - stub for build without Firebase dependency.
 */
public class WKFirebaseMessagingService extends android.app.Service {
    @Override
    public void onCreate() {
        super.onCreate();
    }

    @Override
    public int onStartCommand(android.content.Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @Override
    public android.os.IBinder onBind(android.content.Intent intent) {
        return null;
    }
}
