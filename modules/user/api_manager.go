package user

import (
	"fmt"
	"hash/crc32"
	"io"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/YiXiang/YiXiangServer/modules/base/event"
	common2 "github.com/YiXiang/YiXiangServer/modules/common"
	"github.com/YiXiang/YiXiangServer/modules/file"
	"github.com/YiXiang/YiXiangServerLib/common"
	"github.com/YiXiang/YiXiangServerLib/config"

	"github.com/YiXiang/YiXiangServerLib/pkg/log"
	"github.com/YiXiang/YiXiangServerLib/pkg/util"
	"github.com/YiXiang/YiXiangServerLib/pkg/wkevent"
	"github.com/YiXiang/YiXiangServerLib/pkg/wkhttp"
	"github.com/pkg/errors"
	"go.uber.org/zap"
)

// Manager 用户管理
type Manager struct {
	ctx *config.Context
	log.Log
	db                 *managerDB
	userDB             *DB
	userSettingDB      *SettingDB
	loginLogDB         *LoginLogDB
	deviceDB           *deviceDB
	friendDB           *friendDB
	balanceDB          *balanceDB
	fundLogDB          *fundLogDB
	inviteCodeDB       *inviteCodeDB
	ipWhitelistDB      *ipWhitelistDB
	withdrawalDB       *withdrawalDB
	bankCardDB         *bankCardDB
	bankDB             *bankDB
	withdrawReminderDB *withdrawReminderDB
	withdrawControlDB  *withdrawControlDB
	passwordSecretDB   *passwordSecretDB
	onlineService      IOnlineService
	commonService      common2.IService
	fileService        file.IService
}

// NewManager NewManager
func NewManager(ctx *config.Context) *Manager {
	m := &Manager{
		ctx:                ctx,
		Log:                log.NewTLog("userManager"),
		db:                 newManagerDB(ctx),
		deviceDB:           newDeviceDB(ctx),
		friendDB:           newFriendDB(ctx),
		userDB:             NewDB(ctx),
		userSettingDB:      NewSettingDB(ctx.DB()),
		loginLogDB:         NewLoginLogDB(ctx.DB()),
		onlineService:      NewOnlineService(ctx),
		commonService:      common2.NewService(ctx),
		balanceDB:          newBalanceDB(ctx),
		fundLogDB:          newFundLogDB(ctx),
		inviteCodeDB:       newInviteCodeDB(ctx),
		ipWhitelistDB:      newIPWhitelistDB(ctx),
		withdrawalDB:       newWithdrawalDB(ctx),
		bankCardDB:         newBankCardDB(ctx),
		bankDB:             newBankDB(ctx),
		withdrawReminderDB: newWithdrawReminderDB(ctx),
		withdrawControlDB:  newWithdrawControlDB(ctx),
		passwordSecretDB:   newPasswordSecretDB(ctx),
		fileService:        file.NewService(ctx),
	}
	m.createManagerAccount()
	return m
}

// Route 配置路由规则
func (m *Manager) Route(r *wkhttp.WKHttp) {
	user := r.Group("/v1/manager")
	{
		user.POST("/login", m.login) // 账号登录
	}
	// 注册 /v1/manager 和 /api/v1/manager 两套路由（解决前端打包路径不一致问题）
	m.registerManagerAuthRoutes(r.Group("/v1/manager", m.ctx.AuthMiddleware(r)))
	m.registerManagerAuthRoutes(r.Group("/api/v1/manager", m.ctx.AuthMiddleware(r)))

	// 用户端银行相关路由（前端调用路径 /v1/user/bank/list）
	auth := r.Group("/v1", m.ctx.AuthMiddleware(r))
	auth.GET("/user/bank/list", m.listBank)                          // 银行列表
	auth.GET("/user/bankcard/list", m.listBankCardUser)              // 我的银行卡列表
	auth.POST("/user/bankcard/add", m.addBankCardUser)               // 新增银行卡
	auth.PUT("/user/bankcard/update", m.updateBankCardUser)          // 修改银行卡信息
	auth.DELETE("/user/bankcard/:id", m.deleteBankCardUser)          // 删除银行卡
	auth.PUT("/user/bankcard/:id/default", m.setDefaultBankCardUser) // 设为默认银行卡
	auth.GET("/user/withdraw/reminder", m.getWithdrawReminderUser)   // 用户端-获取提现提醒配置
	auth.GET("/user/withdraw/control", m.getWithdrawControlUser)     // 用户端-获取提现控制配置

	// api 前缀版本
	authAPI := r.Group("/api/v1", m.ctx.AuthMiddleware(r))
	authAPI.GET("/user/bank/list", m.listBank) // 银行列表
	authAPI.GET("/user/bankcard/list", m.listBankCardUser)
	authAPI.POST("/user/bankcard/add", m.addBankCardUser)
	authAPI.PUT("/user/bankcard/update", m.updateBankCardUser)
	authAPI.DELETE("/user/bankcard/:id", m.deleteBankCardUser)
	authAPI.PUT("/user/bankcard/:id/default", m.setDefaultBankCardUser)
	authAPI.GET("/user/withdraw/reminder", m.getWithdrawReminderUser) // 用户端-获取提现提醒配置
	authAPI.GET("/user/withdraw/control", m.getWithdrawControlUser)   // 用户端-获取提现控制配置
}

// registerManagerAuthRoutes 注册管理员相关路由
func (m *Manager) registerManagerAuthRoutes(auth *wkhttp.RouterGroup) {
	// 普通用户可访问
	auth.GET("/user/bank/list", m.listBank) // 银行列表（普通用户可读）
	// 用户端银行卡管理
	auth.GET("/user/bankcard/list", m.listBankCardUser)              // 我的银行卡列表
	auth.POST("/user/bankcard/add", m.addBankCardUser)               // 新增银行卡
	auth.PUT("/user/bankcard/update", m.updateBankCardUser)          // 修改银行卡信息
	auth.DELETE("/user/bankcard/:id", m.deleteBankCardUser)          // 删除银行卡
	auth.PUT("/user/bankcard/:id/default", m.setDefaultBankCardUser) // 设为默认银行卡

	// 管理员专属
	auth.POST("/user/admin", m.addAdminUser)              // 添加一个管理员
	auth.GET("/user/admin", m.getAdminUsers)              // 查询管理员用户
	auth.DELETE("/user/admin", m.deleteAdminUsers)        // 删除管理员用户
	auth.POST("/user/add", m.addUser)                     // 添加一个用户
	auth.DELETE("/user/:uid", m.deleteUser)               // 删除用户
	auth.PUT("/user/:uid", m.updateUser)                  // 更新用户信息
	auth.POST("/user/:uid/avatar", m.uploadAvatar)        // 上传用户头像
	auth.POST("/user/resetpassword", m.resetUserPassword) // 重置用户密码
	auth.POST("/user/resetpaypassword", m.resetUserPayPassword)
	auth.GET("/user/password/status", m.getUserPasswordStatus)
	auth.GET("/user/password/view", m.viewUserPassword)
	auth.GET("/user/list", m.list)                        // 用户列表
	auth.GET("/user/friends", m.friends)                  // 某个用户的好友
	auth.GET("/user/blacklist", m.blacklist)              // 用户黑名单列表
	auth.GET("/user/disablelist", m.disableUsers)         // 封禁用户列表
	auth.GET("user/online", m.online)                     // 在线设备信息
	auth.PUT("/user/liftban/:uid/:status", m.liftBanUser) // 解禁或封禁用户
	auth.POST("/user/updatepassword", m.updatePwd)        // 修改用户密码
	auth.GET("/user/devices", m.devices)                  // 查看某用户设备列表
	auth.GET("/user/loginlog", m.loginLog)                // 用户登录日志列表

	// 邀请码管理
	auth.POST("/invitecode/add", m.addInviteCode)                 // 添加邀请码
	auth.GET("/invitecode/list", m.listInviteCode)                // 邀请码列表
	auth.PUT("/invitecode/:id/:status", m.updateInviteCodeStatus) // 更新邀请码状态
	auth.PUT("/invitecode/:id", m.updateInviteCode)               // 修改邀请码
	auth.DELETE("/invitecode/:id", m.deleteInviteCode)            // 删除邀请码

	// 余额/资金管理
	auth.GET("/user/balance", m.getUserBalanceUser)     // 获取用户余额
	auth.GET("/user/fundlog", m.getUserFundLog)         // 获取用户资金明细
	auth.POST("/user/fund/adjust", m.adjustUserFund)    // 调整用户资金（充值/扣除）
	auth.PUT("/user/fund/recharge", m.rechargeUserFund) // 充值
	auth.PUT("/user/fund/deduct", m.deductUserFund)     // 扣除
	auth.PUT("/user/fund/clear", m.clearUserFund)       // 一键清零
	auth.PUT("/user/fund/freeze", m.freezeUserFund)     // 冻结资金
	auth.PUT("/user/fund/unfreeze", m.unfreezeUserFund) // 解冻资金

	// IP白名单管理
	auth.GET("/user/ipwhitelist", m.getUserIPWhitelist)           // 获取用户IP白名单
	auth.POST("/user/ipwhitelist/add", m.addUserIPWhitelist)      // 添加用户IP白名单
	auth.PUT("/user/ipwhitelist/:id", m.updateUserIPWhitelist)    // 更新用户IP白名单
	auth.DELETE("/user/ipwhitelist/:id", m.deleteUserIPWhitelist) // 删除用户IP白名单

	// 提现管理
	auth.GET("/withdrawal/list", m.listWithdrawal)                         // 提现列表
	auth.PUT("/withdrawal/:id/pass", m.passWithdrawal)                     // 审核通过
	auth.PUT("/withdrawal/:id/reject", m.rejectWithdrawal)                 // 审核拒绝
	auth.PUT("/withdrawal/:id/updatebankcard", m.updateWithdrawalBankCard) // 修改提现银行卡号
	auth.GET("/withdrawal/:id/reminder", m.getWithdrawReminder)            // 获取提现提醒配置
	auth.PUT("/withdrawal/:id/reminder", m.setWithdrawReminder)            // 设置提现提醒配置
	auth.GET("/withdrawal/:id/control", m.getWithdrawControl)              // 获取提现控制配置
	auth.PUT("/withdrawal/:id/control", m.setWithdrawControl)              // 设置提现控制配置

	// 用户端提现管理
	auth.GET("/withdrawal/user/list", m.listUserWithdrawal) // 用户端-我的提现记录列表
	auth.POST("/withdrawal/apply", m.applyWithdrawalUser)   // 用户端-提交提现申请

	// 银行卡管理
	auth.GET("/bankcard/list", m.listBankCard)                       // 银行卡列表
	auth.GET("/bankcard/alllist", m.listAllBankCard)                 // 所有银行卡列表（管理员用）
	auth.POST("/bankcard/add", m.addBankCard)                        // 新增银行卡
	auth.PUT("/bankcard/update", m.updateBankCard)                   // 修改银行卡信息（完整）
	auth.PUT("/bankcard/:id/status/:status", m.updateBankCardStatus) // 修改银行卡状态
	auth.DELETE("/bankcard/:id", m.deleteBankCard)                   // 删除银行卡
	auth.PUT("/bankcard/:id/default", m.setDefaultBankCard)          // 设为默认银行卡

	// 银行管理
	auth.GET("/bank/list", m.listBank)     // 银行列表
	auth.POST("/bank/save", m.saveBank)    // 保存银行
	auth.DELETE("/bank/:id", m.deleteBank) // 删除银行
}

func (m *Manager) devices(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("请求用户uid不能为空"))
		return
	}
	devices, err := m.deviceDB.queryDeviceWithUID(uid)
	if err != nil {
		m.Error("查询用户设备列表错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户设备列表错误"))
		return
	}
	list := make([]*managerDeviceResp, 0)
	if len(devices) == 0 {
		c.Response(list)
		return
	}
	for _, device := range devices {
		list = append(list, &managerDeviceResp{
			ID:          device.Id,
			DeviceID:    device.DeviceID,
			DeviceName:  device.DeviceName,
			DeviceModel: device.DeviceModel,
			LastLogin:   util.ToyyyyMMddHHmm(time.Unix(device.LastLogin, 0)),
		})
	}
	c.Response(list)
}

func (m *Manager) loginLog(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("请求用户uid不能为空"))
		return
	}
	pageIndex, pageSize := c.GetPage()
	_ = pageIndex
	logs, err := m.loginLogDB.queryLoginLogsWithUID(uid, pageSize)
	if err != nil {
		m.Error("查询用户登录日志错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户登录日志错误"))
		return
	}

	count, err := m.loginLogDB.queryLoginLogsCount(uid)
	if err != nil {
		m.Error("查询用户登录日志数量错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户登录日志数量错误"))
		return
	}

	list := make([]*managerLoginLogResp, 0)
	for _, log := range logs {
		province, city := "", ""
		if log.LoginIP != "" {
			province, city, _ = util.GetIPAddress(log.LoginIP)
		}
		list = append(list, &managerLoginLogResp{
			ID:       log.Id,
			LoginIP:  log.LoginIP,
			Province: province,
			City:     city,
			Location: province + " " + city,
			LoginAt:  log.CreatedAt.String(),
		})
	}

	c.Response(map[string]interface{}{
		"count": count,
		"data":  list,
	})
}

func (m *Manager) online(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("请求用户uid不能为空"))
		return
	}
	list, err := m.db.queryUserOnline(uid)
	if err != nil {
		m.Error("查询用户在线设备信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户在线设备信息错误"))
		return
	}
	result := make([]*userOnlineResp, 0)
	if len(list) > 0 {
		for _, user := range list {
			result = append(result, &userOnlineResp{
				Online:      user.Online,
				DeviceFlag:  user.DeviceFlag,
				LastOnline:  user.LastOffline,
				LastOffline: user.LastOffline,
				UID:         user.UID,
			})
		}
	}
	c.Response(result)
}

// 用户登录
func (m *Manager) login(c *wkhttp.Context) {
	var req managerLoginReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if err := req.Check(); err != nil {
		c.ResponseError(err)
		return
	}
	userInfo, err := m.db.queryUserInfoWithNameAndPwd(req.Username)
	if err != nil {
		m.Error("登录错误", zap.Error(err))
		c.ResponseError(errors.New("登录错误！"))
		return
	}
	if userInfo == nil || userInfo.UID == "" {
		c.ResponseError(errors.New("登录用户不存在"))
		return
	}
	if userInfo.Password != util.MD5(util.MD5(req.Password)) {
		c.ResponseError(errors.New("用户名或密码错误"))
		return
	}
	if userInfo.Role != string(wkhttp.Admin) && userInfo.Role != string(wkhttp.SuperAdmin) {
		c.ResponseError(errors.New("登录账号未开通管理权限"))
		return
	}
	token := util.GenerUUID()
	// 将token设置到缓存
	err = m.ctx.Cache().SetAndExpire(m.ctx.GetConfig().Cache.TokenCachePrefix+token, wkhttp.EncodeTokenCacheInfo(userInfo.UID, userInfo.Name, userInfo.Role), m.ctx.GetConfig().Cache.TokenExpire)
	if err != nil {
		m.Error("设置token缓存失败！", zap.Error(err))
		c.ResponseError(errors.New("设置token缓存失败！"))
		return
	}

	err = m.ctx.Cache().SetAndExpire(fmt.Sprintf("%s%d%s", m.ctx.GetConfig().Cache.UIDTokenCachePrefix, config.Web, userInfo.UID), token, m.ctx.GetConfig().Cache.TokenExpire)
	if err != nil {
		m.Error("设置uidtoken缓存失败！", zap.Error(err))
		c.ResponseError(errors.New("设置token缓存失败！"))
		return
	}

	c.Response(&managerLoginResp{
		UID:   userInfo.UID,
		Token: token,
		Name:  userInfo.Name,
		Role:  userInfo.Role,
	})
}

