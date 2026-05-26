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
        return `data:image/svg+xml;charset=UTF-8,<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" fill="#E8EAED"/>
</svg>`;
    }
    const firstChar = encodeURIComponent(name.trim()[0]);
    const bgColor = "#E46342";
    return `data:image/svg+xml;charset=UTF-8,<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" rx="${Math.round(size * 0.2)}" fill="${bgColor}"/>
  <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-family="sans-serif" font-size="${Math.round(size * 0.4)}" font-weight="600" fill="white">${firstChar}</text>
</svg>`;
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
        const fallbackName = this.getFallbackName();
        this.setState({ src: getFallbackSVG(fallbackName), loadedErr: true });
    };

    handleLoad() {
        if(!this.state.loadedErr) {
            this.setState({ src: this.getImageSrc() })
        }
    }
    render() {
        const { style } = this.props
        return <img alt="" style={style} className="wk-avatar" src={this.state.src} onLoad={this.handleLoad.bind(this)} onError={this.handleImgError.bind(this)} />
    }
}
