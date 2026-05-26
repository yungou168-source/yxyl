package com.chat.uikit.home;

import androidx.annotation.NonNull;

import com.chat.base.base.WKBaseModel;
import com.chat.base.net.IRequestResultListener;
import com.chat.uikit.home.entity.HomeContentRsp;

import java.util.List;

import io.reactivex.rxjava3.core.Observable;
import retrofit2.http.GET;

/**
 * 首页轮播图Model
 * GET /v1/workplace/banner
 */
public class HomeBannerModel extends WKBaseModel {

    public interface HomeBannerService {
        @GET("workplace/banner")
        Observable<List<HomeContentRsp.BannerItem>> getBanners();
    }

    public interface IHomeBanner {
        void onResult(int code, String msg, List<HomeContentRsp.BannerItem> banners);
    }

    public void getBanners(@NonNull IHomeBanner listener) {
        request(createService(HomeBannerService.class).getBanners(), new IRequestResultListener<List<HomeContentRsp.BannerItem>>() {
            @Override
            public void onSuccess(List<HomeContentRsp.BannerItem> result) {
                if (result != null) {
                    listener.onResult(200, "", result);
                } else {
                    listener.onResult(200, "", null);
                }
            }

            @Override
            public void onFail(int code, String msg) {
                listener.onResult(code, msg, null);
            }
        });
    }
}
