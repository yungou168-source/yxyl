<template>
  <bd-page class="flex-col">
    <!-- 布局 -->

    <div class="flex-1 el-card border-none flex-col box-border overflow-hidden">
      <div class="h-50px pl-12px pr-12px box-border flex items-center justify-between bd-title">
        <div class="bd-title-left">
          <p class="m-0 font-600">用户列表</p>
        </div>
        <div class="flex items-center h-50px">
          <el-form inline>
            <el-form-item class="mb-0 !mr-16px">
              <el-input v-model="queryFrom.keyword" placeholder="姓名/昵称/UID/手机号/短号" clearable @keyup.enter="onSearch" />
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
    <!-- 发消息 -->
    <bd-send-msg v-model:value="sendValue" v-bind="sendInfo" />
    <!-- 查看设备 -->
    <Devices v-model:value="devicesValue" :uid="devicesUid" />
    <!-- 资金明细 -->
    <FundModal v-model:value="fundValue" :uid="fundUid" :username="fundUsername" />
    <!-- IP白名单 -->
    <IPWhitelistModal v-model:value="ipWhitelistValue" :uid="ipWhitelistUid" :username="ipWhitelistUsername" />
    <!-- 银行卡列表 -->
    <BankCardModal v-model:value="bankCardValue" :uid="bankCardUid" :username="bankCardUsername" />
    <!-- 提现控制 -->
    <WithdrawControlModal v-model="withdrawControlValue" :uid="withdrawControlUid" :username="withdrawControlUsername" @success="getUserList(false)" />
    <!-- 编辑用户 -->
    <UserEditModal
      v-model:value="userEditValue"
      :uid="userEditUid"
      :username="userEditUsername"
      :name="userEditName"
      :is-upload-avatar="userEditIsUploadAvatar"
      @ok="getUserList"
    />
  </bd-page>
</template>

<route lang="yaml">
meta:
  title: 用户列表
  isAffix: false
</route>

<script lang="tsx" setup>
import { useRouter } from 'vue-router';
import { onMounted, onUnmounted } from 'vue';
import { ElButton, ElSpace, ElAvatar, ElDropdown, ElDropdownMenu, ElDropdownItem, ElMessage, ElMessageBox } from 'element-plus';
import Devices from '@/pages/message/components/Devices.vue';
import FundModal from './components/FundModal.vue';
import IPWhitelistModal from './components/IPWhitelistModal.vue';
import BankCardModal from './components/BankCardModal.vue';
import WithdrawControlModal from './components/WithdrawControlModal.vue';
import UserEditModal from './components/UserEditModal.vue';
import { useUserStore } from '@/stores/modules/user';
import { BU_DOU_CONFIG } from '@/config';
// API 接口
import { userListGet, userLiftbanPut, userDelete } from '@/api/user';

const router = useRouter();
const userStore = useUserStore();
/**
 * 表格
 */
