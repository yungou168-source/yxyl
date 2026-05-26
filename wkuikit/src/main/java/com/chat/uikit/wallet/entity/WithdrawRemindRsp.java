package com.chat.uikit.wallet.entity;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 提现提醒响应
 */
public class WithdrawRemindRsp {

    private boolean configured;
    private boolean has_rejected;

    @JSONField(name = "reminder_on")
    private int reminderOn;

    @JSONField(name = "reminder_text")
    private String reminderText;

    private String uid;

    public int getReminderOn() {
        return reminderOn;
    }

    public void setReminderOn(int reminderOn) {
        this.reminderOn = reminderOn;
    }

    public String getReminderText() {
        return reminderText;
    }

    public void setReminderText(String reminderText) {
        this.reminderText = reminderText;
    }

    public String getUid() {
        return uid;
    }

    public void setUid(String uid) {
        this.uid = uid;
    }

    public boolean isConfigured() {
        return configured;
    }

    public void setConfigured(boolean configured) {
        this.configured = configured;
    }

    public boolean isHas_rejected() {
        return has_rejected;
    }

    public void setHas_rejected(boolean has_rejected) {
        this.has_rejected = has_rejected;
    }
}