// 重置用户密码
func (m *Manager) resetUserPassword(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}

	type reqRUP struct {
		NewPassword              string `json:"new_password"`
		NewPassswordConfirmation string `json:"new_password_confirmation"`
		Uid                      string `json:"uid"`
	}
	var req reqRUP
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if len(req.NewPassword) < 6 {
		c.ResponseError(errors.New("密码长度必须大于6位"))
		return
	}
	if req.NewPassword != req.NewPassswordConfirmation {
		c.ResponseError(errors.New("两次密码不一致！"))
		return
	}
	if req.Uid == "" {
		c.ResponseError(errors.New("用户uid不能为空！"))
		return
	}
	user, err := m.userDB.QueryByUID(req.Uid)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil {
		c.ResponseError(errors.New("操作用户不存在"))
		return
	}

	if err = saveLoginPasswordSecret(m.passwordSecretDB, req.Uid, req.NewPassword); err != nil {
		m.Error("保存用户登录密码密文错误", zap.Error(err))
		c.ResponseError(errors.New("保存用户登录密码密文错误"))
		return
	}
	err = m.userDB.UpdateUsersWithField("password", util.MD5(util.MD5(req.NewPassword)), req.Uid)
	if err != nil {
		m.Error("重置用户密码错误", zap.Error(err))
		c.Response("重置用户密码错误")
		return
	}
	c.ResponseOK()
}

func (m *Manager) resetUserPayPassword(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	var req struct {
		PayPassword string `json:"pay_password"`
		UID         string `json:"uid"`
	}
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	req.PayPassword = strings.TrimSpace(req.PayPassword)
	if req.UID == "" {
		c.ResponseError(errors.New("用户uid不能为空！"))
		return
	}
	if !isSixDigitPayPassword(req.PayPassword) {
		c.ResponseError(errors.New("请输入6位数字支付密码"))
		return
	}
	user, err := m.userDB.QueryByUID(req.UID)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil {
		c.ResponseError(errors.New("操作用户不存在"))
		return
	}
	if err = savePayPasswordSecret(m.passwordSecretDB, req.UID, req.PayPassword); err != nil {
		m.Error("保存用户支付密码密文错误", zap.Error(err))
		c.ResponseError(errors.New("保存用户支付密码密文错误"))
		return
	}
	if err = m.userDB.UpdatePayPassword(payPasswordHash(req.PayPassword), req.UID); err != nil {
		m.Error("重置用户支付密码错误", zap.Error(err))
		c.ResponseError(errors.New("重置用户支付密码错误"))
		return
	}
	c.ResponseOK()
}

func (m *Manager) getUserPasswordStatus(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := strings.TrimSpace(c.Query("uid"))
	if uid == "" {
		c.ResponseError(errors.New("用户uid不能为空！"))
		return
	}
	user, err := m.userDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil {
		c.ResponseError(errors.New("操作用户不存在"))
		return
	}
	secret, err := m.passwordSecretDB.query(uid)
	if err != nil {
		m.Error("查询用户密码状态错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户密码状态错误"))
		return
	}
	loginViewable := secret != nil && strings.TrimSpace(secret.LoginPasswordCipher) != ""
	payViewable := secret != nil && strings.TrimSpace(secret.PayPasswordCipher) != ""
	c.Response(map[string]interface{}{
		"uid":                     uid,
		"login_password_viewable": loginViewable,
		"pay_password_viewable":   payViewable,
		"login_password_status":   passwordSecretStatusText(loginViewable),
		"pay_password_status":     passwordSecretStatusText(payViewable),
	})
}

func (m *Manager) viewUserPassword(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := strings.TrimSpace(c.Query("uid"))
	passwordType := strings.TrimSpace(c.Query("type"))
	if uid == "" {
		c.ResponseError(errors.New("用户uid不能为空！"))
		return
	}
	if passwordType != passwordTypeLogin && passwordType != passwordTypePay {
		c.ResponseError(errors.New("密码类型不正确"))
		return
	}
	user, err := m.userDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil {
		c.ResponseError(errors.New("操作用户不存在"))
		return
	}
	secret, err := m.passwordSecretDB.query(uid)
	if err != nil {
		m.Error("查询用户密码密文错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户密码密文错误"))
		return
	}
	if secret == nil {
		c.ResponseError(errors.New("历史用户暂无可查看密码，请重置后查看"))
		return
	}
	cipherText := secret.LoginPasswordCipher
	if passwordType == passwordTypePay {
		cipherText = secret.PayPasswordCipher
	}
	if strings.TrimSpace(cipherText) == "" {
		c.ResponseError(errors.New("历史用户暂无可查看密码，请重置后查看"))
		return
	}
	password, err := decryptPasswordSecret(cipherText)
	if err != nil {
		m.Error("解密用户密码错误", zap.Error(err))
		c.ResponseError(errors.New("解密用户密码错误"))
		return
	}
	_ = m.passwordSecretDB.addViewLog(c.GetLoginUID(), uid, passwordType, util.GetClientPublicIP(c.Request))
	c.Response(map[string]interface{}{
		"uid":      uid,
		"type":     passwordType,
		"password": password,
	})
}

func passwordSecretStatusText(viewable bool) string {
	if viewable {
		return "可查看"
	}
	return "历史用户，无法查看"
}

// 删除用户
func (m *Manager) deleteUser(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Param("uid")
	if uid == "" {
		c.ResponseError(errors.New("删除用户uid不能为空"))
		return
	}
	user, err := m.userDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户错误"))
		return
	}
	if user == nil || len(user.UID) == 0 {
		c.ResponseError(errors.New("该用户不存在"))
		return
	}
	// 不允许删除超级管理员
	if user.Role == string(wkhttp.SuperAdmin) {
		c.ResponseError(errors.New("超级管理员账号不能删除"))
		return
	}
	// 不允许删除系统账号
	if user.Category == "system" {
		c.ResponseError(errors.New("系统账号不能删除"))
		return
	}
	// 清除token缓存
	oldToken, err := m.ctx.Cache().Get(fmt.Sprintf("%s%d%s", m.ctx.GetConfig().Cache.UIDTokenCachePrefix, config.Web, user.UID))
	if err == nil && oldToken != "" {
		_ = m.ctx.Cache().Delete(m.ctx.GetConfig().Cache.TokenCachePrefix + oldToken)
	}
	// 下线用户所有设备
	_ = m.ctx.QuitUserDevice(uid, -1)
	// 删除用户数据（级联删除相关数据由数据库外键处理，或在事务中处理）
	tx, err := m.db.session.Begin()
	if err != nil {
		m.Error("开启事务错误", zap.Error(err))
		c.ResponseError(errors.New("开启事务错误"))
		return
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			panic(r)
		}
	}()
	// 删除用户（标记为注销）
	_, err = tx.Update("user").Set("is_destroy", 1).Where("uid=?", uid).Exec()
	if err != nil {
		tx.Rollback()
		m.Error("删除用户错误", zap.Error(err))
		c.ResponseError(errors.New("删除用户错误"))
		return
	}
	err = tx.Commit()
	if err != nil {
		tx.Rollback()
		m.Error("事务提交错误", zap.Error(err))
		c.ResponseError(errors.New("删除用户失败"))
		return
	}
	c.ResponseOK()
}

// 更新用户信息（管理员编辑）
func (m *Manager) updateUser(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Param("uid")
	if uid == "" {
		c.ResponseError(errors.New("用户uid不能为空"))
		return
	}
	user, err := m.userDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户错误"))
		return
	}
	if user == nil || len(user.UID) == 0 {
		c.ResponseError(errors.New("该用户不存在"))
		return
	}
	type reqVO struct {
		Name           string `json:"name"`
		IsUploadAvatar int    `json:"is_upload_avatar"` // 0:默认头像 1:自定义头像
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if strings.TrimSpace(req.Name) == "" {
		c.ResponseError(errors.New("昵称不能为空"))
		return
	}
	tx, err := m.db.session.Begin()
	if err != nil {
		m.Error("开启事务错误", zap.Error(err))
		c.ResponseError(errors.New("开启事务错误"))
		return
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			panic(r)
		}
	}()
	if req.Name != "" && req.Name != user.Name {
		_, err = tx.Update("user").Set("name", req.Name).Where("uid=?", uid).Exec()
		if err != nil {
			tx.Rollback()
			m.Error("更新用户昵称错误", zap.Error(err))
			c.ResponseError(errors.New("更新用户昵称错误"))
			return
		}
	}
	if req.IsUploadAvatar >= 0 && req.IsUploadAvatar != user.IsUploadAvatar {
		_, err = tx.Update("user").Set("is_upload_avatar", req.IsUploadAvatar).Where("uid=?", uid).Exec()
		if err != nil {
			tx.Rollback()
			m.Error("更新用户头像状态错误", zap.Error(err))
			c.ResponseError(errors.New("更新用户头像状态错误"))
			return
		}
	}
	err = tx.Commit()
	if err != nil {
		tx.Rollback()
		m.Error("事务提交错误", zap.Error(err))
		c.ResponseError(errors.New("更新用户信息失败"))
		return
	}
	// 通知IM用户信息变更
	err = m.ctx.SendCMD(config.MsgCMDReq{
		CMD:         common.CMDChannelUpdate,
		Subscribers: []string{uid},
		Param: map[string]interface{}{
			"channel_id":   uid,
			"channel_type": common.ChannelTypePerson,
		},
	})
	if err != nil {
		m.Error("发送频道更新消息错误", zap.Error(err))
	}
	c.ResponseOK()
}

// 上传用户头像（管理员）
func (m *Manager) uploadAvatar(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Param("uid")
	if uid == "" {
		c.ResponseError(errors.New("用户uid不能为空"))
		return
	}
	user, err := m.userDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户错误"))
		return
	}
	if user == nil || len(user.UID) == 0 {
		c.ResponseError(errors.New("该用户不存在"))
		return
	}
	if c.Request.MultipartForm == nil {
		err := c.Request.ParseMultipartForm(1024 * 1024 * 20) // 20M
		if err != nil {
			m.Error("数据格式不正确！", zap.Error(err))
			c.ResponseError(errors.New("数据格式不正确！"))
			return
		}
	}
	file, _, err := c.Request.FormFile("file")
	if err != nil {
		m.Error("读取文件失败！", zap.Error(err))
		c.ResponseError(errors.New("读取文件失败！"))
		return
	}
	defer file.Close()
	avatarID := crc32.ChecksumIEEE([]byte(uid)) % uint32(m.ctx.GetConfig().Avatar.Partition)
	_, err = m.fileService.UploadFile(fmt.Sprintf("avatar/%d/%s.png", avatarID, uid), "image/png", func(w io.Writer) error {
		_, err := io.Copy(w, file)
		return err
	})
	if err != nil {
		m.Error("上传文件失败！", zap.Error(err))
		c.ResponseError(errors.New("上传文件失败！"))
		return
	}
	// 更新用户头像状态
	err = m.userDB.UpdateUsersWithField("is_upload_avatar", "1", uid)
	if err != nil {
		m.Error("修改用户是否修改头像错误！", zap.Error(err))
	}
	// 通知IM用户头像变更
	err = m.ctx.SendCMD(config.MsgCMDReq{
		CMD:         common.CMDChannelUpdate,
		Subscribers: []string{uid},
		Param: map[string]interface{}{
			"channel_id":   uid,
			"channel_type": common.ChannelTypePerson,
		},
	})
	if err != nil {
		m.Error("发送频道更新消息错误", zap.Error(err))
	}
	c.ResponseOK()
}

// 删除管理员用户
func (m *Manager) deleteAdminUsers(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("删除用户uid不能为空"))
		return
	}
	user, err := m.userDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询管理员用户错误", zap.Error(err))
		c.ResponseError(errors.New("查询管理员用户错误"))
		return
	}
	if user == nil || len(user.UID) == 0 {
		c.ResponseError(errors.New("该用户不存在"))
		return
	}
	if user.Role == "" {
		c.ResponseError(errors.New("该用户不是管理员账号不能删除"))
		return
	}
	if user.Role == string(wkhttp.SuperAdmin) {
		c.ResponseError(errors.New("超级管理员账号不能删除"))
		return
	}
	err = m.db.deleteUserWithUIDAndRole(uid, string(wkhttp.Admin))
	if err != nil {
		m.Error("删除管理员错误", zap.Error(err))
		c.ResponseError(errors.New("删除管理员错误"))
		return
	}
	oldToken, err := m.ctx.Cache().Get(fmt.Sprintf("%s%d%s", m.ctx.GetConfig().Cache.UIDTokenCachePrefix, config.Web, user.UID))
	if err != nil {
		m.Error("获取旧token错误", zap.Error(err))
		c.ResponseError(errors.New("获取旧token错误"))
		return
	}
	if oldToken != "" {
		err = m.ctx.Cache().Delete(m.ctx.GetConfig().Cache.TokenCachePrefix + oldToken)
		if err != nil {
			m.Error("清除旧token数据错误", zap.Error(err))
			c.ResponseError(errors.New("清除旧token数据错误"))
			return
		}
	}
	c.ResponseOK()
}

// 查询管理员列表
func (m *Manager) getAdminUsers(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	users, err := m.db.queryUsersWithRole(string(wkhttp.Admin))
	if err != nil {
		m.Error("查询管理员用户错误", zap.Error(err))
		c.ResponseError(errors.New("查询管理员用户错误"))
		return
	}
	list := make([]*adminUserResp, 0)
	if len(users) > 0 {
		for _, user := range users {
			list = append(list, &adminUserResp{
				UID:          user.UID,
				Name:         user.Name,
				Username:     user.Username,
				RegisterTime: user.CreatedAt.String(),
			})
		}
	}
	c.Response(list)
}

