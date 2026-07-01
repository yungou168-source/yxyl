# 提现余额冻结逻辑重构实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 重构提现流程的余额冻结逻辑——申请提现不扣款，审核通过才真正扣款，审核拒绝则资金冻结占用。

**Architecture:** 后端修改3个函数（applyWithdrawalUser / passWithdrawal / rejectWithdrawal），前端修改1个文件（BillList.vm.ts）。改动均集中在已有函数内部，边界清晰。

**Tech Stack:** Go (TangSengDaoDaoServer), TypeScript/React (TangSengDaoDaoWeb)

---

## 文件改动总览

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `modules/user/api_manager.go` | 修改 | 3处：applyWithdrawalUser删除扣款、passWithdrawal增加扣款、rejectWithdrawal修参数符号 |
| `packages/tsdaodaobill/src/Bill/vm.ts` | 修改 | 1处：硬编码status改为动态映射 |

---

## Task 1: 修复 rejectWithdrawal 中的冻结方向 Bug

**Files:**
- Modify: `TangSengDaoDaoServer-src/modules/user/api_manager.go:2273-2280`

**Spec 覆盖:** 设计文档 §3.3 "rejectWithdrawal 改动"

---

- [ ] **Step 1: 确认当前错误代码**

读取 L2273-2280，确认注释为"解冻"且参数为`-withdrawal.Amount`。

- [ ] **Step 2: 修复参数符号和注释**

将 L2273-2280 原文：

```go
	// 解冻提现金额
	err = m.balanceDB.AdjustFrozenBalance(tx, withdrawal.UID, -withdrawal.Amount)
	if err != nil {
		tx.Rollback()
		m.Error("解冻用户余额错误", zap.Error(err))
		c.ResponseError(errors.New("解冻用户余额错误"))
		return
	}
```

改为：

```go
	// 冻结提现金额（审核拒绝后资金永久冻结占用）
	err = m.balanceDB.AdjustFrozenBalance(tx, withdrawal.UID, withdrawal.Amount)
	if err != nil {
		tx.Rollback()
		m.Error("冻结用户余额错误", zap.Error(err))
		c.ResponseError(errors.New("冻结用户余额错误"))
		return
	}
```

- [ ] **Step 3: 验证语法**

Run: `cd TangSengDaoDaoServer-src && go build ./modules/user/`
Expected: 编译成功，无错误

- [ ] **Step 4: Commit**

```bash
cd TangSengDaoDaoServer-src
git add modules/user/api_manager.go
git commit -m "fix: rejectWithdrawal 冻结方向修正为 +amount"
```

---

## Task 2: 修改 applyWithdrawalUser — 申请提现不扣款

**Files:**
- Modify: `TangSengDaoDaoServer-src/modules/user/api_manager.go:3135-3152`

**Spec 覆盖:** 设计文档 §3.1 "applyWithdrawalUser 改动"

---

- [ ] **Step 1: 确认当前代码**

读取 L3135-3152，确认存在以下代码块：

```go
	// 扣减用户余额（直接扣除，不冻结）
	err = m.balanceDB.AdjustBalance(tx, uid, -req.Amount, 2, "提现申请", operatorUID)
	if err != nil {
		tx.Rollback()
		m.Error("扣减余额错误", zap.Error(err))
		c.ResponseError(errors.New("系统错误，请稍后重试"))
		return
	}

	// 将新创建的提现记录ID回写到对应的资金明细记录
	// 查询刚才创建的 fund_log 记录（最新一条）并更新 withdrawal_id
	fundLogs, _ := m.fundLogDB.QueryByUIDWithTx(tx, uid, 1, 1)
	if len(fundLogs) > 0 {
		latestLog := fundLogs[0]
		if latestLog.Type == 2 && latestLog.WithdrawalId == 0 {
			m.fundLogDB.UpdateWithdrawalIdWithTx(tx, latestLog.Id, model.Id)
		}
	}
```

注意：由于不再扣款，fund_log 中不会自动生成记录（AdjustBalance 才写 fund_log），所以整个 fund_log 回写逻辑块也应删除。

- [ ] **Step 2: 删除扣款调用和 fund_log 回写逻辑**

将 L3135-3152 整块删除（从 `// 扣减用户余额` 到 fund_log 回写结束）。

同时将 L3104 事务注释从：

```go
	// 开启事务，同时创建提现记录并扣减余额
```

改为：

```go
	// 开启事务，创建提现记录（申请时不扣款，审核通过才真正扣款）
```

- [ ] **Step 3: 验证语法**

Run: `cd TangSengDaoDaoServer-src && go build ./modules/user/`
Expected: 编译成功

- [ ] **Step 4: Commit**

```bash
cd TangSengDaoDaoServer-src
git add modules/user/api_manager.go
git commit -m "refactor: applyWithdrawalUser 申请提现不再直接扣款"
```

---

## Task 3: 修改 passWithdrawal — 审核通过时真正扣款

