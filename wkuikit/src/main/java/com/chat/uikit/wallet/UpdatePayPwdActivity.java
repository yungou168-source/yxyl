package com.chat.uikit.wallet;

import android.text.TextUtils;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.widget.EditText;
import android.widget.TextView;

import com.chat.base.base.WKBaseActivity;
import com.chat.base.net.BaseObserver;
import com.chat.base.net.RetrofitUtils;
import com.chat.uikit.R;
import com.chat.uikit.databinding.ActUpdatePwdLayoutBinding;
import com.chat.uikit.wallet.entity.PasswordStatusRsp;
import com.chat.uikit.wallet.entity.UpdatePayPwdReq;
import com.chat.uikit.wallet.entity.UpdatePayPwdRsp;

import io.reactivex.rxjava3.android.schedulers.AndroidSchedulers;
import io.reactivex.rxjava3.schedulers.Schedulers;

/**
 * 修改支付密码页面
 */
public class UpdatePayPwdActivity extends WKBaseActivity<ActUpdatePwdLayoutBinding> {

    private WalletApiService walletApiService;
    private boolean isDefaultPassword = false;

    @Override
    protected ActUpdatePwdLayoutBinding getViewBinding() {
        return ActUpdatePwdLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void setTitle(TextView titleTv) {
        titleTv.setText(R.string.update_pay_pwd_title);
    }

    @Override
    protected void initPresenter() {
        walletApiService = RetrofitUtils.getInstance().createService(WalletApiService.class);
    }

    @Override
    protected void initView() {
    }

    @Override
    protected void initData() {
        loadPasswordStatus();
    }

    @Override
    protected void initListener() {
        wkVBinding.confirmBtn.setOnClickListener(v -> submit());

        // 监听原密码输入，检测是否输入了默认密码 "123456"
        wkVBinding.oldPwdEt.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {
            }

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
            }

            @Override
            public void afterTextChanged(Editable s) {
                String pwd = s.toString();
                if (pwd.length() == 6 && "123456".equals(pwd)) {
                    isDefaultPassword = true;
                    wkVBinding.hintTv.setText(R.string.update_pay_pwd_default_hint);
                } else if (pwd.length() == 6) {
                    isDefaultPassword = false;
                    wkVBinding.hintTv.setText(R.string.update_pay_pwd_contact_hint);
                }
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
                        isDefaultPassword = result.isDefault();
                        if (!result.isSet()) {
                            wkVBinding.hintTv.setText(R.string.update_pay_pwd_not_set_hint);
                        } else if (isDefaultPassword) {
                            wkVBinding.hintTv.setText(R.string.update_pay_pwd_default_hint);
                        } else {
                            wkVBinding.hintTv.setText(R.string.update_pay_pwd_contact_hint);
                        }
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        wkVBinding.hintTv.setText(R.string.update_pay_pwd_contact_hint);
                    }
                });
    }

    private void submit() {
        String oldPwd = getTextContent(wkVBinding.oldPwdEt);
        String newPwd = getTextContent(wkVBinding.newPwdEt);
        String confirmPwd = getTextContent(wkVBinding.confirmPwdEt);

        if (oldPwd.isEmpty()) {
            showToast(R.string.update_pay_pwd_old_empty);
            return;
        }
        if (oldPwd.length() != 6) {
            showToast(R.string.update_pay_pwd_invalid);
            return;
        }
        if (newPwd.isEmpty()) {
            showToast(R.string.update_pay_pwd_new_empty);
            return;
        }
        if (newPwd.length() != 6) {
            showToast(R.string.update_pay_pwd_invalid);
            return;
        }
        if (confirmPwd.isEmpty()) {
            showToast(R.string.update_pay_pwd_confirm_empty);
            return;
        }
        if (confirmPwd.length() != 6) {
            showToast(R.string.update_pay_pwd_invalid);
            return;
        }
        if (oldPwd.equals(newPwd)) {
            showToast(R.string.update_pay_pwd_error_same);
            return;
        }
        if (!newPwd.equals(confirmPwd)) {
            showToast(R.string.update_pay_pwd_error_mismatch);
            wkVBinding.confirmPwdEt.setText("");
            return;
        }

        showTitleRightLoading();
        walletApiService.updatePassword(new UpdatePayPwdReq(oldPwd, newPwd))
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<UpdatePayPwdRsp>() {
                    @Override
                    protected void onSuccess(UpdatePayPwdRsp result) {
                        hideTitleRightLoading();
                        showToast(R.string.update_pay_pwd_success);
                        finish();
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        hideTitleRightLoading();
                        showToast(!TextUtils.isEmpty(msg) ? msg : getString(R.string.update_pay_pwd_error_server));
                    }
                });
    }

    private String getTextContent(EditText editText) {
        return editText.getText() != null ? editText.getText().toString().trim() : "";
    }
}
