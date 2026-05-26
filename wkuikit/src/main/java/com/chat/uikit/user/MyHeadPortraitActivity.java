package com.chat.uikit.user;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.text.TextUtils;
import android.widget.ImageView;
import android.widget.TextView;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;

import com.chat.base.WKBaseApplication;
import com.chat.base.act.WKCropImageActivity;
import com.chat.base.base.WKBaseActivity;
import com.chat.base.config.WKApiConfig;
import com.chat.base.config.WKConfig;
import com.chat.base.endpoint.EndpointManager;
import com.chat.base.entity.PopupMenuItem;
import com.chat.base.glide.ChooseMimeType;
import com.chat.base.glide.ChooseResult;
import com.chat.base.glide.GlideUtils;
import com.chat.base.net.HttpResponseCode;
import com.chat.base.utils.ImageUtils;
import com.chat.base.utils.WKDialogUtils;
import com.chat.base.utils.WKPermissions;
import com.chat.base.utils.WKReader;
import com.chat.uikit.R;
import com.chat.uikit.databinding.ActMyHeadPortraitLayoutBinding;
import com.chat.uikit.user.service.UserModel;
import com.xinbida.wukongim.WKIM;
import com.xinbida.wukongim.entity.WKChannel;
import com.xinbida.wukongim.entity.WKChannelType;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * 2020-06-29 23:35
 * 我的头像
 */
public class MyHeadPortraitActivity extends WKBaseActivity<ActMyHeadPortraitLayoutBinding> {
    @Override
    protected ActMyHeadPortraitLayoutBinding getViewBinding() {
        return ActMyHeadPortraitLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void setTitle(TextView titleTv) {
        titleTv.setText(R.string.head_portrait);
    }

    @Override
    protected int getRightIvResourceId(ImageView imageView) {
        return R.mipmap.ic_ab_other;
    }

    @Override
    protected void rightLayoutClick() {
        super.rightLayoutClick();
        showBottomDialog();
    }

    @Override
    protected void onResume() {
        super.onResume();
        WKBaseApplication.getInstance().disconnect = true;
    }

    @Override
    protected void initView() {
        WKChannel channel = WKIM.getInstance().getChannelManager().getChannel(WKConfig.getInstance().getUid(), WKChannelType.PERSONAL);
        String url = WKApiConfig.getAvatarUrl(WKConfig.getInstance().getUid());

        if (channel != null && !TextUtils.isEmpty(channel.channelID)) {
            GlideUtils.getInstance().showAvatarImg(this, channel.channelID, channel.channelType, channel.avatarCacheKey, wkVBinding.avatarIv);
        } else {
            GlideUtils.getInstance().showImg(this, url + "?width=500&height=500", wkVBinding.avatarIv);
        }
    }

    @Override
    protected void initListener() {
        wkVBinding.avatarIv.setOnLongClickListener(view1 -> {
            showBottomDialog();
            return true;
        });
    }

    private void showBottomDialog() {
        List<PopupMenuItem> list = new ArrayList<>();
        list.add(new PopupMenuItem(getString(R.string.update_avatar), R.mipmap.msg_edit, () -> {
            WKBaseApplication.getInstance().disconnect = false;
            chooseIMG();
        }));

        list.add(new PopupMenuItem(getString(R.string.save_img), R.mipmap.msg_download, () -> {
            String avatarURL = WKApiConfig.getAvatarUrl(WKConfig.getInstance().getUid());
            avatarURL = avatarURL + "?key=" + UUID.randomUUID().toString().replaceAll("-","");
            ImageUtils.getInstance().downloadImg(this, avatarURL, bitmap -> {
                if (bitmap != null) {
                    ImageUtils.getInstance().saveBitmap(MyHeadPortraitActivity.this, bitmap, true, path -> showToast(R.string.saved_album));
                }
            });
        }));
        ImageView rightIV = findViewById(R.id.titleRightIv);
        WKDialogUtils.getInstance().showScreenPopup(rightIV, list);
    }

    private void chooseIMG() {
        String desc = String.format(getString(R.string.file_permissions_des), getString(R.string.app_name));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            WKPermissions.getInstance().checkPermissions(new WKPermissions.IPermissionResult() {
                @Override
                public void onResult(boolean result) {
                    if (result) {
                        success();
                    }
                }

                @Override
                public void clickResult(boolean isCancel) {
                }
            }, this, desc, Manifest.permission.CAMERA);
        } else {
            WKPermissions.getInstance().checkPermissions(new WKPermissions.IPermissionResult() {
                @Override
                public void onResult(boolean result) {
                    if (result) {
                        success();
                    }
                }

                @Override
                public void clickResult(boolean isCancel) {
                }
            }, this, desc, Manifest.permission.CAMERA, Manifest.permission.WRITE_EXTERNAL_STORAGE,Manifest.permission.READ_EXTERNAL_STORAGE);
        }


    }

    private void success() {

        GlideUtils.getInstance().chooseIMG(MyHeadPortraitActivity.this, 1, true, ChooseMimeType.img, false,false, new GlideUtils.ISelectBack() {
            @Override
            public void onBack(List<ChooseResult> paths) {
                if (WKReader.isNotEmpty(paths)) {
                    String path = paths.get(0).path;
                    if (!TextUtils.isEmpty(path)) {
                        Intent intent = new Intent(MyHeadPortraitActivity.this, WKCropImageActivity.class);
                        intent.putExtra("path", path);
                        chooseResultLac.launch(intent);
                    }
                }
            }

            @Override
            public void onCancel() {

            }
        });

    }

    ActivityResultLauncher<Intent> chooseResultLac = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
        if (result.getResultCode() == RESULT_OK && result.getData() != null) {
            String path = result.getData().getStringExtra("path");
            UserModel.getInstance().uploadAvatar(path, code -> {
                if (code == HttpResponseCode.success) {
                    // 必须先刷新 channel，确保 avatarCacheKey 是最新值
                    WKChannel channel = WKIM.getInstance().getChannelManager().getChannel(WKConfig.getInstance().getUid(), WKChannelType.PERSONAL);
                    if (channel == null || TextUtils.isEmpty(channel.channelID)) {
                        channel = new WKChannel();
                        channel.channelType = WKChannelType.PERSONAL;
                        channel.channelID = WKConfig.getInstance().getUid();
                        WKIM.getInstance().getChannelManager().saveOrUpdateChannel(channel);
                    }
                    String newKey = UUID.randomUUID().toString().replace("-", "");
                    WKIM.getInstance().getChannelManager().updateAvatarCacheKey(WKConfig.getInstance().getUid(), WKChannelType.PERSONAL, newKey);
                    // updateAvatarCacheKey 可能未持久化到数据库，显式保存确保 avatarCacheKey 被持久化
                    channel.avatarCacheKey = newKey;
                    WKIM.getInstance().getChannelManager().saveOrUpdateChannel(channel);

                    // 清除旧的头像缓存，避免 Glide 加载到过期图片
                    GlideUtils.getInstance().loadAvatarSkipCache(this, channel.channelID, WKChannelType.PERSONAL, newKey, wkVBinding.avatarIv);
                    String rtcAvatarUrl = WKApiConfig.getAvatarUrl(WKConfig.getInstance().getUid()) + "?key=" + newKey;
                    EndpointManager.getInstance().invoke("updateRtcAvatarUrl", rtcAvatarUrl);
                    // 返回结果给 MyInfoActivity，告知头像已更新
                    Intent resultIntent = new Intent();
                    resultIntent.putExtra("avatar_updated", true);
                    setResult(RESULT_OK, resultIntent);
                    finish();
                }
            });
        }
    });
}
