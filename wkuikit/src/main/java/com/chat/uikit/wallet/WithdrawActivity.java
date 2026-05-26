package com.chat.uikit.wallet;

import android.content.Context;
import android.content.Intent;
import android.text.Editable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.PopupWindow;
import android.widget.TextView;

import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.chat.base.base.WKBaseActivity;
import com.chat.base.config.WKConfig;
import com.chat.base.glide.GlideUtils;
import com.chat.base.net.BaseObserver;
import com.chat.base.net.RetrofitUtils;
import com.chat.uikit.R;
import com.chat.uikit.databinding.ActWithdrawLayoutBinding;
import com.chat.uikit.databinding.DialogNoBankCardBinding;
import com.chat.uikit.databinding.DialogWithdrawRemindBinding;
import com.chat.uikit.wallet.entity.BalanceRsp;
import com.chat.uikit.wallet.entity.BankCard;
import com.chat.uikit.wallet.entity.BankCardListRsp;
import com.chat.uikit.wallet.entity.PasswordStatusRsp;
import com.chat.uikit.wallet.entity.WithdrawRemindRsp;
import com.chat.uikit.wallet.entity.WithdrawReq;
import com.chat.uikit.wallet.entity.WithdrawRsp;
import com.google.android.material.bottomsheet.BottomSheetDialog;

import java.util.ArrayList;
import java.util.List;

import io.reactivex.rxjava3.android.schedulers.AndroidSchedulers;
import io.reactivex.rxjava3.schedulers.Schedulers;

/**
 * 2026-05-17
 * 提现页面
 */
public class WithdrawActivity extends WKBaseActivity<ActWithdrawLayoutBinding> {

    private BankCardApiService bankCardApiService;
    private WalletApiService walletApiService;
    private List<BankCard> bankCards = new ArrayList<>();
    private BankCard selectedBankCard;
    private BottomSheetDialog bankCardPickerDialog;
    private PopupWindow noBankCardPopupWindow;
    private PopupWindow withdrawRemindPopupWindow;
    private boolean noBankCardDialogShown = false;
    private boolean withdrawRemindDialogShown = false;
    private boolean passwordStatusLoaded = false;
    private boolean isDefaultPassword = false;

    @Override
    protected ActWithdrawLayoutBinding getViewBinding() {
        return ActWithdrawLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void setTitle(TextView titleTv) {
        titleTv.setText(R.string.withdraw_title);
    }

    @Override
    protected void initPresenter() {
        bankCardApiService = RetrofitUtils.getInstance().createService(BankCardApiService.class);
        walletApiService = RetrofitUtils.getInstance().createService(WalletApiService.class);
    }

    @Override
    protected void initView() {
    }

    @Override
    protected void initListener() {
        wkVBinding.selectBankCardLayout.setOnClickListener(v -> showBankCardPicker());
        wkVBinding.allAmountBtn.setOnClickListener(v -> fillAllAmount());
        wkVBinding.confirmBtn.setOnClickListener(v -> checkWithdrawRemindAndProceed());
    }

    @Override
    protected void initData() {
        loadBalance();
        loadBankCardList();
        loadPasswordStatus();
    }

    private void loadBalance() {
        walletApiService.getBalance()
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<BalanceRsp>() {
                    @Override
                    protected void onSuccess(BalanceRsp result) {
                        if (result != null) {
                            // 可提现金额 = 余额 - 冻结金额
                            double withdrawable = Math.max(0, result.getBalance() - result.getFrozenBalance());
                            wkVBinding.maxWithdrawAmountTv.setText(String.format("%.2f", withdrawable));
                            wkVBinding.frozenAmountTv.setText(String.format("(冻结中￥%.2f)", result.getFrozenBalance()));
                        }
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        // Balance load failed, keep showing 0.00
                    }
                });
    }

