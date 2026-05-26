<template>
  <el-dialog v-model="visible" :title="`银行卡列表 - ${username}`" width="850px" :close-on-click-modal="false">
    <div class="mb-16px flex items-center justify-end">
      <el-button type="primary" @click="onAdd">新增银行卡</el-button>
    </div>

    <el-table v-loading="loadTable" :data="tableData" :border="true" style="width: 100%">
      <el-table-column type="index" :width="50" :align="'center'" label="序号" />
      <el-table-column prop="bank_name" label="银行名称" width="140" />
      <el-table-column prop="card_no" label="银行卡号" width="200">
        <template #default="scope">
          <span>{{ maskCardNo(scope.row.card_no) }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="account_name" label="开户名" width="120" />
      <el-table-column prop="branch_name" label="支行名称" min-width="140" />
      <el-table-column prop="phone" label="预留手机号" width="130" />
      <el-table-column prop="is_default" label="默认" width="70" align="center" />
      <el-table-column prop="created_at" label="创建时间" width="160" />
      <el-table-column label="操作" width="200" align="center" fixed="right">
        <template #default="scope">
          <el-space>
            <el-button type="primary" size="small" @click="onEdit(scope.row)">编辑</el-button>
            <el-button v-if="scope.row.is_default !== 1" type="success" size="small" @click="onSetDefault(scope.row)"
              >设为默认</el-button
            >
            <el-button type="danger" size="small" @click="onDelete(scope.row)">删除</el-button>
          </el-space>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新增/编辑银行卡对话框 -->
    <el-dialog
      v-model="formVisible"
      :title="isEdit ? '编辑银行卡' : '新增银行卡'"
      width="500px"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-form ref="formRef" :model="formData" :rules="formRules" label-width="100px">
        <el-form-item label="银行名称" prop="bank_name">
          <el-input v-model="formData.bank_name" placeholder="请输入银行名称" clearable />
        </el-form-item>
        <el-form-item label="银行卡号" prop="card_no">
          <el-input v-model="formData.card_no" placeholder="请输入银行卡号" clearable />
        </el-form-item>
        <el-form-item label="开户名" prop="account_name">
          <el-input v-model="formData.account_name" placeholder="请输入开户名" clearable />
        </el-form-item>
        <el-form-item label="支行名称">
          <el-input v-model="formData.branch_name" placeholder="请输入支行名称" clearable />
        </el-form-item>
        <el-form-item label="预留手机号">
          <el-input v-model="formData.phone" placeholder="请输入银行预留手机号" clearable />
        </el-form-item>
        <el-form-item label="设为默认">
          <el-switch v-model="formData.is_default" :active-value="1" :inactive-value="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formLoading" @click="onConfirmForm">确定</el-button>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<script lang="tsx" setup>
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus';
import { bankCardList, bankCardAdd, bankCardUpdate, bankCardDelete, bankCardSetDefault } from '@/api/withdrawal';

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

// 新增/编辑表单
const formVisible = ref(false);
const formLoading = ref(false);
const isEdit = ref(false);
const formRef = ref<FormInstance>();
const formData = reactive({
  id: 0,
  card_no: '',
  bank_name: '',
  account_name: '',
  branch_name: '',
  phone: '',
  is_default: 0
});

const formRules: FormRules = {
  bank_name: [{ required: true, message: '请输入银行名称', trigger: 'blur' }],
  card_no: [{ required: true, message: '请输入银行卡号', trigger: 'blur' }],
  account_name: [{ required: true, message: '请输入开户名', trigger: 'blur' }]
};

// 银行卡号脱敏
const maskCardNo = (cardNo: string) => {
  if (!cardNo || cardNo.length < 8) return cardNo;
  return cardNo.replace(/(\d{4})\d+(\d{4})/, '$1****$2');
};

// 获取银行卡列表
const getBankCardList = () => {
  loadTable.value = true;
  bankCardList({ uid: props.uid })
    .then((res: any) => {
      loadTable.value = false;
      tableData.value = (res && res.data) || res || [];
    })
    .catch(() => {
      loadTable.value = false;
    });
};

// 新增
const onAdd = () => {
  isEdit.value = false;
  formData.id = 0;
  formData.card_no = '';
  formData.bank_name = '';
  formData.account_name = '';
  formData.branch_name = '';
  formData.phone = '';
  formData.is_default = 0;
  formVisible.value = true;
  nextTick(() => formRef.value?.clearValidate());
};

// 编辑
const onEdit = (row: any) => {
  isEdit.value = true;
  formData.id = row.id;
  formData.card_no = row.card_no;
  formData.bank_name = row.bank_name;
  formData.account_name = row.account_name;
  formData.branch_name = row.branch_name || '';
  formData.phone = row.phone || '';
  formData.is_default = row.is_default;
  formVisible.value = true;
  nextTick(() => formRef.value?.clearValidate());
};

// 确认新增/编辑
const onConfirmForm = () => {
  formRef.value?.validate(valid => {
    if (!valid) return;
    formLoading.value = true;
    const data = {
      uid: props.uid,
      card_no: formData.card_no,
      bank_name: formData.bank_name,
      account_name: formData.account_name,
      branch_name: formData.branch_name,
      phone: formData.phone,
      is_default: formData.is_default
    };
    const promise = isEdit.value ? bankCardUpdate({ id: formData.id, ...data }) : bankCardAdd(data);
    promise
      .then(() => {
        formLoading.value = false;
        formVisible.value = false;
        ElMessage.success(isEdit.value ? '修改成功' : '新增成功');
        getBankCardList();
      })
      .catch((err: any) => {
        formLoading.value = false;
        ElMessage.error(err.msg || '操作失败');
      });
  });
};

// 设为默认
const onSetDefault = (row: any) => {
  ElMessageBox.confirm(`确定要将「${row.bank_name}」设为默认银行卡吗？`, '设为默认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    closeOnClickModal: false,
    type: 'warning'
  })
    .then(() => {
      bankCardSetDefault(String(row.id))
        .then(() => {
          ElMessage.success('设置成功');
          getBankCardList();
        })
        .catch((err: any) => {
          ElMessage.error(err.msg || '设置失败');
        });
    })
    .catch(() => {});
};

// 删除
const onDelete = (row: any) => {
  ElMessageBox.confirm(`确定要删除「${row.bank_name}」这张银行卡吗？`, '删除确认', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    closeOnClickModal: false,
    type: 'warning'
  })
    .then(() => {
      bankCardDelete(String(row.id))
        .then(() => {
          ElMessage.success('删除成功');
          getBankCardList();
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
    if (props.uid && props.value) {
      getBankCardList();
    }
  },
  { immediate: true }
);

watch(
  () => props.value,
  val => {
    if (val) {
      getBankCardList();
    }
  }
);
</script>
