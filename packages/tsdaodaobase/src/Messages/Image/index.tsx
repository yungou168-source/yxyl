import { MediaMessageContent } from "wukongimjssdk"
import React from "react"
import WKApp from "../../App"
import { MessageContentTypeConst } from "../../Service/Const"
import MessageBase from "../Base"
import { MessageCell } from "../MessageCell"
import Viewer from 'react-viewer';


export class ImageContent extends MediaMessageContent {
    width!: number
    height!: number
    url!: string
    imgData?: string
    constructor(file?: File, imgData?: string, width?: number, height?: number) {
        super()
        this.file = file
        this.imgData = imgData
        this.width = width || 0
        this.height = height || 0
        this.extension = ImageContent.fileExtension(file)
    }
    private static fileExtension(file?: File) {
        const name = file?.name || ""
        const matched = name.match(/\.[^./\\]+$/)
        if (matched) {
            return matched[0].toLowerCase()
        }
        const type = file?.type || ""
        if (type === "image/jpeg") return ".jpg"
        if (type === "image/png") return ".png"
        if (type === "image/gif") return ".gif"
        if (type === "image/webp") return ".webp"
        return ".png"
    }
    decodeJSON(content: any) {
        this.width = content["width"] || 0
        this.height = content["height"] || 0
        this.url = content["url"] || ''
        this.remoteUrl = this.url
    }
    encodeJSON() {
        return { "width": this.width || 0, "height": this.height || 0, "url": this.remoteUrl || "" }
    }
    get contentType() {
        return MessageContentTypeConst.image
    }
    get conversationDigest() {
        return "[图片]"
    }
}


interface ImageCellState {
    showPreview: boolean
    loaded: boolean
}

export class ImageCell extends MessageCell<any, ImageCellState> {

    private _observer: IntersectionObserver | null = null;
    private _imgRef: HTMLImageElement | null = null;
    private _observerCallback: IntersectionObserverCallback = (entries) => {
        for (const entry of entries) {
            if (entry.isIntersecting && !this.state.loaded) {
                this.setState({ loaded: true });
                this.disconnectObserver();
            }
        }
    };

    constructor(props: any) {
        super(props)
        this.state = {
            showPreview: false,
            loaded: false,
        }
    }

    componentDidMount() {
        this.setupObserver();
    }

    componentWillUnmount() {
        this.disconnectObserver();
    }

    private disconnectObserver() {
        if (this._observer) {
            this._observer.disconnect();
            this._observer = null;
        }
    }

    private setupObserver() {
        this.disconnectObserver();
        if (typeof IntersectionObserver === "undefined") {
            // 不支持 IntersectionObserver，直接加载
            this.setState({ loaded: true });
            return;
        }
        this._observer = new IntersectionObserver(this._observerCallback, {
            root: null,
            rootMargin: "200px 0px",
            threshold: 0.01,
        });
        if (this._imgRef) {
            this._observer.observe(this._imgRef);
        }
    }

    setImageRef = (el: HTMLImageElement | null) => {
        if (el !== this._imgRef) {
            this._imgRef = el;
            if (this.state.loaded) return;
            this.setupObserver();
        }
    };

    imageScale(orgWidth: number, orgHeight: number, maxWidth = 250, maxHeight = 250) {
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

    getImageSrc(content: ImageContent) {
        if (content.url && content.url !== "") { // 等待发送的消息
            let downloadURL = WKApp.dataSource.commonDataSource.getImageURL(content.url, { width: content.width, height: content.height })
            if (downloadURL.indexOf("?") != -1) {
                downloadURL += "&filename=image.png"
            } else {
                downloadURL += "?filename=image.png"
            }
            return downloadURL
        }
        if (content.imgData) {
            return content.imgData
        }
        return null
    }

    getImageElement() {
        const { message } = this.props
        const content = message.content as ImageContent
        const { loaded } = this.state;
        let scaleSize = this.imageScale(content.width, content.height);
        const imageSrc = this.getImageSrc(content);
        if (!imageSrc) {
            const placeholder = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${scaleSize.width}" height="${scaleSize.height}" viewBox="0 0 ${scaleSize.width} ${scaleSize.height}"><rect width="${scaleSize.width}" height="${scaleSize.height}" fill="#f0f0f0"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#999" font-size="12">图片加载中</text></svg>`)}`;
            return <img alt="" src={placeholder} style={{ borderRadius: '5px', width: scaleSize.width, height: scaleSize.height }} />;
        }
        // 未进入视口时显示占位图（避免发出网络请求）
        if (!loaded) {
            const placeholder = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${scaleSize.width}" height="${scaleSize.height}" viewBox="0 0 ${scaleSize.width} ${scaleSize.height}"><rect width="${scaleSize.width}" height="${scaleSize.height}" fill="#f0f0f0"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#ccc" font-size="12">点击加载</text></svg>`)}`;
            return <img ref={this.setImageRef} alt="" src={placeholder} style={{ borderRadius: '5px', width: scaleSize.width, height: scaleSize.height, cursor: 'pointer' }} />;
        }
        return <img ref={this.setImageRef} alt="" src={imageSrc} style={{ borderRadius: '5px', width: scaleSize.width, height: scaleSize.height }} onError={(e) => {
            const target = e.target as HTMLImageElement;
            target.style.display = 'none';
        }} />;
    }

    static getImageSrcStatic(content: ImageContent) {
        if (content.url && content.url !== "") {
            let downloadURL = WKApp.dataSource.commonDataSource.getImageURL(content.url, { width: content.width, height: content.height })
            if (downloadURL.indexOf("?") != -1) {
                downloadURL += "&filename=image.png"
            } else {
                downloadURL += "?filename=image.png"
            }
            return downloadURL
        }
        if (content.imgData) {
            return content.imgData
        }
        return null
    }

    render() {
        const { message, context } = this.props
        const { showPreview } = this.state
        const content = message.content as ImageContent
        let scaleSize = this.imageScale(content.width, content.height);
        const imageURL = this.getImageSrc(content) || ""
        return <MessageBase context={context} message={message}>
            <div style={{ width: scaleSize.width, height: scaleSize.height, cursor: "pointer" }} onClick={() => {
                this.setState({
                    showPreview: !this.state.showPreview,
                })
            }}>
                {this.getImageElement()}
            </div>
            <Viewer
                visible={showPreview}
                noImgDetails={true}
                downloadable={true}
                rotatable={false}
                changeable={false}
                showTotal={false}
                onMaskClick={() => { this.setState({ showPreview: false }); }}
                onClose={() => { this.setState({ showPreview: false }); }}
                images={[{ src: imageURL, alt: '', downloadUrl: imageURL }]}
            />
        </MessageBase>
    }
}
