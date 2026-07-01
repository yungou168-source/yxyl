package user

import (
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/db"
	"github.com/YiXiang/YiXiangServerLib/pkg/util"
	"github.com/gocraft/dbr/v2"
)

// inviteCodeDB 邀请码DB操作
type inviteCodeDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newInviteCodeDB(ctx *config.Context) *inviteCodeDB {
	return &inviteCodeDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// Insert 添加邀请码
func (d *inviteCodeDB) Insert(m *InviteCodeModel) error {
	_, err := d.session.InsertInto("user_invite_code").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	return err
}

// QueryByCode 通过邀请码查询
func (d *inviteCodeDB) QueryByCode(code string) (*InviteCodeModel, error) {
	var model *InviteCodeModel
	_, err := d.session.Select("*").From("user_invite_code").Where("invite_code=?", code).Load(&model)
	return model, err
}

// QueryByUID 通过用户UID查询
func (d *inviteCodeDB) QueryByUID(uid string) ([]*InviteCodeModel, error) {
	var models []*InviteCodeModel
	_, err := d.session.Select("*").From("user_invite_code").Where("uid=?", uid).Load(&models)
	return models, err
}

// Update 更新邀请码
func (d *inviteCodeDB) Update(m *InviteCodeModel) error {
	_, err := d.session.Update("user_invite_code").SetMap(map[string]interface{}{
		"status":     m.Status,
		"used_count": m.UsedCount,
		"updated_at": dbr.Expr("NOW()"),
	}).Where("id=?", m.Id).Exec()
	return err
}

// UpdateInviteCode 更新邀请码（仅更新邀请码字段）
func (d *inviteCodeDB) UpdateInviteCode(id int64, inviteCode string) error {
	_, err := d.session.Update("user_invite_code").SetMap(map[string]interface{}{
		"invite_code": inviteCode,
		"updated_at":  dbr.Expr("NOW()"),
	}).Where("id=?", id).Exec()
	return err
}

// ExistsByInviteCode 查询邀请码是否已存在（排除指定ID）
func (d *inviteCodeDB) ExistsByInviteCode(inviteCode string, excludeId int64) (bool, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_invite_code").
		Where("invite_code=?", inviteCode).
		Where("id!=?", excludeId).
		Load(&count)
	return count > 0, err
}

// UpdateUsedCountTx 更新邀请码使用次数（事务）
func (d *inviteCodeDB) UpdateUsedCountTx(tx *dbr.Tx, code string) error {
	_, err := tx.Update("user_invite_code").SetMap(map[string]interface{}{
		"used_count": dbr.Expr("used_count + 1"),
		"updated_at": dbr.Expr("NOW()"),
	}).Where("invite_code=?", code).Exec()
	return err
}

// UpdateUsedCount 直接更新使用次数（事务内调用）
func (d *inviteCodeDB) UpdateUsedCount(tx *dbr.Tx, code string) error {
	if tx != nil {
		_, err := tx.Update("user_invite_code").SetMap(map[string]interface{}{
			"used_count": dbr.Expr("used_count + 1"),
			"updated_at": dbr.Expr("NOW()"),
		}).Where("invite_code=?", code).Exec()
		return err
	}
	_, err := d.session.Update("user_invite_code").SetMap(map[string]interface{}{
		"used_count": dbr.Expr("used_count + 1"),
		"updated_at": dbr.Expr("NOW()"),
	}).Where("invite_code=?", code).Exec()
	return err
}

// QueryAll 查询所有邀请码
func (d *inviteCodeDB) QueryAll(pageIndex, pageSize uint64) ([]*InviteCodeModel, error) {
	var models []*InviteCodeModel
	_, err := d.session.SelectBySql("SELECT user_invite_code.*,IFNULL(`user`.name,'') creator_name FROM user_invite_code LEFT JOIN `user` ON `user`.uid=user_invite_code.uid ORDER BY user_invite_code.created_at DESC LIMIT ? OFFSET ?", pageSize, (pageIndex-1)*pageSize).Load(&models)
	return models, err
}

// QueryCount 查询总数
func (d *inviteCodeDB) QueryCount() (int64, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("user_invite_code").Load(&count)
	return count, err
}

// InviteCodeModel 邀请码模型
type InviteCodeModel struct {
	Id          int64  `json:"id"`
	UID         string `json:"uid"`          // 邀请人UID
	InviteCode  string `json:"invite_code"`  // 邀请码
	Status      int    `json:"status"`       // 状态 0.禁用 1.启用
	UsedCount   int    `json:"used_count"`   // 已使用次数
	MaxCount    int    `json:"max_count"`    // 最大使用次数 -1表示无限制
	CreatorName string `json:"creator_name"` // 邀请人名称
	db.BaseModel
}
