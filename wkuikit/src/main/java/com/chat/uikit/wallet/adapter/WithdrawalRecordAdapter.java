package com.chat.uikit.wallet.adapter;

import android.text.TextUtils;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import com.chat.uikit.R;
import com.chat.uikit.databinding.ItemWithdrawalRecordLayoutBinding;
import com.chat.uikit.wallet.entity.WithdrawalRecord;

import java.util.ArrayList;
import java.util.List;

/**
 * 2026-05-18
 * 提现记录列表适配器
 */
public class WithdrawalRecordAdapter extends RecyclerView.Adapter<WithdrawalRecordAdapter.WithdrawalRecordViewHolder> {

    private final List<WithdrawalRecord> records = new ArrayList<>();

    public void setData(List<WithdrawalRecord> newData) {
        records.clear();
        if (newData != null && !newData.isEmpty()) {
            records.addAll(newData);
        }
        notifyDataSetChanged();
    }

    public void addData(List<WithdrawalRecord> newData) {
        if (newData != null && !newData.isEmpty()) {
            int startIndex = records.size();
            records.addAll(newData);
            notifyItemRangeInserted(startIndex, newData.size());
        }
    }

    public void clearData() {
        records.clear();
        notifyDataSetChanged();
    }

    @NonNull
    @Override
    public WithdrawalRecordViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        ItemWithdrawalRecordLayoutBinding binding = ItemWithdrawalRecordLayoutBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new WithdrawalRecordViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull WithdrawalRecordViewHolder holder, int position) {
        WithdrawalRecord record = records.get(position);
        holder.bind(record);
    }

    @Override
    public int getItemCount() {
        return records.size();
    }

    static class WithdrawalRecordViewHolder extends RecyclerView.ViewHolder {
        private final ItemWithdrawalRecordLayoutBinding binding;

        WithdrawalRecordViewHolder(@NonNull ItemWithdrawalRecordLayoutBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }

        void bind(WithdrawalRecord record) {
            binding.bankNameTv.setText(record.getBankName() != null ? record.getBankName() : "");

            String cardNo = record.getBankCardNo();
            if (!TextUtils.isEmpty(cardNo) && cardNo.length() > 4) {
                binding.cardNoTv.setText("(****" + cardNo.substring(cardNo.length() - 4) + ")");
            } else {
                binding.cardNoTv.setText("");
            }

            binding.statusTv.setText(record.getStatusName() != null ? record.getStatusName() : "");
            int statusColor = getStatusColor(record.getStatus());
            binding.statusTv.setTextColor(statusColor);

            binding.timeTv.setText(record.getCreatedAt() != null ? record.getCreatedAt() : "");

            String amountStr = String.format("%.2f", record.getAmount());
            binding.amountTv.setText("-" + amountStr);

            if (record.getStatus() != 2 || TextUtils.isEmpty(record.getRemark())) {
                binding.reasonTv.setVisibility(View.GONE);
            } else {
                binding.reasonTv.setText("拒绝原因：" + record.getRemark());
                binding.reasonTv.setVisibility(View.VISIBLE);
            }
        }

        private int getStatusColor(int status) {
            switch (status) {
                case 1:
                    return 0xFF36D59D;
                case 2:
                    return 0xFFFF5252;
                default:
                    return 0xFFFF9500;
            }
        }
    }
}