**Files:**
- Modify: `TangSengDaoDaoServer-src/modules/user/api_manager.go:2193-2211`

**Spec 覆盖:** 设计文档 §3.2 "passWithdrawal 改动"

---

- [ ] **Step 1: 确认当前代码**

读取 L2193-2211，确认当前 passWithdrawal 只有状态更新和 commit，无余额操作。

当前代码（大致结构）：

```go
	// 更新提现状态为"已通过"
	err = m.withdrawalDB.UpdateStatusWithTx(tx, id, 1, "审核通过")
	if err != nil {
		tx.Rollback()
		// ...
	}

	err = tx.Commit()
```

- [ ] **Step 2: 在状态更新和 commit 之间增加扣款逻辑**

在 `err = tx.Commit()` 之前、状态更新之后，增加以下代码块：

```go
	// 解冻（如果之前有冻结则清除）
	err = m.balanceDB.AdjustFrozenBalance(tx, withdrawal.UID, -withdrawal.Amount)
	if err != nil {
		tx.Rollback()
		m.Error("解冻用户余额错误", zap.Error(err))
		c.ResponseError(errors.New("解冻用户余额错误"))
		return
	}

	// 真正扣减总余额（审核通过后扣款）
	operatorUID := c.GetLoginUID()
	err = m.balanceDB.AdjustBalance(tx, withdrawal.UID, -withdrawal.Amount, 2, "提现审核通过", operatorUID)
	if err != nil {
		tx.Rollback()
		m.Error("扣减用户余额错误", zap.Error(err))
		c.ResponseError(errors.New("扣减用户余额错误"))
		return
	}
```

同时将 L2177 的 `_ = operatorUID` 删除（因为现在 operatorUID 会被真正使用了）。

- [ ] **Step 3: 验证语法**

Run: `cd TangSengDaoDaoServer-src && go build ./modules/user/`
Expected: 编译成功

- [ ] **Step 4: Commit**

```bash
cd TangSengDaoDaoServer-src
git add modules/user/api_manager.go
git commit -m "feat: passWithdrawal 审核通过时真正扣减余额"
```

---

## Task 4: 修改前端 BillList.vm.ts — 状态动态映射

**Files:**
- Modify: `TangSengDaoDaoWeb-src/packages/tsdaodaobill/src/Bill/vm.ts:48`

**Spec 覆盖:** 设计文档 §4.1 "BillList.vm.ts 状态映射"

---

- [ ] **Step 1: 确认当前硬编码代码**

读取 vm.ts L43-51，确认 map 回调中 `status: "completed"` 所在行。

- [ ] **Step 2: 替换为动态映射**

将 `status: "completed"` 所在行：

```ts
                    status: "completed",
```

改为：

```ts
                    status: item.type === 2
                        ? (item.withdrawal_status === 0 ? "pending"
                           : item.withdrawal_status === 1 ? "completed"
                           : "rejected")
                        : "completed",
```

- [ ] **Step 3: 验证类型**

确认 `BillRecord` 接口中 `status` 类型包含 `"pending" | "completed" | "rejected"`（已定义，无需修改）。

- [ ] **Step 4: Commit**

```bash
cd TangSengDaoDaoWeb-src
git add packages/tsdaodaobill/src/Bill/vm.ts
git commit -m "fix: BillList 提现状态根据 withdrawal_status 动态映射"
```

---

## Task 5: 验证 — 整体编译

- [ ] **Step 1: 编译后端**

Run: `cd TangSengDaoDaoServer-src && go build ./modules/user/ && go build ./...`
Expected: 全部编译通过，无错误

- [ ] **Step 2: 编译前端**

Run: `cd TangSengDaoDaoWeb-src && npm run build 2>&1 | tail -20`
Expected: 编译通过，无 TS 类型错误

- [ ] **Step 3: 最终 commit（汇总所有改动）**

```bash
cd TangSengDaoDaoServer-src
git add -A
git commit -m "feat: 提现余额冻结逻辑重构 — 申请不扣款/审核通过扣款/审核拒绝冻结占用"
```

---

## 自检清单

1. **Spec 覆盖检查**：
   - §3.1 applyWithdrawalUser → Task 2 ✓（删除扣款调用和 fund_log 回写）
   - §3.2 passWithdrawal → Task 3 ✓（增加 AdjustFrozenBalance 和 AdjustBalance）
   - §3.3 rejectWithdrawal → Task 1 ✓（参数从 -amount 改为 +amount）
   - §4.1 vm.ts 状态映射 → Task 4 ✓（硬编码改为动态映射）
   - §4.2 BillList.tsx → 无需修改（已有支持）

2. **占位符扫描**：无 TBD/TODO，无"填充细节"类描述，每步均含实际代码。

3. **类型一致性**：
   - `withdrawal_status` 字段在后端 fundLogResp 中已定义（L2044），前端映射逻辑与其一致 ✓
   - `BillRecord.status` 类型包含全部三种状态 ✓
   - `AdjustBalance` 和 `AdjustFrozenBalance` 签名为已知 ✓
