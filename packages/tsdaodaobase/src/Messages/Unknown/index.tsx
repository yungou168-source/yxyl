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

let voicePlayer = new BenzAMRRecorder();

interface UnknownVoiceState {
    playStatus: number
}

export class UnknownCell extends MessageCell<any, UnknownVoiceState> {
    lightWavformRef!: React.RefObject<any>
    timeRef!: React.RefObject<any>
    timer?: NodeJS.Timeout

    constructor(props: any) {
        super(props)
        this.state = {
            playStatus: 0,
        }
        this.lightWavformRef = React.createRef()
        this.timeRef = React.createRef()
    }

    componentWillUnmount() {
        if (this.timer) {
            clearInterval(this.timer)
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
        return content.realContentType === voiceContentType || content.realContentType === undefined || content.realContentType === null
    }

    get contentObj() {
        const content = this.props.message.content as UnknownContent
        return (content as any).contentObj || {}
    }

    get voiceUrl() {
        return this.contentObj.url || ""
    }

    get voiceTime() {
        return this.contentObj.timeTrad || 0
    }

    get voiceWaveform() {
        const waveform = this.contentObj.waveform || ""
        if (waveform && waveform.length > 0) {
            return new Uint8Array(atob(waveform).split('').map(char => char.charCodeAt(0)));
        }
        return null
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

        if (voicePlayer.isPlaying()) {
            voicePlayer.stop();
            this.setState({
                playStatus: playStatusWaitPlay,
            })
            if (e.currentTarget.className.indexOf('voicePlaying') > -1) {
                return;
            }
        }

        voicePlayer = new BenzAMRRecorder()
        const voiceURL = WKApp.dataSource.commonDataSource.getFileURL(this.voiceUrl);

        if (message.voiceBuff) {
            voicePlayer.initWithArrayBuffer(message.voiceBuff).then(() => {
                voicePlayer.play();
            });
        } else {
            this.setState({
                playStatus: playStatusDownloading,
            })
            const p = new Promise((resolve, reject) => {
                let xhr = new XMLHttpRequest();
                xhr.open('GET', voiceURL, true);
                xhr.responseType = 'arraybuffer';
                xhr.onload = function () {
                    resolve(this.response);
                };
                xhr.onerror = function () {
                    reject(new Error('Failed to fetch ' + voiceURL));
                };
                xhr.send();
            });
            p.then((array: any) => {
                message.voiceBuff = array
                voicePlayer.initWithArrayBuffer(array).then(() => {
                    voicePlayer.play();
                });
            }).catch((err) => {
                console.error('下载语音失败:', err)
                this.setState({
                    playStatus: playStatusWaitPlay,
                })
            })
        }

        voicePlayer.onPlay(() => {
            this.setState({
                playStatus: playStatusPlaying,
            })
            this.timer = setInterval(() => {
                const progress = (voicePlayer.getCurrentPosition() / voicePlayer.getDuration()) * 100
                if (this.lightWavformRef.current) {
                    this.lightWavformRef.current.style.width = `${progress}%`
                }
                if (this.timeRef.current) {
                    this.timeRef.current.innerText = this.formatSecond(voicePlayer.getDuration() - voicePlayer.getCurrentPosition())
                }
            }, 200);
        });

        voicePlayer.onEnded(() => {
            console.log("播放结束");
            if (this.timer) {
                clearInterval(this.timer)
                this.timer = undefined
            }
            this.setState({
                playStatus: playStatusWaitPlay,
            })
            if (this.lightWavformRef.current) {
                this.lightWavformRef.current.style.width = `0%`
            }
            if (this.timeRef.current) {
                this.timeRef.current.innerText = this.formatSecond(voicePlayer.getDuration())
            }
        });
    }

    render() {
        const { message, context } = this.props
        const content = message.content as UnknownContent
        const isSend = message.send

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
                                    waveform={this.voiceWaveform ?? []}
                                    width={200}
                                    height={23}
                                />
                                <div ref={this.lightWavformRef} className="wk-message-voice-lightWavform">
                                    <WaveCanvas
                                        barColor={isSend ? "#fff" : WKApp.config.themeColor}
                                        waveform={this.voiceWaveform ?? []}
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