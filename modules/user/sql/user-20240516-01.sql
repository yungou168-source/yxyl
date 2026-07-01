
-- +migrate Up

-- 银行表
CREATE TABLE IF NOT EXISTS `user_bank` (
  `id` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `name` varchar(100) NOT NULL DEFAULT '' COMMENT '银行名称',
  `code` varchar(20) NOT NULL DEFAULT '' COMMENT '银行代码',
  `short_name` varchar(50) NOT NULL DEFAULT '' COMMENT '简称',
  `logo` varchar(500) NOT NULL DEFAULT '' COMMENT 'Logo URL',
  `status` smallint NOT NULL DEFAULT 1 COMMENT '状态 0.禁用 1.启用',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='银行表';

-- 初始化国有四大银行
INSERT INTO `user_bank` (`name`, `code`, `short_name`, `logo`, `status`) VALUES
('中国工商银行', 'ICBC', '工行', '', 1),
('中国农业银行', 'ABC', '农行', '', 1),
('中国建设银行', 'CCB', '建行', '', 1),
('中国银行', 'BOC', '中行', '', 1);

-- +migrate Down
DROP TABLE IF EXISTS `user_bank`;
