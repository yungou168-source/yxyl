import { Bank, BankCard, ChannelQrcodeResp, Contacts, IBankCardDataSource, IChannelDataSource, ICommonDataSource, WKApp, RequestConfig, GroupRole } from "@tsdaodao/base";
import { Channel, ChannelInfo, ChannelTypeGroup, ChannelTypePerson, WKSDK, Message, MessageContentType,ConversationExtra,Subscriber } from "wukongimjssdk";

export class ChannelDataSource implements IChannelDataSource {

    async exitChannel(channel: Channel): Promise<void> {
        if (channel.channelType === ChannelTypePerson) {
            return
        }
        return WKApp.apiClient.post(`groups/${channel.channelID}/exit`)
    }

    async channelTransferOwner(channel: Channel, toUID: string): Promise<void> {
        if (channel.channelType === ChannelTypePerson) {
            return
        }
        return WKApp.apiClient.post(`groups/${channel.channelID}/transfer/${toUID}`)
    }

    async subscriberAttrUpdate(channel: Channel, subscriberUID: string, attr: any): Promise<any> {
        if (channel.channelType === ChannelTypePerson) {
            return
        }
        return WKApp.apiClient.put(`groups/${channel.channelID}/members/${subscriberUID}`, attr)
    }
    createChannel(uids: string[], name?: string, memberNames?: string[]): Promise<any> {
        return WKApp.apiClient.post(`group/create`, {
            members: uids,
            name: name || "",
            member_names: memberNames || []
        });
    }
    async groupSaveList(): Promise<ChannelInfo[]> {
        const resp = await WKApp.apiClient.get('group/my');
        const channelInfos = [];
        if (resp) {

            if (resp.length === 0) return [];
            for (const data of resp) {
                let channelInfo = new ChannelInfo();
                channelInfo.channel = new Channel(data.group_no, ChannelTypeGroup);
                channelInfo.title = data.name;
                channelInfo.logo = WKApp.shared.avatarChannel(channelInfo.channel);
                channelInfo.mute = data.mute === 1;
                channelInfo.top = data.top === 1;
                channelInfo.orgData = data;
                if (!channelInfo.orgData) {
                    channelInfo.orgData = {}
                }
                if (channelInfo.orgData.remark && channelInfo.orgData.remark !== "") {
                    channelInfo.orgData.displayName = channelInfo.orgData.remark;
                } else {
                    channelInfo.orgData.displayName = channelInfo.title;
                }

                channelInfos.push(channelInfo);
            }
        }
        return channelInfos;
    }
    removeSubscribers(channel: Channel, uids: string[]): Promise<void> {
        return WKApp.apiClient.delete(`groups/${channel.channelID}/members`, {
            data: {
                members: uids,
            }
        })
    }
    addSubscribers(channel: Channel, uids: string[]): Promise<void> {
        return WKApp.apiClient.post(`groups/${channel.channelID}/members`, {
            members: uids,
        })
    }

    async subscribers(channel: Channel,req:{
        keyword?:string, // 搜索关键字
        limit?:number, // 每页数量
        page?:number, // 页码
    }): Promise<Subscriber[]> {
        const resp = await WKApp.apiClient.get(`groups/${channel.channelID}/members`, {
           param: req
        })
        let members = new Array<Subscriber>();
        if (resp) {
            for (let i = 0; i < resp.length; i++) {
                let memberMap = resp[i];
                let member = new Subscriber();
                member.uid = memberMap.uid;
                member.name = memberMap.name;
                member.remark = memberMap.remark;
                member.role = memberMap.role;
                member.version = memberMap.version;
                member.isDeleted = memberMap.is_deleted;
                member.status = memberMap.status;
                member.orgData = memberMap
                member.avatar = WKApp.shared.avatarUser(member.uid)
                members.push(member);
            }
        }
        return members
    }

    updateField(channel: Channel, field: string, value: string): Promise<void> {
        const param: any = {}
        param[field] = value
        return WKApp.apiClient.put(`groups/${channel.channelID}`, param)
    }

    qrcode(channel: Channel): Promise<ChannelQrcodeResp> {
        return WKApp.apiClient.get(`groups/${channel.channelID}/qrcode`, {
            resp: () => {
                return new ChannelQrcodeResp()
            }
        })
    }

