import { Toast } from "@douyinfe/semi-ui";
import { UnknownContent } from "wukongimjssdk";
import React from "react";
import MessageBase from "../Base";
import { MessageCell } from "../MessageCell";
import WaveCanvas from "../../Components/WaveCanvas";
import classNames from "classnames";
import MessageTrail from "../Base/tail";
import WKApp from "../../App";
import "./index.css";

var BenzAMRRecorder = require('benz-amr-recorder');

const playStatusWaitPlay = 1
const playStatusPlaying = 2
const playStatusDownloading = 3
const voiceContentType = 4 // 语音消息类型
const smallVideoContentType = 5 // 小视频消息类型

interface VideoData {
    url: string;
    cover: string;
    size: number;
    width: number;
    height: number;
    second: number;
}

interface UnknownVoiceState {
    playStatus: number
    playProgress: number
}

export class UnknownCell extends MessageCell<any, UnknownVoiceState> {
    lightWavformRef!: React.RefObject<any>
    timeRef!: React.RefObject<any>
    timer?: NodeJS.Timeout

    constructor(props: any) {
        super(props)
        this.state = {
            playStatus: 0,
            playProgress: 0,
        }
        this.lightWavformRef = React.createRef()
        this.timeRef = React.createRef()
    }

    componentWillUnmount() {
        if (this.timer) {
            clearInterval(this.timer)
        }
        this.stopVoicePlayback()
        this.stopVideoPlayback()
    }

    private voicePlayer: any = null

    private getOrCreateVoicePlayer() {
        if (!this.voicePlayer) {
            this.voicePlayer = new BenzAMRRecorder()
        }
        return this.voicePlayer
    }

    private stopVoicePlayback() {
        if (this.voicePlayer && this.voicePlayer.isPlaying?.()) {
            this.voicePlayer.stop()
        }
    }

    private videoRef: React.RefObject<HTMLVideoElement | null> = React.createRef()

    private stopVideoPlayback() {
        if (this.videoRef.current) {
            this.videoRef.current.pause()
            this.videoRef.current.currentTime = 0
        }
    }

    formatSecond(s: number) {
        s = Math.ceil(s);
        let minute = Math.floor(s / 60);
        let second = Math.floor(s % 60);
        let minuteStr = minute > 9 ? `${minute}` : `0${minute}`;
        let secondStr = second > 9 ? `${second}` : `0${second}`;
        return minuteStr + ":" + secondStr
    }

    get isVoiceType() {
        const content = this.props.message.content as UnknownContent
        return content.realContentType === voiceContentType
    }

    get isVideoType() {
        const content = this.props.message.content as UnknownContent
        if (content.realContentType === smallVideoContentType) {
            return true
        }
        // 兜底：尝试从 contentObj 中解析视频数据
        const obj = (content as any).contentObj || content
        return !!(obj?.url || obj?.cover || obj?.size > 0 || obj?.width > 0 || obj?.height > 0 || obj?.second > 0)
    }

    get contentObj() {
        const content = this.props.message.content as UnknownContent
        return (content as any).contentObj || content
    }

    get voiceUrl() {
        return this.contentObj.url || ""
    }

    get voiceTime() {
        return this.contentObj.timeTrad || this.contentObj.duration || 0
    }

    get voiceWaveform(): Uint8Array | undefined {
        const waveform = this.contentObj.waveform || ""
        if (waveform && waveform.length > 0) {
            return new Uint8Array(atob(waveform).split('').map(char => char.charCodeAt(0)));
        }
        return undefined
    }

    get videoData(): VideoData | null {
        const obj = this.contentObj
        if (obj.url || obj.cover || obj.size > 0 || obj.width > 0 || obj.height > 0 || obj.second > 0) {
            return {
                url: obj.url || "",
                cover: obj.cover || "",
                size: obj.size || 0,
                width: obj.width || 0,
                height: obj.height || 0,
                second: obj.second || 0,
            }
        }
        return null
    }

