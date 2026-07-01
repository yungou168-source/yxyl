import React, { Component } from "react";
import { Modal, InputNumber, Button, Toast } from "@douyinfe/semi-ui";
import { Channel } from "wukongimjssdk";
import { ChannelSettingManager } from "../../Service/ChannelSetting";

interface MemberSendLimitSettingProps {
  visible: boolean;
  channel: Channel;
  memberUID: string;
  memberName: string;
  currentLimit: number;
  onClose: () => void;
  onSaved: () => void;
}

export default class MemberSendLimitSetting extends Component<MemberSendLimitSettingProps, any> {
  private inputValue: number = 0;

  constructor(props: MemberSendLimitSettingProps) {
    super(props);
    this.inputValue = props.currentLimit || 0;
  }

  componentDidUpdate(prevProps: MemberSendLimitSettingProps) {
    if (prevProps.currentLimit !== this.props.currentLimit) {
      this.inputValue = this.props.currentLimit || 0;
    }
  }

  handleSave = async () => {
    try {
      await ChannelSettingManager.shared.memberSendLimitPerMinute(
        this.inputValue,
        this.props.channel,
        this.props.memberUID
      );
      Toast.success("成员发言频率限制已更新");
      this.props.onSaved();
      this.props.onClose();
    } catch (error) {
      Toast.error("设置失败");
    }
  };

  render() {
    const { visible, onClose } = this.props;

    return (
      <Modal
        visible={visible}
        onCancel={onClose}
        title="成员发言频率限制"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
            <Button onClick={onClose}>取消</Button>
            <Button type="primary" onClick={this.handleSave}>
              保存
            </Button>
          </div>
        }
        width={360}
      >
        <div style={{ padding: "16px 0" }}>
          <p style={{ marginBottom: "12px", color: "#646a73", fontSize: "14px" }}>
            设置群成员 <strong>{this.props.memberName}</strong> 的每分钟发言次数限制。
          </p>
          <p style={{ marginBottom: "12px", color: "#8f8f8f", fontSize: "13px" }}>
            设置为 0 表示使用群的默认发言频率限制。
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "14px" }}>每分钟发言次数:</span>
            <InputNumber
              min={0}
              max={100}
              value={this.inputValue}
              onChange={(value) => {
                this.inputValue = value || 0;
              }}
              style={{ width: "120px" }}
            />
          </div>
        </div>
      </Modal>
    );
  }
}
