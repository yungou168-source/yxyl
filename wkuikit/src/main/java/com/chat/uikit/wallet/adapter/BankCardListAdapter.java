package com.chat.uikit.wallet.adapter;

import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import com.chat.uikit.databinding.ItemBankCardLayoutBinding;
import com.chat.uikit.wallet.entity.BankCard;

import java.util.ArrayList;
import java.util.List;

/**
 * 银行卡列表适配器（与新版 APK 保持一致）
 */
public class BankCardListAdapter extends RecyclerView.Adapter<BankCardListAdapter.BankCardViewHolder> {

    private final List<BankCard> bankCards = new ArrayList<>();
    private OnBankCardClickListener listener;

    public interface OnBankCardClickListener {
        void onDeleteClick(BankCard bankCard);
    }

    public void setOnBankCardClickListener(OnBankCardClickListener listener) {
        this.listener = listener;
    }

    public void setData(List<BankCard> newData) {
        bankCards.clear();
        if (newData != null && !newData.isEmpty()) {
            bankCards.addAll(newData);
        }
        notifyDataSetChanged();
    }

    public void removeItem(BankCard bankCard) {
        int index = bankCards.indexOf(bankCard);
        if (index >= 0) {
            bankCards.remove(index);
            notifyItemRemoved(index);
        }
    }

    @NonNull
    @Override
    public BankCardViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        ItemBankCardLayoutBinding binding = ItemBankCardLayoutBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new BankCardViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull BankCardViewHolder holder, int position) {
        BankCard bankCard = bankCards.get(position);
        holder.bind(bankCard);
    }

    @Override
    public int getItemCount() {
        return bankCards.size();
    }

    class BankCardViewHolder extends RecyclerView.ViewHolder {
        private final ItemBankCardLayoutBinding binding;

        BankCardViewHolder(@NonNull ItemBankCardLayoutBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }

        void bind(final BankCard bankCard) {
            binding.bankNameTv.setText(bankCard.getBankName() != null ? bankCard.getBankName() : "");
            binding.cardNoTv.setText(bankCard.getFormattedCardNo());
            binding.accountNameTv.setText(bankCard.getRealName() != null ? bankCard.getRealName() : "");

            if (bankCard.getIsDefault() == 1) {
                binding.defaultTagTv.setVisibility(View.VISIBLE);
            } else {
                binding.defaultTagTv.setVisibility(View.GONE);
            }

            binding.deleteBtn.setOnClickListener(v -> {
                if (listener != null) {
                    listener.onDeleteClick(bankCard);
                }
            });
        }
    }
}
