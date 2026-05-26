package message

import (
	"context"

	"errors"
	"github.com/WuKongIM/WuKongIM/pkg/wklog"

	"fmt"

	"sync"

	"time"

	channelmembers "github.com/WuKongIM/WuKongIM/internal/contracts/channelmembers"

	runtimechannelid "github.com/WuKongIM/WuKongIM/internal/runtime/channelid"

	"github.com/WuKongIM/WuKongIM/pkg/protocol/frame"

	metadb "github.com/WuKongIM/WuKongIM/pkg/slot/meta"
)

// SendLimitConfig 发言频率限制配置

type SendLimitConfig struct {
	ChannelID string // 频道ID

	ChannelType uint8 // 频道类型

	FromUID string // 用户UID

	OrgSendLimit int // 机构（群）级别的发言频率限制（0表示不限制）

	MemberLimit int // 成员个人发言频率限制（0表示使用机构默认值）

	WindowSecs int64 // 时间窗口秒数

}

// SendLimitItem 发言限制记录项

type SendLimitItem struct {
	Count int

	StartTime time.Time
}

func (s *SendLimitItem) isExpired(windowSecs int64) bool {

	return time.Since(s.StartTime) > time.Duration(windowSecs)*time.Second

}

// SendLimitManager 发言频率限制管理器

type SendLimitManager struct {
	mu sync.RWMutex

	limits map[string]*SendLimitItem // key: "channelID:channelType:fromUID"

	stopChan chan struct{}
}

var (
	globalLimitMgr *SendLimitManager

	globalLimitMgrOnce sync.Once
)

// GetGlobalSendLimitManager 获取全局发言频率限制管理器（单例）

func GetGlobalSendLimitManager() *SendLimitManager {

	globalLimitMgrOnce.Do(func() {

		globalLimitMgr = &SendLimitManager{

			limits: make(map[string]*SendLimitItem),

			stopChan: make(chan struct{}),
		}

		go globalLimitMgr.cleanupLoop()

	})

	return globalLimitMgr

}

func (m *SendLimitManager) cleanupLoop() {

	ticker := time.NewTicker(time.Minute)

	defer ticker.Stop()

	for {

		select {

		case <-ticker.C:

			m.cleanup()

		case <-m.stopChan:

			return

		}

	}

}

func (m *SendLimitManager) cleanup() {

	m.mu.Lock()

	defer m.mu.Unlock()

	const windowSecs = 60

	for key, item := range m.limits {

		if item.isExpired(windowSecs) {

			delete(m.limits, key)

		}

	}

}

func (m *SendLimitManager) Stop() {

	if m.stopChan != nil {

		close(m.stopChan)

	}

}

func (m *SendLimitManager) key(channelID string, channelType uint8, fromUID string) string {

	return fmt.Sprintf("%s:%d:%s", channelID, channelType, fromUID)

}

// Allow 检查是否允许发言（基于机构限制或成员个人限制）

func (m *SendLimitManager) Allow(conf *SendLimitConfig) bool {

	// 取有效限制值：成员个人限制 > 机构默认限制

	limit := conf.OrgSendLimit

	if conf.MemberLimit > 0 {

		limit = conf.MemberLimit

	}

	if limit <= 0 {

		return true // 不限制

	}

	m.mu.Lock()

	defer m.mu.Unlock()

	k := m.key(conf.ChannelID, conf.ChannelType, conf.FromUID)

	item, exists := m.limits[k]

	windowSecs := conf.WindowSecs

	if !exists || item.isExpired(windowSecs) {

		m.limits[k] = &SendLimitItem{

			Count: 1,

			StartTime: time.Now(),
		}

		return true

	}

	if item.Count >= limit {

		return false

	}

	item.Count++

	return true

}

// Remaining 返回剩余发言次数

func (m *SendLimitManager) Remaining(conf *SendLimitConfig) int {

	limit := conf.OrgSendLimit

	if conf.MemberLimit > 0 {

		limit = conf.MemberLimit

	}

	if limit <= 0 {

		return -1 // 不限制

	}

	m.mu.RLock()

	defer m.mu.RUnlock()

	k := m.key(conf.ChannelID, conf.ChannelType, conf.FromUID)

	item, exists := m.limits[k]

	windowSecs := conf.WindowSecs

	if !exists || item.isExpired(windowSecs) {

		return limit

	}

	remaining := limit - item.Count

	if remaining < 0 {

		return 0

	}

	return remaining

}

// Reset 重置限制

func (m *SendLimitManager) Reset(channelID string, channelType uint8, fromUID string) {

	m.mu.Lock()

	defer m.mu.Unlock()

	delete(m.limits, m.key(channelID, channelType, fromUID))

}

