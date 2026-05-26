package com.chat.uikit.fragment;

import android.content.Intent;
import android.text.TextUtils;

import com.chat.base.base.WKBaseFragment;
import com.chat.base.common.WKCommonModel;
import com.chat.base.config.WKConfig;
import com.chat.base.endpoint.EndpointCategory;
import com.chat.base.endpoint.EndpointManager;
import com.chat.base.endpoint.entity.PersonalInfoMenu;
import com.chat.base.net.HttpResponseCode;
import com.chat.base.ui.Theme;
import com.chat.base.utils.AndroidUtilities;
import com.chat.base.utils.DataCleanManager;
import com.chat.uikit.chat.SafeAdapterHelper;
import com.chat.base.utils.WKLogUtils;
import com.chat.base.utils.WKReader;
import com.chat.base.utils.singleclick.SingleClickUtil;
import com.chat.uikit.R;
import com.chat.uikit.databinding.FragMyLayoutBinding;
import com.chat.uikit.user.MyInfoActivity;
import com.xinbida.wukongim.entity.WKChannelType;

import java.util.ArrayList;
import java.util.List;

/**
 * 2019-11-12 14:58
 * 我的
 */
public class MyFragment extends WKBaseFragment<FragMyLayoutBinding> {
    private PersonalItemAdapter adapter;
    private static MyFragment instance;
    private String cacheSize = "";

    public static void updateCacheSize(String size) {
        if (instance == null) return;
        instance.cacheSize = size;
        if (instance.adapter == null) return;
        List<PersonalInfoMenu> data = instance.adapter.getData();
        for (int i = 0, size2 = data.size(); i < size2; i++) {
            if ("personal_center_clear_cache".equals(data.get(i).sid)) {
                data.get(i).cacheSizeText = size;
                final int index = i;
                SafeAdapterHelper.safeNotify(instance.wkVBinding.recyclerView, () -> instance.adapter.notifyItemChanged(index));
                break;
            }
        }
    }

    private void applyCacheSize() {
        if (TextUtils.isEmpty(cacheSize) || adapter == null) return;
        List<PersonalInfoMenu> data = adapter.getData();
        for (int i = 0, size = data.size(); i < size; i++) {
            if ("personal_center_clear_cache".equals(data.get(i).sid)) {
                data.get(i).cacheSizeText = cacheSize;
                final int index = i;
                SafeAdapterHelper.safeNotify(wkVBinding.recyclerView, () -> adapter.notifyItemChanged(index));
                break;
            }
        }
    }

    @Override
    protected FragMyLayoutBinding getViewBinding() {
        return FragMyLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void initView() {
        wkVBinding.recyclerView.setNestedScrollingEnabled(false);
        adapter = new PersonalItemAdapter(new ArrayList<>());
        initAdapter(wkVBinding.recyclerView, adapter);
        //设置数据item
        List<PersonalInfoMenu> endpoints = EndpointManager.getInstance().invokes(EndpointCategory.personalCenter, null);
        for (int i = 0; i < endpoints.size(); i++) {
            if (!TextUtils.isEmpty(endpoints.get(i).sid)
                    && endpoints.get(i).sid.equals("invite_code")
                    && WKConfig.getInstance().getAppConfig().register_invite_on == 0) {
                endpoints.remove(i);
                break;
            }
        }
        adapter.setList(endpoints);
        applyCacheSize();
    }

    @Override
    protected void initPresenter() {
        instance = this;
        wkVBinding.avatarView.setSize(90);
        wkVBinding.refreshLayout.setEnableOverScrollDrag(true);
        wkVBinding.refreshLayout.setEnableLoadMore(false);
        wkVBinding.refreshLayout.setEnableRefresh(false);
        Theme.setPressedBackground(wkVBinding.qrIv);
    }

    @Override
    protected void initListener() {
        adapter.setOnItemClickListener((adapter1, view, position) -> SingleClickUtil.determineTriggerSingleClick(view, view1 -> {
            PersonalInfoMenu menu = (PersonalInfoMenu) adapter1.getItem(position);
            if (menu != null && menu.iPersonalInfoMenuClick != null) {
                if ("personal_center_logout".equals(menu.sid)) {
                    menu.setActivity(getActivity());
                }
                menu.iPersonalInfoMenuClick.onClick();
            }
        }));
        SingleClickUtil.onSingleClick(wkVBinding.avatarView, view -> gotoMyInfo());
        SingleClickUtil.onSingleClick(wkVBinding.qrIv, view -> gotoMyInfo());
    }

    void gotoMyInfo() {
//        String str = WKDeviceUtils.getSignature(getActivity());
//        Log.e("签名",str+"");
        startActivity(new Intent(getActivity(), MyInfoActivity.class));
    }

    @Override
    public void onResume() {
        super.onResume();
        wkVBinding.nameTv.setText(WKConfig.getInstance().getUserInfo().name);
        wkVBinding.avatarView.showAvatar(WKConfig.getInstance().getUid(), WKChannelType.PERSONAL);
        if (null != adapter) {
            try {
                WKCommonModel.getInstance().getAppNewVersion(false, version -> {
                    int index = -1;
                    for (int i = 0; i < adapter.getData().size(); i++) {
                        if (getString(R.string.currency).equals(adapter.getData().get(i).text)) {
                            index = i;
                            break;
                        }
                    }
                    if (index != -1) {
                        final int idx = index;
                        if (version != null && !TextUtils.isEmpty(version.download_url)) {
                            if (!adapter.getData().get(idx).isNewVersionIv) {
                                adapter.getData().get(idx).setIsNewVersionIv(true);
                                SafeAdapterHelper.safeNotify(wkVBinding.recyclerView, () -> adapter.notifyItemChanged(idx));
                            }
                        } else if (adapter.getData().get(idx).isNewVersionIv) {
                            adapter.getData().get(idx).setIsNewVersionIv(false);
                            SafeAdapterHelper.safeNotify(wkVBinding.recyclerView, () -> adapter.notifyItemChanged(idx));
                        }
                    }
                });
            } catch (Exception e) {
                WKLogUtils.w("检查新版本错误");
            }
        }
        loadCacheSize();
        WKCommonModel.getInstance().getAppConfig((code, msg, wkappConfig) -> {
            if (code == HttpResponseCode.success) {
                if (adapter == null || WKReader.isEmpty(adapter.getData())) {
                    return;
                }
                if (wkappConfig.register_invite_on == 0) {
                    for (int i = 0; i < adapter.getData().size(); i++) {
                        if (!TextUtils.isEmpty(adapter.getData().get(i).sid) && adapter.getData().get(i).sid.equals("invite_code")) {
                            final int idx = i;
                            SafeAdapterHelper.safeNotify(wkVBinding.recyclerView, () -> adapter.removeAt(idx));
                            break;
                        }
                    }
                } else {
                    List<PersonalInfoMenu> endpoints = EndpointManager.getInstance().invokes(EndpointCategory.personalCenter, null);
                    SafeAdapterHelper.safeNotify(wkVBinding.recyclerView, () -> adapter.setList(endpoints));
                    applyCacheSize();
                }
            }
        });
    }

    private void loadCacheSize() {
        new Thread(() -> {
            try {
                String rawSize = DataCleanManager.getTotalCacheSize(getActivity());
                final String cacheSize = rawSize.equalsIgnoreCase("0.0Byte") ? "0.00M" : rawSize;
                AndroidUtilities.runOnUIThread(() -> updateCacheSize(cacheSize));
            } catch (Exception e) {
                WKLogUtils.e("获取图片缓存大小错误");
            }
        }).start();
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        if (instance == this) {
            instance = null;
        }
    }
}
