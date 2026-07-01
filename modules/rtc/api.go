package rtc

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"time"

	"github.com/YiXiang/YiXiangServerLib/common"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/util"
	"github.com/YiXiang/YiXiangServerLib/pkg/wkhttp"
	"github.com/YiXiang/YiXiangServerLib/pkg/log"
	"go.uber.org/zap"
)

// RTC RTC模块
type RTC struct {
	ctx *config.Context
	log.Log
}

// New 创建RTC模块实例
func New(ctx *config.Context) *RTC {
	return &RTC{
		ctx: ctx,
		Log: log.NewTLog("RTC"),
	}
}

// Route 注册路由
func (r *RTC) Route(c *wkhttp.WKHttp) {
	auth := c.Group("/v1", r.ctx.AuthMiddleware(c))
	auth.GET("/rtc/token", r.getToken)

	auth.POST("/rtc/p2p/invoke", r.p2pInvoke)   // invite
	auth.POST("/rtc/p2p/accept", r.p2pAccept)   // accept
	auth.POST("/rtc/p2p/refuse", r.p2pRefuse)   // refuse
	auth.POST("/rtc/p2p/cancel", r.p2pCancel)   // cancel
	auth.POST("/rtc/p2p/hangup", r.p2pHangup)   // hangup
}

// getToken 获取 OWT RTC 通话 Token
func (r *RTC) getToken(c *wkhttp.Context) {
	roomId := c.Query("room_id")
	identity := c.Query("identity")
	name := c.Query("name")

	if roomId == "" {
		c.ResponseError(fmt.Errorf("参数 room_id 不能为空"))
		return
	}
	if identity == "" {
		identity = c.GetLoginUID()
	}
	if name == "" {
		name = identity
	}

	if r.ctx.GetConfig().OWT.Off {
		c.ResponseError(fmt.Errorf("音视频通话功能已关闭"))
		return
	}

	serviceID := r.ctx.GetConfig().OWT.ServiceID
	serviceKey := r.ctx.GetConfig().OWT.ServiceKey
	owtURL := r.ctx.GetConfig().OWT.URL

	if owtURL == "" || serviceID == "" || serviceKey == "" {
		r.Error("OWT 配置不完整", zap.String("owt_url", owtURL), zap.String("service_id", serviceID))
		c.ResponseError(fmt.Errorf("音视频服务未正确配置，请联系管理员"))
		return
	}

	token, err := generateOWTToken(roomId, identity, name, serviceID, serviceKey, owtURL)
	if err != nil {
		r.Error("生成 OWT Token 失败", zap.Error(err), zap.String("room_id", roomId), zap.String("identity", identity))
		c.ResponseError(fmt.Errorf("生成通话凭证失败: %v", err))
		return
	}

	c.Response(&tokenResult{
		Token: token,
		WsURL: owtURL,
	})
}

type tokenResult struct {
	Token string `json:"token"`
	WsURL string `json:"ws_url"`
}

// generateOWTToken 生成 OWT JWT Token
// OWT 使用 HMAC-SHA256 签名，参考 OWT 官方文档
func generateOWTToken(roomId, identity, name, serviceID, serviceKey, owtURL string) (string, error) {
	now := time.Now()
	expireAt := now.Add(6 * time.Hour)

	// OWT JWT Claims
	claims := map[string]interface{}{
		"aud":         owtURL,
		"iss":         serviceID,
		"sub":         roomId,
		"jti":         fmt.Sprintf("%d-%d", now.UnixNano(), now.UnixMicro()),
		"nbf":         now.Unix(),
		"iat":         now.Unix(),
		"exp":         expireAt.Unix(),
		"participant": identity,
		"name":        name,
		"permissions": []string{
			"publish",
			"subscribe",
			"sendRoomMessage",
			"receiveRoomMessage",
		},
	}

	claimsJSON, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("序列化 claims 失败: %v", err)
	}

	header := map[string]string{
		"alg": "HS256",
		"typ": "JWT",
	}
	headerJSON, err := json.Marshal(header)
	if err != nil {
		return "", fmt.Errorf("序列化 header 失败: %v", err)
	}

	headerB64 := base64.RawURLEncoding.EncodeToString(headerJSON)
	claimsB64 := base64.RawURLEncoding.EncodeToString(claimsJSON)

	signingInput := headerB64 + "." + claimsB64
	h := hmac.New(sha256.New, []byte(serviceKey))
	h.Write([]byte(signingInput))
	signature := base64.RawURLEncoding.EncodeToString(h.Sum(nil))

	return signingInput + "." + signature, nil
}

// ==================== P2P 语音通话信令接口 ====================

// p2pInvokeReq 发起通话请求体
type p2pInvokeReq struct {
	CallType int    `json:"call_type"` // 0=语音, 1=视频
	ToUID    string `json:"to_uid"`
}

// p2pAcceptReq 接听请求体
type p2pAcceptReq struct {
	CallType int    `json:"call_type"`
	FromUID  string `json:"from_uid"`
}

// p2pRefuseReq 拒绝请求体
type p2pRefuseReq struct {
	CallType int    `json:"call_type"`
	FromUID  string `json:"uid"`
}

