package com.chat.uikit.home.entity;

/**
 * 首页轮播图接口响应实体
 * GET /manager/workplace/banner
 */
public class HomeBannerRsp {

    private Integer status;
    private String msg;

    public Integer getStatus() {
        return status;
    }

    public void setStatus(Integer status) {
        this.status = status;
    }

    public String getMsg() {
        return msg;
    }

    public void setMsg(String msg) {
        this.msg = msg;
    }

    public boolean isSuccess() {
        return status != null && status == 200;
    }
}
