import React, { Component } from "react";
import { Spin, Table } from "@douyinfe/semi-ui";
import WKApp from "../../App";
import "./index.css";

interface DeviceInfoModalProps {
  uid: string;
}

interface DeviceInfo {
  id: number;
  device_id: string;
  device_name: string;
  device_model: string;
  last_login: string;
  self: number;
  ip?: string;
  city?: string;
}

export default class DeviceInfoModal extends Component<DeviceInfoModalProps> {
  state = {
    loading: false,
    devices: [] as DeviceInfo[],
    error: "" as string,
  };

  componentDidMount() {
    this.loadDevices();
  }

  async loadDevices() {
    this.setState({ loading: true, error: "" });
    try {
      const resp: any = await WKApp.apiClient.get(`user/devices/location`, {
        param: { uid: this.props.uid },
      });
      if (Array.isArray(resp)) {
        this.setState({ devices: resp, loading: false });
      } else {
        this.setState({ devices: [], loading: false });
      }
    } catch (err: any) {
      console.error("[DeviceInfoModal] 加载设备信息失败:", err);
      const errorMsg = err?.msg || err?.message || "加载设备信息失败";
      this.setState({ error: errorMsg, loading: false });
    }
  }

  render() {
    const { loading, devices, error } = this.state;

    const columns = [
      { title: "设备ID", dataIndex: "device_id", key: "device_id", width: 150 },
      { title: "设备名称", dataIndex: "device_name", key: "device_name", width: 120 },
      { title: "设备型号", dataIndex: "device_model", key: "device_model", width: 120 },
      { title: "IP地址", dataIndex: "ip", key: "ip", width: 140 },
      { title: "位置", dataIndex: "city", key: "city", width: 120 },
      { title: "最后登录时间", dataIndex: "last_login", key: "last_login" },
      {
        title: "本机",
        dataIndex: "self",
        key: "self",
        width: 80,
        render: (self: number) => (self === 1 ? "是" : "否"),
      },
    ];

    return (
      <div className="wk-deviceinfo-modal">
        <div className="wk-deviceinfo-header">
          <div className="wk-deviceinfo-title">查看设备</div>
        </div>
        <div className="wk-deviceinfo-content">
          {loading ? (
            <div className="wk-deviceinfo-loading">
              <Spin></Spin>
            </div>
          ) : error ? (
            <div className="wk-deviceinfo-error">{error}</div>
          ) : devices.length === 0 ? (
            <div className="wk-deviceinfo-empty">暂无设备信息</div>
          ) : (
            <Table
              dataSource={devices}
              columns={columns}
              rowKey="id"
              size="small"
              pagination={false}
              scroll={{ y: 300 }}
            />
          )}
        </div>
      </div>
    );
  }
}
