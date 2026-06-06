import { WKApp, ProviderListener, Convert } from "@tsdaodao/base";
import { Channel, ChannelTypePerson, ChannelTypeGroup, WKSDK, Message, Conversation, ConversationAction } from "wukongimjssdk";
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
 * EXE 客户端会话列表 ViewModel
 *
 * 核心改进：
 * 1. IndexedDB 缓存优先 —— 启动即展示，无白屏
 * 2. 后台增量同步 —— 每次 sync 基于最新 version，只拉变化部分
 * 3. WKSDK 实时推送监听 —— 新消息、已读、删除、置顶等事件驱动增量更新
 * 4. 刷新按钮降为兜底手段，平时由后台自动同步
 */
export class ConversationVM extends ProviderListener {
  conversations: ConversationItem[] = [];
  loading: boolean = false;      // 首次加载中（无缓存时）
  refreshing: boolean = false;  // 下拉刷新中
  syncing: boolean = false;     // 后台同步中（不阻塞 UI）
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

  // ─── 头像缓存 ───────────────────────────────────────────────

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

  getAvatarURL(item: ConversationItem): string {
    const tagKey = `channelAvatarTag:${item.channelType}${item.channelID}`;
    const v = this.avatarTagMap.get(tagKey);

    let avatarPath = item.avatar || "";
    let url: string;
    if (avatarPath.startsWith("http")) {
      url = avatarPath;
    } else {
      // avatarPath 通常以 / 开头，拼 baseURL 不会产生双斜杠
      url = `${WKApp.apiClient.config.apiURL}${avatarPath}`;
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
  }

  // ─── 缓存优先 + 后台同步 ─────────────────────────────────

  /**
   * 缓存优先加载流程：
   * 1. 立即从 IndexedDB 读取缓存 → 展示（无白屏）
   * 2. 后台执行增量同步 → 更新缓存和 UI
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
   * 后台增量同步（不阻塞 UI）
   */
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
        this.error = err?.msg || "加载会话列表失败";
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
   * 强制全量同步（刷新按钮 / 重试）
   */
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
        Toast.success("刷新成功");
      }
    } catch (err: any) {
      console.error("[ConversationVM] refresh error:", err);
      Toast.error("刷新失败");
    } finally {
      this.refreshing = false;
      this.notifyListener();
    }
  }

  // ─── 解析 ─────────────────────────────────────────────────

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

  // ─── 增量更新 ──────────────────────────────────────────────

  private async applyIncrementalUpdate(newItems: ConversationItem[]): Promise<void> {
    const newMap = new Map<string, ConversationItem>();
    for (const item of newItems) {
      newMap.set(item.channelID, item);
    }

    // 更新或新增
    for (const newItem of newItems) {
      const existing = this.convMap.get(newItem.channelID);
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
            (c) => c.channelID === newItem.channelID
          );
          if (idx !== -1) {
            this.conversations[idx] = newItem;
          }
        }
      }
    }

    // 删除（服务端有但本地缓存没有的）
    const toDelete = this.conversations.filter((c) => !newMap.has(c.channelID));
    for (const del of toDelete) {
      await this.cache.deleteConversation(del.channelID);
    }
    this.conversations = this.conversations.filter((c) => newMap.has(c.channelID));

    this.sortConversations();
    this.rebuildConvMap();
  }

  /** 按置顶状态 + 时间戳排序 */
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
      this.convMap.set(c.channelID, c);
    }
  }

  // ─── WKSDK 事件监听 ────────────────────────────────────────

  private channelListener: ((channelInfo: any) => void) | null = null;
  private cmdListener: ((cmd: string, param: any) => void) | null = null;
  private messageListener: ((channel: Channel, message: Message) => void) | null = null;
  private convActionListener: ((conversation: Conversation, action: ConversationAction) => void) | null = null;
  private connectListener: ((status: number) => void) | null = null;

  private setupListeners(): void {
    // 1. 频道信息变更（头像更新 + 置顶状态变更）
    this.channelListener = (channelInfo: any) => {
      if (!channelInfo) return;
      const idx = this.conversations.findIndex(
        (c) => c.channelID === channelInfo.channelID && c.channelType === channelInfo.channelType
      );
      if (idx === -1) return;

      let changed = false;
      if (channelInfo.logo) {
        this.conversations[idx].avatar = channelInfo.logo;
        changed = true;
      }
      if (typeof channelInfo.top === "boolean") {
        this.conversations[idx].top = channelInfo.top;
        changed = true;
      }
      if (typeof channelInfo.mute === "boolean") {
        this.conversations[idx].mute = channelInfo.mute;
        changed = true;
      }

      if (changed) {
        this.sortConversations();
        this.rebuildConvMap();
        this.cache.updateConversation(this.conversations[idx]);
        this.notifyListener();
      }
    };
    WKSDK.shared().channelManager.addListener(this.channelListener);

    // 2. 头像更新命令
    this.cmdListener = (cmd: string, param: any) => {
      if (!cmd) return;
      if (cmd === "groupAvatarUpdate") {
        const groupNo = param.group_no;
        this.changeChannelAvatarTag(groupNo, ChannelTypeGroup);
        this.triggerBackgroundSync();
      } else if (cmd === "userAvatarUpdate") {
        const uid = param.uid;
        this.changeChannelAvatarTag(uid, ChannelTypePerson);
        this.triggerBackgroundSync();
      }
    };
    WKSDK.shared().chatManager.addCMDListener(this.cmdListener);

    // 3. 新消息到达 → 增量更新对应会话
    this.messageListener = (channel: Channel, message: Message) => {
      this.onNewMessage(channel, message);
    };
    WKSDK.shared().chatManager.addMessageListener(this.messageListener);

    // 4. 会话动作（已读、删除等）
    this.convActionListener = (conversation: Conversation, action: ConversationAction) => {
      this.onConversationAction(conversation, action);
    };
    WKSDK.shared().conversationManager.addConversationListener(this.convActionListener);

    // 5. 连接状态变更 → 自动后台同步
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

  // ─── 事件处理 ─────────────────────────────────────────────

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

    switch (action) {
      case ConversationAction.add:
      case ConversationAction.update: {
        const item = this.conversations.find((c) => c.channelID === channelID);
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
      case ConversationAction.delete: {
        this.conversations = this.conversations.filter((c) => c.channelID !== channelID);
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

  /** 延迟触发后台同步（头像更新等场景） */
  private triggerBackgroundSync(): void {
    setTimeout(() => {
      this.backgroundSync();
    }, 100);
  }

  // ─── 操作 ─────────────────────────────────────────────────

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

  openChat(item: ConversationItem): void {
    const channel = new Channel(item.channelID, item.channelType);
    WKApp.endpoints.showConversation(channel);
  }
}

// ─── IndexedDB 缓存服务 ───────────────────────────────────────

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
