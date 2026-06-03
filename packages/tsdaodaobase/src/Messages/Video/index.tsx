import { MediaMessageContent, MessageContent } from "wukongimjssdk";
import React from "react";
import WKApp from "../../App";
import MessageBase from "../Base";
import { MessageCell } from "../MessageCell";
import "./index.css"
import { Toast } from "@douyinfe/semi-ui";

export class VideoContent extends MediaMessageContent {
    url!: string  // 小视频下载地址
    cover!: string // 小视频封面图片下载地址
    size: number = 0 // 小视频大小 单位byte
    width!: number // 小视频宽度
    height!: number // 小视频高度
    second!: number // 小视频秒长

    decodeJSON(content: any) {
        this.url = content["url"] || 0
        this.cover = content["cover"] || 0
        this.size = content["size"] || 0
        this.width = content["width"] || 0
        this.height = content["height"] || 0
        this.second = content["second"] || 0
    }

    encodeJSON() {
        return { "url": this.url || "", "cover": this.cover || "", "size": this.size || 0,"width":this.width||0,"height":this.height||0,"second":this.second||0 }
    }


    get conversationDigest() {
        return "[小视频]"
    }

}

interface VideoCellState {
    playProgress: number // 播放进度
    blobUrl?: string  // PC 端 blob URL
}

export class VideoCell extends MessageCell<any, VideoCellState> {

    constructor(props: any) {
        super(props)
        this.state = {
            playProgress: 0,
        }
    }

    componentDidMount() {
        // PC 端：通过 IPC 获取视频数据并转换为 blob URL
        if (window.__POWERED_ELECTRON__ && (window as any).ipc?.fetchVideoBuffer) {
            const content = this.props.message.content as VideoContent;
            if (content.url) {
                const videoSrc = WKApp.dataSource.commonDataSource.getFileURL(content.url);
                (window as any).ipc.fetchVideoBuffer(videoSrc)
                    .then((result: { data: number[]; contentType: string }) => {
                        const blob = new Blob([new Uint8Array(result.data)], { type: result.contentType || "video/mp4" });
                        const blobUrl = URL.createObjectURL(blob);
                        this.setState({ blobUrl });
                    })
                    .catch((e: any) => {
                        console.error("[VideoCell] fetchVideoBuffer failed:", e);
                    });
            }
        }
    }

    componentWillUnmount() {
        // 释放 blob URL
        if (this.state.blobUrl) {
            URL.revokeObjectURL(this.state.blobUrl);
        }
    }

    secondFormat(second: number): string {

        const minute = parseInt(`${( second / 60)}`)
        const realSecond = parseInt(`${second % 60}`)

        let minuteFormat = ""
        if (minute > 9) {
            minuteFormat = `${minute}`
        } else {
            minuteFormat = `0${minute}`
        }

        let secondFormat = ""
        if (realSecond > 9) {
            secondFormat = `${realSecond}`
        } else {
            secondFormat = `0${realSecond}`
        }

        return `${minuteFormat}:${secondFormat}`
    }

    videoScale(orgWidth: number, orgHeight: number, maxWidth = 380, maxHeight = 380) {
        let actSize = { width: orgWidth, height: orgHeight };
        if (orgWidth > orgHeight) {//横图
            if (orgWidth > maxWidth) { // 横图超过最大宽度
                let rate = maxWidth / orgWidth; // 缩放比例
                actSize.width = maxWidth;
                actSize.height = orgHeight * rate;
            }
        } else if (orgWidth < orgHeight) { //竖图
            if (orgHeight > maxHeight) {
                let rate = maxHeight / orgHeight; // 缩放比例
                actSize.width = orgWidth * rate;
                actSize.height = maxHeight;
            }
        } else if (orgWidth === orgHeight) {
            if (orgWidth > maxWidth) {
                let rate = maxWidth / orgWidth; // 缩放比例
                actSize.width = maxWidth;
                actSize.height = orgHeight * rate;
            }
        }
        return actSize;
    }
    render() {
        const { message, context } = this.props
        const { playProgress, blobUrl } = this.state
        const content = message.content as VideoContent
        const actSize = this.videoScale(content.width, content.height)

        // PC 端优先使用 blob URL，非 PC 端使用直链
        const videoSrc = blobUrl || (content.url ? WKApp.dataSource.commonDataSource.getFileURL(content.url) : "");
        const coverSrc = content.cover ? WKApp.dataSource.commonDataSource.getImageURL(content.cover) : "";

        return <MessageBase hiddeBubble={true} message={message} context={context}>

            <div className="wk-message-video" style={{ width: actSize.width, height: '100%' }}>
                <div className="wk-message-video-content">
                    <span className="wk-message-video-content-time">{this.secondFormat(content.second - playProgress)}</span>
                    <div className="wk-message-video-content-video">
                        <video poster={coverSrc} width={actSize.width} height={actSize.height} controls onTimeUpdate={(evet) => {
                            const video = evet.target as HTMLVideoElement
                            this.setState({
                                playProgress: video.currentTime,
                            })
                        }} onEnded={() => {
                            this.setState({
                                playProgress: 0,
                            })
                        }}>
                            {videoSrc ? <source src={videoSrc} type="video/mp4" /> : null}
                        </video>
                    </div>
                </div>
            </div>
        </MessageBase>
    }
}