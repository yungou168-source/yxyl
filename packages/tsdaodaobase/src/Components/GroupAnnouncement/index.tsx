import React, { Component } from "react";
import ConversationVM from "../Conversation/vm";
import "./index.css";

export interface GroupAnnouncementBarProps {
    vm: ConversationVM
}

export class GroupAnnouncementBar extends Component<GroupAnnouncementBarProps> {

    shouldShow(): boolean {
        const { vm } = this.props
        return vm.noticePinned === 1 && !!vm.groupNotice && !vm.noticeDismissed
    }

    handleBarClick = () => {
        const { vm } = this.props
        if (vm.noticeMessageSeq > 0) {
            vm.locateMessage(vm.noticeMessageSeq)
        } else {
            alert(vm.groupNotice)
        }
    }

    handleCloseClick = (e: React.MouseEvent) => {
        e.stopPropagation()
        const { vm } = this.props
        vm.dismissNotice()
    }

    render(): React.ReactNode {
        if (!this.shouldShow()) {
            return null
        }

        return (
            <div className="wk-group-announcement-bar" onClick={this.handleBarClick}>
                <div className="wk-group-announcement-icon">
                    <span className="icon-pinned"></span>
                </div>
                <div className="wk-group-announcement-text">
                    {this.props.vm.groupNotice}
                </div>
                <div className="wk-group-announcement-close icon-close" onClick={this.handleCloseClick}></div>
            </div>
        )
    }
}
