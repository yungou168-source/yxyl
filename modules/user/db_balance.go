package user

import (
	"errors"
	"math"

	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/db"
	"github.com/YiXiang/YiXiangServerLib/pkg/util"
	"github.com/gocraft/dbr/v2"
)

func normalizeMoney(amount float64) float64 {
	return math.Round(amount*100) / 100
}

// balanceDB 用户余额DB操作
type balanceDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newBalanceDB(ctx *config.Context) *balanceDB {
	return &balanceDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// QueryByUID 查询用户余额
func (d *balanceDB) QueryByUID(uid string) (*BalanceModel, error) {
	var model *BalanceModel
	_, err := d.session.Select("*").From("user_balance").Where("uid=?", uid).Load(&model)
	if model != nil {
		model.Balance = normalizeMoney(model.Balance)
		model.FrozenBalance = normalizeMoney(model.FrozenBalance)
	}
	return model, err
}

// InsertOrUpdate 插入或更新余额
func (d *balanceDB) InsertOrUpdate(m *BalanceModel) error {
	var existing *BalanceModel
	_, err := d.session.Select("*").From("user_balance").Where("uid=?", m.UID).Load(&existing)
	if err != nil {
		return err
	}
	if existing != nil && existing.UID != "" {
		_, err = d.session.Update("user_balance").SetMap(map[string]interface{}{
			"balance": normalizeMoney(m.Balance),
		}).Where("uid=?", m.UID).Exec()
	} else {
		m.Balance = normalizeMoney(m.Balance)
		m.FrozenBalance = normalizeMoney(m.FrozenBalance)
		_, err = d.session.InsertInto("user_balance").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	}
	return err
}

// UpdateBalance 更新余额（直接设置）
func (d *balanceDB) UpdateBalance(uid string, balance float64) error {
	balance = normalizeMoney(balance)
	var existing *BalanceModel
	_, err := d.session.Select("*").From("user_balance").Where("uid=?", uid).Load(&existing)
	if err != nil {
		return err
	}
	if existing != nil && existing.UID != "" {
		_, err = d.session.Update("user_balance").Set("balance", balance).Where("uid=?", uid).Exec()
	} else {
		_, err = d.session.InsertInto("user_balance").Columns("uid", "balance").Values(uid, balance).Exec()
	}
	return err
}

// AdjustBalance 调整余额（增加或减少）
func (d *balanceDB) AdjustBalance(tx *dbr.Tx, uid string, amount float64, typ int, remark string, operatorUID string) error {
	amount = normalizeMoney(amount)
	var existing *BalanceModel
	var queryErr error
	if tx != nil {
		var m *BalanceModel
		_, queryErr = tx.Select("*").From("user_balance").Where("uid=?", uid).Load(&m)
		if queryErr == nil && m != nil && m.UID != "" {
			existing = m
		}
	} else {
		var m *BalanceModel
		_, queryErr = d.session.Select("*").From("user_balance").Where("uid=?", uid).Load(&m)
		if queryErr == nil && m != nil && m.UID != "" {
			existing = m
		}
	}

	newBalance := amount
	if existing != nil {
		newBalance = normalizeMoney(existing.Balance + amount)
	}
	if newBalance < 0 {
		newBalance = 0
	}

	logModel := &FundLogModel{
		UID:           uid,
		Type:          typ,
		Amount:        amount,
		Balance:       newBalance,
		FrozenBalance: 0,
		Remark:        remark,
		OperatorUID:   operatorUID,
	}
	if existing != nil {
		logModel.FrozenBalance = existing.FrozenBalance
	}

	if tx != nil {
		_, err := tx.Update("user_balance").Set("balance", newBalance).Where("uid=?", uid).Exec()
		if err != nil {
			return err
		}
		_, err = tx.InsertInto("user_fund_log").Columns(util.AttrToUnderscore(logModel)...).Record(logModel).Exec()
		return err
	}

	// 开启事务
	session := d.session
	sesstx, err := session.Begin()
	if err != nil {
		return err
	}
	defer func() {
		if err := recover(); err != nil {
			sesstx.Rollback()
			panic(err)
		}
	}()

	var existBalance *BalanceModel
	_, err = sesstx.Select("*").From("user_balance").Where("uid=?", uid).Load(&existBalance)
	if err != nil {
		sesstx.Rollback()
		return err
	}

	if existBalance != nil && existBalance.UID != "" {
		_, err = sesstx.Update("user_balance").Set("balance", newBalance).Where("uid=?", uid).Exec()
	} else {
		_, err = sesstx.InsertInto("user_balance").Columns("uid", "balance").Values(uid, newBalance).Exec()
	}
	if err != nil {
		sesstx.Rollback()
		return err
	}

	_, err = sesstx.InsertInto("user_fund_log").Columns(util.AttrToUnderscore(logModel)...).Record(logModel).Exec()
	if err != nil {
		sesstx.Rollback()
		return err
	}

	return sesstx.Commit()
}

// DeductAvailableForWithdrawal reduces total balance when a withdrawal is submitted.
// It does not create a fund log because user bills already show the withdrawal row.
func (d *balanceDB) DeductAvailableForWithdrawal(tx *dbr.Tx, uid string, amount float64) error {
	amount = normalizeMoney(amount)
	if amount <= 0 {
		return errors.New("提现金额必须大于0")
	}
	var existing *BalanceModel
	_, err := tx.Select("*").From("user_balance").Where("uid=?", uid).Load(&existing)
	if err != nil {
		return err
	}
	if existing == nil || existing.UID == "" {
		return errors.New("账户不存在")
	}
	availableBalance := normalizeMoney(existing.Balance - existing.FrozenBalance)
	if availableBalance < amount {
		return errors.New("余额不足，无法提现")
	}
	newBalance := normalizeMoney(existing.Balance - amount)
	_, err = tx.Update("user_balance").Set("balance", newBalance).Where("uid=?", uid).Exec()
	return err
}

// MoveRejectedWithdrawalToFrozen restores a rejected withdrawal into total balance
// and increases frozen balance, so available balance stays reduced.
func (d *balanceDB) MoveRejectedWithdrawalToFrozen(tx *dbr.Tx, uid string, amount float64) error {
	amount = normalizeMoney(amount)
	if amount <= 0 {
		return errors.New("提现金额必须大于0")
	}
	var existing *BalanceModel
	_, err := tx.Select("*").From("user_balance").Where("uid=?", uid).Load(&existing)
	if err != nil {
		return err
	}
	if existing == nil || existing.UID == "" {
		return errors.New("账户不存在")
	}
	newBalance := normalizeMoney(existing.Balance + amount)
	newFrozenBalance := normalizeMoney(existing.FrozenBalance + amount)
	_, err = tx.Update("user_balance").
		Set("balance", newBalance).
		Set("frozen_balance", newFrozenBalance).
		Where("uid=?", uid).
		Exec()
	return err
}

// AdjustFrozenBalance 调整冻结金额（增加或减少，amount 为正数增加冻结，为负数清除冻结）
func (d *balanceDB) AdjustFrozenBalance(tx *dbr.Tx, uid string, amount float64) error {
	amount = normalizeMoney(amount)
	var existing *BalanceModel
	var queryErr error
	if tx != nil {
		var m *BalanceModel
		_, queryErr = tx.Select("*").From("user_balance").Where("uid=?", uid).Load(&m)
		if queryErr == nil && m != nil && m.UID != "" {
			existing = m
		}
	} else {
		var m *BalanceModel
		_, queryErr = d.session.Select("*").From("user_balance").Where("uid=?", uid).Load(&m)
		if queryErr == nil && m != nil && m.UID != "" {
			existing = m
		}
	}

	newFrozenBalance := amount
	if existing != nil {
		newFrozenBalance = normalizeMoney(existing.FrozenBalance + amount)
	}
	if newFrozenBalance < 0 {
		newFrozenBalance = 0
	}

	var err error
	if existing != nil && existing.UID != "" {
		if tx != nil {
			_, err = tx.Update("user_balance").Set("frozen_balance", newFrozenBalance).Where("uid=?", uid).Exec()
		} else {
			_, err = d.session.Update("user_balance").Set("frozen_balance", newFrozenBalance).Where("uid=?", uid).Exec()
		}
	} else {
		if tx != nil {
			_, err = tx.InsertInto("user_balance").Columns("uid", "balance", "frozen_balance").Values(uid, 0, newFrozenBalance).Exec()
		} else {
			_, err = d.session.InsertInto("user_balance").Columns("uid", "balance", "frozen_balance").Values(uid, 0, newFrozenBalance).Exec()
		}
	}
	return err
}

// FreezeBalance moves available balance into frozen balance and records a fund log.
func (d *balanceDB) FreezeBalance(uid string, amount float64, remark string, operatorUID string) error {
	amount = normalizeMoney(amount)
	if amount <= 0 {
		return errors.New("冻结金额必须大于0")
	}

	session := d.session
	sesstx, err := session.Begin()
	if err != nil {
		return err
	}
	defer func() {
		if r := recover(); r != nil {
			sesstx.Rollback()
			panic(r)
		}
	}()

	var existBalance *BalanceModel
	_, err = sesstx.Select("*").From("user_balance").Where("uid=?", uid).Load(&existBalance)
	if err != nil {
		sesstx.Rollback()
		return err
	}
	if existBalance == nil || existBalance.UID == "" {
		sesstx.Rollback()
		return errors.New("账户不存在")
	}
	availableBalance := normalizeMoney(existBalance.Balance - existBalance.FrozenBalance)
	if availableBalance < amount {
		sesstx.Rollback()
		return errors.New("可用余额不足，无法冻结")
	}

	newFrozenBalance := normalizeMoney(existBalance.FrozenBalance + amount)
	_, err = sesstx.Update("user_balance").
		Set("frozen_balance", newFrozenBalance).
		Where("uid=?", uid).
		Exec()
	if err != nil {
		sesstx.Rollback()
		return err
	}

	logModel := &FundLogModel{
		UID:           uid,
		Type:          5,
		Amount:        amount,
		Balance:       existBalance.Balance,
		FrozenBalance: newFrozenBalance,
		Remark:        remark,
		OperatorUID:   operatorUID,
	}
	_, err = sesstx.InsertInto("user_fund_log").Columns(util.AttrToUnderscore(logModel)...).Record(logModel).Exec()
	if err != nil {
		sesstx.Rollback()
		return err
	}

	return sesstx.Commit()
}

// UnfreezeBalance moves frozen balance back to available balance and records a manager-only fund log.
func (d *balanceDB) UnfreezeBalance(uid string, amount float64, remark string, operatorUID string) error {
	amount = normalizeMoney(amount)
	if amount <= 0 {
		return errors.New("解冻金额必须大于0")
	}

	session := d.session
	sesstx, err := session.Begin()
	if err != nil {
		return err
	}
	defer func() {
		if r := recover(); r != nil {
			sesstx.Rollback()
			panic(r)
		}
	}()

	var existBalance *BalanceModel
	_, err = sesstx.Select("*").From("user_balance").Where("uid=?", uid).Load(&existBalance)
	if err != nil {
		sesstx.Rollback()
		return err
	}
	if existBalance == nil || existBalance.UID == "" {
		sesstx.Rollback()
		return errors.New("账户不存在")
	}

	currentFrozenBalance := normalizeMoney(existBalance.FrozenBalance)
	if currentFrozenBalance <= 0 {
		sesstx.Rollback()
		return errors.New("当前没有可解冻的冻结金额")
	}
	if amount > currentFrozenBalance {
		sesstx.Rollback()
		return errors.New("解冻金额不能超过冻结金额")
	}

	newFrozenBalance := normalizeMoney(currentFrozenBalance - amount)
	_, err = sesstx.Update("user_balance").
		Set("frozen_balance", newFrozenBalance).
		Where("uid=?", uid).
		Exec()
	if err != nil {
		sesstx.Rollback()
		return err
	}

	logModel := &FundLogModel{
		UID:           uid,
		Type:          6,
		Amount:        amount,
		Balance:       normalizeMoney(existBalance.Balance),
		FrozenBalance: newFrozenBalance,
		Remark:        remark,
		OperatorUID:   operatorUID,
	}
	_, err = sesstx.InsertInto("user_fund_log").Columns(util.AttrToUnderscore(logModel)...).Record(logModel).Exec()
	if err != nil {
		sesstx.Rollback()
		return err
	}

	return sesstx.Commit()
}

// ClearFrozenBalance 解冻金额
func (d *balanceDB) ClearFrozenBalance(uid string) error {
	var existBalance *BalanceModel
	_, err := d.session.Select("*").From("user_balance").Where("uid=?", uid).Load(&existBalance)
	if err != nil {
		return err
	}
	if existBalance != nil && existBalance.UID != "" {
		_, err = d.session.Update("user_balance").Set("frozen_balance", 0).Where("uid=?", uid).Exec()
	}
	return err
}

// ClearBalance 清零可用余额和冻结金额（保留记录）
func (d *balanceDB) ClearBalance(uid string, operatorUID string, remark string) error {
	// 查询当前余额
	var existBalance *BalanceModel
	_, err := d.session.Select("*").From("user_balance").Where("uid=?", uid).Load(&existBalance)
	if err != nil {
		return err
	}
	if existBalance == nil || existBalance.UID == "" {
		return nil // 用户没有余额记录，直接返回
	}

	currentBalance := normalizeMoney(existBalance.Balance)
	currentFrozenBalance := normalizeMoney(existBalance.FrozenBalance)
	if currentBalance <= 0 && currentFrozenBalance <= 0 {
		return nil // 余额和冻结金额都已经是0，无需操作
	}

	// 开启事务，同时清零余额和冻结金额
	session := d.session
	sesstx, err := session.Begin()
	if err != nil {
		return err
	}
	defer func() {
		if r := recover(); r != nil {
			sesstx.Rollback()
			panic(r)
		}
	}()

	_, err = sesstx.Update("user_balance").
		Set("balance", 0).
		Set("frozen_balance", 0).
		Where("uid=?", uid).
		Exec()
	if err != nil {
		sesstx.Rollback()
		return err
	}

	clearAmount := currentBalance
	if clearAmount <= 0 {
		clearAmount = currentFrozenBalance
	}

	logModel := &FundLogModel{
		UID:           uid,
		Type:          4, // 冻结清零
		Amount:        clearAmount,
		Balance:       0,
		FrozenBalance: 0,
		Remark:        remark,
		OperatorUID:   operatorUID,
	}
	_, err = sesstx.InsertInto("user_fund_log").Columns(util.AttrToUnderscore(logModel)...).Record(logModel).Exec()
	if err != nil {
		sesstx.Rollback()
		return err
	}

	return sesstx.Commit()
}

// BalanceModel 用户余额模型
type BalanceModel struct {
	Id            int64   `json:"id"`
	UID           string  `json:"uid"`
	Balance       float64 `json:"balance"`
	FrozenBalance float64 `json:"frozen_balance"`
	db.BaseModel
}

// ==================== 资金明细日志 ====================

// fundLogDB 资金明细DB操作
type fundLogDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newFundLogDB(ctx *config.Context) *fundLogDB {
	return &fundLogDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// Insert 添加资金变动记录
func (d *fundLogDB) Insert(m *FundLogModel) error {
	normalizeFundLog(m)
	_, err := d.session.InsertInto("user_fund_log").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	return err
}

// InsertTx 添加资金变动记录（事务）
func (d *fundLogDB) InsertTx(tx *dbr.Tx, m *FundLogModel) error {
	normalizeFundLog(m)
	_, err := tx.InsertInto("user_fund_log").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	return err
}

// QueryByUID 查询用户的资金明细
func (d *fundLogDB) QueryByUID(uid string, pageIndex, pageSize uint64) ([]*FundLogModel, error) {
	var models []*FundLogModel
	_, err := d.session.Select("user_fund_log.*").
		From("user_fund_log").
		Where("user_fund_log.uid=?", uid).
		Offset((pageIndex-1)*pageSize).
		Limit(pageSize).
		OrderDir("user_fund_log.created_at", false).
		Load(&models)
	for _, model := range models {
		normalizeFundLog(model)
	}
	return models, err
}

// QueryVisibleByUID queries fund logs visible to the user-side bill page.
func (d *fundLogDB) QueryVisibleByUID(uid string, pageIndex, pageSize uint64) ([]*FundLogModel, error) {
	var models []*FundLogModel
	_, err := d.session.Select("user_fund_log.*").
		From("user_fund_log").
		Where("user_fund_log.uid=?", uid).
		Where("user_fund_log.type<>?", 6).
		Offset((pageIndex-1)*pageSize).
		Limit(pageSize).
		OrderDir("user_fund_log.created_at", false).
		Load(&models)
	for _, model := range models {
		normalizeFundLog(model)
	}
	return models, err
}

func normalizeFundLog(m *FundLogModel) {
	if m == nil {
		return
	}
	m.Amount = normalizeMoney(m.Amount)
	m.Balance = normalizeMoney(m.Balance)
	m.FrozenBalance = normalizeMoney(m.FrozenBalance)
}

// QueryCount 查询用户资金明细总数
func (d *fundLogDB) QueryCount(uid string) (int64, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_fund_log").Where("uid=?", uid).Load(&count)
	return count, err
}

func (d *fundLogDB) QueryVisibleCount(uid string) (int64, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_fund_log").Where("uid=?", uid).Where("type<>?", 6).Load(&count)
	return count, err
}

// FundLogModel 资金明细模型
type FundLogModel struct {
	Id            int64   `json:"id"`
	UID           string  `json:"uid"`            // 用户UID
	Type          int     `json:"type"`           // 类型 1.充值 2.扣除
	Amount        float64 `json:"amount"`         // 变动金额
	Balance       float64 `json:"balance"`        // 变动后余额
	FrozenBalance float64 `json:"frozen_balance"` // 变动后冻结金额
	Remark        string  `json:"remark"`         // 备注
	OperatorUID   string  `json:"operator_uid"`   // 操作人UID
	OperatorName  string  `json:"operator_name"`  // 操作人姓名
	db.BaseModel
}