    private void loadPasswordStatus() {
        walletApiService.getPasswordStatus()
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<PasswordStatusRsp>() {
                    @Override
                    protected void onSuccess(PasswordStatusRsp result) {
                        passwordStatusLoaded = true;
                        isDefaultPassword = result.isDefault();
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        passwordStatusLoaded = true;
                    }
                });
    }

    private void loadBankCardList() {
        bankCardApiService.getBankCardList()
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<BankCardListRsp>() {
                    @Override
                    protected void onSuccess(BankCardListRsp result) {
                        if (result != null && result.getData() != null && !result.getData().isEmpty()) {
                            bankCards = result.getData();
                            autoSelectDefaultCard();
                        } else {
                            bankCards.clear();
                            if (!noBankCardDialogShown) {
                                noBankCardDialogShown = true;
                                showNoBankCardDialog();
                            }
                        }
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        if (code != 404) {
                            showToast(msg);
                        }
                        bankCards.clear();
                        if (!noBankCardDialogShown) {
                            noBankCardDialogShown = true;
                            showNoBankCardDialog();
                        }
                    }
                });
    }

    private void autoSelectDefaultCard() {
        if (selectedBankCard == null) {
            for (BankCard card : bankCards) {
                if (card.getIsDefault() == 1) {
                    selectedBankCard = card;
                    break;
                }
            }
            if (selectedBankCard == null && !bankCards.isEmpty()) {
                selectedBankCard = bankCards.get(0);
            }
            updateSelectedBankCardUI();
        }
    }

    private void fillAllAmount() {
        String maxAmount = wkVBinding.maxWithdrawAmountTv.getText().toString();
        if (!TextUtils.isEmpty(maxAmount) && !maxAmount.equals("0.00")) {
            try {
                double amount = Double.parseDouble(maxAmount);
                String intAmountStr = String.valueOf((int) amount);
                wkVBinding.amountEt.setText(intAmountStr);
                Editable editable = wkVBinding.amountEt.getText();
                if (editable != null) {
                    wkVBinding.amountEt.setSelection(editable.length());
                }
            } catch (NumberFormatException ignored) {
            }
        }
    }

    private void checkWithdrawRemindAndProceed() {
        if (withdrawRemindDialogShown) {
            proceedToSubmitWithdraw();
        } else {
            walletApiService.getWithdrawRemind(WKConfig.getInstance().getUid())
                    .subscribeOn(Schedulers.io())
                    .observeOn(AndroidSchedulers.mainThread())
                    .subscribe(new BaseObserver<WithdrawRemindRsp>() {
                        @Override
                        protected void onSuccess(WithdrawRemindRsp result) {
                            if (result == null || result.getReminderOn() != 1) {
                                proceedToSubmitWithdraw();
                                return;
                            }
                            String reminderText = result.getReminderText();
                            if (TextUtils.isEmpty(reminderText)) {
                                proceedToSubmitWithdraw();
                            } else {
                                showWithdrawRemindDialog(reminderText);
                            }
                        }

                        @Override
                        protected void onFail(int code, String msg, String errJson) {
                            proceedToSubmitWithdraw();
                        }
                    });
        }
    }

    private void proceedToSubmitWithdraw() {
        submitWithdraw();
    }

    private void showNoBankCardDialog() {
        if (isFinishing() || isDestroyed()) {
            return;
        }
        DialogNoBankCardBinding dialogBinding = DialogNoBankCardBinding.inflate(LayoutInflater.from(this));
        int dialogWidth = (int) (320 * getResources().getDisplayMetrics().density);
        noBankCardPopupWindow = new PopupWindow(this);
        noBankCardPopupWindow.setContentView(dialogBinding.getRoot());
        noBankCardPopupWindow.setWidth(dialogWidth);
        noBankCardPopupWindow.setHeight(WindowManager.LayoutParams.WRAP_CONTENT);
        noBankCardPopupWindow.setBackgroundDrawable(null);
        noBankCardPopupWindow.setOutsideTouchable(true);
        noBankCardPopupWindow.setFocusable(true);
        noBankCardPopupWindow.setAnimationStyle(android.R.style.Animation_Dialog);
        View anchor = getWindow().getDecorView();
        noBankCardPopupWindow.showAtLocation(anchor, Gravity.CENTER, 0, 0);
        setBackgroundDim(true);

        dialogBinding.addBankCardBtn.setOnClickListener(v -> {
            noBankCardDialogShown = false;
            dismissNoBankCardDialog(this::navigateToAddBankCard);
        });
        dialogBinding.viewBankCardListBtn.setOnClickListener(v -> {
            noBankCardDialogShown = false;
            dismissNoBankCardDialog(this::navigateToBankCardList);
        });
        dialogBinding.cancelBtn.setOnClickListener(v -> dismissNoBankCardDialog(this::finish));
        noBankCardPopupWindow.setOnDismissListener(() -> setBackgroundDim(false));
    }

    private void dismissNoBankCardDialog(Runnable afterDismiss) {
        if (noBankCardPopupWindow != null && noBankCardPopupWindow.isShowing()) {
            noBankCardPopupWindow.dismiss();
        }
        if (afterDismiss != null) {
            afterDismiss.run();
        }
    }

    private void showWithdrawRemindDialog(String content) {
        if (isFinishing() || isDestroyed()) {
            return;
        }
        withdrawRemindDialogShown = true;
        DialogWithdrawRemindBinding dialogBinding = DialogWithdrawRemindBinding.inflate(LayoutInflater.from(this));
        dialogBinding.remindContentTv.setText(content);
        int dialogWidth = (int) (320 * getResources().getDisplayMetrics().density);
        withdrawRemindPopupWindow = new PopupWindow(this);
        withdrawRemindPopupWindow.setContentView(dialogBinding.getRoot());
        withdrawRemindPopupWindow.setWidth(dialogWidth);
        withdrawRemindPopupWindow.setHeight(WindowManager.LayoutParams.WRAP_CONTENT);
        withdrawRemindPopupWindow.setBackgroundDrawable(null);
        withdrawRemindPopupWindow.setOutsideTouchable(true);
        withdrawRemindPopupWindow.setFocusable(true);
        withdrawRemindPopupWindow.setAnimationStyle(android.R.style.Animation_Dialog);
        View anchor = getWindow().getDecorView();
        withdrawRemindPopupWindow.showAtLocation(anchor, Gravity.CENTER, 0, 0);
        setBackgroundDim(true);

        dialogBinding.iUnderstandBtn.setOnClickListener(v -> {
            dismissWithdrawRemindDialog(this::proceedToSubmitWithdraw);
        });
        dialogBinding.cancelBtn.setOnClickListener(v -> dismissWithdrawRemindDialog(null));
        withdrawRemindPopupWindow.setOnDismissListener(() -> setBackgroundDim(false));
    }

    private void dismissWithdrawRemindDialog(Runnable afterDismiss) {
        if (withdrawRemindPopupWindow != null && withdrawRemindPopupWindow.isShowing()) {
            withdrawRemindPopupWindow.dismiss();
        }
        if (afterDismiss != null) {
            afterDismiss.run();
        }
    }

    private void showSetPasswordDialog() {
        new androidx.appcompat.app.AlertDialog.Builder(this)
                .setTitle(R.string.withdraw_password_not_set_title)
                .setMessage(R.string.withdraw_password_not_set_msg)
                .setPositiveButton(R.string.withdraw_password_go_set, (dialog, which) -> {
                    startActivity(new Intent(this, UpdatePayPwdActivity.class));
                })
                .setNegativeButton(R.string.withdraw_password_cancel, null)
                .show();
    }

    private void setBackgroundDim(boolean dim) {
        if (isFinishing() || isDestroyed()) {
            return;
        }
        WindowManager.LayoutParams params = getWindow().getAttributes();
        if (dim) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            params.dimAmount = 0.5f;
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            params.dimAmount = 1.0f;
        }
        getWindow().setAttributes(params);
    }

    private void showBankCardPicker() {
        if (bankCards == null || bankCards.isEmpty()) {
            showNoBankCardDialog();
            return;
        }
        showBankCardPopupWindow();
    }

    private void showBankCardPopupWindow() {
        View popupView = LayoutInflater.from(this).inflate(R.layout.popup_bank_card_picker, null);
        bankCardPickerDialog = new BottomSheetDialog(this, R.style.BottomSheetDialogStyle);
        bankCardPickerDialog.setContentView(popupView);
        if (bankCardPickerDialog.getWindow() != null) {
            Window window = bankCardPickerDialog.getWindow();
            window.setBackgroundDrawableResource(android.R.color.transparent);
        }

        TextView titleTv = popupView.findViewById(R.id.titleTv);
        if (titleTv != null) {
            titleTv.setText(R.string.withdraw_select_bank_card_title);
        }

        RecyclerView recyclerView = popupView.findViewById(R.id.bankCardPickerRv);
        recyclerView.setLayoutManager(new LinearLayoutManager(this));
        BankCardPickerAdapter adapter = new BankCardPickerAdapter(this, bankCards, selectedBankCard);
        recyclerView.setAdapter(adapter);
        adapter.setOnItemClickListener(bankCard -> {
            selectedBankCard = bankCard;
            updateSelectedBankCardUI();
            bankCardPickerDialog.dismiss();
        });
        bankCardPickerDialog.show();
    }

    private void updateSelectedBankCardUI() {
        if (selectedBankCard == null) return;
        wkVBinding.bankNameTv.setText(selectedBankCard.getBankName() != null ? selectedBankCard.getBankName() : "");
        wkVBinding.bankNameTv.setTextColor(getResources().getColor(R.color.colorDark, null));
        if (!TextUtils.isEmpty(selectedBankCard.getBankLogo())) {
            GlideUtils.getInstance().showImg(this, selectedBankCard.getBankLogo(), wkVBinding.bankLogoIv);
        } else {
            wkVBinding.bankLogoIv.setImageResource(R.mipmap.ic_ab_other);
        }
        wkVBinding.bankLogoIv.setVisibility(View.VISIBLE);
    }

    private void submitWithdraw() {
        if (selectedBankCard == null) {
            showNoBankCardDialog();
            return;
        }

        String amountStr = getTextContent(wkVBinding.amountEt);
        if (TextUtils.isEmpty(amountStr)) {
            showToast(R.string.withdraw_empty_amount);
            return;
        }

        double amount;
        try {
            amount = Double.parseDouble(amountStr);
        } catch (NumberFormatException e) {
            showToast(R.string.withdraw_invalid_amount);
            return;
        }

        if (amount != (int) amount) {
            showToast(R.string.withdraw_invalid_amount);
            return;
        }

        if (amount <= 0) {
            showToast(R.string.withdraw_amount_zero);
            return;
        }

        double maxAmount = 0;
        try {
            String maxAmountStr = wkVBinding.maxWithdrawAmountTv.getText().toString();
            if (!TextUtils.isEmpty(maxAmountStr)) {
                maxAmount = Double.parseDouble(maxAmountStr);
            }
        } catch (NumberFormatException ignored) {
        }

        if (maxAmount > 0 && amount > maxAmount) {
            showToast(R.string.withdraw_amount_exceed);
            return;
        }

        // 支付密码验证
        String password = getTextContent(wkVBinding.withdrawPasswordEt);
        if (TextUtils.isEmpty(password)) {
            showToast(R.string.withdraw_password_empty);
            return;
        }
        if (password.length() < 6) {
            showToast(R.string.withdraw_password_invalid);
            return;
        }

        showTitleRightLoading();
        int amountInt = (int) amount;
        bankCardApiService.withdraw(new WithdrawReq(selectedBankCard.getId(), amountInt, password))
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<WithdrawRsp>() {
                    @Override
                    protected void onSuccess(WithdrawRsp result) {
                        hideTitleRightLoading();
                        showToast(R.string.withdraw_submit_success);
                        finish();
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        hideTitleRightLoading();
                        if ("请先设置提现密码".equals(msg)) {
                            showSetPasswordDialog();
                        } else {
                            showToast(msg);
                        }
                    }
                });
    }

    private void navigateToAddBankCard() {
        Intent intent = new Intent(this, AddBankCardActivity.class);
        startActivity(intent);
    }

    private void navigateToBankCardList() {
        Intent intent = new Intent(this, BankCardListActivity.class);
        startActivity(intent);
    }

    private String getTextContent(EditText editText) {
        return editText.getText() != null ? editText.getText().toString().trim() : "";
    }

    @Override
    protected void onDestroy() {
        if (noBankCardPopupWindow != null && noBankCardPopupWindow.isShowing()) {
            noBankCardPopupWindow.dismiss();
        }
        if (withdrawRemindPopupWindow != null && withdrawRemindPopupWindow.isShowing()) {
            withdrawRemindPopupWindow.dismiss();
        }
        super.onDestroy();
    }

    /**
     * 银行卡选择器适配器
     */
    private static class BankCardPickerAdapter extends RecyclerView.Adapter<BankCardPickerAdapter.ViewHolder> {
        private final List<BankCard> data;
        private final LayoutInflater inflater;
        private final BankCard selectedBankCard;
        private OnItemClickListener listener;

        interface OnItemClickListener {
            void onItemClick(BankCard bankCard);
        }

        BankCardPickerAdapter(Context context, List<BankCard> data, BankCard selectedBankCard) {
            this.data = data;
            this.inflater = LayoutInflater.from(context);
            this.selectedBankCard = selectedBankCard;
        }

        void setOnItemClickListener(OnItemClickListener listener) {
            this.listener = listener;
        }

        @Override
        public ViewHolder onCreateViewHolder(android.view.ViewGroup parent, int viewType) {
            View view = inflater.inflate(R.layout.item_bank_card_picker, parent, false);
            return new ViewHolder(view);
        }

        @Override
        public void onBindViewHolder(ViewHolder holder, int position) {
            BankCard bankCard = data.get(position);
            holder.bind(bankCard);
        }

        @Override
        public int getItemCount() {
            return data.size();
        }

        class ViewHolder extends RecyclerView.ViewHolder {
            private final TextView bankNameTv;
            private final TextView cardNoTv;
            private final android.widget.ImageView selectedIv;

            ViewHolder(View itemView) {
                super(itemView);
                bankNameTv = itemView.findViewById(R.id.bankNameTv);
                cardNoTv = itemView.findViewById(R.id.cardNoTv);
                selectedIv = itemView.findViewById(R.id.selectedIv);
            }

            void bind(BankCard bankCard) {
                bankNameTv.setText(bankCard.getBankName() != null ? bankCard.getBankName() : "");
                cardNoTv.setText(bankCard.getFormattedCardNo());
                boolean isSelected = selectedBankCard != null && selectedBankCard.getId() == bankCard.getId();
                selectedIv.setVisibility(isSelected ? View.VISIBLE : View.GONE);
                if (isSelected) {
                    bankNameTv.setTextColor(inflater.getContext().getResources().getColor(R.color.colorAccent, null));
                    cardNoTv.setTextColor(inflater.getContext().getResources().getColor(R.color.colorAccent, null));
                } else {
                    bankNameTv.setTextColor(inflater.getContext().getResources().getColor(R.color.colorDark, null));
                    cardNoTv.setTextColor(inflater.getContext().getResources().getColor(R.color.color999, null));
                }
                itemView.setOnClickListener(v -> {
                    if (listener != null) {
                        listener.onItemClick(bankCard);
                    }
                });
            }
        }
    }
}
