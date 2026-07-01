import React, { Component } from "react";
import ConversationVM from "../Conversation/vm";
import { MessageWrap } from "../../Service/Model";
import "./index.css";

export interface PinnedMessagesBarProps {
    vm: ConversationVM
    isManagerOrCreator: boolean
}

export class PinnedMessagesBar extends Component<PinnedMessagesBarProps> {

    shouldShow(): boolean {
        const { vm } = this.props
        return vm.channel.channelType === 2 && vm.pinnedMessages.length > 0
    }

    handleBarClick = () => {
        const { vm } = this.props
        vm.setPinnedExpanded(!vm.pinnedExpanded)
    }

    handleItemClick = (messageSeq: number) => {
        const { vm } = this.props
        vm.locateMessage(messageSeq)
    }

    handleUnpinClick = async (e: React.MouseEvent, messageSeq: number) => {
        e.stopPropagation()
        const { vm } = this.props
        await vm.unpinMessage(messageSeq)
    }

    getMessageDigest(message: MessageWrap): string {
        const content = message.content as any
        if (content && typeof content === 'object') {
            if (content.conversationDigest) {
                return content.conversationDigest
            }
            if (content.text) {
                return content.text
            }
        }
        return ""
    }

    render(): React.ReactNode {
        if (!this.shouldShow()) {
            return null
        }

        const { vm, isManagerOrCreator } = this.props
        const count = vm.pinnedMessages.length
        const isExpanded = vm.pinnedExpanded

        return (
            <div className="wk-pinned-area">
                <div className="wk-pinned-bar" onClick={this.handleBarClick}>
                    <span className={`wk-pinned-arrow ${isExpanded ? 'expanded' : ''}`}></span>
                    <span className="wk-pinned-title">置顶消息</span>
                    <span className="wk-pinned-count">{count} 条</span>
                </div>
                {isExpanded && (
                    <div className="wk-pinned-list">
                        {vm.pinnedMessages.map((msg) => (
                            <div
                                key={msg.clientMsgNo}
                                className="wk-pinned-item"
                                onClick={() => this.handleItemClick(msg.messageSeq)}
                            >
                                <span className="wk-pinned-item-digest">
                                    {msg.fromName && <span className="wk-pinned-item-sender">{msg.fromName}: </span>}
                                    {this.getMessageDigest(msg)}
                                </span>
                                {isManagerOrCreator && (
                                    <span
                                        className="wk-pinned-item-unpin icon-close"
                                        onClick={(e) => this.handleUnpinClick(e, msg.messageSeq)}
                                    ></span>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        )
    }
}
