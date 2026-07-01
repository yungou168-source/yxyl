
-- +migrate Up

-- App弹窗公告表
CREATE TABLE IF NOT EXISTS `app_popup` (
  `id` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `content` text NOT NULL COMMENT '弹窗内容（支持HTML）',
  `is_enabled` smallint NOT NULL DEFAULT 0 COMMENT '是否启用 0.禁用 1.启用',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='App弹窗公告表';

-- +migrate Down
