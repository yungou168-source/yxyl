<route lang="yaml">
meta:
  title: 再次提现提醒
  isAffix: false
  enabled: true
</route>

<template>
  <bd-page class="flex-col">
    <div class="flex-1 el-card border-none flex-col box-border overflow-hidden">
      <div class="h-50px pl-12px pr-12px box-border flex items-center justify-between bd-title">
        <div class="bd-title-left">
          <p class="m-0 font-600">再次提现提醒 - {{ username }}</p>
        </div>
      </div>
      <div class="flex-1 overflow-hidden p-12px">
        <el-form :model="form" label-width="90px" v-loading="fetchLoading" class="max-w-640px">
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
          <el-form-item>
            <el-space>
              <el-button @click="goBack">取消</el-button>
              <el-button type="primary" :loading="submitLoading" @click="onConfirm">确定</el-button>
            </el-space>
          </el-form-item>
        </el-form>
      </div>
    </div>
  </bd-page>
</template>

<script lang="ts" setup>
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { getWithdrawReminder, setWithdrawReminder } from '@/api/withdrawal';

const route = useRoute();
const router = useRouter();

const uid = computed(() => String(route.query.uid || ''));
const username = computed(() => String(route.query.name || ''));

const fetchLoading = ref(false);
const submitLoading = ref(false);

let loadRequestId = 0;

const resetState = () => {
  form.reminderOn = 0; // 未配置或开关关闭时默认关闭
  form.reminderText = '';
};

const form = reactive({
  reminderOn: 0, // 未配置的用户默认关闭
  reminderText: ''
});

const loadReminderConfig = async () => {
  if (fetchLoading.value || !uid.value) return;
  const currentRequestId = ++loadRequestId;
  fetchLoading.value = true;
  try {
    const res: any = await getWithdrawReminder(uid.value);
    if (currentRequestId !== loadRequestId) return;
    form.reminderOn = res.reminder_on ?? 1;
    form.reminderText = res.reminder_text ?? '';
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
  submitLoading.value = true;
  try {
    await setWithdrawReminder({
      uid: uid.value,
      reminder_on: form.reminderOn,
      reminder_text: form.reminderText.trim()
    });
    ElMessage.success('设置成功');
    goBack();
  } catch (err: any) {
    ElMessage.error(err?.msg || '设置失败');
  } finally {
    submitLoading.value = false;
  }
};

const goBack = () => {
  router.push('/user/userlist');
};

onMounted(() => {
  resetState();
  loadReminderConfig();
});
</script>

<style lang="scss" scoped>
.bd-title {
  border-bottom: 1px solid var(--el-card-border-color);
}

:deep(.el-form-item__label) {
  font-weight: 600;
}
</style>
