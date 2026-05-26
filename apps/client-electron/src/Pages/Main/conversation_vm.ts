import { WKApp, ProviderListener } from "@tsdaodao/base";
import { Channel, ChannelTypePerson, ChannelTypeGroup } from "wukongimjssdk";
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

  async didMount(): Promise<void> {
    await this.loadConversations();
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
        const payload = msg.payload;
        if (payload) {
          if (payload.type === 1) {
            lastMessage = payload.content || "";
          } else {
            lastMessage = payload.digest || `[消息类型:${payload.type}]`;
          }
        }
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
    if (item.avatar && item.avatar !== "") {
      if (item.avatar.startsWith("http")) {
        return item.avatar;
      }
      return `${baseURL}${item.avatar}`;
    }
    if (item.channelType === ChannelTypePerson) {
      return `${baseURL}users/${item.channelID}/avatar`;
    }
    return `${baseURL}groups/${item.channelID}/avatar`;
  }

  openChat(item: ConversationItem): void {
    const channel = new Channel(item.channelID, item.channelType);
    WKApp.endpoints.showConversation(channel);
  }
}
