import { WKApp } from "@tsdaodao/base";
import { Toast } from "@douyinfe/semi-ui";

export interface BillRecord {
    id: number;
    type: "recharge" | "withdraw" | "income" | "expense" | "freeze";
    amount: string;
    title: string;
    status: "pending" | "completed" | "rejected";
    createdAt: string;
    remark?: string;
}

export class BillListVM {
    private _records: BillRecord[] = [];
    private _loading: boolean = false;

    get records(): BillRecord[] {
        return this._records;
    }

    get loading(): boolean {
        return this._loading;
    }

    async loadRecords() {
        this._loading = true;
        try {
            const resp: any = await WKApp.apiClient.get("user/fundlog");
            console.log("【BillListVM】API 响应:", JSON.stringify(resp));

            // 增强数据兼容性，支持多种响应格式
            let list: any[] = [];
            if (Array.isArray(resp)) {
                // API 直接返回数组
                list = resp;
            } else if (resp) {
                // API 返回对象，尝试多种可能的字段
                list = resp.list || resp.data || resp.result || resp.items || resp.records || [];
            }

            if (Array.isArray(list)) {
                this._records = list.map((item: any) => ({
                    id: item.id || 0,
                    type: item.source_type === 2
                        ? "withdraw"
                        : item.type === 1 ? "recharge"
                        : item.type === 5 ? "freeze"
                        : item.type === 3 ? "income"
                        : "expense",
                    amount: item.amount != null ? String(item.amount) : "0",
                    title: item.type === 5 ? "冻结资金" : item.type_name || item.title || item.name || "",
                    status: item.source_type === 2
                        ? (item.withdrawal_status === 0 ? "pending"
                           : item.withdrawal_status === 1 ? "completed"
                           : "rejected")
                        : "completed",
                    createdAt: item.created_at || item.create_time || item.createAt || "",
                    remark: item.remark || item.note || "",
                }));
            } else {
                this._records = [];
            }
        } catch (err: any) {
            console.error("加载账单列表失败:", err);
            this._records = [];
        } finally {
            this._loading = false;
        }
    }
}
