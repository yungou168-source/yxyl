import { WKApp, ProviderListener, Convert } from "@tsdaodao/base";
import { Channel, ChannelTypePerson, ChannelTypeGroup, WKSDK, Message, Conversation, ConversationAction, ChannelInfo, CMDContent } from "wukongimjssdk";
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

/**
 * EXE 瀹㈡埛绔細璇濆垪琛?ViewModel
 *
 * 鏍稿績鏀硅繘锛? * 1. IndexedDB 缂撳瓨浼樺厛 鈥斺€?鍚姩鍗冲睍绀猴紝鏃犵櫧灞? * 2. 鍚庡彴澧為噺鍚屾 鈥斺€?姣忔 sync 鍩轰簬鏈€鏂?version锛屽彧鎷夊彉鍖栭儴鍒? * 3. WKSDK 瀹炴椂鎺ㄩ€佺洃鍚?鈥斺€?鏂版秷鎭€佸凡璇汇€佸垹闄ゃ€佺疆椤剁瓑浜嬩欢椹卞姩澧為噺鏇存柊
 * 4. 鍒锋柊鎸夐挳闄嶄负鍏滃簳鎵嬫锛屽钩鏃剁敱鍚庡彴鑷姩鍚屾
 */
export class ConversationVM extends ProviderListener {
  conversations: ConversationItem[] = [];
  loading: boolean = false;
  refreshing: boolean = false;
  syncing: boolean = false;
  error: string = "";

  private avatarTagMap: Map<string, string> = new Map();
  private syncLock: boolean = false;
  private cache = ConversationCacheService.shared;
  private convMap = new Map<string, ConversationItem>();

  constructor() {
    super();
    this.restoreAvatarTags();
  }

  didMount(): void {
    this.loadFromCacheThenSync();
    this.setupListeners();
  }

  didUnMount(): void {
    this.removeListeners();
  }

  // 鈹€鈹€鈹€ 澶村儚缂撳瓨 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

  /** 浠?localStorage 鎭㈠澶村儚鐗堟湰鏍囩 */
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

  getAvatarURL(item: ConversationItem): string {
    const tagKey = `channelAvatarTag:${item.channelType}${item.channelID}`;
    const v = this.avatarTagMap.get(tagKey);

    let avatarPath = item.avatar || "";
    let url: string;
    if (avatarPath.startsWith("http")) {
      url = avatarPath;
    } else {
      url = `${WKApp.apiClient.config.apiURL}${avatarPath}`;
      // avatarPath 閫氬父浠?/ 寮€澶达紝鎷?baseURL 涓嶄細浜х敓鍙屾枩鏉?      url = `${WKApp.apiClient.config.apiURL}${avatarPath}`;
    }

    url = url.replace(/([?&])v=[^&]*/g, "");
    url = url.replace(/([?&])_v=[^&]*/g, "");
    if (v) {
      url += (url.includes("?") ? "&" : "?") + "_v=" + v;
    }
    return url;
  }

  private changeChannelAvatarTag(channelID: string, channelType: number): void {
    const tagKey = `channelAvatarTag:${channelType}${channelID}`;
    const t = new Date().getTime();
    this.avatarTagMap.set(tagKey, `${t}`);
    localStorage.setItem(tagKey, `${t}`);
    WKApp.loginInfo.setStorageItem(tagKey, `${t}`);
  }

  private conversationKey(channelID: string, channelType: number): string {
    return `${channelType}:${channelID}`;
  }

  // 鈹€鈹€鈹€ 缂撳瓨浼樺厛 + 鍚庡彴鍚屾 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

  /**
   * 缂撳瓨浼樺厛鍔犺浇娴佺▼锛?   * 1. 绔嬪嵆浠?IndexedDB 璇诲彇缂撳瓨 鈫?灞曠ず锛堟棤鐧藉睆锛?   * 2. 鍚庡彴鎵ц澧為噺鍚屾 鈫?鏇存柊缂撳瓨鍜?UI
   */
  async loadFromCacheThenSync(): Promise<void> {
    const cached = await this.loadFromCache();
    if (cached.length > 0) {
      this.conversations = cached;
      this.rebuildConvMap();
      this.notifyListener();
    } else {
      this.loading = true;
      this.notifyListener();
    }
    this.backgroundSync();
  }

