import React, { Component } from "react";
import { ConversationVM, ConversationItem } from "./conversation_vm";
import { Provider } from "@tsdaodao/base";
import { Badge, Modal } from "@douyinfe/semi-ui";
import "./conversation_page.css";

export interface ConversationPageProps {}

export interface ConversationPageState {
  vm?: ConversationVM;
}

export class ConversationPage extends Component<
  ConversationPageProps,
  ConversationPageState
> {
  private vm!: ConversationVM;
  private conversationListVisibleLogged = false;

  private logConversationListVisible(vm: ConversationVM) {
    if (this.conversationListVisibleLogged || process.env.NODE_ENV !== "development") return;
    if (!vm.conversations || vm.conversations.length === 0) return;
    this.conversationListVisibleLogged = true;
    const startedAt = (window as any).__WK_PERF_APP_START__ || 0;
    const elapsed = Math.round(performance.now() - startedAt);
    console.log("[LoadPerf][first-screen]", JSON.stringify({
      target: "conversation-list-visible",
      elapsed,
      count: vm.conversations.length,
    }));
  }

  render() {
    return (
      <Provider
        create={() => {
          const vm = new ConversationVM();
          this.vm = vm;
          this.setState({ vm });
          return vm;
        }}
        render={(vm: ConversationVM) => {
          this.logConversationListVisible(vm);
          return (
            <div className="wk-conversation-page">
              <div className="wk-conversation-header">
                <div className="wk-conversation-title">会话列表</div>
                <div className="wk-conversation-actions">
                  {vm.syncing && (
                    <div className="wk-conversation-sync-indicator" title="同步中...">
                      <div className="wk-conversation-sync-spinner"></div>
                    </div>
                  )}
                  <button
                    className="wk-conversation-refresh-btn"
                    onClick={() => vm.refresh()}
                    title="强制刷新"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <polyline points="23 4 23 10 17 10"></polyline>
                      <polyline points="1 20 1 14 7 14"></polyline>
                      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                    </svg>
                  </button>
                </div>
              </div>

              <div className="wk-conversation-list">
                {vm.loading && vm.conversations.length === 0 ? (
                  <div className="wk-conversation-empty">
                    <div className="wk-conversation-spinner"></div>
                    <span>加载中...</span>
                  </div>
                ) : vm.error ? (
                  <div className="wk-conversation-empty">
                    <div className="wk-conversation-error-icon">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="12" y1="8" x2="12" y2="12"></line>
                        <line x1="12" y1="16" x2="12.01" y2="16"></line>
                      </svg>
                    </div>
                    <span>{vm.error}</span>
                    <button
                      className="wk-conversation-retry-btn"
                      onClick={() => vm.loadFromCacheThenSync()}
                    >
                      重试
                    </button>
                  </div>
                ) : vm.conversations.length === 0 ? (
                  <div className="wk-conversation-empty">
                    <div className="wk-conversation-empty-icon">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                      >
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                      </svg>
                    </div>
                    <span>暂无会话</span>
                  </div>
                ) : (
                  vm.conversations.map((item) => (
                    <ConversationListItem
                      key={`${item.channelType}-${item.channelID}`}
                      item={item}
                      vm={vm}
                    />
                  ))
                )}
              </div>
            </div>
          );
        }}
      />
    );
  }
}

interface ConversationListItemProps {
  item: ConversationItem;
  vm: ConversationVM;
}

class ConversationListItem extends Component<ConversationListItemProps> {
  private showContextMenu(e: React.MouseEvent) {
    e.preventDefault();
    const { item, vm } = this.props;

    Modal.confirm({
      title: "操作",
      content: item.channelName,
      okText: "关闭会话",
      cancelText: "取消",
      okButtonProps: { danger: true },
      onOk: () => {
        vm.deleteConversation(item);
      },
    });
  }

  formatTime(timestamp: number): string {
    if (!timestamp) return "";
    const now = Date.now();
    const diff = now - timestamp * 1000;
    const oneDay = 24 * 60 * 60 * 1000;
    const oneWeek = 7 * oneDay;

    const date = new Date(timestamp * 1000);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today.getTime() - oneDay);

    if (timestamp * 1000 >= today.getTime()) {
      const hours = String(date.getHours()).padStart(2, "0");
      const mins = String(date.getMinutes()).padStart(2, "0");
      return `${hours}:${mins}`;
    } else if (timestamp * 1000 >= yesterday.getTime()) {
      return "昨天";
    } else if (diff < oneWeek) {
      const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
      return weekdays[date.getDay()];
    } else {
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${month}-${day}`;
    }
  }

  render() {
    const { item, vm } = this.props;
    const avatarURL = vm.getAvatarURL(item);

    return (
      <div
        className="wk-conversation-item"
        onClick={() => {
          if (process.env.NODE_ENV === "development") {
            (window as any).__WK_PERF_CHAT_OPEN_START__ = performance.now();
          }
          vm.openChat(item);
          vm.clearUnread(item);
        }}
        onContextMenu={(e) => this.showContextMenu(e)}
      >
        <div className="wk-conversation-avatar-wrapper">
          <img
            className="wk-conversation-avatar"
            src={avatarURL}
            alt={item.channelName}
            onError={(e) => {
              if (process.env.NODE_ENV === "development") {
                console.warn("[LoadPerf][image-error]", JSON.stringify({
                  type: "conversation-avatar",
                  src: avatarURL,
                  channelID: item.channelID,
                  channelType: item.channelType,
                }));
              }
              (e.target as HTMLImageElement).src =
                "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='50' height='50' viewBox='0 0 50 50'%3E%3Ccircle cx='25' cy='25' r='25' fill='%23E8EAED'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='central' text-anchor='middle' font-family='sans-serif' font-size='20' font-weight='600' fill='%23999'%3E%3F%3C/text%3E%3C/svg%3E";
            }}
          />
          {item.top && <div className="wk-conversation-top-badge">置顶</div>}
        </div>

        <div className="wk-conversation-content">
          <div className="wk-conversation-item-header">
            <div className="wk-conversation-name">
              {item.channelName}
              {item.mute && (
                <span className="wk-conversation-mute-icon" title="免打扰">
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    width="12"
                    height="12"
                  >
                    <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
                  </svg>
                </span>
              )}
            </div>
            <div className="wk-conversation-time">
              {this.formatTime(item.timestamp)}
            </div>
          </div>

          <div className="wk-conversation-item-footer">
            <div className="wk-conversation-lastmsg">
              {item.lastMessage || "暂无消息"}
            </div>
            {item.unread > 0 && (
              <div className="wk-conversation-unread">
                <Badge
                  count={item.unread > 99 ? "99+" : item.unread}
                  type="danger"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
}
