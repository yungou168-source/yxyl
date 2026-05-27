import request from '@/utils/axios';

// 银行列表
export function bankList() {
  return request({
    url: '/manager/bank/list',
    method: 'get'
  });
}

// 保存银行
export function bankSave(data: any) {
  return request({
    url: '/manager/bank/save',
    method: 'post',
    data
  });
}

// 删除银行
export function bankDelete(id: string | number) {
  return request({
    url: `/manager/bank/${id}`,
    method: 'delete'
  });
}
