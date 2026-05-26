package com.chat.uikit.wallet.entity;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 修改支付密码请求体
 */
public class UpdatePayPwdReq {

    @JSONField(name = "old_password")
    private String oldPassword;

    @JSONField(name = "new_password")
    private String newPassword;

    public UpdatePayPwdReq() {
    }

    public UpdatePayPwdReq(String oldPassword, String newPassword) {
        this.oldPassword = oldPassword;
        this.newPassword = newPassword;
    }

    public String getOldPassword() {
        return oldPassword;
    }

    public void setOldPassword(String oldPassword) {
        this.oldPassword = oldPassword;
    }

    public String getNewPassword() {
        return newPassword;
    }

    public void setNewPassword(String newPassword) {
        this.newPassword = newPassword;
    }
}
