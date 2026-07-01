import { ConversationContext, FileHelper, WKApp } from "@tsdaodao/base";
import React from "react";
import { Component, ReactNode } from "react";
import { VideoContent } from "../../Messages/Video";
import "./index.css"

interface VideoToolbarProps {
    conversationContext: ConversationContext
    icon: string
}

interface VideoToolbarState {
    showDialog: boolean
    file?: File
    videoUrl?: string
    coverUrl?: string
    duration: number
    width: number
    height: number
    canSend: boolean
}

export default class VideoToolbar extends Component<VideoToolbarProps, VideoToolbarState> {
    private previewObjectUrl?: string
    constructor(props: any) {
        super(props)
        this.state = {
            showDialog: false,
            duration: 0,
            width: 0,
            height: 0,
            canSend: false,
        }
    }

    $fileInput: any

    onFileClick = (event: any) => {
        event.target.value = ''
    }

    onFileChange = () => {
        const file = this.$fileInput.files[0]
        if (file) {
            this.showVideo(file)
        }
    }

    chooseFile = () => {
        this.$fileInput.click()
    }

    showVideo(file: File) {
        const self = this
        const video = document.createElement("video")
        video.preload = "metadata"
        const metadataUrl = URL.createObjectURL(file)
        video.src = metadataUrl

        video.onloadedmetadata = () => {
            URL.revokeObjectURL(metadataUrl)
            if (self.previewObjectUrl) {
                URL.revokeObjectURL(self.previewObjectUrl)
            }
            self.previewObjectUrl = URL.createObjectURL(file)
            self.setState({
                file: file,
                videoUrl: self.previewObjectUrl,
                duration: video.duration,
                width: video.videoWidth,
                height: video.videoHeight,
                showDialog: true,
                canSend: true,
            })
        }

        video.onerror = () => {
            URL.revokeObjectURL(metadataUrl)
            console.error("Failed to load video metadata")
        }
    }

    generateCover(): Promise<string> {
        return new Promise((resolve) => {
            const { videoUrl } = this.state
            if (!videoUrl) {
                resolve("")
                return
            }
            const video = document.createElement("video")
            video.preload = "metadata"
            video.src = videoUrl
            video.currentTime = 0.1

            video.onloadeddata = () => {
                const canvas = document.createElement("canvas")
                canvas.width = video.videoWidth
                canvas.height = video.videoHeight
                const ctx = canvas.getContext("2d")
                if (ctx) {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
                    resolve(canvas.toDataURL("image/jpeg", 0.8))
                } else {
                    resolve("")
                }
            }

            video.onerror = () => {
                resolve("")
            }
        })
    }

    onSend = async () => {
        const { conversationContext } = this.props
        const { file, videoUrl, duration, width, height } = this.state

        if (!file || !videoUrl) return

        this.setState({ canSend: false })

        const content = new VideoContent()
        content.file = file
        content.second = Math.round(duration)
        content.width = width
        content.height = height
        content.size = file.size
        content.extension = this.getFileExtension(file)

        const coverDataUrl = await this.generateCover()
        content.cover = coverDataUrl

        void conversationContext.sendMessage(content).catch((err) => {
            console.error("[VideoToolbar] send video failed", err)
        })
        if (this.previewObjectUrl) {
            URL.revokeObjectURL(this.previewObjectUrl)
            this.previewObjectUrl = undefined
        }

        this.setState({
            showDialog: false,
            file: undefined,
            videoUrl: undefined,
            coverUrl: undefined,
            canSend: true,
        })
    }

    getFileExtension(file: File) {
        const matched = file.name.match(/\.[^./\\]+$/)
        if (matched) {
            return matched[0].toLowerCase()
        }
        if (file.type === "video/quicktime") return ".mov"
        if (file.type === "video/webm") return ".webm"
        if (file.type === "video/ogg") return ".ogv"
        return ".mp4"
    }

    getFileSizeFormat(size: number) {
        return FileHelper.getFileSizeFormat(size)
    }

    secondFormat(second: number): string {
        const minute = parseInt(`${second / 60}`)
        const realSecond = parseInt(`${second % 60}`)
        const minuteFormat = minute > 9 ? `${minute}` : `0${minute}`
        const secondFormat = realSecond > 9 ? `${realSecond}` : `0${realSecond}`
        return `${minuteFormat}:${secondFormat}`
    }

