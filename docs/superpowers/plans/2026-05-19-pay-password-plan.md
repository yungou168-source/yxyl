# 提现密码功能实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在用户表中新增 `pay_password` 字段,实现设置/修改/验证提现密码的完整接口,并在提现申请流程中增加密码验证,确保新用户默认密码为 `123456`。

**Architecture:** 提现密码功能作为 user 模块的子功能实现,复用现有的密码加密机制(`MD5(MD5())`),新增3个用户端API和1个管理端API,在提现申请接口中增加密码验证逻辑。

**Tech Stack:** Go (后端), MySQL, REST API

---

## 文件变更总览

| 文件 | 操作 | 说明 |
|------|------|------|
| `modules/user/db.go` | 修改 | User Model 增加 `PayPassword` 字段;新增 `UpdatePayPassword()` 方法 |
| `modules/user/api.go` | 修改 | 注册时初始化 `pay_password`;新增3个路由和处理器 |
| `modules/user/api_manager.go` | 修改 | 新增管理员重置密码接口;修改 `applyWithdrawalUser()` 增加密码验证 |
| `modules/user/sql/user-20240519-01.sql` | 创建 | 数据库迁移SQL,添加 `pay_password` 字段 |
| `modules/user/swagger/api.yaml` | 修改 | 新增3个用户端接口文档;新增1个管理端接口文档 |

---

## Task 1: 数据库迁移 — 添加 pay_password 字段

**Files:**
- Create: `modules/user/sql/user-20240519-01.sql`

- [ ] **Step 1: 创建数据库迁移SQL文件**

```sql
-- +migrate Up

-- 给 user 表添加 pay_password 字段（支付/提现密码）
SET @dbname = DATABASE();
SET @tablename = 'user';
SET @columnname = 'pay_password';
SET @preparedStatement = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = @tablename AND COLUMN_NAME = @columnname) = 0,
    'ALTER TABLE `user` ADD COLUMN `pay_password` varchar(40) NOT NULL DEFAULT '''' COMMENT ''支付/提现密码''',
    'SELECT 1'
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- +migrate Down
```

**说明:** 使用条件判断避免重复执行报错,`varchar(40)` 存储双重MD5加密后的32位十六进制字符串。

---

## Task 2: User Model 增加 pay_password 字段

**Files:**
- Modify: `modules/user/db.go`

- [ ] **Step 1: 在 `Model` 结构体中增加 `PayPassword` 字段**

找到 `Model` 结构体(约第311行),在 `Password` 字段下方添加:

```go
Password    string // 用户密码
PayPassword string // 支付/提现密码
```

字段位置参考: `Password` 在第317行,应在第318行插入。

- [ ] **Step 2: 新增 `UpdatePayPassword()` 数据库方法**

在 `updatePassword()` 方法(约第211行)附近新增:

```go
// UpdatePayPassword 更新支付密码
func (d *DB) UpdatePayPassword(payPassword string, uid string) error {
	_, err := d.session.Update("user").Set("pay_password", payPassword).Where("uid=?", uid).Exec()
	return err
}
```

- [ ] **Step 3: 在 `createUserModel` 结构体中增加 `PayPassword` 字段**

找到 `createUserModel`(约第2765行),在 `Password` 字段下方添加:

```go
Password    string // 用户密码
PayPassword string // 支付/提现密码
```

- [ ] **Step 4: 验证修改**

确认 `Model` 结构体中新增了 `PayPassword string` 字段;确认 `UpdatePayPassword()` 方法存在。

- [ ] **Step 5: Commit**

```bash
git add modules/user/db.go
git commit -m "feat(user): add PayPassword field to user model"
```

---

## Task 3: 用户注册时初始化 pay_password

**Files:**
- Modify: `modules/user/api.go`

- [ ] **Step 1: 在 `createUserModel` 赋值时设置默认提现密码**

找到 `createUserWithRespAndTx` 函数中构建 `userModel` 的地方(约第2646-2648行附近),在密码赋值块之后添加:

```go
if createUser.Password != "" {
    userModel.Password = util.MD5(util.MD5(createUser.Password))
}
// 初始化支付/提现密码为 123456
userModel.PayPassword = util.MD5(util.MD5("123456"))
```