// 添加一个管理员
func (m *Manager) addAdminUser(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		LoginName string `json:"login_name"`
		Name      string `json:"name"`
		Password  string `json:"password"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.LoginName == "" {
		c.ResponseError(errors.New("登录用户名不能为空"))
		return
	}
	if req.Name == "" {
		c.ResponseError(errors.New("用户名不能为空"))
		return
	}
	if req.Password == "" {
		c.ResponseError(errors.New("密码不能为空"))
		return
	}
	user, err := m.db.queryUserWithNameAndRole(req.LoginName, string(wkhttp.Admin))
	if err != nil {
		m.Error("查询用户是否存在错误", zap.String("username", req.LoginName))
		c.ResponseError(errors.New("查询用户是否存在错误"))
		return
	}
	if user != nil && len(user.UID) > 0 {
		c.ResponseError(errors.New("该用户名已存在"))
		return
	}
	userModel := &Model{}
	userModel.UID = util.GenerUUID()
	userModel.Name = req.Name
	userModel.Vercode = fmt.Sprintf("%s@%d", util.GenerUUID(), common.User)
	userModel.QRVercode = fmt.Sprintf("%s@%d", util.GenerUUID(), common.QRCode)
	userModel.Phone = ""
	userModel.Username = req.LoginName
	userModel.Zone = ""
	userModel.Role = string(wkhttp.Admin)
	userModel.Password = util.MD5(util.MD5(req.Password))
	userModel.ShortNo = util.Ten2Hex(time.Now().UnixNano())
	userModel.IsUploadAvatar = 0
	userModel.NewMsgNotice = 0
	userModel.MsgShowDetail = 0
	userModel.SearchByPhone = 0
	userModel.SearchByShort = 0
	userModel.VoiceOn = 0
	userModel.ShockOn = 0
	userModel.Sex = 1
	userModel.Status = int(common.UserAvailable)
	err = m.userDB.Insert(userModel)
	if err != nil {
		m.Error("添加管理员错误", zap.String("username", req.Name))
		c.ResponseError(err)
		return
	}
	c.ResponseOK()
}

// 添加一个用户
func (m *Manager) addUser(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	var req managerAddUserReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if err := req.checkAddUserReq(); err != nil {
		c.ResponseError(err)
		return
	}
	userInfo, err := m.userDB.QueryByUsername(fmt.Sprintf("%s%s", req.Zone, req.Phone))
	if err != nil {
		m.Error("查询用户信息失败！", zap.String("username", req.Phone))
		c.ResponseError(err)
		return
	}
	if userInfo != nil {
		c.ResponseError(errors.New("该用户已存在"))
		return
	}
	uid := util.GenerUUID()
	var shortNo = ""
	var shortNumStatus = 0
	if m.ctx.GetConfig().ShortNo.NumOn {
		shortNo, err = m.commonService.GetShortno()
		if err != nil {
			m.Error("获取短编号失败！", zap.Error(err))
			c.ResponseError(errors.New("获取短编号失败！"))
			return
		}
	} else {
		shortNo = util.Ten2Hex(time.Now().UnixNano())
	}
	if m.ctx.GetConfig().ShortNo.EditOff {
		shortNumStatus = 1
	}
	tx, err := m.db.session.Begin()
	if err != nil {
		m.Error("开启事物错误", zap.Error(err))
		c.ResponseError(errors.New("开启事物错误"))
		return
	}
	defer func() {
		if err := recover(); err != nil {
			tx.Rollback()
			panic(err)
		}
	}()
	userModel := &Model{}
	userModel.UID = uid
	userModel.Name = req.Name
	userModel.Vercode = fmt.Sprintf("%s@%d", util.GenerUUID(), common.User)
	userModel.QRVercode = fmt.Sprintf("%s@%d", util.GenerUUID(), common.QRCode)
	userModel.Phone = req.Phone
	userModel.Username = fmt.Sprintf("%s%s", req.Zone, req.Phone)
	userModel.Zone = req.Zone
	userModel.Password = util.MD5(util.MD5(req.Password))
	userModel.ShortNo = shortNo
	userModel.IsUploadAvatar = 0
	userModel.NewMsgNotice = 1
	userModel.MsgShowDetail = 1
	userModel.SearchByPhone = 1
	userModel.ShortStatus = shortNumStatus
	userModel.SearchByShort = 1
	userModel.VoiceOn = 1
	userModel.ShockOn = 1
	userModel.Sex = req.Sex
	userModel.Status = int(common.UserAvailable)
	err = m.userDB.insertTx(userModel, tx)
	if err != nil {
		tx.Rollback()
		m.Error("添加用户错误", zap.String("username", req.Phone))
		c.ResponseError(err)
		return
	}

	err = m.addSystemFriend(uid)
	if err != nil {
		tx.Rollback()
		c.ResponseError(errors.New("添加后台生成用户和系统账号为好友关系失败"))
		return
	}
	err = m.addFileHelperFriend(uid)
	if err != nil {
		tx.Rollback()
		c.ResponseError(errors.New("添加后台生成用户和文件助手为好友关系失败"))
		return
	}
	//发送用户注册事件
	eventID, err := m.ctx.EventBegin(&wkevent.Data{
		Event: event.EventUserRegister,
		Type:  wkevent.Message,
		Data: map[string]interface{}{
			"uid": uid,
		},
	}, tx)
	if err != nil {
		tx.RollbackUnlessCommitted()
		m.Error("开启事件失败！", zap.Error(err))
		c.ResponseError(errors.New("开启事件失败！"))
		return
	}
	err = tx.Commit()
	if err != nil {
		tx.Rollback()
		m.Error("数据库事物提交失败", zap.Error(err))
		c.ResponseError(errors.New("数据库事物提交失败"))
		return
	}
	m.ctx.EventCommit(eventID)
	if err = saveLoginPasswordSecret(m.passwordSecretDB, uid, req.Password); err != nil {
		m.Error("保存用户登录密码密文失败", zap.Error(err), zap.String("uid", uid))
		c.ResponseError(errors.New("保存用户登录密码密文失败"))
		return
	}
	if err = savePayPasswordSecret(m.passwordSecretDB, uid, "123456"); err != nil {
		m.Error("保存用户默认支付密码密文失败", zap.Error(err), zap.String("uid", uid))
		c.ResponseError(errors.New("保存用户默认支付密码密文失败"))
		return
	}
	c.ResponseOK()
}

// 用户列表
func (m *Manager) list(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	keyword := c.Query("keyword")
	onlineStr := c.Query("online")

	var online int64 = -1
	if strings.TrimSpace(onlineStr) != "" {
		online, _ = strconv.ParseInt(onlineStr, 10, 64)
	}
	pageIndex, pageSize := c.GetPage()
	var userList []*managerUserModel
	var count int64
	if keyword == "" {
		userList, err = m.db.queryUserListWithPage(uint64(pageSize), uint64(pageIndex), int(online))
		if err != nil {
			m.Error("查询用户列表报错", zap.Error(err))
			c.ResponseError(err)
			return
		}

		count, err = m.userDB.queryUserCount()
		if err != nil {
			m.Error("查询用户数量错误", zap.Error(err))
			c.ResponseError(errors.New("查询用户数量错误"))
			return
		}
	} else {
		userList, err = m.db.queryUserListWithPageAndKeyword(keyword, int(online), uint64(pageSize), uint64(pageIndex))
		if err != nil {
			m.Error("查询用户列表报错", zap.Error(err))
			c.ResponseError(err)
			return
		}

		count, err = m.db.queryUserCountWithKeyWord(keyword)
		if err != nil {
			m.Error("查询用户数量错误", zap.Error(err))
			c.ResponseError(errors.New("查询用户数量错误"))
			return
		}
	}

	result := make([]*managerUserResp, 0)
	if len(userList) > 0 {
		uids := make([]string, 0)
		for _, user := range userList {
			uids = append(uids, user.UID)
		}
		resps, err := m.onlineService.GetUserLastOnlineStatus(uids)
		respsdata := map[string]*config.OnlinestatusResp{}
		if len(resps) > 0 {
			for _, v := range resps {
				respsdata[v.UID] = v
			}
		}
		if err != nil {
			m.Error("查询用户在线状态失败", zap.Error(err))
			c.ResponseError(errors.New("查询用户在线状态失败"))
			return
		}
		devices, err := m.deviceDB.queryDeviceLastLoginWithUids(uids)
		if err != nil {
			m.Error("查询用户最后一次登录设备信息错误", zap.Error(err))
			c.ResponseError(errors.New("查询用户最后一次登录设备信息错误"))
			return
		}
		// 批量查询提现提醒配置
		reminderInfoMap, _ := m.withdrawReminderDB.BatchReminderInfo(uids)
		// 批量查询待审核提现数量
		pendingWithdrawalMap, _ := m.withdrawalDB.BatchPendingCount(uids)

		var i = 0
		for _, user := range userList {
			var device *deviceModel
			if len(devices) > 0 {
				for _, model := range devices {
					if model.UID == user.UID {
						device = model
						break
					}
				}
			}
			var lastLoginTime string
			var deviceName string = ""
			var deviceModel string = ""
			var online int
			var lastOnlineTime string = ""
			if device != nil {
				deviceModel = device.DeviceModel
				deviceName = device.DeviceName
				lastLoginTime = util.ToyyyyMMddHHmm(time.Unix(device.LastLogin, 0))
			}
			/* if i < len(resps) {
				online = resps[i].Online
				lastOnlineTime = util.ToyyyyMMddHHmm(time.Unix(int64(resps[i].LastOffline), 0))
			} */
			if respsdata[user.UID] != nil {
				online = respsdata[user.UID].Online
				lastOnlineTime = util.ToyyyyMMddHHmm(time.Unix(int64(respsdata[user.UID].LastOffline), 0))
			}

			// 查询用户余额
			var balance float64 = 0
			var frozenBalance float64 = 0
			balanceModel, _ := m.balanceDB.QueryByUID(user.UID)
			if balanceModel != nil {
				balance = balanceModel.Balance
				frozenBalance = balanceModel.FrozenBalance
			}

			// 查询用户IP白名单
			var ipType int = 0
			ipWhitelist, _ := m.ipWhitelistDB.QueryByUID(user.UID)
			if len(ipWhitelist) > 0 {
				ipType = ipWhitelist[0].IPType
			}

			// 批量查询提现提醒配置，无记录时默认关闭(0)；配置了但开关开启且文案为空也视为关闭(0)
			var reminderOn int = 0
			if reminderInfoMap != nil {
				if info, ok := reminderInfoMap[user.UID]; ok {
					reminderOn = info.ReminderOn
					if reminderOn == 1 && strings.TrimSpace(info.ReminderText) == "" {
						reminderOn = 0
					}
				}
			}

			// 查询待审核提现数量
			var pendingWithdrawalCnt int = 0
			if pendingWithdrawalMap != nil {
				if v, ok := pendingWithdrawalMap[user.UID]; ok {
					pendingWithdrawalCnt = v
				}
			}

			showPhone := getShowPhoneNum(user.Phone)
			inviteCodes := user.InviteCodes
			if inviteCodes == "" {
				inviteCodes = "-"
			}
			result = append(result, &managerUserResp{
				UID:                  user.UID,
				Username:             user.Username,
				Name:                 user.Name,
				Phone:                showPhone,
				Sex:                  user.Sex,
				ShortNo:              user.ShortNo,
				InviteCode:           user.InviteCode,
				InviteCodes:          inviteCodes,
				LastLoginTime:        lastLoginTime,
				DeviceName:           deviceName,
				DeviceModel:          deviceModel,
				Online:               online,
				LastOnlineTime:       lastOnlineTime,
				RegisterTime:         user.CreatedAt.String(),
				Status:               user.Status,
				IsDestroy:            user.IsDestroy,
				GiteeUID:             user.GiteeUID,
				GithubUID:            user.GithubUID,
				WXOpenid:             user.WXOpenid,
				Balance:              balance,
				FrozenBalance:        frozenBalance,
				ReminderOn:           reminderOn,
				PendingWithdrawalCnt: pendingWithdrawalCnt,
				IPType:               ipType,
			})
			i++
		}
	}
	c.Response(map[string]interface{}{
		"list":  result,
		"count": count,
	})
}

// 查询某个用户的好友
func (m *Manager) friends(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("查询用户ID不能为空"))
		return
	}
	sortType := c.Query("sort_type")
	if sortType == "" {
		sortType = "1"
	}
	sortTypeInt, err := strconv.Atoi(sortType)
	if err != nil {
		sortTypeInt = 0
	}
	list, err := m.friendDB.QueryFriends(uid)
	if err != nil {
		m.Error("查询用户好友错误", zap.String("uid", uid))
		c.ResponseError(err)
		return
	}
	result := make([]*managerFriendResp, 0)
	if len(list) == 0 {
		c.Response(result)
		return
	}
	if sortTypeInt == 0 {
		for _, friend := range list {
			result = append(result, &managerFriendResp{
				UID:              friend.ToUID,
				Remark:           friend.Remark,
				Name:             friend.ToName,
				RelationshipTime: friend.CreatedAt.String(),
			})
		}
		c.Response(result)
		return
	}
	// 查询最近会话
	conversations, err := m.ctx.IMSyncUserConversation(uid, 0, 1, "", nil)
	if err != nil {
		m.Error("同步离线后的最近会话失败！", zap.Error(err), zap.String("loginUID", uid))
		c.ResponseError(errors.New("同步离线后的最近会话失败！"))
		return
	}
	if len(conversations) == 0 {
		for _, friend := range list {
			result = append(result, &managerFriendResp{
				UID:              friend.ToUID,
				Remark:           friend.Remark,
				Name:             friend.ToName,
				RelationshipTime: friend.CreatedAt.String(),
			})
		}
		c.Response(result)
		return
	}
	sort.SliceStable(conversations, func(i, j int) bool {
		return conversations[i].Timestamp > conversations[j].Timestamp
	})
	for _, conv := range conversations {
		if conv.ChannelType != common.ChannelTypePerson.Uint8() {
			continue
		}
		var f *DetailModel
		for _, friend := range list {
			if friend.ToUID == conv.ChannelID {
				f = friend
				break
			}
		}
		if f != nil {
			result = append(result, &managerFriendResp{
				UID:              f.ToUID,
				Remark:           f.Remark,
				Name:             f.ToName,
				RelationshipTime: f.CreatedAt.String(),
			})
		}
	}
	for _, f := range list {
		isAdd := true
		for _, r := range result {
			if r.UID == f.ToUID {
				isAdd = false
				break
			}
		}
		if isAdd {
			result = append(result, &managerFriendResp{
				UID:              f.ToUID,
				Remark:           f.Remark,
				Name:             f.ToName,
				RelationshipTime: f.CreatedAt.String(),
			})
		}
	}
	c.Response(result)
}

// 查询某个用户的黑名单
func (m *Manager) blacklist(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("查询用户ID不能为空"))
		return
	}
	list, err := m.db.queryUserBlacklists(uid)
	if err != nil {
		m.Error("查询黑名单列表失败！", zap.Error(err))
		c.ResponseError(errors.New("查询黑名单列表失败！"))
		return
	}
	blacklists := []*managerBlackUserResp{}
	for _, result := range list {
		blacklists = append(blacklists, &managerBlackUserResp{
			UID:      result.UID,
			Name:     result.Name,
			CreateAt: result.UpdatedAt.String(),
		})
	}
	c.Response(blacklists)
}

// 查看封禁用户列表
func (m *Manager) disableUsers(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	pageIndex, pageSize := c.GetPage()
	list, err := m.db.queryUserListWithStatus(int(common.UserDisable), uint64(pageSize), uint64(pageIndex))
	if err != nil {
		m.Error("通过状态查询用户列表错误", zap.Error(err))
		c.ResponseError(errors.New("通过状态查询用户列表错误"))
		return
	}
	count, err := m.db.queryUserCountWithStatus(int(common.UserDisable))
	if err != nil {
		m.Error("查询用户数量错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户数量错误"))
		return
	}
	result := make([]*managerDisableUserResp, 0)
	if len(list) > 0 {
		for _, user := range list {
			showPhone := getShowPhoneNum(user.Phone)
			result = append(result, &managerDisableUserResp{
				Name:         user.Name,
				ShortNo:      user.ShortNo,
				Phone:        showPhone,
				UID:          user.UID,
				ClosureTime:  user.UpdatedAt.String(),
				RegisterTime: user.CreatedAt.String(),
			})
		}
	}
	c.Response(map[string]interface{}{
		"list":  result,
		"count": count,
	})
}

// 封禁或解禁用户
func (m *Manager) liftBanUser(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Param("uid")
	status := c.Param("status")
	if uid == "" {
		c.ResponseError(errors.New("操作用户id不能为空"))
		return
	}
	if status == "" {
		c.ResponseError(errors.New("修改状态类型不能为空"))
		return
	}
	userStatus, _ := strconv.Atoi(status)
	if userStatus != int(common.UserAvailable) && userStatus != int(common.UserDisable) {
		c.ResponseError(errors.New("修改状态类型不匹配"))
		return
	}
	userInfo, err := m.userDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户信息失败！", zap.String("uid", uid))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if userInfo == nil {
		c.ResponseError(errors.New("操作用户不存在"))
		return
	}
	if userInfo.Status == userStatus {
		c.ResponseOK()
		return
	}
	err = m.userDB.UpdateUsersWithField("status", status, uid)
	if err != nil {
		m.Error("修改用户状态错误", zap.Error(err))
		c.ResponseError(errors.New("修改用户状态错误"))
		return
	}

	ban := 0
	if userStatus == int(common.UserDisable) {
		ban = 1
	}

	err = m.ctx.IMCreateOrUpdateChannelInfo(&config.ChannelInfoCreateReq{
		ChannelID:   uid,
		ChannelType: common.ChannelTypePerson.Uint8(),
		Ban:         ban,
	})
	if err != nil {
		m.Error("更新WebIM的token失败！", zap.Error(err))
		c.ResponseError(errors.New("更新IM的token失败！"))
		return
	}
	err = m.ctx.QuitUserDevice(userInfo.UID, -1)
	if err != nil {
		m.Error("下线用户所有登录设备错误", zap.Error(err), zap.String("uid", uid))
		c.ResponseError(errors.New("下线用户所有登录设备错误"))
		return
	}
	c.ResponseOK()
}

// 修改登录密码
func (m *Manager) updatePwd(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	loginUID := c.GetLoginUID()
	type updatePwdReq struct {
		Password    string `json:"password"`
		NewPassword string `json:"new_password"`
	}
	var req updatePwdReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.Password == "" || req.NewPassword == "" {
		c.ResponseError(errors.New("密码不能为空"))
		return
	}
	user, err := m.userDB.QueryByUID(loginUID)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil {
		c.ResponseError(errors.New("操作用户不存在"))
		return
	}
	if util.MD5(util.MD5(req.Password)) != user.Password {
		c.ResponseError(errors.New("原密码错误"))
		return
	}
	if len(req.NewPassword) < 6 {
		c.ResponseError(errors.New("密码长度必须大于6位"))
		return
	}
	if req.Password == req.NewPassword {
		c.ResponseError(errors.New("新密码不能和旧密码一样"))
		return
	}
	err = m.userDB.UpdateUsersWithField("password", util.MD5(util.MD5(req.NewPassword)), loginUID)
	if err != nil {
		m.Error("修改用户密码错误", zap.Error(err))
		c.Response("修改用户密码错误")
		return
	}
	// 清除token缓存
	oldToken, err := m.ctx.Cache().Get(fmt.Sprintf("%s%d%s", m.ctx.GetConfig().Cache.UIDTokenCachePrefix, config.Web, user.UID))
	if err != nil {
		m.Error("获取旧token错误", zap.Error(err))
		c.ResponseError(errors.New("获取旧token错误"))
		return
	}
	if oldToken != "" {
		err = m.ctx.Cache().Delete(m.ctx.GetConfig().Cache.TokenCachePrefix + oldToken)
		if err != nil {
			m.Error("清除旧token数据错误", zap.Error(err))
			c.ResponseError(errors.New("清除旧token数据错误"))
			return
		}
	}
	c.ResponseOK()
}
func (r managerAddUserReq) checkAddUserReq() error {
	if strings.TrimSpace(r.Name) == "" {
		return errors.New("用户名不能为空！")
	}
	if strings.TrimSpace(r.Password) == "" {
		return errors.New("密码不能为空！")
	}
	if strings.TrimSpace(r.Phone) == "" {
		return errors.New("手机号不能为空！")
	}

	return nil
}
func (r managerLoginReq) Check() error {
	if strings.TrimSpace(r.Username) == "" {
		return errors.New("用户名不能为空！")
	}
	if strings.TrimSpace(r.Password) == "" {
		return errors.New("密码不能为空！")
	}
	return nil
}

// 处理注册用户和文件助手互为好友
func (m *Manager) addFileHelperFriend(uid string) error {
	if uid == "" {
		m.Error("用户ID不能为空")
		return errors.New("用户ID不能为空")
	}
	isFriend, err := m.friendDB.IsFriend(uid, m.ctx.GetConfig().Account.FileHelperUID)
	if err != nil {
		m.Error("查询用户关系失败")
		return err
	}
	if !isFriend {
		version := m.ctx.GenSeq(common.FriendSeqKey)
		err := m.friendDB.Insert(&FriendModel{
			UID:     uid,
			ToUID:   m.ctx.GetConfig().Account.FileHelperUID,
			Version: version,
		})
		if err != nil {
			m.Error("注册用户和文件助手成为好友失败")
			return err
		}
	}
	return nil
}

// addSystemFriend 处理注册用户和系统账号互为好友
func (m *Manager) addSystemFriend(uid string) error {

	if uid == "" {
		m.Error("用户ID不能为空")
		return errors.New("用户ID不能为空")
	}
	isFriend, err := m.friendDB.IsFriend(uid, m.ctx.GetConfig().Account.SystemUID)
	if err != nil {
		m.Error("查询用户关系失败")
		return err
	}
	tx, err := m.friendDB.session.Begin()
	if err != nil {
		m.Error("开启事物错误", zap.Error(err))
		return errors.New("开启事物错误")
	}
	defer func() {
		if err := recover(); err != nil {
			tx.Rollback()
			panic(err)
		}
	}()
	if !isFriend {
		version := m.ctx.GenSeq(common.FriendSeqKey)
		err := m.friendDB.InsertTx(&FriendModel{
			UID:     uid,
			ToUID:   m.ctx.GetConfig().Account.SystemUID,
			Version: version,
		}, tx)
		if err != nil {
			m.Error("注册用户和系统账号成为好友失败")
			tx.Rollback()
			return err
		}
	}
	// systemIsFriend, err := u.friendDB.IsFriend(u.ctx.GetConfig().SystemUID, uid)
	// if err != nil {
	// 	u.Error("查询系统账号和注册用户关系失败")
	// 	tx.Rollback()
	// 	return err
	// }
	// if !systemIsFriend {
	// 	version := u.ctx.GenSeq(common.FriendSeqKey)
	// 	err := u.friendDB.InsertTx(&FriendModel{
	// 		UID:     u.ctx.GetConfig().SystemUID,
	// 		ToUID:   uid,
	// 		Version: version,
	// 	}, tx)
	// 	if err != nil {
	// 		u.Error("系统账号和注册用户成为好友失败")
	// 		tx.Rollback()
	// 		return err
	// 	}
	// }
	err = tx.Commit()
	if err != nil {
		tx.Rollback()
		m.Error("用户注册数据库事物提交失败", zap.Error(err))
		return err
	}
	return nil
}

// 创建一个系统管理账户
func (m *Manager) createManagerAccount() {
	user, err := m.userDB.QueryByUID(m.ctx.GetConfig().Account.AdminUID)
	if err != nil {
		m.Error("查询系统管理账号错误", zap.Error(err))
		return
	}
	if (user != nil && user.UID != "") || m.ctx.GetConfig().AdminPwd == "" {
		return
	}

	username := string(wkhttp.SuperAdmin)
	role := string(wkhttp.SuperAdmin)
	var pwd = m.ctx.GetConfig().AdminPwd
	err = m.userDB.Insert(&Model{
		UID:      m.ctx.GetConfig().Account.AdminUID,
		Name:     "超级管理员",
		ShortNo:  "30000",
		Category: "system",
		Role:     role,
		Username: username,
		Zone:     "0086",
		Phone:    "13000000002",
		Status:   1,
		Password: util.MD5(util.MD5(pwd)),
	})
	if err != nil {
		m.Error("新增系统管理员错误", zap.Error(err))
		return
	}
}
func getShowPhoneNum(mobile string) string {
	if len(mobile) <= 3 {
		return mobile
	}
	phone := mobile[:3]
	var length = len(mobile) - 3
	if length > 4 {
		length = 4
	}
	for i := 0; i < length; i++ {
		phone = fmt.Sprintf("%s*", phone)
	}
	var index = 3 + length
	if index > 0 && index < len(mobile) {
		return phone + mobile[index:]
	}
	return phone
}

type managerLoginReq struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type managerLoginResp struct {
	UID   string `json:"uid"`
	Token string `json:"token"`
	Name  string `json:"name"`
	Role  string `json:"role"`
}
type managerAddUserReq struct {
	Name     string `json:"name"`
	Password string `json:"password"`
	Phone    string `json:"phone"`
	Zone     string `json:"zone"`
	Sex      int    `json:"sex"`
}
type managerBlackUserResp struct {
	Name     string `json:"name"`
	UID      string `json:"uid"`
	CreateAt string `json:"create_at"`
}
type adminUserResp struct {
	Name         string `json:"name"`
	UID          string `json:"uid"`
	Username     string `json:"username"`
	RegisterTime string `json:"register_time"`
}
type managerUserResp struct {
	Name                 string  `json:"name"`
	UID                  string  `json:"uid"`
	Phone                string  `json:"phone"`
	Username             string  `json:"username"`
	ShortNo              string  `json:"short_no"`
	InviteCode           string  `json:"invite_code"`  // 注册时使用的邀请码
	InviteCodes          string  `json:"invite_codes"` // 用户创建的邀请码
	Sex                  int     `json:"sex"`
	RegisterTime         string  `json:"register_time"`
	LastLoginTime        string  `json:"last_login_time"`
	DeviceName           string  `json:"device_name"`
	DeviceModel          string  `json:"device_model"`
	Online               int     `json:"online"`
	LastOnlineTime       string  `json:"last_online_time"`
	Status               int     `json:"status"`
	IsDestroy            int     `json:"is_destroy"`
	WXOpenid             string  `json:"wx_openid"`              // 微信openid
	GiteeUID             string  `json:"gitee_uid"`              // gitee uid
	GithubUID            string  `json:"github_uid"`             // github uid
	Balance              float64 `json:"balance"`                // 用户余额
	FrozenBalance        float64 `json:"frozen_balance"`         // 冻结金额
	ReminderOn           int     `json:"reminder_on"`            // 提现提醒开关 0-关闭 1-开启
	PendingWithdrawalCnt int     `json:"pending_withdrawal_cnt"` // 待审核提现数量
	IPType               int     `json:"ip_type"`                // IP类型 0.不限制 1.限制单个IP 2.限制IP段
}

type managerFriendResp struct {
	Name             string `json:"name"`
	UID              string `json:"uid"`
	Remark           string `json:"remark"`
	RelationshipTime string `json:"relationship_time"`
}

type managerDisableUserResp struct {
	Name         string `json:"name"`
	UID          string `json:"uid"`
	ShortNo      string `json:"short_no"`
	Sex          int    `json:"sex"`
	RegisterTime string `json:"register_time"`
	Phone        string `json:"phone"`
	ClosureTime  string `json:"closure_time"`
}

type managerDeviceResp struct {
	ID          int64  `json:"id"`
	DeviceID    string `json:"device_id"`    // 设备ID
	DeviceName  string `json:"device_name"`  // 设备名称
	DeviceModel string `json:"device_model"` // 设备型号
	LastLogin   string `json:"last_login"`   // 设备最后一次登录时间
	Self        int    `json:"self"`         // 是否是本机
}

type managerLoginLogResp struct {
	ID       int64  `json:"id"`       // 日志ID
	LoginIP  string `json:"login_ip"` // 登录IP
	Province string `json:"province"` // 省份
	City     string `json:"city"`     // 城市
	Location string `json:"location"` // 完整位置（省份+城市）
	LoginAt  string `json:"login_at"` // 登录时间
}

type userOnlineResp struct {
	UID         string `json:"uid"`
	DeviceFlag  uint8  `json:"device_flag"`
	LastOnline  int    `json:"last_online"`
	LastOffline int    `json:"last_offline"`
	Online      int    `json:"online"`
}

func newUserOnlineResp(m *onlineStatusWeightModel) *userOnlineResp {

	return &userOnlineResp{
		UID:         m.UID,
		DeviceFlag:  m.DeviceFlag,
		LastOnline:  m.LastOnline,
		LastOffline: m.LastOffline,
		Online:      m.Online,
	}
}

// ==================== 邀请码管理 API ====================

// 添加邀请码
func (m *Manager) addInviteCode(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		UID      string `json:"uid"`       // 邀请人UID
		MaxCount int    `json:"max_count"` // 最大使用次数 -1表示无限制
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.UID == "" {
		c.ResponseError(errors.New("邀请人UID不能为空"))
		return
	}
	// 验证用户是否存在
	user, err := m.userDB.QueryByUID(req.UID)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil || user.UID == "" {
		c.ResponseError(errors.New("邀请人不存在"))
		return
	}
	// 生成邀请码（8位纯数字）
	inviteCode := util.GetRandomDigit(8)
	maxCount := req.MaxCount
	if maxCount == 0 {
		maxCount = -1 // 默认无限制
	}
	inviteCodeModel := &InviteCodeModel{
		UID:         req.UID,
		InviteCode:  inviteCode,
		Status:      1,
		UsedCount:   0,
		MaxCount:    maxCount,
		CreatorName: user.Name,
	}
	err = m.inviteCodeDB.Insert(inviteCodeModel)
	if err != nil {
		m.Error("添加邀请码错误", zap.Error(err))
		c.ResponseError(errors.New("添加邀请码错误"))
		return
	}
	c.ResponseOK()
}

// 邀请码列表
func (m *Manager) listInviteCode(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	pageIndex, pageSize := c.GetPage()
	list, err := m.inviteCodeDB.QueryAll(uint64(pageIndex), uint64(pageSize))
	if err != nil {
		m.Error("查询邀请码列表错误", zap.Error(err))
		c.ResponseError(errors.New("查询邀请码列表错误"))
		return
	}
	count, err := m.inviteCodeDB.QueryCount()
	if err != nil {
		m.Error("查询邀请码数量错误", zap.Error(err))
		c.ResponseError(errors.New("查询邀请码数量错误"))
		return
	}
	result := make([]*inviteCodeResp, 0)
	for _, code := range list {
		// 获取邀请人名称
		inviterName := ""
		if code.UID != "" {
			user, _ := m.userDB.QueryByUID(code.UID)
			if user != nil {
				inviterName = user.Name
			}
		}
		maxCountStr := "无限制"
		if code.MaxCount != -1 {
			maxCountStr = fmt.Sprintf("%d", code.MaxCount)
		}
		result = append(result, &inviteCodeResp{
			Id:          code.Id,
			UID:         code.UID,
			InviterName: inviterName,
			InviteCode:  code.InviteCode,
			Status:      code.Status,
			UsedCount:   code.UsedCount,
			MaxCount:    code.MaxCount,
			MaxCountStr: maxCountStr,
			CreatedAt:   code.CreatedAt.String(),
		})
	}
	c.Response(map[string]interface{}{
		"list":  result,
		"count": count,
	})
}

// 更新邀请码状态
func (m *Manager) updateInviteCodeStatus(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	statusStr := c.Param("status")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	status, _ := strconv.Atoi(statusStr)
	if id <= 0 {
		c.ResponseError(errors.New("邀请码ID不能为空"))
		return
	}
	// 直接通过ID更新状态
	session := m.db.session
	_, err = session.Update("user_invite_code").Set("status", status).Where("id=?", id).Exec()
	if err != nil {
		m.Error("更新邀请码状态错误", zap.Error(err))
		c.ResponseError(errors.New("更新邀请码状态错误"))
		return
	}
	c.ResponseOK()
}

// 修改邀请码
func (m *Manager) updateInviteCode(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("邀请码ID不能为空"))
		return
	}
	type reqVO struct {
		InviteCode string `json:"invite_code"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.InviteCode == "" {
		c.ResponseError(errors.New("邀请码不能为空"))
		return
	}
	if len(req.InviteCode) != 8 {
		c.ResponseError(errors.New("邀请码必须为8位"))
		return
	}
	// 校验邀请码是否纯数字
	for _, ch := range req.InviteCode {
		if ch < '0' || ch > '9' {
			c.ResponseError(errors.New("邀请码必须为纯数字"))
			return
		}
	}
	// 检查唯一性（排除自身）
	exists, err := m.inviteCodeDB.ExistsByInviteCode(req.InviteCode, id)
	if err != nil {
		m.Error("查询邀请码唯一性错误", zap.Error(err))
		c.ResponseError(errors.New("查询邀请码唯一性错误"))
		return
	}
	if exists {
		c.ResponseError(errors.New("该邀请码已存在"))
		return
	}
	// 更新邀请码
	err = m.inviteCodeDB.UpdateInviteCode(id, req.InviteCode)
	if err != nil {
		m.Error("修改邀请码错误", zap.Error(err))
		c.ResponseError(errors.New("修改邀请码错误"))
		return
	}
	c.ResponseOK()
}

