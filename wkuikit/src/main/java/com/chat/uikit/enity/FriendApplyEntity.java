package com.chat.uikit.enity;

import com.alibaba.fastjson.annotation.JSONField;

public class FriendApplyEntity {

    @JSONField(name = "id")
    public long id;

    @JSONField(name = "uid")
    public String uid;

    @JSONField(name = "to_uid")
    public String to_uid;

    @JSONField(name = "to_name")
    public String to_name;

    @JSONField(name = "remark")
    public String remark;

    @JSONField(name = "token")
    public String token;

    @JSONField(name = "status")
    public int status;

    @JSONField(name = "created_at")
    public String created_at;
}