// p2pCancelReq 取消请求体
type p2pCancelReq struct {
	CallType int    `json:"call_type"`
	FromUID  string `json:"uid"`
}

// p2pHangupReq 挂断请求体
type p2pHangupReq struct {
	CallType int    `json:"call_type"`
	FromUID  string `json:"uid"`
	Second   int    `json:"second"`
	IsCaller int    `json:"is_caller"` // 1=主叫, 0=被叫
}

// p2pInvoke 发起通话（call_invite）
func (r *RTC) p2pInvoke(c *wkhttp.Context) {
	loginUID := c.GetLoginUID()
	var req p2pInvokeReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(err)
		return
	}
	if req.ToUID == "" {
		c.ResponseError(fmt.Errorf("to_uid 不能为空"))
		return
	}
	if loginUID == req.ToUID {
		c.ResponseError(fmt.Errorf("不能给自己打电话"))
		return
	}

	roomID := fmt.Sprintf("%s_%s_%d", loginUID, req.ToUID, time.Now().Unix())

	payload := map[string]interface{}{
		"cmd":         "rtc.p2p.invoke",
		"type":        9996, // wk_video_call_received
		"room_id":     roomID,
		"caller":      loginUID,
		"caller_name": "",
		"call_type":   req.CallType,
		"channel_id":   req.ToUID,
		"channel_type": common.ChannelTypePerson.Uint8(),
		"action":      "call_invite",
		"callee":      req.ToUID,
		"timestamp":   time.Now().Unix(),
	}

	err := r.ctx.SendMessage(&config.MsgSendReq{
		Header: config.MsgHeader{
			RedDot:    1,
			NoPersist: 1,
		},
		FromUID:     loginUID,
		ChannelID:   req.ToUID,
		ChannelType: common.ChannelTypePerson.Uint8(),
		Payload:     []byte(util.ToJson(payload)),
	})
	if err != nil {
		r.Error("发送 call_invite 消息失败", zap.Error(err), zap.String("from", loginUID), zap.String("to", req.ToUID))
		c.ResponseError(fmt.Errorf("发送通话邀请失败"))
		return
	}

	r.Info("P2P call invite sent", zap.String("from", loginUID), zap.String("to", req.ToUID), zap.Int("call_type", req.CallType))
	c.ResponseOK()
}

// p2pAccept 接听通话（accept）
func (r *RTC) p2pAccept(c *wkhttp.Context) {
	loginUID := c.GetLoginUID()
	var req p2pAcceptReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(err)
		return
	}
	if req.FromUID == "" {
		c.ResponseError(fmt.Errorf("from_uid 不能为空"))
		return
	}

	roomID := fmt.Sprintf("%s_%s_%d", req.FromUID, loginUID, time.Now().Unix())

	payload := map[string]interface{}{
		"cmd":         "rtc.p2p.invoke",
		"type":        9998, // wk_video_call_accept
		"room_id":     roomID,
		"caller":      req.FromUID,
		"caller_name": "",
		"call_type":   req.CallType,
		"channel_id":   req.FromUID,
		"channel_type": common.ChannelTypePerson.Uint8(),
		"action":      "accept",
		"callee":      req.FromUID,
		"timestamp":   time.Now().Unix(),
	}

	err := r.ctx.SendMessage(&config.MsgSendReq{
		Header: config.MsgHeader{
			RedDot:    1,
			NoPersist: 1,
		},
		FromUID:     loginUID,
		ChannelID:   req.FromUID,
		ChannelType: common.ChannelTypePerson.Uint8(),
		Payload:     []byte(util.ToJson(payload)),
	})
	if err != nil {
		r.Error("发送 call_accept 消息失败", zap.Error(err))
		c.ResponseError(fmt.Errorf("发送接听响应失败"))
		return
	}

	r.Info("P2P call accept sent", zap.String("from", loginUID), zap.String("to", req.FromUID))
	c.ResponseOK()
}

// p2pRefuse 拒绝通话（refuse）
func (r *RTC) p2pRefuse(c *wkhttp.Context) {
	loginUID := c.GetLoginUID()
	var req p2pRefuseReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(err)
		return
	}
	if req.FromUID == "" {
		c.ResponseError(fmt.Errorf("uid 不能为空"))
		return
	}

	payload := map[string]interface{}{
		"cmd":         "rtc.p2p.invoke",
		"type":        9997, // wk_video_call_refuse
		"call_type":   req.CallType,
		"channel_id":   req.FromUID,
		"channel_type": common.ChannelTypePerson.Uint8(),
		"action":      "refuse",
		"from_uid":    loginUID,
		"callee":      req.FromUID,
		"timestamp":   time.Now().Unix(),
	}

	err := r.ctx.SendMessage(&config.MsgSendReq{
		Header: config.MsgHeader{
			RedDot:    1,
			NoPersist: 1,
		},
		FromUID:     loginUID,
		ChannelID:   req.FromUID,
		ChannelType: common.ChannelTypePerson.Uint8(),
		Payload:     []byte(util.ToJson(payload)),
	})
	if err != nil {
		r.Error("发送 call_refuse 消息失败", zap.Error(err))
		c.ResponseError(fmt.Errorf("发送拒绝响应失败"))
		return
	}

	// 向主叫发送拒绝结果消息（type=9989，持久化，聊天页展示）
	err = r.ctx.SendRTCCallResult(config.P2pRtcMessageReq{
		FromUID:    loginUID,
		ToUID:      req.FromUID,
		CallType:   common.RTCCallType(req.CallType),
		ResultType: common.RTCResultTypeRefuse,
		Second:     0,
	})
	if err != nil {
		r.Error("发送拒绝通话结果消息失败", zap.Error(err))
	}

	r.Info("P2P call refuse sent", zap.String("from", loginUID), zap.String("to", req.FromUID))
	c.ResponseOK()
}

