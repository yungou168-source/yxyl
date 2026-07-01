import React, { Component } from "react";
import { WKApp } from '@tsdaodao/base';
import { WKSDK, ConnectStatus } from "wukongimjssdk";
import "./index.css";

export type SignalStatus = "normal" | "delay" | "abnormal" | "offline";

export interface SignalModuleProps {
  /** Electron window API (optional, for window controls) */
  ipc?: any;
}

interface SignalModuleState {
  status: SignalStatus;
  reason: string;
  delayMs: number;
  pingTime: number;
  lastPingTime: number;
  isSystemOnline: boolean;
}

const STATUS_TEXT: Record<SignalStatus, string> = {
  normal: "正常",
  delay: "延迟",
  abnormal: "异常",
  offline: "离线",
};

const STATUS_COLOR: Record<SignalStatus, string> = {
  normal: "#52c41a",
  delay: "#faad14",
  abnormal: "#f5222d",
  offline: "#8c8c8c",
};

const REASON_MAP: Record<number, string> = {
  // ConnectStatus codes (from wukongimjssdk)
  0: "连接已断开",
  1: "",
  2: "正在连接...",
  3: "连接失败",
  4: "账号被踢出",
};

export default class SignalModule extends Component<SignalModuleProps, SignalModuleState> {
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pingStartTime: number = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private currentStatus: SignalStatus = "normal";
  private onlineHandler: () => void = () => this.handleOnline();
  private offlineHandler: () => void = () => this.handleOffline();

  constructor(props: SignalModuleProps) {
    super(props);
    this.state = {
      status: "normal",
      reason: "",
      delayMs: 0,
      pingTime: 0,
      lastPingTime: 0,
      isSystemOnline: navigator.onLine,
    };
  }

  componentDidMount() {
    this.startPing();

    // Web 网络状态
    window.addEventListener('online', this.onlineHandler);
    window.addEventListener('offline', this.offlineHandler);

    // Electron 系统事件
    if ((window as any).systemEvents) {
      (window as any).systemEvents.onSuspend?.(() => {
        this.setStatus("abnormal", "系统休眠");
      });
      (window as any).systemEvents.onResume?.(() => {
        this.setStatus("normal", "");
      });
      (window as any).systemEvents.onPowerStateChange?.((state: string) => {
        console.log("[SignalModule] Power state:", state);
      });
    }

    WKApp.mittBus.on("im-connect-status", (data: { status: number; reasonCode?: number }) => {
      this.handleConnectStatusChange(data.status, data.reasonCode);
    });

    WKApp.mittBus.on("im-connect-delay", (data: { delay: number }) => {
      this.handleDelay(data.delay);
    });
  }

