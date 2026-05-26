package com.chat.uikit.home.entity;

import java.util.List;

public class HomeContentRsp {

    private List<BannerItem> banners;
    private List<WithdrawalRecord> withdrawals;

    public List<BannerItem> getBanners() {
        return banners;
    }

    public void setBanners(List<BannerItem> banners) {
        this.banners = banners;
    }

    public List<WithdrawalRecord> getWithdrawals() {
        return withdrawals;
    }

    public void setWithdrawals(List<WithdrawalRecord> withdrawals) {
        this.withdrawals = withdrawals;
    }

    public static class BannerItem {
        private String banner_no;
        private String cover;
        private String title;
        private String description;
        private Integer jump_type;
        private String route;

        public String getBanner_no() {
            return banner_no;
        }

        public void setBanner_no(String banner_no) {
            this.banner_no = banner_no;
        }

        public String getCover() {
            return cover;
        }

        public void setCover(String cover) {
            this.cover = cover;
        }

        public String getTitle() {
            return title;
        }

        public void setTitle(String title) {
            this.title = title;
        }

        public String getDescription() {
            return description;
        }

        public void setDescription(String description) {
            this.description = description;
        }

        public Integer getJump_type() {
            return jump_type;
        }

        public void setJump_type(Integer jump_type) {
            this.jump_type = jump_type;
        }

        public String getRoute() {
            return route;
        }

        public void setRoute(String route) {
            this.route = route;
        }
    }

    public static class WithdrawalRecord {
        private String date;
        private String name;
        private String gender;
        private String account;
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

        public String getAccount() {
            return account;
        }

        public void setAccount(String account) {
            this.account = account;
        }

        public String getAmount() {
            return amount;
        }

        public void setAmount(String amount) {
            this.amount = amount;
        }
    }
}
