<template>
  <bd-page class="flex-col">
    <!-- 布局 -->
    <div class="flex-1 el-card border-none flex-col box-border overflow-hidden">
      <div class="h-50px pl-12px pr-12px box-border flex items-center justify-between bd-title">
        <div class="bd-title-left">
          <p class="m-0 font-600">提现管理</p>
        </div>
        <div class="flex items-center h-50px">
          <el-form inline>
            <el-form-item class="mb-0 !mr-16px">
              <el-input
                v-model="queryFrom.keyword"
                placeholder="请输入手机号"
                clearable
                style="width: 180px"
                @keyup.enter="onSearch"
                @clear="onSearch"
              />
            </el-form-item>
            <el-form-item class="mb-0 !mr-16px">
              <el-select v-model="queryFrom.status" placeholder="全部状态" clearable style="width: 120px">
                <el-option label="全部" :value="-1" />
                <el-option label="待审核" :value="0" />
                <el-option label="已通过" :value="1" />
                <el-option label="已拒绝" :value="2" />
              </el-select>
            </el-form-item>
            <el-form-item class="mb-0 !mr-0">
              <el-button type="primary" @click="onSearch">查询</el-button>
            </el-form-item>
          </el-form>
        </div>
      </div>
      <div class="flex-1 overflow-hidden p-12px">
        <el-table v-loading="loadTable" :data="tableData" :border="true" style="width: 100%; height: 100%">
          <el-table-column type="index" :width="42" :align="'center'" :fixed="'left'">
            <template #header>
              <i-bd-setting class="cursor-pointer" size="16" />
            </template>
          </el-table-column>
          <el-table-column v-for="item in column" v-bind="item" :key="item.prop">
            <template #default="scope">
              <template v-if="item.render">
                <component :is="item.render" :row="scope.row"> </component>
              </template>
              <template v-else-if="item.formatter">
                <slot :name="item.prop" :row="scope.row">{{ item.formatter(scope.row) }}</slot>
              </template>
              <template v-else-if="item.prop">
                <slot :name="item.prop" :row="scope.row">{{ scope.row[item.prop!] }}</slot>
              </template>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <div class="bd-card-footer pl-12px pr-12px mb-12px flex items-center justify-between">
        <div></div>
        <el-pagination
          v-model:current-page="queryFrom.page_index"
          v-model:page-size="queryFrom.page_size"
          :page-sizes="[15, 20, 30, 50, 100]"
          :background="true"
          layout="total, sizes, prev, pager, next, jumper"
          :total="total"
          @size-change="onSizeChange"
          @current-change="onCurrentChange"
        />
      </div>
    </div>

    <!-- 拒绝原因弹窗 -->
    <el-dialog v-model="rejectDialogVisible" title="拒绝提现" width="400px" :align-center="true" :close-on-click-modal="false">
      <el-form :model="rejectForm" label-width="80px">
        <el-form-item label="拒绝原因">
          <el-input v-model="rejectForm.remark" type="textarea" :rows="3" placeholder="请输入拒绝原因" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-space>
          <el-button @click="rejectDialogVisible = false">取消</el-button>
          <el-button type="primary" :loading="rejectLoading" @click="onRejectConfirm">确定</el-button>
        </el-space>
      </template>
    </el-dialog>

    <!-- 修改银行卡弹窗 -->
    <el-dialog
      v-model="editBankCardVisible"
      title="修改银行卡号"
      width="450px"
      :align-center="true"
      :close-on-click-modal="false"
    >
      <el-form :model="editBankCardForm" label-width="90px">
        <el-form-item label="当前卡号">
          <el-input :model-value="editBankCardForm.cardNo" disabled />
        </el-form-item>
        <el-form-item label="新银行卡号" required>
          <el-input v-model="editBankCardForm.newCardNo" placeholder="请输入新银行卡号" clearable />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-space>
          <el-button @click="editBankCardVisible = false">取消</el-button>
          <el-button type="primary" :loading="editBankCardLoading" @click="onConfirmEditBankCard">确定</el-button>
        </el-space>
      </template>
    </el-dialog>
  </bd-page>
</template>

<route lang="yaml">
meta:
  title: 提现管理
  isAffix: false
</route>

<script lang="tsx" setup>
import { onMounted, onUnmounted } from 'vue';
import { ElButton, ElSpace, ElTag, ElMessageBox, ElMessage } from 'element-plus';
import { withdrawalList, withdrawalPass, withdrawalReject, withdrawalUpdateBankCard, bankCardList } from '@/api/withdrawal';

const rejectDialogVisible = ref(false);
const rejectLoading = ref(false);
const rejectForm = reactive({
  id: '',
  remark: ''
});

// 修改银行卡弹窗
const editBankCardVisible = ref(false);
const editBankCardLoading = ref(false);
const editBankCardForm = reactive({
  id: '',
  cardNo: '',
  newCardNo: ''
});

/**
 * 表格
 */