    async updateSetting(setting: any, channel: Channel): Promise<void> {
        if (channel.channelType === ChannelTypeGroup) {
            return WKApp.apiClient.put(`groups/${channel.channelID}/setting`, setting)
        } else if (channel.channelType === ChannelTypePerson) { // 个人信息
            return WKApp.apiClient.put(`users/${channel.channelID}/setting`, setting)
        }
    }

    async managerRemove(channel: Channel, uids: string[]): Promise<void> {
        return WKApp.apiClient.delete(`groups/${channel.channelID}/managers`, {
            data: uids,
        })
    }

    async managerAdd(channel: Channel, uids: string[]): Promise<void> {
        return WKApp.apiClient.post(`groups/${channel.channelID}/managers`, uids)
    }

    blacklistAdd(channel: Channel, uids: string[]): Promise<void> {
        return WKApp.apiClient.post(`groups/${channel.channelID}/blacklist/add`, { uids: uids })
    }


    blacklistRemove(channel: Channel, uids: string[]): Promise<void> {
        return WKApp.apiClient.post(`groups/${channel.channelID}/blacklist/remove`, { uids: uids })
    }

    conversationExtraUpdate(conversationExtra:ConversationExtra): Promise<void> {
        return WKApp.apiClient.post(`conversations/${conversationExtra.channel.channelID}/${conversationExtra.channel.channelType}/extra`,{
            "browse_to": conversationExtra.browseTo,
            "keep_message_seq": conversationExtra.keepMessageSeq,
            "keep_offset_y": conversationExtra.keepOffsetY,
            "draft": conversationExtra.draft||""

        })
    }

    saveGroup(groupNo: string, save: number = 1): Promise<void> {
        return WKApp.apiClient.put(`groups/${groupNo}/setting`, { save: save })
    }
}

export class CommonDataSource implements ICommonDataSource {
    blacklistAdd(uid: string): Promise<void> {
        return WKApp.apiClient.post(`user/blacklist/${uid}`)
    }
    blacklistRemove(uid: string): Promise<void> {
        return WKApp.apiClient.delete(`user/blacklist/${uid}`)
    }

    forbiddenMember(channelNo: string, memberUID: string, action: number, key: number): Promise<void> {
        return WKApp.apiClient.post(`groups/${channelNo}/forbidden_with_member`, {
            member_uid: memberUID,
            action: action,
            key: key,
        });
    }

    deleteFriend(uid:string): Promise<void> {
        return WKApp.apiClient.delete(`friends/${uid}`)
    }

    userRemark(uid: string, remark: string): Promise<void> {
        return WKApp.apiClient.put(`friend/remark`, { uid: uid, remark: remark })
    }
    getFavoritesAll(): Promise<any> {
        // TODO: 这里先取10000足够 等后面再做分页
        return WKApp.apiClient.get(`favorite/my?page_index=1&page_size=10000`)
    }
    favorities(message: Message): Promise<void>{
        var content: string = ""
        if (message.contentType === MessageContentType.text) {
            content = message.content.contentObj.content;
        } else if (message.contentType === MessageContentType.image) {
            content = message.content.contentObj.url;
        }
        const fromChannelInfo = WKSDK.shared().channelManager.getChannelInfo(new Channel(message.fromUID, ChannelTypePerson))
        return WKApp.apiClient.post(`favorites`, {
            type: message.contentType,
            unique_key: message.messageID,
            author_name: fromChannelInfo?.title || "",
            author_uid: message.fromUID,
            payload: { content: content },
        })
    }
    favoritiesDelete(id: string): Promise<void> {
        return WKApp.apiClient.delete(`favorites/${id}`)
    }
    userStickerCategory(): Promise<any> {
        return WKApp.apiClient.get(`sticker/user/category`)
    }
    getStickers(category: string): Promise<any> {
        return WKApp.apiClient.get(`sticker/user/sticker?category=${category}`)
    }
    searchUser(keyword: string): Promise<any> {
        return WKApp.apiClient.get(`user/search?keyword=${keyword}`)
    }
    qrcodeMy(): Promise<any> {
        return WKApp.apiClient.get("user/qrcode")
    }

    friendSure(token: string): Promise<void> {
        return WKApp.apiClient.post("friend/sure", {
            "token": token,
        })
    }

