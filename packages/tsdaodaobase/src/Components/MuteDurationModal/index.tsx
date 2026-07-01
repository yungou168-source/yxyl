import React, { Component } from "react";
import { Modal, Button, Toast } from "@douyinfe/semi-ui";
import { Channel, Subscriber } from "wukongimjssdk";
import WKApp from "../../App";
import { GroupRole } from "../../Service/Const";

export interface MuteDurationModalProps {
  visible: boolean;
  channel: Channel;
  mode: "member" | "group";
  subscriber?: Subscriber;
  onClose: () => void;
  onSaved: (key?: number) => void;
}

interface MuteOption {
  key: number;
  label: string;
}

const MUTE_OPTIONS: MuteOption[] = [
  { key: 1, label: "禁言 1 分钟" },
  { key: 2, label: "禁言 10 分钟" },
  { key: 3, label: "禁言 1 小时" },
  { key: 4, label: "禁言 1 天" },
  { key: 5, label: "禁言 7 天" },
  { key: 6, label: "禁言 30 天" },
];

export default class MuteDurationModal extends Component<MuteDurationModalProps, { loading: boolean }> {
  state = { loading: false };

  handleMute = async (key: number) => {
    const { channel, subscriber, onSaved, onClose } = this.props;
    if (!subscriber) return;
    this.setState({ loading: true });
    try {
      await WKApp.dataSource.commonDataSource.forbiddenMember(
        channel.channelID,
        subscriber.uid,
        1,
        key
      );
      Toast.success("禁言设置成功");
      onClose();
      onSaved();
    } catch (err: any) {
      Toast.error(err?.msg || err?.message || String(err) || "操作失败");
    } finally {
      this.setState({ loading: false });
    }
  };

  handleUnmute = async () => {
    const { channel, subscriber, onSaved, onClose } = this.props;
    if (!subscriber) return;
    this.setState({ loading: true });
    try {
      await WKApp.dataSource.commonDataSource.forbiddenMember(
        channel.channelID,
        subscriber.uid,
        0,
        0
      );
      Toast.success("已解除禁言");
      onClose();
      onSaved();
    } catch (err: any) {
      Toast.error(err?.msg || err?.message || String(err) || "解除禁言失败");
    } finally {
      this.setState({ loading: false });
    }
  };

  handleMuteGroup = async (key: number) => {
    const { channel, onSaved, onClose } = this.props;
    this.setState({ loading: true });
    try {
      const members = await WKApp.dataSource.channelDataSource.subscribers(channel, {
        limit: 1000,
        page: 1,
      });
      const regularMembers = members?.filter(
        (m) => m.role !== GroupRole.owner && m.role !== GroupRole.manager
      ) || [];
      for (const member of regularMembers) {
        await WKApp.dataSource.commonDataSource.forbiddenMember(
          channel.channelID,
          member.uid,
          1,
          key
        );
      }
      Toast.success("限时全员禁言设置成功");
      onClose();
      onSaved();
    } catch (err: any) {
      Toast.error(err?.msg || err?.message || String(err) || "限时全员禁言设置失败");
    } finally {
      this.setState({ loading: false });
    }
  };

  render() {
    const { visible, onClose, mode, subscriber } = this.props;
    const { loading } = this.state;
    const title = mode === "group" ? "限时全员禁言" : `禁言 ${subscriber?.name || "成员"}`;

    const isMuted =
      subscriber &&
      (subscriber as any).orgData?.forbiddenExpirTime > Date.now() / 1000;

    return (
      <Modal
        visible={visible}
        onCancel={onClose}
        title={title}
        footer={null}
        width={320}
      >
        <div style={{ padding: "8px 0" }}>
          {mode === "member" && subscriber && (
            <div style={{ marginBottom: "16px" }}>
              {isMuted ? (
                <Button
                  type="primary"
                  style={{ width: "100%" }}
                  disabled={loading}
                  onClick={this.handleUnmute}
                >
                  解除禁言
                </Button>
              ) : (
                MUTE_OPTIONS.map((opt) => (
                  <Button
                    key={opt.key}
                    disabled={loading}
                    style={{
                      width: "100%",
                      marginBottom: "8px",
                      justifyContent: "flex-start",
                    }}
                    onClick={() => this.handleMute(opt.key)}
                  >
                    {opt.label}
                  </Button>
                ))
              )}
            </div>
          )}
          {mode === "group" &&
            MUTE_OPTIONS.map((opt) => (
              <Button
                key={opt.key}
                disabled={loading}
                style={{
                  width: "100%",
                  marginBottom: "8px",
                  justifyContent: "flex-start",
                }}
                onClick={() => this.handleMuteGroup(opt.key)}
              >
                {opt.label}
              </Button>
            ))}
          <div style={{ marginTop: "8px" }}>
            <Button
              style={{ width: "100%" }}
              disabled={loading}
              onClick={onClose}
            >
              取消
            </Button>
          </div>
        </div>
      </Modal>
    );
  }
}
