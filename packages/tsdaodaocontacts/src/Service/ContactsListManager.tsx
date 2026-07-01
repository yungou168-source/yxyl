import { WKApp } from "@tsdaodao/base";

export class ContactsListManager {
    private constructor() {}
    public static shared = new ContactsListManager();

    setRefreshList?: () => void;

    /**
     * 刷新当前已挂载的联系人列表 UI（如果有的话）
     * 同时通过 mittBus 广播事件，通知其他未挂载的页面下次挂载时主动拉取。
     */
    refreshList() {
        if (this.setRefreshList) {
            try {
                this.setRefreshList();
            } catch (e) {
                console.warn("[ContactsListManager] setRefreshList failed:", e);
            }
        }
        // 广播事件，即使当前没打开联系人页面，下次打开时也能感知
        try {
            WKApp.mittBus.emit("contacts-list-changed");
        } catch (e) {
            console.warn("[ContactsListManager] mittBus.emit failed:", e);
        }
    }
}