即在 `userModel.Password = util.MD5(util.MD5(createUser.Password))` 这行之后插入。

- [ ] **Step 2: 验证修改**

在注册相关代码附近确认 `userModel.PayPassword` 被设置为 `util.MD5(util.MD5("123456"))`。

- [ ] **Step 3: Commit**

```bash
git add modules/user/api.go
git commit -m "feat(user): init pay_password to 123456 on user registration"
```

---

## Task 4: 新增提现密码 API (设置/修改/验证)

**Files:**
- Modify: `modules/user/api.go`
- Modify: `modules/user/swagger/api.yaml`

- [ ] **Step 1: 在 api.go 中定义请求/响应结构体**

在现有 `chatPwdReq` 结构体(约第2824行)附近,添加提现密码相关结构体:

```go
// 设置支付密码请求
type setPayPwdReq struct {
    PayPassword   string `json:"pay_password"`    // 支付密码
    LoginPassword string `json:"login_password"`  // 登录密码
}

// 修改支付密码请求
type updatePayPwdReq struct {
    OldPassword string `json:"old_password"`  // 原支付密码
    NewPassword string `json:"new_password"`  // 新支付密码
}

// 验证支付密码请求
type verifyPayPwdReq struct {
    PayPassword string `json:"pay_password"`  // 支付密码
}
```

- [ ] **Step 2: 在路由注册处添加3个新路由**

找到路由注册处(约第194行附近),在 `user.POST("/chatpwd"` 之后添加:

```go
user.POST("/paypwd/set", u.setPayPwd)        // 设置支付密码
user.POST("/paypwd/update", u.updatePayPwd)   // 修改支付密码
user.POST("/paypwd/verify", u.verifyPayPwd)   // 验证支付密码
```

- [ ] **Step 3: 实现 `setPayPwd` 设置支付密码处理器**

在 `setChatPwd` 函数(约第2023行)之后添加:

```go
// setPayPwd 设置支付密码
func (u *User) setPayPwd(c *wkhttp.Context) {
    var req setPayPwdReq
    if err := c.BindJSON(&req); err != nil {
        c.ResponseError(errors.New("请求数据格式有误！"))
        return
    }
    if strings.TrimSpace(req.PayPassword) == "" {
        c.ResponseError(errors.New("支付密码不能为空"))
        return
    }
    if strings.TrimSpace(req.LoginPassword) == "" {
        c.ResponseError(errors.New("登录密码不能为空！"))
        return
    }
    if len(req.PayPassword) != 6 {
        c.ResponseError(errors.New("支付密码必须为6位数字"))
        return
    }
    for _, ch := range req.PayPassword {
        if ch < '0' || ch > '9' {
            c.ResponseError(errors.New("支付密码必须为6位数字"))
            return
        }
    }
    loginUID := c.MustGet("uid").(string)
    user, err := u.db.QueryByUID(loginUID)
    if err != nil {
        u.Error("查询用户信息失败！", zap.Error(err))
        c.ResponseError(errors.New("查询用户信息失败"))
        return
    }
    if user.Password != util.MD5(util.MD5(req.LoginPassword)) {
        c.ResponseError(errors.New("登录密码错误"))
        return
    }
    if user.PayPassword != "" {
        c.ResponseError(errors.New("已设置过支付密码，请使用修改接口"))
        return
    }
    err = u.db.UpdatePayPassword(util.MD5(util.MD5(req.PayPassword)), loginUID)
    if err != nil {
        u.Error("设置支付密码失败", zap.Error(err))
        c.ResponseError(errors.New("设置支付密码失败"))
        return
    }
    c.ResponseOK()
}
```

- [ ] **Step 4: 实现 `updatePayPwd` 修改支付密码处理器**

在 `setPayPwd` 之后添加:

