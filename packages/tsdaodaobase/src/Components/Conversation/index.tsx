import { Channel, ChannelTypeGroup, ChannelTypePerson, ConversationAction, WKSDK, Mention, Message, MessageContent, Reminder, ReminderType, Reply, MessageText, MessageContentType } from "wukongimjssdk";
import React, { Component, HTMLProps, createRef } from "react";
import Provider from "../../Service/Provider";
import ConversationVM from "./vm";
import "./index.css"
import { MessageWrap } from "../../Service/Model";
import { cloneMessageContent } from "../../Utils/messageClone";
import WKApp from "../../App";
import { RevokeCell } from "../../Messages/Revoke";
import { MessageContentTypeConst } from "../../Service/Const";
import ConversationContext from "./context";
import MessageInput, { MentionModel, MessageInputContext } from "../MessageInput";
import ContextMenus, { ContextMenusContext } from "../ContextMenus";
import classNames from "classnames";
import WKAvatar from "../WKAvatar";
import { IconClose, IconEdit, IconReply } from "@douyinfe/semi-icons";
import { Toast, Spin } from "@douyinfe/semi-ui";
import { FlameMessageCell } from "../../Messages/Flame";
import MessageReaded from "../MessageReaded";
import { PinnedMessagesBar } from "../PinnedMessages";
import { GroupAnnouncementBar } from "../GroupAnnouncement";
import { Virtuoso, VirtuosoHandle } from "react-virtuoso";

export interface ConversationProps {
    channel: Channel
    chatBg?: string // 聊天背景
    shouldShowHistorySplit?: boolean
    initLocateMessageSeq?: number
    onContext?: (ctx: ConversationContext) => void
}



export class Conversation extends Component<ConversationProps> implements ConversationContext {
    vm!: ConversationVM
    contextMenusContext!: ContextMenusContext
    avatarMenusContext!: ContextMenusContext // 点击头像弹出的菜单
    _messageInputContext!: MessageInputContext
    scrollTimer: number | null = null
    updateBrowseToMessageSeqAndReminderDoneing: boolean = false
    private _dragFileCallback?: (file: File) => void
    // 已读弹窗相关
    private _showMessageReaded: boolean = false
    private _messageReadedMessageID: string = ""
    private _channelInfoListener?: (channelInfo: ChannelInfo) => void
    // react-virtuoso 滚动控制
    private _virtuosoRef = createRef<VirtuosoHandle>()
    // 虚拟化后的滚动偏移缓存
    private _virtuosoScrollOffset: Map<string, number> = new Map()
    // 是否已虚拟化
    private _isVirtuoso: boolean = true

    constructor(props: any) {
        super(props)
        this.state = {
            isAtBottom: true,
        }
    }


    async sendMessage(content: MessageContent, channel?: Channel): Promise<Message> {
        // const { channel } = this.props
        let c = channel
        if (!c) {
            c = this.props.channel
        }
        const message = await this.vm.sendMessage(content, c)
        return message
    }

    fowardMessageUI(message: Message): void {
        WKApp.shared.baseContext.showConversationSelect((channels: Channel[]) => {
            const cloneContent = cloneMessageContent(message.content);
            for (const channel of channels) {
                this.sendMessage(cloneContent, channel)
            }
        })
    }
    async resendMessage(message: Message): Promise<Message> {
        await this.vm.deleteMessagesFromLocal([message])
        const newMessage = await this.vm.sendMessage(message.content, message.channel)
        return newMessage
    }
    scrollToBottom(animate?: boolean): void {
        this.vm.scrollToBottom(animate || false)
    }
    insertText(text: string): void {
        this.messageInputContext().insertText(text)
    }
    editOn(): boolean {
        return this.vm.editOn
    }
    setEditOn(edit: boolean): void {
        this.vm.editOn = edit
        if (this.vm.selectMessage && edit) {
            this.vm.checkedMessage(this.vm.selectMessage, true)
        }
    }
    checkeMessage(message: Message, checked: boolean): void {
        this.vm.checkedMessage(message, checked)
    }
    deleteMessages(messages: Message[]): void {
        this.vm.deleteMessages(messages)
    }
    revokeMessage(message: Message): Promise<void> {
        return this.vm.revokeMessage(message)
    }
    editMessage(messageID: String, messageSeq: number, channelID: String, channelType: number, content: String): Promise<void> {
        return this.vm.editMessage(messageID, messageSeq, channelID, channelType, content)
    }
    onTapAvatar(uid: string, event: React.MouseEvent<Element, MouseEvent>): void {

        this.vm.selectUID = uid
        this.avatarMenusContext.show(event)
    }

