<template>
  <bd-page class="flex-col">
    <div class="flex-1 el-card border-none flex-col box-border overflow-hidden">
      <div class="h-50px pl-12px pr-12px box-border flex items-center justify-between bd-title">
        <div class="bd-title-left">
          <p class="m-0 font-600">弹窗公告设置</p>
        </div>
        <div class="flex items-center h-50px">
          <el-button type="primary" @click="onSave">保存设置</el-button>
        </div>
      </div>
      <div class="flex-1 overflow-hidden p-12px">
        <el-form :model="formData" label-width="100px" style="max-width: 800px">
          <el-form-item label="开启状态">
            <el-switch v-model="formData.isEnabled" :active-value="1" :inactive-value="0" />
            <span class="ml-10px" style="color: #999; font-size: 12px">
              {{ formData.isEnabled === 1 ? '已开启，用户打开App时将显示弹窗公告' : '已关闭，用户将不会看到弹窗公告' }}
            </span>
          </el-form-item>
          <el-form-item label="公告内容">
            <el-input
              v-model="formData.content"
              type="textarea"
              :autosize="{ minRows: 8, maxRows: 20 }"
              placeholder="请输入弹窗公告内容，支持HTML格式"
            />
          </el-form-item>
          <el-form-item label="预览">
            <div class="popup-preview">
              <div class="popup-mask"></div>
              <div class="popup-dialog">
                <div class="popup-header">
                  <span>公告</span>
                  <span class="popup-close" @click="previewVisible = false">×</span>
                </div>
                <div class="popup-content" v-html="formData.content || '暂无公告内容'"></div>
                <div class="popup-footer">
                  <el-button type="primary" size="small" @click="previewVisible = false">我已知晓</el-button>
                </div>
              </div>
            </div>
          </el-form-item>
          <el-form-item>
            <el-button @click="previewVisible = !previewVisible">
              {{ previewVisible ? '关闭预览' : '预览效果' }}
            </el-button>
          </el-form-item>
        </el-form>
      </div>
    </div>

    <!-- 预览弹窗 -->
    <el-dialog v-model="previewVisible" title="弹窗预览" width="400px" :align-center="true">
      <div class="preview-popup">
        <div class="preview-header">
          <span>公告</span>
        </div>
        <div class="preview-content" v-html="formData.content || '暂无公告内容'"></div>
        <div class="preview-footer">
          <el-button type="primary" size="small" @click="previewVisible = false">我已知晓</el-button>
        </div>
      </div>
    </el-dialog>
  </bd-page>
</template>

<route lang="yaml">
meta:
  title: 弹窗公告设置
  isAffix: false
</route>

<script lang="ts" setup>
import { ElMessage } from 'element-plus';
import { popupGet, popupSave } from '@/api/popup';

const previewVisible = ref(false);

const formData = reactive({
  id: 0,
  content: '',
  isEnabled: 0
});

// 加载数据
const loadData = () => {
  popupGet().then((res: any) => {
    formData.id = res.id || 0;
    formData.content = res.content || '';
    formData.isEnabled = res.is_enabled || 0;
  });
};

// 保存设置
const onSave = () => {
  popupSave({
    content: formData.content,
    is_enabled: formData.isEnabled
  })
    .then(() => {
      ElMessage.success('保存成功！');
      loadData();
    })
    .catch((err: any) => {
      ElMessage.error(err.msg || '保存失败');
    });
};

// 初始化
onMounted(() => {
  loadData();
});
</script>

<style lang="scss" scoped>
.bd-title {
  border-bottom: 1px solid var(--el-card-border-color);
}

.popup-preview {
  position: relative;
  width: 320px;
  height: 200px;
  background: #f5f5f5;
  border-radius: 8px;
  overflow: hidden;

  .popup-mask {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
  }

  .popup-dialog {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 280px;
    background: #fff;
    border-radius: 8px;
    overflow: hidden;
  }

  .popup-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    background: #409eff;
    color: #fff;
    font-weight: 600;

    .popup-close {
      cursor: pointer;
      font-size: 20px;
      line-height: 1;
    }
  }

  .popup-content {
    padding: 16px;
    min-height: 60px;
    font-size: 14px;
    line-height: 1.6;
  }

  .popup-footer {
    padding: 12px 16px;
    text-align: center;
    border-top: 1px solid #eee;
  }
}

.preview-popup {
  background: #fff;
  border-radius: 8px;
  overflow: hidden;

  .preview-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    background: #409eff;
    color: #fff;
    font-weight: 600;
  }

  .preview-content {
    padding: 16px;
    min-height: 80px;
    font-size: 14px;
    line-height: 1.6;
  }

  .preview-footer {
    padding: 12px 16px;
    text-align: center;
    border-top: 1px solid #eee;
  }
}
</style>