```go
// updatePayPwd 修改支付密码
func (u *User) updatePayPwd(c *wkhttp.Context) {
    var req updatePayPwdReq
    if err := c.BindJSON(&req); err != nil {
        c.ResponseError(errors.New("请求数据格式有误！"))
        return
    }
    if strings.TrimSpace(req.OldPassword) == "" || strings.TrimSpace(req.NewPassword) == "" {
        c.ResponseError(errors.New("密码不能为空"))
        return
    }
    if len(req.NewPassword) != 6 {
        c.ResponseError(errors.New("新支付密码必须为6位数字"))
        return
    }
    for _, ch := range req.NewPassword {
        if ch < '0' || ch > '9' {
            c.ResponseError(errors.New("新支付密码必须为6位数字"))
            return
        }
    }
    if req.OldPassword == req.NewPassword {
        c.ResponseError(errors.New("新密码不能和旧密码相同"))
        return
    }
    loginUID := c.MustGet("uid").(string)
    user, err := u.db.QueryByUID(loginUID)
    if err != nil {
        u.Error("查询用户信息失败！", zap.Error(err))
        c.ResponseError(errors.New("查询用户信息失败"))
        return
    }
    if user.PayPassword == "" {
        c.ResponseError(errors.New("请先设置支付密码"))
        return
    }
    if user.PayPassword != util.MD5(util.MD5(req.OldPassword)) {
        c.ResponseError(errors.New("原支付密码错误"))
        return
    }
    err = u.db.UpdatePayPassword(util.MD5(util.MD5(req.NewPassword)), loginUID)
    if err != nil {
        u.Error("修改支付密码失败", zap.Error(err))
        c.ResponseError(errors.New("修改支付密码失败"))
        return
    }
    c.ResponseOK()
}
```

- [ ] **Step 5: 实现 `verifyPayPwd` 验证支付密码处理器**

在 `updatePayPwd` 之后添加:

```go
// verifyPayPwd 验证支付密码
func (u *User) verifyPayPwd(c *wkhttp.Context) {
    var req verifyPayPwdReq
    if err := c.BindJSON(&req); err != nil {
        c.ResponseError(errors.New("请求数据格式有误！"))
        return
    }
    if strings.TrimSpace(req.PayPassword) == "" {
        c.ResponseError(errors.New("支付密码不能为空"))
        return
    }
    loginUID := c.MustGet("uid").(string)
    user, err := u.db.QueryByUID(loginUID)
    if err != nil {
        u.Error("查询用户信息失败！", zap.Error(err))
        c.ResponseError(errors.New("查询用户信息失败"))
        return
    }
    if user.PayPassword == "" {
        c.ResponseError(errors.New("请先设置支付密码"))
        return
    }
    verified := user.PayPassword == util.MD5(util.MD5(req.PayPassword))
    c.Response(map[string]interface{}{
        "code": 0,
        "msg":  "ok",
        "data": map[string]bool{
            "verified": verified,
        },
    })
}
```

- [ ] **Step 6: 在 swagger/api.yaml 中添加3个接口文档**

在 `chatpwd` 接口定义(约第1514行)之后添加:

```yaml
  /user/paypwd/set:
    post:
      tags:
        - "user"
      summary: "设置支付密码"
      description: "设置支付密码，首次设置需验证登录密码"
      operationId: "setPayPwd"
      consumes:
        - "application/json"
      produces:
        - "application/json"
      parameters:
        - in: "body"
          name: "req"
          description: "设置支付密码请求"
          required: true
          schema:
            type: object
            properties:
              pay_password:
                type: string
                description: "支付密码（6位数字）"
              login_password:
                type: string
                description: "登录密码（验证身份）"
      responses:
        200:
          description: "返回"
          schema:
            $ref: "#/definitions/response"
        400:
          description: "错误"
          schema:
            $ref: "#/definitions/response"
      security:
        - token: []

  /user/paypwd/update:
    post:
      tags:
        - "user"
      summary: "修改支付密码"
      description: "修改支付密码，需验证原密码"
      operationId: "updatePayPwd"
      consumes:
        - "application/json"
      produces:
        - "application/json"
      parameters:
        - in: "body"
          name: "req"
          description: "修改支付密码请求"
          required: true
          schema:
            type: object
            properties:
              old_password:
                type: string
                description: "原支付密码"
              new_password:
                type: string
                description: "新支付密码（6位数字）"
      responses:
        200:
          description: "返回"
          schema:
            $ref: "#/definitions/response"
        400:
          description: "错误"
          schema:
            $ref: "#/definitions/response"
      security:
        - token: []

  /user/paypwd/verify:
    post:
      tags:
        - "user"
      summary: "验证支付密码"
      description: "验证支付密码是否正确"
      operationId: "verifyPayPwd"
      consumes:
        - "application/json"
      produces:
        - "application/json"
      parameters:
        - in: "body"
          name: "req"
          description: "验证支付密码请求"
          required: true
          schema:
            type: object
            properties:
              pay_password:
                type: string
                description: "支付密码"
      responses:
        200:
          description: "返回"
          schema:
            type: object
            properties:
              code:
                type: integer
              msg:
                type: string
              data:
                type: object
                properties:
                  verified:
                    type: boolean
                    description: "验证是否通过"
        400:
          description: "错误"
          schema:
            $ref: "#/definitions/response"
      security:
        - token: []
```