    // 定位消息
    locateMessage(messageSeq: number) {
        const messageWrap = this.vm.findMessageWithMessageSeq(messageSeq)
        if (messageWrap) { // 本地存在则直接滚动到消息位置即可
            this._scrollToMessageVirtuoso(messageWrap)
            messageWrap.locateRemind = true
            this.vm.notifyListener()
            return
        }
        // 本地不存在，则需要远程获取后再定位到消息
        this.vm.requestMessagesOfFirstPage(messageSeq, () => {
            const newMessageWrap = this.vm.findMessageWithMessageSeq(messageSeq)
            if (newMessageWrap) {
                newMessageWrap.locateRemind = true
                this.vm.notifyListener()
            }
            return
        })
    }

    // 显示用户信息
    showUser(uid: string) {
        let fromChannel: Channel | undefined
        let vercode: string | undefined
        if (this.vm.channel.channelType === ChannelTypeGroup) {
            fromChannel = this.vm.channel
            const subscriber = this.vm.subscriberWithUID(uid)
            if (subscriber?.orgData?.vercode) {
                vercode = subscriber?.orgData?.vercode
            }
        }
        WKApp.shared.baseContext.showUserInfo(uid, fromChannel, vercode)
    }

    // 回复消息
    reply(message: Message, handlerType: number): void {
        if (message.fromUID !== WKApp.loginInfo.uid) {
            const channelInfo = WKSDK.shared().channelManager.getChannelInfo(new Channel(message.fromUID, ChannelTypePerson))
            let name = ""
            if (channelInfo) {
                name = channelInfo.title
            }
            this._messageInputContext.addMention(message.fromUID, name)

        }
        if (handlerType === 2) {
            let content = message.remoteExtra?.isEdit ? message.remoteExtra?.contentEdit?.conversationDigest : message.content.conversationDigest
            this.insertText(content)
        }
        this.vm.currentHandlerType = handlerType
        this.vm.currentReplyMessage = message
    }

    setDragFileCallback(f: (file: File) => void): void {
        this._dragFileCallback = f
    }

    // 显示消息已读弹窗
    showMessageReaded(messageID: string): void {
        this._showMessageReaded = true
        this._messageReadedMessageID = messageID
        this.setState({})
    }

    // 关闭消息已读弹窗
    hideMessageReaded(): void {
        this._showMessageReaded = false
        this._messageReadedMessageID = ""
        this.setState({})
    }

    channel(): Channel {
        return this.vm.channel
    }

    // ─── react-virtuoso 滚动控制 API ─────────────────────────────────────
    private _scrollToVirtuosoBottom(animate: boolean) {
        if (!this._virtuosoRef.current || !this._isVirtuoso) return;
        if (animate) {
            this._virtuosoRef.current.scrollToIndex({
                index: this.vm.messages.length - 1,
                align: "end",
                behavior: "smooth",
            });
        } else {
            this._virtuosoRef.current.scrollToIndex({
                index: this.vm.messages.length - 1,
                align: "end",
                behavior: "auto",
            });
        }
    }

    private _scrollToVirtuosoMessage(message: MessageWrap) {
        if (!this._virtuosoRef.current || !this._isVirtuoso) return;
        const index = this.vm.messages.findIndex(m => m.clientMsgNo === message.clientMsgNo);
        if (index >= 0) {
            this._virtuosoRef.current.scrollToIndex({
                index,
                align: "center",
                behavior: "auto",
            });
        }
    }

    private _getVirtuosoScrollDirection(): "top" | "bottom" {
        if (!this._virtuosoRef.current || !this._isVirtuoso) return "bottom";
        const state = (this._virtuosoRef.current as any)._getState?.() || {};
        return state.scrollTop > 100 ? "top" : "bottom";
    }

    // ─── 兼容层：统一滚动 API ─────────────────────────────────────────────
    scrollToBottom(animate: boolean): void {
        if (this._isVirtuoso) {
            this._scrollToVirtuosoBottom(animate);
        } else {
            this.vm.scrollToBottom(animate);
        }
    }

    private _scrollToMessageVirtuoso(message: MessageWrap): void {
        this._scrollToVirtuosoMessage(message);
    }

