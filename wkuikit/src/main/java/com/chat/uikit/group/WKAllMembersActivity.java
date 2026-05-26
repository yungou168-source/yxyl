package com.chat.uikit.group;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.PopupMenu;
import android.widget.TextView;

import androidx.annotation.NonNull;

import com.chat.base.base.WKBaseActivity;
import com.chat.base.config.WKConfig;
import com.chat.base.entity.WKChannelCustomerExtras;
import com.chat.base.msgitem.WKChannelMemberRole;
import com.chat.base.utils.WKReader;
import com.chat.base.utils.WKTimeUtils;
import com.chat.base.utils.SoftKeyboardUtils;
import com.chat.base.utils.singleclick.SingleClickUtil;
import com.chat.uikit.R;
import com.chat.uikit.chat.search.member.SearchWithMemberActivity;
import com.chat.uikit.databinding.ActAllMemberLayoutBinding;
import com.chat.uikit.enity.AllGroupMemberEntity;
import com.chat.uikit.enity.OnlineUser;
import com.chat.uikit.group.adapter.AllMembersAdapter;
import com.chat.uikit.group.service.GroupPresenter;
import com.chat.uikit.group.views.MuteDurationBottomSheet;
import com.chat.uikit.user.UserDetailActivity;
import com.chat.uikit.user.service.UserModel;
import com.chat.uikit.group.DeleteGroupMemberActivity;
import com.scwang.smart.refresh.layout.api.RefreshLayout;
import com.scwang.smart.refresh.layout.listener.OnRefreshLoadMoreListener;
import com.xinbida.wukongim.WKIM;
import com.xinbida.wukongim.entity.WKChannel;
import com.xinbida.wukongim.entity.WKChannelExtras;
import com.xinbida.wukongim.entity.WKChannelMember;
import com.xinbida.wukongim.entity.WKChannelType;

import java.util.ArrayList;
import java.util.List;

/**
 * 2020-12-11 15:15
 * 所有成员
 */
public class WKAllMembersActivity extends WKBaseActivity<ActAllMemberLayoutBinding> {

    private AllMembersAdapter adapter;
    private int page = 1;
    String channelID;
    byte channelType;
    private String searchKey;
    private TextView titleTv;
    private int groupType = 0;
    private boolean searchMessage;
    private int memberRole;
    private GroupPresenter presenter;

    @Override
    protected ActAllMemberLayoutBinding getViewBinding() {
        return ActAllMemberLayoutBinding.inflate(getLayoutInflater());
    }

    @SuppressLint("StringFormatMatches")
    @Override
    protected void setTitle(TextView titleTv) {
        this.titleTv = titleTv;
    }

    @Override
    protected void initPresenter() {
        presenter = new GroupPresenter(this);
    }

