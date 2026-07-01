import { WKApp } from "@tsdaodao/base";
import React, { Component, ReactNode } from "react";
import { BillRecord } from "./vm";
import "./index.css";

interface BillDetailPageProps {
    record: BillRecord;
}

export class BillDetailPage extends Component<BillDetailPageProps> {

    private getTypeLabel(type: BillRecord["type"]): string {
        switch (type) {
            case "recharge": return "充值";
            case "withdraw": return "提现";
            case "income": return "收入";
            case "freeze": return "冻结资金";
            case "expense": return "支出";
            default: return "其他";
        }
    }

    private getStatusLabel(status: BillRecord["status"]): string {
        switch (status) {
            case "pending": return "处理中";
            case "completed": return "已通过";
            case "rejected": return "已拒绝";
            default: return "";
        }
    }

    private getStatusClass(status: BillRecord["status"]): string {
        switch (status) {
            case "pending": return "wk-bill-status-pending";
            case "completed": return "wk-bill-status-completed";
            case "rejected": return "wk-bill-status-rejected";
            default: return "";
        }
    }

    private formatDateTime(dateStr: string): string {
        if (!dateStr) return "-";
        const d = new Date(dateStr);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
    }

    private getAmountPrefix(type: BillRecord["type"]): string {
        return (type === "recharge" || type === "income") ? "+" : "-";
    }

    private getAmountClass(type: BillRecord["type"]): string {
        return (type === "recharge" || type === "income") ? "wk-bill-detail-amount-in" : "wk-bill-detail-amount-out";
    }

    render(): ReactNode {
        const { record } = this.props;

        return (
            <div className="wk-bill-detail">
                <div className="wk-bill-detail-header">
                    <div
                        className="wk-bill-detail-back"
                        onClick={() => {
                            if (typeof window !== 'undefined') {
                                window.location.hash = "#/profile";
                            } else {
                                WKApp.routeLeft.pop();
                            }
                        }}
                    >
                        <img src={require("../back.svg").default} alt="back" />
                    </div>
                    <div className="wk-bill-detail-title">账单详情</div>
                    <div className="wk-bill-detail-right"></div>
                </div>

                <div className="wk-bill-detail-content">
                    <div className="wk-bill-detail-amount-card">
                        <div className={`wk-bill-detail-amount ${this.getAmountClass(record.type)}`}>
                            {this.getAmountPrefix(record.type)}¥{record.amount}
                        </div>
                        <div className="wk-bill-detail-type">{this.getTypeLabel(record.type)}</div>
                        <div className={`wk-bill-detail-status ${this.getStatusClass(record.status)}`}>
                            {this.getStatusLabel(record.status)}
                        </div>
                    </div>

                    <div className="wk-bill-detail-info-card">
                        <div className="wk-bill-detail-row">
                            <div className="wk-bill-detail-label">交易标题</div>
                            <div className="wk-bill-detail-value">{record.title || this.getTypeLabel(record.type)}</div>
                        </div>
                        <div className="wk-bill-detail-row">
                            <div className="wk-bill-detail-label">交易类型</div>
                            <div className="wk-bill-detail-value">{this.getTypeLabel(record.type)}</div>
                        </div>
                        <div className="wk-bill-detail-row">
                            <div className="wk-bill-detail-label">交易金额</div>
                            <div className={`wk-bill-detail-value ${this.getAmountClass(record.type)}`}>
                                {this.getAmountPrefix(record.type)}¥{record.amount}
                            </div>
                        </div>
                        <div className="wk-bill-detail-row">
                            <div className="wk-bill-detail-label">交易状态</div>
                            <div className={`wk-bill-detail-value ${this.getStatusClass(record.status)}`}>
                                {this.getStatusLabel(record.status)}
                            </div>
                        </div>
                        <div className="wk-bill-detail-row wk-bill-detail-row-last">
                            <div className="wk-bill-detail-label">交易时间</div>
                            <div className="wk-bill-detail-value">{this.formatDateTime(record.createdAt)}</div>
                        </div>
                        {record.remark && (
                            <div className="wk-bill-detail-row wk-bill-detail-row-last">
                                <div className="wk-bill-detail-label">备注</div>
                                <div className="wk-bill-detail-value wk-bill-detail-remark">{record.remark}</div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }
}