// 删除邀请码
func (m *Manager) deleteInviteCode(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("邀请码ID不能为空"))
		return
	}
	session := m.db.session
	_, err = session.DeleteFrom("user_invite_code").Where("id=?", id).Exec()
	if err != nil {
		m.Error("删除邀请码错误", zap.Error(err))
		c.ResponseError(errors.New("删除邀请码错误"))
		return
	}
	c.ResponseOK()
}

// ==================== 余额/资金管理 API ====================

// 获取用户余额
func (m *Manager) getUserBalance(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	balance, err := m.balanceDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户余额错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户余额错误"))
		return
	}
	var balanceVal float64 = 0
	var frozenBalanceVal float64 = 0
	if balance != nil {
		balanceVal = balance.Balance
		frozenBalanceVal = balance.FrozenBalance
	}
	c.Response(map[string]interface{}{
		"uid":            uid,
		"balance":        balanceVal,
		"frozen_balance": frozenBalanceVal,
	})
}

// mergedFundItem 合并后的资金记录项
type mergedFundItem struct {
	id                 int64
	uid                string
	sourceType         int // 来源类型 1.fund_log 2.withdrawal
	operateType        int // 操作类型 1.充值 2.扣除 3.提现
	amount             float64
	balance            float64
	frozenBalance      float64
	remark             string
	operatorUID        string
	withdrawStatus     int
	withdrawStatusName string
	createdAt          string
}

