# 颐享养老 API 文档补充说明

本文档补充说明图片发送、语音消息、语音通话等相关接口的参数说明。

---

## 一、图片消息接口

### 1.1 图片上传流程

图片**通过 TangSengDaoDaoServer 服务器中转**上传到 MinIO 存储。

```
前端 → TangSengDaoDaoServer → MinIO
```

**Step 1: 获取上传地址**

```
GET /v1/file/upload?path=/chat/{channelID}/xxx.jpg&type=chat
```

**请求参数：**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| path | string | 是 | 文件存储路径，建议格式：`/chat/{channelID}/xxx.jpg` |
| type | string | 是 | 文件类型，聊天图片固定为 `chat` |

**响应参数：**

| 参数 | 类型 | 说明 |
|------|------|------|
| url | string | 上传地址 |
| path | string | 文件路径 |

**响应示例：**
```json
{
  "code": 0,
  "data": {
    "url": "https://api.backback.org/file/upload?type=chat&path=/chat/abc123/xxx.jpg",
    "path": "file/preview/chat/abc123/xxx.jpg"
  }
}
```

---

**Step 2: 上传图片文件**

```
POST /v1/file/upload?path=/chat/{channelID}/xxx.jpg&type=chat
Content-Type: multipart/form-data
```

**请求参数：**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| file | binary | 是 | 图片二进制数据 |

**响应参数：**

| 参数 | 类型 | 说明 |
|------|------|------|
| path | string | 文件访问路径，格式：`file/preview/chat/xxx/xxx.jpg` |

**响应示例：**
```json
{
  "code": 0,
  "data": {
    "path": "file/preview/chat/abc123/xxx.jpg"
  }
}
```

---

**Step 3: 发送图片消息**

通过 WebSocket 发送消息，设置 `content_type` 和 `payload`：

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| content_type | integer | 是 | 固定为 `2`（图片消息） |
| payload | object | 是 | 图片消息内容 |

**payload 结构：**

```json
{
  "width": 1920,      // number, 图片宽度(px)
  "height": 1080,     // number, 图片高度(px)
  "url": "file/preview/chat/abc123/xxx.jpg"   // string, 图片路径
}
```

---

### 1.2 图片访问（预览）

```
GET /v1/file/preview/{path}
```

**说明：** 实际访问时 `/v1/file/preview/{path}` 会自动去除 `file/preview/` 前缀后访问 MinIO 存储。

**示例：**
```
GET /v1/file/preview/file/preview/chat/abc123/xxx.jpg
```

---

### 1.3 fileType 存储路径对照表

| fileType | 存储路径前缀 | 说明 |
|----------|------------|------|
| `chat` | `chat/{channelID}/` | 聊天消息图片 |
| `report` | `report/` | 举报相关文件 |
| `common` | `common/` | 通用文件 |
| `chatbg` | `chat_bg/` | 聊天背景图 |
| `moment` | `moment/{uid}/` | 朋友圈图片 |
| `sticker` | `sticker/{uid}/` | 自定义表情包 |
| `workplacebanner` | `workplace_banner/` | 工作台横幅 |
| `workplaceappicon` | `workplace_appicon/` | 工作台应用图标 |
| `download` | `download/` | 下载类文件 |

---

## 二、语音消息接口

### 2.1 语音消息 Payload 结构

当 `content_type = 4` (Voice) 时，通过 WebSocket 发送消息，`payload` 结构如下：

```json
{
  "url": "file/preview/chat/abc123/voice.amr",   // string, 语音文件下载地址
  "timeTrad": 30,                               // number, 语音秒长(秒)
  "waveform": "base64编码的波纹数据"               // string, base64编码的语音波纹数据
}
```

| 参数 | 类型 | 说明 |
|------|------|------|
| url | string | 语音文件在 MinIO 中的存储路径 |
| timeTrad | number | 语音消息时长，单位：秒 |
| waveform | string | 语音波纹数据，base64 编码 |

### 2.2 语音消息已读标记

```
PUT /v1/message/voicereaded
```

**请求参数：**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| channel_id | string | 是 | 频道ID |
| channel_type | integer | 是 | 频道类型 (1=单聊, 2=群聊) |
| message_id | string | 是 | 消息ID |

**响应参数：**

| 参数 | 类型 | 说明 |
|------|------|------|
| voice_status | integer | 语音消息是否已读 (1=是) |

---

## 三、消息类型对照表

| content_type | 类型名称 | 说明 |
|-------------|---------|------|
| 1 | Text | 文本消息 |
| 2 | Image | 图片消息 |
| 3 | GIF | GIF消息 |
| 4 | Voice | 语音消息 |
| 5 | Video | 视频消息 |
| 6 | Location | 位置消息 |
| 7 | Card | 名片消息 |
| 8 | File | 文件消息 |
| 11 | MultipleForward | 合并转发消息 |
| 12 | VectorSticker | 矢量表情 |
| 13 | EmojiSticker | emoji表情 |
| 14 | RichText | 富文本消息 |
| 99 | CMD | CMD消息 |
| 2000 | Tip | 提醒消息 |
| 9989 | VideoCallResult | 音视频通话结果 |
| 9990-9999 | RTC | 语音通话信令消息 |

---

## 四、语音通话相关说明

语音通话功能使用 **RTC 消息类型（9989-9999）**，通过 WebSocket 发送信令实现，**不依赖 HTTP API**。

### 4.1 信令类型对照表

| 信令类型 | 说明 | 用途 |
|---------|------|------|
| rtcReceived | 发起通话 | 对方发起语音通话请求 |
| rtcAccept | 接听 | 对方接听通话 |
| rtcRefuse | 拒绝 | 对方拒绝通话 |
| rtcCancel | 取消 | 拨打方取消通话（对方未接时） |
| rtcHangup | 挂断 | 通话中挂断 |
| rtcMissed | 未接来电 | 对方未接听 |
| rtcResult | 通话结果 | 通话结束通知 |
| rtcData | 数据通道 | ICE candidate/SDP 传输 |

### 4.2 语音通话信令流程

```
发起方A                          接收方B
   |                                 |
   | ---- rtcReceived (SDP offer) --> |
   | <---- rtcAccept (SDP answer) --- |
   | ---- rtcData (ICE candidate) ---> |
   | <---- rtcData (ICE candidate) --- |
   |                                 |
   | ======== WebRTC 媒体流 ========= |
   |                                 |
   | ---- rtcHangup ----------------> |
```

### 4.3 技术实现

- **信令传输：** 通过现有 WebSocket 连接发送，使用 RTC 消息类型
- **媒体传输：** 使用 WebRTC 技术建立点对点语音连接
- **TURN/STUN：** 服务器配置 Tgortc/Owt 提供

---

## 五、常见问题

### 5.1 图片上传失败怎么办？

1. 检查 `path` 参数格式是否正确（需包含 `/chat/` 前缀）
2. 检查 `type` 参数是否为 `chat`
3. 确认文件大小是否超出限制
4. 确认服务器 MinIO 服务是否正常运行

### 5.2 图片 URL 如何正确访问？

上传成功后返回的 `path` 格式为 `file/preview/chat/xxx/xxx.jpg`

访问时直接拼接：`GET /v1/file/preview/file/preview/chat/xxx/xxx.jpg`

系统会自动去除重复的 `file/preview/` 前缀。

### 5.3 语音消息播放失败怎么办？

1. 确认语音文件 URL 可访问
2. 确认浏览器支持 AMR 格式（前端使用 benz-amr-recorder 播放）
3. 检查网络连接是否正常

---

## 六、更新时间

文档更新时间：2026-05-24
