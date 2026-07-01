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
            const [fundlogResp, withdrawalResp] = await Promise.allSettled([
                WKApp.apiClient.get("user/fundlog"),
                WKApp.apiClient.get("manager/withdrawal/user/list"),
            ]);
            const fundlogList = this.extractList(fundlogResp.status === "fulfilled" ? fundlogResp.value : null);
            const withdrawalList = this.extractList(withdrawalResp.status === "fulfilled" ? withdrawalResp.value : null)
                .map((item: any) => ({
                    ...item,
                    source_type: 2,
                    type: 3,
                    type_name: item.type_name || "提现",
                    withdrawal_status: item.withdrawal_status ?? item.withdraw_status ?? item.status,
                    withdraw_status: item.withdraw_status ?? item.withdrawal_status ?? item.status,
                }));

            const merged = new Map<string, BillRecord>();
            [...fundlogList, ...withdrawalList].forEach((item: any) => {
                const record = this.toRecord(item);
                const key = item.source_type === 2
                    ? `withdraw_${record.id}`
                    : `fund_${item.type || 0}_${record.id}_${record.createdAt}`;
                if (!merged.has(key)) {
                    merged.set(key, record);
                }
            });

            this._records = Array.from(merged.values()).sort((a, b) => {
                return (b.createdAt || "").localeCompare(a.createdAt || "");
            });
        } catch (err: any) {
            console.error("加载账单列表失败:", err);
            this._records = [];
        } finally {
            this._loading = false;
        }
    }

    private extractList(resp: any): any[] {
        if (Array.isArray(resp)) return resp;
        if (!resp) return [];
        const list = resp.list || resp.data || resp.result || resp.items || resp.records || [];
        return Array.isArray(list) ? list : [];
    }

    private toRecord(item: any): BillRecord {
        const remark = item.remark || item.note || "";
        const sourceType = Number(item.source_type || 0);
        const itemType = Number(item.type || 0);
        const isWithdrawalRecord = sourceType === 2;
        const isWithdrawalDeductLog = itemType === 2 && String(remark).includes("提现");
        const type = isWithdrawalRecord || isWithdrawalDeductLog
            ? "withdraw"
            : itemType === 1 ? "recharge"
            : itemType === 5 ? "freeze"
            : "expense";
        const withdrawalStatus = Number(item.withdrawal_status ?? item.withdraw_status ?? item.status ?? 0);

        return {
            id: item.id || 0,
            type,
            amount: item.amount != null ? String(item.amount) : "0",
            title: isWithdrawalRecord || isWithdrawalDeductLog ? "提现" : itemType === 5 ? "冻结资金" : item.type_name || item.title || item.name || "",
            status: isWithdrawalRecord
                ? (withdrawalStatus === 0 ? "pending" : withdrawalStatus === 1 ? "completed" : "rejected")
                : "completed",
            createdAt: item.created_at || item.create_time || item.createAt || "",
            remark,
        };
    }
}