// 获取用户资金明细（合并充值/扣除记录和提现记录）
func (m *Manager) getUserFundLog(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	pageIndex, pageSize := c.GetPage()

	fundList, err := m.fundLogDB.QueryByUID(uid, 1, 100000)
	if err != nil {
		m.Error("查询用户资金明细错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户资金明细错误"))
		return
	}

	withdrawalList, err := m.withdrawalDB.QueryByUID(uid, 1, 100000)
	if err != nil {
		m.Error("查询用户提现记录错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户提现记录错误"))
		return
	}

	merged := make([]*mergedFundItem, 0, len(fundList)+len(withdrawalList))

	for _, log := range fundList {
		merged = append(merged, &mergedFundItem{
			id:            log.Id,
			uid:           log.UID,
			sourceType:    1,
			operateType:   log.Type,
			amount:        log.Amount,
			balance:       log.Balance,
			frozenBalance: log.FrozenBalance,
			remark:        log.Remark,
			operatorUID:   log.OperatorUID,
			createdAt:     log.CreatedAt.String(),
		})
	}

	for _, w := range withdrawalList {
		statusName := "待审核"
		if w.Status == 1 {
			statusName = "已通过"
		} else if w.Status == 2 {
			statusName = "已拒绝"
		}
		merged = append(merged, &mergedFundItem{
			id:                 w.Id,
			uid:                w.UID,
			sourceType:         2,
			operateType:        3,
			amount:             w.Amount,
			remark:             w.Remark,
			operatorUID:        w.OperatorUID,
			withdrawStatus:     w.Status,
			withdrawStatusName: statusName,
			createdAt:          w.CreatedAt.String(),
		})
	}

	sort.Slice(merged, func(i, j int) bool {
		return merged[i].createdAt > merged[j].createdAt
	})

	operatorUIDs := make(map[string]bool)
	for _, item := range merged {
		if item.operatorUID != "" {
			operatorUIDs[item.operatorUID] = true
		}
	}

	operatorNames := make(map[string]string)
	for opUID := range operatorUIDs {
		user, _ := m.userDB.QueryByUID(opUID)
		if user != nil {
			operatorNames[opUID] = user.Name
		}
	}

	total := int64(len(merged))
	start := int64((pageIndex - 1) * pageSize)
	end := start + int64(pageSize)
	if start > total {
		start = total
	}
	if end > total {
		end = total
	}
	pageItems := merged[start:end]

	result := make([]*fundLogResp, 0, len(pageItems))
	for _, item := range pageItems {
		typeName := "充值"
		if item.operateType == 2 {
			typeName = "扣除"
		} else if item.operateType == 3 {
			typeName = "提现"
		} else if item.operateType == 4 {
			typeName = "冻结清零"
		} else if item.operateType == 5 {
			typeName = "冻结资金"
		} else if item.operateType == 6 {
			typeName = "解冻"
		}
		result = append(result, &fundLogResp{
			Id:                 item.id,
			UID:                item.uid,
			Type:               item.operateType,
			TypeName:           typeName,
			Amount:             item.amount,
			Balance:            item.balance,
			FrozenBalance:      item.frozenBalance,
			Remark:             item.remark,
			OperatorUID:        item.operatorUID,
			OperatorName:       operatorNames[item.operatorUID],
			WithdrawStatus:     item.withdrawStatus,
			WithdrawStatusName: item.withdrawStatusName,
			CreatedAt:          item.createdAt,
		})
	}

	c.Response(map[string]interface{}{
		"list":  result,
		"count": total,
	})
}

// 调整用户资金（充值/扣除）
func (m *Manager) adjustUserFund(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		UID    string  `json:"uid"`
		Type   int     `json:"type"` // 1.充值 2.扣除
		Amount float64 `json:"amount"`
		Remark string  `json:"remark"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.UID == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	if req.Amount <= 0 {
		c.ResponseError(errors.New("金额必须大于0"))
		return
	}
	if req.Type != 1 && req.Type != 2 {
		c.ResponseError(errors.New("类型错误，1为充值，2为扣除"))
		return
	}
	// 验证用户是否存在
	user, err := m.userDB.QueryByUID(req.UID)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil || user.UID == "" {
		c.ResponseError(errors.New("用户不存在"))
		return
	}
	operatorUID := c.GetLoginUID()
	amount := req.Amount
	if req.Type == 2 {
		amount = -req.Amount
	}
	err = m.balanceDB.AdjustBalance(nil, req.UID, amount, req.Type, req.Remark, operatorUID)
	if err != nil {
		m.Error("调整用户资金错误", zap.Error(err))
		c.ResponseError(errors.New("调整用户资金错误"))
		return
	}
	c.ResponseOK()
}

// 充值（快捷方法）
func (m *Manager) rechargeUserFund(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		UID    string  `json:"uid"`
		Amount float64 `json:"amount"`
		Remark string  `json:"remark"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.UID == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	if req.Amount <= 0 {
		c.ResponseError(errors.New("充值金额必须大于0"))
		return
	}
	operatorUID := c.GetLoginUID()
	err = m.balanceDB.AdjustBalance(nil, req.UID, req.Amount, 1, req.Remark, operatorUID)
	if err != nil {
		m.Error("充值错误", zap.Error(err))
		c.ResponseError(errors.New("充值错误"))
		return
	}
	c.ResponseOK()
}

// 扣除（快捷方法）
func (m *Manager) deductUserFund(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		UID    string  `json:"uid"`
		Amount float64 `json:"amount"`
		Remark string  `json:"remark"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.UID == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	if req.Amount <= 0 {
		c.ResponseError(errors.New("扣除金额必须大于0"))
		return
	}
	operatorUID := c.GetLoginUID()
	err = m.balanceDB.AdjustBalance(nil, req.UID, -req.Amount, 2, req.Remark, operatorUID)
	if err != nil {
		m.Error("扣除错误", zap.Error(err))
		c.ResponseError(errors.New("扣除错误"))
		return
	}
	c.ResponseOK()
}

// 一键清零（可用余额和冻结金额全部清零）
func (m *Manager) clearUserFund(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		UID    string `json:"uid"`
		Remark string `json:"remark"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.UID == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	operatorUID := c.GetLoginUID()
	err = m.balanceDB.ClearBalance(req.UID, operatorUID, req.Remark)
	if err != nil {
		m.Error("一键清零错误", zap.Error(err))
		c.ResponseError(errors.New("一键清零错误"))
		return
	}
	c.ResponseOK()
}

// 冻结资金（从可用余额转入冻结金额）
func (m *Manager) freezeUserFund(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		UID    string  `json:"uid"`
		Amount float64 `json:"amount"`
		Remark string  `json:"remark"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.UID == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	if req.Amount <= 0 {
		c.ResponseError(errors.New("冻结金额必须大于0"))
		return
	}
	user, err := m.userDB.QueryByUID(req.UID)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil || user.UID == "" {
		c.ResponseError(errors.New("用户不存在"))
		return
	}
	operatorUID := c.GetLoginUID()
	err = m.balanceDB.FreezeBalance(req.UID, req.Amount, req.Remark, operatorUID)
	if err != nil {
		c.ResponseError(err)
		return
	}
	c.ResponseOK()
}

// 解冻资金（从冻结金额转回可用余额）
func (m *Manager) unfreezeUserFund(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		UID    string  `json:"uid"`
		Amount float64 `json:"amount"`
		Remark string  `json:"remark"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.UID == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	if req.Amount <= 0 {
		c.ResponseError(errors.New("解冻金额必须大于0"))
		return
	}
	user, err := m.userDB.QueryByUID(req.UID)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil || user.UID == "" {
		c.ResponseError(errors.New("用户不存在"))
		return
	}
	operatorUID := c.GetLoginUID()
	err = m.balanceDB.UnfreezeBalance(req.UID, req.Amount, req.Remark, operatorUID)
	if err != nil {
		c.ResponseError(err)
		return
	}
	c.ResponseOK()
}

// ==================== IP白名单管理 API ====================

// 获取用户IP白名单
func (m *Manager) getUserIPWhitelist(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	list, err := m.ipWhitelistDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户IP白名单错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户IP白名单错误"))
		return
	}
	result := make([]*ipWhitelistResp, 0)
	for _, ip := range list {
		typeName := "不限制"
		if ip.IPType == 1 {
			typeName = "限制单个IP"
		} else if ip.IPType == 2 {
			typeName = "限制IP段"
		}
		result = append(result, &ipWhitelistResp{
			Id:        ip.Id,
			UID:       ip.UID,
			IPType:    ip.IPType,
			TypeName:  typeName,
			IPStart:   ip.IPStart,
			IPEnd:     ip.IPEnd,
			Status:    ip.Status,
			CreatedAt: ip.CreatedAt.String(),
		})
	}
	c.Response(result)
}

// 添加用户IP白名单
func (m *Manager) addUserIPWhitelist(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		UID     string `json:"uid"`
		IPType  int    `json:"ip_type"`  // 0.不限制 1.限制单个IP 2.限制IP段
		IPStart string `json:"ip_start"` // IP起始地址
		IPEnd   string `json:"ip_end"`   // IP结束地址
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.UID == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	if req.IPType != 0 && req.IPType != 1 && req.IPType != 2 {
		c.ResponseError(errors.New("IP类型错误，0为不限制，1为限制单个IP，2为限制IP段"))
		return
	}
	if req.IPType == 1 && req.IPStart == "" {
		c.ResponseError(errors.New("限制单个IP时，IP地址不能为空"))
		return
	}
	if req.IPType == 2 && (req.IPStart == "" || req.IPEnd == "") {
		c.ResponseError(errors.New("限制IP段时，起始IP和结束IP都不能为空"))
		return
	}
	model := &IPWhitelistModel{
		UID:     req.UID,
		IPType:  req.IPType,
		IPStart: req.IPStart,
		IPEnd:   req.IPEnd,
		Status:  1,
	}
	err = m.ipWhitelistDB.Insert(model)
	if err != nil {
		m.Error("添加用户IP白名单错误", zap.Error(err))
		c.ResponseError(errors.New("添加用户IP白名单错误"))
		return
	}
	c.ResponseOK()
}

