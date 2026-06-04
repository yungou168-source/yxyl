import { WKApp, ProviderListener, Convert } from "@tsdaodao/base";
import { Channel, ChannelTypePerson, ChannelTypeGroup, WKSDK } from "wukongimjssdk";
import { Toast } from "@douyinfe/semi-ui";

export interface ConversationItem {
  channelID: string;
  channelType: number;
  channelName: string;
  avatar: string;
  lastMessage?: string;
  timestamp: number;
  unread: number;
  top: boolean;
  mute: boolean;
}

export class ConversationVM extends ProviderListener {
  conversations: ConversationItem[] = [];
  loading: boolean = false;
  refreshing: boolean = false;
  error: string = "";

  /** 头像版本标签缓存，初始化时从 localStorage 恢复，避免切换标签时头像全部重新加载 */
  private avatarTagMap: Map<string, string> = new Map();

  constructor() {
    super();
    // 页面刷新时，从 localStorage 恢复所有已缓存的头像版本标签
    this.restoreAvatarTags();
  }

  /** 从 localStorage 恢复头像版本标签 */
  private restoreAvatarTags(): void {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("channelAvatarTag:")) {
        const value = localStorage.getItem(key);
        if (value) {
          this.avatarTagMap.set(key, value);
        }
      }
    }
  }

  didMount(): void {
    this.loadConversations();
    this.setupListeners();
  }

  didUnMount(): void {
    this.removeListeners();
  }

  private channelListener: ((channelInfo: any) => void) | null = null;
  private cmdListener: ((cmd: string, param: any) => void) | null = null;

  private setupListeners(): void {
    // 监听频道信息变更（头像更新 + 置顶状态变更）
    this.channelListener = (channelInfo: any) => {
      const idx = this.conversations.findIndex(
        (c) => c.channelID === channelInfo.channelID && c.channelType === channelInfo.channelType
      );
      if (idx !== -1) {
        let needsSort = false;
        if (channelInfo.logo) {
          this.conversations[idx].avatar = channelInfo.logo;
        }
        // 监听置顶状态变更，重新排序
        if (typeof channelInfo.top === "boolean") {
          if (this.conversations[idx].top !== channelInfo.top) {
            this.conversations[idx].top = channelInfo.top;
            needsSort = true;
          }
        }
        if (needsSort) {
          this.sortConversations();
        }
        this.notifyListener();
      }
    };
    WKSDK.shared().channelManager.addListener(this.channelListener);

    // 监听服务端推送的头像更新命令
    this.cmdListener = (cmd: string, param: any) => {
      if (cmd === "groupAvatarUpdate") {
        const groupNo = param.group_no;
        this.changeChannelAvatarTag(groupNo, ChannelTypeGroup);
        // 刷新该群的会话头像
        const idx = this.conversations.findIndex(
          (c) => c.channelID === groupNo && c.channelType === ChannelTypeGroup
        );
        if (idx !== -1) {
          this.notifyListener();
        }
      } else if (cmd === "userAvatarUpdate") {
        const uid = param.uid;
        this.changeChannelAvatarTag(uid, ChannelTypePerson);
      }
    };
    WKSDK.shared().chatManager.addCMDListener(this.cmdListener);
  }

  private removeListeners(): void {
    if (this.channelListener) {
      WKSDK.shared().channelManager.removeListener(this.channelListener);
      this.channelListener = null;
    }
    if (this.cmdListener) {
      WKSDK.shared().chatManager.removeCMDListener(this.cmdListener);
      this.cmdListener = null;
    }
  }

  async loadConversations(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.error = "";
    this.notifyListener();

    try {
      const resp: any = await WKApp.apiClient.post(
        "conversation/sync",
        { "msg_count": 1 }
      );
      this.parseConversations(resp);
    } catch (err: any) {
      console.error("[ConversationVM] loadConversations error:", err);
      this.error = err?.msg || "加载会话列表失败";
    } finally {
      this.loading = false;
      this.notifyListener();
    }
  }

  async refresh(): Promise<void> {
    if (this.refreshing) return;
    this.refreshing = true;
    this.notifyListener();

    try {
      const resp: any = await WKApp.apiClient.post(
        "conversation/sync",
        { "msg_count": 1 }
      );
      this.parseConversations(resp);
      // refresh 后也需要排序（可能置顶状态在同步中被更新）
      this.sortConversations();
    } catch (err: any) {
      console.error("[ConversationVM] refresh error:", err);
      Toast.error("刷新失败");
    } finally {
      this.refreshing = false;
      this.notifyListener();
    }
  }

  private parseConversations(resp: any): void {
    // Server returns an array directly: [...]
    // SDK wrapper may return {conversations: [...], users: [...], groups: [...]}
    const rawConversations = Array.isArray(resp) ? resp : (resp?.conversations || []);

    if (rawConversations.length === 0) {
      this.conversations = [];
      return;
    }

    const userMap = new Map<string, any>();
    const groupMap = new Map<string, any>();

    if (resp?.users) {
      for (const u of resp.users) {
        userMap.set(u.uid, u);
      }
    }
    if (resp?.groups) {
      for (const g of resp.groups) {
        groupMap.set(g.group_no, g);
      }
    }

    this.conversations = rawConversations.map((conv: any) => {
      const channelType = conv.channel_type;
      const channelID = conv.channel_id;
      let channelName = "";
      let avatar = "";

      if (channelType === ChannelTypePerson) {
        const user = userMap.get(channelID);
        if (user) {
          channelName = user.remark && user.remark !== "" ? user.remark : user.name;
          avatar = user.logo || `users/${channelID}/avatar`;
        }
      } else if (channelType === ChannelTypeGroup) {
        const group = groupMap.get(channelID);
        if (group) {
          channelName = group.name || "";
          avatar = group.logo || `groups/${channelID}/avatar`;
        }
      }

      let lastMessage = "";
      const recents = conv.recents;
      if (recents && recents.length > 0) {
        const msg = recents[0];
        const messageModel = Convert.toMessage(msg);
        lastMessage = messageModel.content?.conversationDigest || "";
      }

      const draft = conv.extra?.draft;
      if (draft && draft !== "") {
        lastMessage = `[草稿] ${draft}`;
      }

      return {
        channelID,
        channelType,
        channelName: channelName || `Channel_${channelID}`,
        avatar,
        lastMessage,
        timestamp: conv.timestamp || 0,
        unread: conv.unread || 0,
        top: conv.stick === 1,
        mute: conv.mute === 1,
      } as ConversationItem;
    });

    // 关键修复：置顶会话排序，确保置顶会话始终在最上方
    this.sortConversations();
  }

  /** 按置顶状态 + 时间戳排序：置顶会话在上，时间越新越靠前 */
  private sortConversations(): void {
    this.conversations = this.conversations.sort((a, b) => {
      // 置顶会话优先
      if (a.top && !b.top) return -1;
      if (!a.top && b.top) return 1;
      // 同等优先级按时间倒序（时间越大越靠前）
      return b.timestamp - a.timestamp;
    });
  }

  async deleteConversation(item: ConversationItem): Promise<void> {
    try {
      await WKApp.apiClient.delete(
        `conversations/${item.channelID}/${item.channelType}`
      );
      this.conversations = this.conversations.filter(
        (c) => !(c.channelID === item.channelID && c.channelType === item.channelType)
      );
      this.notifyListener();
      Toast.success("会话已关闭");
    } catch (err: any) {
      console.error("[ConversationVM] deleteConversation error:", err);
      Toast.error(err?.msg || "关闭会话失败");
    }
  }

  async clearUnread(item: ConversationItem): Promise<void> {
    item.unread = 0;
    this.notifyListener();
    try {
      await WKApp.apiClient.put("coversation/clearUnread", {
        channel_id: item.channelID,
        channel_type: item.channelType,
        unread: 0,
      });
    } catch (err) {
      console.error("[ConversationVM] clearUnread error:", err);
    }
  }

  getAvatarURL(item: ConversationItem): string {
    const baseURL = WKApp.apiClient.config.apiURL;
    const tagKey = `channelAvatarTag:${item.channelType}${item.channelID}`;
    let v = this.avatarTagMap.get(tagKey) || "";

    let avatarPath = item.avatar || "";
    let url: string;
    if (avatarPath.startsWith("http")) {
      url = avatarPath;
    } else {
      url = `${baseURL}${avatarPath}`;
    }

    // 移除已存在的 v= 参数，防止 ?v=&v=... 双重参数
    url = url.replace(/([?&])v=[^&]*/g, "");

    // 确保 avatarTag 不为空
    if (!v) {
      v = String(new Date().getTime());
    }
    url += (url.includes("?") ? "&" : "?") + "v=" + v;
    return url;
  }

  private changeChannelAvatarTag(channelID: string, channelType: number): void {
    const tagKey = `channelAvatarTag:${channelType}${channelID}`;
    const t = new Date().getTime();
    this.avatarTagMap.set(tagKey, `${t}`);
    localStorage.setItem(tagKey, `${t}`);
  }

  openChat(item: ConversationItem): void {
    const channel = new Channel(item.channelID, item.channelType);
    WKApp.endpoints.showConversation(channel);
  }
}
