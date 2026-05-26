<template>
  <el-dialog
    v-model="visible"
    :title="`再次提现提醒 - ${username}`"
    width="560px"
    :close-on-click-modal="false"
  >
    <el-form :model="form" label-width="90px" v-loading="fetchLoading">
      <el-form-item label="提醒开关">
        <el-switch
          v-model="form.reminderOn"
          :active-value="1"
          :inactive-value="0"
          active-text="开启"
          inactive-text="关闭"
          @change="onSwitchChange"
        />
      </el-form-item>
      <el-form-item v-if="form.reminderOn === 1" label="提醒文案" required>
        <el-input
          v-model="form.reminderText"
          type="textarea"
          :rows="4"
          placeholder="请输入提醒文案，用户在点击立即提现前会看到此提示"
          maxlength="200"
          show-word-limit
        />
      </el-form-item>
      <el-form-item v-if="form.reminderOn === 0">
        <div class="text-gray-400 text-sm">关闭后，用户在提现页将不会看到任何提醒</div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-space>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="submitLoading" @click="onConfirm">确定</el-button>
      </el-space>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { getWithdrawReminder, setWithdrawReminder } from '@/api/withdrawal';
import { ElMessage } from 'element-plus';

const props = defineProps<{
  uid: string | number;
  username: string;
}>();

const emit = defineEmits<{ (e: 'update:modelValue', val: boolean): void; (e: 'success'): void }>();

// 用于模板中 el-dialog v-model 绑定
const visible = computed({
  get: () => props.modelValue,
  set: val => emit('update:modelValue', val)
});

const fetchLoading = ref(false);
const submitLoading = ref(false);

// 请求 ID，用于防止竞态：忽略旧请求的响应
let loadRequestId = 0;

const resetState = () => {
  form.reminderOn = 0;
  form.reminderText = '';
};

const form = reactive({
  reminderOn: 0,
  reminderText: ''
});

const loadReminderConfig = async () => {
  if (fetchLoading.value) return;
  const currentUid = String(props.uid);
  const currentRequestId = ++loadRequestId;
  fetchLoading.value = true;
  try {
    const res: any = await getWithdrawReminder(currentUid);
    if (currentRequestId !== loadRequestId) return;
    form.reminderOn = res.data?.reminder_on ?? 0;
    form.reminderText = res.data?.reminder_text ?? '';
  } catch {
    if (currentRequestId !== loadRequestId) return;
    resetState();
  } finally {
    if (currentRequestId === loadRequestId) {
      fetchLoading.value = false;
    }
  }
};

const onSwitchChange = (val: number) => {
  if (val === 0) {
    form.reminderText = '';
  }
};

const onConfirm = async () => {
  if (form.reminderOn === 1 && !form.reminderText.trim()) {
    ElMessage.warning('开启提醒时，提醒文案不能为空');
    return;
  }
  const currentUid = String(props.uid);
  submitLoading.value = true;
  try {
    await setWithdrawReminder({
      uid: currentUid,
      reminder_on: form.reminderOn,
      reminder_text: form.reminderText.trim()
    });
    ElMessage.success('设置成功');
    emit('success');
    emit('update:modelValue', false);
  } catch (err: any) {
    ElMessage.error(err?.msg || '设置失败');
  } finally {
    submitLoading.value = false;
  }
};

// 弹窗打开时（visible 从 false→true）或 uid 变化时，重新加载数据
watch(
  [() => props.modelValue, () => props.uid],
  ([val, uid]) => {
    if (val && uid) {
      resetState();
      loadReminderConfig();
    }
  },
  { immediate: false }
);
</script>

<style scoped>
:deep(.el-form-item__label) {
  font-weight: 600;
}
</style>