    videoScale(orgWidth: number, orgHeight: number, maxWidth = 200, maxHeight = 200) {
        let actSize = { width: orgWidth, height: orgHeight };
        if (orgWidth > orgHeight) {
            if (orgWidth > maxWidth) {
                let rate = maxWidth / orgWidth;
                actSize.width = maxWidth;
                actSize.height = orgHeight * rate;
            }
        } else if (orgWidth < orgHeight) {
            if (orgHeight > maxHeight) {
                let rate = maxHeight / orgHeight;
                actSize.width = orgWidth * rate;
                actSize.height = maxHeight;
            }
        } else if (orgWidth === orgHeight) {
            if (orgWidth > maxWidth) {
                let rate = maxWidth / orgWidth;
                actSize.width = maxWidth;
                actSize.height = orgHeight * rate;
            }
        }
        return actSize;
    }

    secondFormat(second: number): string {
        const minute = parseInt(`${second / 60}`)
        const realSecond = parseInt(`${second % 60}`)
        let minuteFormat = minute > 9 ? `${minute}` : `0${minute}`
        let secondFormat = realSecond > 9 ? `${realSecond}` : `0${realSecond}`
        return `${minuteFormat}:${secondFormat}`
    }

    playVideo() {
        const videoEl = this.videoRef.current
        if (!videoEl) return
        if (videoEl.paused) {
            videoEl.play().catch((err) => {
                console.error("[UnknownCell] play video error:", err)
                Toast.error("视频播放失败")
            })
        } else {
            videoEl.pause()
        }
    }

    getPlayStatusClassname() {
        const { playStatus } = this.state
        if (playStatus === playStatusPlaying) {
            return "voicePlaying"
        }
        if (playStatus === playStatusDownloading) {
            return "voiceDownloading"
        }
        return ""
    }

    playOrPauseVoice(e: React.MouseEvent) {
        e.stopPropagation()
        const { message } = this.props
        const oldPlayer = this.voicePlayer

        if (oldPlayer?.isPlaying?.()) {
            oldPlayer.stop();
            this.setState({ playStatus: playStatusWaitPlay })
            if (e.currentTarget.className.indexOf('voicePlaying') > -1) {
                return
            }
        }

        const voiceURL = WKApp.dataSource.commonDataSource.getFileURL(this.voiceUrl)

        const initAndPlay = (arrayBuffer: ArrayBuffer) => {
            const isDetached = (arr: ArrayBuffer) => {
                try {
                    new Uint8Array(arr)
                    return false
                } catch {
                    return true
                }
            }

            if (isDetached(arrayBuffer)) {
                Toast.error('语音文件已过期，请重新下载')
                this.setState({ playStatus: playStatusWaitPlay })
                if (message.voiceBuff === arrayBuffer) {
                    message.voiceBuff = undefined
                }
                return
            }

            const newPlayer = new BenzAMRRecorder()
            this.voicePlayer = newPlayer

            newPlayer.onPlay?.(() => {
                this.setState({ playStatus: playStatusPlaying })
                this.timer = setInterval(() => {
                    const currentPlayer = this.voicePlayer
                    if (!currentPlayer) return
                    const progress = (currentPlayer.getCurrentPosition() / currentPlayer.getDuration()) * 100
                    if (this.lightWavformRef.current) {
                        this.lightWavformRef.current.style.width = `${progress}%`
                    }
                    if (this.timeRef.current) {
                        this.timeRef.current.innerText = this.formatSecond(currentPlayer.getDuration() - currentPlayer.getCurrentPosition())
                    }
                }, 200)
            })

            newPlayer.onEnded?.(() => {
                if (this.timer) {
                    clearInterval(this.timer)
                    this.timer = undefined
                }
                this.setState({ playStatus: playStatusWaitPlay })
                if (this.lightWavformRef.current) {
                    this.lightWavformRef.current.style.width = `0%`
                }
                if (this.timeRef.current) {
                    this.timeRef.current.innerText = this.formatSecond(this.voiceTime)
                }
            })

            newPlayer.initWithArrayBuffer(arrayBuffer).then(() => {
                newPlayer.play()
            }).catch((err: any) => {
                console.error('[UnknownCell] initWithArrayBuffer error:', err)
                Toast.error('语音播放失败')
                this.setState({ playStatus: playStatusWaitPlay })
            })
        }

        if (message.voiceBuff) {
            initAndPlay(message.voiceBuff)
        } else {
            this.setState({ playStatus: playStatusDownloading })
            const p = new Promise<ArrayBuffer>((resolve, reject) => {
                let xhr = new XMLHttpRequest()
                xhr.open('GET', voiceURL, true)
                xhr.responseType = 'arraybuffer'
                xhr.onload = function () {
                    resolve(this.response)
                }
                xhr.onerror = function () {
                    reject(new Error('Failed to fetch ' + voiceURL))
                }
                xhr.send()
            })
            p.then((array) => {
                message.voiceBuff = array
                initAndPlay(array)
            }).catch((err) => {
                console.error('下载语音失败:', err)
                Toast.error('下载语音失败，请检查网络')
                this.setState({ playStatus: playStatusWaitPlay })
            })
        }
    }

