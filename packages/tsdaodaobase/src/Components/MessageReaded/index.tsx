import { Channel, WKSDK, ChannelTypeGroup, ChannelTypePerson, Subscriber } from "wukongimjssdk";
import React, { Component } from "react";
import { Modal, Spin, Tabs, Button } from "@douyinfe/semi-ui";
import WKApp from "../../App";
import WKAvatar from "../WKAvatar";
import "./index.css";

interface MessageReadedProps {
  visible: boolean;
  messageID: string;
  channel: Channel;
  onClose: () => void;
}

interface ReadedMember {
  uid: string;
  name: string;
}

interface MessageReadedState {
  loading: boolean;
  readedList: ReadedMember[];
  unreadList: ReadedMember[];
  readedTotal: number;
  unreadTotal: number;
  activeTab: string;
}

export default class MessageReaded extends Component<MessageReadedProps, MessageReadedState> {
  private _unmounted: boolean = false
  constructor(props: MessageReadedProps) {
    super(props);
    this.state = {
      loading: true,
      readedList: [],
      unreadList: [],
      readedTotal: 0,
      unreadTotal: 0,
      activeTab: "readed",
    };
  }

  componentDidUpdate(prevProps: MessageReadedProps) {
    if (this.props.visible && !prevProps.visible) {
      this.loadReadedData();
    }
  }

  componentWillUnmount() {
    this._unmounted = true
  }

  async loadReadedData() {
    const { messageID, channel } = this.props;
    if (this._unmounted) return
    this.setState({ loading: true });

    try {
      // Get readed list from API
      const readedResp = await WKApp.apiClient.get(`/messages/${messageID}/receipt?readed=1`);
      if (this._unmounted) return
      const readedList: ReadedMember[] = ((readedResp as any)?.list || []).map((item: any) => ({
        uid: item.uid,
        name: item.name || "未知用户",
      }));
      const readedTotal = (readedResp as any)?.readed_total || readedList.length;

      // Get unread list from API
      const unreadResp = await WKApp.apiClient.get(`/messages/${messageID}/receipt?readed=0`);
      if (this._unmounted) return
      const unreadList: ReadedMember[] = ((unreadResp as any)?.list || []).map((item: any) => ({
        uid: item.uid,
        name: item.name || "未知用户",
      }));
      const unreadTotal = (unreadResp as any)?.unread_total || unreadList.length;

      this.setState({
        loading: false,
        readedList,
        unreadList,
        readedTotal,
        unreadTotal,
      });
    } catch (error) {
      if (this._unmounted) return
      console.error("Failed to load readed data:", error);
      this.setState({ loading: false });
    }
  }

  renderMemberItem(member: ReadedMember) {
    return (
      <div key={member.uid} className="message-readed-member-item">
        <WKAvatar channel={new Channel(member.uid, ChannelTypePerson)} />
        <span className="message-readed-member-name">{member.name}</span>
      </div>
    );
  }

  render() {
    const { visible, onClose } = this.props;
    const { loading, readedList, unreadList, readedTotal, unreadTotal, activeTab } = this.state;

    return (
      <Modal
        visible={visible}
        onCancel={onClose}
        footer={null}
        width={400}
        title="已读详情"
        className="message-readed-modal"
      >
        {loading ? (
          <div className="message-readed-loading">
            <Spin />
          </div>
        ) : (
          <>
            <div className="message-readed-stats">
              <div className="message-readed-stat-item">
                <span className="stat-number">{readedTotal}</span>
                <span className="stat-label">已读</span>
              </div>
              <div className="message-readed-stat-divider" />
              <div className="message-readed-stat-item">
                <span className="stat-number">{unreadTotal}</span>
                <span className="stat-label">未读</span>
              </div>
            </div>

            <Tabs
              type="line"
              activeKey={activeTab}
              onChange={(key) => this.setState({ activeTab: key as string })}
              style={{ marginTop: 16 }}
            >
              <Tabs.TabPane itemKey="readed" tab={`已读成员 (${readedTotal})`} />
              <Tabs.TabPane itemKey="unread" tab={`未读成员 (${unreadTotal})`} />
            </Tabs>

            <div className="message-readed-list">
              {activeTab === "readed" ? (
                readedList.length > 0 ? (
                  readedList.map((member) => this.renderMemberItem(member))
                ) : (
                  <div className="message-readed-empty">暂无已读成员</div>
                )
              ) : unreadList.length > 0 ? (
                unreadList.map((member) => this.renderMemberItem(member))
              ) : (
                <div className="message-readed-empty">暂无未读成员</div>
              )}
            </div>
          </>
        )}
      </Modal>
    );
  }
}
