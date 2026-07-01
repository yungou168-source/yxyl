import React, { Component } from "react";
import ReactDOM from "react-dom";
import { RTCService, RTCCallState } from "../../Service/RTC/RTCService";
import { Channel, WKSDK } from "wukongimjssdk";
import WKApp from "../../App";
import "./RTCCall.css";

interface RTCCallViewState {
  state: RTCCallState;
  currentChannel: Channel | null;
  isMuted: boolean;
  duration: number;
  peerNickname: string;
}

export class RTCCallView extends Component<Record<string, never>, RTCCallViewState> {
  private durationTimer: ReturnType<typeof setInterval> | null = null;

  constructor(props: Record<string, never>) {
    super(props);
    this.state = {
      state: RTCCallState.Idle,
      currentChannel: null,
      isMuted: false,
      duration: 0,
      peerNickname: "",
    };
  }

  public componentDidMount(): void {
    RTCService.shared.addStateChangeListener(this.handleStateChange);
    this.handleStateChange(RTCService.shared.state);
  }

  public componentWillUnmount(): void {
    RTCService.shared.removeStateChangeListener(this.handleStateChange);
    this.stopDurationTimer();
  }

  private handleStateChange = (state: RTCCallState): void => {
    this.setState({ state });

    if (state === RTCCallState.Connected) {
      this.startDurationTimer();
    } else {
      this.stopDurationTimer();
    }

    const activeChannel = RTCService.shared.getActiveChannel();
    if (activeChannel) {
      WKSDK.shared().channelManager.fetchChannelInfo(activeChannel);
      const channelInfo = WKSDK.shared().channelManager.getChannelInfo(activeChannel);
      const peerNickname =
        channelInfo?.title || activeChannel.channelRemark || "好友";
      this.setState({
        currentChannel: activeChannel,
        isMuted: RTCService.shared.getIsMuted(),
        peerNickname,
      });
    } else {
      this.setState({
        currentChannel: null,
        isMuted: RTCService.shared.getIsMuted(),
        peerNickname: "未知用户",
      });
    }
  };

  private startDurationTimer(): void {
    this.stopDurationTimer();
    this.durationTimer = setInterval(() => {
      this.setState({ duration: RTCService.shared.getCallDuration() });
    }, 1000);
  }

  private stopDurationTimer(): void {
    if (this.durationTimer !== null) {
      clearInterval(this.durationTimer);
      this.durationTimer = null;
    }
  }

