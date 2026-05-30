package rtc

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"time"

	"github.com/YiXiang/YiXiangServerLib/config"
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
	auth := c.Group("/v1/user", r.ctx.AuthMiddleware(c))
	auth.GET("/rtc/token", r.getToken)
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
