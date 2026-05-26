package com.chat.uikit.wallet.entity;

/**
 * 2026-05-17
 * 提现响应实体
 */
public class WithdrawRsp {
    private int code;
    private String msg;
    private WithdrawData data;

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

    public WithdrawData getData() {
        return data;
    }

    public void setData(WithdrawData data) {
        this.data = data;
    }

    public static class WithdrawData {
        private String withdraw_no;
        private String amount;
        private String status;
        private String create_time;

        public String getWithdrawNo() {
            return withdraw_no;
        }

        public void setWithdrawNo(String withdrawNo) {
            this.withdraw_no = withdrawNo;
        }

        public String getAmount() {
            return amount;
        }

        public void setAmount(String amount) {
            this.amount = amount;
        }

        public String getStatus() {
            return status;
        }

        public void setStatus(String status) {
            this.status = status;
        }

        public String getCreateTime() {
            return create_time;
        }

        public void setCreateTime(String createTime) {
            this.create_time = createTime;
        }
    }
}
