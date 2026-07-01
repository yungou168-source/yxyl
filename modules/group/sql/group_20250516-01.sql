-- +migrate Up

-- 群发言频率限制：每分钟发言次数限制（0表示不限制）
ALTER TABLE `group` ADD COLUMN send_limit_per_minute smallint not null DEFAULT 5 COMMENT '群发言频率限制：每分钟发言次数限制（0表示不限制）';

-- 成员发言频率限制（0表示使用群默认值）
ALTER TABLE `group_member` ADD COLUMN send_limit_per_minute smallint not null DEFAULT 0 COMMENT '成员发言频率限制（0表示使用群默认值）';
