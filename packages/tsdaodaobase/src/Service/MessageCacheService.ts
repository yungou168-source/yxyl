/**
 * 消息历史 IndexedDB 缓存服务
 *
 * 功能：
 * 1. 按 channel 缓存聊天记录，离线可读
 * 2. 缓存优先 + 后台增量同步
 * 3. 与 ConversationCacheService 配合实现全链路缓存
 */

import { Channel } from "wukongimjssdk";

interface CachedMessage {
  clientMsgNo: string;
  channelID: string;
  channelType: number;
  messageID: string;
  messageSeq: number;
  contentType: number;
  content: any;
  fromUID: string;
  timestamp: number;
  status: number;
  payload: string; // JSON.stringify(content)
}

interface MessageCacheMeta {
  channelKey: string;
  minSeq: number;
  maxSeq: number;
  count: number;
  updatedAt: number;
}

export class MessageCacheService {
  private static readonly DB_NAME = "tsd_message_cache";
  private static readonly DB_VERSION = 1;
  private static readonly STORE_MESSAGES = "messages";
  private static readonly STORE_META = "meta";
  private static readonly STORE_INDEX = "channelTime";

  private db: IDBDatabase | null = null;
  private initPromise: Promise<void> | null = null;

  static shared = new MessageCacheService();

  private constructor() {}

