package com.chat.uikit.wallet.entity;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 支付密码状态响应（与新版 APK 保持一致）
 */
public class PasswordStatusRsp {

    @JSONField(name = "set")
    private boolean set;

    @JSONField(name = "is_default")
    private boolean isDefault;

    public boolean isSet() {
        return set;
    }

    public void setSet(boolean set) {
        this.set = set;
    }

    public boolean isDefault() {
        return isDefault;
    }

    public void setDefault(boolean aDefault) {
        isDefault = aDefault;
    }
}
