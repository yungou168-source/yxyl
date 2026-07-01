import { Channel, ChannelTypeGroup } from "wukongimjssdk";
import React from "react";
import { Component, CSSProperties } from "react";
import WKApp from "../../App";
import "./index.css"

interface WKAvatarProps {
    channel?: Channel
    src?: string
    style?: CSSProperties
    random?: string
    fallbackName?: string  // 显示名字首字作为备用头像
}

function getFallbackSVG(name: string, size: number = 50): string {
    if (!name || name.trim() === "") {
        return `data:image/svg+xml;charset=UTF-8,<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'><circle cx='${size/2}' cy='${size/2}' r='${size/2}' fill='%23E8EAED'/><text x='50%25' y='50%25' dominant-baseline='central' text-anchor='middle' font-family='sans-serif' font-size='${Math.round(size * 0.4)}' font-weight='600' fill='%23999'>?</text></svg>`;
    }
    const firstChar = encodeURIComponent(name.trim()[0].toUpperCase());
    const bgColor = "#E46342";
    return `data:image/svg+xml;charset=UTF-8,<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'><circle cx='${size/2}' cy='${size/2}' r='${size/2}' fill='${bgColor}'/><text x='50%25' y='50%25' dominant-baseline='central' text-anchor='middle' font-family='sans-serif' font-size='${Math.round(size * 0.4)}' font-weight='600' fill='white'>${firstChar}</text></svg>`;
}

export interface WKAvatarState {
    src: string
    loadedErr: boolean // 图片是否加载错误
}

export default class WKAvatar extends Component<WKAvatarProps, WKAvatarState> {

    constructor(props: any) {
        super(props);
        this.state = {
            src: this.getImageSrc(),
            loadedErr: false,
        };
    }

    componentDidUpdate(prevProps: WKAvatarProps) {
        if (prevProps.src !== this.props.src || prevProps.channel !== this.props.channel || prevProps.random !== this.props.random) {
            this.setState({
                src: this.getImageSrc(),
                loadedErr: false,
            });
        }
    }

    getImageSrc() {
        const { channel, src, random } = this.props
        let imgSrc = ""
        if (src && src.trim() !== "") {
            imgSrc = src
        } else {
            if (channel) {
                imgSrc = WKApp.shared.avatarChannel(channel)
            }
        }
        if (!imgSrc || imgSrc.trim() === "") {
            return getFallbackSVG(this.getFallbackName())
        }

        // 获取 channelAvatarTag 作为稳定版本号
        // 有 tag → URL 带 _v=tag，头像更新时 tag 变化，URL 变化，触发刷新
        // 无 tag → 不加 _v，浏览器正常缓存，避免每次渲染都重新下载
        const tagKey = `channelAvatarTag:${channel?.channelType ?? ""}${channel?.channelID ?? ""}`;
        const tag = WKApp.loginInfo.getStorageItem(tagKey);
        if (tag) {
            imgSrc = imgSrc.replace(/([?&])v=[^&]*/g, "");
            imgSrc = imgSrc.replace(/([?&])_v=[^&]*/g, "");
            imgSrc = imgSrc.includes("?") ? `${imgSrc}&_v=${tag}` : `${imgSrc}?_v=${tag}`;
        }
        if (random && random !== "") {
            imgSrc = `${imgSrc}#${random}`
        }
        return imgSrc
    }

    getFallbackName(): string {
        const { channel, fallbackName } = this.props;
        if (fallbackName && fallbackName.trim() !== "") {
            return fallbackName;
        }
        if (channel) {
            const channelInfo = WKApp.shared.getChannelInfo(channel);
            if (channelInfo) {
                return channelInfo.orgData?.displayName || channelInfo.title || "";
            }
        }
        return "";
    }

    handleImgError() {
        if (process.env.NODE_ENV === "development") {
            console.warn("[LoadPerf][image-error]", JSON.stringify({
                type: "avatar",
                src: this.state.src,
                channelID: this.props.channel?.channelID,
                channelType: this.props.channel?.channelType,
            }))
        }
        const fallbackName = this.getFallbackName();
        this.setState({ src: getFallbackSVG(fallbackName), loadedErr: true });
    };

    handleLoad() {
        // 不再重新生成URL，避免handleLoad触发->URL变化->handleLoad触发的死循环
        // 图片加载成功后保持当前URL即可
    }
    render() {
        const { style } = this.props
        return <img alt="" style={style} className="wk-avatar" src={this.state.src} onLoad={this.handleLoad.bind(this)} onError={this.handleImgError.bind(this)} />
    }
}
