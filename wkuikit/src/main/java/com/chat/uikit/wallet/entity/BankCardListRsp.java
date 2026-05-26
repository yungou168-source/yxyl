package com.chat.uikit.wallet.entity;

import java.util.List;

/**
 * 2026-05-17
 * 银行卡列表响应
 */
public class BankCardListRsp {
    public BankCardListRsp() {
    }

    private int code;
    private String msg;
    private List<BankCard> data;

    public int getCode() {
        return code;
    }

    public String getMsg() {
        return msg;
    }

    public List<BankCard> getData() {
        return data;
    }

    public void setData(List<BankCard> data) {
        this.data = data;
    }
}
