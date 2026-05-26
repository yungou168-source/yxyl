import { Message, Channel } from "wukongimjssdk";
import { MessageContentTypeConst } from "../../Service/Const";
import { AudioService } from "../AudioService";
import { notificationUtil } from "../../Utils/NotificationUtil";
import WKSDK from "wukongimjssdk";

// ==================== Types ====================

export enum RTCCallState {
  Idle = "idle",
  Calling = "calling",
  Ringing = "ringing",
  Connected = "connected",
  Ended = "ended",
}

export interface RTCIncomingInfo {
  channel: Channel;
  fromUID: string;
  sdp?: string;
}

// ==================== RTCService ====================

export class RTCService {
  private constructor() {
    this.peerConnection = null;
    this.localStream = null;
    this.state = RTCCallState.Idle;
    this.currentChannel = null;
    this.incomingQueue = [];
  }

  public static shared = new RTCService();

  public state: RTCCallState;
  public currentChannel: Channel | null;
  public incomingQueue: RTCIncomingInfo[];

  private peerConnection: RTCPeerConnection | null;
  private localStream: MediaStream | null;
  private remoteStream: MediaStream | null = null;
  private isMuted = false;
  private callStartTime = 0;

  // WebRTC config — STUN built-in; TURN from server in Phase 5
  private readonly rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      // TODO: Phase 5 — fetch TURN from server config
    ],
  };

  // State change listeners (for RTCCallView subscription)
  private stateChangeListeners: Array<(state: RTCCallState) => void> = [];

  // ==================== Public API ====================

  public addStateChangeListener(listener: (state: RTCCallState) => void): void {
    this.stateChangeListeners.push(listener);
  }

  public removeStateChangeListener(listener: (state: RTCCallState) => void): void {
    this.stateChangeListeners = this.stateChangeListeners.filter((l) => l !== listener);
  }

  /**
   * Initiate a call
   */
  public async call(channel: Channel): Promise<void> {
    if (this.state !== RTCCallState.Idle) {
      console.warn("[RTCService] call() called but state is not Idle, ignoring.");
      return;
    }
    this.currentChannel = channel;
    this.setState(RTCCallState.Calling);
    AudioService.shared.stopRingtone();
    AudioService.shared.playCallTone();

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      console.error("[RTCService] getUserMedia failed:", err);
      this.notifyError("请允许麦克风权限");
      this.reset();
      return;
    }

    this.peerConnection = this.createPeerConnection();

    this.localStream.getAudioTracks().forEach((track) => {
      this.peerConnection!.addTrack(track, this.localStream!);
    });

    this.peerConnection.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0];
        this.playRemoteAudio();
      }
    };

    try {
      const offer = await this.peerConnection.createOffer();
      await this.peerConnection.setLocalDescription(offer);
      const content = { type: "offer", sdp: offer.sdp };
      this.sendRTCMessage(MessageContentTypeConst.rtcReceived, content);
    } catch (err) {
      console.error("[RTCService] createOffer failed:", err);
      this.notifyError("通话初始化失败");
      this.hangup();
    }
  }

  /**
   * Accept incoming call
   */
  public async accept(): Promise<void> {
    const incoming = this.incomingQueue.shift();
    if (!incoming) {
      console.warn("[RTCService] accept() called but no incoming call.");
      return;
    }
    this.currentChannel = incoming.channel;
    this.setState(RTCCallState.Connected);

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      console.error("[RTCService] getUserMedia failed on accept:", err);
      this.notifyError("请允许麦克风权限");
      this.sendRTCMessage(MessageContentTypeConst.rtcRefuse, {});
      this.reset();
      return;
    }

    this.peerConnection = this.createPeerConnection();

    this.localStream.getAudioTracks().forEach((track) => {
      this.peerConnection!.addTrack(track, this.localStream!);
    });

    this.peerConnection.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0];
        this.playRemoteAudio();
      }
    };

    if (incoming.sdp) {
      try {
        await this.peerConnection.setRemoteDescription(
          new RTCSessionDescription({ type: "offer", sdp: incoming.sdp })
        );
        const answer = await this.peerConnection.createAnswer();
        await this.peerConnection.setLocalDescription(answer);
        const content = { type: "answer", sdp: answer.sdp };
        this.sendRTCMessage(MessageContentTypeConst.rtcAccept, content);
      } catch (err) {
        console.error("[RTCService] accept setRemoteDescription failed:", err);
        this.hangup();
      }
    }
  }

  /** Reject incoming call */
  public refuse(): void {
    if (this.incomingQueue.length > 0) {
      this.sendRTCMessage(MessageContentTypeConst.rtcRefuse, {});
    }
    this.reset();
  }

  /** End current call */
  public hangup(): void {
    this.sendRTCMessage(MessageContentTypeConst.rtcHangup, {});
    this.cleanup();
    this.reset();
  }

  /** Cancel outgoing call (peer hasn't answered) */
  public cancel(): void {
    this.sendRTCMessage(MessageContentTypeConst.rtcCancel, {});
    this.cleanup();
    this.reset();
  }

  /** Toggle mute */
  public toggleMute(): void {
    if (!this.localStream) return;
    this.isMuted = !this.isMuted;
    this.localStream.getAudioTracks().forEach((track) => {
      track.enabled = !this.isMuted;
    });
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public getCallDuration(): number {
    if (this.callStartTime === 0) return 0;
    return Math.floor((Date.now() - this.callStartTime) / 1000);
  }

  /** Returns the channel of the incoming (ringing) call, or currentChannel if in an active call. */
  public getActiveChannel(): Channel | null {
    if (this.currentChannel) return this.currentChannel;
    if (this.incomingQueue.length > 0) return this.incomingQueue[0].channel;
    return null;
  }

  // ==================== Message Handler ====================

  /**
   * Called by RTCMessageHandler to process received RTC messages
   */
  public onRTCMessage(message: Message): void {
    const content = message.content as any;
    const contentType = message.contentType;

    console.log("[RTCService] onRTCMessage:", contentType, content);

    switch (contentType) {
      case MessageContentTypeConst.rtcReceived:
        this.handleRTCReceived(message, content);
        break;
      case MessageContentTypeConst.rtcAccept:
        this.handleRTCAccept(content);
        break;
      case MessageContentTypeConst.rtcRefuse:
        this.handleRTCRefuse();
        break;
      case MessageContentTypeConst.rtcHangup:
        this.handleRTCHangup();
        break;
      case MessageContentTypeConst.rtcCancel:
        this.handleRTCCancel();
        break;
      case MessageContentTypeConst.rtcMissed:
        this.handleRTCMissed();
        break;
      case MessageContentTypeConst.rtcData:
        this.handleRTCData(content);
        break;
      default:
        break;
    }
  }

  private async handleRTCReceived(message: Message, content: any): Promise<void> {
    const channel = message.channel;
    const fromUID = message.fromUID;
    this.incomingQueue.push({
      channel,
      fromUID,
      sdp: content.sdp,
    });
    // Keep only the latest incoming call
    while (this.incomingQueue.length > 1) {
      this.incomingQueue.shift();
    }
    this.setState(RTCCallState.Ringing);

    // Show native desktop notification for incoming call
    await this.showIncomingCallNotification(channel, fromUID);
  }

  private async showIncomingCallNotification(channel: Channel, fromUID: string): Promise<void> {
    try {
      const channelInfo = WKSDK.shared().channelManager.getChannelInfo(channel);
      await notificationUtil.sendCallNotification(fromUID, {
        title: channelInfo?.title || "陌生人",
        orgData: { displayName: channelInfo?.title || "陌生人" },
      });
    } catch (e) {
      console.warn("[RTCService] Failed to show call notification:", e);
    }
  }

  private async handleRTCAccept(content: any): Promise<void> {
    if (!this.peerConnection) {
      console.warn("[RTCService] rtcAccept but no peerConnection.");
      return;
    }
    try {
      await this.peerConnection.setRemoteDescription(
        new RTCSessionDescription({ type: "answer", sdp: content.sdp })
      );
      this.setState(RTCCallState.Connected);
    } catch (err) {
      console.error("[RTCService] setRemoteDescription(answer) failed:", err);
      this.hangup();
    }
  }

  private handleRTCRefuse(): void {
    this.cleanup();
    this.reset();
  }

  private handleRTCHangup(): void {
    this.cleanup();
    this.reset();
  }

  private handleRTCCancel(): void {
    this.cleanup();
    this.reset();
  }

  private handleRTCMissed(): void {
    this.cleanup();
    this.reset();
  }

  private async handleRTCData(content: any): Promise<void> {
    if (content.type === "candidate" && this.peerConnection) {
      try {
        await this.peerConnection.addIceCandidate(
          new RTCIceCandidate({
            candidate: content.candidate,
            sdpMid: content.sdpMid,
            sdpMLineIndex: content.sdpMLineIndex,
          })
        );
      } catch (err) {
        console.error("[RTCService] addIceCandidate failed:", err);
      }
    }
  }

  // ==================== Private Methods ====================

  private createPeerConnection(): RTCPeerConnection {
    const pc = new RTCPeerConnection(this.rtcConfig);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        const candidateData = {
          type: "candidate",
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
        };
        this.sendRTCMessage(MessageContentTypeConst.rtcData, candidateData);
      }
    };

    pc.onconnectionstatechange = () => {
      console.log("[RTCService] connectionState:", pc.connectionState);
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        this.cleanup();
        this.reset();
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log("[RTCService] iceConnectionState:", pc.iceConnectionState);
      if (pc.iceConnectionState === "failed") {
        pc.restartIce();
      }
    };

    return pc;
  }

  private sendRTCMessage(contentType: number, content: object): void {
    if (!this.currentChannel) {
      console.warn("[RTCService] sendRTCMessage but no currentChannel.");
      return;
    }
    // Create a custom MessageContent subclass to carry RTC signaling data
    class RTCSignalContent extends (require("wukongimjssdk")).MessageContent {
      rtcData!: object;
      constructor(rtcData: object) {
        super();
        this.rtcData = rtcData;
      }
      get contentType(): number {
        return contentType;
      }
      get conversationDigest(): string {
        return "[语音通话]";
      }
      decodeJSON(content: any) {
        this.rtcData = content;
      }
      encode(): string {
        return JSON.stringify(this.rtcData);
      }
    }
    const rtcContent = new RTCSignalContent(content);
    const { WKSDK, Setting } = require("wukongimjssdk");
    const setting = new Setting();
    WKSDK.shared().chatManager.send(rtcContent, this.currentChannel, setting);
  }

  private setState(state: RTCCallState): void {
    if (this.state === state) return;
    const prevState = this.state;
    this.state = state;
    console.log("[RTCService] state changed:", state);

    if (state === RTCCallState.Connected) {
      this.callStartTime = Date.now();
      AudioService.shared.stopRingtone();
      AudioService.shared.playCallTone();
    } else if (state === RTCCallState.Ringing && prevState === RTCCallState.Idle) {
      AudioService.shared.playRingtone();
    } else if (state === RTCCallState.Idle && prevState !== RTCCallState.Idle) {
      AudioService.shared.stopRingtone();
      if (prevState === RTCCallState.Calling || prevState === RTCCallState.Connected) {
        AudioService.shared.playHangupTone();
      }
    }

    this.stateChangeListeners.forEach((listener) => listener(state));
  }

  private cleanup(): void {
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop());
      this.localStream = null;
    }
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }
    this.remoteStream = null;
    this.isMuted = false;
    this.callStartTime = 0;
  }

  private reset(): void {
    this.currentChannel = null;
    this.incomingQueue = [];
    AudioService.shared.stopRingtone();
    notificationUtil.closeAllNotifications();
    this.setState(RTCCallState.Idle);
  }

  private playRemoteAudio(): void {
    if (!this.remoteStream) return;
    const audio = new Audio();
    audio.srcObject = this.remoteStream;
    audio.autoplay = true;
    audio.play().catch((err) => {
      console.warn("[RTCService] playRemoteAudio failed:", err);
    });
  }

  private notifyError(message: string): void {
    console.error("[RTCService] error:", message);
    AudioService.shared.stopRingtone();
    AudioService.shared.playBusyTone();
    notificationUtil.closeAllNotifications();
  }
}