    friendApply(req:{uid:string,remark:string,vercode:string}):Promise<void> {
        return WKApp.apiClient.post(`friend/apply`,{to_uid:req.uid,remark:req.remark,vercode:req.vercode},)
    }

    /**
    *  获取图片完整地址
    * @param path  图片路径，格式如 "file/preview/chat/xxx.jpg"
    * @param opts 参数
    */
    getImageURL(path: string, opts?: { width: number, height: number }): string {
        if (!path) return "";
        if (path.length > 4 && path.substring(0, 4) === 'http') {
            return path;
        }
        const baseURL = WKApp.apiClient.config.apiURL || "";
        // path 格式为 "file/preview/..."，直接拼接 apiURL + path
        // 结果: https://api.backback.org/v1/file/preview/file/preview/chat/xxx.jpg
        // 服务器 getFile 接口会去掉重复的 file/preview/ 前缀
        return `${baseURL}${path}`;
    }
    getFileURL(path: string): string {
        if (!path) return "";
        if (path.length > 4 && path.substring(0, 4) === 'http') {
            return path;
        }
        const baseURL = WKApp.apiClient.config.apiURL || "";
        return `${baseURL}${path}`;
    }


    async contactsSync(version: string): Promise<Contacts[]> {
        const results = await WKApp.apiClient.get(`friend/sync`, {
            param: { version: version,"api_version":"1" },
        })
        const contactsList = new Array<Contacts>()
        if (results) {
            for (const result of results) {
                contactsList.push(this.toContacts(result))
            }
        }
        return contactsList

    }
    imConnectAddr(): Promise<string> {
        return WKApp.apiClient.get(`users/${WKApp.loginInfo.uid}/im`).then((resp) => {
            let addr = resp.wss_addr
            if(!addr || addr==='') {
                addr =  resp.ws_addr
            }
            return addr
        });
    }
    imConnectAddrs(): Promise<string[]> {
        return WKApp.apiClient.get(`users/${WKApp.loginInfo.uid}/im`).then((resp) => {
            let addr = resp.wss_addr
            if(!addr || addr==='') {
                addr =  resp.ws_addr
            }
            return [addr]
        });
    }

    toContacts(resultDic: any): Contacts {
        const contacts = new Contacts()
        contacts.uid = resultDic["uid"] || ""
        contacts.name = resultDic["name"] || ""
        contacts.remark = resultDic["remark"] || ""
        if (resultDic["version"]) {
            contacts.version = resultDic["version"] + ""
        }
        contacts.avatar = WKApp.shared.avatarUser(contacts.uid)
        contacts.status = resultDic["status"] || 0
        contacts.follow = resultDic["follow"] || 0
        contacts.vercode = resultDic["vercode"] || ""

        return contacts
    }

    async searchFriends(keyword?: string): Promise<ChannelInfo[]> {
        let resp = await WKApp.apiClient.get('friend/sync', {
            param: {
                "keyword": keyword,
                "api_version":"1"
            }
        })
        const channelInfos = [];
        if (resp) {
            for (const data of resp) {
                if (data.is_deleted === 1) {
                    continue
                }
                let channelInfo = new ChannelInfo();
                channelInfo.channel = new Channel(data.uid, ChannelTypePerson);
                channelInfo.title = data.name;
                channelInfo.logo = WKApp.shared.avatarChannel(channelInfo.channel);
                channelInfo.mute = data.mute === 1;
                channelInfo.top = data.top === 1;
                channelInfo.orgData = data;
                if (!channelInfo.orgData) {
                    channelInfo.orgData = {}
                }
                if (channelInfo.orgData.remark && channelInfo.orgData.remark !== "") {
                    channelInfo.orgData.displayName = channelInfo.orgData.remark;
                } else {
                    channelInfo.orgData.displayName = channelInfo.title;
                }

                channelInfos.push(channelInfo);
            }
        }
        return channelInfos;
    }

    /**
     * 获取群公告
     * @param groupNo 群组编号
     */
    async getGroupNotice(groupNo: string): Promise<any> {
        return WKApp.apiClient.get(`groups/${groupNo}/notice`)
    }