    // 显示消息上下文菜单
    showContextMenus(message: Message, event: React.MouseEvent) {
        this.vm.selectMessage = message
        this.contextMenusContext.show(event)
    }
    hideContextMenus(): void {
        this.contextMenusContext.hide()
    }

    messageInputContext(): MessageInputContext {
        return this._messageInputContext
    }


    componentDidMount() {

        const { channel, onContext } = this.props
        if (onContext) {
            onContext(this)
        }
        WKApp.shared.openChannel = channel
        // 草稿恢复已由 MessageInput 组件通过 DraftService 自动处理

        // 加载群公告
        if (this.vm.channel.channelType === ChannelTypeGroup) {
            this.vm.loadGroupNotice()
            // 监听 channelInfo 更新（如管理员在群设置里改了公告/置顶），同步刷新群公告栏
            this._channelInfoListener = (channelInfo: ChannelInfo) => {
                if (channelInfo?.channel?.isEqual(channel)) {
                    this.vm.syncGroupNoticeFromChannelInfo()
                }
            }
            WKSDK.shared().channelManager.addListener(this._channelInfoListener)
        }

        window.onbeforeunload = () => { // 浏览器关闭
            console.log("浏览器关闭--->")
            this.dealloc()
        }

        this.vm.didMount()

        this.vm.onFirstMessagesLoaded = () => {
            this.updateBrowseToMessageSeqAndReminderDoneIfNeed()

            this.uploadReadedIfNeed()
        }

        // this.vm.markUnread()

    }


    componentWillUnmount() {
        this.dealloc()
        this.vm.didUnMount()
    }
    dealloc() {
        this.vm.markUnread()
        this.markConversationExtra()
        WKApp.shared.openChannel = undefined
        WKSDK.shared().conversationManager.openConversation = undefined
        if (this._channelInfoListener) {
            WKSDK.shared().channelManager.removeListener(this._channelInfoListener)
            this._channelInfoListener = undefined
        }
    }



    markConversationExtra() {
        // 草稿保存已由 MessageInput 组件通过 DraftService 自动处理
        const conversationLastMessageSeq = this.vm.conversationLastMessageSeq()
        let keepMessageSeq = 0
        // 虚拟化模式下：判断是否在底部附近
        if (!this.state.isAtBottom && this.vm.messages.length > 0) {
            // 不在底部，保存第一条可见消息的序号
            keepMessageSeq = this.vm.messages[0]?.messageSeq || 0
        }
        // else: 在底部则 keepMessageSeq = 0

        WKApp.dataSource.channelDataSource.conversationExtraUpdate({
            channel: this.vm.channel,
            browseTo: 0,
            keepMessageSeq: keepMessageSeq,
            keepOffsetY: 0,
            draft: "",
            version: 0,
        })
    }

    _handleContextMenus(event: React.MouseEvent) {
        this.contextMenusContext.show(event)
    }

    // 虚拟化模式下判断消息是否可见：检查消息索引是否在可见范围内
    private _isVirtuosoMessageVisible(index: number, _scrollTop: number, _viewportHeight: number): boolean {
        // 简化判断：最后 20 条消息视为可见
        if (index >= Math.max(0, this.vm.messages.length - 20)) {
            return true;
        }
        return false;
    }

    _renderMessageCell(message: MessageWrap, isLast: boolean) {
        let MessageCell: React.ElementType | undefined
        if (message.revoke) {
            MessageCell = RevokeCell
        } else if (message.flame) {
            MessageCell = FlameMessageCell
        } else {
            MessageCell = WKApp.messageManager.getCell(message.contentType)
        }
        return MessageCell ? <MessageCell key={message.clientMsgNo} message={message} context={this} /> : null
    }


    // 判断内容是否满一屏幕
    isFullScreen(viewport: HTMLElement | null) {
        if (!viewport) {
            return false
        }
        return viewport.scrollHeight > viewport.clientHeight
    }

    handleScrollEnd() {
        this.uploadReadedIfNeed()
    }

    // 虚拟化模式下：最后可见消息 = 数组最后一个元素
    lastVisiableMessage(_viewport: any): MessageWrap | undefined {
        if (!this.vm.messages || this.vm.messages.length === 0) return undefined;
        return this.vm.messages[this.vm.messages.length - 1];
    }

    // 虚拟化模式下：第一个可见消息 = 数组第一个元素
    firstVisiableMessage(_vp: any): MessageWrap | undefined {
        if (!this.vm.messages || this.vm.messages.length === 0) return undefined;
        return this.vm.messages[0];
    }

