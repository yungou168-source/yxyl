# 群聊功能增强 — 设计文档

**日期：** 2026-05-25
**项目：** 颐享养老（养老服务应用）
**状态：** 已批准

---

## 一、需求概述

在群聊中新增以下功能：

1. **群管理员设置**：群主和管理员可以将普通成员设为管理员，也可以撤销管理员
2. **群禁言**：后端和接口已支持（已有 UI，无需新增代码）
3. **允许/禁止群成员加好友**：通过开关控制，后端已有字段 `forbidden_add_friend`
4. **消息转发全选**：在转发选择页面新增「全选」按钮
5. **输入框高度增加 2 倍**：将文字输入框高度扩大 3 倍（适用于所有对话）

---

## 二、技术背景

### 2.1 项目结构

| 目录 | 说明 |
|------|------|
| `TangSengDaoDaoWeb-src` | 前端（React + TypeScript，组件化架构） |
| `WuKongIM-src` | 后端 IM 服务 |

### 2.2 关键组件路径

| 文件 | 说明 |
|------|------|
| `packages/tsdaodaobase/src/Components/Subscribers/list.tsx` | 群成员列表组件 |
| `packages/tsdaodaobase/src/Components/Subscribers/list_vm.ts` | 成员列表 VM |
| `packages/tsdaodaobase/src/Components/ConversationSelect/index.tsx` | 消息转发选择页面 |
| `packages/tsdaodaobase/src/Components/MessageInput/index.tsx` | 消息输入框组件 |
| `packages/tsdaodaobase/src/Components/MessageInput/index.css` | 输入框样式 |
| `packages/tsdaodaobase/src/Components/MessageInput/defaultStyle.ts` | 输入框文字样式配置 |
| `packages/tsdaodaobase/src/Service/ChannelSetting.ts` | 频道设置管理（调用后端接口） |
| `packages/tsdaodaobase/src/module.tsx` | 模块初始化，注册频道设置项 |

### 2.3 现有常量

```typescript
// GroupRole 常量
GroupRole.normal  = 0   // 普通成员
GroupRole.owner   = 1   // 群主
GroupRole.manager = 2   // 管理员
```

### 2.4 现有接口

```typescript
// IChannelDataSource 接口已有方法：
managerAdd(channel, uids[])   // 添加管理员
managerRemove(channel, uids[]) // 移除管理员

// ChannelSettingManager 已有方法：
forbidden(v, channel)         // 全员禁言（已可用）
forbiddenAddFriend(v, channel) // 禁止加好友（已实现方法，需加 UI）
```

---

## 三、功能详细设计

### 3.1 群管理员设置

#### 3.1.1 功能描述

群主可以设置/取消任何成员为管理员。管理员可以设置/取消普通成员为管理员（但不能操作群主和其他管理员）。

#### 3.1.2 界面改动

**文件：** `packages/tsdaodaobase/src/Components/Subscribers/list.tsx`

在群成员列表中，每个成员行（除自己外）的右侧操作区新增一个「管理员」按钮：

```
[头像] 张三                              群主
[头像] 李四                              管理员  [设为普通]
[头像] 王五                              [设为管理员]
```

- 群主行：显示「群主」标签，无操作按钮
- 管理员行：显示「管理员」标签 + 「设为普通」按钮（群主可见）
- 普通成员行：显示「设为管理员」按钮（群主和管理员可见）

#### 3.1.3 交互逻辑

| 当前用户角色 | 可操作目标 | 操作 |
|-------------|-----------|------|
| 群主 | 管理员 | 取消管理员 |
| 群主 | 普通成员 | 设为管理员 |
| 管理员 | 普通成员 | 设为管理员 |
| 管理员 | 群主/其他管理员 | 无 |
| 普通成员 | 任何成员 | 无 |

点击按钮后弹出 Toast 确认：
- 「设为管理员」→ 调用 managerAdd，成功后显示「已设为管理员」
- 「设为普通」→ 调用 managerRemove，成功后显示「已取消管理员」