  private async loadFromCache(): Promise<ConversationItem[]> {
    try {
      return await this.cache.getConversations();
    } catch (err) {
      console.warn("[ConversationVM] loadFromCache error:", err);
      return [];
    }
  }

  /**
   * 鍚庡彴澧為噺鍚屾锛堜笉闃诲 UI锛?   */
  async backgroundSync(): Promise<void> {
    if (this.syncLock) return;
    this.syncLock = true;
    this.syncing = true;
    this.notifyListener();

    try {
      const resp: any = await WKApp.apiClient.post(
        "conversation/sync",
        { "msg_count": 1 }
      );

      if (!resp) {
        return;
      }

      const newConversations = this.parseConversations(resp);
      await this.applyIncrementalUpdate(newConversations);

      const meta = await this.cache.getMeta();
      const localVersion = meta?.version || 0;
      const serverVersion = resp.version || (localVersion + 1);
      await this.cache.saveConversations(this.conversations, serverVersion);

      if (this.loading) {
        this.loading = false;
      }
      this.error = "";
      this.notifyListener();

    } catch (err: any) {
      console.error("[ConversationVM] backgroundSync error:", err);
      if (this.loading) {
        this.error = err?.msg || "鍔犺浇浼氳瘽鍒楄〃澶辫触";
        this.notifyListener();
      }
    } finally {
      this.syncing = false;
      this.syncLock = false;
      this.notifyListener();
    }
  }

  async loadConversations(): Promise<void> {
    await this.loadFromCacheThenSync();
  }

  /**
   * 寮哄埗鍏ㄩ噺鍚屾锛堝埛鏂版寜閽?/ 閲嶈瘯锛?   */
  async refresh(): Promise<void> {
    if (this.refreshing || this.syncing) return;
    this.refreshing = true;
    this.notifyListener();

    try {
      const resp: any = await WKApp.apiClient.post(
        "conversation/sync",
        { "msg_count": 1 }
      );

      if (resp) {
        const newConversations = this.parseConversations(resp);
        this.conversations = newConversations;
        this.sortConversations();
        this.rebuildConvMap();

        const serverVersion = resp.version || 0;
        await this.cache.saveConversations(this.conversations, serverVersion);
        this.error = "";
        this.notifyListener();
        Toast.success("鍒锋柊鎴愬姛");
      }
    } catch (err: any) {
      console.error("[ConversationVM] refresh error:", err);
      Toast.error("鍒锋柊澶辫触");
    } finally {
      this.refreshing = false;
      this.notifyListener();
    }
  }

  // 鈹€鈹€鈹€ 瑙ｆ瀽 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

