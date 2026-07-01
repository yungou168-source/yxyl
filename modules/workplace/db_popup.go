package workplace

import (
	"github.com/YiXiang/YiXiangServer/pkg/util"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/gocraft/dbr/v2"
)

// popupDB 弹窗公告数据库操作
type popupDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newPopupDB(ctx *config.Context) *popupDB {
	return &popupDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// Get 获取弹窗公告
func (d *popupDB) Get() (*PopupModel, error) {
	var model *PopupModel
	_, err := d.session.Select("*").From("app_popup").OrderDir("created_at", false).Limit(1).Load(&model)
	return model, err
}

// Insert 添加弹窗公告
func (d *popupDB) Insert(m *PopupModel) error {
	_, err := d.session.InsertInto("app_popup").Columns(util.AttrToUnderscore(m)...).Record(m).Exec()
	return err
}

// Update 更新弹窗公告
func (d *popupDB) Update(m *PopupModel) error {
	_, err := d.session.Update("app_popup").SetMap(map[string]interface{}{
		"content":    m.Content,
		"is_enabled": m.IsEnabled,
	}).Where("id=?", m.Id).Exec()
	return err
}

// Upsert 创建或更新弹窗公告
func (d *popupDB) Upsert(m *PopupModel) error {
	// 先查询是否存在
	var existing *PopupModel
	_, err := d.session.Select("*").From("app_popup").Load(&existing)
	if err != nil {
		return err
	}

	if existing != nil && existing.Id > 0 {
		// 更新
		_, err = d.session.Update("app_popup").SetMap(map[string]interface{}{
			"content":    m.Content,
			"is_enabled": m.IsEnabled,
		}).Where("id=?", existing.Id).Exec()
		return err
	}

	// 新增
	_, err = d.session.InsertInto("app_popup").Columns("content", "is_enabled").Values(m.Content, m.IsEnabled).Exec()
	return err
}

// PopupModel 弹窗公告模型
type PopupModel struct {
	Id        int64  `json:"id"`
	Content   string `json:"content"`     // 弹窗内容（支持HTML）
	IsEnabled int    `json:"is_enabled"` // 是否启用 0.禁用 1.启用
}
