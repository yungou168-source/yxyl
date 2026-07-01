import React, { Component } from "react";
import { Spin } from "@douyinfe/semi-ui";
import { Channel, ChannelInfo, ChannelTypePerson, WKSDK } from "wukongimjssdk";
import { ChannelInfoListener } from "wukongimjssdk";
import WKApp from "../../App";
import { WKAvatar } from "../../index";
import "./index.css";

interface UserHeaderInfoProps {
  uid: string;
  channel: Channel;
}

interface UserHeaderInfoState {
  loading: boolean;
  userInfo: UserInfoData | null;
  balance: BalanceData | null;
  online: boolean;
  lastOffline: number;
}

interface UserInfoData {
  sex?: number;
  age?: number;
  ip?: string;
  city?: string;
  device_name?: string;
  device_model?: string;
  login_addr?: string;
}

interface BalanceData {
  balance: string;
  frozen_balance: string;
}

export default class UserHeaderInfo extends Component<UserHeaderInfoProps, UserHeaderInfoState> {
  channelInfoListener!: ChannelInfoListener;
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private readonly REFRESH_INTERVAL = 60 * 1000; // 1分钟
  private _unmounted: boolean = false;

  constructor(props: UserHeaderInfoProps) {
    super(props);
    this.state = {
      loading: true,
      userInfo: null,
      balance: null,
      online: false,
      lastOffline: 0,
    };
  }

  componentDidMount(): void {
    this._unmounted = false;
    this.loadUserInfo();
    this.loadBalance();
    this.subscribeToChannelInfo();
    this.startRefreshTimer();
  }

  componentDidUpdate(prevProps: UserHeaderInfoProps): void {
    if (
      prevProps.uid !== this.props.uid ||
      prevProps.channel?.getChannelKey() !== this.props.channel?.getChannelKey()
    ) {
      this.setState({ loading: true, userInfo: null, balance: null });
      this.loadUserInfo();
      this.loadBalance();
      this.stopRefreshTimer();
      this.startRefreshTimer();
    }
  }

  componentWillUnmount(): void {
    this._unmounted = true;
    if (this.channelInfoListener) {
      WKSDK.shared().channelManager.removeListener(this.channelInfoListener);
      this.channelInfoListener = undefined as any;
    }
    this.stopRefreshTimer();
  }

  private startRefreshTimer(): void {
    this.stopRefreshTimer();
    this.refreshTimer = setInterval(() => {
      this.loadBalance();
    }, this.REFRESH_INTERVAL);
  }

