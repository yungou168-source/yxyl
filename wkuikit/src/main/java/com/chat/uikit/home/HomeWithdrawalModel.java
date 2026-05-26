package com.chat.uikit.home;

import androidx.annotation.NonNull;

import com.chat.base.base.WKBaseModel;
import com.chat.base.net.IRequestResultListener;
import com.chat.uikit.home.entity.HomeWithdrawalRsp;

import io.reactivex.rxjava3.core.Observable;
import retrofit2.http.GET;

/**
 * 养老金每日提现Model
 * GET /v1/withdrawal/simulation/daily
 */
public class HomeWithdrawalModel extends WKBaseModel {

    public interface HomeWithdrawalService {
        @GET("withdrawal/simulation/daily")
        Observable<HomeWithdrawalRsp> getDailySimRecords();
    }

    public interface IHomeWithdrawal {
        void onResult(int code, String msg, HomeWithdrawalRsp data);
    }

    public void getDailySimRecords(@NonNull IHomeWithdrawal listener) {
        request(createService(HomeWithdrawalService.class).getDailySimRecords(), new IRequestResultListener<HomeWithdrawalRsp>() {
            @Override
            public void onSuccess(HomeWithdrawalRsp result) {
                if (result != null) {
                    listener.onResult(result.getCode(), result.getMsg(), result);
                } else {
                    listener.onResult(-1, "数据为空", null);
                }
            }

            @Override
            public void onFail(int code, String msg) {
                listener.onResult(code, msg, null);
            }
        });
    }
}
