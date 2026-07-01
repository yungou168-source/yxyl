import classNames from "classnames";
import React from "react";
import { Component, ReactNode } from "react";
import { EndpointID } from "../../Service/Const";
import WKApp from "../../App";
import { Emoji, EmojiService } from "../../Service/EmojiService";
import ConversationContext from "../Conversation/context";

import "./index.css"
import { LottieSticker } from "../../Messages/LottieSticker";

interface EmojiToolbarProps {
    conversationContext: ConversationContext
    icon?: string
}

interface EmojiToolbarState {
    show: boolean
    animationStart: boolean
    panelReady: boolean
}

export default class EmojiToolbar extends Component<EmojiToolbarProps, EmojiToolbarState>{

    constructor(props: any) {
        super(props)
        this.state = {
            show: false,
            animationStart: false,
            panelReady: false,
        }
    }

    render(): ReactNode {
        const { show, animationStart, panelReady } = this.state
        const { icon, conversationContext } = this.props
        return <div className="wk-emojitoolbar" >
            <div className="wk-emojitoolbar-content" onClick={() => {
                const nextShow = !show
                this.setState({
                    show: nextShow,
                    animationStart: true,
                    panelReady: panelReady || nextShow,
                })
            }}>
                <img src={icon}></img>
                <div onAnimationEnd={() => {
                    // this.setState({
                    //     animationStart: false
                    // })
                    if (!show) {
                        this.setState({
                            animationStart: false,
                        })
                    }
                }} className={classNames("wk-emojitoolbar-emojipanel", animationStart ? (show ? "wk-emojitoolbar-emojipanel-show" : "wk-emojitoolbar-emojipanel-hide") : undefined)}>
                    {panelReady ? <EmojiPanel onSticker={(sticker) => {
                        this.setState({
                            show: false
                        })
                        const lottieSticker = new LottieSticker()
                        lottieSticker.category = sticker.category
                        lottieSticker.url = sticker.path
                        lottieSticker.placeholder = sticker.placeholder
                        lottieSticker.format = sticker.format
                        conversationContext.sendMessage(lottieSticker)
                    }} onEmoji={(emoji) => {
                        this.setState({
                            show: false
                        })
                        conversationContext.messageInputContext().insertText(emoji.key)
                    }}></EmojiPanel> : undefined}
                </div>
            </div>
            {
                show ? <div className="wk-emojitoolbar-mask" onClick={()=>{
                    this.setState({
                        show: false,
                    })
                }}>
                </div> : undefined
            }

        </div>
    }
}

const STICKER_CATEGORIES_CACHE_KEY = "emoji_sticker_categories";
const STICKER_CATEGORIES_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

interface EmojiPanelState {
    emojis: Emoji[]
    category: string
    stickers: any[]
    stickerCategories: any[]
    stickerCategoriesLoading: boolean
}

interface EmojiPanelProps {
    onEmoji?: (emoji: Emoji) => void
    onSticker?: (sticker: any) => void
}

export class EmojiPanel extends Component<EmojiPanelProps, EmojiPanelState> {
    emojiService: EmojiService
    private _unmounted: boolean = false
    private _stickerCategoryInFlight: boolean = false
    private static stickerCategoryPending: Promise<any[]> | null = null
    private static stickersPending: Map<string, Promise<any[]>> = new Map()
    private static stickersCache: Map<string, any[]> = new Map()

    constructor(props: any) {
        super(props)
        this.emojiService = WKApp.endpointManager.invoke(EndpointID.emojiService) || WKApp.emojiService
        this.state = {
            emojis: [],
            category: "emoji",
            stickers: [],
            stickerCategories: this.loadStickerCategoriesFromCache(),
            stickerCategoriesLoading: false,
        }
    }

    componentWillUnmount() {
        this._unmounted = true
    }

    private stickerCategoriesCacheKey(): string {
        const uid = WKApp.loginInfo.uid || WKApp.loginInfo.getSID() || "anonymous"
        return `${STICKER_CATEGORIES_CACHE_KEY}:${uid}`
    }

    private normalizeList(value: any): any[] {
        if (Array.isArray(value)) return value
        if (Array.isArray(value?.list)) return value.list
        if (Array.isArray(value?.data)) return value.data
        if (Array.isArray(value?.stickers)) return value.stickers
        if (Array.isArray(value?.categories)) return value.categories
        return []
    }

    private getCommonDataSource() {
        return WKApp.dataSource?.commonDataSource
    }

    /** 从 localStorage 加载表情包分类缓存 */
    private loadStickerCategoriesFromCache(): any[] {
        try {
            const cached = localStorage.getItem(this.stickerCategoriesCacheKey());
            if (cached) {
                const { data, timestamp } = JSON.parse(cached);
                if (Date.now() - timestamp < STICKER_CATEGORIES_CACHE_TTL && Array.isArray(data)) {
                    return data;
                }
            }
        } catch (e) {
            console.warn("[EmojiPanel] loadStickerCategoriesFromCache failed:", e);
        }
        return [];
    }