  private stopRefreshTimer(): void {
    if (this.refreshTimer !== null) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  private userChannel(): Channel {
    return new Channel(this.props.uid, ChannelTypePerson);
  }

  subscribeToChannelInfo(): void {
    this.channelInfoListener = (channelInfo: ChannelInfo) => {
      if (this._unmounted) return;
      if (channelInfo.channel.isEqual(this.userChannel())) {
        this.setState({
          online: channelInfo.online,
          lastOffline: channelInfo.lastOffline,
        });
      }
    };
    WKSDK.shared().channelManager.addListener(this.channelInfoListener);
  }

  async loadUserInfo(): Promise<void> {
    try {
      const fromChannel = this.props.channel;
      const res: any = await WKApp.apiClient.get(`users/${this.props.uid}`, {
        param: {
          group_no: fromChannel?.channelType !== ChannelTypePerson ? fromChannel?.channelID || "" : "",
        },
      });

      const userInfo: UserInfoData = {
        sex: res.sex,
        age: res.age,
        ip: res.ip,
        city: res.city || res.login_addr,
        device_name: res.device_name,
        device_model: res.device_model,
        login_addr: res.login_addr,
      };

      const channelInfo = WKSDK.shared().channelManager.getChannelInfo(this.userChannel());
      if (this._unmounted) return;
      this.setState({
        loading: false,
        userInfo,
        online: channelInfo?.online || false,
        lastOffline: channelInfo?.lastOffline || 0,
      });
    } catch (e) {
      if (this._unmounted) return;
      console.warn("[UserHeaderInfo] loadUserInfo failed:", e);
      this.setState({ loading: false });
    }
  }

  async loadBalance(): Promise<void> {
    try {
      const res: any = await WKApp.apiClient.get("/user/balance", {
        param: { uid: this.props.uid },
      });
      if (res && !this._unmounted) {
        this.setState({
          balance: {
            balance: res.balance || "0.00",
            frozen_balance: res.frozen_balance || "0.00",
          },
        });
      }
    } catch (e) {
      if (this._unmounted) return;
      console.warn("[UserHeaderInfo] loadBalance failed:", e);
    }
  }

  getOnlineText(): string {
    if (this.state.online) {
      return "在线";
    }
    if (!this.state.lastOffline) {
      return "离线";
    }
    const now = new Date().getTime() / 1000;
    const diff = now - this.state.lastOffline;
    if (diff < 60) {
      return "刚刚离线";
    }
    if (diff < 3600) {
      return `${Math.floor(diff / 60)}分钟前离线`;
    }
    if (diff < 86400) {
      return `${Math.floor(diff / 3600)}小时前离线`;
    }
    return `${Math.floor(diff / 86400)}天前离线`;
  }

  getSexText(sex?: number): string {
    if (sex === 1) return "男";
    if (sex === 0) return "女";
    return "未知";
  }

  getAgeText(age?: number): string {
    if (age && age > 0) return `${age}岁`;
    return "未知";
  }

  getDeviceText(): string {
    const { userInfo } = this.state;
    if (!userInfo) return "未知";
    const name = userInfo.device_name || userInfo.device_model || "";
    if (name) return name;
    return "未知";
  }

  getLocationText(): string {
    const { userInfo } = this.state;
    if (!userInfo) return "未知";
    const city = userInfo.city || userInfo.login_addr || "";
    if (city) return city;
    return "未知";
  }

  getIPText(): string {
    const { userInfo } = this.state;
    if (!userInfo) return "未知";
    const ip = userInfo.ip || "";
    if (ip) return ip;
    return "未知";
  }

  formatBalanceValue(value: string | undefined): string {
    if (!value) return "0";
    const num = parseFloat(value);
    if (isNaN(num)) return "0";
    return num.toFixed(2);
  }

  render(): React.ReactNode {
    const channel = this.userChannel();
    const { loading, userInfo, balance, online } = this.state;

    return (
      <div className="wk-user-header-info">
        {loading ? (
          <div className="wk-user-header-info-loading">
            <Spin size="small" />
          </div>
        ) : (
          <div className="wk-user-header-info-content">
            <div className="wk-user-header-info-avatar">
              <WKAvatar channel={channel} />
            </div>
            <div className="wk-user-header-info-details">
              <div className="wk-user-header-info-row">
                <span className="wk-user-header-info-status" data-online={online ? "true" : "false"}>
                  <span className="wk-user-header-info-dot"></span>
                  {this.getOnlineText()}
                </span>
                <span className="wk-user-header-info-separator">|</span>
                <span className="wk-user-header-info-item">
                  <span className="wk-user-header-info-label">性别:</span>
                  <span className="wk-user-header-info-value">{this.getSexText(userInfo?.sex)}</span>
                </span>
              </div>
              <div className="wk-user-header-info-row">
                <span className="wk-user-header-info-item">
                  <span className="wk-user-header-info-label">IP:</span>
                  <span className="wk-user-header-info-value wk-user-header-info-ip">{this.getIPText()}</span>
                </span>
                <span className="wk-user-header-info-separator">|</span>
                <span className="wk-user-header-info-item">
                  <span className="wk-user-header-info-label">位置:</span>
                  <span className="wk-user-header-info-value">{this.getLocationText()}</span>
                </span>
                <span className="wk-user-header-info-separator">|</span>
                <span className="wk-user-header-info-item">
                  <span className="wk-user-header-info-label">设备:</span>
                  <span className="wk-user-header-info-value">{this.getDeviceText()}</span>
                </span>
              </div>
              {balance && (
              <div className="wk-user-header-info-row">
                <span className="wk-user-header-info-item">
                  <span className="wk-user-header-info-label">可用余额:</span>
                  <span className="wk-user-header-info-value wk-user-header-info-balance">¥{this.formatBalanceValue(balance.balance)}</span>
                </span>
                <span className="wk-user-header-info-separator">|</span>
                <span className="wk-user-header-info-item">
                  <span className="wk-user-header-info-label">冻结金额:</span>
                  <span className="wk-user-header-info-value wk-user-header-info-frozen">¥{this.formatBalanceValue(balance.frozen_balance)}</span>
                </span>
              </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
}
