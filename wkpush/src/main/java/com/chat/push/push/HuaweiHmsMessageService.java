package com.chat.push.push;

/**
 * Huawei HMS service - stub for build without Huawei dependencies.
 */
public class HuaweiHmsMessageService extends android.app.Service {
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