    // 虚拟化模式下：所有可见消息 = 最后 30 条（保守估计可见范围）
    allVisiableMessages(_vp: any): MessageWrap[] {
        if (!this.vm.messages || this.vm.messages.length === 0) return [];
        const start = Math.max(0, this.vm.messages.length - 30);
        return this.vm.messages.slice(start);
    }

    // 上传已读数据（虚拟化模式：基于最后 30 条消息判断）
    uploadReadedIfNeed() {
        const visiableMessages = this.allVisiableMessages(null)
        if (visiableMessages.length === 0) return
        const unreadMessages: Message[] = []
        for (const visiableMessage of visiableMessages) {
            if (!visiableMessage.remoteExtra.readed && visiableMessage.fromUID !== WKApp.loginInfo.uid && visiableMessage.setting.receiptEnabled) {
                unreadMessages.push(visiableMessage.message)
            }
        }
        WKSDK.shared().receiptManager.addReceiptMessages(this.channel(), unreadMessages)
    }

    // 更新已读位置和提醒项
    updateBrowseToMessageSeqAndReminderDoneIfNeed() {
        this.updateBrowseToMessageSeq(null)
        this.updateReminderDoneIfNeed(null)
    }

    // 更新已预览的位置
    updateBrowseToMessageSeq(_viewport: any) {
        const lastVisiableMessage = this.lastVisiableMessage(null)
        if (lastVisiableMessage && lastVisiableMessage.messageSeq > this.vm.browseToMessageSeq) {
            this.vm.browseToMessageSeq = lastVisiableMessage.messageSeq
            this.vm.refreshNewMsgCount()
        }
    }

    // 更新提醒项
    updateReminderDoneIfNeed(_viewport: any) {
        if (!this.vm.messages || this.vm.messages.length === 0) return
        const reminders = this.vm.currentConversation?.reminders
        if (!reminders || reminders.length === 0) return
        let change = false
        for (const reminder of reminders) {
            if (reminder.done) continue
            const message = this.vm.findMessageWithMessageSeq(reminder.messageSeq)
            if (message) {
                reminder.done = true
                change = true
            }
        }
        if (change) {
            const conversation = WKSDK.shared().conversationManager.findConversation(this.channel())
            if (conversation) {
                conversation.reminders = reminders
                WKSDK.shared().conversationManager.notifyConversationListeners(conversation, ConversationAction.update)
            }
            this.vm.notifyListener()
        }
    }

    // 虚拟化模式下：始终认为消息可见（由 Virtuoso 管理）
    isVisiableMessage(_message: Message, _viewport: any): boolean {
        return true
    }

    chatToolbarUI() {
        const toolbars = WKApp.endpoints.chatToolbars(this)
        return <ul className="wk-conversation-chattoolbars">
            {
                toolbars.map((t, i) => {
                    return <li key={i} className="wk-conversation-chattoolbars-item" >
                        {t}
                    </li>
                })
            }
        </ul>
    }

    dragEnd() {
        this.vm.fileDragEnter = false
        this.vm.fileDragLeave = true
        this.vm.notifyListener()
    }
    dragStart() {
        this.vm.fileDragEnter = true
        this.vm.fileDragLeave = false
        this.vm.notifyListener()
    }

