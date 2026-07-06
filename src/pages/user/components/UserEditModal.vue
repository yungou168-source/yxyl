<template>
  <el-dialog
    :model-value="value"
    :title="`编辑用户 - ${username}`"
    width="500px"
    :close-on-click-modal="false"
    @close="onClose"
  >
    <el-form ref="formRef" :model="form" label-width="80px" :rules="rules">
      <el-form-item label="当前头像">
        <div class="avatar-preview">
          <el-avatar :src="avatarUrl" :size="72">
            {{ username }}
          </el-avatar>
          <div class="avatar-tip">
            <el-tag :type="isUploadAvatar === 1 ? 'success' : 'info'" size="small">
              {{ isUploadAvatar === 1 ? '已上传自定义头像' : '使用默认头像' }}
            </el-tag>
            <el-upload
              ref="uploadRef"
              class="avatar-upload"
              :action="actionURL"
              :headers="headers"
              :show-file-list="false"
              :before-upload="beforeUploadFile"
              :on-success="onUploadSuccess"
              :on-error="onUploadError"
            >
              <el-button type="primary" size="small" class="mt-8px">上传头像</el-button>
            </el-upload>
          </div>
        </div>
      </el-form-item>
      <el-form-item label="头像状态" prop="isUploadAvatar">
        <el-radio-group v-model="isUploadAvatar">
          <el-radio :label="0">默认头像</el-radio>
          <el-radio :label="1">自定义头像</el-radio>
        </el-radio-group>
        <div class="form-tip">设为"默认头像"将显示系统默认头像；设为"自定义头像"将显示用户上传的头像</div>
      </el-form-item>
      <el-form-item label="昵称" prop="name">
        <el-input v-model="form.name" placeholder="请输入昵称" maxlength="20" show-word-limit />
      </el-form-item>
      <el-form-item label="登录密码">
        <div class="password-row">
          <el-tag :type="passwordStatus.login_password_viewable ? 'success' : 'info'" size="small">
            {{ passwordStatus.login_password_status }}
          </el-tag>
          <el-button size="small" :disabled="!passwordStatus.login_password_viewable" @click="onViewPassword('login')">查看</el-button>
          <el-button size="small" type="primary" @click="onResetLoginPassword">重置</el-button>
        </div>
      </el-form-item>
      <el-form-item label="支付密码">
        <div class="password-row">
          <el-tag :type="passwordStatus.pay_password_viewable ? 'success' : 'info'" size="small">
            {{ passwordStatus.pay_password_status }}
          </el-tag>
          <el-button size="small" :disabled="!passwordStatus.pay_password_viewable" @click="onViewPassword('pay')">查看</el-button>
          <el-button size="small" type="primary" @click="onResetPayPassword">重置</el-button>
        </div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-space>
        <el-button @click="onClose">取消</el-button>
        <el-button type="primary" :loading="formLoading" @click="onSubmit">确定</el-button>
      </el-space>
    </template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { ref, reactive, computed, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { userUpdate, userAvatarUpload, userPasswordStatus, userPasswordView, userResetPassword, userResetPayPassword } from '@/api/user';
import { BU_DOU_CONFIG } from '@/config';
import { useUserStore } from '@/stores/modules/user';
import { feileGet } from '@/api/file';

const props = defineProps<{
  value: boolean;
  uid: string;
  username: string;
  name: string;
  isUploadAvatar: number;
}>();

const emit = defineEmits(['update:value', 'ok']);

const userStore = useUserStore();
const uploadRef = ref();
const visible = computed({
  get: () => props.value,
  set: val => emit('update:value', val)
});

const formRef = ref();
const formLoading = ref(false);
const isUploadAvatar = ref(props.isUploadAvatar);
const actionURL = ref('');
const headers = { token: userStore.token };

const form = reactive({
  name: ''
});

const passwordStatus = reactive({
  login_password_viewable: false,
  pay_password_viewable: false,
  login_password_status: '历史用户，无法查看',
  pay_password_status: '历史用户，无法查看'
});

const rules = {
  name: [{ required: true, message: '请输入昵称', trigger: 'blur' }]
};

const avatarUrl = computed(() => {
  if (props.uid) {
    return `${BU_DOU_CONFIG.APP_URL}users/${props.uid}/avatar?t=${Date.now()}`;
  }
  return '';
});

watch(
  () => props.value,
  (val) => {
    if (val) {
      form.name = props.name;
      isUploadAvatar.value = props.isUploadAvatar;
      loadPasswordStatus();
    }
  }
);

const loadPasswordStatus = async () => {
  if (!props.uid) return;
  try {
    const res = (await userPasswordStatus({ uid: props.uid })) as any;
    passwordStatus.login_password_viewable = !!res.login_password_viewable;
    passwordStatus.pay_password_viewable = !!res.pay_password_viewable;
    passwordStatus.login_password_status = res.login_password_status || '历史用户，无法查看';
    passwordStatus.pay_password_status = res.pay_password_status || '历史用户，无法查看';
  } catch (err: any) {
    ElMessage.error(err.msg || '获取密码状态失败');
  }
};

const beforeUploadFile = async (rawFile: any) => {
  const fileData = {
    path: `/avatar/${rawFile.uid}/${rawFile.name}`,
    type: 'avatar'
  };
  try {
    const res = (await feileGet(fileData)) as any;
    if (res.url) {
      actionURL.value = res.url;
      return true;
    }
    return false;
  } catch {
    ElMessage.error('获取上传地址失败');
    return false;
  }
};

const onUploadSuccess = async (_response: any, _file: any) => {
  try {
    await userAvatarUpload(props.uid, _file.raw);
    ElMessage.success('头像上传成功');
  } catch (err: any) {
    ElMessage.error(err.msg || '头像上传失败');
  }
};

const onUploadError = () => {
  ElMessage.error('头像上传失败');
};

const onSubmit = async () => {
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;

  formLoading.value = true;
  try {
    await userUpdate({
      uid: props.uid,
      name: form.name,
      is_upload_avatar: isUploadAvatar.value
    });
    ElMessage.success('编辑成功');
    formLoading.value = false;
    emit('ok');
    onClose();
  } catch (err: any) {
    formLoading.value = false;
    ElMessage.error(err.msg || '编辑失败');
  }
};

const onViewPassword = async (type: 'login' | 'pay') => {
  try {
    const res = (await userPasswordView({ uid: props.uid, type })) as any;
    const title = type === 'login' ? '登录密码' : '支付密码';
    await ElMessageBox.alert(res.password || '', title, {
      confirmButtonText: '知道了',
      closeOnClickModal: false
    });
  } catch (err: any) {
    ElMessage.error(err.msg || '查看密码失败');
  }
};

const onResetLoginPassword = async () => {
  try {
    const { value } = await ElMessageBox.prompt('请输入新的登录密码', '重置登录密码', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputType: 'password',
      inputValidator: (value: string) => {
        if (!value || value.length < 6) return '登录密码长度不能少于6位';
        return true;
      },
      closeOnClickModal: false
    });
    await userResetPassword({
      uid: props.uid,
      new_password: value,
      new_password_confirmation: value
    });
    ElMessage.success('登录密码重置成功');
    await loadPasswordStatus();
  } catch (err: any) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error(err.msg || '登录密码重置失败');
    }
  }
};

const onResetPayPassword = async () => {
  try {
    const { value } = await ElMessageBox.prompt('请输入6位数字支付密码', '重置支付密码', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      inputType: 'password',
      inputPattern: /^\d{6}$/,
      inputErrorMessage: '请输入6位数字支付密码',
      closeOnClickModal: false
    });
    await userResetPayPassword({
      uid: props.uid,
      pay_password: value
    });
    ElMessage.success('支付密码重置成功');
    await loadPasswordStatus();
  } catch (err: any) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error(err.msg || '支付密码重置失败');
    }
  }
};

const onClose = () => {
  emit('update:value', false);
};
</script>

<style lang="scss" scoped>
.avatar-preview {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.avatar-tip {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.avatar-upload {
  display: inline-block;
}
.form-tip {
  font-size: 12px;
  color: #999;
  line-height: 1.4;
  margin-top: 4px;
}
.password-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
}
.mt-8px {
  margin-top: 8px;
}
</style>
