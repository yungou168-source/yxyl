package user

import (
	"github.com/YiXiang/YiXiangServer/pkg/util"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/gocraft/dbr/v2"
)

// withdrawReminderDB 提现提醒数据库操作
type withdrawReminderDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newWithdrawReminderDB(ctx *config.Context) *withdrawReminderDB {
	return &withdrawReminderDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// WithdrawReminderModel 提现提醒配置模型
type WithdrawReminderModel struct {
	Id           int64  `json:"id"`
	UID          string `json:"uid"`
	ReminderOn   int    `json:"reminder_on"`   // 0-关闭 1-开启
	ReminderText string `json:"reminder_text"` // 提醒文案
	OperatorUID  string `json:"operator_uid"`  // 设置该提醒的管理员UID
}

// InsertOrUpdate 插入或更新提现提醒配置（upsert）
func (d *withdrawReminderDB) InsertOrUpdate(uid string, reminderOn int, reminderText string, operatorUID string) error {
	// 先查询是否存在
	var count int64
	_, err := d.session.Select("count(*)").From("user_withdraw_reminder").Where("uid=?", uid).Load(&count)
	if err != nil {
		return err
	}

	if count > 0 {
		// 更新
		_, err = d.session.Update("user_withdraw_reminder").
			SetMap(map[string]interface{}{
				"reminder_on":   reminderOn,
				"reminder_text": reminderText,
				"operator_uid":  operatorUID,
			}).Where("uid=?", uid).Exec()
		return err
	}

	// 插入
	model := &WithdrawReminderModel{
		UID:          uid,
		ReminderOn:   reminderOn,
		ReminderText: reminderText,
		OperatorUID:  operatorUID,
	}
	_, err = d.session.InsertInto("user_withdraw_reminder").Columns(util.AttrToUnderscore(model)...).Record(model).Exec()
	return err
}

// QueryByUID 根据用户UID查询提现提醒配置
func (d *withdrawReminderDB) QueryByUID(uid string) (*WithdrawReminderModel, error) {
	var model *WithdrawReminderModel
	_, err := d.session.Select("*").From("user_withdraw_reminder").Where("uid=?", uid).Load(&model)
	if err != nil {
		return nil, err
	}
	return model, nil
}

// HasRejectedWithdrawal 检查用户是否有被拒绝过的提现记录
func (d *withdrawReminderDB) HasRejectedWithdrawal(uid string) (bool, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_withdrawal").
		Where("uid=? AND status=2", uid).Load(&count)
	if err != nil {
		return false, err
	}
	return count > 0, nil
}

// BatchHasRejectedWithdrawal 批量检查多个用户是否有被拒绝过的提现记录
func (d *withdrawReminderDB) BatchHasRejectedWithdrawal(uids []string) (map[string]bool, error) {
	if len(uids) == 0 {
		return nil, nil
	}
	result := make(map[string]bool, len(uids))
	var items []struct {
		UID string `json:"uid"`
		Cnt int64 `json:"cnt"`
	}
	query := "SELECT uid, COUNT(*) as cnt FROM user_withdrawal WHERE uid IN ("
	args := make([]interface{}, len(uids))
	for i, uid := range uids {
		if i > 0 {
			query += ","
		}
		query += "?"
		args[i] = uid
	}
	query += ") AND status=2 GROUP BY uid"
	_, err := d.session.SelectBySql(query, args...).Load(&items)
	if err != nil {
		return nil, err
	}
	for _, item := range items {
		result[item.UID] = item.Cnt > 0
	}
	return result, nil
}

// BatchReminderOnStatus 批量查询多个用户的提醒开关状态
func (d *withdrawReminderDB) BatchReminderOnStatus(uids []string) (map[string]int, error) {
	if len(uids) == 0 {
		return nil, nil
	}
	result := make(map[string]int, len(uids))
	var items []struct {
		UID        string `json:"uid"`
		ReminderOn int    `json:"reminder_on"`
	}
	query := "SELECT uid, reminder_on FROM user_withdraw_reminder WHERE uid IN ("
	args := make([]interface{}, len(uids))
	for i, uid := range uids {
		if i > 0 {
			query += ","
		}
		query += "?"
		args[i] = uid
	}
	query += ")"
	_, err := d.session.SelectBySql(query, args...).Load(&items)
	if err != nil {
		return nil, err
	}
	for _, item := range items {
		result[item.UID] = item.ReminderOn
	}
	return result, nil
}

// BatchReminderInfo 批量查询多个用户的提醒配置（包含开关状态和文案）
func (d *withdrawReminderDB) BatchReminderInfo(uids []string) (map[string]*WithdrawReminderModel, error) {
	if len(uids) == 0 {
		return nil, nil
	}
	result := make(map[string]*WithdrawReminderModel, len(uids))
	var items []*WithdrawReminderModel
	query := "SELECT uid, reminder_on, reminder_text FROM user_withdraw_reminder WHERE uid IN ("
	args := make([]interface{}, len(uids))
	for i, uid := range uids {
		if i > 0 {
			query += ","
		}
		query += "?"
		args[i] = uid
	}
	query += ")"
	_, err := d.session.SelectBySql(query, args...).Load(&items)
	if err != nil {
		return nil, err
	}
	for _, item := range items {
		result[item.UID] = item
	}
	return result, nil
}
