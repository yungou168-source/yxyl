-- +migrate Up

-- 群公告表：存储公告文本、关联消息、置顶状态
CREATE TABLE IF NOT EXISTS `group_notice` (
  `id`           bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `group_no`     varchar(100) NOT NULL DEFAULT '' COMMENT '群编号',
  `notice`       varchar(400) NOT NULL DEFAULT '' COMMENT '公告文本',
  `message_id`   varchar(100) NOT NULL DEFAULT '' COMMENT '关联消息ID',
  `message_seq`  bigint unsigned NOT NULL DEFAULT 0 COMMENT '关联消息序列号',
  `pinned`       tinyint(1) NOT NULL DEFAULT 0 COMMENT '是否置顶：0-否，1-是',
  `operator_uid` varchar(40) NOT NULL DEFAULT '' COMMENT '操作者uid',
  `created_at`   timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`   timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE INDEX `idx_group_no` (`group_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='群公告表';

-- +migrate Down

DROP TABLE IF EXISTS `group_notice`;