    render() {
        const { chatBg, channel, initLocateMessageSeq } = this.props

        const channelInfo = WKSDK.shared().channelManager.getChannelInfo(channel)

        return <Provider create={() => {
            this.vm = new ConversationVM(channel, initLocateMessageSeq)
            return this.vm
        }} render={(vm: ConversationVM) => {
            return <>
                <div className={classNames("wk-conversation", vm.fileDragEnter ? "wk-conversation-dragover" : undefined, vm.currentReplyMessage ? "wk-conversation-hasreply" : undefined)} style={{ "background": chatBg ? `url(${chatBg}) rgb(245, 247, 249)` : undefined }}>

                    <div onDragOver={(event) => {
                        event.preventDefault()
                    }} onDragEnter={(event) => {
                        event.preventDefault()
                        this.dragStart()

                    }} className={classNames("wk-conversation-content")}>
                        <GroupAnnouncementBar vm={vm} />
                        <PinnedMessagesBar vm={vm} isManagerOrCreator={vm.isManagerOrCreatorOfMe} />
                        <Virtuoso
                            ref={this._virtuosoRef}
                            className="wk-conversation-messages"
                            data={vm.messages}
                            totalCount={vm.messages.length}
                            initialTopMostItemIndex={Math.max(0, vm.messages.length - 1)}
                            followOutput="auto"
                            overscan={200}
                            itemContent={(index, message) => {
                                const isLast = index === vm.messages.length - 1;
                                return (
                                    <div
                                        id={`msg-${message.clientMsgNo}`}
                                        onAnimationEnd={() => {
                                            message.locateRemind = false;
                                            this.setState({});
                                        }}
                                        className={classNames(
                                            "wk-message-item",
                                            isLast ? "wk-message-item-last" : undefined,
                                            message.locateRemind ? "wk-message-item-reminder" : undefined
                                        )}
                                    >
                                        {this._renderMessageCell(message, isLast)}
                                    </div>
                                );
                            }}
                            onScroll={(e) => {
                                const target = e.target as HTMLElement;
                                if (!target) return;

                                this.contextMenusContext.hide();

                                if (this.scrollTimer) {
                                    clearTimeout(this.scrollTimer);
                                    this.scrollTimer = null;
                                }
                                this.scrollTimer = window.setTimeout(() => {
                                    this.handleScrollEnd();
                                }, 500);

                                const targetScrollTop = target.scrollTop;
                                const scrollOffsetTop = target.scrollHeight - (targetScrollTop + target.clientHeight);
                                if (targetScrollTop <= 250 && !vm.loading && !vm.pulldownFinished) {
                                    vm.pulldownMessages();
                                } else if (scrollOffsetTop <= 500 && !vm.loading && vm.pullupHasMore) {
                                    vm.pullupMessages();
                                }

                                const isAtBottom = scrollOffsetTop < 100;
                                if (this.state.isAtBottom !== isAtBottom) {
                                    this.setState({ isAtBottom });
                                }

                                this.updateBrowseToMessageSeqAndReminderDoneIfNeed();
                            }}
                        />
                        {/* 位置view（虚拟化后作为浮动层） */}
                        <ConversationPositionView onScrollToBottom={async () => {
                            return this.vm.onDownArrow()
                        }} onReminder={(reminder) => {
                            return this.vm.syncMessages(reminder.messageSeq, () => {
                                const newMessageWrap = this.vm.findMessageWithMessageSeq(reminder.messageSeq)
                                if (newMessageWrap) {
                                    newMessageWrap.locateRemind = true
                                    this.vm.notifyListener()
                                }
                            })
                        }} showScrollToBottom={vm.showScrollToBottomBtn || false} unreadCount={vm.unreadCount} reminders={vm.currentConversation?.reminders?.filter(r => !r.done)} />

                        {/* 拖拽文件上传遮罩（虚拟化后作为浮动层） */}
                        {vm.fileDragEnter ? (
                            <div className="wk-conversation-content-fileupload-mask" onDragOver={(event) => {
                                event.preventDefault()
                            }} onDragLeave={(event) => {
                                event.preventDefault()
                                this.dragEnd()
                            }} onDrop={(event) => {
                                event.preventDefault()
                                this.dragEnd()
                                const file = event.dataTransfer.files[0]
                                if (this._dragFileCallback) {
                                    this._dragFileCallback(file)
                                }
                            }}>
                                <div className="wk-conversation-content-fileupload-mask-content">
                                    发送给 &nbsp; {channelInfo?.title}
                                </div>
                            </div>
                        ) : null}
                    </div>
                    <div className="wk-conversation-topview">
                        {
                            vm.currentReplyMessage ? <ReplyView message={vm.currentReplyMessage} vm={vm} onClose={() => {
                                vm.currentReplyMessage = undefined
                            }}></ReplyView> : undefined
                        }
                    </div>
                    <div className={classNames("wk-conversation-multiplepanel", vm.editOn ? "wk-conversation-multiplepanel-show" : undefined)}>
                        <MultiplePanel onClose={() => {
                            vm.editOn = false
                            vm.unCheckAllMessages()
                        }} onForward={() => {
                            WKApp.shared.baseContext.showConversationSelect((channels: Channel[]) => {
                                const messages = vm.getCheckedMessages()
                                if (!messages || messages.length === 0) {
                                    Toast.error("请先选择消息！")
                                    return
                                }
                                for (const message of messages) {
                                    const cloneContent = cloneMessageContent(message.content);
                                    for (const channel of channels) {
                                        this.sendMessage(cloneContent, channel)
                                    }
                                }
                                vm.editOn = false
                                vm.unCheckAllMessages()

                            })
                        }} onMergeForward={() => {
                            WKApp.shared.baseContext.showConversationSelect((channels: Channel[]) => {
                                vm.sendMergeforward(channels)
                                vm.editOn = false
                                vm.unCheckAllMessages()
                            })
                        }} onDelete={async () => {
                            const checkedMessagewraps = vm.getCheckedMessages()
                            const checkedMessages = checkedMessagewraps.map((m) => {
                                return m.message
                            })
                            await vm.deleteMessages(checkedMessages)

                            vm.editOn = false
                            vm.unCheckAllMessages()
                        }}></MultiplePanel>
                    </div>
                    <div className="wk-conversation-footer">
                        <div className="wk-conversation-footer-content">

                            <MessageInput members={this.vm.subscribers.filter((s) => s.uid !== WKApp.loginInfo.uid)} onContext={(ctx) => {
                                this._messageInputContext = ctx
                            }} toolbar={this.chatToolbarUI()} context={this} onSend={async (text: string, mention?: MentionModel) => {
                                const content = new MessageText(text)
                                if (mention) {
                                    const mn = new Mention()
                                    mn.all = mention.all
                                    mn.uids = mention.uids
                                    content.mention = mn
                                }
                                if (vm.currentReplyMessage) {
                                    if (vm.currentHandlerType === 2) {
                                        // 编辑消息
                                        let json = content.encodeJSON()
                                        json['type'] = MessageContentType.text
                                        await vm.editMessage(vm.currentReplyMessage.messageID, vm.currentReplyMessage.messageSeq, vm.currentReplyMessage.channel.channelID, vm.currentReplyMessage.channel.channelType, JSON.stringify(json))
                                        vm.currentReplyMessage = undefined
                                        return
                                    }
                                    const reply = new Reply()
                                    reply.messageID = vm.currentReplyMessage.messageID
                                    reply.messageSeq = vm.currentReplyMessage.messageSeq
                                    reply.fromUID = vm.currentReplyMessage.fromUID
                                    const channelInfo = WKSDK.shared().channelManager.getChannelInfo(new Channel(vm.currentReplyMessage.fromUID, ChannelTypePerson))
                                    if (channelInfo) {
                                        reply.fromName = channelInfo.title
                                    }
                                    reply.content = vm.currentReplyMessage.content
                                    content.reply = reply
                                    vm.currentReplyMessage = undefined
                                }
                                this.sendMessage(content)
                            }}>

                            </MessageInput>
                        </div>
                    </div>
                </div>
                <ContextMenus onContext={(ctx) => {
                    this.contextMenusContext = ctx
                }} menus={vm.selectMessage ? WKApp.endpoints.messageContextMenus(vm.selectMessage, this).map((menus) => {
                    return {
                        title: menus.title, onClick: () => {
                            if (menus.onClick) {
                                menus.onClick()
                            }
                        }
                    }
                }) : []}></ContextMenus>
                <MessageReaded
                    visible={this._showMessageReaded}
                    messageID={this._messageReadedMessageID}
                    channel={this.channel()}
                    onClose={() => { this.hideMessageReaded() }}
                ></MessageReaded>
                <ContextMenus onContext={(ctx) => {
                    this.avatarMenusContext = ctx
                }} menus={[{
                    title: "@TA",
                    onClick: () => {
                        if (!this.vm.selectUID) {
                            return
                        }
                        const channel = new Channel(this.vm.selectUID, ChannelTypePerson)
                        const channelInfo = WKSDK.shared().channelManager.getChannelInfo(channel)

                        this.messageInputContext().addMention(this.vm.selectUID, channelInfo?.title || "")
                    }
                }, {
                    title: "查看用户信息",
                    onClick: () => {
                        if (!this.vm.selectUID) {
                            return
                        }
                        let fromChannel: Channel | undefined
                        let vercode: string | undefined
                        if (this.vm.channel.channelType === ChannelTypeGroup) {
                            fromChannel = this.vm.channel
                            const subscriber = this.vm.subscriberWithUID(this.vm.selectUID)
                            if (subscriber?.orgData?.vercode) {
                                vercode = subscriber?.orgData?.vercode
                            }
                        }
                        WKApp.shared.baseContext.showUserInfo(this.vm.selectUID, fromChannel, vercode)

                    }
                }]} />
            </>
        }}>

        </Provider>
    }
}

