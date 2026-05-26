import request from '@/utils/axios';

// 获取弹窗公告
export function popupGet() {
  return request({
    url: '/manager/workplace/popup',
    method: 'get'
  });
}

// 保存弹窗公告
export function popupSave(data: any) {
  return request({
    url: '/manager/workplace/popup',
    method: 'post',
    data
  });
}