// p2pCancel 取消通话（cancel，被叫未接时主叫取消）
func (r *RTC) p2pCancel(c *wkhttp.Context) {
	loginUID := c.GetLoginUID()
	var req p2pCancelReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(err)
		return
	}
	if req.FromUID == "" {
		c.ResponseError(fmt.Errorf("uid 不能为空"))
		return
	}

	payload := map[string]interface{}{
		"cmd":         "rtc.p2p.invoke",
		"type":        9995, // wk_video_call_missed
		"call_type":   req.CallType,
		"channel_id":   req.FromUID,
		"channel_type": common.ChannelTypePerson.Uint8(),
		"action":      "cancel",
		"from_uid":    loginUID,
		"callee":      req.FromUID,
		"timestamp":   time.Now().Unix(),
	}

	err := r.ctx.SendMessage(&config.MsgSendReq{
		Header: config.MsgHeader{
			RedDot:    1,
			NoPersist: 1,
		},
		FromUID:     loginUID,
		ChannelID:   req.FromUID,
		ChannelType: common.ChannelTypePerson.Uint8(),
		Payload:     []byte(util.ToJson(payload)),
	})
	if err != nil {
		r.Error("发送 call_cancel 消息失败", zap.Error(err))
		c.ResponseError(fmt.Errorf("发送取消响应失败"))
		return
	}

	// 向被叫发送未接听结果消息（type=9989，持久化，聊天页展示）
	// 使用 resultType=missed 而非 cancel：被叫看到"未接听"，语义更准确
	err = r.ctx.SendRTCCallResult(config.P2pRtcMessageReq{
		FromUID:    loginUID,
		ToUID:      req.FromUID,
		CallType:   common.RTCCallType(req.CallType),
		ResultType: common.RTCResultTypeMissed,
		Second:     0,
	})
	if err != nil {
		r.Error("发送取消通话结果消息失败", zap.Error(err))
	}

	r.Info("P2P call cancel sent", zap.String("from", loginUID), zap.String("to", req.FromUID))
	c.ResponseOK()
}

// p2pHangup 挂断通话（hangup）
func (r *RTC) p2pHangup(c *wkhttp.Context) {
	loginUID := c.GetLoginUID()
	var req p2pHangupReq
	if err := c.BindJSON(&req); err != nil {
		c.ResponseError(err)
		return
	}
	if req.FromUID == "" {
		c.ResponseError(fmt.Errorf("uid 不能为空"))
		return
	}

	payload := map[string]interface{}{
		"cmd":         "rtc.p2p.invoke",
		"type":        9999, // wk_video_call_hangup
		"call_type":   req.CallType,
		"second":       req.Second,
		"channel_id":   req.FromUID,
		"channel_type": common.ChannelTypePerson.Uint8(),
		"action":      "hangup",
		"from_uid":    loginUID,
		"callee":      req.FromUID,
		"timestamp":   time.Now().Unix(),
	}

	err := r.ctx.SendMessage(&config.MsgSendReq{
		Header: config.MsgHeader{
			RedDot:    1,
			NoPersist: 1,
		},
		FromUID:     loginUID,
		ChannelID:   req.FromUID,
		ChannelType: common.ChannelTypePerson.Uint8(),
		Payload:     []byte(util.ToJson(payload)),
	})
	if err != nil {
		r.Error("发送 call_hangup 消息失败", zap.Error(err))
		c.ResponseError(fmt.Errorf("发送挂断响应失败"))
		return
	}

	// 向对方发送挂断结果消息（type=9989，持久化，聊天页展示）
	// is_caller=1 表示主叫挂断，对方看到"未接听"；is_caller=0 表示被叫挂断，对方看到"通话时长"
	var resultType common.RTCResultType
	if req.IsCaller == 1 {
		resultType = common.RTCResultTypeMissed
	} else {
		resultType = common.RTCResultTypeHangup
	}
	err = r.ctx.SendRTCCallResult(config.P2pRtcMessageReq{
		FromUID:    loginUID,
		ToUID:      req.FromUID,
		CallType:   common.RTCCallType(req.CallType),
		ResultType: resultType,
		Second:     req.Second,
	})
	if err != nil {
		r.Error("发送挂断通话结果消息失败", zap.Error(err))
	}

	r.Info("P2P call hangup sent", zap.String("from", loginUID), zap.String("to", req.FromUID), zap.Int("second", req.Second))
	c.ResponseOK()
}
