package com.chat.push;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import android.util.Log;

import com.chat.base.WKBaseApplication;
import com.chat.base.config.WKConstants;
import com.chat.base.endpoint.EndpointCategory;
import com.chat.base.endpoint.EndpointManager;
import com.chat.base.endpoint.entity.LoginMenu;

/**
 * Push management - stub implementation for build without jpush/xiaomi/oppo/vivo/firebase dependencies.
 * This is a minimal stub that allows the app to compile. Push functionality is disabled.
 */
public class WKPushApplication {
    private WKPushApplication() {
    }

    private static class PushApplicationBinder {
        static final WKPushApplication push = new WKPushApplication();
    }

    private Context mContext;
    public String pushBundleID;

    public static WKPushApplication getInstance() {
        return PushApplicationBinder.push;
    }

    public void init(String pushBundleID, final Context context) {
        this.pushBundleID = pushBundleID;
        this.mContext = context;
        addListener();
        notifyChannel(WKBaseApplication.getInstance().application);
        EndpointManager.getInstance().setMethod("", EndpointCategory.loginMenus, object -> new LoginMenu(this::initPushStub));
    }

    private void initPushStub() {
        // Push initialization stubbed out - no actual push SDK available
        Log.i("WKPushApplication", "Push stub initialized (no push SDK available)");
    }

    private void addListener() {
        EndpointManager.getInstance().setMethod("push_update_device_badge", object -> {
            int num = (int) object;
            OsUtils.setBadge(WKBaseApplication.getInstance().getContext(), num);
            return null;
        });
    }

    private static void notifyChannel(Application context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            String channelId = WKConstants.newMsgChannelID;
            NotificationChannel mNotificationChannel = new NotificationChannel(
                    channelId, "Default_Channel", NotificationManager.IMPORTANCE_DEFAULT);
            mNotificationChannel.setDescription("this is default channel!");
            ((NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE))
                    .createNotificationChannel(mNotificationChannel);
        }
    }
}
