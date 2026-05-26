package com.chat.uikit.wallet.entity;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 2026-05-17
 * 银行信息实体
 */
public class BankInfo {

    private int id;
    private String name;
    private String code;
    @JSONField(name = "short_name")
    private String short_name;
    @JSONField(name = "logo")
    private String logo;
    @JSONField(name = "sort")
    private int sort;
    @JSONField(name = "status")
    private int status;
    @JSONField(name = "status_name")
    private String status_name;
    @JSONField(name = "created_at")
    private String created_at;

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getShort_name() {
        return short_name;
    }

    public void setShort_name(String short_name) {
        this.short_name = short_name;
    }

    public String getLogo() {
        return logo;
    }

    public void setLogo(String logo) {
        this.logo = logo;
    }

    public int getSort() {
        return sort;
    }

    public void setSort(int sort) {
        this.sort = sort;
    }

    public int getStatus() {
        return status;
    }

    public void setStatus(int status) {
        this.status = status;
    }

    public String getStatus_name() {
        return status_name;
    }

    public void setStatus_name(String status_name) {
        this.status_name = status_name;
    }

    public String getCreated_at() {
        return created_at;
    }

    public void setCreated_at(String created_at) {
        this.created_at = created_at;
    }

    @Override
    public String toString() {
        return name != null ? name : "";
    }
}
