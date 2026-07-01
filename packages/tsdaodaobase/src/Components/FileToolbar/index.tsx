import { ConversationContext } from "@tsdaodao/base";
import React from "react";
import { Component, ReactNode } from "react";
import { VideoContent } from "../../Messages/Video";
import "./index.css"

interface FileToolbarProps {
    conversationContext: ConversationContext
}

interface FileToolbarState {
    showMenu: boolean
}

export default class FileToolbar extends Component<FileToolbarProps, FileToolbarState> {
    constructor(props: any) {
        super(props)
        this.state = {
            showMenu: false,
        }
    }

    $videoInput: any

    componentDidMount() {
        document.addEventListener("click", this.handleDocumentClick.bind(this))
    }

    componentWillUnmount() {
        document.removeEventListener("click", this.handleDocumentClick.bind(this))
    }

    handleDocumentClick(e: MouseEvent) {
        const target = e.target as HTMLElement
        if (!target.closest(".wk-filetoolbar")) {
            this.setState({ showMenu: false })
        }
    }

    onVideoFileClick = (event: any) => {
        event.stopPropagation()
        event.target.value = ''
    }

    onVideoFileChange = () => {
        const file = this.$videoInput.files[0]
        if (file) {
            this.showVideo(file)
        }
    }

    showVideo(file: File) {
        const self = this
        const video = document.createElement("video")
        video.preload = "metadata"
        const videoUrl = URL.createObjectURL(file)
        video.src = videoUrl

        video.onloadedmetadata = () => {
            self.generateVideoCover(videoUrl, (coverUrl: string) => {
                self.sendVideo(file, videoUrl, video.duration, video.videoWidth, video.videoHeight, coverUrl)
                URL.revokeObjectURL(videoUrl)
            })
        }

        video.onerror = () => {
            URL.revokeObjectURL(videoUrl)
            console.error("Failed to load video metadata")
        }
    }

    generateVideoCover(videoSrc: string, callback: (coverUrl: string) => void) {
        const video = document.createElement("video")
        video.preload = "metadata"
        video.src = videoSrc
        video.currentTime = 0.1

        video.onloadeddata = () => {
            const canvas = document.createElement("canvas")
            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
            const ctx = canvas.getContext("2d")
            if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
                callback(canvas.toDataURL("image/jpeg", 0.8))
            } else {
                callback("")
            }
        }

        video.onerror = () => {
            callback("")
        }
    }

    sendVideo(file: File, videoUrl: string, duration: number, width: number, height: number, coverUrl: string) {
        const { conversationContext } = this.props
        const content = new VideoContent()
        content.file = file
        content.second = Math.round(duration)
        content.width = width
        content.height = height
        content.size = file.size
        content.cover = coverUrl
        content.extension = this.getFileExtension(file)
        void conversationContext.sendMessage(content).catch((err) => {
            console.error("[FileToolbar] send video failed", err)
        })
        this.setState({ showMenu: false })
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

    toggleMenu = (e: React.MouseEvent) => {
        e.stopPropagation()
        this.setState({ showMenu: !this.state.showMenu })
    }

    render(): ReactNode {
        const { showMenu } = this.state
        return (
            <div className="wk-filetoolbar">
                <div className="wk-filetoolbar-content" onClick={this.toggleMenu}>
                    <div className="wk-filetoolbar-content-icon">
                        <svg viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" fill="#546E7A">
                            <path d="M725.333 213.333a42.667 42.667 0 0 1 0 60.331l-106.667 106.667V704a42.667 42.667 0 1 1-85.333 0V380.331L426.667 490.667a42.667 42.667 0 1 1-60.331-60.331l149.333-149.333a42.667 42.667 0 0 1 60.331 0l149.333 149.333a42.667 42.667 0 0 1-60.331 60.331L565.333 390.331v323.338a42.667 42.667 0 1 0 85.333 0V380.331L746.667 276.8a42.667 42.667 0 0 1 60.331 60.331L640 504.331l85.333-85.333a42.667 42.667 0 0 1 0-60.331 42.667 42.667 0 0 1 0-145.334z"/>
                        </svg>
                    </div>
                </div>
                {showMenu && (
                    <div className="wk-filetoolbar-menu">
                        <div
                            className="wk-filetoolbar-menu-item"
                            onClick={() => {
                                this.$videoInput.click()
                            }}
                        >
                            <div className="wk-filetoolbar-menu-item-icon">
                                <svg viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" fill="#546E7A">
                                    <path d="M853.333 512a341.333 341.333 0 1 1-682.666 0 341.333 341.333 0 0 1 682.666 0z" fill="none" stroke="#546E7A" strokeWidth="42.667"/>
                                    <path d="M469.333 392.96L640 512l-170.667 119.04V392.96z" fill="#546E7A"/>
                                </svg>
                            </div>
                            <div className="wk-filetoolbar-menu-item-text">
                                <div className="wk-filetoolbar-menu-item-title">发送视频</div>
                                <div className="wk-filetoolbar-menu-item-desc">选择本地视频发送</div>
                            </div>
                        </div>
                    </div>
                )}
                <input
                    onClick={this.onVideoFileClick}
                    onChange={this.onVideoFileChange}
                    ref={(ref) => { this.$videoInput = ref }}
                    type="file"
                    multiple={false}
                    accept="video/*"
                    style={{ display: "none" }}
                />
            </div>
        )
    }
}