interface ConversationPositionViewProps extends HTMLProps<any> {
    showScrollToBottom: boolean // 是否显示滚动到底部
    reminders: Reminder[] | undefined //  提醒项
    unreadCount: number // 未读数量
    onScrollToBottom: () => Promise<void> // 滚动到底部
    onReminder: (reminder: Reminder) => Promise<void>
}

interface ConversationPositionViewState {
    loading: Map<number, boolean>
}

class ConversationPositionView extends Component<ConversationPositionViewProps, ConversationPositionViewState> {
    constructor(props: ConversationPositionViewProps) {
        super(props)
        this.state = {
            loading: new Map(),
        }
    }
    getReminderIcon(reminderType: ReminderType) {
        switch (reminderType) {
            case ReminderType.ReminderTypeMentionMe:
                return "./assets/reminder_mention.png"
            case ReminderType.ReminderTypeApplyJoinGroup:
                return "./assets/reminder_member_invite.png"
        }
    }

    getReminderTypes(reminders: Reminder[] | undefined) {
        if (!reminders || reminders.length == 0) {
            return []
        }
        const types = new Set<number>()
        if (reminders && reminders.length > 0) {
            for (const reminder of reminders) {
                types.add(reminder.reminderType)
            }
        }
        return Array.from(types)
    }

