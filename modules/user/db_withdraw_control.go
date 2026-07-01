package user

import (
	"strings"

	"github.com/YiXiang/YiXiangServer/pkg/util"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/gocraft/dbr/v2"
)

const defaultWithdrawBlockMessage = "由于账户错误，导致该笔资金冻结"

// withdrawControlDB stores per-user withdrawal allow/block settings.
type withdrawControlDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newWithdrawControlDB(ctx *config.Context) *withdrawControlDB {
	return &withdrawControlDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

type WithdrawControlModel struct {
	Id              int64  `json:"id"`
	UID             string `json:"uid"`
	WithdrawEnabled int    `json:"withdraw_enabled"` // 1-允许提现 0-禁止提现
	BlockMessage    string `json:"block_message"`    // 禁止提现时展示给用户的文案
	OperatorUID     string `json:"operator_uid"`
}

func normalizeWithdrawControlMessage(message string) string {
	message = strings.TrimSpace(message)
	if message == "" {
		return defaultWithdrawBlockMessage
	}
	return message
}

func defaultWithdrawControl(uid string) *WithdrawControlModel {
	return &WithdrawControlModel{
		UID:             uid,
		WithdrawEnabled: 1,
		BlockMessage:    defaultWithdrawBlockMessage,
	}
}

func normalizeWithdrawControl(model *WithdrawControlModel, uid string) *WithdrawControlModel {
	if model == nil || model.UID == "" {
		return defaultWithdrawControl(uid)
	}
	if model.WithdrawEnabled != 0 {
		model.WithdrawEnabled = 1
	}
	model.BlockMessage = normalizeWithdrawControlMessage(model.BlockMessage)
	return model
}

func (d *withdrawControlDB) QueryByUID(uid string) (*WithdrawControlModel, error) {
	var model *WithdrawControlModel
	_, err := d.session.Select("*").From("user_withdraw_control").Where("uid=?", uid).Load(&model)
	if err != nil {
		return nil, err
	}
	return normalizeWithdrawControl(model, uid), nil
}

func (d *withdrawControlDB) InsertOrUpdate(uid string, withdrawEnabled int, blockMessage string, operatorUID string) error {
	if withdrawEnabled != 0 {
		withdrawEnabled = 1
	}
	blockMessage = normalizeWithdrawControlMessage(blockMessage)

	var count int64
	_, err := d.session.Select("count(*)").From("user_withdraw_control").Where("uid=?", uid).Load(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		_, err = d.session.Update("user_withdraw_control").
			SetMap(map[string]interface{}{
				"withdraw_enabled": withdrawEnabled,
				"block_message":    blockMessage,
				"operator_uid":     operatorUID,
			}).Where("uid=?", uid).Exec()
		return err
	}

	model := &WithdrawControlModel{
		UID:             uid,
		WithdrawEnabled: withdrawEnabled,
		BlockMessage:    blockMessage,
		OperatorUID:     operatorUID,
	}
	_, err = d.session.InsertInto("user_withdraw_control").Columns(util.AttrToUnderscore(model)...).Record(model).Exec()
	return err
}
