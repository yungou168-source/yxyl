package user

import (
	"strings"

	"github.com/YiXiang/YiXiangServer/pkg/db"
	"github.com/YiXiang/YiXiangServer/pkg/util"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/gocraft/dbr/v2"
)

// withdrawalDB 提现管理数据库操作
type withdrawalDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newWithdrawalDB(ctx *config.Context) *withdrawalDB {
	return &withdrawalDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// Insert 添加提现记录
func (d *withdrawalDB) Insert(m *WithdrawalModel) error {
	_, err := d.session.InsertInto("user_withdrawal").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	return err
}

func (d *withdrawalDB) InsertWithTx(tx *dbr.Tx, m *WithdrawalModel) error {
	_, err := tx.InsertInto("user_withdrawal").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	return err
}

// QueryAll 查询所有提现记录（分页）
func (d *withdrawalDB) QueryAll(pageIndex, pageSize uint64) ([]*WithdrawalModel, error) {
	var items []*withdrawalListItem
	_, err := d.session.SelectBySql("SELECT user_withdrawal.*,IFNULL(u.name,'') as user_name,IFNULL(u.phone,'') as user_phone,IFNULL(bank.card_no,'') as bank_card_no,IFNULL(bank.bank_name,'') as bank_name,IFNULL(bank.account_name,'') as bank_account_name FROM user_withdrawal LEFT JOIN `user` as u ON user_withdrawal.uid=u.uid LEFT JOIN user_bank_card as bank ON user_withdrawal.bank_card_id=bank.id ORDER BY user_withdrawal.created_at DESC LIMIT ? OFFSET ?", pageSize, (pageIndex-1)*pageSize).Load(&items)
	result := make([]*WithdrawalModel, len(items))
	for i, item := range items {
		result[i] = &WithdrawalModel{
			Id:              item.Id,
			UID:             item.UID,
			UserName:        item.UserName,
			UserPhone:       item.UserPhone,
			BankCardId:      item.BankCardId,
			BankCardNo:      item.BankCardNo,
			BankName:        item.BankName,
			BankAccountName: item.BankAccountName,
			Amount:          item.Amount,
			Status:          item.Status,
			Remark:          item.Remark,
			OperatorUID:     item.OperatorUID,
		}
		result[i].CreatedAt = item.CreatedAt
		result[i].UpdatedAt = item.UpdatedAt
	}
	return result, err
}

// QueryCount 查询提现记录总数
func (d *withdrawalDB) QueryCount() (int64, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_withdrawal").Load(&count)
	return count, err
}

// QueryByStatus 查询指定状态的提现记录
func (d *withdrawalDB) QueryByStatus(status int, pageIndex, pageSize uint64) ([]*WithdrawalModel, error) {
	var items []*withdrawalListItem
	_, err := d.session.SelectBySql("SELECT user_withdrawal.*,IFNULL(u.name,'') as user_name,IFNULL(u.phone,'') as user_phone,IFNULL(bank.card_no,'') as bank_card_no,IFNULL(bank.bank_name,'') as bank_name,IFNULL(bank.account_name,'') as bank_account_name FROM user_withdrawal LEFT JOIN `user` as u ON user_withdrawal.uid=u.uid LEFT JOIN user_bank_card as bank ON user_withdrawal.bank_card_id=bank.id WHERE user_withdrawal.status=? ORDER BY user_withdrawal.created_at DESC LIMIT ? OFFSET ?", status, pageSize, (pageIndex-1)*pageSize).Load(&items)
	result := make([]*WithdrawalModel, len(items))
	for i, item := range items {
		result[i] = &WithdrawalModel{
			Id:              item.Id,
			UID:             item.UID,
			UserName:        item.UserName,
			UserPhone:       item.UserPhone,
			BankCardId:      item.BankCardId,
			BankCardNo:      item.BankCardNo,
			BankName:        item.BankName,
			BankAccountName: item.BankAccountName,
			Amount:          item.Amount,
			Status:          item.Status,
			Remark:          item.Remark,
			OperatorUID:     item.OperatorUID,
		}
		result[i].CreatedAt = item.CreatedAt
		result[i].UpdatedAt = item.UpdatedAt
	}
	return result, err
}

// QueryCountByStatus 查询指定状态的数量
func (d *withdrawalDB) QueryCountByStatus(status int) (int64, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_withdrawal").Where("status=?", status).Load(&count)
	return count, err
}

func (d *withdrawalDB) QueryList(status int, keyword string, pageIndex, pageSize uint64) ([]*WithdrawalModel, error) {
	var items []*withdrawalListItem
	whereSQL, args := d.buildWithdrawalListWhere(status, keyword)
	query := "SELECT user_withdrawal.*,IFNULL(u.name,'') as user_name,IFNULL(u.phone,'') as user_phone,IFNULL(bank.card_no,'') as bank_card_no,IFNULL(bank.bank_name,'') as bank_name,IFNULL(bank.account_name,'') as bank_account_name FROM user_withdrawal LEFT JOIN `user` as u ON user_withdrawal.uid=u.uid LEFT JOIN user_bank_card as bank ON user_withdrawal.bank_card_id=bank.id " + whereSQL + " ORDER BY user_withdrawal.created_at DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, (pageIndex-1)*pageSize)
	_, err := d.session.SelectBySql(query, args...).Load(&items)
	result := make([]*WithdrawalModel, len(items))
	for i, item := range items {
		result[i] = &WithdrawalModel{
			Id:              item.Id,
			UID:             item.UID,
			UserName:        item.UserName,
			UserPhone:       item.UserPhone,
			BankCardId:      item.BankCardId,
			BankCardNo:      item.BankCardNo,
			BankName:        item.BankName,
			BankAccountName: item.BankAccountName,
			Amount:          item.Amount,
			Status:          item.Status,
			Remark:          item.Remark,
			OperatorUID:     item.OperatorUID,
		}
		result[i].CreatedAt = item.CreatedAt
		result[i].UpdatedAt = item.UpdatedAt
	}
	return result, err
}

func (d *withdrawalDB) QueryListCount(status int, keyword string) (int64, error) {
	var count int64
	whereSQL, args := d.buildWithdrawalListWhere(status, keyword)
	query := "SELECT count(*) FROM user_withdrawal LEFT JOIN `user` as u ON user_withdrawal.uid=u.uid " + whereSQL
	_, err := d.session.SelectBySql(query, args...).Load(&count)
	return count, err
}

func (d *withdrawalDB) buildWithdrawalListWhere(status int, keyword string) (string, []interface{}) {
	var conditions []string
	var args []interface{}
	if status != -1 {
		conditions = append(conditions, "user_withdrawal.status=?")
		args = append(args, status)
	}
	keyword = strings.TrimSpace(keyword)
	if keyword != "" {
		likeKeyword := "%" + keyword + "%"
		conditions = append(conditions, "(u.phone like ? or concat(u.zone,u.phone) like ? or u.uid like ? or u.name like ?)")
		args = append(args, likeKeyword, likeKeyword, likeKeyword, likeKeyword)
	}
	if len(conditions) == 0 {
		return "", args
	}
	return "WHERE " + strings.Join(conditions, " AND "), args
}

// UpdateStatus 更新提现状态
func (d *withdrawalDB) UpdateStatus(id int64, status int, remark string) error {
	_, err := d.session.Update("user_withdrawal").SetMap(map[string]interface{}{
		"status": status,
		"remark": remark,
	}).Where("id=?", id).Exec()
	return err
}

// UpdateStatusWithTx 更新提现状态（事务）
func (d *withdrawalDB) UpdateStatusWithTx(tx *dbr.Tx, id int64, status int, remark string) error {
	_, err := tx.Update("user_withdrawal").SetMap(map[string]interface{}{
		"status": status,
		"remark": remark,
	}).Where("id=?", id).Exec()
	return err
}

// QueryById 根据ID查询
func (d *withdrawalDB) QueryById(id int64) (*WithdrawalModel, error) {
	var model *WithdrawalModel
	_, err := d.session.Select("*").From("user_withdrawal").Where("id=?", id).Load(&model)
	return model, err
}

// QueryByUID 查询指定用户的所有提现记录（分页）
func (d *withdrawalDB) QueryByUID(uid string, pageIndex, pageSize uint64) ([]*WithdrawalModel, error) {
	var items []*withdrawalListItem
	_, err := d.session.SelectBySql("SELECT user_withdrawal.*,IFNULL(u.name,'') as user_name,IFNULL(u.phone,'') as user_phone,IFNULL(bank.card_no,'') as bank_card_no,IFNULL(bank.bank_name,'') as bank_name,IFNULL(bank.account_name,'') as bank_account_name FROM user_withdrawal LEFT JOIN `user` as u ON user_withdrawal.uid=u.uid LEFT JOIN user_bank_card as bank ON user_withdrawal.bank_card_id=bank.id WHERE user_withdrawal.uid=? ORDER BY user_withdrawal.created_at DESC LIMIT ? OFFSET ?", uid, pageSize, (pageIndex-1)*pageSize).Load(&items)
	result := make([]*WithdrawalModel, len(items))
	for i, item := range items {
		result[i] = &WithdrawalModel{
			Id:              item.Id,
			UID:             item.UID,
			UserName:        item.UserName,
			UserPhone:       item.UserPhone,
			BankCardId:      item.BankCardId,
			BankCardNo:      item.BankCardNo,
			BankName:        item.BankName,
			BankAccountName: item.BankAccountName,
			Amount:          item.Amount,
			Status:          item.Status,
			Remark:          item.Remark,
			OperatorUID:     item.OperatorUID,
		}
		result[i].CreatedAt = item.CreatedAt
		result[i].UpdatedAt = item.UpdatedAt
	}
	return result, err
}

// QueryCountByUID 统计指定用户的提现记录数量
func (d *withdrawalDB) QueryCountByUID(uid string) (int64, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_withdrawal").Where("uid=?", uid).Load(&count)
	return count, err
}

// BatchPendingCount 批量查询多个用户的待审核提现数量
func (d *withdrawalDB) BatchPendingCount(uids []string) (map[string]int, error) {
	if len(uids) == 0 {
		return nil, nil
	}
	result := make(map[string]int, len(uids))
	var items []struct {
		UID string `json:"uid"`
		Cnt int64  `json:"cnt"`
	}
	query := "SELECT uid, count(*) as cnt FROM user_withdrawal WHERE status=0 AND uid IN ("
	args := make([]interface{}, len(uids))
	for i, uid := range uids {
		if i > 0 {
			query += ","
		}
		query += "?"
		args[i] = uid
	}
	query += ") GROUP BY uid"
	_, err := d.session.SelectBySql(query, args...).Load(&items)
	if err != nil {
		return nil, err
	}
	for _, item := range items {
		result[item.UID] = int(item.Cnt)
	}
	return result, nil
}

// QueryByIdSimple 根据ID查询（不关联查询）
func (d *withdrawalDB) QueryByIdSimple(id int64) (*WithdrawalModel, error) {
	var model *WithdrawalModel
	_, err := d.session.Select("*").From("user_withdrawal").Where("id=?", id).Load(&model)
	return model, err
}

// WithdrawalModel 提现记录模型
type WithdrawalModel struct {
	Id              int64   `json:"id"`
	UID             string  `json:"uid"`                      // 用户UID
	UserName        string  `json:"user_name" db:"-"`         // 用户名称（关联查询，不入库）
	UserPhone       string  `json:"user_phone" db:"-"`        // 用户手机号（关联查询，不入库）
	BankCardId      int64   `json:"bank_card_id"`             // 银行卡ID
	BankCardNo      string  `json:"bank_card_no" db:"-"`      // 银行卡号（关联查询，不入库）
	BankName        string  `json:"bank_name" db:"-"`         // 银行名称（关联查询，不入库）
	BankAccountName string  `json:"bank_account_name" db:"-"` // 银行账户名（关联查询，不入库）
	Amount          float64 `json:"amount"`                   // 提现金额
	Status          int     `json:"status"`                   // 状态 0.待审核 1.已通过 2.已拒绝
	Remark          string  `json:"remark"`                   // 备注/拒绝原因
	OperatorUID     string  `json:"operator_uid"`             // 操作人UID
	db.BaseModel
}

// withdrawalListItem 提现列表查询专用 DTO（无 db:"-" 标签，dbr 可正常映射蛇形列名）
type withdrawalListItem struct {
	Id              int64   `json:"id"`
	UID             string  `json:"uid"`
	UserName        string  `json:"user_name"`
	UserPhone       string  `json:"user_phone"`
	BankCardId      int64   `json:"bank_card_id"`
	BankCardNo      string  `json:"bank_card_no"`
	BankName        string  `json:"bank_name"`
	BankAccountName string  `json:"bank_account_name"`
	Amount          float64 `json:"amount"`
	Status          int     `json:"status"`
	Remark          string  `json:"remark"`
	OperatorUID     string  `json:"operator_uid"`
	CreatedAt       db.Time `json:"created_at"`
	UpdatedAt       db.Time `json:"updated_at"`
}

// ==================== 银行卡管理 ====================

// bankCardDB 银行卡数据库操作
type bankCardDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newBankCardDB(ctx *config.Context) *bankCardDB {
	return &bankCardDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// Insert 添加银行卡
func (d *bankCardDB) Insert(m *BankCardModel) error {
	_, err := d.session.InsertInto("user_bank_card").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	return err
}

// QueryByUID 查询用户的银行卡
func (d *bankCardDB) QueryByUID(uid string) ([]*BankCardModel, error) {
	var models []*BankCardModel
	_, err := d.session.Select("*").From("user_bank_card").Where("uid=? and status=1", uid).Load(&models)
	return models, err
}

// QueryById 根据ID查询
func (d *bankCardDB) QueryById(id int64) (*BankCardModel, error) {
	var model *BankCardModel
	_, err := d.session.Select("*").From("user_bank_card").Where("id=?", id).Load(&model)
	return model, err
}

// BankCardModel 银行卡模型
type BankCardModel struct {
	Id          int64  `json:"id"`
	UID         string `json:"uid"`          // 用户UID
	CardNo      string `json:"card_no"`      // 卡号
	BankName    string `json:"bank_name"`    // 银行名称
	AccountName string `json:"account_name"` // 账户名
	BranchName  string `json:"branch_name"`  // 支行名称
	Status      int    `json:"status"`       // 状态 0.禁用 1.启用
	IsDefault   int    `json:"is_default"`   // 是否默认 0.否 1.是
	Phone       string `json:"phone"`        // 银行预留手机号
	db.BaseModel
}

// Update 更新银行卡信息
func (d *bankCardDB) Update(m *BankCardModel) error {
	_, err := d.session.Update("user_bank_card").SetMap(map[string]interface{}{
		"card_no":      m.CardNo,
		"bank_name":    m.BankName,
		"account_name": m.AccountName,
		"branch_name":  m.BranchName,
		"status":       m.Status,
		"is_default":   m.IsDefault,
		"phone":        m.Phone,
	}).Where("id=?", m.Id).Exec()
	return err
}

// HasRelatedWithdrawals 检查银行卡是否有相关的提现记录（状态为待审核或已通过）
func (d *bankCardDB) HasRelatedWithdrawals(id int64) (bool, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_withdrawal").
		Where("bank_card_id=?", id).
		Where("status IN (0, 1)"). // 待审核或已通过
		Load(&count)
	if err != nil {
		return false, err
	}
	return count > 0, nil
}

// Delete 解绑银行卡（软删除），保留历史提现记录关联
func (d *bankCardDB) Delete(id int64) error {
	_, err := d.session.Update("user_bank_card").SetMap(map[string]interface{}{
		"status":     0,
		"is_default": 0,
	}).Where("id=?", id).Exec()
	return err
}

// SetDefault 将指定银行卡设为默认，同时取消该用户其他卡的默认状态
func (d *bankCardDB) SetDefault(uid string, id int64) error {
	// 先取消该用户所有卡的默认状态
	_, err := d.session.Update("user_bank_card").SetMap(map[string]interface{}{
		"is_default": 0,
	}).Where("uid=?", uid).Exec()
	if err != nil {
		return err
	}
	// 再将指定卡设为默认
	_, err = d.session.Update("user_bank_card").SetMap(map[string]interface{}{
		"is_default": 1,
	}).Where("id=?", id).Exec()
	return err
}

// QueryById 根据ID查询
func (d *bankCardDB) QueryByIdSimple(id int64) (*BankCardModel, error) {
	var model *BankCardModel
	_, err := d.session.Select("*").From("user_bank_card").Where("id=?", id).Load(&model)
	return model, err
}

// QueryAllByUID 查询用户所有银行卡（包括禁用的）
func (d *bankCardDB) QueryAllByUID(uid string) ([]*BankCardModel, error) {
	var models []*BankCardModel
	_, err := d.session.Select("*").From("user_bank_card").Where("uid=? and status=1", uid).OrderDir("id", false).Load(&models)
	return models, err
}

// UpdateStatus 更新银行卡状态
func (d *bankCardDB) UpdateStatus(id int64, status int) error {
	_, err := d.session.Update("user_bank_card").SetMap(map[string]interface{}{
		"status": status,
	}).Where("id=?", id).Exec()
	return err
}

// QueryAllBankCards 查询所有银行卡（管理员用，支持分页和筛选）
func (d *bankCardDB) QueryAllBankCards(uid string, status int, pageIndex, pageSize uint64) ([]*BankCardModel, error) {
	var models []*BankCardModel
	sess := d.session.Select("*").From("user_bank_card")
	if uid != "" {
		sess = sess.Where("uid=?", uid)
	}
	if status != -1 {
		sess = sess.Where("status=?", status)
	}
	_, err := sess.OrderDir("id", false).Limit(pageSize).Offset((pageIndex - 1) * pageSize).Load(&models)
	return models, err
}

// CountAllBankCards 统计所有银行卡数量
func (d *bankCardDB) CountAllBankCards(uid string, status int) (int64, error) {
	var count int64
	sess := d.session.Select("count(*)").From("user_bank_card")
	if uid != "" {
		sess = sess.Where("uid=?", uid)
	}
	if status != -1 {
		sess = sess.Where("status=?", status)
	}
	_, err := sess.Load(&count)
	return count, err
}
