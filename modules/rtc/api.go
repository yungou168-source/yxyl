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

// getToken 获取 LiveKit RTC 通话 Token
func (r *RTC) getToken(c *wkhttp.Context) {
	roomId := c.Query("room_id")
	identity := c.Query("identity")
	name := c.Query("name")

	if roomId == "" {
		c.ResponseError(fmt.Errorf("参数 room_id 不能为空"))
		return
	}
	// identity 默认为当前登录用户
	if identity == "" {
		identity = c.GetLoginUID()
	}
	if name == "" {
		name = identity
	}

	if r.ctx.GetConfig().Livekit.Off {
		c.ResponseError(fmt.Errorf("音视频通话功能已关闭"))
		return
	}

	wsUrl := r.ctx.GetConfig().Livekit.URL
	apiKey := r.ctx.GetConfig().Livekit.APIKey
	apiSecret := r.ctx.GetConfig().Livekit.APISecret

	if wsUrl == "" || apiKey == "" || apiSecret == "" {
		r.Error("LiveKit 配置不完整", zap.String("ws_url", wsUrl), zap.String("api_key", apiKey))
		c.ResponseError(fmt.Errorf("音视频服务未正确配置，请联系管理员"))
		return
	}

	token, err := generateLiveKitToken(roomId, identity, name, apiKey, apiSecret)
	if err != nil {
		r.Error("生成 LiveKit Token 失败", zap.Error(err), zap.String("room_id", roomId), zap.String("identity", identity))
		c.ResponseError(fmt.Errorf("生成通话凭证失败: %v", err))
		return
	}

	c.Response(&tokenResult{
		Token: token,
		WsURL: wsUrl,
	})
}

type tokenResult struct {
	Token string `json:"token"`
	WsURL string `json:"ws_url"`
}

// generateLiveKitToken 生成 LiveKit JWT Token
// LiveKit JWT Claims 规范参考: https://docs.livekit.io/server-sdk-go/token/
func generateLiveKitToken(roomId, identity, name, apiKey, apiSecret string) (string, error) {
	now := time.Now()
	expireAt := now.Add(6 * time.Hour)

	// LiveKit JWT Claims (snake_case JSON 字段，与 LiveKit Server SDK 规范一致)
	claims := map[string]interface{}{
		"aud":  "livekit",
		"iss":  apiKey,
		"sub":  identity,
		"jti":  fmt.Sprintf("%d-%d", now.UnixNano(), now.UnixMicro()),
		"nbf":  now.Unix(),
		"iat":  now.Unix(),
		"exp":  expireAt.Unix(),
		"room": roomId,
		"grants": map[string]interface{}{
			"room":      roomId,
			"room_join": true,
			"metadata":  fmt.Sprintf(`{"name":"%s"}`, name),
			"video": map[string]interface{}{
				"room_admin":    false,
				"room_join":     true,
				"can_publish":   true,
				"can_subscribe": true,
			},
			"audio": map[string]interface{}{
				"room_admin":    false,
				"room_join":     true,
				"can_publish":   true,
				"can_subscribe": true,
			},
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
	h := hmac.New(sha256.New, []byte(apiSecret))
	h.Write([]byte(signingInput))
	signature := base64.RawURLEncoding.EncodeToString(h.Sum(nil))

	return signingInput + "." + signature, nil
}
