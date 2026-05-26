package com.chat.uikit.wallet;

import android.view.View;
import android.widget.TextView;

import com.chat.base.base.WKBaseActivity;
import com.chat.base.net.BaseObserver;
import com.chat.base.net.RetrofitUtils;
import com.chat.uikit.R;
import com.chat.uikit.databinding.ActWithdrawalRecordLayoutBinding;
import com.chat.uikit.wallet.adapter.SimpleWithdrawalRecordAdapter;
import com.chat.uikit.wallet.entity.WithdrawalListRsp;

import java.util.ArrayList;
import java.util.List;

import io.reactivex.rxjava3.android.schedulers.AndroidSchedulers;
import io.reactivex.rxjava3.schedulers.Schedulers;

/**
 * 提现记录页面（与新版 APK 保持一致）
 */
public class WithdrawalRecordActivity extends WKBaseActivity<ActWithdrawalRecordLayoutBinding> {

    private SimpleWithdrawalRecordAdapter adapter;
    private final List allRecords = new ArrayList<>();

    @Override
    protected ActWithdrawalRecordLayoutBinding getViewBinding() {
        return ActWithdrawalRecordLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void setTitle(TextView titleTv) {
        titleTv.setText(R.string.withdrawal_record_title);
    }

    @Override
    protected void initView() {
        adapter = new SimpleWithdrawalRecordAdapter(this);
    }

    @Override
    protected void initData() {
        loadWithdrawalList();
    }

    private void loadWithdrawalList() {
        showLoading(true);
        RetrofitUtils.getInstance().createService(WalletApiService.class)
                .getWithdrawalList(1, 100)
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<WithdrawalListRsp>() {
                    @Override
                    protected void onSuccess(WithdrawalListRsp result) {
                        showLoading(false);
                        if (result == null || result.getData() == null || result.getData().isEmpty()) {
                            allRecords.clear();
                            adapter.setData(new ArrayList());
                            adapter.bindContainer(wkVBinding.listContainer);
                            wkVBinding.emptyLayout.setVisibility(View.VISIBLE);
                            wkVBinding.scrollView.setVisibility(View.GONE);
                            return;
                        }
                        allRecords.clear();
                        allRecords.addAll(result.getData());
                        adapter.setData(new ArrayList<>(allRecords));
                        adapter.bindContainer(wkVBinding.listContainer);
                        wkVBinding.emptyLayout.setVisibility(View.GONE);
                        wkVBinding.scrollView.setVisibility(View.VISIBLE);
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        showLoading(false);
                        allRecords.clear();
                        adapter.setData(new ArrayList());
                        adapter.bindContainer(wkVBinding.listContainer);
                        wkVBinding.emptyLayout.setVisibility(View.VISIBLE);
                        wkVBinding.scrollView.setVisibility(View.GONE);
                    }
                });
    }

    private void showLoading(boolean show) {
        wkVBinding.loadingView.setVisibility(show ? View.VISIBLE : View.GONE);
        if (show) {
            wkVBinding.emptyLayout.setVisibility(View.GONE);
            wkVBinding.scrollView.setVisibility(View.GONE);
        }
    }
}
