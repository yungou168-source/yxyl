package group

import (
	"errors"
	"strconv"

	"github.com/YiXiang/YiXiangServerLib/common"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/wkhttp"
	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

// getGroupNotice 获取群公告
func (g *Group) getGroupNotice(c *wkhttp.Context) {
	groupNo := c.Param("group_no")
	if groupNo == "" {
		c.ResponseError(errors.New("群编号不能为空"))
		return
	}

	// 验证群是否存在
	_, err := g.getGroupInfo(groupNo)
	if err != nil {
		c.ResponseError(err)
		return
	}

	notice, err := g.groupService.GetNotice(groupNo)
	if err != nil {
		g.Error("获取群公告失败！", zap.String("groupNo", groupNo), zap.Error(err))
		c.ResponseError(errors.New("获取群公告失败！"))
		return
	}

	if notice == nil {
		c.Response(gin.H{
			"group_no": groupNo,
			"notice":   "",
			"pinned":   0,
		})
		return
	}

	c.Response(gin.H{
		"group_no":     notice.GroupNo,
		"notice":       notice.Notice,
		"message_id":    notice.MessageID,
		"message_seq":   notice.MessageSeq,
		"pinned":       notice.Pinned,
		"operator_uid":  notice.OperatorUID,
		"created_at":    notice.CreatedAt,
		"updated_at":    notice.UpdatedAt,
	})
}

// setGroupNotice 设置群公告
func (g *Group) setGroupNotice(c *wkhttp.Context) {
	loginUID := c.MustGet("uid").(string)
	loginName := c.MustGet("name").(string)
	groupNo := c.Param("group_no")
	if groupNo == "" {
		c.ResponseError(errors.New("群编号不能为空"))
		return
	}

	// 验证群是否存在
	_, err := g.getGroupInfo(groupNo)
	if err != nil {
		c.ResponseError(err)
		return
	}

	// 验证是否为群管理者或创建者
	isManager, err := g.db.QueryIsGroupManagerOrCreator(groupNo, loginUID)
	if err != nil {
		g.Error("查询是否是群管理者失败！", zap.Error(err))
		c.ResponseError(errors.New("查询是否是群管理者失败！"))
		return
	}
	if !isManager {
		c.ResponseError(errors.New("只有群管理者才能修改群公告！"))
		return
	}

	var req setNoticeReq
	if err := c.BindJSON(&req); err != nil {
		g.Error("数据格式有误！", zap.Error(err))
		c.ResponseError(errors.New("数据格式有误！"))
		return
	}

	if req.Notice == "" {
		c.ResponseError(errors.New("群公告内容不能为空！"))
		return
	}

	// 设置群公告（messageID 和 messageSeq 为可选字段）
	messageID := ""
	messageSeq := int64(0)
	if req.MessageID != "" {
		messageID = req.MessageID
	}
	if req.MessageSeq > 0 {
		messageSeq = req.MessageSeq
	}

	err = g.groupService.SetNotice(groupNo, req.Notice, messageID, messageSeq, loginUID)
	if err != nil {
		g.Error("设置群公告失败！", zap.String("groupNo", groupNo), zap.Error(err))
		c.ResponseError(errors.New("设置群公告失败！"))
		return
	}

	// 发送群公告更新事件
	g.ctx.SendGroupUpdate(&config.MsgGroupUpdateReq{
		GroupNo:      groupNo,
		Operator:     loginUID,
		OperatorName: loginName,
		Attr:         common.GroupAttrKeyNotice,
		Data:         map[string]string{common.GroupAttrKeyNotice: req.Notice},
	})

	c.ResponseOK()
}

// setNoticePinned 设置群公告置顶状态
func (g *Group) setNoticePinned(c *wkhttp.Context) {
	loginUID := c.MustGet("uid").(string)
	loginName := c.MustGet("name").(string)
	groupNo := c.Param("group_no")
	if groupNo == "" {
		c.ResponseError(errors.New("群编号不能为空"))
		return
	}

	// 验证群是否存在
	groupModel, err := g.getGroupInfo(groupNo)
	if err != nil {
		c.ResponseError(err)
		return
	}

	// 验证是否为群管理者或创建者
	isManager, err := g.db.QueryIsGroupManagerOrCreator(groupNo, loginUID)
	if err != nil {
		g.Error("查询是否是群管理者失败！", zap.Error(err))
		c.ResponseError(errors.New("查询是否是群管理者失败！"))
		return
	}
	if !isManager {
		c.ResponseError(errors.New("只有群管理者才能设置群公告置顶状态！"))
		return
	}

	var req setNoticePinnedReq
	if err := c.BindJSON(&req); err != nil {
		g.Error("数据格式有误！", zap.Error(err))
		c.ResponseError(errors.New("数据格式有误！"))
		return
	}

	if req.Pinned != 0 && req.Pinned != 1 {
		c.ResponseError(errors.New("置顶状态值无效，只能为0或1！"))
		return
	}

	// 获取当前公告内容（用于随 IM 事件一起发送）
	noticeContent := ""
	noticeRecord, err := g.groupService.GetNotice(groupNo)
	if err == nil && noticeRecord != nil {
		noticeContent = noticeRecord.Notice
	}

	// 更新 group_notice 表的 pinned 字段
	err = g.groupService.SetNoticePinned(groupNo, req.Pinned)
	if err != nil {
		g.Error("设置群公告置顶状态失败！", zap.String("groupNo", groupNo), zap.Error(err))
		c.ResponseError(errors.New("设置群公告置顶状态失败！"))
		return
	}

	// 同步更新 group 表的 notice_pinned 字段和 notice 字段（确保 ChannelGet 数据源回调返回最新公告）
	groupModel.NoticePinned = req.Pinned
	if noticeContent != "" {
		groupModel.Notice = noticeContent
	}
	tx, err := g.ctx.DB().Begin()
	if err != nil {
		g.Error("开启事务失败！", zap.Error(err))
		c.ResponseError(errors.New("开启事务失败！"))
		return
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			panic(r)
		}
	}()
	err = g.db.UpdateTx(groupModel, tx)
	if err != nil {
		tx.Rollback()
		g.Error("更新群公告置顶状态失败！", zap.String("groupNo", groupNo), zap.Error(err))
		c.ResponseError(errors.New("更新群公告置顶状态失败！"))
		return
	}
	if err := tx.Commit(); err != nil {
		tx.RollbackUnlessCommitted()
		g.Error("提交事务失败！", zap.Error(err))
		c.ResponseError(errors.New("提交事务失败！"))
		return
	}

	// 发送群公告置顶状态更新事件（携带公告内容，以便客户端直接更新 UI）
	g.ctx.SendGroupUpdate(&config.MsgGroupUpdateReq{
		GroupNo:      groupNo,
		Operator:     loginUID,
		OperatorName: loginName,
		Attr:         common.GroupAttrKeyNoticePinned,
		Data: map[string]string{
			common.GroupAttrKeyNoticePinned: strconv.Itoa(req.Pinned),
			common.GroupAttrKeyNotice:      noticeContent,
		},
	})

	c.ResponseOK()
}

