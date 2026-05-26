package com.chat.uikit.wallet.entity;

import com.alibaba.fastjson.annotation.JSONField;

import java.util.List;

/**
 * 提现记录列表响应（与新版 APK 保持一致）
 */
public class WithdrawalListRsp {

    private int code;
    private String msg;

    @JSONField(name = "data")
    private List<WithdrawalRecord> data;

    public int getCode() {
        return code;
    }

    public String getMsg() {
        return msg;
    }

    public List<WithdrawalRecord> getData() {
        return data;
    }

    public void setData(List<WithdrawalRecord> data) {
        this.data = data;
    }
}