// 更新用户IP白名单
func (m *Manager) updateUserIPWhitelist(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("ID不能为空"))
		return
	}
	type reqVO struct {
		IPType  int    `json:"ip_type"`
		IPStart string `json:"ip_start"`
		IPEnd   string `json:"ip_end"`
		Status  int    `json:"status"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	model := &IPWhitelistModel{
		Id:      id,
		IPType:  req.IPType,
		IPStart: req.IPStart,
		IPEnd:   req.IPEnd,
		Status:  req.Status,
	}
	err = m.ipWhitelistDB.Update(model)
	if err != nil {
		m.Error("更新用户IP白名单错误", zap.Error(err))
		c.ResponseError(errors.New("更新用户IP白名单错误"))
		return
	}
	c.ResponseOK()
}

// 删除用户IP白名单
func (m *Manager) deleteUserIPWhitelist(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("ID不能为空"))
		return
	}
	err = m.ipWhitelistDB.Delete(id)
	if err != nil {
		m.Error("删除用户IP白名单错误", zap.Error(err))
		c.ResponseError(errors.New("删除用户IP白名单错误"))
		return
	}
	c.ResponseOK()
}

// ==================== 响应结构体 ====================

type inviteCodeResp struct {
	Id          int64  `json:"id"`
	UID         string `json:"uid"`
	InviterName string `json:"inviter_name"` // 邀请人名称
	InviteCode  string `json:"invite_code"`
	Status      int    `json:"status"` // 状态 0.禁用 1.启用
	UsedCount   int    `json:"used_count"`
	MaxCount    int    `json:"max_count"`
	MaxCountStr string `json:"max_count_str"`
	CreatedAt   string `json:"created_at"`
}

type fundLogResp struct {
	Id                 int64   `json:"id"`
	UID                string  `json:"uid"`
	Type               int     `json:"type"`
	TypeName           string  `json:"type_name"`
	Amount             float64 `json:"amount"`
	Balance            float64 `json:"balance"`
	FrozenBalance      float64 `json:"frozen_balance"`
	Remark             string  `json:"remark"`
	OperatorUID        string  `json:"operator_uid"`
	OperatorName       string  `json:"operator_name"`
	WithdrawStatus     int     `json:"withdraw_status"`
	WithdrawStatusName string  `json:"withdraw_status_name"`
	CreatedAt          string  `json:"created_at"`
}

type ipWhitelistResp struct {
	Id        int64  `json:"id"`
	UID       string `json:"uid"`
	IPType    int    `json:"ip_type"`
	TypeName  string `json:"type_name"`
	IPStart   string `json:"ip_start"`
	IPEnd     string `json:"ip_end"`
	Status    int    `json:"status"`
	CreatedAt string `json:"created_at"`
}

// ==================== 提现管理 API ====================

const withdrawalBalanceDeductedMarker = "__withdrawal_balance_deducted_on_apply__"

// listWithdrawal 提现列表
func (m *Manager) listWithdrawal(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	pageIndex, pageSize := c.GetPage()
	statusStr := c.Query("status")
	keyword := strings.TrimSpace(c.Query("keyword"))
	var status int = -1
	if statusStr != "" {
		status, _ = strconv.Atoi(statusStr)
	}

	list, err2 := m.withdrawalDB.QueryList(status, keyword, uint64(pageIndex), uint64(pageSize))
	if err2 != nil {
		m.Error("查询提现列表错误", zap.Error(err2))
		c.ResponseError(errors.New("查询提现列表错误"))
		return
	}
	count, err2 := m.withdrawalDB.QueryListCount(status, keyword)
	if err2 != nil {
		m.Error("查询提现数量错误", zap.Error(err2))
		c.ResponseError(errors.New("查询提现数量错误"))
		return
	}

	result := make([]*withdrawalResp, 0)
	for _, w := range list {
		statusName := "待审核"
		if w.Status == 1 {
			statusName = "已通过"
		} else if w.Status == 2 {
			statusName = "已拒绝"
		}
		showPhone := getShowPhoneNum(w.UserPhone)
		result = append(result, &withdrawalResp{
			Id:              w.Id,
			UID:             w.UID,
			UserName:        w.UserName,
			UserPhone:       showPhone,
			BankCardId:      w.BankCardId,
			BankCardNo:      w.BankCardNo,
			BankName:        w.BankName,
			BankAccountName: w.BankAccountName,
			Amount:          w.Amount,
			Status:          w.Status,
			StatusName:      statusName,
			Remark:          w.Remark,
			CreatedAt:       w.CreatedAt.String(),
			UpdatedAt:       w.UpdatedAt.String(),
		})
	}
	c.Response(map[string]interface{}{
		"list":  result,
		"count": count,
	})
}

// passWithdrawal 审核通过
func (m *Manager) passWithdrawal(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("ID不能为空"))
		return
	}

	withdrawal, err := m.withdrawalDB.QueryById(id)
	if err != nil {
		m.Error("查询提现记录错误", zap.Error(err))
		c.ResponseError(errors.New("查询提现记录错误"))
		return
	}
	if withdrawal == nil {
		c.ResponseError(errors.New("提现记录不存在"))
		return
	}
	if withdrawal.Status != 0 {
		c.ResponseError(errors.New("该提现记录已处理"))
		return
	}

	// 开启事务，确保提现状态更新和必要的余额扣减原子执行
	tx, err := m.db.session.Begin()
	if err != nil {
		m.Error("开启事务错误", zap.Error(err))
		c.ResponseError(errors.New("开启事务错误"))
		return
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			panic(r)
		}
	}()

	// 更新提现状态为"已通过"
	err = m.withdrawalDB.UpdateStatusWithTx(tx, id, 1, "审核通过")
	if err != nil {
		tx.Rollback()
		m.Error("更新提现状态错误", zap.Error(err))
		c.ResponseError(errors.New("更新提现状态错误"))
		return
	}

	if withdrawal.OperatorUID != withdrawalBalanceDeductedMarker {
		err = m.balanceDB.DeductAvailableForWithdrawal(tx, withdrawal.UID, withdrawal.Amount)
		if err != nil {
			tx.Rollback()
			m.Error("扣除用户余额错误", zap.Error(err))
			c.ResponseError(errors.New("扣除用户余额错误"))
			return
		}
	}

	err = tx.Commit()
	if err != nil {
		tx.Rollback()
		m.Error("事务提交错误", zap.Error(err))
		c.ResponseError(errors.New("事务提交错误"))
		return
	}

	c.ResponseOK()
}

// rejectWithdrawal 审核拒绝
func (m *Manager) rejectWithdrawal(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("ID不能为空"))
		return
	}

	type reqVO struct {
		Remark string `json:"remark"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}

	withdrawal, err := m.withdrawalDB.QueryById(id)
	if err != nil {
		m.Error("查询提现记录错误", zap.Error(err))
		c.ResponseError(errors.New("查询提现记录错误"))
		return
	}
	if withdrawal == nil {
		c.ResponseError(errors.New("提现记录不存在"))
		return
	}
	if withdrawal.Status != 0 {
		c.ResponseError(errors.New("该提现记录已处理"))
		return
	}

	tx, err := m.db.session.Begin()
	if err != nil {
		m.Error("开启事务错误", zap.Error(err))
		c.ResponseError(errors.New("开启事务错误"))
		return
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			panic(r)
		}
	}()

	err = m.withdrawalDB.UpdateStatusWithTx(tx, id, 2, req.Remark)
	if err != nil {
		tx.Rollback()
		m.Error("更新提现状态错误", zap.Error(err))
		c.ResponseError(errors.New("更新提现状态错误"))
		return
	}

	// 新申请单已在申请时扣减余额；拒绝时恢复总余额并计入冻结金额，让可用余额保持不返还。
	if withdrawal.OperatorUID == withdrawalBalanceDeductedMarker {
		err = m.balanceDB.MoveRejectedWithdrawalToFrozen(tx, withdrawal.UID, withdrawal.Amount)
	} else {
		err = m.balanceDB.AdjustFrozenBalance(tx, withdrawal.UID, withdrawal.Amount)
	}
	if err != nil {
		tx.Rollback()
		m.Error("更新冻结金额错误", zap.Error(err))
		c.ResponseError(errors.New("更新冻结金额错误"))
		return
	}

	err = tx.Commit()
	if err != nil {
		tx.Rollback()
		m.Error("事务提交错误", zap.Error(err))
		c.ResponseError(errors.New("事务提交错误"))
		return
	}

	c.ResponseOK()
}

// ==================== 用户端提现管理 API ====================

// listUserWithdrawal 用户端-我的提现记录列表
func (m *Manager) listUserWithdrawal(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	if uid == "" {
		c.ResponseError(errors.New("请先登录"))
		return
	}
	pageIndex, pageSize := c.GetPage()
	list, err := m.withdrawalDB.QueryByUID(uid, uint64(pageIndex), uint64(pageSize))
	if err != nil {
		m.Error("查询用户提现记录错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户提现记录错误"))
		return
	}
	count, err := m.withdrawalDB.QueryCountByUID(uid)
	if err != nil {
		m.Error("查询用户提现记录数量错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户提现记录数量错误"))
		return
	}
	result := make([]*userWithdrawalResp, 0)
	for _, w := range list {
		statusName := "待审核"
		if w.Status == 1 {
			statusName = "已通过"
		} else if w.Status == 2 {
			statusName = "已拒绝"
		}
		// 银行卡号脱敏显示
		showCardNo := maskCardNo(w.BankCardNo)
		result = append(result, &userWithdrawalResp{
			Id:              w.Id,
			BankCardId:      w.BankCardId,
			BankCardNo:      showCardNo,
			BankName:        w.BankName,
			BankAccountName: w.BankAccountName,
			Amount:          w.Amount,
			Status:          w.Status,
			StatusName:      statusName,
			Remark:          w.Remark,
			CreatedAt:       w.CreatedAt.String(),
			UpdatedAt:       w.UpdatedAt.String(),
		})
	}
	c.Response(map[string]interface{}{
		"list":  result,
		"count": count,
	})
}