    getRemindersWithType(type: ReminderType) {
        const { reminders } = this.props
        const newReminders = new Array<Reminder>()
        if (reminders && reminders.length > 0) {
            for (const reminder of reminders) {
                if (reminder.reminderType === type) {
                    newReminders.push(reminder)
                }
            }
        }
        return newReminders
    }

    render(): React.ReactNode {
        const { loading } = this.state
        const { showScrollToBottom, unreadCount, onScrollToBottom, reminders, onReminder } = this.props
        const types = this.getReminderTypes(reminders)
        return <div className="wk-conversationpositionview">
            <ul>
                {
                    types && types.map((type) => {
                        const typeReminders = this.getRemindersWithType(type)
                        return <li key={type}>
                            <div className={classNames("wk-conversationpositionview-item", "wk-reveale")} onClick={async () => {
                                if (onReminder) {
                                    if (typeReminders && typeReminders.length > 0) {
                                        loading.set(type, true)
                                        this.setState({
                                            loading: loading,
                                        })
                                        await onReminder(typeReminders[0])
                                        loading.set(type, false)
                                        this.setState({
                                            loading: loading,
                                        })
                                    }
                                }
                            }}>
                                {
                                    this.getReminderIcon(type) ? (
                                        loading.get(type) ? <Spin spinning={true}></Spin> : <img src={require(`${this.getReminderIcon(type)}`)}></img>
                                    ) : undefined
                                }

                                {
                                    typeReminders.length > 0 ? <div className="wk-conversation-unread-count">{typeReminders.length}</div> : null
                                }
                            </div>
                        </li>
                    })
                }

                <li>
                    <div className={classNames("wk-conversationpositionview-item", showScrollToBottom ? "wk-reveale" : undefined)} onClick={async () => {
                        if (onScrollToBottom) {
                            loading.set(-1, true)
                            this.setState({
                                loading: loading,
                            })
                            await onScrollToBottom()
                            loading.set(-1, false)
                            this.setState({
                                loading: loading,
                            })
                        }
                    }}>
                        {loading.get(-1) ? <Spin spinning={true}></Spin> : <img src={require("./assets/message_down.png")}></img>}
                        {
                            unreadCount > 0 ? <div className="wk-conversation-unread-count">{unreadCount}</div> : null
                        }
                    </div>
                </li>
            </ul>

        </div>
    }
}