    /** 保存表情包分类到 localStorage */
    private saveStickerCategoriesToCache(categories: any[]): void {
        try {
            localStorage.setItem(this.stickerCategoriesCacheKey(), JSON.stringify({
                data: categories,
                timestamp: Date.now(),
            }));
        } catch (e) {
            console.warn("[EmojiPanel] saveStickerCategoriesToCache failed:", e);
        }
    }

    componentDidMount() {
        this._unmounted = false
        this.setState({
            emojis: this.emojiService?.getAllEmoji?.() || []
        })
        this.requestStickerCategory(false)
    }

    /**
     * 请求表情包分类列表
     * @param force 是否强制重新请求（即使已存在）
     */
    requestStickerCategory(force: boolean = false) {
        if (this._unmounted || this._stickerCategoryInFlight) return
        if (!force && this.state.stickerCategories.length > 0) return
        const commonDataSource = this.getCommonDataSource()
        if (!commonDataSource || !WKApp.loginInfo.isLogined()) {
            this.setState({ stickerCategoriesLoading: false })
            return
        }
        this._stickerCategoryInFlight = true
        this.setState({ stickerCategoriesLoading: true })
        const request = EmojiPanel.stickerCategoryPending || commonDataSource.userStickerCategory().then((result) => {
            return this.normalizeList(result).filter((item) => item && item.category)
        }).finally(() => {
            EmojiPanel.stickerCategoryPending = null
        })
        EmojiPanel.stickerCategoryPending = request
        request.then((categories) => {
            if (this._unmounted) return
            this.setState({ stickerCategories: categories, stickerCategoriesLoading: false })
            this.saveStickerCategoriesToCache(categories)
        }).catch((err) => {
            if (this._unmounted) return
            console.warn("[EmojiPanel] userStickerCategory failed:", err)
            this.setState({ stickerCategoriesLoading: false })
        }).finally(() => {
            this._stickerCategoryInFlight = false
        })
    }
    requestStickers(category: string) {
        const commonDataSource = this.getCommonDataSource()
        if (!commonDataSource || !category || !WKApp.loginInfo.isLogined()) {
            this.setState({ stickers: [] })
            return
        }
        const cached = EmojiPanel.stickersCache.get(category)
        if (cached) {
            this.setState({ stickers: cached })
            return
        }
        const request = EmojiPanel.stickersPending.get(category) || commonDataSource.getStickers(category).then((result) => {
            const stickers = this.normalizeList(result).filter((item) => item && item.path)
            EmojiPanel.stickersCache.set(category, stickers)
            return stickers
        }).finally(() => {
            EmojiPanel.stickersPending.delete(category)
        })
        EmojiPanel.stickersPending.set(category, request)
        request.then((stickers) => {
            if (this._unmounted) return
            this.setState({
                stickers,
            })
        }).catch((err) => {
            if (this._unmounted) return
            console.warn("[EmojiPanel] getStickers failed:", err)
            this.setState({ stickers: [] })
        })
    }

    render(): React.ReactNode {
        const { emojis, category, stickers, stickerCategories } = this.state
        const { onEmoji, onSticker } = this.props
        return <div className="wk-emojipanel">
            <div className={classNames("wk-emojipanel-content", category !== "emoji" ? "wk-emojipanel-content-sticker" : undefined)}>
                <ul>
                    {
                        category === "emoji" ? emojis.map((emoji, i) => {
                            return <li key={i} onClick={(e) => {
                                e.stopPropagation()
                                if (onEmoji) {
                                    onEmoji(emoji)
                                }
                            }}>
                                {/* <img src={require(`./emoji/${emoji.image}`)}> </img> */}
                                <img src={emoji.image}></img>
                            </li>
                        }) : undefined
                    }
                    {
                        stickers && stickers.length > 0 && category !== "emoji" ? stickers.map((sticker) => {
                            return <li key={sticker.path} onClick={(e) => {
                                e.stopPropagation()
                                if (onSticker) {
                                    onSticker(sticker)
                                }
                            }}>
                                {/* <img src={require(`./emoji/${emoji.image}`)}> </img> */}
                                <tgs-player style={{ width: "74px", height: "74px" }} autoplay mode="normal" src={WKApp.dataSource.commonDataSource.getFileURL(sticker.path)}></tgs-player>
                            </li>
                        }) : undefined
                    }
                </ul>
            </div>
            <div className="wk-emojipanel-tab">
                <div className={classNames("wk-emojipanel-tab-item", category === "emoji" ? "wk-emojipanel-tab-item-selected" : undefined)} onClick={(e) => {
                    e.stopPropagation()
                    this.setState({ category: "emoji" })
                }}>
                    <img alt="" src={require("./emoji_tab_icon.png")}></img>
                </div>
                {
                    stickerCategories.map((stickerCategory) => {
                        return (
                            <div key={stickerCategory.category || stickerCategory.cover} className={classNames("wk-emojipanel-tab-item", stickerCategory.category === category ? "wk-emojipanel-tab-item-selected" : undefined)} onClick={(e) => {
                                e.stopPropagation()
                                const category: string = stickerCategory.category || ""
                                this.setState({ category: category })
                                this.requestStickers(category)

                            }}>
                                <img alt="" src={this.getCommonDataSource()?.getFileURL(stickerCategory.cover) || ""}></img>
                            </div>
                        )
                    })
                }
            </div>
        </div>
    }
}
