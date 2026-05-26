package com.chat.uikit.wallet.entity;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 2026-05-17
 * 用户余额响应实体
 * GET /v1/manager/user/balance
 * 服务端返回: {balance, points, wallet_balance}（无 data 包裹）
 */
public class BalanceRsp {

    public BalanceRsp() {
    }

    @JSONField(name = "balance")
    private double balance;
    @JSONField(name = "frozen_balance")
    private double frozenBalance;
    @JSONField(name = "points")
    private double points;
    @JSONField(name = "wallet_balance")
    private double walletBalance;

    public double getBalance() {
        return balance;
    }

    public void setBalance(double balance) {
        this.balance = balance;
    }

    public double getFrozenBalance() {
        return frozenBalance;
    }

    public void setFrozenBalance(double frozenBalance) {
        this.frozenBalance = frozenBalance;
    }

    public double getPoints() {
        return points;
    }

    public void setPoints(double points) {
        this.points = points;
    }

    public double getWalletBalance() {
        return walletBalance;
    }

    public void setWalletBalance(double walletBalance) {
        this.walletBalance = walletBalance;
    }

    public double getAvailableBalance() {
        return balance;
    }

    public double getWithdrawableBalance() {
        return balance - frozenBalance;
    }
}
