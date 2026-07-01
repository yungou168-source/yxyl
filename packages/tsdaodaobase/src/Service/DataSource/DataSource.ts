import { Channel, ChannelInfo, ConversationExtra, Message, Subscriber } from "wukongimjssdk";
import { APIResp } from "../APIClient";

export type ContactsChangeListener = () => void;

export class DataSource {
    channelDataSource!: IChannelDataSource
    commonDataSource!: ICommonDataSource
    bankCardDataSource!: IBankCardDataSource

    // ---------- 联系人数据 ----------
    contactsList: Contacts[] = []
    private contactsChangeListeners: ContactsChangeListener[] = []

    // ---------- 联系人 IndexedDB 缓存 ----------
    private contactsCache = new ContactsCacheService();

    /**
     * 缓存优先 + 后台增量同步（联系人）
     * 1. 立即从 IndexedDB 读取缓存 → 展示（无白屏）
     * 2. 后台执行增量同步 → 更新缓存和 UI
     */
    async loadContactsFromCacheThenSync(): Promise<void> {
        const cached = await this.contactsCache.getContacts();
        if (cached.length > 0) {
            this.contactsList = cached;
            this.notifyContactsChange();
        }
        this.backgroundSyncContacts();
    }

    /**
     * 后台增量同步联系人（不阻塞 UI）
     */
    private async backgroundSyncContacts(): Promise<void> {
        try {
            const results = await this.commonDataSource.contactsSync(this.contactsMaxSyncVersion());
            if (results && results.length > 0) {
                const newContactsList = new Array();
                for (let index = 0; index < this.contactsList.length; index++) {
                    const oldContacts = this.contactsList[index];
                    let exist = false;
                    for (const newContacts of results) {
                        if (oldContacts.uid === newContacts.uid) {
                            exist = true;
                            break;
                        }
                    }
                    if (!exist) {
                        newContactsList.push(oldContacts);
                    }
                }
                newContactsList.push(...results);
                this.contactsList = newContactsList;
                this.notifyContactsChange();
            }
            await this.contactsCache.saveContacts(this.contactsList);
        } catch (err) {
            console.warn("[DataSource] backgroundSyncContacts error:", err);
        }
    }

    async contactsSync(): Promise<void> {
        const maxVersion = this.contactsMaxSyncVersion()
        const results = await this.commonDataSource.contactsSync(maxVersion)
        if (results && results.length > 0) {
            const newContactsList = new Array()
            for (let index = 0; index < this.contactsList.length; index++) {
                const oldContacts = this.contactsList[index];
                var exist: boolean = false
                for (const newContacts of results) {
                    if (oldContacts.uid === newContacts.uid) {
                        exist = true
                        break
                    }
                }
                if (!exist) {
                    newContactsList.push(oldContacts)
                }
            }
            newContactsList.push(...results)

            this.contactsList = newContactsList
            this.notifyContactsChange()
        }
        try {
            await this.contactsCache.saveContacts(this.contactsList);
        } catch (err) {
            console.warn("[DataSource] saveContacts error:", err);
        }
    }

    private contactsMaxSyncVersion() {
        if (this.contactsList && this.contactsList.length > 0) {
            const lastContacts = this.contactsList[this.contactsList.length - 1]
            return lastContacts.version
        }
        return ""
    }

    addContactsChangeListener(listener: ContactsChangeListener) {
        this.contactsChangeListeners.push(listener)
    }
    removeContactsChangeListener(listener: ContactsChangeListener) {
        const len = this.contactsChangeListeners.length;
        for (let i = 0; i < len; i++) {
            if (listener === this.contactsChangeListeners[i]) {
                this.contactsChangeListeners.splice(i, 1)
                return
            }
        }
    }

    public notifyContactsChange() {
        if (this.contactsChangeListeners) {
            this.contactsChangeListeners.forEach((listener: ContactsChangeListener) => {
                if (listener) {
                    listener();
                }
            });
        }
    }
}

export enum ContactsStatus {
    Blacklist = 2 // 黑明单
}

export class Contacts {
    uid!: string
    name!: string
    mute!: boolean
    top!: boolean
    sex!: number
    online!: boolean
    receipt!: boolean
    robot!: boolean
    lastOffline!: number
    category!: string
    follow!: number
    remark!: string
    chatPwdOn!: boolean
    status!: ContactsStatus
    shortNo!: string
    sourceDesc!: string
    vercode!: string
    screenshot!: boolean
    revokeRemind!: boolean
    beBlacklist!: boolean
    beDeleted!: boolean
    version!: string
    avatar!: string
}