  private async initDB(): Promise<void> {
    if (this.db) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(MessageCacheService.DB_NAME, MessageCacheService.DB_VERSION);

      request.onerror = () => {
        console.error("[MessageCache] IndexedDB open error:", request.error);
        this.initPromise = null;
        reject(request.error);
      };

      request.onsuccess = () => {
        this.db = request.result;
        this.initPromise = null;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // messages store: 复合索引 (channelKey + timestamp)
        if (!db.objectStoreNames.contains(MessageCacheService.STORE_MESSAGES)) {
          const msgStore = db.createObjectStore(MessageCacheService.STORE_MESSAGES, {
            keyPath: "clientMsgNo",
          });
          msgStore.createIndex("channelTime", ["channelKey", "timestamp"], { unique: false });
          msgStore.createIndex("channelKey", ["channelKey"], { unique: false });
          msgStore.createIndex("channelSeq", ["channelKey", "messageSeq"], { unique: false });
        }

        // meta store: 保存每个 channel 的最新缓存状态
        if (!db.objectStoreNames.contains(MessageCacheService.STORE_META)) {
          db.createObjectStore(MessageCacheService.STORE_META, { keyPath: "channelKey" });
        }
      };
    });

    return this.initPromise;
  }

  private getChannelKey(channel: Channel): string {
    return `${channel.channelType}:${channel.channelID}`;
  }

  private getStore(name: string, mode: IDBTransactionMode = "readonly"): IDBObjectStore {
    if (!this.db) throw new Error("[MessageCache] DB not initialized");
    const tx = this.db.transaction(name, mode);
    return tx.objectStore(name);
  }

  private toArray<T>(request: IDBRequest<T[]>): Promise<T[]> {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private toRequest(request: IDBRequest): Promise<void> {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  // ─── 核心 API ─────────────────────────────────────────

  /**
   * 获取缓存的消息（缓存优先）
   * @param channel 会话
   * @param limit 最大条数
   * @param beforeSeq 获取此 seq 之前的消息（用于翻页）
   */
  async getMessages(channel: Channel, limit = 50, beforeSeq?: number): Promise<CachedMessage[]> {
    try {
      await this.initDB();
      const channelKey = this.getChannelKey(channel);
      const store = this.getStore(MessageCacheService.STORE_MESSAGES);

      const index = store.index("channelTime");
      const range = IDBKeyRange.bound(
        [channelKey, 0],
        [channelKey, beforeSeq ? beforeSeq : Infinity]
      );

      const messages: CachedMessage[] = [];
      const request = index.openCursor(range, "prev");

      return new Promise((resolve, reject) => {
        let count = 0;
        request.onsuccess = (event) => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
          if (cursor && count < limit) {
            messages.push(cursor.value);
            count++;
            cursor.continue();
          } else {
            // 按时间正序返回（ oldest → newest）
            resolve(messages.reverse());
          }
        };
        request.onerror = () => reject(request.error);
      });
    } catch (e) {
      console.error("[MessageCache] getMessages error:", e);
      return [];
    }
  }

  /**
   * 保存消息到缓存
   * @param messages 消息数组
   * @param channel 会话
   */
  async saveMessages(messages: any[], channel: Channel): Promise<void> {
    try {
      await this.initDB();
      if (!messages || messages.length === 0) return;

      const channelKey = this.getChannelKey(channel);
      const tx = this.db!.transaction(
        [MessageCacheService.STORE_MESSAGES, MessageCacheService.STORE_META],
        "readwrite"
      );

      const msgStore = tx.objectStore(MessageCacheService.STORE_MESSAGES);
      const metaStore = tx.objectStore(MessageCacheService.STORE_META);

      let minSeq = Infinity, maxSeq = -Infinity, count = 0;

      for (const msg of messages) {
        const cached: CachedMessage = {
          clientMsgNo: msg.clientMsgNo || msg.client_msg_no || "",
          channelID: channel.channelID,
          channelType: channel.channelType,
          messageID: msg.messageID || msg.message_id || "",
          messageSeq: msg.messageSeq || msg.message_seq || 0,
          contentType: msg.contentType || msg.content_type || 0,
          content: msg.content || msg,
          fromUID: msg.fromUID || msg.from_uid || "",
          timestamp: msg.timestamp || msg.create_time || Date.now(),
          status: msg.status || 0,
          payload: JSON.stringify(msg.content || msg),
        };

        if (cached.messageSeq > 0) {
          minSeq = Math.min(minSeq, cached.messageSeq);
          maxSeq = Math.max(maxSeq, cached.messageSeq);
          count++;
        }

        msgStore.put(cached);
      }

      // 更新 meta
      const existingMeta = await this.toArray(metaStore.get(channelKey)) as MessageCacheMeta | undefined;
      const meta: MessageCacheMeta = {
        channelKey,
        minSeq: existingMeta ? Math.min(existingMeta.minSeq, minSeq) : minSeq,
        maxSeq: existingMeta ? Math.max(existingMeta.maxSeq, maxSeq) : maxSeq,
        count: (existingMeta?.count || 0) + count,
        updatedAt: Date.now(),
      };
      metaStore.put(meta);

      return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) {
      console.error("[MessageCache] saveMessages error:", e);
    }
  }

  /**
   * 删除某会话的全部缓存消息
   */
  async clearMessages(channel: Channel): Promise<void> {
    try {
      await this.initDB();
      const channelKey = this.getChannelKey(channel);
      const tx = this.db!.transaction(
        [MessageCacheService.STORE_MESSAGES, MessageCacheService.STORE_META],
        "readwrite"
      );

      const msgStore = tx.objectStore(MessageCacheService.STORE_MESSAGES);
      const metaStore = tx.objectStore(MessageCacheService.STORE_META);

      // 删除所有该 channel 的消息
      const index = msgStore.index("channelKey");
      const range = IDBKeyRange.only([channelKey]);
      const cursorReq = index.openCursor(range);

      return new Promise((resolve, reject) => {
        cursorReq.onsuccess = (event) => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          }
        };
        cursorReq.onerror = () => reject(cursorReq.error);

        tx.oncomplete = () => {
          metaStore.delete(channelKey);
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) {
      console.error("[MessageCache] clearMessages error:", e);
    }
  }

  /**
   * 获取缓存元数据
   */
  async getMeta(channel: Channel): Promise<MessageCacheMeta | null> {
    try {
      await this.initDB();
      const channelKey = this.getChannelKey(channel);
      const store = this.getStore(MessageCacheService.STORE_META);
      const result = await this.toArray(store.get(channelKey));
      return (result as MessageCacheMeta[])?.length > 0 ? result[0] : null;
    } catch (e) {
      console.error("[MessageCache] getMeta error:", e);
      return null;
    }
  }

  /**
   * 检查缓存是否存在
   */
  async hasCache(channel: Channel): Promise<boolean> {
    const meta = await this.getMeta(channel);
    return !!meta && meta.count > 0;
  }

  /**
   * 获取缓存消息数量
   */
  async getCount(channel: Channel): Promise<number> {
    const meta = await this.getMeta(channel);
    return meta?.count || 0;
  }
}

export const messageCacheService = MessageCacheService.shared;
