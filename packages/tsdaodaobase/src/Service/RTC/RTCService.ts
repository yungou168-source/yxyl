import { Message, Channel, WKSDK, Setting } from "wukongimjssdk";
import { MessageContentTypeConst } from "../../Service/Const";
import { AudioService } from "../AudioService";
import { notificationUtil } from "../../Utils/NotificationUtil";

// OWT Conference API types (we'll use the global owtf from the script)
declare const owtf: any;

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
}

// ==================== OWT Token Fetcher ====================

async function fetchOWTToken(roomId: string): Promise<{ token: string; wsURL: string } | null> {
  try {
    const response = await fetch(`/v1/rtc/token?room_id=${encodeURIComponent(roomId)}&identity=${encodeURIComponent(WKSDK.shared().connectAckInfo.uid || "")}&name=${encodeURIComponent(WKSDK.shared().connectAckInfo.displayName || "")}`);
    if (!response.ok) {
      console.error("[RTCService] fetchOWTToken failed:", response.status);
      return null;
    }
    const data = await response.json();
    return { token: data.token, wsURL: data.ws_url };
  } catch (err) {
    console.error("[RTCService] fetchOWTToken exception:", err);
    return null;
  }
}

// ==================== RTCService ====================

export class RTCService {
  private constructor() {
    this.state = RTCCallState.Idle;
    this.currentChannel = null;
    this.incomingQueue = [];
  }

  public static shared = new RTCService();

  public state: RTCCallState;
  public currentChannel: Channel | null;
  public incomingQueue: RTCIncomingInfo[];

  private conferenceClient: any = null;
  private localStream: any = null;
  private remoteStreams: any[] = [];
  private isMuted = false;
  private callStartTime = 0;
  private currentRoomId = "";

  private stateChangeListeners: Array<(state: RTCCallState) => void> = [];

  public addStateChangeListener(listener: (state: RTCCallState) => void): void {
    this.stateChangeListeners.push(listener);
  }

  public removeStateChangeListener(listener: (state: RTCCallState) => void): void {
    this.stateChangeListeners = this.stateChangeListeners.filter((l) => l !== listener);
  }

  // ==================== Public API ====================

  public async call(channel: Channel): Promise<void> {
    if (this.state !== RTCCallState.Idle) {
      console.warn("[RTCService] call() called but state is not Idle");
      return;
    }
    this.currentChannel = channel;
    this.currentRoomId = `p2p_${channel.channelID}_${Date.now()}`;
    this.setState(RTCCallState.Calling);
    AudioService.shared.stopRingtone();
    AudioService.shared.playCallTone();

    const tokenData = await fetchOWTToken(this.currentRoomId);
    if (!tokenData) {
      console.error("[RTCService] Failed to get OWT token");
      this.notifyError("获取通话凭证失败");
      this.reset();
      return;
    }

    try {
      this.localStream = new owtf.LocalStream(false, {
        audio: "voice",
        video: false,
      });

      const confOptions = new owtf.ConferenceClientConfiguration();
      this.conferenceClient = new owtf.ConferenceClient(tokenData.token, confOptions);

      this.conferenceClient.on("stream-added", (event: any) => {
        console.log("[RTCService] stream-added from:", event.origin);
        event.stream.play("remote-audio");
        this.remoteStreams.push(event.stream);
        this.setState(RTCCallState.Connected);
      });

      this.conferenceClient.on("stream-removed", (event: any) => {
        console.log("[RTCService] stream-removed:", event.origin);
        this.remoteStreams = this.remoteStreams.filter((s) => s !== event.stream);
        if (this.remoteStreams.length === 0 && this.state === RTCCallState.Connected) {
          this.hangup();
        }
      });

      this.conferenceClient.on("server-disconnected", () => {
        console.log("[RTCService] server-disconnected");
        this.cleanup();
        this.reset();
      });

      this.conferenceClient.join(this.currentRoomId, "participant", this.localStream);

      const content = {
        room_id: this.currentRoomId,
        caller: WKSDK.shared().connectAckInfo.uid,
        caller_name: WKSDK.shared().connectAckInfo.displayName || WKSDK.shared().connectAckInfo.uid,
        call_type: 0,
        channel_id: channel.channelID,
        channel_type: 1,
        action: "call_invite",
        callee: channel.channelID,
        timestamp: Math.floor(Date.now() / 1000),
      };
      this.sendRTCMessage(MessageContentTypeConst.rtcReceived, content);
    } catch (err) {
      console.error("[RTCService] call() exception:", err);
      this.notifyError("通话初始化失败");
      this.cleanup();
      this.reset();
    }
  }

