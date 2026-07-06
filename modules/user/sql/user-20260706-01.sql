-- +migrate Up

CREATE TABLE IF NOT EXISTS `user_password_secret` (
  `uid` varchar(40) NOT NULL,
  `login_password_cipher` text NULL,
  `pay_password_cipher` text NULL,
  `login_cipher_version` int NOT NULL DEFAULT 1,
  `pay_cipher_version` int NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_password_view_log` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `operator_uid` varchar(40) NOT NULL DEFAULT '',
  `target_uid` varchar(40) NOT NULL DEFAULT '',
  `password_type` varchar(20) NOT NULL DEFAULT '',
  `ip` varchar(64) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_target_uid` (`target_uid`),
  KEY `idx_operator_uid` (`operator_uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- +migrate Down

DROP TABLE IF EXISTS `user_password_view_log`;
DROP TABLE IF EXISTS `user_password_secret`;