const column = reactive<Column.ColumnOptions[]>([
  {
    prop: 'user_name',
    label: '用户名称',
    fixed: 'left',
    width: 120
  },
  {
    prop: 'user_phone',
    label: '手机号',
    fixed: 'left',
    width: 120
  },
  {
    prop: 'bank_name',
    label: '银行名称',
    width: 120
  },
  {
    prop: 'bank_account_name',
    label: '开户名',
    width: 120
  },
  {
    prop: 'bank_card_no',
    label: '银行卡号',
    width: 180
  },
  {
    prop: 'amount',
    label: '提现金额',
    width: 100,
    formatter(row: any) {
      return `¥${row.amount.toFixed(2)}`;
    }
  },
  {
    prop: 'status_name',
    label: '状态',
    width: 90,
    render: (scope: any) => {
      const statusMap: any = {
        0: { text: '待审核', type: 'warning' },
        1: { text: '已通过', type: 'success' },
        2: { text: '已拒绝', type: 'danger' }
      };
      const status = statusMap[scope.row.status] || { text: '未知', type: 'info' };
      return <ElTag type={status.type}>{status.text}</ElTag>;
    }
  },
  {
    prop: 'created_at',
    label: '申请时间',
    width: 170
  },
  {
    prop: 'updated_at',
    label: '操作时间',
    width: 170,
    formatter(row: any) {
      if (!row.updated_at || row.updated_at === '0001-01-01T00:00:00Z') {
        return '-';
      }
      return row.updated_at;
    }
  },
  {
    prop: 'operation',
    label: '操作',
    align: 'center',
    fixed: 'right',
    width: 260,
    render: (scope: any) => {
      return (
        <ElSpace>
          {scope.row.status === 0 && (
            <ElButton type="success" onClick={() => onPass(scope.row)}>
              通过
            </ElButton>
          )}
          {scope.row.status === 0 && (
            <ElButton type="danger" onClick={() => onReject(scope.row)}>
              拒绝
            </ElButton>
          )}
          <ElButton type="primary" onClick={() => onEditBankCard(scope.row)}>
            修改银行卡
          </ElButton>
        </ElSpace>
      );
    }
  }
]);

const tableData = ref<any[]>([]);
const loadTable = ref<boolean>(false);
// 分页
const total = ref(0);

const queryFrom = reactive({
  keyword: '',
  status: -1,
  page_size: 15,
  page_index: 1
});

// 自动刷新定时器
let autoRefreshTimer: ReturnType<typeof setInterval> | null = null;

const startAutoRefresh = () => {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => {
    getWithdrawalList(false); // 自动刷新不显示 loading
  }, 10000);
};

const stopAutoRefresh = () => {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
};

const getWithdrawalList = (showLoading = true) => {
  if (showLoading) loadTable.value = true;
  withdrawalList(queryFrom)
    .then((res: any) => {
      if (showLoading) loadTable.value = false;
      tableData.value = res.list || [];
      total.value = res.count || 0;
    })
    .catch(() => {
      if (showLoading) loadTable.value = false;
    });
};

const onSearch = () => {
  queryFrom.page_index = 1;
  getWithdrawalList();
};

// 分页page-size
const onSizeChange = (size: number) => {
  queryFrom.page_size = size;
  queryFrom.page_index = 1;
  getWithdrawalList();
};

// 分页page-size
const onCurrentChange = (current: number) => {
  queryFrom.page_index = current;
  getWithdrawalList();
};

// 审核通过
const onPass = (item: any) => {
  ElMessageBox.confirm(`确定要通过用户 ${item.user_name} 的提现申请吗？`, '审核确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    closeOnClickModal: false,
    type: 'warning'
  })
    .then(() => {
      withdrawalPass(String(item.id))
        .then((_res: any) => {
          getWithdrawalList();
          ElMessage({ type: 'success', message: '审核通过成功！' });
        })
        .catch((err: any) => {
          ElMessage.error(err.msg || '操作失败');
        });
    })
    .catch(() => {});
};

// 拒绝
const onReject = (item: any) => {
  rejectForm.id = String(item.id);
  rejectForm.remark = '';
  rejectDialogVisible.value = true;
};

// 确认拒绝
const onRejectConfirm = () => {
  if (!rejectForm.remark.trim()) {
    ElMessage.warning('请输入拒绝原因');
    return;
  }
  rejectLoading.value = true;
  withdrawalReject(rejectForm.id, { remark: rejectForm.remark })
    .then((_res: any) => {
      rejectLoading.value = false;
      rejectDialogVisible.value = false;
      getWithdrawalList();
      ElMessage({ type: 'success', message: '已拒绝该提现申请！' });
    })
    .catch((err: any) => {
      rejectLoading.value = false;
      ElMessage.error(err.msg || '操作失败');
    });
};

// 修改银行卡
const onEditBankCard = (item: any) => {
  editBankCardForm.id = String(item.id);
  editBankCardForm.cardNo = item.bank_card_no || '';
  editBankCardForm.newCardNo = '';
  editBankCardVisible.value = true;
};

// 确认修改银行卡
const onConfirmEditBankCard = () => {
  if (!editBankCardForm.newCardNo.trim()) {
    ElMessage.warning('请输入新银行卡号');
    return;
  }
  editBankCardLoading.value = true;
  withdrawalUpdateBankCard(editBankCardForm.id, { card_no: editBankCardForm.newCardNo })
    .then(() => {
      editBankCardLoading.value = false;
      editBankCardVisible.value = false;
      getWithdrawalList();
      ElMessage({ type: 'success', message: '银行卡号修改成功！' });
    })
    .catch((err: any) => {
      editBankCardLoading.value = false;
      ElMessage.error(err.msg || '修改失败');
    });
};

// 初始化
onMounted(() => {
  getWithdrawalList();
  startAutoRefresh();
});

onUnmounted(() => {
  stopAutoRefresh();
});
</script>

<style lang="scss" scoped>
.bd-title {
  border-bottom: 1px solid var(--el-card-border-color);
}
</style>