func (a *App) checkSendPermission(ctx context.Context, cmd SendCommand) (frame.ReasonCode, error) {

	if a == nil || a.permissions == nil {

		return frame.ReasonSuccess, nil

	}

	if a.systemUIDs != nil && a.systemUIDs.IsSystemUID(cmd.FromUID) {

		return frame.ReasonSuccess, nil

	}

	if reason, err := a.checkSenderSendPermission(ctx, cmd.FromUID); reason != frame.ReasonSuccess || err != nil {

		return reason, err

	}

	if a.systemDeviceID != "" && cmd.DeviceID == a.systemDeviceID {

		return frame.ReasonSuccess, nil

	}

	switch cmd.ChannelType {

	case frame.ChannelTypePerson:

		return a.checkPersonSendPermission(ctx, cmd)

	case frame.ChannelTypeGroup:

		return a.checkGroupSendPermission(ctx, cmd)

	case frame.ChannelTypeInfo, frame.ChannelTypeCustomerService:

		return frame.ReasonSuccess, nil

	case frame.ChannelTypeAgent:

		return a.checkAgentSendPermission(cmd)

	case frame.ChannelTypeVisitors:

		return a.checkVisitorsSendPermission(ctx, cmd)

	default:

		return frame.ReasonSuccess, nil

	}

}

func (a *App) checkSenderSendPermission(ctx context.Context, fromUID string) (frame.ReasonCode, error) {

	ch, err := a.permissions.GetChannelForPermission(ctx, fromUID, int64(frame.ChannelTypePerson))

	if errors.Is(err, metadb.ErrNotFound) {

		return frame.ReasonSuccess, nil

	}

	if err != nil {

		return frame.ReasonSystemError, err

	}

	if ch.SendBan != 0 {

		return frame.ReasonSendBan, nil

	}

	return frame.ReasonSuccess, nil

}

func (a *App) checkGroupSendPermission(ctx context.Context, cmd SendCommand) (frame.ReasonCode, error) {
	ch, err := a.permissions.GetChannelForPermission(ctx, cmd.ChannelID, int64(cmd.ChannelType))
	if err != nil {
		if errors.Is(err, metadb.ErrNotFound) {
			return frame.ReasonChannelNotExist, nil
		}
		return frame.ReasonSystemError, err
	}
	if ch.Ban != 0 {
		return frame.ReasonBan, nil
	}
	if ch.Disband != 0 {
		return frame.ReasonDisband, nil
	}

	// 检查发言频率限制
	if reason, err := a.checkGroupSendLimit(ctx, cmd); reason != frame.ReasonSuccess || err != nil {
		return reason, err
	}

	return a.checkCommonMemberPermission(ctx, channelmembers.ChannelKey{ChannelID: cmd.ChannelID, ChannelType: cmd.ChannelType}, cmd.FromUID)
}

// checkGroupSendLimit 检查群发言频率限制

// 优先级：成员个人限制 > 机构（群）默认限制 > 硬编码默认值(5)

// 成员个人限制和机构默认限制均从 TangSengDaoDaoServer 获取

func (a *App) checkGroupSendLimit(ctx context.Context, cmd SendCommand) (frame.ReasonCode, error) {

	// 从 TangSengDaoDaoServer 获取群和成员的发言频率限制

	orgLimit, memberLimit := a.fetchGroupSendLimits(cmd.ChannelID, cmd.FromUID)

	// 取有效限制值：成员个人限制 > 机构默认限制

	limit := orgLimit

	if memberLimit > 0 {

		limit = memberLimit

	}

	if limit <= 0 {

		return frame.ReasonSuccess, nil // 不限制

	}

	// 使用全局限制管理器

	limitMgr := GetGlobalSendLimitManager()

	conf := &SendLimitConfig{

		ChannelID: cmd.ChannelID,

		ChannelType: cmd.ChannelType,

		FromUID: cmd.FromUID,

		OrgSendLimit: orgLimit,

		MemberLimit: memberLimit,

		WindowSecs: 60, // 1分钟时间窗口

	}

	if !limitMgr.Allow(conf) {

		return frame.ReasonRateLimit, nil

	}

	return frame.ReasonSuccess, nil

}

// fetchGroupSendLimits 从 TangSengDaoDaoServer 获取群和成员的发言频率限制

// 第一个返回值：机构（群）默认限制（0表示不限制）

// 第二个返回值：成员个人限制（0表示使用机构默认值）

func (a *App) fetchGroupSendLimits(groupNo, fromUID string) (orgLimit int, memberLimit int) {

	// 默认值：机构5次/分钟，成员0（跟随机构）

	orgLimit = 5

	memberLimit = 0

	// 通过 HTTP 调用 TangSengDaoDaoServer API 获取限制配置

	resp, err := a.fetchGroupMemberLimitFromServer(groupNo, fromUID)

	if err != nil {

		a.sendLogger().Warn("fetchGroupSendLimits failed", wklog.String("groupNo", groupNo), wklog.String("uid", fromUID), wklog.Error(err))

		return orgLimit, memberLimit

	}

	if resp != nil {

		if resp.OrgSendLimit >= 0 {

			orgLimit = resp.OrgSendLimit

		}

		if resp.MemberLimit >= 0 {

			memberLimit = resp.MemberLimit

		}

	}

	return orgLimit, memberLimit

}