  public async accept(): Promise<void> {
    const incoming = this.incomingQueue.shift();
    if (!incoming) {
      console.warn("[RTCService] accept() called but no incoming call");
      return;
    }
    this.currentChannel = incoming.channel;
    this.setState(RTCCallState.Connected);

    const tokenData = await fetchOWTToken(this.currentRoomId);
    if (!tokenData) {
      console.error("[RTCService] Failed to get OWT token for accept");
      this.notifyError("获取通话凭证失败");
      this.reset();
      return;
    }

    try {
      this.localStream = new owtf.LocalStream(false, {
        audio: "voice",
        video: false,
      });

      const confOptions = new owtf.ConferenceClientConfiguration();
      this.conferenceClient = new owtf.ConferenceClient(tokenData.token, confOptions);

      this.conferenceClient.on("stream-added", (event: any) => {
        console.log("[RTCService] stream-added from:", event.origin);
        event.stream.play("remote-audio");
        this.remoteStreams.push(event.stream);
      });

      this.conferenceClient.on("stream-removed", (event: any) => {
        this.remoteStreams = this.remoteStreams.filter((s) => s !== event.stream);
        if (this.remoteStreams.length === 0 && this.state === RTCCallState.Connected) {
          this.hangup();
        }
      });

      this.conferenceClient.on("server-disconnected", () => {
        this.cleanup();
        this.reset();
      });

      this.conferenceClient.join(this.currentRoomId, "participant", this.localStream);

      const content = {
        room_id: this.currentRoomId,
        caller: WKSDK.shared().connectAckInfo.uid,
        callee: incoming.fromUID,
        action: "call_accept",
        timestamp: Math.floor(Date.now() / 1000),
      };
      this.sendRTCMessage(MessageContentTypeConst.rtcAccept, content);
    } catch (err) {
      console.error("[RTCService] accept() exception:", err);
      this.notifyError("通话初始化失败");
      this.cleanup();
      this.reset();
    }
  }

  public refuse(): void {
    if (this.incomingQueue.length > 0) {
      const incoming = this.incomingQueue[0];
      const content = {
        room_id: this.currentRoomId,
        callee: incoming.fromUID,
        action: "call_refuse",
        timestamp: Math.floor(Date.now() / 1000),
      };
      this.sendRTCMessage(MessageContentTypeConst.rtcRefuse, content);
    }
    this.reset();
  }

  public hangup(): void {
    const content = {
      room_id: this.currentRoomId,
      callee: this.currentChannel?.channelID || "",
      action: "call_hangup",
      timestamp: Math.floor(Date.now() / 1000),
    };
    this.sendRTCMessage(MessageContentTypeConst.rtcHangup, content);
    this.cleanup();
    this.reset();
  }

  public cancel(): void {
    const content = {
      room_id: this.currentRoomId,
      callee: this.currentChannel?.channelID || "",
      action: "call_cancel",
      timestamp: Math.floor(Date.now() / 1000),
    };
    this.sendRTCMessage(MessageContentTypeConst.rtcCancel, content);
    this.cleanup();
    this.reset();
  }

  public toggleMute(): void {
    if (!this.localStream) return;
    this.isMuted = !this.isMuted;
    this.localStream.muteAudio(this.isMuted);
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public getCallDuration(): number {
    if (this.callStartTime === 0) return 0;
    return Math.floor((Date.now() - this.callStartTime) / 1000);
  }

  public getActiveChannel(): Channel | null {
    if (this.currentChannel) return this.currentChannel;
    if (this.incomingQueue.length > 0) return this.incomingQueue[0].channel;
    return null;
  }

  // ==================== Message Handler ====================

  public onRTCMessage(message: Message): void {
    const content = message.content as any;
    const contentType = message.contentType;

    console.log("[RTCService] onRTCMessage:", contentType, content);

    if (!content || typeof content !== "object") return;

    const action = content.action;
    if (!action) return;

    switch (action) {
      case "call_invite":
        this.handleCallInvite(message, content);
        break;
      case "call_accept":
        this.handleCallAccept(content);
        break;
      case "call_refuse":
        this.handleCallRefuse();
        break;
      case "call_hangup":
        this.handleCallHangup();
        break;
      case "call_cancel":
        this.handleCallCancel();
        break;
      case "call_missed":
        this.handleCallMissed();
        break;
    }
  }

  private async handleCallInvite(message: Message, content: any): Promise<void> {
    if (content.caller === WKSDK.shared().connectAckInfo.uid) return;

    this.currentRoomId = content.room_id || "";
    this.incomingQueue.push({
      channel: message.channel,
      fromUID: content.caller,
    });
    this.setState(RTCCallState.Ringing);
    await this.showIncomingCallNotification(message.channel, content.caller);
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

  private handleCallAccept(content: any): void {
    console.log("[RTCService] Call accepted by remote");
  }

  private handleCallRefuse(): void {
    this.cleanup();
    this.reset();
  }

  private handleCallHangup(): void {
    this.cleanup();
    this.reset();
  }

  private handleCallCancel(): void {
    this.cleanup();
    this.reset();
  }

  private handleCallMissed(): void {
    this.cleanup();
    this.reset();
  }

  // ==================== Private Methods ====================

  private sendRTCMessage(contentType: number, content: object): void {
    if (!this.currentChannel) {
      console.warn("[RTCService] sendRTCMessage but no currentChannel.");
      return;
    }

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
    if (this.conferenceClient) {
      try {
        this.conferenceClient.leave();
      } catch (e) {
        // ignore
      }
      this.conferenceClient = null;
    }
    if (this.localStream) {
      try {
        this.localStream.close();
      } catch (e) {
        // ignore
      }
      this.localStream = null;
    }
    this.remoteStreams = [];
    this.isMuted = false;
    this.callStartTime = 0;
  }

  private reset(): void {
    this.currentChannel = null;
    this.currentRoomId = "";
    this.incomingQueue = [];
    AudioService.shared.stopRingtone();
    notificationUtil.closeAllNotifications();
    this.setState(RTCCallState.Idle);
  }

  private notifyError(message: string): void {
    console.error("[RTCService] error:", message);
    AudioService.shared.stopRingtone();
    AudioService.shared.playBusyTone();
    notificationUtil.closeAllNotifications();
  }
}
