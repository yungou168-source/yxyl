import React, { Component } from "react";
import { Modal, InputNumber, Button, Toast } from "@douyinfe/semi-ui";
import { Channel } from "wukongimjssdk";
import { ChannelSettingManager } from "../../Service/ChannelSetting";

interface SendLimitSettingProps {
  visible: boolean;
  channel: Channel;
  currentLimit: number;
  onClose: () => void;
  onSaved: () => void;
}

export default class SendLimitSetting extends Component<SendLimitSettingProps> {
  private inputValue: number = 5;

  constructor(props: SendLimitSettingProps) {
    super(props);
    this.inputValue = props.currentLimit || 5;
  }

  componentDidUpdate(prevProps: SendLimitSettingProps) {
    if (prevProps.currentLimit !== this.props.currentLimit) {
      this.inputValue = this.props.currentLimit || 5;
    }
  }

  handleSave = async () => {
    try {
      await ChannelSettingManager.shared.sendLimitPerMinute(this.inputValue, this.props.channel);
      Toast.success("发言频率限制已更新");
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
        title="发言频率限制"
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
            <Button onClick={onClose}>取消</Button>
            <Button type="primary" onClick={this.handleSave}>
              保存
            </Button>
          </div>
        }
        width={320}
      >
        <div style={{ padding: "16px 0" }}>
          <p style={{ marginBottom: "12px", color: "#646a73", fontSize: "14px" }}>
            设置群成员每分钟发言次数限制。设置为0表示不限制。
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