  componentWillUnmount() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    window.removeEventListener('online', this.onlineHandler);
    window.removeEventListener('offline', this.offlineHandler);
    WKApp.mittBus.off("im-connect-status");
    WKApp.mittBus.off("im-connect-delay");
  }

  private handleOnline() {
    this.setState({ isSystemOnline: true });
    this.setStatus("normal", "");
  }

  private handleOffline() {
    this.setState({ isSystemOnline: false });
    this.setStatus("offline", "网络已断开");
  }

  private handleConnectStatusChange(status: number, reasonCode?: number) {
    // 浏览器离线状态下不覆盖离线状态
    if (!navigator.onLine) {
      return;
    }

    switch (status) {
      case ConnectStatus.Connected:
        this.setStatus("normal", "");
        break;
      case ConnectStatus.Connecting:
        this.setStatus("abnormal", REASON_MAP[status] || "正在连接");
        break;
      case ConnectStatus.Disconnect:
      case ConnectStatus.ConnectFail:
      case ConnectStatus.ConnectKick:
        this.setStatus("abnormal", REASON_MAP[status] || `连接异常(${reasonCode})`);
        break;
      default:
        break;
    }

    if (status === ConnectStatus.Connecting) {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
      }
      this.reconnectTimer = setTimeout(() => {
        this.setStatus("abnormal", "重连超时");
      }, 30000);
    } else {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
    }
  }

  private setStatus(status: SignalStatus, reason: string) {
    if (this.currentStatus !== status || this.state.reason !== reason) {
      this.currentStatus = status;
      this.setState({ status, reason });
    }
  }

  private startPing() {
    this.pingTimer = setInterval(() => {
      const cm = WKSDK.shared()?.connectManager;
      if (!cm || !cm.ws || cm.ws.readyState !== 1) return;

      this.pingStartTime = Date.now();
      const start = this.pingStartTime;

      const onPong = () => {
        const rtt = Date.now() - start;
        this.handlePingResult(rtt);
        cm.off?.("pong", onPong);
      };

      cm.on?.("pong", onPong);

      setTimeout(() => {
        if (this.pingStartTime === start) {
          cm.off?.("pong", onPong);
          if (this.currentStatus === "normal") {
            this.setStatus("delay", "心跳超时");
          }
        }
      }, 5000);
    }, 10000);
  }

  private handlePingResult(rtt: number) {
    const pingTime = Math.round(rtt / 2);
    this.setState({ pingTime, lastPingTime: Date.now() });

    if (pingTime > 1000) {
      this.setStatus("delay", `延迟 ${pingTime}ms`);
    } else {
      if (this.currentStatus !== "abnormal") {
        this.setStatus("normal", "");
      }
    }
  }

  private handleDelay(delay: number) {
    if (this.currentStatus === "abnormal") return;

    const delayMs = Math.round(delay);
    this.setState({ delayMs });

    if (delayMs > 3000) {
      this.setStatus("delay", `延迟 ${delayMs}ms`);
    } else if (delayMs > 1000) {
      if (this.currentStatus === "normal") {
        this.setStatus("delay", `延迟 ${delayMs}ms`);
      }
    } else {
      if (this.currentStatus === "delay") {
        this.setStatus("normal", "");
      }
    }
  }

  private handleMinimize() {
    if (this.props.ipc) {
      this.props.ipc.send("window-minimize");
    }
  }

  private handleMaximize() {
    if (this.props.ipc) {
      this.props.ipc.send("window-toggle-maximize");
    }
  }

  private handleClose() {
    if (this.props.ipc) {
      this.props.ipc.send("window-close");
    }
  }

  render() {
    const { status, reason, pingTime, delayMs } = this.state;
    const dotColor = STATUS_COLOR[status];
    const statusText = STATUS_TEXT[status];
    const showTooltip = status !== "normal" && reason;
    const displayDelay = delayMs > 0 ? delayMs : pingTime;

    return (
      <div className="wk-signal-module">
        <div className="wk-signal-module-left">
          <div className="wk-signal-indicator">
            <span
              className="wk-signal-dot"
              style={{ backgroundColor: dotColor }}
            />
            <span className="wk-signal-text" style={{ color: dotColor }}>
              {statusText}
            </span>
            {status === "normal" && displayDelay > 0 && (
              <span className="wk-signal-ping">{displayDelay}ms</span>
            )}
          </div>
          {showTooltip && (
            <div className="wk-signal-tooltip">{reason}</div>
          )}
        </div>

        <div className="wk-signal-module-right">
          <div className="wk-signal-window-controls">
            <button
              className="wk-signal-btn wk-signal-btn-minimize"
              onClick={() => this.handleMinimize()}
              title="最小化"
            >
              <svg width="10" height="1" viewBox="0 0 10 1">
                <rect width="10" height="1" fill="currentColor" />
              </svg>
            </button>
            <button
              className="wk-signal-btn wk-signal-btn-maximize"
              onClick={() => this.handleMaximize()}
              title="最大化"
            >
              <svg width="10" height="10" viewBox="0 0 10 10">
                <rect x="0.5" y="0.5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1" />
              </svg>
            </button>
            <button
              className="wk-signal-btn wk-signal-btn-close"
              onClick={() => this.handleClose()}
              title="关闭"
            >
              <svg width="10" height="10" viewBox="0 0 10 10">
                <line x1="1" y1="1" x2="9" y2="9" stroke="currentColor" strokeWidth="1.2" />
                <line x1="9" y1="1" x2="1" y2="9" stroke="currentColor" strokeWidth="1.2" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
