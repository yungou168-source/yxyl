package webhook

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/YiXiang/YiXiangServer/modules/user"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/log"
	"github.com/YiXiang/YiXiangServerLib/pkg/network"
	"go.uber.org/zap"
)

// JiguangPush 极光推送
type JiguangPush struct {
	appKey    string
	appSecret string
	log.Log
}

// NewJiguangPush NewJiguangPush
func NewJiguangPush(appKey string, appSecret string) *JiguangPush {
	return &JiguangPush{
		appKey:    appKey,
		appSecret: appSecret,
		Log:       log.NewTLog("JiguangPush"),
	}
}

// JiguangPayload 极光负载
type JiguangPayload struct {
	Payload
	msgSeq string
}

// NewJiguangPayload NewJiguangPayload
func NewJiguangPayload(payloadInfo *PayloadInfo, msgSeq string) *JiguangPayload {
	return &JiguangPayload{
		Payload: payloadInfo.toPayload(),
		msgSeq:  msgSeq,
	}
}

// GetPayload 获取推送负载
func (j *JiguangPush) GetPayload(msg msgOfflineNotify, ctx *config.Context, toUser *user.Resp) (Payload, error) {
	payloadInfo, err := ParsePushInfo(msg, ctx, toUser)
	if err != nil {
		return nil, err
	}
	return NewJiguangPayload(payloadInfo, fmt.Sprintf("%d", msg.MessageSeq)), nil
}

// Push 推送
func (j *JiguangPush) Push(deviceToken string, payload Payload) error {
	jiguangPayload := payload.(*JiguangPayload)

	body := map[string]interface{}{
		"platform": "android",
		"audience": map[string]interface{}{
			"registration_id": []string{deviceToken},
		},
		"notification": map[string]interface{}{
			"android": map[string]interface{}{
				"alert":    jiguangPayload.GetContent(),
				"title":    jiguangPayload.GetTitle(),
				"builder_id": 1,
				"style":    1,
				"extras": map[string]interface{}{
					"msg_seq": jiguangPayload.msgSeq,
				},
			},
		},
		"message": map[string]interface{}{
			"msg_content": jiguangPayload.GetContent(),
			"title":       jiguangPayload.GetTitle(),
			"content_type": "text",
		},
		"options": map[string]interface{}{
			"time_to_live": 0,
		},
	}

	bodyBytes, err := json.Marshal(body)
	if err != nil {
		return err
	}

	auth := base64.StdEncoding.EncodeToString([]byte(fmt.Sprintf("%s:%s", j.appKey, j.appSecret)))
	headers := map[string]string{
		"Authorization":    fmt.Sprintf("Basic %s", auth),
		"Content-Type":     "application/json",
		"Connection":       "Keep-Alive",
		"Charset":          "UTF-8",
	}

	resp, err := network.Post("https://api.jiguang.cn/v3/push", bodyBytes, headers)
	if err != nil {
		return err
	}

	j.Debug("极光推送返回", zap.Any("data", resp))

	if resp == nil {
		return errors.New("极光推送响应为空")
	}

	if resp.StatusCode >= 400 {
		return fmt.Errorf("极光推送失败: status=%d body=%s", resp.StatusCode, resp.Body)
	}

	var result map[string]interface{}
	if err := json.Unmarshal([]byte(resp.Body), &result); err != nil {
		return err
	}

	if code, ok := result["code"].(float64); ok && code != 0 {
		errMsg := ""
		if msg, ok := result["message"].(string); ok {
			errMsg = msg
		}
		return fmt.Errorf("极光推送失败: code=%.0f message=%s", code, errMsg)
	}

	if _, ok := result["error"]; ok {
		return fmt.Errorf("极光推送失败: %v", result["error"])
	}

	return nil
}
