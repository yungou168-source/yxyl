<template>
  <bd-page class="flex-col">
    <div class="flex-1 el-card border-none flex-col box-border overflow-hidden">
      <div class="h-50px pl-12px pr-12px box-border flex items-center justify-between bd-title">
        <div class="bd-title-left">
          <p class="m-0 font-600">邀请码管理</p>
        </div>
        <div class="flex items-center h-50px gap-8px">
          <el-button type="primary" @click="onAdd">添加邀请码</el-button>
        </div>
      </div>
      <div class="flex-1 overflow-hidden p-12px">
        <el-table v-loading="loadTable" :data="tableData" :border="true" style="width: 100%; height: 100%">
          <el-table-column prop="invite_code" label="邀请码" width="150" />
          <el-table-column prop="uid" label="邀请人UID" min-width="300" />
          <el-table-column prop="inviter_name" label="邀请人名称" width="150" />
          <el-table-column prop="used_count" label="已使用次数" width="120" />
          <el-table-column prop="max_count" label="最大使用次数" width="120">
            <template #default="scope">
              {{ scope.row.max_count === -1 ? '无限制' : scope.row.max_count }}
            </template>
          </el-table-column>
          <el-table-column prop="status" label="状态" width="100">
            <template #default="scope">
              <el-tag :type="scope.row.status === 1 ? 'success' : 'info'" size="small">
                {{ scope.row.status === 1 ? '启用' : '禁用' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="created_at" label="创建时间" width="170" />
          <el-table-column label="操作" width="230" fixed="right">
            <template #default="scope">
              <el-space>
                <el-button type="primary" link size="small" @click="onToggleStatus(scope.row)">
                  {{ scope.row.status === 1 ? '禁用' : '启用' }}
                </el-button>
                <el-button type="warning" link size="small" @click="onEdit(scope.row)"> 修改 </el-button>
                <el-button type="danger" link size="small" @click="onDelete(scope.row)"> 删除 </el-button>
              </el-space>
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

    <!-- 添加邀请码对话框 -->
    <el-dialog v-model="addVisible" title="添加邀请码" width="450px" :close-on-click-modal="false">
      <el-form :model="addForm" label-width="100px">
        <el-form-item label="邀请人UID" required>
          <el-input v-model="addForm.uid" placeholder="请输入邀请人UID" />
        </el-form-item>
        <el-form-item label="最大使用次数">
          <el-input-number v-model="addForm.max_count" :min="-1" :step="1" style="width: 100%" />
          <div class="text-xs text-gray-500 mt-4px">-1 表示无限制</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addVisible = false">取消</el-button>
        <el-button type="primary" :loading="addLoading" @click="onConfirmAdd">确定添加</el-button>
      </template>
    </el-dialog>

    <!-- 修改邀请码对话框 -->
    <el-dialog v-model="editVisible" title="修改邀请码" width="450px" :close-on-click-modal="false">
      <el-form :model="editForm" label-width="100px">
        <el-form-item label="当前邀请码">
          <el-input :model-value="editForm.old_invite_code" disabled />
        </el-form-item>
        <el-form-item label="邀请码ID">
          <el-input :model-value="editForm.id" disabled />
        </el-form-item>
        <el-form-item label="新邀请码" required>
          <el-input
            v-model="editForm.invite_code"
            placeholder="请输入8位纯数字邀请码"
            maxlength="8"
            @input="editForm.invite_code = editForm.invite_code.replace(/\D/g, '')"
          />
          <div class="text-xs text-gray-500 mt-4px">请输入8位纯数字邀请码</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="editLoading" @click="onConfirmEdit">确定修改</el-button>
      </template>
    </el-dialog>
  </bd-page>
</template>

<route lang="yaml">
meta:
  title: 邀请码管理
  isAffix: false
</route>

<script lang="tsx" setup>
import { ElMessage, ElMessageBox } from 'element-plus';
import { inviteCodeAdd, inviteCodeList, inviteCodeUpdateStatus, inviteCodeDelete, inviteCodeUpdate } from '@/api/user';

const tableData = ref<any[]>([]);
const loadTable = ref(false);
const total = ref(0);
const addVisible = ref(false);
const addLoading = ref(false);
const editVisible = ref(false);
const editLoading = ref(false);

const addForm = reactive({
  uid: '',
  max_count: -1
});

const editForm = reactive({
  id: 0,
  old_invite_code: '',
  invite_code: ''
});

const queryFrom = reactive({
  page_size: 15,
  page_index: 1
});

// 获取邀请码列表
const getList = () => {
  loadTable.value = true;
  inviteCodeList(queryFrom)
    .then((res: any) => {
      loadTable.value = false;
      tableData.value = res.list || [];
      total.value = res.count || 0;
    })
    .catch(() => {
      loadTable.value = false;
    });
};

// 添加
const onAdd = () => {
  addForm.uid = '';
  addForm.max_count = -1;
  addVisible.value = true;
};

// 确认添加
const onConfirmAdd = () => {
  if (!addForm.uid) {
    ElMessage.error('请输入邀请人UID');
    return;
  }
  addLoading.value = true;
  inviteCodeAdd({
    uid: addForm.uid,
    max_count: addForm.max_count
  })
    .then(() => {
      addLoading.value = false;
      addVisible.value = false;
      ElMessage.success('添加成功');
      getList();
    })
    .catch((err: any) => {
      addLoading.value = false;
      ElMessage.error(err.msg || '添加失败');
    });
};

// 修改
const onEdit = (row: any) => {
  editForm.id = row.id;
  editForm.old_invite_code = row.invite_code;
  editForm.invite_code = '';
  editVisible.value = true;
};

// 确认修改
const onConfirmEdit = () => {
  if (!editForm.invite_code) {
    ElMessage.error('请输入新邀请码');
    return;
  }
  if (editForm.invite_code.length !== 8) {
    ElMessage.error('邀请码必须为8位');
    return;
  }
  editLoading.value = true;
  inviteCodeUpdate({
    id: editForm.id,
    invite_code: editForm.invite_code
  })
    .then(() => {
      editLoading.value = false;
      editVisible.value = false;
      ElMessage.success('修改成功');
      getList();
    })
    .catch((err: any) => {
      editLoading.value = false;
      ElMessage.error(err.msg || '修改失败');
    });
};

// 切换状态
const onToggleStatus = (row: any) => {
  const newStatus = row.status === 1 ? 0 : 1;
  const text = newStatus === 1 ? '启用' : '禁用';
  ElMessageBox.confirm(`确定要${text}该邀请码吗？`, `${text}确认`, {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  })
    .then(() => {
      inviteCodeUpdateStatus({ id: row.id, status: newStatus })
        .then(() => {
          ElMessage.success(`${text}成功`);
          getList();
        })
        .catch((err: any) => {
          ElMessage.error(err.msg || `${text}失败`);
        });
    })
    .catch(() => {});
};

// 删除
const onDelete = (row: any) => {
  ElMessageBox.confirm('确定要删除该邀请码吗？', '删除确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  })
    .then(() => {
      inviteCodeDelete({ id: row.id })
        .then(() => {
          ElMessage.success('删除成功');
          getList();
        })
        .catch((err: any) => {
          ElMessage.error(err.msg || '删除失败');
        });
    })
    .catch(() => {});
};

const onSizeChange = (size: number) => {
  queryFrom.page_size = size;
  getList();
};

const onCurrentChange = (current: number) => {
  queryFrom.page_index = current;
  getList();
};

onMounted(() => {
  getList();
});
</script>

<style lang="scss" scoped>
.bd-title {
  border-bottom: 1px solid var(--el-card-border-color);
}
</style>
