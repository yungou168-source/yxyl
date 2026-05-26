const home: Menu.MenuOptions = {
  component: '/user/adduser',
  name: 'use',
  path: '/user',
  meta: {
    icon: 'i-bd-user',
    isAffix: false,
    isFull: false,
    isHide: false,
    isKeepAlive: true,
    isLink: '',
    index: 2,
    title: '用户'
  },
  children: [
    {
      component: '/user/adduser',
      name: 'userAdduser',
      path: '/user/adduser',
      meta: {
        icon: 'i-bd-add-user',
        isAffix: false,
        isFull: false,
        isHide: false,
        isKeepAlive: true,
        isLink: '',
        title: '新增用户'
      }
    },
    {
      component: '/user/userlist',
      name: 'userUserlist',
      path: '/user/userlist',
      meta: {
        icon: 'i-bd-user',
        isAffix: false,
        isFull: false,
        isHide: false,
        isKeepAlive: true,
        isLink: '',
        title: '用户列表'
      }
    },
    {
      component: '/user/disablelist',
      name: 'userDisablelist',
      path: '/user/disablelist',
      meta: {
        icon: 'i-bd-wrong-user',
        isAffix: false,
        isFull: false,
        isHide: false,
        isKeepAlive: true,
        isLink: '',
        title: '封禁用户列表'
      }
    },
    {
      component: '/user/withdrawallist',
      name: 'userWithdrawallist',
      path: '/user/withdrawallist',
      meta: {
        icon: 'i-bd-wallet',
        isAffix: false,
        isFull: false,
        isHide: false,
        isKeepAlive: true,
        isLink: '',
        title: '提现管理'
      }
    },
    {
      component: '/user/administrator',
      name: 'userAdministrator',
      path: '/user/administrator',
      meta: {
        icon: 'i-bd-user-business',
        isAffix: false,
        isFull: false,
        isHide: false,
        isKeepAlive: true,
        isLink: '',
        auth: ['superAdmin'],
        title: '管理员'
      }
    },
    {
      component: '/user/invitelist',
      name: 'userInvitelist',
      path: '/user/invitelist',
      meta: {
        icon: 'i-bd-key',
        isAffix: false,
        isFull: false,
        isHide: false,
        isKeepAlive: true,
        isLink: '',
        auth: ['superAdmin'],
        title: '邀请码管理'
      }
    },
    {
      component: '/user/banklist',
      name: 'userBanklist',
      path: '/user/banklist',
      meta: {
        icon: 'i-bd-bank',
        isAffix: false,
        isFull: false,
        isHide: false,
        isKeepAlive: true,
        isLink: '',
        title: '银行列表'
      }
    }
  ]
};
export default home;