    render() {
        const { message, context } = this.props
        const content = message.content as UnknownContent
        const isSend = message.send

        // 如果是视频类型，渲染视频样式
        if (this.isVideoType) {
            const videoData = this.videoData
            if (!videoData) {
                return (
                    <MessageBase context={context} message={message}>
                        [此消息不支持查看，请至手机端查看详情({content.realContentType})]
                    </MessageBase>
                )
            }
            const actSize = this.videoScale(videoData.width, videoData.height)
            const videoSrc = videoData.url ? WKApp.dataSource.commonDataSource.getFileURL(videoData.url) : ""
            const coverSrc = videoData.cover ? WKApp.dataSource.commonDataSource.getImageURL(videoData.cover) : ""

            return (
                <MessageBase hiddeBubble={true} context={context} message={message}>
                    <div className="wk-message-video" style={{ width: actSize.width, height: '100%' }}>
                        <div className="wk-message-video-content">
                            <span className="wk-message-video-content-time">{this.secondFormat(videoData.second)}</span>
                            <div className="wk-message-video-content-video" onClick={() => this.playVideo()}>
                                <video
                                    ref={this.videoRef as any}
                                    poster={coverSrc}
                                    width={actSize.width}
                                    height={actSize.height}
                                    onTimeUpdate={(evet) => {
                                        const video = evet.target as HTMLVideoElement
                                        this.setState({ playProgress: video.currentTime })
                                    }}
                                    onEnded={() => {
                                        this.setState({ playProgress: 0 })
                                    }}
                                >
                                    {videoSrc ? <source src={videoSrc} type="video/mp4" /> : null}
                                </video>
                            </div>
                        </div>
                    </div>
                </MessageBase>
            )
        }

        // 如果是语音类型，渲染语音条样式
        if (this.isVoiceType) {
            return (
                <MessageBase context={context} message={message}>
                    <div className="wk-message-voice wk-message-voice-unknown">
                        <div
                            className={classNames("voicePlay", this.getPlayStatusClassname())}
                            onClick={(e) => this.playOrPauseVoice(e)}
                        >
                            <i className="icon-play"></i>
                            <i className="icon-pause"></i>
                        </div>
                        <div className="wk-message-voice-info">
                            <div className="wk-message-voice-waveform">
                                <WaveCanvas
                                    barColor={isSend ? "rgb(255, 255, 255,0.5)" : "rgb(0, 0, 0,0.2)"}
                                    waveform={this.voiceWaveform || new Uint8Array(0)}
                                    width={200}
                                    height={23}
                                />
                                <div ref={this.lightWavformRef} className="wk-message-voice-lightWavform">
                                    <WaveCanvas
                                        barColor={isSend ? "#fff" : WKApp.config.themeColor}
                                        waveform={this.voiceWaveform || new Uint8Array(0)}
                                        width={200}
                                        height={23}
                                    />
                                </div>
                            </div>
                            <div className="wk-message-voice-info-status">
                                <div className="wk-message-voice-info-time" ref={this.timeRef}>
                                    {this.formatSecond(this.voiceTime)}
                                </div>
                                <div className="wk-message-voice-info-tail">
                                    <MessageTrail message={message} />
                                </div>
                            </div>
                        </div>
                    </div>
                </MessageBase>
            )
        }

        // 非语音类型，显示原始文案
        return (
            <MessageBase context={context} message={message}>
                [此消息不支持查看，请至手机端查看详情({content.realContentType})]
            </MessageBase>
        )
    }
}