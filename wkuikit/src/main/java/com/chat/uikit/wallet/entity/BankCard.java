package com.chat.uikit.wallet.entity;

import android.os.Parcel;
import android.os.Parcelable;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 2026-05-17
 * 银行卡实体
 */
public class BankCard implements Parcelable {

    private int id;
    @JSONField(name = "bank_name")
    private String bankName;
    @JSONField(name = "bank_logo")
    private String bankLogo;
    @JSONField(name = "card_no")
    private String cardNo;
    @JSONField(name = "card_type")
    private String cardType;
    @JSONField(name = "account_name")
    private String realName;
    @JSONField(name = "branch_name")
    private String branchName;
    private String mobile;
    @JSONField(name = "phone")
    private String phone;
    @JSONField(name = "is_default")
    private int isDefault;
    @JSONField(name = "create_time")
    private String createTime;

    public BankCard() {
    }

    protected BankCard(Parcel in) {
        id = in.readInt();
        bankName = in.readString();
        bankLogo = in.readString();
        cardNo = in.readString();
        cardType = in.readString();
        realName = in.readString();
        branchName = in.readString();
        mobile = in.readString();
        phone = in.readString();
        isDefault = in.readInt();
        createTime = in.readString();
    }

    @Override
    public void writeToParcel(Parcel dest, int flags) {
        dest.writeInt(id);
        dest.writeString(bankName);
        dest.writeString(bankLogo);
        dest.writeString(cardNo);
        dest.writeString(cardType);
        dest.writeString(realName);
        dest.writeString(branchName);
        dest.writeString(mobile);
        dest.writeString(phone);
        dest.writeInt(isDefault);
        dest.writeString(createTime);
    }

    @Override
    public int describeContents() {
        return 0;
    }

    public static final Creator<BankCard> CREATOR = new Creator<BankCard>() {
        @Override
        public BankCard createFromParcel(Parcel in) {
            return new BankCard(in);
        }

        @Override
        public BankCard[] newArray(int size) {
            return new BankCard[size];
        }
    };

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

    public String getBankLogo() {
        return bankLogo;
    }

    public void setBankLogo(String bankLogo) {
        this.bankLogo = bankLogo;
    }

    public String getCardNo() {
        return cardNo;
    }

    public void setCardNo(String cardNo) {
        this.cardNo = cardNo;
    }

    public String getCardType() {
        return cardType;
    }

    public void setCardType(String cardType) {
        this.cardType = cardType;
    }

    public String getRealName() {
        return realName;
    }

    public void setRealName(String realName) {
        this.realName = realName;
    }

    public String getBranchName() {
        return branchName;
    }

    public void setBranchName(String branchName) {
        this.branchName = branchName;
    }

    public String getMobile() {
        return mobile;
    }

    public void setMobile(String mobile) {
        this.mobile = mobile;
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

    public String getCreateTime() {
        return createTime;
    }

    public void setCreateTime(String createTime) {
        this.createTime = createTime;
    }

    /**
     * 格式化卡号，显示前4后4位
     */
    public String getFormattedCardNo() {
        if (cardNo == null || cardNo.length() < 8) {
            return cardNo != null ? cardNo : "";
        }
        String prefix = cardNo.substring(0, 4);
        String suffix = cardNo.substring(cardNo.length() - 4);
        return prefix + " **** **** " + suffix;
    }

    /**
     * 隐藏卡号中间6位，显示前6后4位
     * 例如：622201******1234 或 6222 01** **** *234
     */
    public String getMaskedCardNo() {
        if (cardNo == null || cardNo.length() < 10) {
            return cardNo != null ? cardNo : "";
        }
        String prefix = cardNo.substring(0, 6);
        String suffix = cardNo.substring(cardNo.length() - 4);
        return prefix + "******" + suffix;
    }
}