    render(): ReactNode {
        const { icon } = this.props
        const { showDialog, canSend, file, videoUrl, coverUrl, duration, width, height } = this.state
        return (
            <div className="wk-videotoolbar">
                <div className="wk-videotoolbar-content" onClick={() => this.chooseFile()}>
                    <div className="wk-videotoolbar-content-icon">
                        <img src={icon} alt="video" />
                        <input
                            onClick={this.onFileClick}
                            onChange={this.onFileChange}
                            ref={(ref) => { this.$fileInput = ref }}
                            type="file"
                            multiple={false}
                            accept="video/*"
                            style={{ display: "none" }}
                        />
                    </div>
                </div>
                {showDialog ? (
                    <VideoDialog
                        onSend={this.onSend}
                        canSend={canSend}
                        file={file}
                        videoUrl={videoUrl}
                        coverUrl={coverUrl}
                        duration={duration}
                        width={width}
                        height={height}
                        getFileSizeFormat={this.getFileSizeFormat.bind(this)}
                        secondFormat={this.secondFormat.bind(this)}
                        onClose={() => {
                            this.setState({ showDialog: false })
                        }}
                    />
                ) : null}
            </div>
        )
    }
}

interface VideoDialogProps {
    onClose: () => void
    onSend: () => void
    canSend: boolean
    file?: File
    videoUrl?: string
    coverUrl?: string
    duration: number
    width: number
    height: number
    getFileSizeFormat: (size: number) => string
    secondFormat: (second: number) => string
}

class VideoDialog extends Component<VideoDialogProps> {
    render() {
        const { onClose, onSend, canSend, file, videoUrl, duration, width, height, getFileSizeFormat, secondFormat } = this.props
        return (
            <div className="wk-videodialog">
                <div className="wk-videodialog-mask" onClick={onClose} />
                <div className="wk-videodialog-content">
                    <div className="wk-videodialog-content-close" onClick={onClose}>
                        <svg viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg">
                            <path d="M568.92178541 508.23169412l299.36805789-299.42461715a39.13899415 39.13899415 0 0 0 0-55.1452591L866.64962537 152.02159989a39.13899415 39.13899415 0 0 0-55.08869988 0L512.19286756 451.84213173 212.76825042 151.90848141a39.13899415 39.13899415 0 0 0-55.0886999 0L155.98277331 153.54869938a38.46028327 38.46028327 0 0 0 0 55.08869987L455.46394971 508.23169412 156.03933259 807.71287052a39.13899415 39.13899415 0 0 0 0 55.08869986l1.64021795 1.6967772a39.13899415 39.13899415 0 0 0 55.08869988 0l299.42461714-299.48117638 299.36805793 299.42461714a39.13899415 39.13899415 0 0 0 55.08869984 0l1.6967772-1.64021796a39.13899415 39.13899415 0 0 0 0-55.08869987L568.86522614 508.17513487z" />
                        </svg>
                    </div>
                    <div className="wk-videodialog-content-title">发送视频</div>
                    <div className="wk-videodialog-content-body">
                        <div className="wk-videodialog-content-preview">
                            <div className="wk-videodialog-content-preview-video">
                                {videoUrl && (
                                    <video
                                        src={videoUrl}
                                        controls
                                        style={{ maxWidth: "320px", maxHeight: "240px", borderRadius: "8px" }}
                                    />
                                )}
                            </div>
                            <div className="wk-videodialog-content-info">
                                <div className="wk-videodialog-content-info-item">
                                    <span className="wk-videodialog-content-info-label">时长</span>
                                    <span className="wk-videodialog-content-info-value">{secondFormat(Math.round(duration))}</span>
                                </div>
                                <div className="wk-videodialog-content-info-item">
                                    <span className="wk-videodialog-content-info-label">尺寸</span>
                                    <span className="wk-videodialog-content-info-value">{width} x {height}</span>
                                </div>
                                <div className="wk-videodialog-content-info-item">
                                    <span className="wk-videodialog-content-info-label">大小</span>
                                    <span className="wk-videodialog-content-info-value">{getFileSizeFormat(file?.size || 0)}</span>
                                </div>
                            </div>
                        </div>
                        <div className="wk-videodialog-footer">
                            <button onClick={onClose}>取消</button>
                            <button
                                onClick={onSend}
                                className="wk-videodialog-footer-okbtn"
                                disabled={!canSend}
                                style={{ backgroundColor: canSend ? WKApp.config.themeColor : "gray" }}
                            >
                                发送
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        )
    }
}
