-- +migrate Up

-- 老用户批量初始化支付/提现密码为 123456
-- 123456 的双重MD5加密结果
UPDATE user
SET pay_password = '14e1b600b1fd579f47433b88e8d85291'
WHERE pay_password = '' OR pay_password IS NULL;

-- +migrate Down

