-- Migration: 用户提现提醒功能
-- Date: 2026-05-21
-- Desc: 新增用户提现提醒表，支持管理员为被拒绝过的用户设置再次提现前的文案提醒

CREATE TABLE IF NOT EXISTS `user_withdraw_reminder` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `uid` VARCHAR(64) NOT NULL COMMENT '用户UID',
    `reminder_on` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否开启提醒 0-关闭 1-开启',
    `reminder_text` TEXT COMMENT '提醒文案内容',
    `operator_uid` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '设置该提醒的管理员UID',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_uid` (`uid`),
    KEY `idx_reminder_on` (`reminder_on`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户提现提醒配置表';
