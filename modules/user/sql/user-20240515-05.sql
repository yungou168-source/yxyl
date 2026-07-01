
-- +migrate Up

-- 用户提现申请表
CREATE TABLE IF NOT EXISTS `user_withdrawal` (
  `id` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uid` varchar(40) NOT NULL DEFAULT '' COMMENT '用户UID',
  `bank_card_id` bigint NOT NULL DEFAULT 0 COMMENT '银行卡ID',
  `amount` decimal(10,2) NOT NULL DEFAULT 0.00 COMMENT '提现金额',
  `status` smallint NOT NULL DEFAULT 0 COMMENT '状态 0.待审核 1.已通过 2.已拒绝',
  `remark` varchar(255) NOT NULL DEFAULT '' COMMENT '备注/拒绝原因',
  `operator_uid` varchar(40) NOT NULL DEFAULT '' COMMENT '操作人UID',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_uid` (`uid`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户提现申请表';

-- 用户银行卡表
CREATE TABLE IF NOT EXISTS `user_bank_card` (
  `id` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uid` varchar(40) NOT NULL DEFAULT '' COMMENT '用户UID',
  `card_no` varchar(40) NOT NULL DEFAULT '' COMMENT '卡号',
  `bank_name` varchar(100) NOT NULL DEFAULT '' COMMENT '银行名称',
  `account_name` varchar(100) NOT NULL DEFAULT '' COMMENT '账户名',
  `branch_name` varchar(200) NOT NULL DEFAULT '' COMMENT '支行名称',
  `status` smallint NOT NULL DEFAULT 1 COMMENT '状态 0.禁用 1.启用',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_uid` (`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户银行卡表';

-- +migrate Down
