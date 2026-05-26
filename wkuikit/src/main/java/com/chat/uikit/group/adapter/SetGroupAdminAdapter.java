package com.chat.uikit.group.adapter;

import android.text.TextUtils;
import android.view.View;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import com.chad.library.adapter.base.BaseQuickAdapter;
import com.chad.library.adapter.base.viewholder.BaseViewHolder;
import com.chat.base.msgitem.WKChannelMemberRole;
import com.chat.base.ui.Theme;
import com.chat.base.ui.components.AvatarView;
import com.chat.base.ui.components.CheckBox;
import com.chat.base.ui.components.RoundTextView;
import com.chat.base.utils.AndroidUtilities;
import com.chat.base.utils.StringUtils;
import com.chat.uikit.R;
import com.chat.uikit.group.GroupMemberEntity;
import com.xinbida.wukongim.entity.WKChannelType;

import java.util.List;

/**
 * 2024-01-01 00:00
 * 设置群管理员
 */
public class SetGroupAdminAdapter extends BaseQuickAdapter<GroupMemberEntity, BaseViewHolder> {
    private String searchKey;

    public SetGroupAdminAdapter(@Nullable List<GroupMemberEntity> data) {
        super(R.layout.item_set_group_admin_layout, data);
    }

    @Override
    protected void convert(@NonNull BaseViewHolder holder, GroupMemberEntity item, @NonNull List<?> payloads) {
        super.convert(holder, item, payloads);
        GroupMemberEntity entity = (GroupMemberEntity) payloads.get(0);
        if (entity != null) {
            CheckBox checkBox = holder.getView(R.id.checkBox);
            checkBox.setChecked(entity.checked == 1, true);
            checkBox.setHasBorder(entity.checked == 1);
            checkBox.setDrawBackground(entity.checked == 1);
        }
    }

    @Override
    protected void convert(@NonNull BaseViewHolder helper, GroupMemberEntity item) {
        CheckBox checkBox = helper.getView(R.id.checkBox);
        checkBox.setResId(getContext(), R.mipmap.round_check2);
        checkBox.setDrawBackground(item.checked == 1);
        checkBox.setHasBorder(true);
        checkBox.setBorderColor(ContextCompat.getColor(getContext(), R.color.layoutColor));
        checkBox.setSize(24);
        checkBox.setStrokeWidth(AndroidUtilities.dp(2));
        checkBox.setColor(
                item.checked != 2 ? Theme.colorAccount : Theme.colorAccountDisable,
                ContextCompat.getColor(getContext(), R.color.layoutColor)
        );
        checkBox.setVisibility(View.VISIBLE);
        checkBox.setEnabled(item.checked != 2);
        checkBox.setChecked(item.checked == 1, true);

        String showName = item.member.remark;
        if (TextUtils.isEmpty(showName)) {
            showName = TextUtils.isEmpty(item.member.memberRemark) ? item.member.memberName : item.member.memberRemark;
        }

        AvatarView avatarView = helper.getView(R.id.avatarView);
        avatarView.showAvatar(item.member.memberUID, WKChannelType.PERSONAL, item.member.memberAvatarCacheKey);

        RoundTextView roleTv = helper.getView(R.id.roleTv);
        if (item.member.role == WKChannelMemberRole.admin) {
            roleTv.setVisibility(View.VISIBLE);
            roleTv.setText(R.string.group_owner);
            roleTv.setBackGroundColor(ContextCompat.getColor(getContext(), R.color.colorFFC107));
        } else if (item.member.role == WKChannelMemberRole.manager) {
            roleTv.setVisibility(View.VISIBLE);
            roleTv.setText(R.string.group_manager);
            roleTv.setBackGroundColor(Theme.colorAccount);
        } else {
            roleTv.setVisibility(View.GONE);
        }

        if (!TextUtils.isEmpty(searchKey)) {
            helper.setText(R.id.nameTv, StringUtils.findSearch(Theme.colorAccount, showName, searchKey));
        } else {
            helper.setText(R.id.nameTv, showName);
        }
    }

    public void setSearch(String searchKey) {
        this.searchKey = searchKey;
        notifyItemRangeChanged(0, getData().size());
    }
}
