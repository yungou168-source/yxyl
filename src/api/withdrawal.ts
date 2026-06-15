import request from '@/utils/axios';

// 提现列表
export function withdrawalList(params: any) {
  return request({
    url: '/manager/withdrawal/list',
    method: 'get',
    params
  });
}

// 审核通过
export function withdrawalPass(id: string) {
  return request({
    url: `/manager/withdrawal/${id}/pass`,
    method: 'put'
  });
}

// 审核拒绝
export function withdrawalReject(id: string, data: any) {
  return request({
    url: `/manager/withdrawal/${id}/reject`,
    method: 'put',
    data
  });
}

// 修改提现记录的银行卡号
export function withdrawalUpdateBankCard(id: string, data: any) {
  return request({
    url: `/manager/withdrawal/${id}/updatebankcard`,
    method: 'put',
    data
  });
}

// ==================== 银行卡管理 ====================

// 银行卡列表
export function bankCardList(params: any) {
  return request({
    url: '/manager/bankcard/list',
    method: 'get',
    params
  });
}

// 新增银行卡
export function bankCardAdd(data: any) {
  return request({
    url: '/manager/bankcard/add',
    method: 'post',
    data
  });
}

// 修改银行卡信息
export function bankCardUpdate(data: any) {
  return request({
    url: '/manager/bankcard/update',
    method: 'put',
    data
  });
}

// 删除银行卡
export function bankCardDelete(id: string) {
  return request({
    url: `/manager/bankcard/${id}`,
    method: 'delete'
  });
}

// 设为默认银行卡
export function bankCardSetDefault(id: string) {
  return request({
    url: `/manager/bankcard/${id}/default`,
    method: 'put'
  });
}

// ==================== 提现提醒 ====================

export function getWithdrawReminder(uid: string) {
  return request({
    url: `/manager/withdrawal/${uid}/reminder`,
    method: 'get'
  });
}

export function setWithdrawReminder(data: any) {
  return request({
    url: `/manager/withdrawal/${data.uid}/reminder`,
    method: 'put',
    data
  });
}

// ==================== 提现控制 ====================

export function getWithdrawControl(uid: string) {
  return request({
    url: `/manager/withdrawal/${uid}/control`,
    method: 'get'
  });
}

export function setWithdrawControl(data: any) {
  return request({
    url: `/manager/withdrawal/${data.uid}/control`,
    method: 'put',
    data
  });
}
