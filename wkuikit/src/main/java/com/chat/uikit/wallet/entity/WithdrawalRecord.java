package com.chat.uikit.wallet.entity;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 2026-05-18
 * 提现记录实体
 */
public class WithdrawalRecord {

    private int id;
    @JSONField(name = "bank_card_id")
    private int bankCardId;
    @JSONField(name = "bank_card_no")
    private String bankCardNo;
    @JSONField(name = "bank_name")
    private String bankName;
    @JSONField(name = "bank_account_name")
    private String bankAccountName;
    private double amount;
    private int status;
    @JSONField(name = "status_name")
    private String statusName;
    private String remark;
    @JSONField(name = "created_at")
    private String createdAt;

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public int getBankCardId() {
        return bankCardId;
    }

    public void setBankCardId(int bankCardId) {
        this.bankCardId = bankCardId;
    }

    public String getBankCardNo() {
        return bankCardNo;
    }

    public void setBankCardNo(String bankCardNo) {
        this.bankCardNo = bankCardNo;
    }

    public String getBankName() {
        return bankName;
    }

    public void setBankName(String bankName) {
        this.bankName = bankName;
    }

    public String getBankAccountName() {
        return bankAccountName;
    }

    public void setBankAccountName(String bankAccountName) {
        this.bankAccountName = bankAccountName;
    }

    public double getAmount() {
        return amount;
    }

    public void setAmount(double amount) {
        this.amount = amount;
    }

    public int getStatus() {
        return status;
    }

    public void setStatus(int status) {
        this.status = status;
    }

    public String getStatusName() {
        return statusName;
    }

    public void setStatusName(String statusName) {
        this.statusName = statusName;
    }

    public String getRemark() {
        return remark;
    }

    public void setRemark(String remark) {
        this.remark = remark;
    }

    public String getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(String createdAt) {
        this.createdAt = createdAt;
    }

    /**
     * 获取格式化金额显示（如：+100.00）
     */
    public String getFormattedAmount() {
        return String.format("%.2f", amount);
    }
}
