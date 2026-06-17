<template>
  <el-dialog v-model="visible" :title="`资金明细 - ${username}`" width="900px" :close-on-click-modal="false">
    <div class="mb-16px flex items-center justify-between">
      <div class="text-sm">
        <span class="text-gray-500">可用余额：</span>
        <span class="text-lg font-bold text-blue-500">¥{{ currentBalance.toFixed(2) }}</span>
        <span class="ml-12px text-gray-500">冻结金额：</span>
        <span class="text-lg font-bold text-orange-500">¥{{ currentFrozenBalance.toFixed(2) }}</span>
      </div>
      <div class="flex gap-8px">
        <el-button type="primary" @click="onRecharge">充值</el-button>
        <el-button type="warning" @click="onFreeze">冻结</el-button>
        <el-button type="success" @click="onUnfreeze">解冻</el-button>
        <el-button type="info" @click="onClear">一键清零</el-button>
        <el-button type="danger" @click="onDeduct">扣除</el-button>
      </div>
    </div>

    <el-table v-loading="loadTable" :data="tableData" :border="true" style="width: 100%">
      <el-table-column prop="type_name" label="类型" width="80">
        <template #default="scope">
          <el-tag :type="getTypeTagType(scope.row.type)" size="small">
            {{ getFundTypeName(scope.row) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="amount" label="金额" width="120">
        <template #default="scope">
          <span :class="isFundIncrease(scope.row.type) ? 'text-green-500' : 'text-red-500'">
            {{ isFundIncrease(scope.row.type) ? '+' : '-' }}¥{{ scope.row.amount.toFixed(2) }}
          </span>
        </template>
      </el-table-column>
      <el-table-column prop="balance" label="可用余额" width="120">
        <template #default="scope">
          <span v-if="scope.row.type !== 3">¥{{ getAvailableAfter(scope.row).toFixed(2) }}</span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column prop="frozen_balance" label="冻结金额" width="120">
        <template #default="scope">
          <span v-if="scope.row.type !== 3">¥{{ (scope.row.frozen_balance || 0).toFixed(2) }}</span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column prop="withdraw_status_name" label="提现状态" width="100">
        <template #default="scope">
          <span v-if="scope.row.type === 3">
            <el-tag :type="scope.row.withdraw_status === 1 ? 'success' : scope.row.withdraw_status === 2 ? 'danger' : 'warning'" size="small">
              {{ scope.row.withdraw_status_name || '待审核' }}
            </el-tag>
          </span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column prop="remark" label="备注" min-width="200" />
      <el-table-column prop="operator_name" label="操作人" width="120" />
      <el-table-column prop="created_at" label="时间" width="160" />
    </el-table>

    <div class="mt-16px flex justify-end">
      <el-pagination
        v-model:current-page="queryFrom.page_index"
        v-model:page-size="queryFrom.page_size"
        :page-sizes="[10, 20, 50]"
        :background="true"
        layout="total, sizes, prev, pager, next"
        :total="total"
        @size-change="onSizeChange"
        @current-change="onCurrentChange"
      />
    </div>

    <!-- 充值对话框 -->
    <el-dialog v-model="rechargeVisible" title="充值" width="400px" append-to-body :close-on-click-modal="false">
      <el-form :model="fundForm" label-width="80px">
        <el-form-item label="用户">
          <el-input v-model="fundForm.uid" disabled />
        </el-form-item>
        <el-form-item label="充值金额" required>
          <el-input-number v-model="fundForm.amount" :min="0" :precision="2" :step="0.01" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="fundForm.remark" type="textarea" :rows="2" placeholder="请输入备注" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="rechargeVisible = false">取消</el-button>
        <el-button type="primary" :loading="fundLoading" @click="onConfirmRecharge">确定充值</el-button>
      </template>
    </el-dialog>

    <!-- 扣除对话框 -->
    <el-dialog v-model="deductVisible" title="扣除" width="400px" append-to-body :close-on-click-modal="false">
      <el-form :model="fundForm" label-width="80px">
        <el-form-item label="用户">
          <el-input v-model="fundForm.uid" disabled />
        </el-form-item>
        <el-form-item label="扣除金额" required>
          <el-input-number v-model="fundForm.amount" :min="0" :precision="2" :step="0.01" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="fundForm.remark" type="textarea" :rows="2" placeholder="请输入备注" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="deductVisible = false">取消</el-button>
        <el-button type="danger" :loading="fundLoading" @click="onConfirmDeduct">确定扣除</el-button>
      </template>
    </el-dialog>

    <!-- 冻结对话框 -->
    <el-dialog v-model="freezeVisible" title="冻结资金" width="420px" append-to-body :close-on-click-modal="false">
      <el-form :model="fundForm" label-width="80px">
        <el-form-item label="用户">
          <el-input v-model="fundForm.uid" disabled />
        </el-form-item>
        <el-form-item label="可用余额">
          <span class="text-blue-500 font-bold">¥{{ currentBalance.toFixed(2) }}</span>
        </el-form-item>
        <el-form-item label="冻结金额" required>
          <el-input-number v-model="fundForm.amount" :min="0" :max="currentBalance" :precision="2" :step="0.01" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="fundForm.remark" type="textarea" :rows="2" placeholder="请输入冻结原因" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="freezeVisible = false">取消</el-button>
        <el-button type="warning" :loading="fundLoading" @click="onConfirmFreeze">确认冻结</el-button>
      </template>
    </el-dialog>

    <!-- 解冻对话框 -->
    <el-dialog v-model="unfreezeVisible" title="解冻资金" width="420px" append-to-body :close-on-click-modal="false">
      <el-form :model="fundForm" label-width="80px">
        <el-form-item label="用户">
          <el-input v-model="fundForm.uid" disabled />
        </el-form-item>
        <el-form-item label="冻结金额">
          <span class="text-orange-500 font-bold">¥{{ currentFrozenBalance.toFixed(2) }}</span>
        </el-form-item>
        <el-form-item label="解冻金额" required>
          <el-input-number v-model="fundForm.amount" :min="0" :max="currentFrozenBalance" :precision="2" :step="0.01" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="fundForm.remark" type="textarea" :rows="2" placeholder="请输入备注" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="unfreezeVisible = false">取消</el-button>
        <el-button type="success" :loading="fundLoading" @click="onConfirmUnfreeze">确认解冻</el-button>
      </template>
    </el-dialog>

    <!-- 一键清零确认对话框 -->
    <el-dialog v-model="clearVisible" title="一键清零" width="420px" append-to-body :close-on-click-modal="false">
      <div class="text-center py-16px">
        <div class="text-lg mb-8px">确认清零该用户的资金吗？</div>
        <div class="text-gray-500 text-sm">
          清零后，可用余额和冻结金额都将变为 <span class="text-red-500 font-bold">¥0.00</span>，此操作不可逆。
        </div>
        <div class="mt-16px p-12px bg-gray-50 rounded text-sm text-left">
          <div class="mb-4px">
            <span class="text-gray-500">用户：</span>
            <span>{{ username }}</span>
          </div>
          <div class="mb-4px">
            <span class="text-gray-500">可用余额：</span>
            <span class="text-blue-500 font-bold">¥{{ currentBalance.toFixed(2) }}</span>
          </div>
          <div>
            <span class="text-gray-500">冻结金额：</span>
            <span class="text-orange-500 font-bold">¥{{ currentFrozenBalance.toFixed(2) }}</span>
          </div>
        </div>
        <el-form :model="fundForm" label-width="0" class="mt-16px">
          <el-form-item label="">
            <el-input v-model="fundForm.remark" type="textarea" :rows="2" placeholder="请输入清零原因（选填）" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <el-button @click="clearVisible = false">取消</el-button>
        <el-button type="danger" :loading="fundLoading" @click="onConfirmClear">确认清零</el-button>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<script lang="tsx" setup>
import { ElMessage } from 'element-plus';
import { userBalanceGet, userFundLogGet, userFundRecharge, userFundDeduct, userFundClear, userFundFreeze, userFundUnfreeze } from '@/api/user';

// 类型名称映射
const isFundIncrease = (type: number) => type === 1 || type === 6;

const getTypeName = (type: number) => {
  const map: Record<number, string> = { 1: '充值', 2: '扣除', 3: '提现', 4: '冻结清零', 5: '冻结资金', 6: '解冻' };
  return map[type] || '未知';
};

const getTypeTagType = (type: number) => {
  const map: Record<number, string> = { 1: 'success', 2: 'danger', 3: 'warning', 4: 'info', 5: 'warning', 6: 'success' };
  return map[type] || 'info';
};

const getFundTypeName = (row: any) => {
  if (row?.type === 6) {
    return '解冻';
  }
  const text = `${row?.type_name || ''}${row?.remark || ''}`;
  if (row?.type === 4 || row?.type === 5 || text.includes('\u51bb\u7ed3') || text.includes('\u6e05\u96f6')) {
    return '\u51bb\u7ed3';
  }
  return getTypeName(row?.type);
};

const getAvailableAfter = (row: any) => {
  return (row.balance || 0) - (row.frozen_balance || 0);
};

const props = defineProps<{
  value: boolean;
  uid: string;
  username: string;
}>();

const emit = defineEmits(['update:value']);

const visible = computed({
  get: () => props.value,
  set: val => emit('update:value', val)
});

const currentBalance = ref(0);
const currentFrozenBalance = ref(0);
const tableData = ref<any[]>([]);
const loadTable = ref(false);
const total = ref(0);
const rechargeVisible = ref(false);
const deductVisible = ref(false);
const freezeVisible = ref(false);
const unfreezeVisible = ref(false);
const clearVisible = ref(false);
const fundLoading = ref(false);

const fundForm = reactive({
  uid: '',
  amount: 0,
  remark: ''
});

const resetFundForm = (remark = '') => {
  fundForm.uid = props.uid;
  fundForm.amount = 0;
  fundForm.remark = remark;
};

const getSubmitAmount = () => {
  const amount = Number(fundForm.amount);
  if (!Number.isFinite(amount)) {
    return 0;
  }
  return Math.round(amount * 100) / 100;
};

const queryFrom = reactive({
  page_size: 10,
  page_index: 1
});

// 获取用户余额
const getBalance = () => {
  return userBalanceGet({ uid: props.uid }).then((res: any) => {
    const balance = res.balance || 0;
    const frozenBalance = res.frozen_balance || 0;
    currentBalance.value = balance - frozenBalance;
    currentFrozenBalance.value = frozenBalance;
  });
};

// 获取资金明细
const getFundLog = () => {
  loadTable.value = true;
  return userFundLogGet({ uid: props.uid, ...queryFrom })
    .then((res: any) => {
      loadTable.value = false;
      tableData.value = res.list || [];
      total.value = res.count || 0;
    })
    .catch((err: any) => {
      loadTable.value = false;
      console.error('获取资金明细失败:', err);
      ElMessage.error(err?.msg || err?.message || '获取资金明细失败');
    });
};

// 充值
const onRecharge = () => {
  resetFundForm();
  rechargeVisible.value = true;
};

// 确认充值
const onConfirmRecharge = async () => {
  const amount = getSubmitAmount();
  if (amount <= 0) {
    ElMessage.error('请输入正确的充值金额');
    return;
  }
  fundForm.amount = amount;
  fundLoading.value = true;
  try {
    await userFundRecharge({
      uid: fundForm.uid,
      amount,
      remark: fundForm.remark
    });
    fundLoading.value = false;
    rechargeVisible.value = false;
    ElMessage.success('充值成功');
    await getBalance();
    await getFundLog();
  } catch (err: any) {
    fundLoading.value = false;
    ElMessage.error(err?.msg || '充值失败');
  }
};

// 扣除
const onDeduct = () => {
  resetFundForm();
  deductVisible.value = true;
};

// 确认扣除
const onConfirmDeduct = async () => {
  const amount = getSubmitAmount();
  if (amount <= 0) {
    ElMessage.error('请输入正确的扣除金额');
    return;
  }
  fundForm.amount = amount;
  fundLoading.value = true;
  try {
    await userFundDeduct({
      uid: fundForm.uid,
      amount,
      remark: fundForm.remark
    });
    fundLoading.value = false;
    deductVisible.value = false;
    ElMessage.success('扣除成功');
    await getBalance();
    await getFundLog();
  } catch (err: any) {
    fundLoading.value = false;
    ElMessage.error(err?.msg || '扣除失败');
  }
};

// 冻结
const onFreeze = () => {
  if (currentBalance.value <= 0) {
    ElMessage.warning('当前没有可冻结的可用余额');
    return;
  }
  resetFundForm();
  freezeVisible.value = true;
};

// 确认冻结
const onConfirmFreeze = async () => {
  const amount = getSubmitAmount();
  if (amount <= 0) {
    ElMessage.error('请输入正确的冻结金额');
    return;
  }
  if (amount > currentBalance.value) {
    ElMessage.error('冻结金额不能超过可用余额');
    return;
  }
  fundForm.amount = amount;
  fundLoading.value = true;
  try {
    await userFundFreeze({
      uid: fundForm.uid,
      amount,
      remark: fundForm.remark
    });
    fundLoading.value = false;
    freezeVisible.value = false;
    ElMessage.success('冻结成功');
    await getBalance();
    await getFundLog();
  } catch (err: any) {
    fundLoading.value = false;
    ElMessage.error(err?.msg || '冻结失败');
  }
};

// 解冻
const onUnfreeze = () => {
  if (currentFrozenBalance.value <= 0) {
    ElMessage.warning('当前没有可解冻的冻结金额');
    return;
  }
  resetFundForm();
  unfreezeVisible.value = true;
};

// 确认解冻
const onConfirmUnfreeze = async () => {
  const amount = getSubmitAmount();
  if (amount <= 0) {
    ElMessage.error('请输入正确的解冻金额');
    return;
  }
  if (amount > currentFrozenBalance.value) {
    ElMessage.error('解冻金额不能超过冻结金额');
    return;
  }
  fundForm.amount = amount;
  fundLoading.value = true;
  try {
    await userFundUnfreeze({
      uid: fundForm.uid,
      amount,
      remark: fundForm.remark
    });
    fundLoading.value = false;
    unfreezeVisible.value = false;
    ElMessage.success('解冻成功');
    await getBalance();
    await getFundLog();
  } catch (err: any) {
    fundLoading.value = false;
    ElMessage.error(err?.msg || '解冻失败');
  }
};

// 一键清零
const onClear = () => {
  resetFundForm();
  clearVisible.value = true;
};

// 确认清零
const onConfirmClear = async () => {
  fundLoading.value = true;
  try {
    await userFundClear({
      uid: props.uid,
      remark: fundForm.remark
    });
    fundLoading.value = false;
    clearVisible.value = false;
    ElMessage.success('清零成功');
    fundForm.remark = '';
    await getBalance();
    await getFundLog();
  } catch (err: any) {
    fundLoading.value = false;
    ElMessage.error(err?.msg || '清零失败');
  }
};

const onSizeChange = (size: number) => {
  queryFrom.page_size = size;
  return getFundLog();
};

const onCurrentChange = (current: number) => {
  queryFrom.page_index = current;
  return getFundLog();
};

watch(
  () => props.uid,
  async () => {
    if (props.uid) {
      await getBalance();
      await getFundLog();
    }
  },
  { immediate: true }
);
</script>
