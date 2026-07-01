# 提现余额冻结逻辑重构设计方案

**文档版本**: v1.0
**创建时间**: 2026-05-20
**状态**: 已确认，待实施

---

## 一、需求概述

重构提现流程的余额冻结逻辑，实现"审核通过后真正扣款、审核拒绝后资金冻结占用"的核心业务逻辑。

### 核心原则

- 用户申请提现：**不冻结、不扣款**，仅创建提现记录
- 管理员审核**通过**：从总余额中真正扣减金额
- 管理员审核**拒绝**：将金额从可用余额转为冻结占用

---

## 二、资金状态流转表

| 阶段 | balance (总余额) | frozen_balance (冻结) | 可用余额 (balance-frozen) | 涉及函数 |
|------|----------------|---------------------|------------------------|---------|
| 初始状态 | 1000 | 0 | 1000 | balanceGet |
| 申请提现 | 1000 | 0 | 1000 | applyWithdrawalUser → 创建提现记录，无余额操作 |
| 审核中 | 1000 | 0 | 1000 | — |
| 审核通过 | 800 | 0 | 800 | passWithdrawal → AdjustBalance(-amount) |
| 审核拒绝 | 1000 | 200 | 800 | rejectWithdrawal → AdjustFrozenBalance(+amount) |

> 冻结(frozen_balance) 表示资金被永久锁定，用户不可使用，但仍在总余额中。

---

## 三、后端改动

### 3.1 applyWithdrawalUser（用户提交提现申请）

**文件**: `modules/user/api_manager.go` L3029

**改动**: 删除申请时直接扣减余额的逻辑，改为仅创建提现记录。

```go
// 申请提现时：只创建记录，不冻结不扣款
// 删除以下调用：
// err = m.balanceDB.AdjustBalance(tx, uid, -req.Amount, 2, "提现申请", operatorUID)
```

**原因**: 申请阶段资金仍在用户可用范围内，审核通过才真正扣款，审核拒绝则冻结占用。

### 3.2 passWithdrawal（管理员审核通过）

**文件**: `modules/user/api_manager.go` L2148

**改动**: 在事务内增加真正扣减余额的调用。

```go
// 更新提现状态为"已通过"
err = m.withdrawalDB.UpdateStatusWithTx(tx, id, 1, "审核通过")

// 解冻（如果之前有冻结则清除）
err = m.balanceDB.AdjustFrozenBalance(tx, withdrawal.UID, -withdrawal.Amount)

// 真正扣减总余额（新增）
err = m.balanceDB.AdjustBalance(tx, withdrawal.UID, -withdrawal.Amount, 2, "提现审核通过", operatorUID)
```

**事务保证**: 状态更新、解冻、扣款三个操作在同一事务内完成。

### 3.3 rejectWithdrawal（管理员审核拒绝）

**文件**: `modules/user/api_manager.go` L2214

**改动**: 无需修改。现有代码已正确执行 `AdjustFrozenBalance(tx, uid, +amount)`，将金额转为冻结占用。

```go
// 解冻提现金额（语义：转为永久冻结占用）
err = m.balanceDB.AdjustFrozenBalance(tx, withdrawal.UID, -withdrawal.Amount)
```

> 注：`AdjustFrozenBalance` 的语义为增减冻结金额。审核拒绝时传入 `+amount` 表示增加冻结，审核通过时传入 `-amount` 表示清除冻结。

---

## 四、前端改动

### 4.1 BillList.vm.ts — 状态映射

**文件**: `packages/tsdaodaobill/src/Bill/vm.ts` L48

**改动**: 将硬编码的 `status: "completed"` 改为根据后端 `withdrawal_status` 字段映射真实状态。

```ts
// 修改前
status: "completed",

// 修改后
status: item.type === 2
    ? (item.withdrawal_status === 0 ? "pending"
       : item.withdrawal_status === 1 ? "completed"
       : "rejected")
    : "completed",
```

**说明**:
- `type === 2` 表示提现类型
- `withdrawal_status`: 0=待审核, 1=已通过, 2=已拒绝
- 其他类型（充值等）默认映射为 `completed`

### 4.2 BillList.tsx — 状态展示

**文件**: `packages/tsdaodaobill/src/Bill/BillList.tsx`

`getStatusLabel` 和 `getStatusClass` 已支持 `pending`/`completed`/`rejected` 三种状态，无需修改。

---

## 五、数据层说明

### AdjustFrozenBalance 语义澄清

该函数对冻结金额做增量调整：
- `+amount` = 增加冻结（审核拒绝时使用）
- `-amount` = 减少冻结（审核通过时使用）

### AdjustBalance 语义澄清

该函数对总余额做增量调整：
- `+amount` = 增加余额（充值场景）
- `-amount` = 减少余额（提现审核通过时使用）

### 用户体验

- 申请提现后：可用余额不变，用户感知不到扣款
- 审核通过后：总余额减少，可用余额同步减少
- 审核拒绝后：总余额不变，但资金被冻结，可用余额减少

---

## 六、测试要点

1. 申请提现 200 元后，balance=1000，frozen=0，available=1000（无变化）
2. 审核通过后，balance=800，frozen=0，available=800
3. 审核拒绝后，balance=1000，frozen=200，available=800
4. 前端账单列表中，提现记录状态正确显示（pending/completed/rejected）