interface ReplyViewProps {
    message: Message
    vm: ConversationVM
    onClose?: () => void
}
class ReplyView extends Component<ReplyViewProps> {
    render(): React.ReactNode {
        const { message, onClose, vm } = this.props
        const fromChannelInfo = WKSDK.shared().channelManager.getChannelInfo(new Channel(message.fromUID, ChannelTypePerson))
        return <div className="wk-replyview">
            <div className="wk-replyview-close">
                {
                    vm.currentHandlerType === 1 ? <IconReply className="wk-replyview-close-icon" /> : <IconEdit className="wk-replyview-close-icon" />
                }
            </div>
            <div className="wk-replyview-content">
                <div className="wk-replyview-content-first">
                    <div className="wk-replyview-content-userinfo">
                        <div className="wk-replyview-content-userinfo-avatar">
                            <WKAvatar style={{ "width": "24px", "height": "24px", "borderRadius": "50%" }} channel={new Channel(message.fromUID, ChannelTypePerson)}></WKAvatar>
                        </div>
                        <div className="wk-replyview-content-userinfo-name">
                            {
                                fromChannelInfo?.title
                            }
                        </div>
                    </div>
                </div>
                <div className="wk-replyview-content-second">
                    <div className="wk-replyview-content-msg">
                        {
                            message.remoteExtra?.isEdit ? message.remoteExtra?.contentEdit?.conversationDigest : message.content.conversationDigest
                        }
                    </div>
                </div>
            </div>
            <div className="wk-replyview-close" onClick={() => {
                if (onClose) {
                    onClose()
                }
            }}>
                <IconClose className="wk-replyview-close-icon" />
            </div>
        </div>
    }
}


interface MultiplePanelProps {
    onClose?: () => void
    onForward?: () => void // 逐条转发
    onMergeForward?: () => void // 合并转发
    onDelete?: () => void // 删除
}
class MultiplePanel extends Component<MultiplePanelProps> {

    render(): React.ReactNode {
        const { onClose, onForward, onMergeForward, onDelete } = this.props
        return <div className="wk-multiplepanel">
            <div className="wk-multiplepanel-close" onClick={() => {
                if (onClose) {
                    onClose()
                }
            }}>
                <IconClose size="large" />
            </div>
            <div className="wk-multiplepanel-content">
                <div className="wk-multiplepanel-content-item" onClick={() => {
                    if (onForward) {
                        onForward()
                    }
                }}>
                    <div className="wk-multiplepanel-content-item-icon">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg>                    </div>
                    <div className="wk-multiplepanel-content-item-title">
                        逐条转发
                    </div>
                </div>
                <div className="wk-multiplepanel-content-item" onClick={() => {
                    if (onMergeForward) {
                        onMergeForward()
                    }
                }}>
                    <div className="wk-multiplepanel-content-item-icon">
                        <svg className="wk-multiplepanel-content-item-icon-svg" aria-hidden="true" viewBox="0 0 1024 1024"><path d="M362.666667 704h554.666666a21.333333 21.333333 0 0 1 21.333334 21.333333v42.666667a21.333333 21.333333 0 0 1-21.333334 21.333333H362.666667a21.333333 21.333333 0 0 1-21.333334-21.333333v-42.666667a21.333333 21.333333 0 0 1 21.333334-21.333333zM106.666667 874.666667h810.666666a21.333333 21.333333 0 0 1 21.333334 21.333333v42.666667a21.333333 21.333333 0 0 1-21.333334 21.333333H106.666667a21.333333 21.333333 0 0 1-21.333334-21.333333v-42.666667a21.333333 21.333333 0 0 1 21.333334-21.333333z m427.093333-661.034667V57.152c0-3.84 1.6-7.530667 4.416-10.24a15.36 15.36 0 0 1 21.184 0L846.72 326.122667a21.205333 21.205333 0 0 1 0 30.698666L559.36 635.754667a15.253333 15.253333 0 0 1-10.602667 4.245333 14.72 14.72 0 0 1-14.976-14.485333v-155.733334H503.893333c-116.053333 0-203.946667 22.762667-257.301333 89.792-4.416 5.546667-9.216 11.264-16.256 20.096a8.106667 8.106667 0 0 1-5.248 3.264c-3.989333 0.512-7.125333-1.536-8.128-6.144-2.730667-14.421333-3.626667-29.866667-3.626667-40.746666 0-175.210667 143.466667-322.410667 320.426667-322.410667z m85.333333 85.333333h-85.333333c-80.277333 0-151.914667 41.984-194.453333 104.981334 47.722667-13.44 102.421333-19.52 164.586666-19.52h115.2v74.410666l120.96-117.397333-120.96-117.504v75.029333z"></path></svg>
                    </div>
                    <div className="wk-multiplepanel-content-item-title">
                        合并转发
                    </div>
                </div>
                <div className="wk-multiplepanel-content-item" onClick={() => {
                    if (onDelete) {
                        onDelete()
                    }
                }}>
                    <div className="wk-multiplepanel-content-item-icon">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>                    </div>
                    <div className="wk-multiplepanel-content-item-title">
                        删除
                    </div>
                </div>
            </div>
        </div>
    }
}