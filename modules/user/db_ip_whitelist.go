package user

import (
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/db"
	"github.com/YiXiang/YiXiangServerLib/pkg/util"
	"github.com/gocraft/dbr/v2"
)

// ipWhitelistDB IP白名单DB操作
type ipWhitelistDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newIPWhitelistDB(ctx *config.Context) *ipWhitelistDB {
	return &ipWhitelistDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// Insert 添加IP白名单
func (d *ipWhitelistDB) Insert(m *IPWhitelistModel) error {
	_, err := d.session.InsertInto("user_ip_whitelist").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	return err
}

// Delete 删除IP白名单
func (d *ipWhitelistDB) Delete(id int64) error {
	_, err := d.session.DeleteFrom("user_ip_whitelist").Where("id=?", id).Exec()
	return err
}

// DeleteByUID 删除用户所有IP白名单
func (d *ipWhitelistDB) DeleteByUID(uid string) error {
	_, err := d.session.DeleteFrom("user_ip_whitelist").Where("uid=?", uid).Exec()
	return err
}

// QueryByUID 查询用户的IP白名单
func (d *ipWhitelistDB) QueryByUID(uid string) ([]*IPWhitelistModel, error) {
	var models []*IPWhitelistModel
	_, err := d.session.Select("*").From("user_ip_whitelist").Where("uid=?", uid).Load(&models)
	return models, err
}

// Update 更新IP白名单
func (d *ipWhitelistDB) Update(m *IPWhitelistModel) error {
	_, err := d.session.Update("user_ip_whitelist").SetMap(map[string]interface{}{
		"ip_type":  m.IPType,
		"ip_start": m.IPStart,
		"ip_end":   m.IPEnd,
		"status":   m.Status,
	}).Where("id=?", m.Id).Exec()
	return err
}

// IPWhitelistModel IP白名单模型
type IPWhitelistModel struct {
	Id     int64  `json:"id"`
	UID    string `json:"uid"`    // 用户UID
	IPType int    `json:"ip_type"` // IP类型 0.不限制 1.限制单个IP 2.限制IP段
	IPStart string `json:"ip_start"` // IP起始地址
	IPEnd   string `json:"ip_end"`   // IP结束地址
	Status  int    `json:"status"`  // 状态 0.禁用 1.启用
	db.BaseModel
}
