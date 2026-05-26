package com.chat.wkrtc;

import com.chat.wkrtc.entity.RtcTokenResponse;

import io.reactivex.rxjava3.core.Observable;
import retrofit2.http.GET;
import retrofit2.http.Query;

/**
 * RTC 通话相关 API
 * LiveKit Token 获取接口
 */
public interface RtcService {

    /**
     * 获取 LiveKit RTC 通话 Token
     *
     * @param roomId   房间名（必填）
     * @param identity 用户身份标识（可选，默认使用当前登录用户 uid）
     * @param name     用户显示名称（可选）
     * @return 包含 token 和 ws_url 的响应
     */
    @GET("user/rtc/token")
    Observable<RtcTokenResponse> getRtcToken(
            @Query("room_id") String roomId,
            @Query("identity") String identity,
            @Query("name") String name
    );
}
