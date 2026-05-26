package com.chat.uikit.fragment;

import android.app.AlertDialog;
import android.os.Handler;
import android.os.Looper;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.ImageView;

import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.chat.base.utils.AndroidUtilities;
import com.chat.uikit.R;
import com.chat.uikit.databinding.FragHomeLayoutBinding;
import com.chat.uikit.home.HomeWithdrawalModel;
import com.chat.uikit.home.adapter.HomeWithdrawalAdapter;
import com.chat.uikit.home.entity.HomeContentRsp;
import com.chat.uikit.home.entity.HomeWithdrawalRsp;

import java.util.ArrayList;
import java.util.List;

public class HomeFragment extends com.chat.base.base.WKBaseFragment<FragHomeLayoutBinding> {

    private AlertDialog adDialog;
    private final Runnable dismissAdDialogRunnable = this::dismissAdDialog;
    private boolean isFromLoginOrRegister = false;
    private static final String ARG_FROM_LOGIN = "from_login";

    private HomeWithdrawalAdapter withdrawalAdapter;
    private HomeWithdrawalModel homeWithdrawalModel;
    private final Handler autoScrollHandler = new Handler(Looper.getMainLooper());

    private static final long WITHDRAWAL_POLL_INTERVAL = 15000L;
    private List<HomeContentRsp.WithdrawalRecord> currentWithdrawals = new ArrayList<>();
    private Runnable withdrawalPollRunnable;

    /**
     * 本地 Mock 数据，用于快速验证 UI 渲染。
     * 数据来源：GET /v1/withdrawal/simulation/daily 接口返回的 records 数组。
     * 如需恢复网络请求，注释掉 loadWithdrawal() 中的 mock 分支即可。
     */
    private static final List<HomeContentRsp.WithdrawalRecord> MOCK_WITHDRAWAL_RECORDS = new ArrayList<>();

