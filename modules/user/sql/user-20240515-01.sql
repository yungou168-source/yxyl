
-- +migrate Up

-- 用户邀请码表
CREATE TABLE IF NOT EXISTS `user_invite_code` (
  `id` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uid` varchar(40) NOT NULL DEFAULT '' COMMENT '邀请人UID',
  `invite_code` varchar(40) NOT NULL DEFAULT '' COMMENT '邀请码',
  `status` smallint NOT NULL DEFAULT 1 COMMENT '状态 0.禁用 1.启用',
  `used_count` int NOT NULL DEFAULT 0 COMMENT '已使用次数',
  `max_count` int NOT NULL DEFAULT -1 COMMENT '最大使用次数 -1表示无限制',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_invite_code` (`invite_code`),
  KEY `idx_uid` (`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户邀请码表';

-- +migrate Down
