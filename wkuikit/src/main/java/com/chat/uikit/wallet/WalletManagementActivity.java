package com.chat.uikit.wallet;

import android.content.Intent;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.view.WindowManager;
import android.widget.PopupWindow;
import android.widget.TextView;

import com.chat.base.base.WKBaseActivity;
import com.chat.base.net.BaseObserver;
import com.chat.base.net.RetrofitUtils;
import com.chat.base.utils.singleclick.SingleClickUtil;
import com.chat.uikit.R;
import com.chat.uikit.databinding.ActWalletManagementLayoutBinding;
import com.chat.uikit.databinding.DialogRechargeTipBinding;
import com.chat.uikit.wallet.entity.BalanceRsp;

import java.text.DecimalFormat;

import io.reactivex.rxjava3.android.schedulers.AndroidSchedulers;
import io.reactivex.rxjava3.schedulers.Schedulers;

/**
 * 2026-05-15
 * 钱包管理
 */
public class WalletManagementActivity extends WKBaseActivity<ActWalletManagementLayoutBinding> {

    private PopupWindow rechargeTipPopupWindow;
    private final DecimalFormat balanceFormat = new DecimalFormat("#,##0.00");

    @Override
    protected ActWalletManagementLayoutBinding getViewBinding() {
        return ActWalletManagementLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void setTitle(TextView titleTv) {
        titleTv.setText("钱包管理");
    }

    @Override
    protected void initPresenter() {
    }

    @Override
    protected void initView() {
        wkVBinding.refreshLayout.setEnableOverScrollDrag(true);
        wkVBinding.refreshLayout.setEnableLoadMore(false);
        wkVBinding.refreshLayout.setEnableRefresh(true);
        wkVBinding.refreshLayout.setOnRefreshListener(refreshLayout -> loadBalance());
        loadBalance();
    }

    private void loadBalance() {
        RetrofitUtils.getInstance().createService(WalletApiService.class)
                .getBalance()
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<BalanceRsp>() {
                    @Override
                    protected void onSuccess(BalanceRsp result) {
                        wkVBinding.refreshLayout.finishRefresh();
                        if (result != null) {
                            wkVBinding.frozenAmountTv.setText(balanceFormat.format(result.getFrozenBalance()));
                            wkVBinding.balanceTv.setText(balanceFormat.format(result.getWithdrawableBalance()));
                        }
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        wkVBinding.refreshLayout.finishRefresh(false);
                    }
                });
    }

    @Override
    protected void initListener() {
        SingleClickUtil.onSingleClick(wkVBinding.rechargeLayout, view -> showRechargeTipDialog());
        SingleClickUtil.onSingleClick(wkVBinding.withdrawLayout, view -> {
            Intent intent = new Intent(this, WithdrawActivity.class);
            startActivity(intent);
        });
        SingleClickUtil.onSingleClick(wkVBinding.bankCardTopLayout, view -> {
            Intent intent = new Intent(this, BankCardListActivity.class);
            startActivity(intent);
        });
        SingleClickUtil.onSingleClick(wkVBinding.securityTopLayout, view -> {
            Intent intent = new Intent(this, UpdatePayPwdActivity.class);
            startActivity(intent);
        });
        SingleClickUtil.onSingleClick(wkVBinding.billLayout, view -> {
            Intent intent = new Intent(this, WithdrawalRecordActivity.class);
            startActivity(intent);
        });
        SingleClickUtil.onSingleClick(wkVBinding.updatePwdLayout, view -> {
            Intent intent = new Intent(this, UpdatePayPwdActivity.class);
            startActivity(intent);
        });
    }

    private void showRechargeTipDialog() {
        if (isFinishing() || isDestroyed()) {
            return;
        }
        DialogRechargeTipBinding dialogBinding = DialogRechargeTipBinding.inflate(LayoutInflater.from(this));
        int dialogWidth = (int) (320 * getResources().getDisplayMetrics().density);
        rechargeTipPopupWindow = new PopupWindow(this);
        rechargeTipPopupWindow.setContentView(dialogBinding.getRoot());
        rechargeTipPopupWindow.setWidth(dialogWidth);
        rechargeTipPopupWindow.setHeight(WindowManager.LayoutParams.WRAP_CONTENT);
        rechargeTipPopupWindow.setBackgroundDrawable(null);
        rechargeTipPopupWindow.setOutsideTouchable(true);
        rechargeTipPopupWindow.setFocusable(true);
        rechargeTipPopupWindow.setAnimationStyle(android.R.style.Animation_Dialog);
        View anchor = getWindow().getDecorView();
        rechargeTipPopupWindow.showAtLocation(anchor, Gravity.CENTER, 0, 0);
        setBackgroundDim(true);
        dialogBinding.confirmBtn.setOnClickListener(v -> dismissRechargeTipDialog());
    }

    private void dismissRechargeTipDialog() {
        if (rechargeTipPopupWindow != null && rechargeTipPopupWindow.isShowing()) {
            rechargeTipPopupWindow.dismiss();
            rechargeTipPopupWindow = null;
        }
        setBackgroundDim(false);
    }

    private void setBackgroundDim(boolean dim) {
        WindowManager.LayoutParams params = getWindow().getAttributes();
        if (dim) {
            params.alpha = 0.5f;
            params.dimAmount = 0.5f;
        } else {
            params.alpha = 1.0f;
            params.dimAmount = 1.0f;
        }
        getWindow().setAttributes(params);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (rechargeTipPopupWindow != null && rechargeTipPopupWindow.isShowing()) {
            rechargeTipPopupWindow.dismiss();
        }
    }
}
