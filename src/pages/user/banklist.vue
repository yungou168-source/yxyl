<template>
  <bd-page class="flex-col">
    <div class="flex-1 el-card border-none flex-col box-border overflow-hidden">
      <div class="h-50px pl-12px pr-12px box-border flex items-center justify-between bd-title">
        <div class="bd-title-left">
          <p class="m-0 font-600">银行列表</p>
        </div>
        <el-button type="primary" @click="onAdd">
          <el-icon class="mr-4px"><Plus /></el-icon>新增银行
        </el-button>
      </div>
      <div class="flex-1 overflow-hidden p-12px">
        <el-table v-loading="loadTable" :data="tableData" :border="true" style="width: 100%; height: 100%">
          <el-table-column type="index" :width="42" :align="'center'" :fixed="'left'">
            <template #header>
              <i-bd-setting class="cursor-pointer" size="16" />
            </template>
          </el-table-column>
          <el-table-column prop="name" label="银行名称" width="200" />
          <el-table-column prop="code" label="银行代码" width="120" />
          <el-table-column prop="short_name" label="简称" width="120" />
          <el-table-column prop="created_at" label="创建时间" width="170" />
          <el-table-column label="操作" width="160" fixed="right" align="center">
            <template #default="scope">
              <el-button type="primary" link size="small" @click="onEdit(scope.row)"> 编辑 </el-button>
              <el-button type="danger" link size="small" @click="onDelete(scope.row)"> 删除 </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <!-- 编辑银行弹窗 -->
    <el-dialog v-model="editVisible" :title="editForm.id ? '编辑银行' : '添加银行'" width="450px" :close-on-click-modal="false">
      <el-form :model="editForm" label-width="90px">
        <el-form-item label="银行名称" required>
          <el-input v-model="editForm.name" placeholder="请输入银行名称" />
        </el-form-item>
        <el-form-item label="银行代码" required>
          <el-input v-model="editForm.code" placeholder="请输入银行代码" />
        </el-form-item>
        <el-form-item label="简称">
          <el-input v-model="editForm.short_name" placeholder="请输入银行简称" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="editForm.sort" :min="0" :step="1" placeholder="数值越大越靠前" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-space>
          <el-button @click="editVisible = false">取消</el-button>
          <el-button type="primary" :loading="saveLoading" @click="onSave">确定</el-button>
        </el-space>
      </template>
    </el-dialog>
  </bd-page>
</template>

<route lang="yaml">
meta:
  title: 银行列表
  isAffix: false
</route>

<script lang="tsx" setup>
import { ElMessage, ElMessageBox } from 'element-plus';
import { bankList, bankSave, bankDelete } from '@/api/bank';

const tableData = ref<any[]>([]);
const loadTable = ref(false);

const editVisible = ref(false);
const saveLoading = ref(false);
const editForm = reactive({
  id: 0,
  name: '',
  code: '',
  short_name: '',
  logo: '',
  sort: 0
});

const getList = () => {
  loadTable.value = true;
  bankList()
    .then((res: any) => {
      loadTable.value = false;
      tableData.value = res.data || res.list || [];
    })
    .catch(() => {
      loadTable.value = false;
    });
};

const onAdd = () => {
  editForm.id = 0;
  editForm.name = '';
  editForm.code = '';
  editForm.short_name = '';
  editForm.logo = '';
  editForm.sort = 0;
  editVisible.value = true;
};

const onEdit = (row: any) => {
  editForm.id = row.id;
  editForm.name = row.name;
  editForm.code = row.code;
  editForm.short_name = row.short_name || '';
  editForm.logo = row.logo || '';
  editForm.sort = row.sort || 0;
  editVisible.value = true;
};

const onSave = () => {
  if (!editForm.name.trim()) {
    ElMessage.warning('请输入银行名称');
    return;
  }
  if (!editForm.code.trim()) {
    ElMessage.warning('请输入银行代码');
    return;
  }
  saveLoading.value = true;
  bankSave(editForm)
    .then(() => {
      saveLoading.value = false;
      editVisible.value = false;
      ElMessage.success('保存成功');
      getList();
    })
    .catch((err: any) => {
      saveLoading.value = false;
      ElMessage.error(err.msg || '保存失败');
    });
};

onMounted(() => {
  getList();
});

const onDelete = (row: any) => {
  ElMessageBox.confirm(`确定要删除银行「${row.name}」吗？`, '删除确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    closeOnClickModal: false,
    type: 'warning'
  })
    .then(() => {
      bankDelete(row.id)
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
</script>

<style lang="scss" scoped>
.bd-title {
  border-bottom: 1px solid var(--el-card-border-color);
}
</style>
