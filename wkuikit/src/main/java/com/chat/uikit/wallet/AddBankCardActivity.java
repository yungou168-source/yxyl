package com.chat.uikit.wallet;

import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.os.Build;
import android.util.Log;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONArray;
import com.alibaba.fastjson.JSONObject;

import com.chat.base.base.WKBaseActivity;
import com.chat.base.config.WKApiConfig;
import com.chat.base.glide.GlideUtils;
import com.chat.base.net.BaseObserver;
import com.chat.base.net.RetrofitUtils;
import com.chat.uikit.R;
import com.chat.uikit.databinding.ActAddBankCardLayoutBinding;
import com.chat.uikit.wallet.entity.AddBankCardReq;
import com.chat.uikit.wallet.entity.BankCard;
import com.chat.uikit.wallet.entity.BankCardListRsp;
import com.chat.uikit.wallet.entity.BankInfo;
import com.chat.uikit.wallet.entity.UpdateBankCardReq;
import com.google.android.material.bottomsheet.BottomSheetDialog;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

import io.reactivex.rxjava3.android.schedulers.AndroidSchedulers;
import io.reactivex.rxjava3.schedulers.Schedulers;
import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.Request;
import okhttp3.Response;

/**
 * 添加/编辑银行卡页面
 */
public class AddBankCardActivity extends WKBaseActivity<ActAddBankCardLayoutBinding> {

    public static final String EXTRA_BANK_CARD = "extra_bank_card";

    private BankCardApiService apiService;
    private BankCard editBankCard;
    private boolean isEditMode = false;
    private List<BankInfo> bankInfoList = new ArrayList<>();
    private String selectedBankLogo = "";
    private BottomSheetDialog bankPickerDialog;
    private boolean isLoadingBankList = false;
    private Runnable pendingBankListCallback;

    @Override
    protected ActAddBankCardLayoutBinding getViewBinding() {
        return ActAddBankCardLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void initData() {
        Intent intent = getIntent();
        if (intent != null && intent.hasExtra(EXTRA_BANK_CARD)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                editBankCard = intent.getParcelableExtra(EXTRA_BANK_CARD, BankCard.class);
            } else {
                editBankCard = intent.getParcelableExtra(EXTRA_BANK_CARD);
            }
            Log.e("AddBankCard", ">>> initData editBankCard=" + editBankCard);
            if (editBankCard != null) {
                isEditMode = true;
            }
        }
        loadBankList();
    }

    @Override
    protected void setTitle(TextView titleTv) {
        if (isEditMode) {
            titleTv.setText(R.string.edit_bank_card_title);
        } else {
            titleTv.setText(R.string.add_bank_card_title);
        }
    }

    @Override
    protected void initPresenter() {
        apiService = RetrofitUtils.getInstance().createService(BankCardApiService.class);
    }

