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
                        <svg viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg">
                            <path d="M576 384l-64-64-160 160a42.667 42.667 0 0 1-60.331 0l-96-96a42.667 42.667 0 1 1 60.331-60.331L288 396.669V192a42.667 42.667 0 1 1 85.333 0v204.669L469.333 300.8a42.667 42.667 0 1 1 60.331 60.331L384 506.669l160-160z" />
                            <path d="M469.333 640l-64 64-160-160a42.667 42.667 0 0 1 0-60.331l96-96a42.667 42.667 0 1 1 60.331 60.331L384 508.669V304a42.667 42.667 0 1 0-85.333 0v204.669l-96-96a42.667 42.667 0 1 1 60.331-60.331l160 160z" />
                            <path d="M725.333 298.667a42.667 42.667 0 0 1 0 60.331L613.333 471.04V704a42.667 42.667 0 1 1-85.333 0V471.04l-112-112.042a42.667 42.667 0 1 1 60.331-60.331l149.333 149.333a42.667 42.667 0 0 1 0 60.331l-149.333 149.333a42.667 42.667 0 0 1-60.331-60.331L528 448l-21.333 21.333V704a42.667 42.667 0 1 0 85.333 0V469.333l128 128a42.667 42.667 0 0 0 60.331-60.331L640 396.669l85.333-85.335a42.667 42.667 0 0 1 0-60.331 42.667 42.667 0 0 1 0 47.664z" />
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
                                <svg viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M768.512 325.12c-2.048 0-4.096 0-6.144 0-17.408-0.512-33.28-8.704-44.544-21.504-11.264-12.8-16.896-29.696-15.872-47.616 0-2.048 0.512-4.096 0.512-6.144-1.024-17.92 4.608-34.816 15.872-47.616 11.264-12.8 27.136-20.48 44.544-21.504 17.92 1.024 34.304 8.704 45.568 21.504 11.264 12.8 16.896 29.696 15.872 47.616 0 2.048-0.512 4.096-0.512 6.144 1.024 17.92-4.608 34.816-15.872 47.616-11.264 12.8-27.136 20.48-44.544 21.504z" />
                                    <path d="M1012.544 768-87.040512 768c-8.192 0-16.896-1.024-25.088-3.072C922.112 756.224 952.832 512 952.832 512s30.72-244.224 65.664-252.928C1032.448 254.464 1074.24 256 1074.24 256L1012.544 768z" />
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
                                    <path d="M917.504 512c0-17.92-10.24-34.304-26.112-41.984-5.12-2.56-10.752-4.096-16.896-4.608V158.208l-120.832 120.832C739.84 293.376 723.456 298.496 706.56 298.496H348.16c-35.84 0-64.512 28.672-64.512 64v336.384c0 35.328 28.672 64 64.512 64h358.4c35.84 0 64.512-28.672 64.512-64V557.568c5.632 0.512 11.264 2.048 16.896 4.608 15.872 7.68 26.112 24.064 26.112 41.984s-10.24 34.304-26.112 41.984c-5.632 2.56-11.264 4.096-16.896 4.608v97.792c0 52.224-42.24 94.464-94.464 94.464H348.16c-52.224 0-94.464-42.24-94.464-94.464V557.568c-5.632-0.512-11.264-2.048-16.896-4.608-15.872-7.68-26.112-24.064-26.112-41.984s10.24-34.304 26.112-41.984c5.632-2.56 11.264-4.096 16.896-4.608v-97.792c0-52.224 42.24-94.464 94.464-94.464h358.4c52.224 0 94.464 42.24 94.464 94.464v97.792c5.632 0.512 11.264 2.048 16.896 4.608 15.872 7.68 26.112 24.064 26.112 41.984z" />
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