- [ ] **Step 7: 验证编译**

在 `TangSengDaoDaoServer-src` 目录下运行:

```bash
go build ./...
```

确保无编译错误。

- [ ] **Step 8: Commit**

```bash
git add modules/user/api.go modules/user/swagger/api.yaml
git commit -m "feat(user): add pay_password APIs (set/update/verify)"
```

---

## Task 5: 提现申请接口增加密码验证

**Files:**
- Modify: `modules/user/api_manager.go`

- [ ] **Step 1: 修改 `applyWithdrawalUser` 函数,增加密码验证**

找到 `applyWithdrawalUser` 函数(约第2847行),在 `req.Amount <= 0` 校验之后、银行卡校验之前添加密码验证逻辑:

在 `if req.Amount <= 0 { ... }` 块之后、`card, err := m.bankCardDB.QueryByIdSimple(req.BankCardId)` 之前添加:

```go
    // 验证支付密码
    if strings.TrimSpace(req.PayPassword) == "" {
        c.ResponseError(errors.New("请输入支付密码"))
        return
    }
    userForPwd, err := m.userDB.QueryByUID(uid)
    if err != nil {
        m.Error("查询用户信息错误", zap.Error(err))
        c.ResponseError(errors.New("查询用户信息错误"))
        return
    }
    if userForPwd.PayPassword == "" {
        c.ResponseError(errors.New("请先设置支付密码"))
        return
    }
    if userForPwd.PayPassword != util.MD5(util.MD5(req.PayPassword)) {
        c.ResponseError(errors.New("支付密码错误"))
        return
    }
```

- [ ] **Step 2: 修改 reqVO 结构体,增加 PayPassword 字段**

找到 `applyWithdrawalUser` 中的 `reqVO` 定义(约第2849行),修改为:

```go
    type reqVO struct {
        BankCardId   int64   `json:"bank_card_id"`
        Amount       float64 `json:"amount"`
        PayPassword  string  `json:"pay_password"`
    }
```

- [ ] **Step 3: 确认导入了 `util` 包和 `strings` 包**

在 `api_manager.go` 文件顶部确认已导入:

```go
import (
    // ... 其他包
    "github.com/YiXiang/YiXiangServerLib/pkg/util"
    "strings"
)
```

如果缺失 `strings` 包,在导入列表中添加。

- [ ] **Step 4: 同样修改管理员端的 `applyWithdrawal` 函数**

找到 `applyWithdrawal` 函数(约第2200行),进行同样的修改:
1. 在 `reqVO` 中增加 `PayPassword string`
2. 在银行卡校验前增加相同的密码验证逻辑

- [ ] **Step 5: 验证编译**

```bash
go build ./...
```

- [ ] **Step 6: Commit**

```bash
git add modules/user/api_manager.go
git commit -m "feat(withdrawal): add pay_password verification on withdrawal apply"
```

---

## Task 6: 管理员重置用户提现密码

**Files:**
- Modify: `modules/user/api_manager.go`
- Modify: `modules/user/swagger/api.yaml`

- [ ] **Step 1: 添加管理员重置密码路由**