export class BankCard implements APIResp {
    fill(data: any): void {
        this.id = data.id
        this.bankName = data.bank_name || ""
        this.bankAccount = data.bank_account || ""
        this.accountName = data.account_name || ""
        this.phone = data.phone || ""
        this.isDefault = data.is_default === 1
        this.createdAt = data.created_at || ""
        this.updatedAt = data.updated_at || ""
    }
    id!: number
    bankName!: string
    bankAccount!: string
    accountName!: string
    phone!: string
    isDefault!: boolean
    createdAt!: string
    updatedAt!: string
}

export class Bank implements APIResp {
    fill(data: any): void {
        this.id = data.id
        this.name = data.name || ""
        this.shortName = data.short_name || ""
        this.sort = data.sort || 0
        this.status = data.status || 0
    }
    id!: number
    name!: string
    shortName!: string
    sort!: number
    status!: number
}

export interface IBankCardDataSource {
    bankCardList(): Promise<BankCard[]>
    bankList(): Promise<Bank[]>
    bankCardAdd(req: {
        bankName: string
        bankAccount: string
        accountName: string
        phone: string
        isDefault?: boolean
    }): Promise<void>
    bankCardUpdate(id: number, req: {
        bankName?: string
        bankAccount?: string
        accountName?: string
        phone?: string
        isDefault?: boolean
    }): Promise<void>
    bankCardDelete(id: number): Promise<void>
    bankCardSetDefault(id: number): Promise<void>
}

export interface ICommonDataSource {
    imConnectAddr(): Promise<string> // im的连接地址
    imConnectAddrs(): Promise<string[]> // im的连接地址

    /**
     *  联系人同步
     * @param version 版本号 
     */
    contactsSync(version: string): Promise<Contacts[]>

    /**
    *  获取图片完整地址
    * @param path  图片路径
    * @param opts 参数
    */
    getImageURL(path: string, opts?: { width: number, height: number }): string
    getFileURL(path: string): string

    /**
   * 确认好友申请
   * @param token 
   */
    friendSure(token: string): Promise<void>

    /**
     * 好友申请
     * @param req 
     */
    friendApply(req: { uid: string, remark: string, vercode: string }): Promise<void>

    /**
    * 我的二维码
    */
    qrcodeMy(): Promise<any>

    /**
     * 搜索用户
     * @param keyword 
     */
    searchUser(keyword: string): Promise<any>

    /**
     * 用户贴图类别
     */
    userStickerCategory(): Promise<any>

    /**
     * 通过类别获取表情 
     * @param category 
     */
    getStickers(category: string): Promise<any>


    /**
    * 获取所有收藏
    */
    getFavoritesAll(): Promise<any>

    /**
     * 收藏消息
     * @param message 
     */
    favorities(message: Message): Promise<void>

    /**
     * 删除收藏
     * @param id 
     */
    favoritiesDelete(id: string): Promise<void>

    /**
   *  搜索好友
   * @param keyword 关键字
   */
    searchFriends(keyword?: string): Promise<ChannelInfo[]>

    /**
     * 删除好友
     * @param uid 
     */
    deleteFriend(uid: string): Promise<void>

    /**
     *  用户备注
     * @param uid 
     * @param remark 
     */
    userRemark(uid: string, remark: string): Promise<void>

    /**
     * 黑名单添加
     * @param uid 
     */
    blacklistAdd(uid: string): Promise<void>

    /**
     * 黑名单移除
     * @param uid 
     */
    blacklistRemove(uid: string): Promise<void>

    /**
     * 禁言/解禁群成员
     * @param channelNo 群组编号
     * @param memberUID 成员UID
     * @param action 操作类型: 0=解禁, 1=禁言
     * @param key 禁言时长key: 1=1分钟,2=10分钟,3=1小时,4=1天,5=7天,6=30天
     */
    forbiddenMember(channelNo: string, memberUID: string, action: number, key: number): Promise<void>

    /**
     * 获取群公告
     * @param groupNo 群组编号
     */
    getGroupNotice(groupNo: string): Promise<any>

    /**
     * 设置群公告
     * @param groupNo 群组编号
     * @param notice 公告内容
     * @param messageID 关联消息ID
     * @param messageSeq 关联消息序号
     */
    setGroupNotice(groupNo: string, notice: string, messageID?: string, messageSeq?: number): Promise<void>

    /**
     * 设置群公告置顶状态
     * @param groupNo 群组编号
     * @param pinned 是否置顶: 0=取消置顶, 1=置顶
     */
    setGroupNoticePinned(groupNo: string, pinned: number): Promise<void>

    /**
     * 删除群公告
     * @param groupNo 群组编号
     */
    deleteGroupNotice(groupNo: string): Promise<void>

}


export class ChannelField {
    static channelName: string = "name"
    static notice = "notice"
}

