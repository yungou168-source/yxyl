import { MediaMessageContent } from "wukongimjssdk"
import React from "react"
import WKApp from "../../App"
import { MessageContentTypeConst } from "../../Service/Const"
import MessageBase from "../Base"
import { MessageCell } from "../MessageCell"
import FileHelper from "../../Utils/filehelper"
import { Toast } from "@douyinfe/semi-ui"
import "./index.css"

export class FileContent extends MediaMessageContent {
    name!: string      // 文件名
    size!: number      // 文件大小（字节）
    url!: string       // 文件下载地址

    constructor(file?: File, remoteUrl?: string) {
        super()
        this.file = file
        this.name = file?.name || ""
        this.size = file?.size || 0
        this.remoteUrl = remoteUrl || ""
    }

    decodeJSON(content: any) {
        this.name = content["name"] || ""
        this.size = content["size"] || 0
        this.url = content["url"] || ""
        this.remoteUrl = this.url
    }

    encodeJSON() {
        return {
            "name": this.name || "",
            "size": this.size || 0,
            "url": this.remoteUrl || ""
        }
    }

    get contentType() {
        return MessageContentTypeConst.file
    }

    get conversationDigest() {
        return "[文件]"
    }
}

interface FileCellState {
    downloadProgress: number
}

export class FileCell extends MessageCell<any, FileCellState> {
    constructor(props: any) {
        super(props)
        this.state = {
            downloadProgress: 0,
        }
    }

    getFileIconInfo() {
        const content = this.props.message.content as FileContent
        return FileHelper.getFileIconInfo(content.name)
    }

    getFileSizeFormat(size: number) {
        return FileHelper.getFileSizeFormat(size)
    }

    handleDownload() {
        const content = this.props.message.content as FileContent
        if (!content.url || content.url === "") {
            Toast.error("文件下载地址为空，无法下载");
            return;
        }
        try {
            const downloadURL = WKApp.dataSource.commonDataSource.getFileURL(content.url)
            const a = document.createElement("a")
            a.href = downloadURL
            a.download = content.name
            document.body.appendChild(a)
            a.click()
            document.body.removeChild(a)
        } catch (err) {
            console.error('下载文件失败', err);
            Toast.error("下载文件失败，请检查网络");
        }
    }

    render() {
        const content = this.props.message.content as FileContent
        const fileIconInfo = this.getFileIconInfo()

        return (
            <MessageBase context={this.props.context} message={this.props.message}>
                <div className="wk-message-file" onClick={() => this.handleDownload()}>
                    <div className="wk-message-file-icon" style={{ backgroundColor: fileIconInfo?.color }}>
                        <img
                            alt=""
                            className="wk-message-file-thumbnail"
                            src={fileIconInfo?.icon}
                        />
                    </div>
                    <div className="wk-message-file-info">
                        <div className="wk-message-file-name">{content.name}</div>
                        <div className="wk-message-file-size">{this.getFileSizeFormat(content.size)}</div>
                    </div>
                    <div className="wk-message-file-download">
                        <svg viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg">
                            <path d="M509.75 711.931V314.608a42.667 42.667 0 0 0-85.333 0v397.323H256a42.667 42.667 0 1 0 0 85.333h512a42.667 42.667 0 1 0 0-85.333H509.75z" p-id="2257"></path>
                            <path d="M512 768a42.667 42.667 0 0 0 42.667-42.667v-256l119.467 119.467a42.667 42.667 0 1 0 60.331-60.331l-213.333-213.333a42.667 42.667 0 0 0-60.331 0L341.333 528.469a42.667 42.667 0 1 0 60.331 60.331L512 469.333v256A42.667 42.667 0 0 0 512 768z" p-id="2258"></path>
                        </svg>
                    </div>
                </div>
            </MessageBase>
        )
    }
}