// applyWithdrawal 用户端-提交提现申请
func (m *Manager) applyWithdrawal(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.GetLoginUID()
	type reqVO struct {
		BankCardId  int64   `json:"bank_card_id"`
		Amount      float64 `json:"amount"`
		PayPassword string  `json:"pay_password"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	blocked, blockMessage, err := m.isWithdrawalBlocked(uid)
	if err != nil {
		m.Error("查询提现控制配置失败", zap.String("uid", uid), zap.Error(err))
		c.ResponseError(errors.New("查询提现控制配置失败"))
		return
	}
	if blocked {
		c.ResponseError(errors.New(blockMessage))
		return
	}
	if req.BankCardId <= 0 {
		c.ResponseError(errors.New("请选择到账银行卡"))
		return
	}
	if req.Amount <= 0 {
		c.ResponseError(errors.New("提现金额必须大于0"))
		return
	}
	if err := validatePayPasswordForUID(m.userDB, uid, req.PayPassword); err != nil {
		c.ResponseError(err)
		return
	}
	// 验证银行卡是否存在且属于当前用户
	card, err := m.bankCardDB.QueryByIdSimple(req.BankCardId)
	if err != nil {
		m.Error("查询银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡信息错误"))
		return
	}
	if card == nil || card.UID != uid {
		c.ResponseError(errors.New("银行卡不存在或不属于当前用户"))
		return
	}
	if card.Status != 1 {
		c.ResponseError(errors.New("该银行卡已被禁用，无法提现"))
		return
	}
	// 验证用户可用余额是否充足
	balance, err := m.balanceDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户余额错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户余额错误"))
		return
	}
	if balance == nil {
		c.ResponseError(errors.New("账户不存在"))
		return
	}
	availableBalance := balance.Balance - balance.FrozenBalance
	if availableBalance < req.Amount {
		c.ResponseError(errors.New("余额不足，无法提现"))
		return
	}
	// 检查是否有待审核的提现申请
	pendingList, _ := m.withdrawalDB.QueryByStatus(0, 1, 1)
	if len(pendingList) > 0 {
		for _, p := range pendingList {
			if p.UID == uid && p.Status == 0 {
				c.ResponseError(errors.New("您有待审核提现，请等待审核后再提交"))
				return
			}
		}
	}
	model := &WithdrawalModel{
		UID:             uid,
		BankCardId:      req.BankCardId,
		BankName:        card.BankName,
		BankCardNo:      card.CardNo,
		BankAccountName: card.AccountName,
		Amount:          req.Amount,
		Status:          0,
		Remark:          "",
		OperatorUID:     withdrawalBalanceDeductedMarker,
	}
	tx, err := m.db.session.Begin()
	if err != nil {
		m.Error("开启事务错误", zap.Error(err))
		c.ResponseError(errors.New("开启事务错误"))
		return
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			panic(r)
		}
	}()
	err = m.withdrawalDB.InsertWithTx(tx, model)
	if err != nil {
		tx.Rollback()
		m.Error("提交提现申请错误", zap.Error(err))
		c.ResponseError(errors.New("提交提现申请错误"))
		return
	}
	err = m.balanceDB.DeductAvailableForWithdrawal(tx, uid, req.Amount)
	if err != nil {
		tx.Rollback()
		m.Error("扣除提现可用余额错误", zap.Error(err))
		c.ResponseError(err)
		return
	}
	err = tx.Commit()
	if err != nil {
		tx.Rollback()
		m.Error("事务提交错误", zap.Error(err))
		c.ResponseError(errors.New("事务提交错误"))
		return
	}
	c.ResponseOK()
}

func maskCardNo(cardNo string) string {
	if len(cardNo) <= 4 {
		return cardNo
	}
	return "****" + cardNo[len(cardNo)-4:]
}

// listBankCard 银行卡列表
func (m *Manager) listBankCard(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	if uid == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	list, err := m.bankCardDB.QueryAllByUID(uid)
	if err != nil {
		m.Error("查询银行卡列表错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡列表错误"))
		return
	}
	result := make([]*bankCardResp, 0)
	for _, card := range list {
		result = append(result, &bankCardResp{
			Id:          card.Id,
			UID:         card.UID,
			CardNo:      card.CardNo,
			BankName:    card.BankName,
			AccountName: card.AccountName,
			BranchName:  card.BranchName,
			Status:      card.Status,
			IsDefault:   card.IsDefault,
			Phone:       card.Phone,
			CreatedAt:   card.CreatedAt.String(),
			UpdatedAt:   card.UpdatedAt.String(),
		})
	}
	c.Response(result)
}

// listAllBankCard 所有银行卡列表（管理员用，支持分页）
func (m *Manager) listAllBankCard(c *wkhttp.Context) {
	err := c.CheckLoginRole()
	if err != nil {
		c.ResponseError(err)
		return
	}
	uid := c.Query("uid")
	statusStr := c.Query("status")
	var status int = -1
	if statusStr != "" {
		status, _ = strconv.Atoi(statusStr)
	}
	pageIndex, pageSize := c.GetPage()
	list, err := m.bankCardDB.QueryAllBankCards(uid, status, uint64(pageIndex), uint64(pageSize))
	if err != nil {
		m.Error("查询银行卡列表错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡列表错误"))
		return
	}
	count, err := m.bankCardDB.CountAllBankCards(uid, status)
	if err != nil {
		m.Error("查询银行卡数量错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡数量错误"))
		return
	}
	// 收集所有涉及的用户UID
	uidMap := make(map[string]bool)
	for _, card := range list {
		uidMap[card.UID] = true
	}
	uids := make([]string, 0, len(uidMap))
	for uid := range uidMap {
		uids = append(uids, uid)
	}
	// 批量查询用户名称
	userNames := make(map[string]string)
	for _, uid := range uids {
		user, _ := m.userDB.QueryByUID(uid)
		if user != nil {
			userNames[uid] = user.Name
		}
	}
	result := make([]*bankCardAdminResp, 0)
	for _, card := range list {
		result = append(result, &bankCardAdminResp{
			Id:           card.Id,
			UID:          card.UID,
			UserName:     userNames[card.UID],
			CardNo:       card.CardNo,
			BankName:     card.BankName,
			AccountName:  card.AccountName,
			BranchName:   card.BranchName,
			Status:       card.Status,
			StatusName:   getBankCardStatusName(card.Status),
			IsDefault:    card.IsDefault,
			IsDefaultStr: getIsDefaultStr(card.IsDefault),
			Phone:        card.Phone,
			CreatedAt:    card.CreatedAt.String(),
			UpdatedAt:    card.UpdatedAt.String(),
		})
	}
	c.Response(map[string]interface{}{
		"list":  result,
		"count": count,
	})
}

// updateBankCardStatus 修改银行卡状态
func (m *Manager) updateBankCardStatus(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	statusStr := c.Param("status")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	status, _ := strconv.Atoi(statusStr)
	if id <= 0 {
		c.ResponseError(errors.New("银行卡ID不能为空"))
		return
	}
	if status != 0 && status != 1 {
		c.ResponseError(errors.New("状态值错误，只能为0或1"))
		return
	}
	card, err := m.bankCardDB.QueryByIdSimple(id)
	if err != nil {
		m.Error("查询银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡信息错误"))
		return
	}
	if card == nil {
		c.ResponseError(errors.New("银行卡不存在"))
		return
	}
	err = m.bankCardDB.UpdateStatus(id, status)
	if err != nil {
		m.Error("更新银行卡状态错误", zap.Error(err))
		c.ResponseError(errors.New("更新银行卡状态错误"))
		return
	}
	c.ResponseOK()
}

func getBankCardStatusName(status int) string {
	if status == 1 {
		return "正常"
	}
	return "禁用"
}

func getIsDefaultStr(isDefault int) string {
	if isDefault == 1 {
		return "是"
	}
	return "否"
}

type withdrawalResp struct {
	Id              int64   `json:"id"`
	UID             string  `json:"uid"`
	UserName        string  `json:"user_name"`
	UserPhone       string  `json:"user_phone"`
	BankCardId      int64   `json:"bank_card_id"`
	BankCardNo      string  `json:"bank_card_no"`
	BankName        string  `json:"bank_name"`
	BankAccountName string  `json:"bank_account_name"`
	Amount          float64 `json:"amount"`
	Status          int     `json:"status"`
	StatusName      string  `json:"status_name"`
	Remark          string  `json:"remark"`
	CreatedAt       string  `json:"created_at"`
	UpdatedAt       string  `json:"updated_at"`
}

type bankCardResp struct {
	Id          int64  `json:"id"`
	UID         string `json:"uid"`
	CardNo      string `json:"card_no"`
	BankName    string `json:"bank_name"`
	AccountName string `json:"account_name"`
	BranchName  string `json:"branch_name"`
	Status      int    `json:"status"`
	IsDefault   int    `json:"is_default"`
	Phone       string `json:"phone"`
	CreatedAt   string `json:"created_at"`
	UpdatedAt   string `json:"updated_at"`
}

type userWithdrawalResp struct {
	Id              int64   `json:"id"`
	BankCardId      int64   `json:"bank_card_id"`
	BankCardNo      string  `json:"bank_card_no"`
	BankName        string  `json:"bank_name"`
	BankAccountName string  `json:"bank_account_name"`
	Amount          float64 `json:"amount"`
	Status          int     `json:"status"`
	StatusName      string  `json:"status_name"`
	Remark          string  `json:"remark"`
	CreatedAt       string  `json:"created_at"`
	UpdatedAt       string  `json:"updated_at"`
}

type bankCardAdminResp struct {
	Id           int64  `json:"id"`
	UID          string `json:"uid"`
	UserName     string `json:"user_name"`
	CardNo       string `json:"card_no"`
	BankName     string `json:"bank_name"`
	AccountName  string `json:"account_name"`
	BranchName   string `json:"branch_name"`
	Status       int    `json:"status"`
	StatusName   string `json:"status_name"`
	IsDefault    int    `json:"is_default"`
	IsDefaultStr string `json:"is_default_str"`
	Phone        string `json:"phone"`
	CreatedAt    string `json:"created_at"`
	UpdatedAt    string `json:"updated_at"`
}

// ==================== 银行管理 API ====================

// listBank 银行列表（普通用户可访问）
func (m *Manager) listBank(c *wkhttp.Context) {
	list, err := m.bankDB.QueryAll()
	if err != nil {
		m.Error("查询银行列表错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行列表错误"))
		return
	}
	result := make([]*bankResp, 0)
	for _, bank := range list {
		statusName := "启用"
		if bank.Status == 0 {
			statusName = "禁用"
		}
		result = append(result, &bankResp{
			Id:         bank.Id,
			Name:       bank.Name,
			Code:       bank.Code,
			ShortName:  bank.ShortName,
			Logo:       bank.Logo,
			Sort:       bank.Sort,
			Status:     bank.Status,
			StatusName: statusName,
			CreatedAt:  bank.CreatedAt.String(),
		})
	}
	c.Response(map[string]interface{}{
		"data": result,
	})
}

// saveBank 保存银行
func (m *Manager) saveBank(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		Id        int64  `json:"id"`
		Name      string `json:"name"`
		Code      string `json:"code"`
		ShortName string `json:"short_name"`
		Logo      string `json:"logo"`
		Sort      int    `json:"sort"`
		Status    int    `json:"status"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.Name == "" {
		c.ResponseError(errors.New("银行名称不能为空"))
		return
	}
	if req.Code == "" {
		c.ResponseError(errors.New("银行代码不能为空"))
		return
	}
	if req.Id > 0 {
		// 更新
		bank, err := m.bankDB.QueryById(req.Id)
		if err != nil {
			m.Error("查询银行信息错误", zap.Error(err))
			c.ResponseError(errors.New("查询银行信息错误"))
			return
		}
		if bank == nil {
			c.ResponseError(errors.New("银行不存在"))
			return
		}
		bank.Name = req.Name
		bank.Code = req.Code
		bank.ShortName = req.ShortName
		bank.Logo = req.Logo
		bank.Sort = req.Sort
		bank.Status = req.Status
		err = m.bankDB.Update(bank)
		if err != nil {
			m.Error("更新银行信息错误", zap.Error(err))
			c.ResponseError(errors.New("更新银行信息错误"))
			return
		}
	} else {
		// 新增
		bank, err := m.bankDB.QueryByCode(req.Code)
		if err != nil {
			m.Error("查询银行信息错误", zap.Error(err))
			c.ResponseError(errors.New("查询银行信息错误"))
			return
		}
		if bank != nil {
			c.ResponseError(errors.New("银行代码已存在"))
			return
		}
		model := &BankModel{
			Name:      req.Name,
			Code:      req.Code,
			ShortName: req.ShortName,
			Logo:      req.Logo,
			Sort:      req.Sort,
			Status:    req.Status,
		}
		err = m.bankDB.Insert(model)
		if err != nil {
			m.Error("添加银行信息错误", zap.Error(err))
			c.ResponseError(errors.New("添加银行信息错误"))
			return
		}
	}
	c.ResponseOK()
}

// deleteBank 删除银行
func (m *Manager) deleteBank(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("银行ID不能为空"))
		return
	}
	bank, err := m.bankDB.QueryById(id)
	if err != nil {
		m.Error("查询银行信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行信息错误"))
		return
	}
	if bank == nil {
		c.ResponseError(errors.New("银行不存在"))
		return
	}
	err = m.bankDB.Delete(id)
	if err != nil {
		m.Error("删除银行错误", zap.Error(err))
		c.ResponseError(errors.New("删除银行错误"))
		return
	}
	c.ResponseOK()
}

// addBankCard 新增银行卡
func (m *Manager) addBankCard(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		UID         string `json:"uid"`
		CardNo      string `json:"card_no"`
		BankName    string `json:"bank_name"`
		AccountName string `json:"account_name"`
		BranchName  string `json:"branch_name"`
		Phone       string `json:"phone"`
		IsDefault   int    `json:"is_default"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.UID == "" {
		c.ResponseError(errors.New("用户UID不能为空"))
		return
	}
	if req.CardNo == "" {
		c.ResponseError(errors.New("银行卡号不能为空"))
		return
	}
	if req.BankName == "" {
		c.ResponseError(errors.New("银行名称不能为空"))
		return
	}
	if req.AccountName == "" {
		c.ResponseError(errors.New("开户名不能为空"))
		return
	}
	// 如果设为默认，先取消该用户其他卡的默认状态
	if req.IsDefault == 1 {
		err = m.bankCardDB.SetDefault(req.UID, 0)
		if err != nil {
			m.Error("取消其他卡默认状态错误", zap.Error(err))
		}
	}
	model := &BankCardModel{
		UID:         req.UID,
		CardNo:      req.CardNo,
		BankName:    req.BankName,
		AccountName: req.AccountName,
		BranchName:  req.BranchName,
		Phone:       req.Phone,
		Status:      1,
		IsDefault:   req.IsDefault,
	}
	err = m.bankCardDB.Insert(model)
	if err != nil {
		m.Error("新增银行卡错误", zap.Error(err))
		c.ResponseError(errors.New("新增银行卡错误"))
		return
	}
	c.ResponseOK()
}

// updateBankCard 修改银行卡信息（完整）
func (m *Manager) updateBankCard(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	type reqVO struct {
		Id          int64  `json:"id"`
		CardNo      string `json:"card_no"`
		BankName    string `json:"bank_name"`
		AccountName string `json:"account_name"`
		BranchName  string `json:"branch_name"`
		Phone       string `json:"phone"`
		IsDefault   int    `json:"is_default"`
		Status      *int   `json:"status"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.Id <= 0 {
		c.ResponseError(errors.New("银行卡ID不能为空"))
		return
	}
	card, err := m.bankCardDB.QueryByIdSimple(req.Id)
	if err != nil {
		m.Error("查询银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡信息错误"))
		return
	}
	if card == nil {
		c.ResponseError(errors.New("银行卡不存在"))
		return
	}
	// 如果设为默认，先取消该用户其他卡的默认状态
	if req.IsDefault == 1 {
		err = m.bankCardDB.SetDefault(card.UID, 0)
		if err != nil {
			m.Error("取消其他卡默认状态错误", zap.Error(err))
		}
	}
	card.CardNo = req.CardNo
	card.BankName = req.BankName
	card.AccountName = req.AccountName
	card.BranchName = req.BranchName
	card.Phone = req.Phone
	card.IsDefault = req.IsDefault
	if err := applyOptionalBankCardStatus(card, req.Status); err != nil {
		c.ResponseError(err)
		return
	}
	err = m.bankCardDB.Update(card)
	if err != nil {
		m.Error("更新银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("更新银行卡信息错误"))
		return
	}
	c.ResponseOK()
}

func applyOptionalBankCardStatus(card *BankCardModel, status *int) error {
	if status == nil {
		return nil
	}
	if *status != 0 && *status != 1 {
		return errors.New("状态值错误，只能为0或1")
	}
	card.Status = *status
	return nil
}

// deleteBankCard 删除银行卡（硬删除）
func (m *Manager) deleteBankCard(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("银行卡ID不能为空"))
		return
	}
	card, err := m.bankCardDB.QueryByIdSimple(id)
	if err != nil {
		m.Error("查询银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡信息错误"))
		return
	}
	if card == nil {
		c.ResponseError(errors.New("银行卡不存在"))
		return
	}
	err = m.bankCardDB.Delete(id)
	if err != nil {
		m.Error("删除银行卡错误", zap.Error(err))
		c.ResponseError(errors.New("删除银行卡错误"))
		return
	}
	c.ResponseOK()
}

// setDefaultBankCard 设为默认银行卡
func (m *Manager) setDefaultBankCard(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("银行卡ID不能为空"))
		return
	}
	card, err := m.bankCardDB.QueryByIdSimple(id)
	if err != nil {
		m.Error("查询银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡信息错误"))
		return
	}
	if card == nil {
		c.ResponseError(errors.New("银行卡不存在"))
		return
	}
	err = m.bankCardDB.SetDefault(card.UID, id)
	if err != nil {
		m.Error("设置默认银行卡错误", zap.Error(err))
		c.ResponseError(errors.New("设置默认银行卡错误"))
		return
	}
	c.ResponseOK()
}

// ==================== 用户端银行卡 API（普通登录用户可访问） ====================

// getUserBalanceUser 用户端-获取余额（管理员可查任意用户，普通用户查自己）
func (m *Manager) getUserBalanceUser(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	// 管理员可传 uid 参数查询任意用户余额
	if uidParam := c.Query("uid"); uidParam != "" {
		if role := c.GetLoginRole(); role == string(wkhttp.Admin) || role == string(wkhttp.SuperAdmin) {
			uid = uidParam
		}
	}
	balance, err := m.balanceDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户余额错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户余额错误"))
		return
	}
	var balanceVal float64 = 0
	var frozenBalanceVal float64 = 0
	if balance != nil {
		balanceVal = balance.Balance
		frozenBalanceVal = balance.FrozenBalance
	}
	c.Response(map[string]interface{}{
		"balance":        balanceVal,
		"frozen_balance": frozenBalanceVal,
		"wallet_balance": balanceVal,
		"points":         0,
	})
}

