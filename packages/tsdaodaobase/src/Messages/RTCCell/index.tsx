import React from "react";
import { MessageCell } from "../MessageCell";
import { MessageContentTypeConst } from "../../Service/Const";
import "./index.css";

export class RTCCell extends MessageCell {
  render() {
    const { message } = this.props;
    const displayText = this.getDisplayText(message.contentType);
    if (!displayText) return <></>;
    return <div className="wk-message-rtc">{displayText}</div>;
  }

  private getDisplayText(contentType: number): string | null {
    switch (contentType) {
      case MessageContentTypeConst.rtcResult:
        return "通话结束";
      case MessageContentTypeConst.rtcReceived:
        return "发起语音通话";
      case MessageContentTypeConst.rtcAccept:
        return null; // do not display
      case MessageContentTypeConst.rtcRefuse:
        return "对方拒绝了通话";
      case MessageContentTypeConst.rtcCancel:
        return "对方取消了通话";
      case MessageContentTypeConst.rtcMissed:
        return "未接来电";
      case MessageContentTypeConst.rtcHangup:
        return "通话结束";
      case MessageContentTypeConst.rtcSwitchToVideo:
        return "切换到视频通话";
      default:
        return null;
    }
  }
}
