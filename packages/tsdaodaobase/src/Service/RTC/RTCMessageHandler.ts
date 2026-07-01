import { Message } from "wukongimjssdk";
import { RTCService } from "./RTCService";
import { MessageContentTypeConst } from "../../Service/Const";

/**
 * RTCMessageHandler — registers with WKSDK chatManager message listener
 * and forwards RTC-related messages to RTCService.
 */
export class RTCMessageHandler {
  private constructor() {}

  public static shared = new RTCMessageHandler();

  private static readonly HANDLED_CONTENT_TYPES = new Set<number>([
    MessageContentTypeConst.rtcReceived,
    MessageContentTypeConst.rtcAccept,
    MessageContentTypeConst.rtcRefuse,
    MessageContentTypeConst.rtcHangup,
    MessageContentTypeConst.rtcCancel,
    MessageContentTypeConst.rtcMissed,
    MessageContentTypeConst.rtcData,
    MessageContentTypeConst.rtcResult,
    MessageContentTypeConst.rtcSwitchToVideo,
    MessageContentTypeConst.rtcSwitchToVideoReply,
    MessageContentTypeConst.rtcSwitchToAudio,
  ]);

  public register(): void {
    const WKSDK = (global as any).WKSDK;
    if (!WKSDK) {
      console.warn("[RTCMessageHandler] WKSDK not found on global.");
      return;
    }
    const chatManager = WKSDK.shared().chatManager;
    if (!chatManager) {
      console.warn("[RTCMessageHandler] chatManager not found.");
      return;
    }
    chatManager.addMessageListener(this.handleMessage.bind(this));
    console.log("[RTCMessageHandler] registered to WKSDK chatManager.");
  }

  private handleMessage(message: Message): void {
    if (!RTCMessageHandler.HANDLED_CONTENT_TYPES.has(message.contentType)) {
      return;
    }
    console.log("[RTCMessageHandler] forwarding message:", message.contentType);
    RTCService.shared.onRTCMessage(message);
  }
}
