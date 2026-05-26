package com.chat.uikit.home.entity;

import com.alibaba.fastjson.annotation.JSONField;

/**
 * 养老金每日提现接口响应实体
 * GET /v1/withdrawal/simulation/daily
 */
public class HomeWithdrawalRsp {

    private int code;  // 服务端返回的是 int，直接用 int 而非 Integer
    private String msg;
    private WithdrawalData data;

    public int getCode() {
        return code;
    }

    public void setCode(int code) {
        this.code = code;
    }

    public String getMsg() {
        return msg;
    }

    public void setMsg(String msg) {
        this.msg = msg;
    }

    public WithdrawalData getData() {
        return data;
    }

    public void setData(WithdrawalData data) {
        this.data = data;
    }

    public boolean isSuccess() {
        return code == 0;
    }

    public static class WithdrawalData {
        @JSONField(name = "records")
        private java.util.List<WithdrawalItem> records;
        @JSONField(name = "progress")
        private Double progress;
        @JSONField(name = "today_count")
        private Integer today_count;
        @JSONField(name = "yesterday_count")
        private Integer yesterday_count;
        @JSONField(name = "server_time")
        private String server_time;

        public java.util.List<WithdrawalItem> getRecords() {
            return records;
        }

        public void setRecords(java.util.List<WithdrawalItem> records) {
            this.records = records;
        }

        public Double getProgress() {
            return progress;
        }

        public void setProgress(Double progress) {
            this.progress = progress;
        }

        public Integer getToday_count() {
            return today_count;
        }

        public void setToday_count(Integer today_count) {
            this.today_count = today_count;
        }

        public Integer getYesterday_count() {
            return yesterday_count;
        }

        public void setYesterday_count(Integer yesterday_count) {
            this.yesterday_count = yesterday_count;
        }

        public String getServer_time() {
            return server_time;
        }

        public void setServer_time(String server_time) {
            this.server_time = server_time;
        }
    }

    public static class WithdrawalItem {
        private String date;
        private String name;
        private String gender;
        private String account_tail;
        private String amount;

        public String getDate() {
            return date;
        }

        public void setDate(String date) {
            this.date = date;
        }

        public String getName() {
            return name;
        }

        public void setName(String name) {
            this.name = name;
        }

        public String getGender() {
            return gender;
        }

        public void setGender(String gender) {
            this.gender = gender;
        }

        public String getAccount_tail() {
            return account_tail;
        }

        public void setAccount_tail(String account_tail) {
            this.account_tail = account_tail;
        }

        public String getAmount() {
            return amount;
        }

        public void setAmount(String amount) {
            this.amount = amount;
        }
    }
}