  private parseConversations(resp: any): ConversationItem[] {
    const rawConversations = Array.isArray(resp) ? resp : (resp?.conversations || []);

    if (rawConversations.length === 0) {
      return [];
    }

    const userMap = new Map<string, any>();
    const groupMap = new Map<string, any>();

    if (resp?.users) {
      for (const u of resp.users) userMap.set(u.uid, u);
    }
    if (resp?.groups) {
      for (const g of resp.groups) groupMap.set(g.group_no, g);
    }

    return rawConversations.map((conv: any): ConversationItem => {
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
        lastMessage = `[鑽夌] ${draft}`;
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

  // 鈹€鈹€鈹€ 澧為噺鏇存柊 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

  private async applyIncrementalUpdate(newItems: ConversationItem[]): Promise<void> {
    const newMap = new Map<string, ConversationItem>();
    for (const item of newItems) {
      newMap.set(this.conversationKey(item.channelID, item.channelType), item);
    }

    for (const newItem of newItems) {
      const existing = this.convMap.get(this.conversationKey(newItem.channelID, newItem.channelType));
      if (!existing) {
        this.conversations.push(newItem);
      } else {
        const changed =
          existing.channelName !== newItem.channelName ||
          existing.avatar !== newItem.avatar ||
          existing.lastMessage !== newItem.lastMessage ||
          existing.timestamp !== newItem.timestamp ||
          existing.unread !== newItem.unread ||
          existing.top !== newItem.top ||
          existing.mute !== newItem.mute;

        if (changed) {
          const idx = this.conversations.findIndex(
            (c) => c.channelID === newItem.channelID && c.channelType === newItem.channelType
          );
          if (idx !== -1) {
            this.conversations[idx] = newItem;
          }
        }
      }
    }

    // 鍒犻櫎锛堟湇鍔＄鏈変絾鏈湴缂撳瓨娌℃湁鐨勶級
    const toDelete = this.conversations.filter((c) => !newMap.has(this.conversationKey(c.channelID, c.channelType)));
    for (const del of toDelete) {
      await this.cache.deleteConversation(del.channelID);
    }
    this.conversations = this.conversations.filter((c) => newMap.has(this.conversationKey(c.channelID, c.channelType)));

    this.sortConversations();
    this.rebuildConvMap();
  }

  /** 鎸夌疆椤剁姸鎬?+ 鏃堕棿鎴虫帓搴?*/
  private sortConversations(): void {
    this.conversations = this.conversations.sort((a, b) => {
      if (a.top && !b.top) return -1;
      if (!a.top && b.top) return 1;
      return b.timestamp - a.timestamp;
    });
  }

  private rebuildConvMap(): void {
    this.convMap.clear();
    for (const c of this.conversations) {
      this.convMap.set(this.conversationKey(c.channelID, c.channelType), c);
    }
  }

  // 鈹€鈹€鈹€ WKSDK 浜嬩欢鐩戝惉 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

  private channelListener: ((channelInfo: ChannelInfo) => void) | null = null;
  private cmdListener: ((message: Message) => void) | null = null;
  private messageListener: ((message: Message) => void) | null = null;
  private convActionListener: ((conversation: Conversation, action: ConversationAction) => void) | null = null;
  private connectListener: ((status: number) => void) | null = null;

  private setupListeners(): void {
    // 1. 棰戦亾淇℃伅鍙樻洿锛堝ご鍍忔洿鏂?+ 缃《鐘舵€佸彉鏇达級
    this.channelListener = async (channelInfo: ChannelInfo) => {
      if (!channelInfo || !channelInfo.channel) return;
      const channel = channelInfo.channel;
      const idx = this.conversations.findIndex(
        (c) => c.channelID === channel.channelID && c.channelType === channel.channelType
      );
      if (idx === -1) return;

      let changed = false;
      const channelName = channelInfo.orgData?.displayName || channelInfo.title;
      if (channelName && this.conversations[idx].channelName !== channelName) {
        this.conversations[idx].channelName = channelName;
        changed = true;
      }
      if (channelInfo.logo) {
        if (this.conversations[idx].avatar !== channelInfo.logo) {
          this.conversations[idx].avatar = channelInfo.logo;
          changed = true;
        }
      }
      if (typeof channelInfo.top === "boolean") {
        if (this.conversations[idx].top !== channelInfo.top) {
          this.conversations[idx].top = channelInfo.top;
          changed = true;
        }
      }
      if (typeof channelInfo.mute === "boolean") {
        if (this.conversations[idx].mute !== channelInfo.mute) {
          this.conversations[idx].mute = channelInfo.mute;
          changed = true;
        }
      }

      if (changed) {
        this.sortConversations();
        this.rebuildConvMap();
        await this.cache.updateConversation(this.conversations[idx]);
        this.notifyListener();
      }
    };
    WKSDK.shared().channelManager.addListener(this.channelListener);

    // 2. 澶村儚鏇存柊鍛戒护
    this.cmdListener = (message: Message) => {
      const cmdContent = message.content as CMDContent;
      const cmd = cmdContent?.cmd;
      const param = cmdContent?.param || {};
      if (!cmd) return;
      if (cmd === "groupAvatarUpdate") {
        const groupNo = param.group_no;
        if (!groupNo) return;
        this.changeChannelAvatarTag(groupNo, ChannelTypeGroup);
        WKSDK.shared().channelManager.fetchChannelInfo(new Channel(groupNo, ChannelTypeGroup));
        this.triggerBackgroundSync();
      } else if (cmd === "userAvatarUpdate") {
        const uid = param.uid;
        if (!uid) return;
        this.changeChannelAvatarTag(uid, ChannelTypePerson);
        WKSDK.shared().channelManager.fetchChannelInfo(new Channel(uid, ChannelTypePerson));
        this.triggerBackgroundSync();
      }
    };
    WKSDK.shared().chatManager.addCMDListener(this.cmdListener);

    // 3. 鏂版秷鎭埌杈?鈫?澧為噺鏇存柊瀵瑰簲浼氳瘽
    this.messageListener = (message: Message) => {
      this.onNewMessage(message.channel, message);
    };
    WKSDK.shared().chatManager.addMessageListener(this.messageListener);

    this.convActionListener = (conversation: Conversation, action: ConversationAction) => {
      this.onConversationAction(conversation, action);
    };
    WKSDK.shared().conversationManager.addConversationListener(this.convActionListener);

    // 5. 杩炴帴鐘舵€佸彉鏇?鈫?鑷姩鍚庡彴鍚屾
    this.connectListener = (status: number) => {
      if (status === 1) {
        this.backgroundSync();
      }
    };
    WKSDK.shared().connectManager.addConnectStatusListener(this.connectListener);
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
    if (this.messageListener) {
      WKSDK.shared().chatManager.removeMessageListener(this.messageListener);
      this.messageListener = null;
    }
    if (this.convActionListener) {
      WKSDK.shared().conversationManager.removeConversationListener(this.convActionListener);
      this.convActionListener = null;
    }
    if (this.connectListener) {
      WKSDK.shared().connectManager.removeConnectStatusListener(this.connectListener);
      this.connectListener = null;
    }
  }

  // 鈹€鈹€鈹€ 浜嬩欢澶勭悊 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

  private onNewMessage(channel: Channel, message: Message): void {
    if (!message) return;
    const idx = this.conversations.findIndex(
      (c) => c.channelID === channel.channelID && c.channelType === channel.channelType
    );

    const digest = this.getMessageDigest(message);

    if (idx !== -1) {
      this.conversations[idx].timestamp = message.timestamp;
      this.conversations[idx].lastMessage = digest;
      this.sortConversations();
      this.rebuildConvMap();
      this.notifyListener();
    }
  }

  private async onConversationAction(conversation: Conversation, action: ConversationAction): Promise<void> {
    if (!conversation || !conversation.channel) return;
    const channelID = conversation.channel.channelID;
    const channelType = conversation.channel.channelType;

    switch (action) {
      case ConversationAction.add:
      case ConversationAction.update: {
        const item = this.conversations.find((c) => c.channelID === channelID && c.channelType === channelType);
        if (item) {
          if (conversation.lastMessage) {
            item.lastMessage = this.getMessageDigest(conversation.lastMessage);
            item.timestamp = conversation.lastMessage.timestamp;
          }
          if (typeof (conversation as any).unread === "number") {
            item.unread = (conversation as any).unread;
          }
          this.sortConversations();
          this.rebuildConvMap();
          await this.cache.updateConversation(item);
          this.notifyListener();
        }
        break;
      }
      case ConversationAction.remove: {
        this.conversations = this.conversations.filter((c) => !(c.channelID === channelID && c.channelType === channelType));
        this.rebuildConvMap();
        await this.cache.deleteConversation(channelID);
        this.notifyListener();
        break;
      }
    }
  }

  private getMessageDigest(message: Message): string {
    if (!message.content) return "";
    return message.content.conversationDigest || message.content.shortId || "";
  }

  /** 寤惰繜瑙﹀彂鍚庡彴鍚屾锛堝ご鍍忔洿鏂扮瓑鍦烘櫙锛?*/
  private triggerBackgroundSync(): void {
    setTimeout(() => {
      this.backgroundSync();
    }, 100);
  }

  // 鈹€鈹€鈹€ 鎿嶄綔 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

  async deleteConversation(item: ConversationItem): Promise<void> {
    try {
      await WKApp.apiClient.delete(
        `conversations/${item.channelID}/${item.channelType}`
      );
      this.conversations = this.conversations.filter(
        (c) => !(c.channelID === item.channelID && c.channelType === item.channelType)
      );
      this.rebuildConvMap();
      await this.cache.deleteConversation(item.channelID);
      this.notifyListener();
      Toast.success("Conversation closed");
    } catch (err: any) {
      console.error("[ConversationVM] deleteConversation error:", err);
      Toast.error(err?.msg || "Close conversation failed");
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

  openChat(item: ConversationItem): void {
    const channel = new Channel(item.channelID, item.channelType);
    WKApp.endpoints.showConversation(channel);
  }
}

// 鈹€鈹€鈹€ IndexedDB 缂撳瓨鏈嶅姟 鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€鈹€

class ConversationCacheService {
  private static readonly DB_NAME = "conversation_cache";
  private static readonly DB_VERSION = 1;
  private static readonly STORE_CONVERSATIONS = "conversations";
  private static readonly STORE_META = "sync_meta";
  private static readonly KEY_META = "sync_info";

  private db: IDBDatabase | null = null;
  private dbInitPromise: Promise<void> | null = null;

  static shared = new ConversationCacheService();

  private constructor() {}

  private initDB(): Promise<void> {
    if (this.db) return Promise.resolve();
    if (this.dbInitPromise) return this.dbInitPromise;

    this.dbInitPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(
        ConversationCacheService.DB_NAME,
        ConversationCacheService.DB_VERSION
      );

      request.onerror = () => {
        console.error("[ConversationCache] IndexedDB open error:", request.error);
        this.dbInitPromise = null;
        reject(request.error);
      };

      request.onsuccess = () => {
        this.db = request.result;
        this.dbInitPromise = null;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains(ConversationCacheService.STORE_CONVERSATIONS)) {
          db.createObjectStore(ConversationCacheService.STORE_CONVERSATIONS, {
            keyPath: "channelID",
          });
        }
        if (!db.objectStoreNames.contains(ConversationCacheService.STORE_META)) {
          db.createObjectStore(ConversationCacheService.STORE_META, {
            keyPath: "key",
          });
        }
      };
    });

    return this.dbInitPromise;
  }

  private toArray<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private async getStore(
    storeName: string,
    mode: IDBTransactionMode = "readonly"
  ): Promise<IDBObjectStore> {
    await this.initDB();
    const tx = this.db!.transaction(storeName, mode);
    return tx.objectStore(storeName);
  }

  async saveConversations(
    conversations: ConversationItem[],
    version: number
  ): Promise<void> {
    const store = await this.getStore(
      ConversationCacheService.STORE_CONVERSATIONS,
      "readwrite"
    );

    await this.toArray(store.clear());

    for (const conv of conversations) {
      await this.toArray(store.put(conv));
    }

    const metaStore = await this.getStore(
      ConversationCacheService.STORE_META,
      "readwrite"
    );
    await this.toArray(metaStore.put({
      key: ConversationCacheService.KEY_META,
      version,
      updatedAt: Date.now(),
      count: conversations.length,
    }));
  }

  async getConversations(): Promise<ConversationItem[]> {
    const store = await this.getStore(ConversationCacheService.STORE_CONVERSATIONS);
    const conversations: ConversationItem[] = await this.toArray(store.getAll());
    return conversations;
  }

  async updateConversation(item: ConversationItem): Promise<void> {
    const store = await this.getStore(
      ConversationCacheService.STORE_CONVERSATIONS,
      "readwrite"
    );
    await this.toArray(store.put(item));
  }

  async deleteConversation(channelID: string): Promise<void> {
    const store = await this.getStore(
      ConversationCacheService.STORE_CONVERSATIONS,
      "readwrite"
    );
    await this.toArray(store.delete(channelID));
  }

  async getMeta(): Promise<{ version: number; updatedAt: number; count: number } | null> {
    const store = await this.getStore(ConversationCacheService.STORE_META);
    const result = await this.toArray(store.get(ConversationCacheService.KEY_META)) as any;
    if (!result) return null;
    return { version: result.version, updatedAt: result.updatedAt, count: result.count };
  }
}
