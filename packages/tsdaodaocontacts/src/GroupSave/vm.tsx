import { WKApp, ProviderListener } from "@tsdaodao/base";
import { ChannelInfo,WKSDK } from "wukongimjssdk";
import { ChannelInfoListener } from "wukongimjssdk";
export class GroupSaveVM extends ProviderListener {
    groups:ChannelInfo[] = []
    channelInfoListener!:ChannelInfoListener
    loading: boolean = false
    refreshing: boolean = false
    error: string = ""


    didMount(): void {
       this.request()

       this.channelInfoListener = (channelInfo:ChannelInfo) => {
          // 始终检查所有群，因为异步更新期间 groups 可能正在加载
          for (const group of this.groups) {
              if(group.channel.isEqual(channelInfo.channel)) {
                  this.request()
                  return
              }
          }
          // 如果 groups 为空但收到了频道信息更新，也尝试刷新
          // 这解决了创建群后 groups 仍为空时的刷新问题
          if(this.groups.length === 0) {
              this.request()
          }
       }

       WKSDK.shared().channelManager.addListener(this.channelInfoListener)
    }

    didUnMount(): void {
        WKSDK.shared().channelManager.removeListener(this.channelInfoListener)
    }

   async request() {
       this.loading = true
       this.error = ""
       this.notifyListener()
       try {
           this.groups = await WKApp.dataSource.channelDataSource.groupSaveList()
       } catch (err: any) {
           console.error("【GroupSaveVM】加载保存的群失败:", err)
           this.error = err?.msg || "加载失败"
           this.groups = []
       }
       this.loading = false
       this.notifyListener()
    }

    async refresh() {
        if (this.refreshing) return
        this.refreshing = true
        this.error = ""
        this.notifyListener()
        try {
            this.groups = await WKApp.dataSource.channelDataSource.groupSaveList()
        } catch (err: any) {
            console.error("【GroupSaveVM】刷新保存的群失败:", err)
            this.error = err?.msg || "刷新失败"
        }
        this.refreshing = false
        this.notifyListener()
    }
}