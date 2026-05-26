package com.chat.uikit.group;

import android.annotation.SuppressLint;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.EditText;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.LinearLayoutManager;

import com.chat.base.base.WKBaseActivity;
import com.chat.base.config.WKConfig;
import com.chat.base.msgitem.WKChannelMemberRole;
import com.chat.base.net.HttpResponseCode;
import com.chat.base.utils.SoftKeyboardUtils;
import com.chat.base.utils.WKReader;
import com.chat.uikit.R;
import com.chat.uikit.contacts.ChooseUserSelectedAdapter;
import com.chat.uikit.contacts.FriendUIEntity;
import com.chat.uikit.databinding.ActSetGroupAdminLayoutBinding;
import com.chat.uikit.group.adapter.SetGroupAdminAdapter;
import com.chat.uikit.group.service.GroupModel;
import com.scwang.smart.refresh.layout.api.RefreshLayout;
import com.scwang.smart.refresh.layout.listener.OnRefreshLoadMoreListener;
import com.xinbida.wukongim.WKIM;
import com.xinbida.wukongim.entity.WKChannel;
import com.xinbida.wukongim.entity.WKChannelMember;
import com.xinbida.wukongim.entity.WKChannelType;

import java.util.ArrayList;
import java.util.List;

/**
 * 2024-01-01 00:00
 * 设置群管理员
 */
public class SetGroupAdminActivity extends WKBaseActivity<ActSetGroupAdminLayoutBinding> {
    private SetGroupAdminAdapter groupMemberAdapter;
    private ChooseUserSelectedAdapter selectedAdapter;
    private String groupId;
    private TextView rightTv;
    private String searchKey = "";
    private int page = 1;
    private Runnable onAllDone;
    private Runnable handleRemove;

    @Override
    protected ActSetGroupAdminLayoutBinding getViewBinding() {
        return ActSetGroupAdminLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void setTitle(TextView titleTv) {
        titleTv.setText(R.string.set_group_admin);
    }

    @Override
    protected String getRightTvText(TextView textView) {
        this.rightTv = textView;
        return getString(R.string.sure);
    }

    @Override
    protected void rightLayoutClick() {
        super.rightLayoutClick();
        List<FriendUIEntity> selectedList = new ArrayList<>();
        for (int i = 0, size = selectedAdapter.getData().size(); i < size; i++) {
            if (selectedAdapter.getData().get(i).itemType == 0) {
                selectedList.add(selectedAdapter.getData().get(i));
            }
        }

        if (WKReader.isEmpty(selectedList)) {
            return;
        }

        List<String> setAdminUids = new ArrayList<>();
        List<String> removeAdminUids = new ArrayList<>();

        for (int i = 0, size = selectedList.size(); i < size; i++) {
            String uid = selectedList.get(i).channel.channelID;
            WKChannelMember member = WKIM.getInstance().getChannelMembersManager().getMember(groupId, WKChannelType.GROUP, uid);
            if (member != null && member.role == WKChannelMemberRole.manager) {
                removeAdminUids.add(uid);
            } else {
                setAdminUids.add(uid);
            }
        }

        if (WKReader.isEmpty(setAdminUids) && WKReader.isEmpty(removeAdminUids)) {
            return;
        }

        showTitleRightLoading();

        onAllDone = () -> {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                SoftKeyboardUtils.getInstance().hideSoftKeyboard(SetGroupAdminActivity.this);
                setResult(RESULT_OK);
                finish();
            }, 500);
        };

        handleRemove = () -> {
            if (WKReader.isNotEmpty(removeAdminUids)) {
                GroupModel.getInstance().removeGroupManagers(groupId, removeAdminUids, (code, msg) -> {
                    if (code == HttpResponseCode.success) {
                        handleSetAdmin(setAdminUids);
                    } else {
                        hideTitleRightLoading();
                        showToast(msg);
                    }
                });
            } else {
                handleSetAdmin(setAdminUids);
            }
        };

