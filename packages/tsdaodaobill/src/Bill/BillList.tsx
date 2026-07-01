import { WKApp } from "@tsdaodao/base";
import { Spin } from "@douyinfe/semi-ui";
import React, { Component, ReactNode } from "react";
import { BillListVM, BillRecord } from "./vm";
import { BillDetailPage } from "./BillDetail";
import "./index.css";

export class BillListPage extends Component {
    private vm: BillListVM = new BillListVM();

    componentDidMount() {
        this.vm.loadRecords().then(() => {
            this.forceUpdate();
        });
    }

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

    private getTypeClass(type: BillRecord["type"]): string {
        switch (type) {
            case "recharge": return "wk-bill-type-in";
            case "withdraw": return "wk-bill-type-out";
            case "income": return "wk-bill-type-in";
            case "freeze": return "wk-bill-type-out";
            case "expense": return "wk-bill-type-out";
            default: return "";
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

    private getRemarkLabel(record: BillRecord): string {
        return record.type === "withdraw" && record.status === "rejected" ? "拒绝原因：" : "备注：";
    }

    private getRemarkClass(record: BillRecord): string {
        return record.type === "withdraw" && record.status === "rejected" ? "wk-bill-item-remark-rejected" : "";
    }

    private formatAmount(amount: string, type: BillRecord["type"]): string {
        if (amount.startsWith("-")) {
            return `¥${amount}`;
        }
        const prefix = type === "recharge" || type === "income" ? "+" : "-";
        return `${prefix}¥${amount}`;
    }

    private formatDate(dateStr: string): string {
        if (!dateStr) return "";
        const d = new Date(dateStr);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }

    private formatDateTime(dateStr: string): string {
        if (!dateStr) return "";
        const d = new Date(dateStr);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }

    render(): ReactNode {
        const { records, loading } = this.vm;

        return (
            <div className="wk-bill-list">
                <div className="wk-bill-header">
                    <div
                        className="wk-bill-header-back"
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
                    <div className="wk-bill-header-title">账单明细</div>
                    <div className="wk-bill-header-right"></div>
                </div>

                <div className="wk-bill-content">
                    {loading ? (
                        <div className="wk-bill-loading">
                            <Spin size="large" />
                        </div>
                    ) : records.length === 0 ? (
                        <div className="wk-bill-empty">
                            <div className="wk-bill-empty-icon">
                                <img src={require("../empty.svg").default} alt="empty" />
                            </div>
                            <div className="wk-bill-empty-text">暂无账单记录</div>
                        </div>
                    ) : (
                        <div className="wk-bill-items">
                            {records.map((record, idx) => (
                                <React.Fragment key={record.id}>
                                    {idx > 0 && records[idx - 1].type !== record.type && (
                                        <div className="wk-bill-type-divider">
                                            <div className="wk-bill-type-divider-line"></div>
                                            <span className="wk-bill-type-divider-label">{this.getTypeLabel(record.type)}</span>
                                            <div className="wk-bill-type-divider-line"></div>
                                        </div>
                                    )}
                                    <div
                                        className="wk-bill-item"
                                        onClick={() => WKApp.routeLeft.push(<BillDetailPage record={record} />)}
                                    >
                                        <div className="wk-bill-item-left">
                                            <div className="wk-bill-item-title">{record.title || this.getTypeLabel(record.type)}</div>
                                            <div className="wk-bill-item-date">{this.formatDateTime(record.createdAt)}</div>
                                            {record.remark && (
                                                <div className={`wk-bill-item-remark ${this.getRemarkClass(record)}`}>
                                                    <span className="wk-bill-item-remark-label">{this.getRemarkLabel(record)}</span>
                                                    <span className="wk-bill-item-remark-text">{record.remark}</span>
                                                </div>
                                            )}
                                        </div>
                                        <div className="wk-bill-item-right">
                                            <div className={`wk-bill-item-amount ${this.getTypeClass(record.type)}`}>
                                                {this.formatAmount(record.amount, record.type)}
                                            </div>
                                            <div className={`wk-bill-item-status ${this.getStatusClass(record.status)}`}>
                                                {this.getStatusLabel(record.status)}
                                            </div>
                                        </div>
                                    </div>
                                </React.Fragment>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        );
    }
}