    static {
        // gender 映射：API "男"→UI "♂"，"女"→UI "♀"
        // amount 映射：API "216万"→UI "216万到账"
        addMock("05-17 08:08", "罗*", "女", "0997", "216万");
        addMock("05-17 08:22", "陆**", "女", "0882", "216万");
        addMock("05-17 08:24", "易**", "女", "6093", "216万");
        addMock("05-17 08:31", "文*", "女", "4679", "216万");
        addMock("05-17 08:36", "贾**", "女", "8969", "216万");
        addMock("05-17 08:43", "董*", "女", "7982", "216万");
        addMock("05-17 08:46", "廖*", "女", "9146", "216万");
        addMock("05-17 08:47", "蔡*", "男", "5628", "216万");
        addMock("05-17 08:50", "郭**", "男", "5037", "216万");
        addMock("05-17 08:52", "邓*", "男", "7215", "216万");
        addMock("05-17 08:54", "梁**", "女", "6676", "216万");
        addMock("05-17 08:55", "袁*", "男", "8000", "216万");
        addMock("05-17 08:57", "许*", "男", "6788", "216万");
        addMock("05-17 09:02", "彭*", "女", "7383", "216万");
        addMock("05-17 09:02", "薛*", "男", "5677", "216万");
        addMock("05-17 09:06", "胡*", "男", "8454", "216万");
        addMock("05-17 09:09", "曹**", "男", "6561", "216万");
        addMock("05-17 09:10", "常*", "女", "4262", "216万");
        addMock("05-17 09:12", "尹**", "男", "1826", "216万");
        addMock("05-17 09:16", "唐**", "男", "0335", "216万");
        addMock("05-17 09:19", "贾**", "男", "9912", "216万");
        addMock("05-17 09:21", "卢*", "女", "9466", "216万");
        addMock("05-17 09:22", "陆*", "男", "0062", "216万");
        addMock("05-17 09:26", "杜**", "男", "0698", "216万");
        addMock("05-17 09:29", "罗*", "女", "0947", "216万");
        addMock("05-17 09:33", "傅**", "女", "6229", "216万");
        addMock("05-17 09:38", "崔**", "男", "3536", "216万");
        addMock("05-17 09:44", "文**", "女", "4587", "216万");
        addMock("05-17 09:46", "邓*", "女", "8831", "216万");
        addMock("05-17 09:46", "廖*", "女", "6289", "216万");
        addMock("05-17 09:48", "方**", "女", "0589", "216万");
        addMock("05-17 09:49", "薛*", "男", "2614", "216万");
        addMock("05-17 09:53", "毛*", "女", "3029", "216万");
        addMock("05-17 09:53", "阎**", "男", "4160", "216万");
        addMock("05-17 09:56", "金**", "女", "4086", "216万");
        addMock("05-17 09:57", "段**", "女", "9027", "216万");
        addMock("05-17 10:00", "孙**", "男", "2102", "216万");
        addMock("05-17 10:03", "魏*", "男", "9731", "216万");
        addMock("05-17 10:04", "方*", "男", "6201", "216万");
        addMock("05-17 10:04", "方*", "男", "2318", "216万");
        addMock("05-17 10:04", "曾**", "男", "0422", "216万");
        addMock("05-17 10:08", "唐**", "男", "8737", "216万");
        addMock("05-17 10:11", "何*", "女", "6557", "216万");
        addMock("05-17 10:17", "郑**", "男", "0969", "216万");
        addMock("05-17 10:25", "杜*", "女", "5064", "216万");
        addMock("05-17 10:32", "马**", "女", "8826", "216万");
        addMock("05-17 10:32", "孙*", "男", "6565", "216万");
        addMock("05-17 10:36", "杨*", "女", "0148", "216万");
        addMock("05-17 10:37", "曾*", "男", "2880", "216万");
        addMock("05-17 10:38", "漕**", "女", "2522", "216万");
        addMock("05-17 10:42", "田*", "男", "2061", "216万");
        addMock("05-17 10:44", "石**", "男", "9034", "216万");
        addMock("05-17 10:45", "魏*", "男", "1340", "216万");
        addMock("05-17 10:47", "蒋*", "男", "2481", "216万");
        addMock("05-17 10:48", "漕*", "女", "3260", "216万");
        addMock("05-17 10:52", "侯*", "男", "7977", "216万");
        addMock("05-17 10:54", "谭**", "男", "8924", "216万");
        addMock("05-17 10:58", "于*", "女", "8725", "216万");
        addMock("05-17 11:00", "李*", "男", "9079", "216万");
        addMock("05-17 11:00", "周*", "女", "4715", "216万");
        addMock("05-17 11:04", "苏*", "男", "2513", "216万");
        addMock("05-17 11:04", "马*", "女", "5691", "216万");
        addMock("05-17 11:10", "尹*", "女", "9182", "216万");
        addMock("05-17 11:10", "叶*", "男", "7104", "216万");
        addMock("05-17 11:19", "邹*", "女", "0034", "216万");
        addMock("05-17 11:20", "董**", "男", "0878", "216万");
        addMock("05-17 11:23", "傅**", "女", "6530", "216万");
        addMock("05-17 11:26", "赵*", "女", "7066", "216万");
        addMock("05-17 11:26", "郑**", "女", "3564", "216万");
        addMock("05-17 11:27", "侯*", "女", "0433", "216万");
        addMock("05-17 11:28", "陆*", "女", "2122", "216万");
        addMock("05-17 11:30", "邓*", "女", "5079", "216万");
        addMock("05-17 11:31", "薛*", "女", "4713", "216万");
        addMock("05-17 11:32", "潘*", "女", "0937", "216万");
        addMock("05-17 11:34", "邹**", "女", "6271", "216万");
        addMock("05-17 11:36", "秦**", "男", "5503", "216万");
        addMock("05-17 11:42", "许*", "女", "8023", "216万");
        addMock("05-17 11:43", "秦*", "男", "8373", "216万");
        addMock("05-17 11:44", "夏*", "男", "2742", "216万");
        addMock("05-17 11:45", "朱*", "女", "6267", "216万");
        addMock("05-17 11:48", "范*", "男", "3816", "216万");
        addMock("05-17 11:49", "唐*", "男", "1277", "216万");
        addMock("05-17 11:49", "陆*", "女", "8759", "216万");
        addMock("05-17 11:54", "顾**", "男", "1240", "216万");
        addMock("05-17 12:00", "潘**", "男", "1016", "216万");
        addMock("05-17 12:04", "侯*", "女", "1104", "216万");
        addMock("05-17 12:06", "蔡**", "女", "7358", "216万");
        addMock("05-17 12:12", "萧*", "男", "4803", "216万");
        addMock("05-17 12:19", "何*", "男", "4944", "216万");
        addMock("05-17 12:23", "阎**", "女", "5472", "216万");
        addMock("05-17 12:24", "郝**", "男", "7971", "216万");
        addMock("05-17 12:26", "邵*", "男", "2825", "216万");
        addMock("05-17 12:26", "田*", "男", "2368", "216万");
        addMock("05-17 12:27", "卢**", "女", "4085", "216万");
        addMock("05-17 12:29", "阎*", "女", "2704", "216万");
        addMock("05-17 12:34", "谢*", "男", "6517", "216万");
        addMock("05-17 12:37", "段*", "女", "8406", "216万");
        addMock("05-17 12:38", "孔*", "男", "2244", "216万");
        addMock("05-17 12:39", "薛**", "男", "2619", "216万");
        addMock("05-17 12:39", "任**", "男", "2045", "216万");
        addMock("05-17 12:41", "史**", "女", "9245", "216万");
        addMock("05-17 12:41", "范*", "男", "6184", "216万");
        addMock("05-17 12:43", "周**", "女", "4266", "216万");
        addMock("05-17 12:47", "常*", "女", "8636", "216万");
        addMock("05-17 12:50", "贾**", "男", "1056", "216万");
        addMock("05-17 12:50", "梁**", "男", "5354", "216万");
        addMock("05-17 12:52", "阎**", "男", "4789", "216万");
        addMock("05-17 12:55", "顾*", "男", "8612", "216万");
        addMock("05-17 12:58", "谢**", "男", "9993", "216万");
        addMock("05-17 13:05", "董**", "男", "1586", "216万");
        addMock("05-17 13:14", "朱**", "男", "5457", "216万");
        addMock("05-17 13:14", "龙*", "男", "1676", "216万");
        addMock("05-17 13:15", "魏*", "女", "3865", "216万");
        addMock("05-17 13:16", "文*", "男", "4680", "216万");
        addMock("05-17 13:17", "姚**", "男", "0393", "216万");
        addMock("05-17 13:19", "郑*", "女", "9059", "216万");
        addMock("05-17 13:21", "顾*", "女", "1168", "216万");
        addMock("05-17 13:21", "王*", "男", "3936", "216万");
        addMock("05-17 13:27", "何*", "男", "5064", "216万");
        addMock("05-17 13:27", "任*", "女", "5969", "216万");
        addMock("05-17 13:31", "方*", "男", "1699", "216万");
        addMock("05-17 13:32", "龚**", "男", "3055", "216万");
        addMock("05-17 13:36", "史*", "男", "5814", "216万");
        addMock("05-17 13:37", "吕*", "女", "8669", "216万");
        addMock("05-17 13:38", "易*", "男", "0371", "216万");
        addMock("05-17 13:41", "龚**", "男", "3644", "216万");
        addMock("05-17 13:41", "郝**", "男", "3693", "216万");
        addMock("05-17 13:42", "周**", "女", "5231", "216万");
        addMock("05-17 13:44", "曾*", "女", "1379", "216万");
        addMock("05-17 13:46", "范*", "男", "1765", "216万");
        addMock("05-17 13:53", "杨**", "男", "2843", "216万");
        addMock("05-17 13:55", "郭*", "男", "2365", "216万");
        addMock("05-17 13:57", "姜**", "男", "7053", "216万");
        addMock("05-17 13:58", "董*", "女", "4398", "216万");
        addMock("05-17 14:00", "梁**", "女", "1520", "216万");
        addMock("05-17 14:02", "孔*", "男", "2482", "216万");
        addMock("05-17 14:02", "苏*", "男", "1429", "216万");
        addMock("05-17 14:02", "石**", "女", "0743", "216万");
        addMock("05-17 14:03", "廖*", "男", "2428", "216万");
        addMock("05-17 14:03", "漕*", "女", "4666", "216万");
        addMock("05-17 14:03", "朱*", "男", "2181", "216万");
        addMock("05-17 14:05", "张**", "男", "2500", "216万");
        addMock("05-17 14:05", "王*", "女", "1811", "216万");
        addMock("05-17 14:09", "龙**", "女", "1715", "216万");
        addMock("05-17 14:13", "任*", "男", "7063", "216万");
        addMock("05-17 14:20", "傅**", "女", "2830", "216万");
        addMock("05-17 14:20", "卢*", "女", "9892", "216万");
        addMock("05-17 14:24", "侯**", "男", "6774", "216万");
        addMock("05-17 14:28", "李*", "女", "0068", "216万");
        addMock("05-17 14:28", "汤*", "女", "1356", "216万");
        addMock("05-17 14:31", "袁*", "女", "8057", "216万");
        addMock("05-17 14:31", "卢**", "男", "7500", "216万");
        addMock("05-17 14:35", "郝**", "女", "2638", "216万");
        addMock("05-17 14:36", "阎**", "女", "0618", "216万");
        addMock("05-17 14:40", "郭*", "女", "2895", "216万");
        addMock("05-17 14:42", "冯*", "女", "4982", "216万");
        addMock("05-17 14:45", "蒋*", "女", "8304", "216万");
        addMock("05-17 14:46", "武*", "女", "7056", "216万");
        addMock("05-17 14:53", "魏**", "男", "6353", "216万");
        addMock("05-17 14:57", "夏*", "女", "3645", "216万");
        addMock("05-17 15:00", "杜**", "女", "0899", "216万");
        addMock("05-17 15:04", "王**", "女", "6582", "216万");
        addMock("05-17 15:08", "贺*", "女", "3993", "216万");
        addMock("05-17 15:08", "汤**", "男", "3945", "216万");
        addMock("05-17 15:10", "罗*", "女", "9725", "216万");
        addMock("05-17 15:13", "邵*", "女", "4389", "216万");
        addMock("05-17 15:18", "漕**", "女", "1142", "216万");
        addMock("05-17 15:19", "程**", "男", "1038", "216万");
        addMock("05-17 15:21", "郑**", "女", "9684", "216万");
        addMock("05-17 15:21", "孙**", "男", "5962", "216万");
        addMock("05-17 15:25", "龚**", "男", "5803", "216万");
        addMock("05-17 15:26", "夏**", "男", "9405", "216万");
        addMock("05-17 15:29", "漕**", "男", "3973", "216万");
        addMock("05-17 15:31", "汪**", "男", "7367", "216万");
        addMock("05-17 15:32", "孙**", "女", "0466", "216万");
        addMock("05-17 15:35", "谢*", "男", "4078", "216万");
        addMock("05-17 15:36", "林**", "男", "6088", "216万");
        addMock("05-17 15:37", "郭*", "男", "0809", "216万");
        addMock("05-17 15:37", "金**", "女", "8191", "216万");
        addMock("05-17 15:41", "韩**", "女", "4929", "216万");
        addMock("05-17 15:42", "阎**", "男", "5016", "216万");
        addMock("05-17 15:42", "孙**", "男", "6746", "216万");
        addMock("05-17 15:51", "董**", "女", "5494", "216万");
        addMock("05-17 15:54", "孟*", "男", "2169", "216万");
        addMock("05-17 15:56", "蒋**", "女", "7812", "216万");
        addMock("05-17 15:58", "余*", "男", "1609", "216万");
        addMock("05-17 15:58", "唐*", "男", "0534", "216万");
        addMock("05-17 16:02", "白*", "男", "5326", "216万");
        addMock("05-17 16:04", "贾**", "女", "1401", "216万");
        addMock("05-17 16:06", "沈**", "男", "2832", "216万");
        addMock("05-17 16:07", "朱*", "男", "7393", "216万");
        addMock("05-17 16:15", "田**", "男", "0808", "216万");
        addMock("05-17 16:16", "金**", "女", "4112", "216万");
        addMock("05-17 16:17", "白*", "男", "0737", "216万");
        addMock("05-17 16:21", "崔*", "男", "7584", "216万");
        addMock("05-17 16:22", "毛**", "女", "4060", "216万");
        addMock("05-17 16:25", "谭**", "男", "5797", "216万");
        addMock("05-17 16:33", "杜*", "女", "8733", "216万");
        addMock("05-17 16:43", "龚*", "女", "7759", "216万");
        addMock("05-17 16:45", "高*", "男", "2557", "216万");
    }

