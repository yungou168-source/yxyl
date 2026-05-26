package com.chat.uikit.wallet.entity;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 2026-05-18
 * 更新银行卡请求体（与后端 bank_account/account_name 字段对应）
 * 参考 PC 端实现：bank_name / bank_account / account_name / phone / is_default
 */
public class UpdateBankCardReq {

    private int id;

    @JSONField(name = "bank_name")
    private String bankName;

    @JSONField(name = "bank_account")
    private String cardNo;

    @JSONField(name = "account_name")
    private String realName;

    private String phone;

    @JSONField(name = "is_default")
    private int isDefault;

    public UpdateBankCardReq() {
    }

    public UpdateBankCardReq(int id, String bankName, String cardNo, String realName,
                             String phone, int isDefault) {
        this.id = id;
        this.bankName = bankName;
        this.cardNo = cardNo;
        this.realName = realName;
        this.phone = phone;
        this.isDefault = isDefault;
    }

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public String getBankName() {
        return bankName;
    }

    public void setBankName(String bankName) {
        this.bankName = bankName;
    }

    public String getCardNo() {
        return cardNo;
    }

    public void setCardNo(String cardNo) {
        this.cardNo = cardNo;
    }

    public String getRealName() {
        return realName;
    }

    public void setRealName(String realName) {
        this.realName = realName;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public int getIsDefault() {
        return isDefault;
    }

    public void setIsDefault(int isDefault) {
        this.isDefault = isDefault;
    }
}
