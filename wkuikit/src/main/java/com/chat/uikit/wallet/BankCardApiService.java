package com.chat.uikit.wallet;

import com.chat.uikit.wallet.entity.AddBankCardReq;
import com.chat.uikit.wallet.entity.BankCard;
import com.chat.uikit.wallet.entity.BankCardListRsp;
import com.chat.uikit.wallet.entity.BankInfo;
import com.chat.uikit.wallet.entity.BankListRsp;
import com.chat.uikit.wallet.entity.UpdateBankCardReq;
import com.chat.uikit.wallet.entity.WithdrawReq;
import com.chat.uikit.wallet.entity.WithdrawRsp;

import java.util.List;

import io.reactivex.rxjava3.core.Observable;
import retrofit2.http.Body;
import retrofit2.http.DELETE;
import retrofit2.http.GET;
import retrofit2.http.POST;
import retrofit2.http.PUT;
import retrofit2.http.Path;

/**
 * 银行卡相关接口
 */
public interface BankCardApiService {

    /**
     * 获取银行列表
     */
    @GET("manager/user/bank/list")
    Observable<BankListRsp> getBankList();

    /**
     * 获取银行卡列表（我的银行卡）
     */
    @GET("manager/user/bankcard/list")
    Observable<BankCardListRsp> getBankCardList();

    /**
     * 添加银行卡
     *
     * @param bankName   银行名称（必填）
     * @param cardNo     银行卡号（必填，对应服务端 bank_account）
     * @param realName   开户名（必填，对应服务端 account_name）
     * @param branchName 支行名称（选填）
     * @param mobile     预留手机号（选填）
     * @param isDefault  是否默认（0 否，1 是）
     */
    @POST("manager/user/bankcard/add")
    Observable<BankCardListRsp> addBankCard(@Body AddBankCardReq req);

    /**
     * 删除银行卡
     */
    @DELETE("manager/user/bankcard/{id}")
    Observable<BankCardListRsp> deleteBankCard(@Path("id") int id);

    /**
     * 设置默认银行卡
     */
    @PUT("manager/user/bankcard/{id}/default")
    Observable<BankCardListRsp> setDefaultBankCard(@Path("id") int id);

    /**
     * 更新银行卡
     *
     * @param id         银行卡ID
     * @param bankName   银行名称
     * @param cardNo     银行卡号
     * @param realName   开户名
     * @param branchName 支行名称
     * @param mobile     预留手机号
     * @param isDefault  是否默认（0 否，1 是）
     */
    @PUT("manager/user/bankcard/update")
    Observable<BankCardListRsp> updateBankCard(@Body UpdateBankCardReq req);

    /**
     * 提现接口
     *
     * @param bankCardId 银行卡ID（必填）
     * @param amount     提现金额（必填，格式如：100.00）
     */
    @POST("manager/withdrawal/apply")
    Observable<WithdrawRsp> withdraw(@Body WithdrawReq req);
}
