package com.chat.base.net;


import android.text.TextUtils;

import com.chat.base.WKBaseApplication;
import com.chat.base.config.WKConfig;
import com.chat.base.endpoint.EndpointManager;
import com.chat.base.utils.ActManagerUtils;
import com.chat.base.utils.DebugLogUtils;
import com.xinbida.wukongim.WKIM;

import org.jetbrains.annotations.NotNull;

import io.reactivex.rxjava3.core.Observer;
import io.reactivex.rxjava3.disposables.Disposable;


/**
 * 2020-07-17 15:21
 * 服务器返回的状态是在http的状态码上
 */
public abstract class BaseObserver<T> implements Observer<T> {
    @Override
    public void onComplete() {
    }

    @Override
    public void onNext(@NotNull T t) {
        DebugLogUtils.logNet("BaseObserver", "onNext class=" + getClass().getSimpleName() + " result=" + (t == null ? "NULL!" : "OK"));
        if (t == null) {
            onFail(-1, "服务器返回数据为空", "");
            return;
        }
        onSuccess(t);
    }

    @Override
    public void onError(@NotNull Throwable e) {
        DebugLogUtils.logNet("BaseObserver", "onError type=" + e.getClass().getName() + " msg=" + e.getMessage());
        e.printStackTrace();
        ResponseThrowable throwable = ResponseExceptionHandle.getInstance().handleException(e);
        if (throwable != null) {
            String msg = throwable.getMessage();
            if (TextUtils.isEmpty(msg)) msg = "";
            String errJson = throwable.getErrJson();
            if (TextUtils.isEmpty(errJson)) errJson = "";
            onFail(throwable.getCode(), msg, errJson);
            if (throwable.getCode() == 401) {
                //关闭UI层数据库
                WKBaseApplication.getInstance().closeDbHelper();
                WKConfig.getInstance().clearInfo();
                WKIM.getInstance().getConnectionManager().disconnect(true);
                ActManagerUtils.getInstance().clearAllActivity();
                EndpointManager.getInstance().invoke("main_show_home_view",0);
            }
        }
    }

    @Override
    public void onSubscribe(@NotNull Disposable d) {
        DebugLogUtils.logNet("BaseObserver", "onSubscribe class=" + getClass().getSimpleName());
    }

    protected abstract void onSuccess(T result);

    protected abstract void onFail(int code, String msg, String errJson);
}
