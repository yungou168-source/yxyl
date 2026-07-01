import { WKApp, WKLayout, Provider, WKBase, EndpointManager, EndpointID } from "@tsdaodao/base";
import React, { Component } from "react";
import "./index.css"
import MainVM from "./vm";
import { TabNormalScreen } from "./tab_normal_screen";
import { ConversationPage } from "./conversation_page";

export interface MainContentLeftProps {
    vm: MainVM
}

export interface MainContentLeftState {
}
export class MainContentLeft extends Component<MainContentLeftProps, MainContentLeftState>{
    constructor(props: any) {
        super(props)
        this.state = {
        }
    }


    render() {
        const { vm } = this.props

        return <>
            {
                vm.historyRoutePaths.map((routePath, i) => {
                    const component = EndpointManager.shared.invoke(`${EndpointID.routePrefix}${routePath}`)
                    if (component == null) {
                        return null
                    }
                    // component may be a React class/function component or a React element
                    const rendered = React.isValidElement(component)
                        ? component
                        : (typeof component === "function" ? React.createElement(component as any) : null)
                    if (!rendered) {
                        return null
                    }
                    return <div key={i} style={{ "display": routePath === vm.currentMenus?.routePath ? "block" : "none", "width": "100%", "height": "100%" }}>
                        {rendered}
                    </div>
                })
            }
        </>
    }
}

export class MainPage extends Component {
    private baseContextRef: any = null;
    private startupDone = false;

    componentDidMount() {
        // 初始化所有待注册的模块并启动应用
        // 此时 WKBase 组件已挂载，baseContext 可用
        if (!this.startupDone) {
            console.log("[MainPage] Initializing modules and starting up...");

            // 注册 client-electron 专属的 /conversation 路由，指向独立的会话页面
            // 这样可以覆盖 BaseModule 中注册的 Web 版 ChatPage
            WKApp.route.register("/conversation", () => {
                return <ConversationPage />;
            });

            this.startupDone = true;

            // 使用 WKApp.shared.startup() 来启动应用（与 Web 版本保持一致）
            // 会话列表会在 MainVM.didMount 中自动打开（通过设置 currentMenus = menusList[0]）
            try {
                WKApp.shared.startup();
                console.log("[MainPage] WKApp.startup() completed");
            } catch (e) {
                console.error("[MainPage] WKApp.startup() failed:", e);
            }
        }
    }

    render() {
        return <WKBase onContext={(ctx) => {
            this.baseContextRef = ctx;
            // 将 baseContext 传递给 WKApp
            WKApp.shared.baseContext = ctx;
        }}>
            <Provider create={() => {
                return new MainVM()
            }} render={(vm: MainVM) => {
                return <WKLayout onRenderTab={(size) => {
                    return <TabNormalScreen vm={vm} />
                }} contentLeft={<MainContentLeft vm={vm} />} onRightContext={(context) => {
                    WKApp.routeRight.setPush = (view) => {
                        context.push(view)
                    }
                    WKApp.routeRight.setReplaceToRoot = (view) => {
                        context.replaceToRoot(view)
                    }
                    WKApp.routeRight.setPop = () => {
                        context.pop()
                    }
                    WKApp.routeRight.setPopToRoot = () => {
                        context.popToRoot()
                    }
                }} onLeftContext={(context) => {
                    WKApp.routeLeft.setPush = (view) => {
                        context.push(view)
                    }
                    WKApp.routeLeft.setReplaceToRoot = (view) => {
                        context.replaceToRoot(view)
                    }
                    WKApp.routeLeft.setPop = () => {
                        context.pop()
                    }
                    WKApp.routeLeft.setPopToRoot = () => {
                        context.popToRoot()
                    }
                }} contentRight={<div className="wk-chat-empty">
                    <img src={require("./assets/start_chat.svg").default} alt=""></img>
                </div>} />
            }}>

            </Provider>
        </WKBase>
    }
}