    /**
     * 设置群公告
     * @param groupNo 群组编号
     * @param notice 公告内容
     * @param messageID 关联消息ID
     * @param messageSeq 关联消息序号
     */
    async setGroupNotice(groupNo: string, notice: string, messageID?: string, messageSeq?: number): Promise<void> {
        try {
            await WKApp.apiClient.put(`groups/${groupNo}/notice`, {
                notice,
                message_id: messageID || "",
                message_seq: messageSeq || 0
            })
        } catch (err) {
            await WKApp.apiClient.put(`groups/${groupNo}`, { notice })
            return
        }

        try {
            await WKApp.apiClient.put(`groups/${groupNo}`, { notice })
        } catch (err) {
            console.warn("[CommonDataSource] sync group notice field failed:", err)
        }
    }

    /**
     * 设置群公告置顶状态
     * @param groupNo 群组编号
     * @param pinned 是否置顶: 0=取消置顶, 1=置顶
     */
    async setGroupNoticePinned(groupNo: string, pinned: number): Promise<void> {
        return WKApp.apiClient.put(`groups/${groupNo}/notice/pinned`, { pinned })
    }

    /**
     * 删除群公告
     * @param groupNo 群组编号
     */
    async deleteGroupNotice(groupNo: string): Promise<void> {
        return WKApp.apiClient.delete(`groups/${groupNo}/notice`)
    }

}

export class BankCardDataSource implements IBankCardDataSource {

    async bankList(): Promise<Bank[]> {
        const rawResp: any = await WKApp.apiClient.get('user/bank/list');
        if (!rawResp) return [];
        const list = Array.isArray(rawResp) ? rawResp
            : rawResp?.data ? rawResp.data
            : rawResp?.list ? rawResp.list
            : rawResp?.banks || [];
        if (!Array.isArray(list)) return [];
        return list.map((item: any) => {
            const bank = new Bank();
            bank.id = item.id || 0;
            bank.name = item.name || '';
            bank.shortName = item.short_name || item.shortName || '';
            bank.sort = item.sort || 0;
            bank.status = item.status || 0;
            return bank;
        });
    }

    async bankCardList(): Promise<BankCard[]> {
        const rawResp: any = await WKApp.apiClient.get('user/bankcard/list');
        if (!rawResp) return [];
        const list = Array.isArray(rawResp) ? rawResp
            : rawResp?.data ? rawResp.data
            : rawResp?.list ? rawResp.list
            : rawResp?.bankCards || [];
        if (!Array.isArray(list)) return [];
        return list.map((item: any) => {
            const card = new BankCard();
            card.id = item.id || 0;
            card.bankName = item.bank_name || item.bankName || '';
            card.bankAccount = item.bank_account || item.card_no || item.cardNo || '';
            card.accountName = item.account_name || item.accountName || '';
            card.phone = item.phone || '';
            card.isDefault = item.is_default === 1 || item.isDefault === true;
            card.createdAt = item.created_at || item.createdAt || '';
            card.updatedAt = item.updated_at || item.updatedAt || '';
            return card;
        });
    }

    async bankCardAdd(req: {
        bankName: string
        bankAccount: string
        accountName: string
        phone: string
        isDefault?: boolean
    }): Promise<void> {
        return WKApp.apiClient.post('user/bankcard/add', {
            bank_name: req.bankName,
            bank_account: req.bankAccount,
            account_name: req.accountName,
            phone: req.phone,
            is_default: req.isDefault ? 1 : 0,
        })
    }

    async bankCardUpdate(id: number, req: {
        bankName?: string
        bankAccount?: string
        accountName?: string
        phone?: string
        isDefault?: boolean
    }): Promise<void> {
        const data: any = {}
        if (req.bankName !== undefined) data.bank_name = req.bankName
        if (req.bankAccount !== undefined) data.bank_account = req.bankAccount
        if (req.accountName !== undefined) data.account_name = req.accountName
        if (req.phone !== undefined) data.phone = req.phone
        if (req.isDefault !== undefined) data.is_default = req.isDefault ? 1 : 0
        return WKApp.apiClient.put(`user/bankcard/update`, { id, ...data })
    }

    async bankCardDelete(id: number): Promise<void> {
        return WKApp.apiClient.delete(`user/bankcard/${id}`)
    }

    async bankCardSetDefault(id: number): Promise<void> {
        return WKApp.apiClient.put(`user/bankcard/${id}/default`)
    }
}