export interface IChannelDataSource {

    /**
     * 修改频道属性
     * @param channel 
     * @param field 频道属性
     * @param value  属性对应的值
     */

    updateField(channel: Channel, field: string, value: string): Promise<void>


    /**
     *  获取频道二维码
     * @param channel 
     */
    qrcode(channel: Channel): Promise<ChannelQrcodeResp>

    /**
     * 移除订阅者
     * @param uids 
     */
    removeSubscribers(channel: Channel, uids: string[]): Promise<void>

    /**
     * 添加订阅者
     * @param uids 
     */
    addSubscribers(channel: Channel, uids: string[]): Promise<void>

    /**
     * 获取订阅者
     * @param channel 
     */
    subscribers(channel: Channel, req: {
        keyword?: string, // 搜索关键字
        limit?: number, // 每页数量
        page?: number, // 页码
    }): Promise<Subscriber[]>

    /**
     * 更新频道设置
     * @param setting 
     * @param channel 
     */
    updateSetting(setting: any, channel: Channel): Promise<void>

    /**
   *  获取保存的群聊
   * @param keyword 关键字
   */
    groupSaveList(): Promise<ChannelInfo[]>

    /**
     *  创建频道
     * @param uids 成员uid列表
     * @param name 群名称（可选，默认使用前3个成员名称拼接）
     * @param memberNames 成员名称列表（可选）
     */
    createChannel(uids: string[], name?: string, memberNames?: string[]): Promise<any>

    /**
     * 更新订阅者的属性
     * @param channel 
     * @param attr 
     */
    subscriberAttrUpdate(channel: Channel, subscriberUID: string, attr: any): Promise<any>

    /**
     * 退出频道
     * @param channel 
     */
    exitChannel(channel: Channel): Promise<void>

    /**
     * 频道拥有者转移
     * @param channel 
     * @param toUID 
     */
    channelTransferOwner(channel: Channel, toUID: string): Promise<void>

    /**
     * 移除管理者
     * @param channel 
     * @param uids 
     */
    managerRemove(channel: Channel, uids: string[]): Promise<void>

    /**
     * 添加管理员
     * @param channel 
     * @param uids 
     */
    managerAdd(channel: Channel, uids: string[]): Promise<void>

    /**
     * 黑名单添加
     * @param channel 
     * @param uids 
     */
    blacklistAdd(channel: Channel, uids: string[]): Promise<void>

    /**
     * 黑名单移除
     * @param channel 
     * @param uids 
     */
    blacklistRemove(channel: Channel, uids: string[]): Promise<void>

    /**
     * 更新扩展
     * @param conversationExtra
     */
    conversationExtraUpdate(conversationExtra: ConversationExtra): Promise<void>

    /**
     * 保存群到通讯录
     * @param groupNo 群编号
     * @param save 1=保存到通讯录，0=取消保存
     */
    saveGroup(groupNo: string, save: number): Promise<void>
}

export class ChannelQrcodeResp implements APIResp {
    fill(data: any): void {
        this.qrcode = data.qrcode
        this.expire = data.expire
    }
    qrcode!: string
    expire!: string
}

// ─── 联系人 IndexedDB 缓存服务 ────────────────────────────────

class ContactsCacheService {
    private static readonly DB_NAME = "contacts_cache";
    private static readonly DB_VERSION = 1;
    private static readonly STORE_CONTACTS = "contacts";

    private db: IDBDatabase | null = null;
    private dbInitPromise: Promise<void> | null = null;

    private initDB(): Promise<void> {
        if (this.db) return Promise.resolve();
        if (this.dbInitPromise) return this.dbInitPromise;

        this.dbInitPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open(
                ContactsCacheService.DB_NAME,
                ContactsCacheService.DB_VERSION
            );

            request.onerror = () => {
                console.error("[ContactsCache] IndexedDB open error:", request.error);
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
                if (!db.objectStoreNames.contains(ContactsCacheService.STORE_CONTACTS)) {
                    db.createObjectStore(ContactsCacheService.STORE_CONTACTS, {
                        keyPath: "uid",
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

    async saveContacts(contacts: Contacts[]): Promise<void> {
        const store = await this.getStore(
            ContactsCacheService.STORE_CONTACTS,
            "readwrite"
        );
        await this.toArray(store.clear());
        for (const contact of contacts) {
            await this.toArray(store.put(contact));
        }
    }

    async getContacts(): Promise<Contacts[]> {
        try {
            const store = await this.getStore(ContactsCacheService.STORE_CONTACTS);
            return await this.toArray(store.getAll());
        } catch (err) {
            console.warn("[ContactsCache] getContacts error:", err);
            return [];
        }
    }
}