#### 3.1.4 权限判断逻辑

```typescript
const myRole = subscriberOfMe?.role
const isOwner = myRole === GroupRole.owner
const isManager = myRole === GroupRole.manager

// 可以设置某人为管理员
const canSetAsManager = (isOwner || isManager) && item.role === GroupRole.normal
// 可以取消某人管理员
const canRemoveManager = isOwner && item.role === GroupRole.manager
```

#### 3.1.5 数据层调用

```typescript
// 设为管理员
await WKApp.dataSource.channelDataSource.managerAdd(channel, [item.uid])

// 取消管理员
await WKApp.dataSource.channelDataSource.managerRemove(channel, [item.uid])
```

#### 3.1.6 UI 改动细节

在 SubscriberList 组件的 render() 方法中，修改成员行渲染逻辑：
- 新增 CSS 类 `.wk-subscrierlist-item-admin-btn` 用于管理员操作按钮
- 按钮样式：小型文字按钮，颜色跟随主题
- 按钮位置：在角色标签右侧，与禁言按钮同一行

---

### 3.2 允许/禁止群成员加好友

#### 3.2.1 功能描述

在「群聊设置」页面新增一个开关，用于控制是否允许群成员之间互相加好友。

#### 3.2.2 界面改动

**文件：** `packages/tsdaodaobase/src/module.tsx`

在 `registerChannelSettings()` 的 `channel.base.setting2` section 中，在「全员禁言」开关下方新增一行：

```tsx
rows.push(
  new Row({
    cell: ListItemSwitch,
    properties: {
      title: "禁止互加好友",
      checked: channelInfo?.orgData?.forbidden_add_friend === 1,
      onCheck: (v: boolean, ctx: ListItemSwitchContext) => {
        ctx.loading = true;
        ChannelSettingManager.shared
          .forbiddenAddFriend(v, channel)
          .then(() => {
            ctx.loading = false;
            data.refresh();
          })
          .catch(() => {
            ctx.loading = false;
          });
      },
    },
  })
);
```

#### 3.2.3 可见性

- 仅群主和管理员可见（`data.isManagerOrCreatorOfMe === true`）
- 放在「全员禁言」开关之后

---

### 3.3 群禁言（确认无需新增代码）

后端 API `POST /groups/{group_no}/forbidden/{on}` 已支持，前端 UI 已有「全员禁言」开关和「限时全员禁言」入口，均无需新增代码。

---

### 3.4 消息转发「全选」按钮

#### 3.4.1 功能描述

在转发选择页面的「好友」区域标题行右侧，新增一个「全选」按钮，点击后同时选中好友列表和最近聊天列表中的全部项。

#### 3.4.2 界面改动

**文件：** `packages/tsdaodaobase/src/Components/ConversationSelect/index.tsx`

在好友区域标题行添加全选按钮：

```tsx
<div className="wk-conversationselect-content-header">
  好友
  <span
    className="wk-conversationselect-selectall-btn"
    onClick={() => this.handleSelectAll()}
  >
    {selectAll ? "取消全选" : "全选"}
  </span>
</div>
```

#### 3.4.3 状态管理

新增 state：

```typescript
interface ConversationSelectState {
  // ... 现有字段 ...
  selectAll: boolean   // 全选状态
}
```

#### 3.4.4 方法实现

```typescript
handleSelectAll = () => {
  const { selectAll } = this.state
  if (selectAll) {
    // 取消全选：清空选中列表
    this.setState({ selectChannels: [], selectAll: false })
  } else {
    // 全选：合并所有好友 + 最近聊天
    const allChannels: Channel[] = [
      ...this.state.conversationWraps.map(w => w.channel),
      ...this.state.friends.map(f => f.channel),
    ]
    this.setState({ selectChannels: allChannels, selectAll: true })
  }
}
```