  private formatDuration(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  private handleAccept = (): void => {
    RTCService.shared.accept();
  };

  private handleRefuse = (): void => {
    RTCService.shared.refuse();
  };

  private handleHangup = (): void => {
    RTCService.shared.hangup();
  };

  private handleCancel = (): void => {
    RTCService.shared.cancel();
  };

  private handleToggleMute = (): void => {
    RTCService.shared.toggleMute();
    this.setState({ isMuted: RTCService.shared.getIsMuted() });
  };

  public render(): React.ReactNode {
    const { state, peerNickname, isMuted, duration } = this.state;

    if (state === RTCCallState.Idle || state === RTCCallState.Ended) {
      return null;
    }

    return (
      <div className="rtc-call-overlay">
        <div className="rtc-call-card">
          {/* Header: avatar + nickname */}
          <div className="rtc-call-header">
            <div className="rtc-call-avatar">
              {(() => {
                const activeChannel = RTCService.shared.getActiveChannel();
                const avatarURL = activeChannel
                  ? WKApp.shared.avatarChannel(activeChannel)
                  : "";
                return avatarURL ? (
                  <img
                    src={avatarURL}
                    alt={this.state.peerNickname}
                    className="rtc-avatar-img"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                ) : null;
              })()}
              <svg viewBox="0 0 80 80" className="rtc-avatar-svg rtc-avatar-fallback">
                <circle cx="40" cy="28" r="14" fill="#ddd" />
                <ellipse cx="40" cy="70" rx="22" ry="16" fill="#ddd" />
              </svg>
            </div>
            <div className="rtc-call-name">{peerNickname}</div>
            {state === RTCCallState.Connected && (
              <div className="rtc-call-timer">{this.formatDuration(duration)}</div>
            )}
          </div>

          {/* Status text */}
          <div className="rtc-call-status-text">
            {state === RTCCallState.Calling && "正在呼叫..."}
            {state === RTCCallState.Ringing && "来电"}
            {state === RTCCallState.Connected && "通话中"}
          </div>

          {/* Call animation */}
          <div className="rtc-call-animation">
            <div className={`rtc-waves ${state === RTCCallState.Connected ? "active" : ""}`}>
              <span></span><span></span><span></span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="rtc-call-actions">
            {state === RTCCallState.Calling && (
              <button className="rtc-btn rtc-btn-cancel" onClick={this.handleCancel}>
                取消
              </button>
            )}

            {state === RTCCallState.Ringing && (
              <>
                <button className="rtc-btn rtc-btn-refuse" onClick={this.handleRefuse}>
                  拒绝
                </button>
                <button className="rtc-btn rtc-btn-accept" onClick={this.handleAccept}>
                  接听
                </button>
              </>
            )}

            {state === RTCCallState.Connected && (
              <>
                <button
                  className={`rtc-btn rtc-btn-mute ${isMuted ? "active" : ""}`}
                  onClick={this.handleToggleMute}
                >
                  {isMuted ? "取消静音" : "静音"}
                </button>
                <button className="rtc-btn rtc-btn-hangup" onClick={this.handleHangup}>
                  挂断
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }
}

// ==================== Global Instance Management ====================

let rtcCallViewRoot: HTMLDivElement | null = null;
let autoShowListenerRef: ((state: RTCCallState) => void) | null = null;
let autoShowReactRoot: any = null;
let autoShowPrevState = RTCCallState.Idle;

// The auto-show logic as a named function:
const autoShowListener = (state: RTCCallState) => {
  if (state !== RTCCallState.Idle && autoShowPrevState === RTCCallState.Idle) {
    showRTCCallView();
  } else if (state === RTCCallState.Idle && autoShowPrevState !== RTCCallState.Idle) {
    setTimeout(() => {
      if (RTCService.shared.state === RTCCallState.Idle) {
        hideRTCCallView();
      }
    }, 2000);
  }
  autoShowPrevState = state;
};

export function showRTCCallView(): void {
  if (!rtcCallViewRoot) {
    rtcCallViewRoot = document.createElement("div");
    rtcCallViewRoot.id = "rtc-call-view-root";
    document.body.appendChild(rtcCallViewRoot);

    // Use React 18 createRoot
    const root = ReactDOM.createRoot
      ? ReactDOM.createRoot(rtcCallViewRoot)
      : ReactDOM.render(<RTCCallView />, rtcCallViewRoot);
    if (root.render) {
      root.render(<RTCCallView />);
    }
  }
}

export function hideRTCCallView(): void {
  if (rtcCallViewRoot) {
    // Remove the auto-show listener to prevent memory leaks
    if (autoShowListenerRef) {
      RTCService.shared.removeStateChangeListener(autoShowListenerRef);
      autoShowListenerRef = null;
    }
    // Properly unmount React root (React 17 uses ReactDOM.unmountComponentAtNode)
    if (autoShowReactRoot) {
      try {
        if (typeof autoShowReactRoot.unmount === 'function') {
          autoShowReactRoot.unmount();
        } else {
          ReactDOM.unmountComponentAtNode(rtcCallViewRoot);
        }
      } catch (e) {
        // Ignore unmount errors
      }
      autoShowReactRoot = null;
    }
    document.body.removeChild(rtcCallViewRoot);
    rtcCallViewRoot = null;
  }
}

// Auto-show when call state changes to non-Idle
RTCService.shared.addStateChangeListener(autoShowListener);
autoShowListenerRef = autoShowListener;
