<template>
  <el-dialog v-model="visible" :title="`提现控制 - ${username}`" width="560px" :close-on-click-modal="false">
    <el-form v-loading="fetchLoading" :model="form" label-width="96px">
      <el-form-item label="提现控制">
        <el-radio-group v-model="form.withdrawEnabled" @change="onControlChange">
          <el-radio :label="1">允许提现</el-radio>
          <el-radio :label="0">禁止提现</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item v-if="form.withdrawEnabled === 0" label="关闭提示语" required>
        <el-input
          v-model="form.blockMessage"
          type="textarea"
          :rows="4"
          maxlength="200"
          show-word-limit
          placeholder="禁止提现时展示给用户的提示信息"
        />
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
import { getWithdrawControl, setWithdrawControl } from '@/api/withdrawal';
import { ElMessage } from 'element-plus';

const defaultBlockMessage = '由于账户错误，导致该笔资金冻结';

const props = defineProps<{
  modelValue: boolean;
  uid: string | number;
  username: string;
}>();

const emit = defineEmits<{ (e: 'update:modelValue', val: boolean): void; (e: 'success'): void }>();

const visible = computed({
  get: () => props.modelValue,
  set: val => emit('update:modelValue', val)
});

const fetchLoading = ref(false);
const submitLoading = ref(false);
let loadRequestId = 0;

const form = reactive({
  withdrawEnabled: 1,
  blockMessage: defaultBlockMessage
});

const resetState = () => {
  form.withdrawEnabled = 1;
  form.blockMessage = defaultBlockMessage;
};

const loadControlConfig = async () => {
  if (fetchLoading.value) return;
  const currentUid = String(props.uid);
  const currentRequestId = ++loadRequestId;
  fetchLoading.value = true;
  try {
    const res: any = await getWithdrawControl(currentUid);
    if (currentRequestId !== loadRequestId) return;
    const payload = res?.data ?? res ?? {};
    form.withdrawEnabled = Number(payload.withdraw_enabled ?? (payload.withdraw_disabled ? 0 : 1));
    form.blockMessage = payload.block_message || defaultBlockMessage;
  } catch {
    if (currentRequestId !== loadRequestId) return;
    resetState();
  } finally {
    if (currentRequestId === loadRequestId) {
      fetchLoading.value = false;
    }
  }
};

const onControlChange = (val: number) => {
  if (val === 0 && !form.blockMessage.trim()) {
    form.blockMessage = defaultBlockMessage;
  }
};

const onConfirm = async () => {
  const currentUid = String(props.uid);
  const blockMessage = form.blockMessage.trim();
  if (form.withdrawEnabled === 0 && !blockMessage) {
    ElMessage.warning('禁止提现时，关闭提示语不能为空');
    return;
  }
  submitLoading.value = true;
  try {
    await setWithdrawControl({
      uid: currentUid,
      withdraw_enabled: form.withdrawEnabled,
      block_message: form.withdrawEnabled === 0 ? blockMessage : form.blockMessage.trim()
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

watch(
  [() => props.modelValue, () => props.uid],
  ([val, uid]) => {
    if (val && uid) {
      resetState();
      loadControlConfig();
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
