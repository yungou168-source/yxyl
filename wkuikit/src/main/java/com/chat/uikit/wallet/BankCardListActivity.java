package com.chat.uikit.wallet;

import android.content.Intent;
import android.view.View;
import android.widget.TextView;

import androidx.recyclerview.widget.LinearLayoutManager;

import com.chat.base.base.WKBaseActivity;
import com.chat.base.net.BaseObserver;
import com.chat.base.net.RetrofitUtils;
import com.chat.base.utils.WKDialogUtils;
import com.chat.uikit.R;
import com.chat.uikit.databinding.ActBankCardListLayoutBinding;
import com.chat.uikit.wallet.adapter.BankCardListAdapter;
import com.chat.uikit.wallet.entity.BankCard;
import com.chat.uikit.wallet.entity.BankCardListRsp;

import java.util.List;

import io.reactivex.rxjava3.android.schedulers.AndroidSchedulers;
import io.reactivex.rxjava3.schedulers.Schedulers;

/**
 * 银行卡列表页面（与新版 APK 保持一致）
 */
public class BankCardListActivity extends WKBaseActivity<ActBankCardListLayoutBinding> {

    private BankCardApiService apiService;
    private BankCardListAdapter adapter;

    @Override
    protected ActBankCardListLayoutBinding getViewBinding() {
        return ActBankCardListLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void setTitle(TextView titleTv) {
        titleTv.setText(R.string.bank_card_title);
    }

    @Override
    protected void initPresenter() {
        wkVBinding.refreshLayout.setEnableOverScrollDrag(true);
        wkVBinding.refreshLayout.setEnableLoadMore(false);
        wkVBinding.refreshLayout.setEnableRefresh(true);
        apiService = RetrofitUtils.getInstance().createService(BankCardApiService.class);
    }

    @Override
    protected void initView() {
        adapter = new BankCardListAdapter();
        wkVBinding.bankCardRv.setLayoutManager(new LinearLayoutManager(this));
        wkVBinding.bankCardRv.setAdapter(adapter);

        adapter.setOnBankCardClickListener(bankCard -> {
            showDeleteConfirmDialog(bankCard);
        });
    }

    @Override
    protected void initListener() {
        wkVBinding.refreshLayout.setOnRefreshListener(refreshLayout -> {
            loadBankCardList();
        });

        wkVBinding.addBankCardBtn.setOnClickListener(v -> {
            Intent intent = new Intent(this, AddBankCardActivity.class);
            startActivity(intent);
        });
    }

    @Override
    protected void initData() {
        loadBankCardList();
    }

    @Override
    protected void onResume() {
        super.onResume();
        loadBankCardList();
    }

    private void loadBankCardList() {
        apiService.getBankCardList()
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<BankCardListRsp>() {
                    @Override
                    protected void onSuccess(BankCardListRsp result) {
                        wkVBinding.refreshLayout.finishRefresh();
                        if (result != null && result.getData() != null) {
                            updateUI(result.getData());
                        } else {
                            updateUI(null);
                        }
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        wkVBinding.refreshLayout.finishRefresh();
                        if (code != 404) {
                            showToast(msg);
                        }
                        updateUI(null);
                    }
                });
    }

    private void updateUI(List<BankCard> bankCards) {
        if (bankCards == null || bankCards.isEmpty()) {
            wkVBinding.emptyLayout.setVisibility(View.VISIBLE);
            wkVBinding.refreshLayout.setVisibility(View.GONE);
        } else {
            wkVBinding.emptyLayout.setVisibility(View.GONE);
            wkVBinding.refreshLayout.setVisibility(View.VISIBLE);
            adapter.setData(bankCards);
        }
    }

    private void showDeleteConfirmDialog(BankCard bankCard) {
        WKDialogUtils.getInstance().showDialog(this, "", getString(R.string.delete_bank_card_confirm), true, "", "", 0, 0,
                new WKDialogUtils.IClickListener() {
                    @Override
                    public void onClick(int index) {
                        if (index == 1) {
                            deleteBankCard(bankCard);
                        }
                    }
                });
    }

    private void deleteBankCard(BankCard bankCard) {
        showTitleRightLoading();
        apiService.deleteBankCard(bankCard.getId())
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<BankCardListRsp>() {
                    @Override
                    protected void onSuccess(BankCardListRsp result) {
                        hideTitleRightLoading();
                        adapter.removeItem(bankCard);
                        showToast(R.string.delete_success);
                        if (adapter.getItemCount() == 0) {
                            wkVBinding.emptyLayout.setVisibility(View.VISIBLE);
                            wkVBinding.refreshLayout.setVisibility(View.GONE);
                        }
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        hideTitleRightLoading();
                        showToast(msg);
                    }
                });
    }
}