    @Override
    protected void initView() {
        if (getIntent().hasExtra("searchMessage")) {
            searchMessage = getIntent().getBooleanExtra("searchMessage", false);
        }
        channelID = getIntent().getStringExtra("channelID");
        channelType = getIntent().getByteExtra("channelType", WKChannelType.GROUP);
        adapter = new AllMembersAdapter();
        initAdapter(wkVBinding.recyclerView, adapter);


    }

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
                page = 1;
                getData();
            }
        });
        wkVBinding.searchEt.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        wkVBinding.searchEt.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH) {
                SoftKeyboardUtils.getInstance().hideSoftKeyboard(WKAllMembersActivity.this);
                return true;
            }

            return false;
        });
        wkVBinding.searchEt.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence charSequence, int i, int i1, int i2) {

            }

            @Override
            public void onTextChanged(CharSequence charSequence, int i, int i1, int i2) {

            }

            @Override
            public void afterTextChanged(Editable editable) {
                searchKey = editable.toString();
                page = 1;
                adapter.setSearchKey(searchKey);
                getData();
            }
        });
        adapter.setOnItemClickListener((adapter1, view1, position) -> SingleClickUtil.determineTriggerSingleClick(view1, view2 -> {
            AllGroupMemberEntity entity = adapter.getItem(position);
            if (entity != null) {
                WKChannelMember member = entity.getChannelMember();
                if (searchMessage) {
                    Intent intent = new Intent(this, SearchWithMemberActivity.class);
                    intent.putExtra("channelID", channelID);
                    intent.putExtra("fromUID", member.memberUID);
                    startActivity(intent);
                } else {
                    // If current user is admin/owner and clicked member is normal, show action menu
                    if (memberRole != WKChannelMemberRole.normal && member.role == WKChannelMemberRole.normal) {
                        showMemberActionMenu(entity, view1);
                    } else {
                        Intent intent = new Intent(this, UserDetailActivity.class);
                        intent.putExtra("uid", member.memberUID);
                        intent.putExtra("groupID", member.channelID);
                        startActivity(intent);
                    }
                }
            }
        }));
    }

    @Override
    protected void initData() {
        super.initData();
        // Initialize member role
        WKChannelMember myMember = WKIM.getInstance().getChannelMembersManager().getMember(channelID, channelType, WKConfig.getInstance().getUid());
        if (myMember != null) {
            memberRole = myMember.role;
        }
        int count = WKIM.getInstance().getChannelMembersManager().getMemberCount(channelID, channelType);
        if (searchMessage) {
            titleTv.setText(R.string.uikit_search_with_member);
        } else {
            titleTv.setText(String.format(getString(R.string.group_members), count + ""));
        }
        WKChannel channel = WKIM.getInstance().getChannelManager().getChannel(channelID, channelType);
        if (channel != null && channel.remoteExtraMap != null) {
            if (channel.remoteExtraMap.containsKey(WKChannelExtras.groupType)) {
                Object groupTypeObject = channel.remoteExtraMap.get(WKChannelExtras.groupType);
                if (groupTypeObject instanceof Integer) {
                    groupType = (int) groupTypeObject;
                }
            }
            Object memberCountObject = channel.remoteExtraMap.get(WKChannelCustomerExtras.memberCount);
            if (memberCountObject instanceof Integer) {
                count = (int) memberCountObject;
                if (searchMessage) {
                    titleTv.setText(R.string.uikit_search_with_member);
                } else {
                    titleTv.setText(String.format(getString(R.string.group_members), count + ""));
                }
            }
        }
        getData();
    }

    private void getData() {
        WKIM.getInstance().getChannelMembersManager().getWithPageOrSearch(channelID, channelType, searchKey, page, 50, (list, b) -> {
            if (groupType == 0)
                resortData(list);
            else {
                if (b) {
                    resortData(list);
                }
            }
        });
    }

    private void resortData(List<WKChannelMember> list) {
        if (WKReader.isNotEmpty(list)) {
            wkVBinding.refreshLayout.setEnableLoadMore(true);
            List<String> uidList = new ArrayList<>();
            for (WKChannelMember member : list) {
                uidList.add(member.memberUID);
            }
            UserModel.getInstance().getOnlineUsers(uidList, (code, msg, onlineUserList) -> {
                wkVBinding.refreshLayout.finishLoadMore();
                if (WKReader.isNotEmpty(list)) {

                    List<AllGroupMemberEntity> allList = new ArrayList<>();
                    for (WKChannelMember member : list) {
                        int online = 0;
                        String lastOfflineTime = "";
                        String lastOnlineTime = "";
                        for (OnlineUser onlineUser : onlineUserList) {
                            if (onlineUser.getUid().equals(member.memberUID)) {
                                online = onlineUser.getOnline();
                                lastOnlineTime =
                                        WKTimeUtils.getInstance().getOnlineTime(onlineUser.getLast_offline());
                                lastOfflineTime = WKTimeUtils.getInstance()
                                        .getShowDateAndMinute(onlineUser.getLast_offline() * 1000L);
                            }
                        }
                        AllGroupMemberEntity entity = new AllGroupMemberEntity(member, online, lastOfflineTime, lastOnlineTime);
                        allList.add(entity);
                    }
                    if (page == 1) {
                        adapter.setList(allList);
                    } else {
                        adapter.addData(allList);
                    }

                }
            });
        } else {
            if (page == 1) {
                adapter.setList(new ArrayList<>());
            } else {
                wkVBinding.refreshLayout.finishLoadMore();
                wkVBinding.refreshLayout.setEnableLoadMore(false);
            }
        }
    }

    private void showMemberActionMenu(AllGroupMemberEntity entity, View anchorView) {
        WKChannelMember member = entity.getChannelMember();
        if (member == null) return;

        PopupMenu popupMenu = new PopupMenu(this, anchorView);
        popupMenu.getMenu().add(0, 1, 0, R.string.view_user_info);

        // 禁言/解禁（仅对普通成员且当前用户是管理员/群主时显示）
        if (memberRole != WKChannelMemberRole.normal && member.role == WKChannelMemberRole.normal) {
            long now = System.currentTimeMillis() / 1000;
            long forbiddenExpirTime = member.forbiddenExpirationTime;
            if (forbiddenExpirTime > now || forbiddenExpirTime == -1) {
                popupMenu.getMenu().add(0, 2, 0, R.string.unmute_member);
            } else {
                popupMenu.getMenu().add(0, 2, 0, R.string.mute_member);
            }
        }

        // 删除成员（仅管理员/群主且不是群主本人）
        if (memberRole != WKChannelMemberRole.normal && member.role != WKChannelMemberRole.admin) {
            popupMenu.getMenu().add(0, 3, 0, R.string.delete_group_members);
        }

        popupMenu.setOnMenuItemClickListener(item -> {
            switch (item.getItemId()) {
                case 1:
                    // 查看资料
                    Intent intent = new Intent(this, UserDetailActivity.class);
                    intent.putExtra("uid", member.memberUID);
                    intent.putExtra("groupID", channelID);
                    startActivity(intent);
                    return true;
                case 2: {
                    // 禁言/解禁
                    long now = System.currentTimeMillis() / 1000;
                    long forbiddenExpirTime = member.forbiddenExpirationTime;
                    if (forbiddenExpirTime > now || forbiddenExpirTime == -1) {
                        // 解除禁言
                        presenter.forbiddenWithMember(channelID, member.memberUID, 0);
                    } else {
                        // 显示禁言时长选择
                        showMuteDurationBottomSheet(member.memberUID);
                    }
                    return true;
                }
                case 3:
                    // 删除成员（复用现有 DeleteGroupMemberActivity）
                    Intent delIntent = new Intent(this, DeleteGroupMemberActivity.class);
                    delIntent.putExtra("groupID", channelID);
                    delIntent.putExtra("uid", member.memberUID);
                    startActivity(delIntent);
                    return true;
                default:
                    return false;
            }
        });
        popupMenu.show();
    }

    private void showMuteDurationBottomSheet(String memberUID) {
        MuteDurationBottomSheet bottomSheet = new MuteDurationBottomSheet();
        bottomSheet.setOnDurationSelectedListener(muteKey -> {
            presenter.forbiddenWithMember(channelID, memberUID, muteKey);
        });
        bottomSheet.show(getSupportFragmentManager(), "mute_duration");
    }

}