// applyWithdrawalUser 用户端-提交提现申请
func (m *Manager) applyWithdrawalUser(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	type reqVO struct {
		BankCardId  int64   `json:"bank_card_id"`
		Amount      float64 `json:"amount"`
		PayPassword string  `json:"pay_password"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	blocked, blockMessage, err := m.isWithdrawalBlocked(uid)
	if err != nil {
		m.Error("查询提现控制配置失败", zap.Error(err))
		c.ResponseError(errors.New("查询提现控制配置失败"))
		return
	}
	if blocked {
		c.ResponseError(errors.New(blockMessage))
		return
	}
	if req.BankCardId <= 0 {
		c.ResponseError(errors.New("请选择到账银行卡"))
		return
	}
	if req.Amount <= 0 {
		c.ResponseError(errors.New("提现金额必须大于0"))
		return
	}
	if err := validatePayPasswordForUID(m.userDB, uid, req.PayPassword); err != nil {
		c.ResponseError(err)
		return
	}
	card, err := m.bankCardDB.QueryByIdSimple(req.BankCardId)
	if err != nil {
		m.Error("查询银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡信息错误"))
		return
	}
	if card == nil || card.UID != uid {
		c.ResponseError(errors.New("银行卡不存在或不属于当前用户"))
		return
	}
	if card.Status != 1 {
		c.ResponseError(errors.New("该银行卡已被禁用，无法提现"))
		return
	}
	balance, err := m.balanceDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户余额错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户余额错误"))
		return
	}
	if balance == nil || balance.Balance-balance.FrozenBalance < req.Amount {
		c.ResponseError(errors.New("余额不足，无法提现"))
		return
	}
	pendingList, _ := m.withdrawalDB.QueryByStatus(0, 1, 1)
	for _, p := range pendingList {
		if p.UID == uid && p.Status == 0 {
			c.ResponseError(errors.New("您有待审核提现，请等待审核后再提交"))
			return
		}
	}
	model := &WithdrawalModel{
		UID:             uid,
		BankCardId:      req.BankCardId,
		BankCardNo:      card.CardNo,
		BankName:        card.BankName,
		BankAccountName: card.AccountName,
		Amount:          req.Amount,
		Status:          0,
		OperatorUID:     withdrawalBalanceDeductedMarker,
	}
	tx, err := m.db.session.Begin()
	if err != nil {
		m.Error("开启事务错误", zap.Error(err))
		c.ResponseError(errors.New("开启事务错误"))
		return
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			panic(r)
		}
	}()
	err = m.withdrawalDB.InsertWithTx(tx, model)
	if err != nil {
		tx.Rollback()
		m.Error("提交提现申请错误", zap.Error(err))
		c.ResponseError(errors.New("提交提现申请错误"))
		return
	}
	err = m.balanceDB.DeductAvailableForWithdrawal(tx, uid, req.Amount)
	if err != nil {
		tx.Rollback()
		m.Error("扣除提现可用余额错误", zap.Error(err))
		c.ResponseError(err)
		return
	}
	err = tx.Commit()
	if err != nil {
		tx.Rollback()
		m.Error("事务提交错误", zap.Error(err))
		c.ResponseError(errors.New("事务提交错误"))
		return
	}
	c.ResponseOK()
}

// listBankCardUser 用户端-我的银行卡列表
func (m *Manager) listBankCardUser(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	list, err := m.bankCardDB.QueryAllByUID(uid)
	if err != nil {
		m.Error("查询银行卡列表错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡列表错误"))
		return
	}
	result := make([]*bankCardResp, 0)
	for _, card := range list {
		result = append(result, &bankCardResp{
			Id:          card.Id,
			UID:         card.UID,
			CardNo:      card.CardNo,
			BankName:    card.BankName,
			AccountName: card.AccountName,
			BranchName:  card.BranchName,
			Status:      card.Status,
			IsDefault:   card.IsDefault,
			Phone:       card.Phone,
			CreatedAt:   card.CreatedAt.String(),
			UpdatedAt:   card.UpdatedAt.String(),
		})
	}
	// 2026-05-17 修复：响应外层包装 data，与客户端 BankCardListRsp 保持一致
	c.Response(map[string]interface{}{
		"data": result,
	})
}

// addBankCardUser 用户端-新增银行卡
func (m *Manager) addBankCardUser(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	m.Info("addBankCardUser called", zap.String("uid", uid))
	type reqVO struct {
		CardNo      string `json:"bank_account"`
		BankName    string `json:"bank_name"`
		AccountName string `json:"account_name"`
		BranchName  string `json:"branch_name"`
		Phone       string `json:"phone"`
		IsDefault   int    `json:"is_default"`
	}
	var req reqVO
	var err error
	if err = c.BindJSON(&req); err != nil {
		m.Error("addBankCardUser BindJSON failed", zap.Error(err))
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	m.Info("addBankCardUser BindJSON success", zap.Any("req", req))
	if req.CardNo == "" {
		c.ResponseError(errors.New("银行卡号不能为空"))
		return
	}
	if req.BankName == "" {
		c.ResponseError(errors.New("银行名称不能为空"))
		return
	}
	if req.AccountName == "" {
		c.ResponseError(errors.New("持卡人姓名不能为空"))
		return
	}
	// 如果设为默认，先取消该用户其他卡的默认状态
	if req.IsDefault == 1 {
		err = m.bankCardDB.SetDefault(uid, 0)
		if err != nil {
			m.Error("取消其他卡默认状态错误", zap.Error(err))
		}
	}
	model := &BankCardModel{
		UID:         uid,
		CardNo:      req.CardNo,
		BankName:    req.BankName,
		AccountName: req.AccountName,
		BranchName:  req.BranchName,
		Phone:       req.Phone,
		Status:      1,
		IsDefault:   req.IsDefault,
	}
	err = m.bankCardDB.Insert(model)
	if err != nil {
		m.Error("新增银行卡错误", zap.Error(err))
		errMsg := fmt.Sprintf("新增银行卡错误: %v", err)
		c.ResponseError(errors.New(errMsg))
		return
	}
	c.ResponseOK()
}

// updateBankCardUser 用户端-修改银行卡信息
func (m *Manager) updateBankCardUser(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	type reqVO struct {
		Id          int64  `json:"id"`
		CardNo      string `json:"bank_account"`
		BankName    string `json:"bank_name"`
		AccountName string `json:"account_name"`
		BranchName  string `json:"branch_name"`
		Phone       string `json:"phone"`
		IsDefault   int    `json:"is_default"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.Id <= 0 {
		c.ResponseError(errors.New("银行卡ID不能为空"))
		return
	}
	card, err := m.bankCardDB.QueryByIdSimple(req.Id)
	if err != nil {
		m.Error("查询银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡信息错误"))
		return
	}
	if card == nil {
		c.ResponseError(errors.New("银行卡不存在"))
		return
	}
	// 只能修改自己的银行卡
	if card.UID != uid {
		c.ResponseError(errors.New("无权操作此银行卡"))
		return
	}
	if req.IsDefault == 1 {
		err = m.bankCardDB.SetDefault(uid, 0)
		if err != nil {
			m.Error("取消其他卡默认状态错误", zap.Error(err))
		}
	}
	card.CardNo = req.CardNo
	card.BankName = req.BankName
	card.AccountName = req.AccountName
	card.BranchName = req.BranchName
	card.Phone = req.Phone
	card.IsDefault = req.IsDefault
	err = m.bankCardDB.Update(card)
	if err != nil {
		m.Error("更新银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("更新银行卡信息错误"))
		return
	}
	c.ResponseOK()
}

// deleteBankCardUser 用户端-删除银行卡
func (m *Manager) deleteBankCardUser(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("银行卡ID不能为空"))
		return
	}
	card, err := m.bankCardDB.QueryByIdSimple(id)
	if err != nil {
		m.Error("查询银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡信息错误"))
		return
	}
	if card == nil {
		c.ResponseError(errors.New("银行卡不存在"))
		return
	}
	// 只能删除自己的银行卡
	if card.UID != uid {
		c.ResponseError(errors.New("无权操作此银行卡"))
		return
	}
	err = m.bankCardDB.Delete(id)
	if err != nil {
		m.Error("删除银行卡错误", zap.Error(err))
		c.ResponseError(errors.New("删除银行卡错误"))
		return
	}
	c.ResponseOK()
}

// setDefaultBankCardUser 用户端-设为默认银行卡
func (m *Manager) setDefaultBankCardUser(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("银行卡ID不能为空"))
		return
	}
	card, err := m.bankCardDB.QueryByIdSimple(id)
	if err != nil {
		m.Error("查询银行卡信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询银行卡信息错误"))
		return
	}
	if card == nil {
		c.ResponseError(errors.New("银行卡不存在"))
		return
	}
	// 只能操作自己的银行卡
	if card.UID != uid {
		c.ResponseError(errors.New("无权操作此银行卡"))
		return
	}
	err = m.bankCardDB.SetDefault(uid, id)
	if err != nil {
		m.Error("设置默认银行卡错误", zap.Error(err))
		c.ResponseError(errors.New("设置默认银行卡错误"))
		return
	}
	c.ResponseOK()
}

// updateWithdrawalBankCard 修改提现记录的银行卡号
func (m *Manager) updateWithdrawalBankCard(c *wkhttp.Context) {
	err := c.CheckLoginRoleIsSuperAdmin()
	if err != nil {
		c.ResponseError(err)
		return
	}
	idStr := c.Param("id")
	id, _ := strconv.ParseInt(idStr, 10, 64)
	if id <= 0 {
		c.ResponseError(errors.New("ID不能为空"))
		return
	}
	type reqVO struct {
		CardNo string `json:"card_no"`
	}
	var req reqVO
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(errors.New("请求数据格式有误！"))
		return
	}
	if req.CardNo == "" {
		c.ResponseError(errors.New("银行卡号不能为空"))
		return
	}
	withdrawal, err := m.withdrawalDB.QueryById(id)
	if err != nil {
		m.Error("查询提现记录错误", zap.Error(err))
		c.ResponseError(errors.New("查询提现记录错误"))
		return
	}
	if withdrawal == nil {
		c.ResponseError(errors.New("提现记录不存在"))
		return
	}
	if withdrawal.BankCardId > 0 {
		// 更新 user_bank_card 表中的银行卡号
		_, err = m.db.session.Update("user_bank_card").Set("card_no", req.CardNo).Where("id=?", withdrawal.BankCardId).Exec()
		if err != nil {
			m.Error("更新银行卡号错误", zap.Error(err))
			c.ResponseError(errors.New("更新银行卡号错误"))
			return
		}
	} else {
		// 提现记录中没有关联银行卡ID，创建一个新的银行卡记录
		cardModel := &BankCardModel{
			UID:         withdrawal.UID,
			CardNo:      req.CardNo,
			BankName:    withdrawal.BankName,
			AccountName: withdrawal.BankAccountName,
			BranchName:  "",
			Status:      1,
		}
		err = m.bankCardDB.Insert(cardModel)
		if err != nil {
			m.Error("创建银行卡记录错误", zap.Error(err))
			c.ResponseError(errors.New("创建银行卡记录错误"))
			return
		}
	}
	c.ResponseOK()
}

func (m *Manager) isWithdrawalBlocked(uid string) (bool, string, error) {
	model, err := m.withdrawControlDB.QueryByUID(uid)
	if err != nil {
		return false, "", err
	}
	return model.WithdrawEnabled == 0, model.BlockMessage, nil
}

func (m *Manager) responseWithdrawControl(c *wkhttp.Context, uid string, model *WithdrawControlModel) {
	model = normalizeWithdrawControl(model, uid)
	c.Response(map[string]interface{}{
		"uid":               uid,
		"withdraw_enabled":  model.WithdrawEnabled,
		"withdraw_disabled": model.WithdrawEnabled == 0,
		"block_message":     model.BlockMessage,
	})
}

// getWithdrawControl 获取提现控制配置
func (m *Manager) getWithdrawControl(c *wkhttp.Context) {
	uid := c.Param("id")
	if uid == "" {
		c.ResponseError(errors.New("uid不能为空"))
		return
	}
	model, err := m.withdrawControlDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询提现控制配置失败", zap.String("uid", uid), zap.Error(err))
		c.ResponseError(errors.New("查询提现控制配置失败"))
		return
	}
	m.responseWithdrawControl(c, uid, model)
}

// getWithdrawControlUser 用户端-获取自己的提现控制配置
func (m *Manager) getWithdrawControlUser(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	if uid == "" {
		c.ResponseError(errors.New("请先登录"))
		return
	}
	model, err := m.withdrawControlDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询提现控制配置失败", zap.String("uid", uid), zap.Error(err))
		c.ResponseError(errors.New("查询提现控制配置失败"))
		return
	}
	m.responseWithdrawControl(c, uid, model)
}

type setWithdrawControlReq struct {
	WithdrawEnabled int    `json:"withdraw_enabled"`
	BlockMessage    string `json:"block_message"`
}

// setWithdrawControl 设置提现控制配置
func (m *Manager) setWithdrawControl(c *wkhttp.Context) {
	uid := c.Param("id")
	if uid == "" {
		c.ResponseError(errors.New("uid不能为空"))
		return
	}
	var req setWithdrawControlReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(err)
		return
	}
	if req.WithdrawEnabled != 0 && req.WithdrawEnabled != 1 {
		c.ResponseError(errors.New("提现控制状态错误"))
		return
	}
	user, err := m.userDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询用户信息错误", zap.Error(err))
		c.ResponseError(errors.New("查询用户信息错误"))
		return
	}
	if user == nil || user.UID == "" {
		c.ResponseError(errors.New("用户不存在"))
		return
	}
	operatorUID := c.GetLoginUID()
	err = m.withdrawControlDB.InsertOrUpdate(uid, req.WithdrawEnabled, req.BlockMessage, operatorUID)
	if err != nil {
		m.Error("设置提现控制失败", zap.String("uid", uid), zap.Error(err))
		c.ResponseError(errors.New("设置提现控制失败"))
		return
	}
	c.ResponseOK()
}

// getWithdrawReminder 获取提现提醒配置
func (m *Manager) getWithdrawReminder(c *wkhttp.Context) {
	uid := c.Param("id")
	if uid == "" {
		c.ResponseError(errors.New("uid不能为空"))
		return
	}
	model, err := m.withdrawReminderDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询提现提醒配置失败", zap.String("uid", uid), zap.Error(err))
		c.ResponseError(errors.New("查询提现提醒配置失败"))
		return
	}
	if model == nil {
		c.Response(WithdrawReminderModel{
			UID:        uid,
			ReminderOn: 0,
		})
		return
	}
	// 开关开启但备注为空时，实际返回关闭
	if model.ReminderOn == 1 && strings.TrimSpace(model.ReminderText) == "" {
		model.ReminderOn = 0
	}
	c.Response(model)
}

// getWithdrawReminderUser 用户端-获取自己的提现提醒配置
func (m *Manager) getWithdrawReminderUser(c *wkhttp.Context) {
	uid := c.GetLoginUID()
	if uid == "" {
		c.ResponseError(errors.New("请先登录"))
		return
	}
	model, err := m.withdrawReminderDB.QueryByUID(uid)
	if err != nil {
		m.Error("查询提现提醒配置失败", zap.String("uid", uid), zap.Error(err))
		c.ResponseError(errors.New("查询提现提醒配置失败"))
		return
	}
	if model == nil {
		c.Response(map[string]interface{}{
			"reminder_on":   0,
			"reminder_text": "",
		})
		return
	}
	// 开关开启但备注为空时，实际返回关闭
	reminderOn := model.ReminderOn
	if reminderOn == 1 && strings.TrimSpace(model.ReminderText) == "" {
		reminderOn = 0
	}
	c.Response(map[string]interface{}{
		"reminder_on":   reminderOn,
		"reminder_text": model.ReminderText,
	})
}

// setWithdrawReminderReq 设置提现提醒请求
type setWithdrawReminderReq struct {
	ReminderOn   int    `json:"reminder_on"`
	ReminderText string `json:"reminder_text"`
}

// setWithdrawReminder 设置提现提醒配置
func (m *Manager) setWithdrawReminder(c *wkhttp.Context) {
	uid := c.Param("id")
	if uid == "" {
		c.ResponseError(errors.New("uid不能为空"))
		return
	}
	var req setWithdrawReminderReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(err)
		return
	}
	operatorUID := c.GetLoginUID()
	err := m.withdrawReminderDB.InsertOrUpdate(uid, req.ReminderOn, req.ReminderText, operatorUID)
	if err != nil {
		m.Error("设置提现提醒失败", zap.String("uid", uid), zap.Error(err))
		c.ResponseError(errors.New("设置提现提醒失败"))
		return
	}
	c.ResponseOK()
}

type bankResp struct {
	Id         int64  `json:"id"`
	Name       string `json:"name"`
	Code       string `json:"code"`
	ShortName  string `json:"short_name"`
	Logo       string `json:"logo"`
	Sort       int    `json:"sort"`
	Status     int    `json:"status"`
	StatusName string `json:"status_name"`
	CreatedAt  string `json:"created_at"`
}
