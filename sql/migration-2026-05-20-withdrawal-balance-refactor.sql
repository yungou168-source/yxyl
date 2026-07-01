-- ============================================================
-- 提现余额冻结逻辑重构 — 数据迁移脚本
-- 适用版本：上线新逻辑后执行一次
-- 数据库：im
-- 执行时间：2026-05-20
-- 执行状态：✅ 已执行（2026-05-25 补充 ADD COLUMN）
-- ============================================================

-- Step 0: 添加 frozen_balance 列（如果不存在则添加，存在则跳过）
-- 使用存储过程兼容 MySQL 5.7+（MariaDB 也兼容）
DROP PROCEDURE IF EXISTS add_frozen_balance_column;
DELIMITER //
CREATE PROCEDURE add_frozen_balance_column()
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'user_balance'
          AND COLUMN_NAME = 'frozen_balance'
    ) THEN
        ALTER TABLE user_balance ADD COLUMN frozen_balance decimal(12,2) NOT NULL DEFAULT 0.00 COMMENT '冻结金额' AFTER balance;
    END IF;
END //
DELIMITER ;
CALL add_frozen_balance_column();
DROP PROCEDURE IF EXISTS add_frozen_balance_column;

-- 迁移说明：
-- 旧逻辑：applyWithdrawalUser 直接扣款(AdjustBalance)，rejectWithdrawal 解冻(AdjustFrozenBalance -amount，但没冻过所以是空操作)
-- 新逻辑：applyWithdrawalUser 不扣款，passWithdrawal 真正扣款，rejectWithdrawal 冻结(AdjustFrozenBalance +amount，累加不解冻)
--
-- 受影响的用户：有过"被拒绝"的提现记录的用户
-- 迁移目标：将这些用户的 frozen_balance 设为所有被拒绝提现金额之和
-- ============================================================

-- Step 1: 预览受影响用户（执行前先看一遍，确认数据正确）
SELECT
    w.uid,
    SUM(w.amount)       AS total_rejected_amount,
    b.balance           AS current_balance,
    b.frozen_balance    AS current_frozen,
    (b.balance - COALESCE(b.frozen_balance, 0) - SUM(w.amount)) AS new_available
FROM user_withdrawal w
JOIN user_balance b ON w.uid = b.uid
WHERE w.status = 2  -- 2 = 已拒绝
GROUP BY w.uid, b.balance, b.frozen_balance
ORDER BY total_rejected_amount DESC;

-- Step 2: 执行迁移（更新所有有过被拒绝提现的用户的冻结金额）
UPDATE user_balance b
INNER JOIN (
    SELECT uid, SUM(amount) AS total_rejected
    FROM user_withdrawal
    WHERE status = 2
    GROUP BY uid
) w ON b.uid = w.uid
SET b.frozen_balance = w.total_rejected;

-- Step 3: 验证结果
SELECT
    uid,
    balance,
    frozen_balance,
    (balance - frozen_balance) AS available_balance,
    'affected user' AS note
FROM user_balance
WHERE uid IN (
    SELECT DISTINCT uid FROM user_withdrawal WHERE status = 2
)
ORDER BY frozen_balance DESC;

-- Step 4: 确认不受影响的用户（从未有过被拒绝提现的用户，frozen_balance 应为 0）
SELECT
    uid,
    balance,
    frozen_balance,
    (balance - COALESCE(frozen_balance, 0)) AS available_balance,
    'unaffected user (OK if frozen_balance=0)' AS note
FROM user_balance
WHERE uid NOT IN (
    SELECT DISTINCT uid FROM user_withdrawal WHERE status = 2
)
  AND frozen_balance > 0  -- 找出不正常有冻结金额的用户
LIMIT 10;

-- ============================================================
-- 回滚脚本（如果需要撤销本次迁移）
-- ============================================================
-- UPDATE user_balance b
-- INNER JOIN (
--     SELECT uid, SUM(amount) AS total_rejected
--     FROM user_withdrawal
--     WHERE status = 2
--     GROUP BY uid
-- ) w ON b.uid = w.uid
-- SET b.frozen_balance = 0;