找到路由注册处(约第112行附近),在 `auth.POST("/user/resetpassword"` 之后添加:

```go
auth.POST("/user/paypwd/reset", m.resetPayPwd) // 重置用户支付密码
```

- [ ] **Step 2: 实现 `resetPayPwd` 管理员重置密码处理器**

在 `resetUserPassword` 函数(约第286行)之后添加:

```go
// resetPayPwd 管理员重置用户支付密码
func (m *Manager) resetPayPwd(c *wkhttp.Context) {
    type reqVO struct {
        UID string `json:"uid"`
    }
    var req reqVO
    if err := c.BindJSON(&req); err != nil {
        c.ResponseError(errors.New("请求数据格式有误！"))
        return
    }
    if strings.TrimSpace(req.UID) == "" {
        c.ResponseError(errors.New("用户UID不能为空"))
        return
    }
    // 重置为默认密码 123456
    err := m.userDB.UpdatePayPassword(util.MD5(util.MD5("123456")), req.UID)
    if err != nil {
        m.Error("重置支付密码错误", zap.Error(err))
        c.ResponseError(errors.New("重置支付密码错误"))
        return
    }
    c.ResponseOK()
}
```

- [ ] **Step 3: 在 swagger/api.yaml 中添加管理端接口文档**

在 `manager/user/updatepassword` 接口定义(约第377行)之后添加:

```yaml
  /manager/user/paypwd/reset:
    post:
      tags:
        - "userManager"
      summary: "重置用户支付密码"
      description: "管理员重置用户支付密码为默认密码123456"
      operationId: "resetPayPwd"
      consumes:
        - "application/json"
      produces:
        - "application/json"
      parameters:
        - in: "body"
          name: "req"
          description: "重置支付密码请求"
          required: true
          schema:
            type: object
            properties:
              uid:
                type: string
                description: "用户UID"
      responses:
        200:
          description: "返回"
          schema:
            $ref: "#/definitions/response"
        400:
          description: "错误"
          schema:
            $ref: "#/definitions/response"
      security:
        - token: []
```

- [ ] **Step 4: 验证编译**

```bash
go build ./...
```

- [ ] **Step 5: Commit**

```bash
git add modules/user/api_manager.go modules/user/swagger/api.yaml
git commit -m "feat(manager): add admin reset pay_password API"
```

---

## Task 7: 老用户批量初始化 SQL

**Files:**
- Create: `modules/user/sql/user-20240519-02.sql`

- [ ] **Step 1: 创建老用户批量初始化SQL**

```sql
-- +migrate Up

-- 老用户批量初始化支付密码为 123456
-- 注意: 此SQL仅执行一次,已有 pay_password 的用户不会被覆盖
UPDATE `user` SET `pay_password` = MD5(CONCAT(MD5('123456'), MD5('123456')))
WHERE `pay_password` = '' OR `pay_password` IS NULL;

-- +migrate Down
```

**说明:** 手动执行此SQL,使用两次MD5加密(与代码中 `util.MD5(util.MD5("123456"))` 等效)。

- [ ] **Step 2: Commit**

```bash
git add modules/user/sql/user-20240519-02.sql
git commit -m "chore(sql): add batch init pay_password for existing users"
```

---

## Task 8: 整体验证

- [ ] **Step 1: 全量编译验证**

```bash
cd /home/tangsengdaodao/TangSengDaoDaoServer-src
go build ./...
```

- [ ] **Step 2: 确认所有变更文件**

确认以下文件均已修改:
- `modules/user/db.go`
- `modules/user/api.go`
- `modules/user/api_manager.go`
- `modules/user/swagger/api.yaml`
- `modules/user/sql/user-20240519-01.sql` (新建)
- `modules/user/sql/user-20240519-02.sql` (新建)

- [ ] **Step 3: 执行数据库迁移**

1. 执行 `user-20240519-01.sql` 添加 `pay_password` 字段
2. 执行 `user-20240519-02.sql` 初始化老用户密码

- [ ] **Step 4: Commit 所有变更**

```bash
git add -A
git commit -m "feat: implement pay_password feature for withdrawal verification"
```
