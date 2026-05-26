package com.chat.uikit.wallet;

import com.chat.uikit.wallet.entity.BalanceRsp;
import com.chat.uikit.wallet.entity.PasswordStatusRsp;
import com.chat.uikit.wallet.entity.UpdatePayPwdReq;
import com.chat.uikit.wallet.entity.UpdatePayPwdRsp;
import com.chat.uikit.wallet.entity.WithdrawRemindRsp;
import com.chat.uikit.wallet.entity.WithdrawalListRsp;

import io.reactivex.rxjava3.core.Observable;
import retrofit2.http.Body;
import retrofit2.http.GET;
import retrofit2.http.PUT;
import retrofit2.http.Query;

/**
 * 钱包相关 API 接口（与新版 APK 保持一致）
 */
public interface WalletApiService {

    @GET("manager/user/balance")
    Observable<BalanceRsp> getBalance();

    @GET("user/paypassword/status")
    Observable<PasswordStatusRsp> getPasswordStatus();

    @GET("manager/withdrawal/reminder/get")
    Observable<WithdrawRemindRsp> getWithdrawRemind(@Query("uid") String uid);

    @GET("manager/withdrawal/user/list")
    Observable<WithdrawalListRsp> getWithdrawalList(@Query("page_index") int pageIndex, @Query("page_size") int pageSize);

    @PUT("user/paypassword/update")
    Observable<UpdatePayPwdRsp> updatePassword(@Body UpdatePayPwdReq req);
}