#### 3.4.5 CSS 样式

新增 `.wk-conversationselect-selectall-btn` 样式：
- 位置：`ConversationSelect/index.css`
- 样式：文字按钮，`color: var(--wk-color-theme)`，右侧浮动

#### 3.4.6 细节说明

- 全选只针对当前已加载的列表项，不涉及分页
- 确认按钮文字更新：`确认(${selectChannels.length})`

---

### 3.5 文字输入框高度增加 2 倍（总高度变为 3 倍）

#### 3.5.1 功能描述

将所有对话窗口的文字输入框高度扩大 3 倍，提升多行输入体验。

#### 3.5.2 改动文件

**文件 1：** `packages/tsdaodaobase/src/Components/MessageInput/index.css`

```css
/* 修改前 */
.wk-messageinput-inputbox {
  height: 77px;
  ...
}

/* 修改后 */
.wk-messageinput-inputbox {
  height: 231px;  /* 77 * 3 */
  ...
}
```

**文件 2：** `packages/tsdaodaobase/src/Components/MessageInput/defaultStyle.ts`

```typescript
// 修改前
input: {
  padding: 10,
  minHeight: 63,
  ...
}

// 修改后
input: {
  padding: 10,
  minHeight: 189,  /* 63 * 3 */
  ...
}
```

#### 3.5.3 影响范围

- `MessageInput` 组件在私聊和群聊中共用
- 改动后所有对话窗口（私聊 + 群聊）的输入框高度均会变为 3 倍

---

## 四、API 接口参考（颐享养老 API）

| 接口 | 方法 | 用途 |
|------|------|------|
| `/groups/{group_no}/managers` | POST | 添加群管理员 |
| `/groups/{group_no}/managers` | DELETE | 移除群管理员 |
| `/groups/{group_no}/forbidden/{on}` | POST | 群全员禁言 |
| `/groups/{group_no}` | PUT | 修改群信息（包含 forbidden_add_friend） |

---

## 五、测试要点

1. **群管理员设置**
   - 群主设置普通成员为管理员 → 刷新后显示「管理员」标签
   - 群主取消管理员 → 恢复为「普通成员」
   - 管理员设置普通成员为管理员 → 成功
   - 管理员操作群主或其他管理员 → 无按钮，不允许

2. **禁止互加好友**
   - 开启开关 → 调用接口成功后刷新 UI，开关状态保持
   - 关闭开关 → 同上
   - 非管理员查看 → 不显示该行

3. **消息转发全选**
   - 点击「全选」→ 所有好友 + 最近聊天均被选中
   - 点击「取消全选」→ 清空选中
   - 部分取消后再次全选 → 重新全选

4. **输入框高度**
   - 私聊输入框高度变为 231px
   - 群聊输入框高度变为 231px
   - 多行输入时自动撑开（已有滚动逻辑）

---

## 六、文件改动清单

| # | 文件路径 | 改动类型 | 说明 |
|---|---------|---------|------|
| 1 | `packages/tsdaodaobase/src/Components/Subscribers/list.tsx` | 修改 | 新增管理员操作按钮 |
| 2 | `packages/tsdaodaobase/src/Components/Subscribers/list.css` | 修改 | 管理员按钮样式 |
| 3 | `packages/tsdaodaobase/src/module.tsx` | 修改 | 新增「禁止互加好友」开关 |
| 4 | `packages/tsdaodaobase/src/Components/ConversationSelect/index.tsx` | 修改 | 新增全选按钮逻辑 |
| 5 | `packages/tsdaodaobase/src/Components/ConversationSelect/index.css` | 修改 | 全选按钮样式 |
| 6 | `packages/tsdaodaobase/src/Components/MessageInput/index.css` | 修改 | 输入框容器高度 |
| 7 | `packages/tsdaodaobase/src/Components/MessageInput/defaultStyle.ts` | 修改 | 输入框最小高度 |
