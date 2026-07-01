package user

import (
	"github.com/YiXiang/YiXiangServer/pkg/util"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/db"
	"github.com/gocraft/dbr/v2"
)

// bankDB 银行数据库操作
type bankDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newBankDB(ctx *config.Context) *bankDB {
	return &bankDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// Insert 添加银行
func (d *bankDB) Insert(m *BankModel) error {
	_, err := d.session.InsertInto("user_bank").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	return err
}

// Update 更新银行
func (d *bankDB) Update(m *BankModel) error {
	_, err := d.session.Update("user_bank").SetMap(map[string]interface{}{
		"name":       m.Name,
		"code":       m.Code,
		"short_name": m.ShortName,
		"logo":       m.Logo,
		"sort":       m.Sort,
		"status":     m.Status,
	}).Where("id=?", m.Id).Exec()
	return err
}

// QueryAll 查询所有银行
func (d *bankDB) QueryAll() ([]*BankModel, error) {
	var models []*BankModel
	_, err := d.session.Select("*").From("user_bank").OrderDir("sort", false).Load(&models)
	return models, err
}

// QueryById 根据ID查询
func (d *bankDB) QueryById(id int64) (*BankModel, error) {
	var model *BankModel
	_, err := d.session.Select("*").From("user_bank").Where("id=?", id).Load(&model)
	return model, err
}

// QueryByCode 根据银行代码查询
func (d *bankDB) QueryByCode(code string) (*BankModel, error) {
	var model *BankModel
	_, err := d.session.Select("*").From("user_bank").Where("code=?", code).Load(&model)
	return model, err
}

// Count 查询总数
func (d *bankDB) Count() (int64, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_bank").Load(&count)
	return count, err
}

// Delete 根据ID删除银行
func (d *bankDB) Delete(id int64) error {
	_, err := d.session.DeleteFrom("user_bank").Where("id=?", id).Exec()
	return err
}

// BankModel 银行模型
type BankModel struct {
	Id        int64  `json:"id"`
	Name      string `json:"name"`        // 银行名称
	Code      string `json:"code"`        // 银行代码
	ShortName string `json:"short_name"` // 简称
	Logo      string `json:"logo"`        // Logo URL
	Sort      int    `json:"sort"`        // 排序，越大越靠前
	Status    int    `json:"status"`      // 状态 0.禁用 1.启用
	db.BaseModel
}
