import { WKSDK, Message, CMDContent } from "wukongimjssdk";
import { EndpointCategory, FriendApplyState, WKApp, ProviderListener } from "@tsdaodao/base";
import { FriendApply } from "@tsdaodao/base";
import { Toast, Notification } from "@douyinfe/semi-ui";

export class NewFriendVM extends ProviderListener {
    friendApplys: FriendApply[] = [];
    sureLoading: boolean = false;
    currentFriendApply?: FriendApply;

    async didMount(): Promise<void> {
        WKApp.shared.friendApplyMarkAllReaded();

        this.friendApplys = await this.getFriendApply();
        if (this.friendApplys.length === 0) {
            this.clearFriendApply();
        }
        this.notifyListener();
        // 监听好友申请
        WKSDK.shared().chatManager.addCMDListener(this.friendRequestCMDListener);
        // 监听好友申请数据变化（通过 addFriendApply/friendAccept 等触发），用于其他页面改变后实时刷新
        WKApp.endpointManager.setMethod(
            "newfriend.vm.refresh",
            () => {
                this.refreshFriendApplys();
            },
            {
                category: EndpointCategory.friendApplyDataChange,
            }
        );
    }

    didUnMount(): void {
        // 监听好友申请
        WKSDK.shared().chatManager.removeCMDListener(this.friendRequestCMDListener);
        // 移除好友申请数据变化监听
        WKApp.endpointManager.removeMethod("newfriend.vm.refresh");
    }

    /** 主动拉取最新好友申请列表并通知 UI 刷新 */
    async refreshFriendApplys(): Promise<void> {
        try {
            this.friendApplys = await this.getFriendApply();
            this.notifyListener();
        } catch (err) {
            console.error("[NewFriendVM] refreshFriendApplys failed:", err);
        }
    }

  friendSure(apply: FriendApply) {
    this.sureLoading = true;
    this.currentFriendApply = apply;
    this.notifyListener();

    WKApp.dataSource.commonDataSource
      .friendSure(apply.token || "")
      .then(() => {
        apply.status = FriendApplyState.accepted;
        // WKApp.shared.updateFriendApply(apply);
        this.delFriendApply(apply);
        this.sureLoading = false;
        this.notifyListener();
      })
      .catch((err: any) => {
        Toast.error(err?.msg || err?.message || "操作失败");
        this.sureLoading = false;
        this.notifyListener();
      });
  }

  async getFriendApply(): Promise<FriendApply[]> {
    const fromData = {
      page_index: 1,
      page_size: 999,
    };
    const res = await WKApp.apiClient.get("/friend/apply", {
      param: fromData,
    });

    return res;
  }

  async delFriendApply(apply: FriendApply): Promise<void> {
    WKApp.apiClient
      .delete(`/friend/apply/${apply.to_uid}`)
      .then(async () => {
        this.friendApplys = await this.getFriendApply();
        this.sureLoading = false;
        this.notifyListener();
      })
      .catch((err: any) => {
        Toast.error(err?.msg || err?.message || "操作失败");
        this.sureLoading = false;
        this.notifyListener();
      });
  }

  async clearFriendApply(): Promise<void> {
    if (WKApp.loginInfo.isLogined()) {
      WKApp.loginInfo.setStorageItem(`${WKApp.loginInfo.uid}-friend-applys-unread-count`, '0')
    }
    await WKApp.apiClient.delete(`/user/reddot/friendApply`);
  }

    public async friendRequestCMDListener(message: Message) {
        console.log("收到CMD->", message);
        const cmdContent = message.content as CMDContent;
        if (cmdContent.cmd === "friendRequest") {
            this.friendApplys = await this.getFriendApply();
            this.notifyListener(); // Notify UI to refresh the friend request list

            // 新朋友申请到达：弹出桌面通知 / Toast 提示，让用户不打开"新朋友"页面也能感知
            const param = cmdContent.param || {};
            const applicantName = param.apply_name || param.name || "新朋友";
            try {
                if (typeof Notification !== "undefined" && Notification.permission === "granted") {
                    new Notification("新好友申请", {
                        body: `${applicantName} 请求添加你为好友`,
                        icon: param.apply_avatar || "",
                    });
                } else {
                    Notification.success({
                        title: "新好友申请",
                        content: `${applicantName} 请求添加你为好友`,
                        duration: 4,
                    });
                }
            } catch (e) {
                console.warn("[NewFriendVM] notification failed:", e);
            }
        }
    }
}
