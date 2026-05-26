package com.chat.uikit.home;

import androidx.annotation.NonNull;

import com.chat.base.base.WKBaseModel;
import com.chat.base.net.IRequestResultListener;
import com.chat.uikit.home.entity.HomeContentRsp;

import io.reactivex.rxjava3.core.Observable;
import retrofit2.http.GET;

/**
 * 首页内容Model
 */
public class HomeContentModel extends WKBaseModel {

    public interface HomeContentService {
        @GET("home/content")
        Observable<HomeContentRsp> getHomeContent();
    }

    public interface IHomeContent {
        void onResult(int code, String msg, HomeContentRsp data);
    }

    public void getHomeContent(@NonNull IHomeContent listener) {
        request(createService(HomeContentService.class).getHomeContent(), new IRequestResultListener<HomeContentRsp>() {
            @Override
            public void onSuccess(HomeContentRsp result) {
                listener.onResult(200, "", result);
            }

            @Override
            public void onFail(int code, String msg) {
                listener.onResult(code, msg, null);
            }
        });
    }
}