        handleRemove();
    }

    private void handleSetAdmin(List<String> setAdminUids) {
        if (WKReader.isNotEmpty(setAdminUids)) {
            GroupModel.getInstance().setGroupManagers(groupId, setAdminUids, (code, msg) -> {
                hideTitleRightLoading();
                if (code == HttpResponseCode.success) {
                    onAllDone.run();
                } else {
                    showToast(msg);
                }
            });
        } else {
            hideTitleRightLoading();
            onAllDone.run();
        }
    }

    @Override
    protected void initView() {
        groupId = getIntent().getStringExtra("groupId");
        groupMemberAdapter = new SetGroupAdminAdapter(new ArrayList<>());
        initAdapter(wkVBinding.recyclerView, groupMemberAdapter);

        selectedAdapter = new ChooseUserSelectedAdapter(new ChooseUserSelectedAdapter.IGetEdit() {
            @Override
            public void onDeleted(String uid) {
                for (int i = 0, size = groupMemberAdapter.getData().size(); i < size; i++) {
                    if (groupMemberAdapter.getData().get(i).member.memberUID.equals(uid)) {
                        groupMemberAdapter.getData().get(i).checked = 0;
                        groupMemberAdapter.notifyItemChanged(i, groupMemberAdapter.getData().get(i));
                        break;
                    }
                }
                new Handler().postDelayed(() -> updateRightTv(), 300);
            }

            @Override
            public void searchUser(String key) {
                page = 1;
                searchKey = key;
                groupMemberAdapter.setSearch(searchKey);
                wkVBinding.refreshLayout.setEnableLoadMore(true);
                getData();
            }
        });
        FriendUIEntity ui = new FriendUIEntity(new WKChannel("", WKChannelType.PERSONAL));
        ui.itemType = 1;
        selectedAdapter.addData(ui);
        wkVBinding.selectUserRecyclerView.setLayoutManager(new LinearLayoutManager(this, LinearLayoutManager.HORIZONTAL, false));
        wkVBinding.selectUserRecyclerView.setAdapter(selectedAdapter);
    }

    private void updateRightTv() {
        int count = 0;
        for (int i = 0, size = selectedAdapter.getData().size(); i < size; i++) {
            if (selectedAdapter.getData().get(i).itemType == 0) {
                String uid = selectedAdapter.getData().get(i).channel.channelID;
                WKChannelMember member = WKIM.getInstance().getChannelMembersManager().getMember(groupId, WKChannelType.GROUP, uid);
                if (member != null && member.role == WKChannelMemberRole.manager) {
                    continue;
                }
                count++;
            }
        }
        if (count > 0) {
            rightTv.setText(String.format("%s(%s)", getString(R.string.sure), count));
            rightTv.setVisibility(View.VISIBLE);
            showTitleRightView();
        } else {
            rightTv.setText(R.string.sure);
            rightTv.setVisibility(View.INVISIBLE);
            hideTitleRightView();
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    @Override
    protected void initListener() {
        wkVBinding.refreshLayout.setEnableRefresh(false);
        wkVBinding.refreshLayout.setOnRefreshLoadMoreListener(new OnRefreshLoadMoreListener() {
            @Override
            public void onLoadMore(@NonNull RefreshLayout refreshLayout) {
                page++;
                getData();
            }

            @Override
            public void onRefresh(@NonNull RefreshLayout refreshLayout) {
            }
        });
        selectedAdapter.setOnItemClickListener((adapter, view, position) -> {
            FriendUIEntity userEntity = selectedAdapter.getItem(position);
            if (userEntity != null && userEntity.itemType == 0) {
                if (!userEntity.isSetDelete) {
                    userEntity.isSetDelete = true;
                    selectedAdapter.notifyItemChanged(position, userEntity);
                    return;
                }
                for (int i = 0, size = groupMemberAdapter.getData().size(); i < size; i++) {
                    if (groupMemberAdapter.getData().get(i).member.memberUID.equalsIgnoreCase(userEntity.channel.channelID) && groupMemberAdapter.getData().get(i).isCanCheck == 1) {
                        groupMemberAdapter.getData().get(i).checked = groupMemberAdapter.getData().get(i).checked == 1 ? 0 : 1;
                        groupMemberAdapter.notifyItemChanged(i, groupMemberAdapter.getData().get(i));
                        break;
                    }
                }
                for (int i = 0, size = selectedAdapter.getData().size(); i < size; i++) {
                    selectedAdapter.getData().get(i).isSetDelete = false;
                }
                selectedAdapter.removeAt(position);
                updateRightTv();
            }
        });
        groupMemberAdapter.setOnItemClickListener((adapter, view1, position) -> {
            GroupMemberEntity groupMemberEntity = (GroupMemberEntity) adapter.getItem(position);
            if (groupMemberEntity != null) {
                groupMemberEntity.checked = groupMemberEntity.checked == 1 ? 0 : 1;

                if (groupMemberEntity.checked == 1) {
                    groupMemberEntity.isSetDelete = false;
                    WKChannel channel = new WKChannel();
                    channel.channelName = groupMemberEntity.member.memberName;
                    channel.channelRemark = groupMemberEntity.member.memberRemark;
                    channel.channelID = groupMemberEntity.member.memberUID;
                    channel.channelType = WKChannelType.PERSONAL;
                    channel.avatar = groupMemberEntity.member.memberAvatar;
                    channel.avatarCacheKey = groupMemberEntity.member.memberAvatarCacheKey;
                    FriendUIEntity uiEntity = new FriendUIEntity(channel);
                    uiEntity.isSetDelete = false;
                    selectedAdapter.addData(selectedAdapter.getData().size() - 1, uiEntity);
                    wkVBinding.selectUserRecyclerView.scrollToPosition(selectedAdapter.getData().size() - 1);
                } else {
                    for (int i = 0, size = selectedAdapter.getData().size(); i < size; i++) {
                        if (selectedAdapter.getData().get(i).channel.channelID.equalsIgnoreCase(groupMemberEntity.member.memberUID)) {
                            selectedAdapter.removeAt(i);
                            break;
                        }
                    }
                }
                selectedAdapter.notifyItemChanged(selectedAdapter.getData().size() - 1, selectedAdapter.getData().get(selectedAdapter.getData().size() - 1));
                SoftKeyboardUtils.getInstance().hideSoftKeyboard(this);
                adapter.notifyItemChanged(position, groupMemberEntity);
                updateRightTv();
            }
        });

        wkVBinding.selectUserRecyclerView.setOnTouchListener((view, motionEvent) -> {
            View childView = wkVBinding.selectUserRecyclerView.getChildAt(selectedAdapter.getData().size() - 1);
            if (childView != null) {
                EditText editText = childView.findViewById(R.id.searchEt);
                if (editText != null) {
                    SoftKeyboardUtils.getInstance().showSoftKeyBoard(SetGroupAdminActivity.this, editText);
                }
            }
            return false;
        });
    }

    @Override
    protected void initData() {
        super.initData();
        getData();
    }

    private void getData() {
        WKIM.getInstance().getChannelMembersManager().getWithPageOrSearch(groupId, WKChannelType.GROUP, searchKey, page, 50, (list, b) -> {
            resortData(list);
        });
    }

    private void resortData(List<WKChannelMember> list) {
        String loginUID = WKConfig.getInstance().getUid();
        int loginMemberRole = 0;
        WKChannelMember loginUserMember = WKIM.getInstance().getChannelMembersManager().getMember(groupId, WKChannelType.GROUP, loginUID);
        if (loginUserMember != null) {
            loginMemberRole = loginUserMember.role;
        }

        // Only creator can set admins
        if (loginMemberRole != WKChannelMemberRole.admin) {
            return;
        }

        List<GroupMemberEntity> tempList = new ArrayList<>();
        for (int i = 0, size = list.size(); i < size; i++) {
            // Skip self
            if (loginUID.equals(list.get(i).memberUID)) continue;
            // Skip other admins (only creator can manage admins)
            if (list.get(i).role == WKChannelMemberRole.admin) continue;
            if (list.get(i).role == WKChannelMemberRole.manager) continue;

            GroupMemberEntity entity = new GroupMemberEntity(list.get(i));
            for (int j = 0, len = selectedAdapter.getData().size(); j < len; j++) {
                if (list.get(i).memberUID.equals(selectedAdapter.getData().get(j).channel.channelID)) {
                    entity.checked = 1;
                    break;
                }
            }
            tempList.add(entity);
        }

        wkVBinding.refreshLayout.finishLoadMore();
        if (WKReader.isEmpty(tempList)) {
            wkVBinding.refreshLayout.finishLoadMoreWithNoMoreData();
        }
        if (page == 1) {
            groupMemberAdapter.setList(tempList);
        } else {
            groupMemberAdapter.addData(tempList);
        }
    }
}