    @Override
    protected void initView() {
        if (isEditMode && editBankCard != null) {
            populateForm(editBankCard);
            wkVBinding.submitBtn.setText(R.string.confirm_save);
            wkVBinding.bankNameLayout.setVisibility(View.GONE);
        }

        // 银行卡号：每4位空格分隔，最大19位数字
        wkVBinding.cardNoEt.addTextChangedListener(new TextWatcher() {
            private boolean isFormatting = false;

            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {
            }

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
            }

            @Override
            public void afterTextChanged(android.text.Editable s) {
                if (isFormatting) return;
                isFormatting = true;
                String digits = s.toString().replaceAll("\\s", "");
                if (digits.length() > 19) {
                    digits = digits.substring(0, 19);
                }
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < digits.length(); i++) {
                    if (i > 0 && i % 4 == 0) sb.append(' ');
                    sb.append(digits.charAt(i));
                }
                String formatted = sb.toString();
                if (!formatted.equals(s.toString())) {
                    int selStart = wkVBinding.cardNoEt.getSelectionStart();
                    wkVBinding.cardNoEt.setText(formatted);
                    int newSel = selStart + (formatted.length() - s.length());
                    newSel = Math.max(0, Math.min(newSel, formatted.length()));
                    wkVBinding.cardNoEt.setSelection(newSel);
                }
                isFormatting = false;
            }
        });

        // 手机号：最大11位
        wkVBinding.mobileEt.addTextChangedListener(new TextWatcher() {
            private boolean isFormatting = false;

            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {
            }

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
            }

            @Override
            public void afterTextChanged(android.text.Editable s) {
                if (isFormatting) return;
                if (s.length() > 11) {
                    isFormatting = true;
                    s.delete(11, s.length());
                    isFormatting = false;
                }
            }
        });
    }

    private void populateForm(BankCard bankCard) {
        if (bankCard.getRealName() != null) {
            wkVBinding.realNameEt.setText(bankCard.getRealName());
            wkVBinding.realNameEt.setEnabled(false);
            wkVBinding.realNameEt.setTextColor(getResources().getColor(R.color.color999, null));
        }
        if (bankCard.getCardNo() != null) {
            String digits = bankCard.getCardNo();
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < digits.length(); i++) {
                if (i > 0 && i % 4 == 0) sb.append(' ');
                sb.append(digits.charAt(i));
            }
            wkVBinding.cardNoEt.setText(sb.toString());
        }
        if (bankCard.getBankName() != null) {
            wkVBinding.bankNameTv.setText(bankCard.getBankName());
            wkVBinding.bankNameTv.setTextColor(getResources().getColor(R.color.colorDark, null));
        }
        if (bankCard.getPhone() != null) {
            wkVBinding.mobileEt.setText(bankCard.getPhone());
        }
        wkVBinding.defaultSwitch.setChecked(bankCard.getIsDefault() == 1);
    }

    @Override
    protected void initListener() {
        wkVBinding.bankNameLayout.setOnClickListener(v -> showBankPicker());
        wkVBinding.submitBtn.setOnClickListener(v -> submitBankCard());
    }

    private void loadBankList() {
        loadBankList(null);
    }

    private void loadBankList(Runnable onSuccess) {
        if (isLoadingBankList) {
            pendingBankListCallback = onSuccess;
            return;
        }
        isLoadingBankList = true;
        pendingBankListCallback = onSuccess;

        String url = WKApiConfig.baseUrl + "manager/user/bank/list";
        Log.e("AddBankCard", ">>> loadBankList 请求: " + url);
        Request request = new Request.Builder()
                .url(url)
                .get()
                .build();

        com.chat.base.net.OkHttpUtils.getInstance().getOkHttpClient()
                .newCall(request)
                .enqueue(new Callback() {
                    private final Handler mainHandler = new Handler(Looper.getMainLooper());

                    @Override
                    public void onFailure(@NonNull Call call, @NonNull IOException e) {
                        Log.e("AddBankCard", ">>> loadBankList 失败: " + e.getMessage());
                        e.printStackTrace();
                        mainHandler.post(() -> {
                            isLoadingBankList = false;
                            fireCallback();
                        });
                    }

                    @Override
                    public void onResponse(@NonNull Call call, @NonNull Response response) throws IOException {
                        isLoadingBankList = false;
                        bankInfoList.clear();
                        try {
                            String jsonStr = response.body() != null ? response.body().string() : "";
                            Log.e("AddBankCard", ">>> loadBankList 响应: " + jsonStr);
                            JSONObject root = JSON.parseObject(jsonStr);
                            if (root != null && root.containsKey("data")) {
                                JSONArray dataArray = root.getJSONArray("data");
                                if (dataArray != null && !dataArray.isEmpty()) {
                                    for (int i = 0; i < dataArray.size(); i++) {
                                        JSONObject bankJson = dataArray.getJSONObject(i);
                                        if (bankJson != null) {
                                            int status = bankJson.getIntValue("status");
                                            if (status == 1) {
                                                BankInfo bank = JSON.parseObject(bankJson.toJSONString(), BankInfo.class);
                                                if (bank != null) {
                                                    bankInfoList.add(bank);
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        } catch (Exception e) {
                            Log.e("AddBankCard", ">>> loadBankList 解析异常: " + e.getMessage());
                            e.printStackTrace();
                        }
                        mainHandler.post(AddBankCardActivity.this::fireCallback);
                    }
                });
    }

    private void fireCallback() {
        if (pendingBankListCallback != null) {
            pendingBankListCallback.run();
            pendingBankListCallback = null;
        }
    }

    private void showBankPicker() {
        if (bankInfoList == null || bankInfoList.isEmpty()) {
            loadBankList(() -> {
                if (!isFinishing()) {
                    showBankPopupWindow();
                }
            });
            return;
        }
        showBankPopupWindow();
    }

    private void showBankPopupWindow() {
        View popupView = LayoutInflater.from(this).inflate(R.layout.popup_bank_list, null);
        bankPickerDialog = new BottomSheetDialog(this, R.style.BottomSheetDialogStyle);
        bankPickerDialog.setContentView(popupView);

        TextView titleTv = popupView.findViewById(R.id.titleTv);
        if (titleTv != null) {
            titleTv.setText(R.string.select_bank_title);
        }

        RecyclerView recyclerView = popupView.findViewById(R.id.bankPickerLv);
        recyclerView.setLayoutManager(new LinearLayoutManager(this));

        BankPickerAdapter adapter = new BankPickerAdapter(this, bankInfoList);
        recyclerView.setAdapter(adapter);

        TextView emptyTv = popupView.findViewById(R.id.emptyTv);
        if (bankInfoList.isEmpty()) {
            emptyTv.setVisibility(View.VISIBLE);
            recyclerView.setVisibility(View.GONE);
        } else {
            emptyTv.setVisibility(View.GONE);
            recyclerView.setVisibility(View.VISIBLE);
        }

        adapter.setOnItemClickListener(bankInfo -> {
            wkVBinding.bankNameTv.setText(bankInfo.getName());
            wkVBinding.bankNameTv.setTextColor(getResources().getColor(R.color.colorDark, null));
            selectedBankLogo = bankInfo.getLogo() != null ? bankInfo.getLogo() : "";
            bankPickerDialog.dismiss();
        });

        bankPickerDialog.show();
    }

    private static class BankPickerAdapter extends RecyclerView.Adapter<BankPickerAdapter.ViewHolder> {
        private final List<BankInfo> data;
        private final LayoutInflater inflater;
        private OnItemClickListener listener;

        interface OnItemClickListener {
            void onItemClick(BankInfo bankInfo);
        }

        BankPickerAdapter(Context context, List<BankInfo> data) {
            this.data = data;
            this.inflater = LayoutInflater.from(context);
        }

        void setOnItemClickListener(OnItemClickListener listener) {
            this.listener = listener;
        }

        @Override
        public ViewHolder onCreateViewHolder(ViewGroup parent, int viewType) {
            View view = inflater.inflate(R.layout.item_bank_picker, parent, false);
            return new ViewHolder(view);
        }

        @Override
        public void onBindViewHolder(ViewHolder holder, int position) {
            holder.bind(data.get(position));
        }

        @Override
        public int getItemCount() {
            return data.size();
        }

        class ViewHolder extends RecyclerView.ViewHolder {
            private final TextView nameTv;
            private final TextView shortNameTv;
            private final android.widget.ImageView logoIv;
            private final TextView logoTv;

            ViewHolder(View itemView) {
                super(itemView);
                nameTv = itemView.findViewById(R.id.bankNameTv);
                shortNameTv = itemView.findViewById(R.id.bankShortNameTv);
                logoIv = itemView.findViewById(R.id.bankLogoIv);
                logoTv = itemView.findViewById(R.id.bankLogoTv);
            }

            void bind(BankInfo item) {
                if (item == null) return;
                nameTv.setText(item.getName() != null ? item.getName() : "");
                String shortName = item.getShort_name();
                if (!TextUtils.isEmpty(shortName)) {
                    shortNameTv.setText(shortName);
                    shortNameTv.setVisibility(View.VISIBLE);
                } else {
                    shortNameTv.setVisibility(View.GONE);
                }

                String logo = item.getLogo();
                if (!TextUtils.isEmpty(logo)) {
                    logoIv.setVisibility(View.VISIBLE);
                    logoTv.setVisibility(View.GONE);
                    GlideUtils.getInstance().showImgWithError(inflater.getContext(), logo, logoIv,
                            () -> {
                                logoIv.setVisibility(View.GONE);
                                logoTv.setVisibility(View.VISIBLE);
                                String name = item.getName();
                                logoTv.setText(!TextUtils.isEmpty(name) ? name.substring(0, Math.min(2, name.length())) : "");
                            },
                            () -> {
                            });
                } else {
                    logoIv.setVisibility(View.GONE);
                    logoTv.setVisibility(View.VISIBLE);
                    String name = item.getName();
                    logoTv.setText(!TextUtils.isEmpty(name) ? name.substring(0, Math.min(2, name.length())) : "");
                }
                itemView.setOnClickListener(v -> {
                    if (listener != null) {
                        listener.onItemClick(item);
                    }
                });
            }
        }
    }

    private void submitBankCard() {
        String bankName;
        if (isEditMode) {
            bankName = editBankCard.getBankName() != null ? editBankCard.getBankName() : "";
        } else {
            bankName = wkVBinding.bankNameTv.getText().toString();
        }
        String realName = getTextContent(wkVBinding.realNameEt);
        // 提交前去掉空格
        String cardNo = getTextContent(wkVBinding.cardNoEt).replaceAll("\\s", "");
        String mobile = getTextContent(wkVBinding.mobileEt);
        boolean isDefault = wkVBinding.defaultSwitch.isChecked();
        int isDefaultInt = isDefault ? 1 : 0;

        if (!isEditMode) {
            if (TextUtils.isEmpty(bankName) || bankName.equals(getString(R.string.please_select_bank))) {
                showToast(R.string.bank_name_empty);
                return;
            }
        }

        if (realName.isEmpty()) {
            showToast(R.string.holder_name_empty);
            return;
        }
        if (cardNo.isEmpty()) {
            showToast(R.string.card_no_empty);
            return;
        }
        // 银行卡号 16-19 位数字
        String cardNoDigits = cardNo.replaceAll("\\s", "");
        if (cardNoDigits.length() < 16 || cardNoDigits.length() > 19) {
            showToast("银行卡号长度应在 16-19 位");
            return;
        }
        if (!cardNoDigits.matches("\\d+")) {
            showToast("银行卡号只能输入数字");
            return;
        }
        // 手机号必填（与 PC 端保持一致）
        if (TextUtils.isEmpty(mobile)) {
            showToast("请输入银行预留手机号");
            return;
        }
        if (!mobile.matches("^1[3-9]\\d{9}$")) {
            showToast("手机号格式不正确");
            return;
        }

        showTitleRightLoading();
        if (isEditMode && editBankCard != null) {
            updateBankCard(editBankCard.getId(), bankName, cardNo, realName, mobile, isDefaultInt);
        } else {
            addBankCard(bankName, cardNo, realName, mobile, isDefaultInt);
        }
    }

    private void addBankCard(String bankName, String cardNo, String realName, String mobile, int isDefault) {
        AddBankCardReq req = new AddBankCardReq(bankName, cardNo, realName, mobile, isDefault);
        apiService.addBankCard(req)
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<BankCardListRsp>() {
                    @Override
                    protected void onSuccess(BankCardListRsp result) {
                        hideTitleRightLoading();
                        showToast(R.string.add_success);
                        finish();
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        hideTitleRightLoading();
                        handleApiError(code, msg);
                    }
                });
    }

    private void updateBankCard(int id, String bankName, String cardNo, String realName, String mobile, int isDefault) {
        UpdateBankCardReq req = new UpdateBankCardReq(id, bankName, cardNo, realName, mobile, isDefault);
        apiService.updateBankCard(req)
                .subscribeOn(Schedulers.io())
                .observeOn(AndroidSchedulers.mainThread())
                .subscribe(new BaseObserver<BankCardListRsp>() {
                    @Override
                    protected void onSuccess(BankCardListRsp result) {
                        hideTitleRightLoading();
                        showToast(R.string.save_success);
                        finish();
                    }

                    @Override
                    protected void onFail(int code, String msg, String errJson) {
                        hideTitleRightLoading();
                        handleApiError(code, msg);
                    }
                });
    }

    private void handleApiError(int code, String msg) {
        if (code == 400 && !TextUtils.isEmpty(msg)
                && (msg.contains("角色") || msg.contains("role"))) {
            showToast(R.string.role_error_hints);
        } else if (!TextUtils.isEmpty(msg)) {
            showToast(msg);
        }
    }

    private String getTextContent(EditText editText) {
        return editText.getText() != null ? editText.getText().toString().trim() : "";
    }
}