    private static void addMock(String date, String name, String gender, String account, String amount) {
        HomeContentRsp.WithdrawalRecord record = new HomeContentRsp.WithdrawalRecord();
        record.setDate(date);
        record.setName(name);
        record.setGender("男".equals(gender) ? "♂" : "♀");
        record.setAccount("****" + account);
        record.setAmount(amount + "到账");
        MOCK_WITHDRAWAL_RECORDS.add(record);
    }

    private void loadWithdrawalFromMock() {
        currentWithdrawals = new ArrayList<>(MOCK_WITHDRAWAL_RECORDS);
        wkVBinding.withdrawalContainer.setVisibility(View.VISIBLE);
        withdrawalAdapter.setData(currentWithdrawals);
        withdrawalAdapter.startAutoScroll();
        // mock 模式下不启动轮询，避免无效网络请求
    }

    public static HomeFragment newInstance(boolean fromLogin) {
        HomeFragment fragment = new HomeFragment();
        android.os.Bundle args = new android.os.Bundle();
        args.putBoolean(ARG_FROM_LOGIN, fromLogin);
        fragment.setArguments(args);
        return fragment;
    }

    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getArguments() != null) {
            isFromLoginOrRegister = getArguments().getBoolean(ARG_FROM_LOGIN, false);
        }
    }

    @Override
    protected FragHomeLayoutBinding getViewBinding() {
        return FragHomeLayoutBinding.inflate(getLayoutInflater());
    }

    @Override
    protected void initPresenter() {
        homeWithdrawalModel = new HomeWithdrawalModel();
    }

    @Override
    protected boolean isShowTitleBottomView() {
        return false;
    }

    @Override
    protected void initView() {
        View statusBarView = wkVBinding.titleBarLayout.statusBarView;
        if (statusBarView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(statusBarView, (v, windowInsets) -> {
                int topInset = windowInsets.getInsets(WindowInsetsCompat.Type.statusBars()).top;
                if (topInset > 0) {
                    v.getLayoutParams().height = topInset;
                    v.setVisibility(View.VISIBLE);
                    v.requestLayout();
                }
                return windowInsets;
            });
        }

        setupWithdrawalList();
        loadWithdrawal();

        if (isFromLoginOrRegister) {
            showAdDialog();
        }
    }

    private void setupWithdrawalList() {
        withdrawalAdapter = new HomeWithdrawalAdapter(wkVBinding.withdrawalRv);
        wkVBinding.withdrawalRv.setLayoutManager(new LinearLayoutManager(requireContext()));
        wkVBinding.withdrawalRv.setAdapter(withdrawalAdapter);
        wkVBinding.withdrawalRv.addItemDecoration(new HomeWithdrawalAdapter.WithdrawalItemDecoration());
        withdrawalAdapter.setData(null);
    }

    private void loadWithdrawal() {
        // TODO: 恢复网络请求时，删除 loadWithdrawalFromMock() 调用，并取消注释网络请求的代码
        loadWithdrawalFromMock();
    }

    private void startWithdrawalPolling() {
        stopWithdrawalPolling();
        withdrawalPollRunnable = new Runnable() {
            @Override
            public void run() {
                if (wkVBinding == null || !isResumed()) {
                    return;
                }
                // 定期刷新提现数据，保持列表最新
                if (homeWithdrawalModel != null) {
                    homeWithdrawalModel.getDailySimRecords(new HomeWithdrawalModel.IHomeWithdrawal() {
                        @Override
                        public void onResult(int code, String msg, HomeWithdrawalRsp data) {
                            if (wkVBinding == null || !isAdded()) return;
                            if (code == 0 && data != null && data.getData() != null
                                    && data.getData().getRecords() != null
                                    && !data.getData().getRecords().isEmpty()) {

                                List<HomeWithdrawalRsp.WithdrawalItem> apiRecords = data.getData().getRecords();
                                List<HomeContentRsp.WithdrawalRecord> converted = new ArrayList<>();
                                for (HomeWithdrawalRsp.WithdrawalItem item : apiRecords) {
                                    HomeContentRsp.WithdrawalRecord record = new HomeContentRsp.WithdrawalRecord();
                                    record.setDate(item.getDate());
                                    record.setName(item.getName());
                                    record.setGender(item.getGender());
                                    record.setAccount(item.getAccount_tail());
                                    record.setAmount(item.getAmount());
                                    converted.add(record);
                                }

                                currentWithdrawals = converted;
                                withdrawalAdapter.setData(currentWithdrawals);
                            } else {
                                String dataStatus = "null";
                                if (data != null) {
                                    dataStatus = "code=" + data.getCode() + ", msg=" + data.getMsg()
                                        + ", data=" + (data.getData() != null ? "notnull" : "null")
                                        + ", records=" + (data.getData() != null && data.getData().getRecords() != null ? data.getData().getRecords().size() : "null");
                                }
                                logToFile("polling withdrawal failed: " + dataStatus);
                            }
                        }
                    });
                }
                autoScrollHandler.postDelayed(this, WITHDRAWAL_POLL_INTERVAL);
            }
        };
        autoScrollHandler.postDelayed(withdrawalPollRunnable, WITHDRAWAL_POLL_INTERVAL);
    }

    private void stopWithdrawalPolling() {
        if (withdrawalPollRunnable != null) {
            autoScrollHandler.removeCallbacks(withdrawalPollRunnable);
            withdrawalPollRunnable = null;
        }
    }

    private void showAdDialog() {
        View view = LayoutInflater.from(requireContext()).inflate(R.layout.act_home_ad_layout, null);
        ImageView adIv = view.findViewById(R.id.adIv);
        ImageView closeIv = view.findViewById(R.id.closeIv);

        adIv.setImageResource(R.mipmap.ad);

        adDialog = new AlertDialog.Builder(requireContext(), R.style.TransparentDialogNoAnimation)
                .create();
        adDialog.setCanceledOnTouchOutside(false);
        adDialog.show();
        adDialog.setContentView(view);

        android.view.Window window = adDialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawableResource(android.R.color.transparent);
            android.view.WindowManager.LayoutParams params = window.getAttributes();
            params.width = AndroidUtilities.getScreenWidth() - dpToPx(24);
            window.setAttributes(params);
        }

        closeIv.setOnClickListener(v -> dismissAdDialog());

        autoScrollHandler.postDelayed(dismissAdDialogRunnable, 5000);
    }

    private void dismissAdDialog() {
        autoScrollHandler.removeCallbacks(dismissAdDialogRunnable);
        if (adDialog != null && adDialog.isShowing()) {
            adDialog.dismiss();
        }
        adDialog = null;
    }

    private int dpToPx(int dp) {
        return (int) (dp * requireContext().getResources().getDisplayMetrics().density);
    }

    private void logToFile(String msg) {
        com.chat.base.utils.DebugLogUtils.logNet("HomeFragment", msg);
        try {
            java.io.File dir = new java.io.File(requireContext().getExternalFilesDir(null), "home_logs");
            if (!dir.exists()) dir.mkdirs();
            java.io.File file = new java.io.File(dir, "home_withdrawal_debug.txt");
            java.io.PrintWriter pw = new java.io.PrintWriter(new java.io.FileWriter(file, true));
            pw.println("[" + new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS").format(new java.util.Date()) + "] " + msg);
            pw.close();
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (withdrawalAdapter != null && withdrawalAdapter.getItemCount() > 0) {
            withdrawalAdapter.startAutoScroll();
            // mock 模式下不启动轮询，避免无效网络请求
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        stopWithdrawalPolling();
        if (withdrawalAdapter != null) {
            withdrawalAdapter.stopAutoScroll();
        }
    }

    @Override
    public void onDestroyView() {
        stopWithdrawalPolling();
        if (withdrawalAdapter != null) {
            withdrawalAdapter.stopAutoScroll();
        }
        dismissAdDialog();
        homeWithdrawalModel = null;
        super.onDestroyView();
    }
}