// GroupMemberSendLimitResp 群成员发言频率限制响应

type GroupMemberSendLimitResp struct {
	OrgSendLimit int `json:"org_send_limit"` // 机构（群）默认限制

	MemberLimit int `json:"member_limit"` // 成员个人限制

}

// fetchGroupMemberLimitFromServer 调用 TangSengDaoDaoServer API

func (a *App) fetchGroupMemberLimitFromServer(groupNo, uid string) (*GroupMemberSendLimitResp, error) {

	return a.fetchGroupMemberSendLimit(groupNo, uid)

}

// internalFetchGroupSendLimit 内部实现：兼容原方法签名

func (a *App) internalFetchGroupSendLimit(groupNo, uid string) (*GroupMemberSendLimitResp, error) {

	return a.fetchGroupMemberSendLimit(groupNo, uid)

}

func (a *App) checkCommonMemberPermission(ctx context.Context, key channelmembers.ChannelKey, fromUID string) (frame.ReasonCode, error) {

	channelType := int64(key.ChannelType)

	denied, err := a.permissions.ContainsChannelSubscriber(ctx, channelmembers.DenylistChannelID(key), channelType, fromUID)

	if err != nil {

		return frame.ReasonSystemError, err

	}

	if denied {

		return frame.ReasonInBlacklist, nil

	}

	subscriber, err := a.permissions.ContainsChannelSubscriber(ctx, key.ChannelID, channelType, fromUID)

	if err != nil {

		return frame.ReasonSystemError, err

	}

	if !subscriber {

		return frame.ReasonSubscriberNotExist, nil

	}

	allowID := channelmembers.AllowlistChannelID(key)

	hasAllowlist, err := a.permissions.HasChannelSubscribers(ctx, allowID, channelType)

	if err != nil {

		return frame.ReasonSystemError, err

	}

	if !hasAllowlist {

		return frame.ReasonSuccess, nil

	}

	allowed, err := a.permissions.ContainsChannelSubscriber(ctx, allowID, channelType, fromUID)

	if err != nil {

		return frame.ReasonSystemError, err

	}

	if !allowed {

		return frame.ReasonNotInWhitelist, nil

	}

	return frame.ReasonSuccess, nil

}

func (a *App) checkAgentSendPermission(cmd SendCommand) (frame.ReasonCode, error) {

	uid, agentUID, err := runtimechannelid.DecodeAgentChannel(cmd.ChannelID)

	if err != nil {

		return 0, err

	}

	if cmd.FromUID == uid || cmd.FromUID == agentUID {

		return frame.ReasonSuccess, nil

	}

	return frame.ReasonNotAllowSend, nil

}

func (a *App) checkVisitorsSendPermission(ctx context.Context, cmd SendCommand) (frame.ReasonCode, error) {

	if cmd.FromUID == cmd.ChannelID {

		return frame.ReasonSuccess, nil

	}

	key := channelmembers.ChannelKey{ChannelID: cmd.ChannelID, ChannelType: frame.ChannelTypeCustomerService}

	return a.checkCommonMemberPermission(ctx, key, cmd.FromUID)

}

func (a *App) checkPersonSendPermission(ctx context.Context, cmd SendCommand) (frame.ReasonCode, error) {

	left, right, err := runtimechannelid.DecodePersonChannel(cmd.ChannelID)

	if err != nil {

		return 0, err

	}

	receiver := right

	if cmd.FromUID == right {

		receiver = left

	}

	if a.systemUIDs != nil && a.systemUIDs.IsSystemUID(receiver) {

		return frame.ReasonSuccess, nil

	}

	key := channelmembers.ChannelKey{ChannelID: receiver, ChannelType: frame.ChannelTypePerson}

	denied, err := a.permissions.ContainsChannelSubscriber(ctx, channelmembers.DenylistChannelID(key), int64(frame.ChannelTypePerson), cmd.FromUID)

	if err != nil {

		return frame.ReasonSystemError, err

	}

	if denied {

		return frame.ReasonInBlacklist, nil

	}

	if !a.personWhitelistEnabled {

		return frame.ReasonSuccess, nil

	}

	allowed, err := a.permissions.ContainsChannelSubscriber(ctx, channelmembers.AllowlistChannelID(key), int64(frame.ChannelTypePerson), cmd.FromUID)

	if err != nil {

		return frame.ReasonSystemError, err

	}

	if !allowed {

		return frame.ReasonNotInWhitelist, nil

	}

	return frame.ReasonSuccess, nil

}
