import request from '@/utils/axios';

// 添加用户
export function userAddPost(data: any) {
  return request({
    url: '/manager/user/add',
    method: 'post',
    data
  });
}

// 用户列表
export function userListGet(params: any) {
  return request({
    url: '/manager/user/list',
    method: 'get',
    params
  });
}

// 封禁用户列表
export function userDisablelistGet(params: any) {
  return request({
    url: '/manager/user/disablelist',
    method: 'get',
    params
  });
}

// 好友列表
export function userFriendsGet(params: any) {
  return request({
    url: 'manager/user/friends',
    method: 'get',
    params
  });
}

// 黑名单列表
export function userBlacklistGet(params: any) {
  return request({
    url: 'manager/user/blacklist',
    method: 'get',
    params
  });
}

// 用户封禁/解禁
export function userLiftbanPut(params: any) {
  return request({
    url: `manager/user/liftban/${params.uid}/${params.status}`,
    method: 'put'
  });
}

// 管理员-列表
export function adminList() {
  return request({
    url: `manager/user/admin`,
    method: 'get'
  });
}

// 管理员-新增
export function adminAdd(data: any) {
  return request({
    url: `manager/user/admin`,
    method: 'post',
    data
  });
}

// 管理员-删除
export function adminDelete(params: any) {
  return request({
    url: `manager/user/admin`,
    method: 'delete',
    params
  });
}

// ==================== 邀请码管理 API ====================

// 添加邀请码
export function inviteCodeAdd(data: any) {
  return request({
    url: '/manager/invitecode/add',
    method: 'post',
    data
  });
}

// 邀请码列表
export function inviteCodeList(params: any) {
  return request({
    url: '/manager/invitecode/list',
    method: 'get',
    params
  });
}

// 更新邀请码状态
export function inviteCodeUpdateStatus(params: any) {
  return request({
    url: `/manager/invitecode/${params.id}/${params.status}`,
    method: 'put'
  });
}

// 删除邀请码
export function inviteCodeDelete(params: any) {
  return request({
    url: `/manager/invitecode/${params.id}`,
    method: 'delete'
  });
}

// 修改邀请码
export function inviteCodeUpdate(data: any) {
  return request({
    url: `/manager/invitecode/${data.id}`,
    method: 'put',
    data
  });
}

// ==================== 用户余额/资金管理 API ====================

// 获取用户余额
export function userBalanceGet(params: any) {
  return request({
    url: '/manager/user/balance',
    method: 'get',
    params
  });
}

// 获取用户资金明细
export function userFundLogGet(params: any) {
  return request({
    url: '/manager/user/fundlog',
    method: 'get',
    params
  });
}

// 调整用户资金
export function userFundAdjust(data: any) {
  return request({
    url: '/manager/user/fund/adjust',
    method: 'post',
    data
  });
}

// 用户充值
export function userFundRecharge(data: any) {
  return request({
    url: '/manager/user/fund/recharge',
    method: 'put',
    data
  });
}

// 用户扣除
export function userFundDeduct(data: any) {
  return request({
    url: '/manager/user/fund/deduct',
    method: 'put',
    data
  });
}

// 用户一键清零
export function userFundClear(data: any) {
  return request({
    url: '/manager/user/fund/clear',
    method: 'put',
    data
  });
}

// 冻结用户资金
export function userFundFreeze(data: any) {
  return request({
    url: '/manager/user/fund/freeze',
    method: 'put',
    data
  });
}

// 解冻用户资金
export function userFundUnfreeze(data: any) {
  return request({
    url: '/manager/user/fund/unfreeze',
    method: 'put',
    data
  });
}

// ==================== IP白名单管理 API ====================

// 获取用户IP白名单
export function userIPWhitelistGet(params: any) {
  return request({
    url: '/manager/user/ipwhitelist',
    method: 'get',
    params
  });
}

// 添加用户IP白名单
export function userIPWhitelistAdd(data: any) {
  return request({
    url: '/manager/user/ipwhitelist/add',
    method: 'post',
    data
  });
}

// 更新用户IP白名单
export function userIPWhitelistUpdate(data: any) {
  return request({
    url: `/manager/user/ipwhitelist/${data.id}`,
    method: 'put',
    data
  });
}

// 删除用户IP白名单
export function userIPWhitelistDelete(params: any) {
  return request({
    url: `/manager/user/ipwhitelist/${params.id}`,
    method: 'delete'
  });
}

// ==================== 用户管理 API ====================

// 更新用户信息（昵称、头像状态）
export function userUpdate(data: any) {
  return request({
    url: `/manager/user/${data.uid}`,
    method: 'put',
    data
  });
}

// 重置用户登录密码
export function userResetPassword(data: any) {
  return request({
    url: '/manager/user/resetpassword',
    method: 'post',
    data
  });
}

// 重置用户支付密码
export function userResetPayPassword(data: any) {
  return request({
    url: '/manager/user/resetpaypassword',
    method: 'post',
    data
  });
}

// 获取用户密码状态
export function userPasswordStatus(params: any) {
  return request({
    url: '/manager/user/password/status',
    method: 'get',
    params
  });
}

// 查看用户密码
export function userPasswordView(params: any) {
  return request({
    url: '/manager/user/password/view',
    method: 'get',
    params
  });
}

// 删除用户
export function userDelete(params: any) {
  return request({
    url: `/manager/user/${params.uid}`,
    method: 'delete'
  });
}

// 上传用户头像
export function userAvatarUpload(uid: string, file: File) {
  const formData = new FormData();
  formData.append('file', file);
  return request({
    url: `/manager/user/${uid}/avatar`,
    method: 'post',
    data: formData,
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  });
}
