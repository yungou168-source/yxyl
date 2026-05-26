package com.chat.uikit.wallet.entity;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 提现请求体（JSON Body 格式，与后端 reqVO 对应）
 */
public class WithdrawReq {

    @JSONField(name = "bank_card_id")
    private long bankCardId;

    private double amount;

    @JSONField(name = "pay_password")
    private String withdrawPassword;

    public WithdrawReq() {
    }

    public WithdrawReq(long bankCardId, double amount, String withdrawPassword) {
        this.bankCardId = bankCardId;
        this.amount = amount;
        this.withdrawPassword = withdrawPassword;
    }

    public long getBankCardId() {
        return bankCardId;
    }

    public void setBankCardId(long bankCardId) {
        this.bankCardId = bankCardId;
    }

    public double getAmount() {
        return amount;
    }

    public void setAmount(double amount) {
        this.amount = amount;
    }

    public String getWithdrawPassword() {
        return withdrawPassword;
    }

    public void setWithdrawPassword(String withdrawPassword) {
        this.withdrawPassword = withdrawPassword;
    }
}
