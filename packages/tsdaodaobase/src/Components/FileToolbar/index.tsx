import { ConversationContext } from "@tsdaodao/base";
import React from "react";
import { Component, ReactNode } from "react";
import { FileContent } from "../../Messages/File";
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
    $fileInput: any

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

    onFileClick = (event: any) => {
        event.stopPropagation()
        event.target.value = ''
    }

    onFileChange = () => {
        const file = this.$fileInput.files[0]
        if (file) {
            this.sendFile(file)
        }
    }

    showVideo(file: File) {
        const self = this
        const video = document.createElement("video")
        video.preload = "metadata"
        video.src = URL.createObjectURL(file)

        video.onloadedmetadata = () => {
            URL.revokeObjectURL(video.src)
            self.generateVideoCover(video.src, (coverUrl: string) => {
                self.sendVideo(file, video.src, video.duration, video.videoWidth, video.videoHeight, coverUrl)
            })
        }

        video.onerror = () => {
            URL.revokeObjectURL(video.src)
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
            canvas.width = video.videoWidth || 320
            canvas.height = video.videoHeight || 240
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
        conversationContext.sendMessage(content)
        this.setState({ showMenu: false })
    }

    sendFile(file: File) {
        const { conversationContext } = this.props
        const content = new FileContent(file)
        conversationContext.sendMessage(content)
        this.setState({ showMenu: false })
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
                                    <path d="M853.333 512a341.333 341.333 0 1 1-682.666 0 341.333 341.333 0 0 1 682.666 0z" fill="none" stroke="#546E7A" stroke-width="42.667"/>
                                    <path d="M469.333 392.96L640 512l-170.667 119.04V392.96z" fill="#546E7A"/>
                                </svg>
                            </div>
                            <div className="wk-filetoolbar-menu-item-text">
                                <div className="wk-filetoolbar-menu-item-title">发送视频</div>
                                <div className="wk-filetoolbar-menu-item-desc">选择本地视频发送</div>
                            </div>
                        </div>
                        <div
                            className="wk-filetoolbar-menu-item"
                            onClick={() => {
                                this.$fileInput.click()
                            }}
                        >
                            <div className="wk-filetoolbar-menu-item-icon">
                                <svg viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M256 128h364.8l179.2 179.2v588.8a42.667 42.667 0 0 1-42.667 42.667H298.667a42.667 42.667 0 0 1-42.667-42.667V170.667A42.667 42.667 0 0 1 256 128z" fill="#E8EAF0"/>
                                    <path d="M256 128h364.8l179.2 179.2v588.8a42.667 42.667 0 0 1-42.667 42.667H298.667a42.667 42.667 0 0 1-42.667-42.667V170.667A42.667 42.667 0 0 1 256 128z" fill="none" stroke="#90A4AE" stroke-width="21.333"/>
                                    <path d="M620.8 128v170.667h170.667" fill="#CFD8DC"/>
                                    <path d="M640 405.333h85.333M640 512h128M640 618.667h42.667M640 725.333h64" stroke="#90A4AE" stroke-width="21.333" stroke-linecap="round"/>
                                </svg>
                            </div>
                            <div className="wk-filetoolbar-menu-item-text">
                                <div className="wk-filetoolbar-menu-item-title">发送文件</div>
                                <div className="wk-filetoolbar-menu-item-desc">选择本地文件发送</div>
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
                <input
                    onClick={this.onFileClick}
                    onChange={this.onFileChange}
                    ref={(ref) => { this.$fileInput = ref }}
                    type="file"
                    multiple={false}
                    accept="*"
                    style={{ display: "none" }}
                />
            </div>
        )
    }
}
