#!/usr/bin/env python3
import random
import hashlib
from datetime import datetime, timedelta

random.seed(42)

SURNAMES = ['张','王','李','刘','陈','杨','赵','黄','周','吴','徐','孙','胡','朱','高','林','何','郭','马','罗','梁','宋','郑','谢','韩','唐','冯','于','董','萧','程','曹','袁','邓','许','傅','沈','曾','彭','吕','苏','卢','蒋','蔡','贾','丁','魏','薛','叶','阎','余','潘','杜','戴','夏','钟','汪','田','任','姜','范','方','石','姚','谭','廖','邹','熊','金','陆','郝','孔','白','崔','康','毛','邱','秦','江','史','顾','侯','邵','孟','龙','万','段','漕','钱','汤','尹','黎','易','常','武','乔','贺','赖','龚','文']

GENDERS = ['男', '女']

BANKS = [
    ('中国工商银行', '622202'),
    ('中国建设银行', '621700'),
    ('中国农业银行', '622848'),
    ('中国银行', '621660'),
    ('交通银行', '622260'),
    ('招商银行', '622609'),
    ('浦发银行', '622521'),
    ('兴业银行', '622908'),
    ('民生银行', '622622'),
    ('平安银行', '622298'),
]

AMOUNTS = [
    ('216万', '2160000'),
]

def gen_name():
    s = random.choice(SURNAMES)
    rest_len = random.randint(1, 2)
    rest = ''.join(random.choice('伟敏静丽强磊洋勇艳军杰涛明秀英华芳兰桂英敏') for _ in range(rest_len))
    return s + rest

def card_tail():
    return ''.join(str(random.randint(0, 9)) for _ in range(4))

def gen_hash(n):
    return hashlib.md5(str(n).encode()).hexdigest()[:8]

today = datetime(2026, 5, 16)

sql_lines = []
sql_lines.append("-- 养老金每日提现模拟数据：6000条记录，覆盖未来30天，每天200条")
sql_lines.append("-- 生成时间: 2026-05-16")
sql_lines.append("DROP TABLE IF EXISTS `withdrawal_simulation`;")
sql_lines.append("")
sql_lines.append("CREATE TABLE `withdrawal_simulation` (")
sql_lines.append("  `id` bigint NOT NULL AUTO_INCREMENT,")
sql_lines.append("  `sim_date` date NOT NULL COMMENT '模拟日期（未来第N天）',")
sql_lines.append("  `record_index` int NOT NULL COMMENT '当天记录序号(0-199)',")
sql_lines.append("  `name` varchar(32) NOT NULL COMMENT '用户姓名',")
sql_lines.append("  `gender` varchar(8) NOT NULL COMMENT '性别',")
sql_lines.append("  `bank_name` varchar(64) NOT NULL COMMENT '银行名称',")
sql_lines.append("  `card_tail` varchar(8) NOT NULL COMMENT '卡号后4位',")
sql_lines.append("  `amount_text` varchar(32) NOT NULL COMMENT '到账金额文字',")
sql_lines.append("  `amount_value` bigint NOT NULL COMMENT '到账金额数值(分)',")
sql_lines.append("  `sim_timestamp` datetime NOT NULL COMMENT '模拟时间戳',")
sql_lines.append("  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,")
sql_lines.append("  PRIMARY KEY (`id`),")
sql_lines.append("  KEY `idx_sim_date` (`sim_date`),")
sql_lines.append("  KEY `idx_sim_timestamp` (`sim_timestamp`),")
sql_lines.append("  UNIQUE KEY `uk_date_index` (`sim_date`, `record_index`)")
sql_lines.append(") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='养老金每日提现模拟数据表';")
sql_lines.append("")
sql_lines.append("LOCK TABLES `withdrawal_simulation` WRITE;")
sql_lines.append("")

records = []
for day_offset in range(30):
    sim_date = today + timedelta(days=day_offset)
    date_str = sim_date.strftime('%Y-%m-%d')

    for idx in range(200):
        name = gen_name()
        gender = random.choice(GENDERS)
        bank_name, _ = bank_prefix = random.choice(BANKS)
        card_t = card_tail()
        amount_text, amount_val = random.choice(AMOUNTS)

        day_start = sim_date.replace(hour=8, minute=0, second=0)
        max_seconds = (16 - 8) * 3600
        offset_seconds = random.randint(0, max_seconds)
        minutes = random.randint(0, 59)
        ts = day_start + timedelta(seconds=offset_seconds, minutes=minutes)
        ts_str = ts.strftime('%Y-%m-%d %H:%M:%S')

        rec = (f"INSERT INTO `withdrawal_simulation` "
               f"(`sim_date`, `record_index`, `name`, `gender`, `bank_name`, "
               f"`card_tail`, `amount_text`, `amount_value`, `sim_timestamp`) VALUES "
               f"('{date_str}', {idx}, '{name}', '{gender}', '{bank_name}', "
               f"'{card_t}', '{amount_text}', {amount_val}, '{ts_str}');")
        records.append(rec)

for r in records:
    sql_lines.append(r)

sql_lines.append("")
sql_lines.append("UNLOCK TABLES;")

with open('/home/tangsengdaodao/TangSengDaoDaoServer-src/modules/withdrawalsim/sql/withdrawal_sim-20250516-01.sql', 'w', encoding='utf-8') as f:
    f.write('\n'.join(sql_lines))

print(f"Generated {len(records)} records")