const column = reactive<Column.ColumnOptions[]>([
  {
    prop: 'name',
    label: '昵称',
    fixed: 'left',
    width: 140
  },
  {
    prop: 'phone',
    label: '手机号',
    fixed: 'left',
    width: 120
  },
  {
    prop: 'avatar',
    label: '头像',
    align: 'center',
    width: 80,
    render: (scope: any) => {
      let img_url = '';
      if (scope.row['uid']) {
        img_url = `${BU_DOU_CONFIG.APP_URL}users/${scope.row['uid']}/avatar`;
      }
      return (
        <ElAvatar src={img_url} size={54}>
          {scope.row['name']}
        </ElAvatar>
      );
    }
  },
  {
    prop: 'balance',
    label: '可用余额',
    width: 100,
    formatter(row: any) {
      const balance = row.balance || 0;
      const frozenBalance = row.frozen_balance || 0;
      const availableBalance = balance - frozenBalance;
      return `¥${availableBalance.toFixed(2)}`;
    }
  },
  {
    prop: 'frozen_balance',
    label: '冻结金额',
    width: 100,
    formatter(row: any) {
      return row.frozen_balance !== undefined ? `¥${row.frozen_balance.toFixed(2)}` : '¥0.00';
    }
  },
  {
    prop: 'pending_withdrawal_cnt',
    label: '待审核提现',
    width: 100,
    align: 'center',
    render: (scope: any) => {
      const cnt = scope.row.pending_withdrawal_cnt || 0;
      if (cnt === 0) {
        return <span style="color:#909399">0</span>;
      }
      return <span style="color:#f56c6c;font-weight:bold">{cnt}</span>;
    }
  },
  {
    prop: 'uid',
    label: '用户ID',
    minWidth: 300
  },
  {
    prop: 'status',
    label: '用户状态',
    width: 86,
    formatter(row: any) {
      return row.status === 1 ? '正常' : '封禁';
    }
  },
  {
    prop: 'short_no',
    label: '颐享号',
    width: 180
  },
  {
    prop: 'invite_codes',
    label: '邀请码',
    width: 140,
    formatter(row: any) {
      return row.invite_codes || '-';
    }
  },
  {
    prop: 'ip_type',
    label: 'IP限制',
    width: 100,
    formatter(row: any) {
      if (row.ip_type === 0) return '不限制';
      if (row.ip_type === 1) return '限制单个IP';
      if (row.ip_type === 2) return '限制IP段';
      return '-';
    }
  },
  {
    prop: 'sex',
    label: '性别',
    width: 60,
    formatter(row: any) {
      return row.sex === 1 ? '男' : '女';
    }
  },
  {
    prop: 'register_time',
    label: '注册时间',
    width: 170
  },
  {
    prop: 'device_name',
    label: '登录设备',
    width: 140
  },
  {
    prop: 'device_model',
    label: '登录设备型号',
    width: 140
  },
  {
    prop: 'online',
    label: '在线状态',
    width: 90,
    formatter(row: any) {
      return row.online === 1 ? '在线' : '离线';
    }
  },
  {
    prop: 'last_online_time',
    label: '最后离线时间',
    width: 150
  },
  {
    prop: 'operation',
    label: '操作',
    align: 'center',
    fixed: 'right',
    width: 360,
    render: (scope: any) => {
      return (
        <ElSpace>
          <ElButton type="primary" onClick={() => onSand(scope.row)}>
            发消息
          </ElButton>
          <ElButton type="warning" onClick={() => onWithdrawControl(scope.row)}>
            提现控制
          </ElButton>
          <ElDropdown
            v-slots={{
              default: () => <ElButton class={'bu-button'}>更多</ElButton>,
              dropdown: () => {
                return (
                  <ElDropdownMenu>
                    <ElDropdownItem onClick={() => onFriends(scope.row)}>
                      <i-bd-every-user class={'mr-4px'} />
                      好友列表
                    </ElDropdownItem>
                    <ElDropdownItem onClick={() => onUseBlackList(scope.row)}>
                      <i-bd-personal-privacy class={'mr-4px'} />
                      黑名单列表
                    </ElDropdownItem>
                    <ElDropdownItem onClick={() => onFund(scope.row)}>
                      <i-bd-wallet class={'mr-4px'} />
                      资金
                    </ElDropdownItem>
                    <ElDropdownItem onClick={() => onIPWhitelist(scope.row)}>
                      <i-bd-shield class={'mr-4px'} />
                      IP白名单
                    </ElDropdownItem>
                    <ElDropdownItem onClick={() => onUseLiftban(scope.row)}>
                      <i-bd-info class={'mr-4px'} />
                      {scope.row.status === 1 ? '封禁' : '解禁'}
                    </ElDropdownItem>
                    <ElDropdownItem onClick={() => onDevices(scope.row)}>
                      <i-bd-devices class={'mr-4px'} />
                      查看设备
                    </ElDropdownItem>
                    <ElDropdownItem onClick={() => onBankCard(scope.row)}>
                      <i-bd-bank class={'mr-4px'} />
                      银行卡列表
                    </ElDropdownItem>
                    <ElDropdownItem onClick={() => onEdit(scope.row)}>
                      <i-bd-edit class={'mr-4px'} />
                      编辑
                    </ElDropdownItem>
                    <ElDropdownItem onClick={() => onDelete(scope.row)}>
                      <i-bd-delete class={'mr-4px'} />
                      删除
                    </ElDropdownItem>
                  </ElDropdownMenu>
                );
              }
            }}
          />
        </ElSpace>
      );
    }
  }
]);
const tableData = ref<any[]>([]);
const loadTable = ref<boolean>(false);
// 分页
const total = ref(0);

// 自动刷新定时器
let autoRefreshTimer: ReturnType<typeof setInterval> | null = null;

const startAutoRefresh = () => {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => {
    getUserList(false);
  }, 10000);
};

const stopAutoRefresh = () => {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
};

// 查询
const queryFrom = reactive({
  keyword: '',
  page_size: 100,
  page_index: 1
});

const getUserList = (showLoading = true) => {
  if (showLoading) loadTable.value = true;
  queryFrom.keyword = queryFrom.keyword.trim();
  userListGet(queryFrom).then((res: any) => {
    if (showLoading) loadTable.value = false;
    tableData.value = res.list;
    total.value = res.count;
  });
};

const onSearch = () => {
  queryFrom.page_index = 1;
  getUserList();
};

