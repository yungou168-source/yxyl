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
}

interface EmojiToolbarState {
    show: boolean
    animationStart: boolean
}

export default class EmojiToolbar extends Component<EmojiToolbarProps, EmojiToolbarState>{

    constructor(props: any) {
        super(props)
        this.state = {
            show: false,
            animationStart: false,
        }
    }

    render(): ReactNode {
        const { show, animationStart } = this.state
        const { icon, conversationContext } = this.props
        return <div className="wk-emojitoolbar" >
            <div className="wk-emojitoolbar-content" onClick={() => {
                this.setState({
                    show: !show,
                    animationStart: true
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
                    <EmojiPanel onSticker={(sticker) => {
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
                    }}></EmojiPanel>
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

    constructor(props: any) {
        super(props)
        this.emojiService = WKApp.endpointManager.invoke(EndpointID.emojiService)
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

    /** 从 localStorage 加载表情包分类缓存 */
    private loadStickerCategoriesFromCache(): any[] {
        try {
            const cached = localStorage.getItem(STICKER_CATEGORIES_CACHE_KEY);
            if (cached) {
                const { data, timestamp } = JSON.parse(cached);
                if (Date.now() - timestamp < STICKER_CATEGORIES_CACHE_TTL) {
                    return data || [];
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
            localStorage.setItem(STICKER_CATEGORIES_CACHE_KEY, JSON.stringify({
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
            emojis: this.emojiService.getAllEmoji()
        })
        // 强制重新请求最新数据（登录后或切换账号时需要更新）
        this.requestStickerCategory(true)
    }

    /**
     * 请求表情包分类列表
     * @param force 是否强制重新请求（即使已存在）
     */
    requestStickerCategory(force: boolean = false) {
        if (this._unmounted || this._stickerCategoryInFlight) return
        if (!force && this.state.stickerCategories.length > 0) return
        this._stickerCategoryInFlight = true
        this.setState({ stickerCategoriesLoading: true })
        WKApp.dataSource.commonDataSource.userStickerCategory().then((result) => {
            if (this._unmounted) return
            const categories = result || [];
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
        WKApp.dataSource.commonDataSource.getStickers(category).then((result) => {
            this.setState({
                stickers: result.list,
            })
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
                            <div key={stickerCategory.category} className={classNames("wk-emojipanel-tab-item", stickerCategory.category === category ? "wk-emojipanel-tab-item-selected" : undefined)} onClick={(e) => {
                                e.stopPropagation()
                                const category: string = stickerCategory.category || ""
                                this.setState({ category: category })
                                this.requestStickers(category)

                            }}>
                                <img alt="" src={WKApp.dataSource.commonDataSource.getFileURL(stickerCategory.cover)}></img>
                            </div>
                        )
                    })
                }
            </div>
        </div>
    }
}