// deleteGroupNotice 删除群公告
func (g *Group) deleteGroupNotice(c *wkhttp.Context) {
	loginUID := c.MustGet("uid").(string)
	loginName := c.MustGet("name").(string)
	groupNo := c.Param("group_no")
	if groupNo == "" {
		c.ResponseError(errors.New("群编号不能为空"))
		return
	}

	// 验证群是否存在
	groupModel, err := g.getGroupInfo(groupNo)
	if err != nil {
		c.ResponseError(err)
		return
	}

	// 验证是否为群管理者或创建者
	isManager, err := g.db.QueryIsGroupManagerOrCreator(groupNo, loginUID)
	if err != nil {
		g.Error("查询是否是群管理者失败！", zap.Error(err))
		c.ResponseError(errors.New("查询是否是群管理者失败！"))
		return
	}
	if !isManager {
		c.ResponseError(errors.New("只有群管理者才能删除群公告！"))
		return
	}

	// 删除 group_notice 表中的公告记录
	err = g.groupService.DeleteNotice(groupNo)
	if err != nil {
		g.Error("删除群公告失败！", zap.String("groupNo", groupNo), zap.Error(err))
		c.ResponseError(errors.New("删除群公告失败！"))
		return
	}

	// 重置 group 表的 notice_pinned 字段为0
	groupModel.NoticePinned = 0
	tx, err := g.ctx.DB().Begin()
	if err != nil {
		g.Error("开启事务失败！", zap.Error(err))
		c.ResponseError(errors.New("开启事务失败！"))
		return
	}
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
			panic(r)
		}
	}()
	err = g.db.UpdateTx(groupModel, tx)
	if err != nil {
		tx.Rollback()
		g.Error("更新群公告置顶状态失败！", zap.String("groupNo", groupNo), zap.Error(err))
		c.ResponseError(errors.New("更新群公告置顶状态失败！"))
		return
	}
	if err := tx.Commit(); err != nil {
		tx.RollbackUnlessCommitted()
		g.Error("提交事务失败！", zap.Error(err))
		c.ResponseError(errors.New("提交事务失败！"))
		return
	}

	// 发送群公告清空事件
	g.ctx.SendGroupUpdate(&config.MsgGroupUpdateReq{
		GroupNo:      groupNo,
		Operator:     loginUID,
		OperatorName: loginName,
		Attr:         common.GroupAttrKeyNotice,
		Data:         map[string]string{common.GroupAttrKeyNotice: ""},
	})

	c.ResponseOK()
}

// ---------- request structs ----------

type setNoticeReq struct {
	Notice     string `json:"notice"`      // 群公告内容
	MessageID  string `json:"message_id"`  // 关联消息ID（可选）
	MessageSeq int64  `json:"message_seq"` // 关联消息Seq（可选）
}

type setNoticePinnedReq struct {
	Pinned int `json:"pinned"` // 是否置顶 0.否 1.是
}
