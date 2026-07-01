
-- +migrate Up

-- 用户IP白名单表
CREATE TABLE IF NOT EXISTS `user_ip_whitelist` (
  `id` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uid` varchar(40) NOT NULL DEFAULT '' COMMENT '用户UID',
  `ip_type` smallint NOT NULL DEFAULT 0 COMMENT 'IP类型 0.不限制 1.限制单个IP 2.限制IP段',
  `ip_start` varchar(40) NOT NULL DEFAULT '' COMMENT 'IP起始地址',
  `ip_end` varchar(40) NOT NULL DEFAULT '' COMMENT 'IP结束地址',
  `status` smallint NOT NULL DEFAULT 1 COMMENT '状态 0.禁用 1.启用',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_uid` (`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户IP白名单表';

-- +migrate Down