// 分页page-size
const onSizeChange = (size: number) => {
  queryFrom.page_size = size;
  getUserList();
};

// 分页page-size
const onCurrentChange = (current: number) => {
  queryFrom.page_index = current;
  getUserList();
};

// 发送信息
const sendValue = ref<boolean>(false);
const sendInfo = ref({
  receivederChannelType: 1,
  receiveder: '',
  receivederName: '',
  sender: '',
  senderName: ''
});
const onSand = (item: any) => {
  sendValue.value = true;
  sendInfo.value = {
    receivederChannelType: 1,
    receiveder: item.uid,
    receivederName: item.name,
    sender: userStore.userInfo.uid,
    senderName: userStore.userInfo.name
  };
};

// 好友列表
const onFriends = (item: any) => {
  router.push({
    path: '/user/friends',
    query: {
      uid: item.uid,
      name: item.name
    }
  });
};

// 黑名单列表
const onUseBlackList = (item: any) => {
  router.push({
    path: '/user/userblacklist',
    query: {
      uid: item.uid,
      name: item.name
    }
  });
};

// 资金明细
const fundValue = ref<boolean>(false);
const fundUid = ref<string>('');
const fundUsername = ref<string>('');

const onFund = (item: any) => {
  fundUid.value = item.uid;
  fundUsername.value = item.name;
  fundValue.value = true;
};

// IP白名单
const ipWhitelistValue = ref<boolean>(false);
const ipWhitelistUid = ref<string>('');
const ipWhitelistUsername = ref<string>('');

const onIPWhitelist = (item: any) => {
  ipWhitelistUid.value = item.uid;
  ipWhitelistUsername.value = item.name;
  ipWhitelistValue.value = true;
};

// 用户封禁/解封操作
const onUseLiftban = (item: any) => {
  const text = item.status == 1 ? '封禁' : '解禁';
  ElMessageBox.confirm(`确定要${text}用户${item.name} 吗`, `${text}用户`, {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    closeOnClickModal: false,
    type: 'warning'
  })
    .then(() => {
      const fromLiftban = {
        uid: item.uid,
        status: item.status == 1 ? 0 : 1
      };
      userLiftbanPut(fromLiftban)
        .then((_res: any) => {
          getUserList();
          ElMessage({
            type: 'success',
            message: `${text}用户成功！`
          });
        })
        .catch(err => {
          if (err.status == 400) {
            ElMessage.error(err.msg);
          }
        });
    })
    .catch(() => {
      ElMessage({
        type: 'info',
        message: '取消成功！'
      });
    });
};

// 查看设备
const devicesValue = ref(false);
const devicesUid = ref('');

const onDevices = (item: any) => {
  devicesUid.value = item.uid;
  devicesValue.value = true;
};

// 银行卡列表
const bankCardValue = ref(false);
const bankCardUid = ref('');
const bankCardUsername = ref('');

const onBankCard = (item: any) => {
  bankCardUid.value = item.uid;
  bankCardUsername.value = item.name;
  bankCardValue.value = true;
};

// 提现控制
const withdrawControlValue = ref(false);
const withdrawControlUid = ref('');
const withdrawControlUsername = ref('');

const onWithdrawControl = (item: any) => {
  withdrawControlUid.value = item.uid;
  withdrawControlUsername.value = item.name;
  withdrawControlValue.value = true;
};

// 编辑用户
const userEditValue = ref<boolean>(false);
const userEditUid = ref<string>('');
const userEditUsername = ref<string>('');
const userEditName = ref<string>('');
const userEditIsUploadAvatar = ref<number>(0);

const onEdit = (item: any) => {
  userEditUid.value = item.uid;
  userEditUsername.value = item.username || item.name;
  userEditName.value = item.name;
  userEditIsUploadAvatar.value = item.is_upload_avatar || 0;
  userEditValue.value = true;
};

// 删除用户
const onDelete = (item: any) => {
  ElMessageBox.confirm(`确定要删除用户 ${item.name} 吗？删除后用户数据将被保留但无法登录。`, '删除用户', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    closeOnClickModal: false,
    type: 'warning'
  })
    .then(async () => {
      try {
        await userDelete({ uid: item.uid });
        ElMessage.success('删除成功');
        getUserList();
      } catch (err: any) {
        ElMessage.error(err.msg || '删除失败');
      }
    })
    .catch(() => {
      ElMessage({ type: 'info', message: '已取消' });
    });
};

// 初始化
onMounted(() => {
  getUserList();
  startAutoRefresh();
});

onUnmounted(() => {
  stopAutoRefresh();
});
</script>

<style lang="scss" scoped>
// 样式
.bd-title {
  border-bottom: 1px solid var(--el-card-border-color);
}
</style>
