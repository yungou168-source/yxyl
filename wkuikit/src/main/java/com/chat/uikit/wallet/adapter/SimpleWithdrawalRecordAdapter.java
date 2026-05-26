package com.chat.uikit.wallet.adapter;

import android.content.Context;
import android.text.TextUtils;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.alibaba.fastjson.JSON;
import com.chat.uikit.R;
import com.chat.uikit.wallet.entity.WithdrawalRecord;

import java.util.ArrayList;
import java.util.List;

/**
 * 提现记录列表适配器（与新版 APK 保持一致）
 * 直接操作 LinearLayout，不是 RecyclerView
 */
public class SimpleWithdrawalRecordAdapter {

    private final Context context;
    private final List<WithdrawalRecord> records = new ArrayList<>();

    public SimpleWithdrawalRecordAdapter(Context context) {
        this.context = context;
    }

    public void setData(List<WithdrawalRecord> newData) {
        records.clear();
        if (newData == null || newData.isEmpty()) {
            return;
        }
        for (Object obj : newData) {
            if (obj instanceof WithdrawalRecord) {
                records.add((WithdrawalRecord) obj);
            } else if (obj != null) {
                try {
                    WithdrawalRecord record = JSON.parseObject(obj.toString(), WithdrawalRecord.class);
                    if (record != null) {
                        records.add(record);
                    }
                } catch (Exception ignored) {
                }
            }
        }
    }

    public void bindContainer(LinearLayout container) {
        container.removeAllViews();
        if (records.isEmpty()) {
            return;
        }
        for (WithdrawalRecord record : records) {
            if (record != null) {
                View inflate = LayoutInflater.from(context).inflate(R.layout.item_withdrawal_record_layout, container, false);
                bindItem(inflate, record);
                LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT);
                params.bottomMargin = dp2px(12f);
                container.addView(inflate, params);
            }
        }
    }

    private void bindItem(View view, WithdrawalRecord record) {
        TextView bankNameTv = view.findViewById(R.id.bankNameTv);
        TextView cardNoTv = view.findViewById(R.id.cardNoTv);
        TextView statusTv = view.findViewById(R.id.statusTv);
        TextView timeTv = view.findViewById(R.id.timeTv);
        TextView amountTv = view.findViewById(R.id.amountTv);
        TextView reasonTv = view.findViewById(R.id.reasonTv);

        bankNameTv.setText(record.getBankName() != null ? record.getBankName() : "");

        String bankCardNo = record.getBankCardNo();
        if (TextUtils.isEmpty(bankCardNo) || bankCardNo.length() <= 4) {
            cardNoTv.setText("");
        } else {
            cardNoTv.setText("(****" + bankCardNo.substring(bankCardNo.length() - 4) + ")");
        }

        statusTv.setText(record.getStatusName() != null ? record.getStatusName() : "");
        statusTv.setTextColor(getStatusColor(record.getStatus()));

        timeTv.setText(record.getCreatedAt() != null ? record.getCreatedAt() : "");
        amountTv.setText("-" + String.format("%.2f", record.getAmount()));

        if (record.getStatus() != 2 || TextUtils.isEmpty(record.getRemark())) {
            reasonTv.setVisibility(View.GONE);
        } else {
            reasonTv.setText("拒绝原因：" + record.getRemark());
            reasonTv.setVisibility(View.VISIBLE);
        }
    }

    private int getStatusColor(int status) {
        switch (status) {
            case 1:
                return 0xFF36D59D; // 绿色
            case 2:
                return 0xFFFF5252;  // 红色
            default:
                return 0xFFFF9500;  // 橙色
        }
    }

    private int dp2px(float dp) {
        return (int) ((context.getResources().getDisplayMetrics().density * dp) + 0.5f);
    }
}
