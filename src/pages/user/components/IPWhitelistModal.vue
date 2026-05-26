<template>
  <el-dialog v-model="visible" :title="`IP白名单 - ${username}`" width="700px" :close-on-click-modal="false">
    <div class="mb-16px flex justify-end">
      <el-button type="primary" @click="onAdd">添加规则</el-button>
    </div>

    <el-table v-loading="loadTable" :data="tableData" :border="true" style="width: 100%">
      <el-table-column prop="ip_type" label="IP类型" width="120">
        <template #default="scope">
          <el-tag :type="scope.row.ip_type === 0 ? 'info' : scope.row.ip_type === 1 ? 'success' : 'warning'" size="small">
            {{ scope.row.type_name }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="ip_start" label="IP/起始IP" width="180">
        <template #default="scope">
          {{ scope.row.ip_start || '-' }}
        </template>
      </el-table-column>
      <el-table-column prop="ip_end" label="结束IP" width="180">
        <template #default="scope">
          {{ scope.row.ip_end || '-' }}
        </template>
      </el-table-column>
      <el-table-column prop="status" label="状态" width="80">
        <template #default="scope">
          <el-tag :type="scope.row.status === 1 ? 'success' : 'info'" size="small">
            {{ scope.row.status === 1 ? '启用' : '禁用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="创建时间" width="160" />
      <el-table-column label="操作" width="120" fixed="right">
        <template #default="scope">
          <el-space>
            <el-button type="primary" link size="small" @click="onEdit(scope.row)">编辑</el-button>
            <el-button type="danger" link size="small" @click="onDelete(scope.row)">删除</el-button>
          </el-space>
        </template>
      </el-table-column>
    </el-table>

    <!-- 添加/编辑对话框 -->
    <el-dialog v-model="formVisible" :title="formTitle" width="450px" append-to-body :close-on-click-modal="false">
      <el-form ref="formRef" :model="form" label-width="100px" :rules="rules">
        <el-form-item label="IP类型" prop="ip_type">
          <el-select v-model="form.ip_type" style="width: 100%">
            <el-option :value="0" label="不限制（允许所有IP）" />
            <el-option :value="1" label="限制单个IP" />
            <el-option :value="2" label="限制IP段" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="form.ip_type === 1" label="IP地址" prop="ip_start">
          <el-input v-model="form.ip_start" placeholder="例如：192.168.1.100" />
        </el-form-item>
        <el-form-item v-if="form.ip_type === 2" label="起始IP" prop="ip_start">
          <el-input v-model="form.ip_start" placeholder="例如：192.168.1.1" />
        </el-form-item>
        <el-form-item v-if="form.ip_type === 2" label="结束IP" prop="ip_end">
          <el-input v-model="form.ip_end" placeholder="例如：192.168.1.255" />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-radio-group v-model="form.status">
            <el-radio :label="1">启用</el-radio>
            <el-radio :label="0">禁用</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formLoading" @click="onSubmit">确定</el-button>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<script lang="tsx" setup>
import { ElMessage, ElMessageBox } from 'element-plus';
import { userIPWhitelistGet, userIPWhitelistAdd, userIPWhitelistUpdate, userIPWhitelistDelete } from '@/api/user';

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

const tableData = ref<any[]>([]);
const loadTable = ref(false);
const formVisible = ref(false);
const formLoading = ref(false);
const formTitle = ref('添加规则');
const isEdit = ref(false);

const formRef = ref();

const form = reactive({
  id: 0,
  uid: '',
  ip_type: 0,
  ip_start: '',
  ip_end: '',
  status: 1
});

const rules = {
  ip_type: [{ required: true, message: '请选择IP类型', trigger: 'change' }],
  ip_start: [{ required: true, message: '请输入IP地址', trigger: 'blur' }],
  ip_end: [{ required: true, message: '请输入结束IP', trigger: 'blur' }]
};

// 获取IP白名单列表
const getList = () => {
  loadTable.value = true;
  userIPWhitelistGet({ uid: props.uid })
    .then((res: any) => {
      loadTable.value = false;
      tableData.value = res || [];
    })
    .catch(() => {
      loadTable.value = false;
    });
};

// 添加
const onAdd = () => {
  formTitle.value = '添加规则';
  isEdit.value = false;
  form.id = 0;
  form.uid = props.uid;
  form.ip_type = 0;
  form.ip_start = '';
  form.ip_end = '';
  form.status = 1;
  formVisible.value = true;
};

// 编辑
const onEdit = (row: any) => {
  formTitle.value = '编辑规则';
  isEdit.value = true;
  form.id = row.id;
  form.uid = props.uid;
  form.ip_type = row.ip_type;
  form.ip_start = row.ip_start;
  form.ip_end = row.ip_end;
  form.status = row.status;
  formVisible.value = true;
};

// 提交
const onSubmit = async () => {
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  formLoading.value = true;
  try {
    if (isEdit.value) {
      await userIPWhitelistUpdate({
        id: form.id,
        ip_type: form.ip_type,
        ip_start: form.ip_start,
        ip_end: form.ip_end,
        status: form.status
      });
      ElMessage.success('更新成功');
    } else {
      await userIPWhitelistAdd({
        uid: props.uid,
        ip_type: form.ip_type,
        ip_start: form.ip_start,
        ip_end: form.ip_end,
        status: form.status
      });
      ElMessage.success('添加成功');
    }
    formLoading.value = false;
    formVisible.value = false;
    getList();
  } catch (err: any) {
    formLoading.value = false;
    ElMessage.error(err.msg || '操作失败');
  }
};

// 删除
const onDelete = (row: any) => {
  ElMessageBox.confirm('确定要删除该IP白名单规则吗？', '删除确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  })
    .then(() => {
      userIPWhitelistDelete({ id: row.id })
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

watch(
  () => props.uid,
  () => {
    if (props.uid) {
      getList();
    }
  },
  { immediate: true }
);
</script>
