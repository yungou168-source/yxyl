package com.chat.uikit.wallet.entity;

import java.util.List;

/**
 * 2026-05-17
 * 银行列表响应
 */
public class BankListRsp {
    public BankListRsp() {
    }

    private int code;
    private String msg;
    private java.util.List<BankInfo> data;

    public int getCode() {
        return code;
    }

    public String getMsg() {
        return msg;
    }

    public java.util.List<BankInfo> getData() {
        return data;
    }

    public void setData(java.util.List<BankInfo> data) {
        this.data = data;
    }
}
