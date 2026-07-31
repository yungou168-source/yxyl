import { WKApp, BankCard, ProviderListener } from "@tsdaodao/base";
import { Toast } from "@douyinfe/semi-ui";
import React, { Component, ReactNode } from "react";
import { BankCardList } from "@tsdaodao/bankcard";
import { BankCardEditPage } from "@tsdaodao/bankcard";
import { BillListPage } from "@tsdaodao/bill";
import { formatBalance } from "../context";
import "./index.css";

const BackIcon = () => (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="15 18 9 12 15 6" />
    </svg>
);

type WalletView = "main" | "recharge" | "withdraw" | "bankcard" | "bill";

export class WalletPage extends Component<{}, { view: WalletView }> {
    private vm: WalletPageVM = new WalletPageVM();

    constructor(props: {}) {
        super(props);
        this.state = { view: "main" };
    }

    componentDidMount() {
        this.vm.listen((callback?: () => void) => this.setState({} as any, callback));
        this.vm.loadBalance();
    }

    componentWillUnmount() {
        this.vm.listen(undefined as any);
    }

    private openView(view: WalletView, hash?: string) {
        this.setState({ view } as any);
        if (hash && typeof window !== 'undefined') {
            window.location.hash = hash;
        }
    }

    render(): ReactNode {
        switch (this.state.view) {
            case "recharge":
                return <RechargePage onBack={() => this.setState({ view: "main" } as any)} />;
            case "withdraw":
                return <WithdrawPage onBack={() => this.setState({ view: "main" } as any)} />;
            case "bankcard":
                return <BankCardList onBack={() => this.openView("main", "#/wallet")} />;
            case "bill":
                return <BillListPage />;
            default:
                return this.renderMain();
        }
    }

    private renderMain(): ReactNode {
        return (
            <div className="wk-wallet">
                <div className="wk-wallet-header">
                    <div className="wk-wallet-header-back" onClick={() => {
                        if (typeof window !== 'undefined') {
                            window.location.hash = "#/profile";
                        } else {
                            WKApp.routeLeft.pop();
                        }
                    }}>
                        <BackIcon />
                    </div>
                    <div className="wk-wallet-header-title">我的钱包</div>
                    <div className="wk-wallet-header-right"></div>
                </div>

                <div className="wk-wallet-content">
                    <div className="wk-wallet-balance-card">
                        <div className="wk-wallet-balance-amounts">
                            <div className="wk-wallet-balance-main">
                                <div className="wk-wallet-balance-label">余额</div>
                                <div className="wk-wallet-balance-value-row">
                                    <span className="wk-wallet-balance-symbol">¥</span>
                                    <span className="wk-wallet-balance-value">{formatBalance(this.vm.balance)}</span>
                                </div>
                            </div>
                            <div className="wk-wallet-balance-divider"></div>
                            <div className="wk-wallet-balance-frozen">
                                <div className="wk-wallet-balance-label">冻结中</div>
                                <div className="wk-wallet-balance-value-row">
                                    <span className="wk-wallet-balance-symbol">¥</span>
                                    <span className="wk-wallet-balance-value">{formatBalance(this.vm.frozenBalance)}</span>
                                </div>
                            </div>
                        </div>
                        <div className="wk-wallet-balance-sub">
                            <div className="wk-wallet-balance-sub-item">
                                <div className="wk-wallet-balance-sub-label">钱包余额</div>
                                <div className="wk-wallet-balance-sub-value">¥{formatBalance(this.vm.walletBalance)}</div>
                            </div>
                            <div className="wk-wallet-balance-sub-item">
                                <div className="wk-wallet-balance-sub-label">积分</div>
                                <div className="wk-wallet-balance-sub-value">{this.vm.points}</div>
                            </div>
                        </div>
                    </div>

                    <div className="wk-wallet-action-grid">
                        <div className="wk-wallet-action-item" onClick={() => {
                            Toast.info("充值功能暂未开放，请联系客服进行人工充值");
                        }}>
                            <div className="wk-wallet-action-icon wk-wallet-action-icon-recharge">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                    <line x1="12" y1="5" x2="12" y2="19" />
                                    <polyline points="19 12 12 5 5 12" />
                                </svg>
                            </div>
                            <div className="wk-wallet-action-label">充值</div>
                        </div>
                        <div className="wk-wallet-action-item" onClick={() => {
                            this.openView("withdraw", "#/wallet/withdraw");
                        }}>
                            <div className="wk-wallet-action-icon wk-wallet-action-icon-withdraw">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                    <line x1="12" y1="19" x2="12" y2="5" />
                                    <polyline points="5 12 12 19 19 12" />
                                </svg>
                            </div>
                            <div className="wk-wallet-action-label">提现</div>
                        </div>
                        <div className="wk-wallet-action-item" onClick={() => {
                            Toast.info("功能开发中");
                        }}>
                            <div className="wk-wallet-action-icon wk-wallet-action-icon-transfer">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                    <polyline points="17 1 21 5 17 9" />
                                    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                                    <polyline points="7 23 3 19 7 15" />
                                    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                                </svg>
                            </div>
                            <div className="wk-wallet-action-label">转账</div>
                        </div>
                        <div className="wk-wallet-action-item" onClick={() => {
                            Toast.info("功能开发中");
                        }}>
                            <div className="wk-wallet-action-icon wk-wallet-action-icon-qr">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                    <rect x="3" y="3" width="7" height="7" />
                                    <rect x="14" y="3" width="7" height="7" />
                                    <rect x="3" y="14" width="7" height="7" />
                                    <rect x="14" y="14" width="3" height="3" />
                                    <rect x="18" y="14" width="3" height="3" />
                                    <rect x="14" y="18" width="3" height="3" />
                                    <rect x="18" y="18" width="3" height="3" />
                                </svg>
                            </div>
                            <div className="wk-wallet-action-label">收款码</div>
                        </div>
                    </div>

                    <div className="wk-wallet-menu-card">
                        <div className="wk-wallet-menu-item" onClick={() => {
                            this.openView("bankcard", "#/wallet/bankcard");
                        }}>
                            <div className="wk-wallet-menu-item-left">
                                <div className="wk-wallet-menu-item-icon wk-wallet-menu-item-icon-card">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                        <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
                                        <line x1="1" y1="10" x2="23" y2="10" />
                                    </svg>
                                </div>
                                <span className="wk-wallet-menu-item-label">银行卡</span>
                            </div>
                            <div className="wk-wallet-menu-item-arrow">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <polyline points="9 18 15 12 9 6" />
                                </svg>
                            </div>
                        </div>
                        <div className="wk-wallet-menu-item wk-wallet-menu-item-last" onClick={() => {
                            this.openView("bill", "#/wallet/bill");
                        }}>
                            <div className="wk-wallet-menu-item-left">
                                <div className="wk-wallet-menu-item-icon wk-wallet-menu-item-icon-bill">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                        <polyline points="14 2 14 8 20 8" />
                                        <line x1="16" y1="13" x2="8" y2="13" />
                                        <line x1="16" y1="17" x2="8" y2="17" />
                                        <polyline points="10 9 9 9 8 9" />
                                    </svg>
                                </div>
                                <span className="wk-wallet-menu-item-label">账单</span>
                            </div>
                            <div className="wk-wallet-menu-item-arrow">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <polyline points="9 18 15 12 9 6" />
                                </svg>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }
}

interface RechargePageProps {
    onBack: () => void;
}

export class RechargePage extends Component<RechargePageProps, { amount: string; loading: boolean; balance: string }> {
    constructor(props: RechargePageProps) {
        super(props);
        console.log("【RechargePage】组件构造，props =", props);
        this.state = { amount: "", loading: false, balance: "0.00" };
    }

    componentDidMount() {
        this.loadBalance();
    }

    private async loadBalance() {
        try {
            const resp: any = await WKApp.apiClient.get("user/balance");
            if (resp) {
                this.setState({ balance: resp.balance || "0.00" });
            }
        } catch {
            // ignore
        }
    }

    private amountOptions = ["50", "100", "200", "500", "1000", "2000"];

    private handleRecharge = () => {
        console.log("【RechargePage】handleRecharge 触发，amount =", this.state.amount);
        Toast.warning("充值功能暂未开放，请联系客服进行人工充值");
    };

    private validateAmount(value: string): string {
        const cleaned = value.replace(/[^\d.]/g, "");
        const parts = cleaned.split(".");
        if (parts.length > 2) return this.state.amount;
        if (parts[1] && parts[1].length > 2) return this.state.amount;
        return cleaned;
    }

    render(): ReactNode {
        const { amount, loading } = this.state;

        return (
            <div className="wk-wallet">
                <div className="wk-wallet-header">
                    <div className="wk-wallet-header-back" onClick={() => {
                        if (typeof window !== 'undefined') {
                            window.location.hash = "#/profile";
                        } else {
                            WKApp.routeLeft.pop();
                        }
                    }}>
                        <BackIcon />
                    </div>
                    <div className="wk-wallet-header-title">充值</div>
                    <div className="wk-wallet-header-right"></div>
                </div>

                <div className="wk-recharge-content">
                    <div className="wk-recharge-balance-tip">
                        当前余额：<span className="wk-recharge-balance-value">¥{formatBalance(this.state.balance)}</span>
                    </div>

                    <div className="wk-recharge-amount-card">
                        <div className="wk-recharge-amount-label">充值金额</div>
                        <div className="wk-recharge-amount-input-wrap">
                            <span className="wk-recharge-amount-symbol">¥</span>
                            <input
                                type="text"
                                className="wk-recharge-amount-input"
                                placeholder="请输入充值金额"
                                value={amount}
                                onChange={(e) => this.setState({ amount: this.validateAmount(e.target.value) })}
                            />
                        </div>
                    </div>

                    <div className="wk-recharge-quick-amounts">
                        {this.amountOptions.map((opt) => (
                            <div
                                key={opt}
                                className={`wk-recharge-quick-amount-item ${amount === opt ? "active" : ""}`}
                                onClick={() => this.setState({ amount: opt })}
                            >
                                ¥{opt}
                            </div>
                        ))}
                    </div>

                    <div className="wk-recharge-tip">
                        充值说明：充值金额将直接到账钱包余额，支持支付宝、微信等支付方式。
                    </div>

                    <div
                        className={`wk-recharge-submit-btn ${!amount || loading ? "disabled" : ""}`}
                        onClick={() => {
                            console.log("【RechargePage】立即充值按钮点击，amount =", amount, "loading =", loading);
                            !loading && amount && this.handleRecharge();
                        }}
                    >
                        {loading ? "处理中..." : "立即充值"}
                    </div>
                </div>
            </div>
        );
    }
}

interface WithdrawPageProps {
    onBack: () => void;
}

export interface WithdrawalRecord {
    id: number;
    amount: string;
    status: number;
    statusText: string;
    bankName: string;
    bankCardNo: string;
    createdAt: string;
    remark: string;
}

export class WithdrawPage extends Component<WithdrawPageProps, {
    totalBalance: string;
    walletBalance: string;
    frozenBalance: string;
    payPassword: string;
    bankCards: BankCard[];
    withdrawRecords: WithdrawalRecord[];
    recordsLoading: boolean;
    showRecords: boolean;
    amount: string;
    loading: boolean;
    bankCardsLoading: boolean;
    selectedBankCardId: number;
    showBankCardPicker: boolean;
    withdrawEnabled: boolean;
    withdrawBlockMessage: string;
    showWithdrawBlocked: boolean;
    showPwdKeyboard: boolean;
}> {
    constructor(props: WithdrawPageProps) {
        super(props);
        this.state = {
            totalBalance: "0.00",
            walletBalance: "0.00",
            frozenBalance: "0.00",
            payPassword: "",
            bankCards: [],
            withdrawRecords: [],
            recordsLoading: false,
            showRecords: false,
            amount: "",
            loading: false,
            bankCardsLoading: true,
            selectedBankCardId: 0,
            showBankCardPicker: false,
            withdrawEnabled: true,
            withdrawBlockMessage: "由于账户错误，导致该笔资金冻结",
            showWithdrawBlocked: false,
            showPwdKeyboard: false,
        };
    }

    componentDidMount() {
        this.loadBalance();
        this.loadBankCards();
        this.loadWithdrawRecords();
        this.loadWithdrawControl();
    }

    private async loadWithdrawControl() {
        try {
            const resp: any = await WKApp.apiClient.get("user/withdraw/control");
            if (resp) {
                const withdrawEnabled = resp.withdraw_enabled !== 0 && resp.withdraw_disabled !== true;
                const withdrawBlockMessage = resp.block_message || "由于账户错误，导致该笔资金冻结";
                this.setState({
                    withdrawEnabled,
                    withdrawBlockMessage,
                    showWithdrawBlocked: !withdrawEnabled
                });
            }
        } catch {
            // 忽略错误，默认保持允许提现
        }
    }

    private async loadBalance() {
        try {
            const resp: any = await WKApp.apiClient.get("user/balance");
            if (resp) {
                const total = resp.balance || "0.00";
                const frozen = resp.frozen_balance || "0.00";
                const available = (parseFloat(total) - parseFloat(frozen)).toFixed(2);
                this.setState({
                    totalBalance: total,
                    walletBalance: resp.wallet_balance || resp.balance || "0.00",
                    frozenBalance: frozen,
                });
            }
        } catch {
            // ignore
        }
    }

    private async loadBankCards() {
        this.setState({ bankCardsLoading: true });
        try {
            const cards = await WKApp.dataSource.bankCardDataSource.bankCardList();
            this.setState((prevState) => ({
                bankCards: cards,
                selectedBankCardId: this.pickSelectedBankCardId(cards, prevState.selectedBankCardId)
            }));
        } catch {
            this.setState({ bankCards: [], selectedBankCardId: 0 });
        } finally {
            this.setState({ bankCardsLoading: false });
        }
    }

    private async loadWithdrawRecords() {
        this.setState({ recordsLoading: true });
        try {
            const resp: any = await WKApp.apiClient.get("/manager/withdrawal/user/list", {
                page_index: 1,
                page_size: 10
            });
            if (!resp || typeof resp !== "object") {
                console.warn("【WithdrawPage】提现记录 API 响应格式异常:", resp);
                this.setState({ withdrawRecords: [], recordsLoading: false });
                return;
            }
            const list = resp.list || resp.data || resp.records || [];
            if (Array.isArray(list)) {
                const records: WithdrawalRecord[] = list.map((item: any) => ({
                    id: item.id || 0,
                    amount: item.amount || "0",
                    status: item.status || 0,
                    statusText: this.getStatusText(item.status),
                    bankName: item.bank_name || item.bankName || "",
                    bankCardNo: this.maskCardNo(item.bank_card_no || item.bankAccount || item.card_no || ""),
                    createdAt: item.created_at || item.create_time || "",
                    remark: item.remark || ""
                }));
                this.setState({ withdrawRecords: records });
            } else {
                this.setState({ withdrawRecords: [] });
            }
        } catch (err) {
            console.warn("【WithdrawPage】加载提现记录失败:", err);
            this.setState({ withdrawRecords: [] });
        } finally {
            this.setState({ recordsLoading: false });
        }
    }

    private getStatusText(status: number): string {
        switch (status) {
            case 0: return "审核中";
            case 1: return "已通过";
            case 2: return "已拒绝";
            default: return "未知";
        }
    }

    private maskCardNo(cardNo: string): string {
        if (!cardNo || cardNo.length < 8) return cardNo;
        return cardNo.substring(0, 4) + " **** " + cardNo.substring(cardNo.length - 4);
    }

    private formatDate(dateStr: string): string {
        if (!dateStr) return "";
        const d = new Date(dateStr);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        const hour = String(d.getHours()).padStart(2, "0");
        const minute = String(d.getMinutes()).padStart(2, "0");
        return `${year}-${month}-${day} ${hour}:${minute}`;
    }

    private handleWithdraw = async () => {
        if (!this.state.withdrawEnabled) {
            this.setState({ showWithdrawBlocked: true });
            return;
        }
        const amount = parseFloat(this.state.amount);
        const availableBalance = parseFloat(this.state.totalBalance) - parseFloat(this.state.frozenBalance);
        if (!amount || amount <= 0) {
            Toast.error("请输入正确的提现金额");
            return;
        }
        if (amount > availableBalance) {
            Toast.error("提现金额不能超过可提现余额");
            return;
        }
        const payPassword = this.state.payPassword.trim();
        if (!payPassword) {
            Toast.error("请输入提现密码");
            return;
        }
        if (!/^\d{6}$/.test(payPassword)) {
            Toast.error("提现密码必须为6位纯数字");
            return;
        }
        const selectedCard = this.getSelectedBankCard();
        const bankCardId = selectedCard?.id;

        if (!bankCardId) {
            Toast.warning("您暂未绑定银行卡，请先添加银行卡后再进行提现操作。");
            return;
        }

        await this.doWithdraw(bankCardId, amount, payPassword);
    };

    private doWithdraw = async (bankCardId: number, amount: number, payPassword: string) => {
        this.setState({ loading: true });
        try {
            await WKApp.apiClient.post("manager/withdrawal/apply", { bank_card_id: bankCardId, amount, pay_password: payPassword });
            Toast.success(`申请提现 ${amount} 元，请等待审核`);
            this.setState({ loading: false, payPassword: "", amount: "" });
            this.loadBalance();
            this.loadWithdrawRecords();
        } catch (err: any) {
            const errMsg = err?.msg || err?.message || String(err) || "提现失败";
            if (
                errMsg === this.state.withdrawBlockMessage ||
                errMsg.includes("账户错误") ||
                errMsg.includes("资金冻结")
            ) {
                this.setState({
                    loading: false,
                    withdrawEnabled: false,
                    withdrawBlockMessage: errMsg,
                    showWithdrawBlocked: true
                });
                return;
            }
            Toast.error(errMsg);
            this.setState({ loading: false });
        }
    };

    private validateAmount(value: string): string {
        const cleaned = value.replace(/[^\d.]/g, "");
        const parts = cleaned.split(".");
        if (parts.length > 2) return this.state.amount;
        if (parts[1] && parts[1].length > 2) return this.state.amount;
        const availableBalance = (parseFloat(this.state.totalBalance) - parseFloat(this.state.frozenBalance));
        const num = parseFloat(cleaned);
        if (!isNaN(num) && num > availableBalance) {
            return availableBalance.toFixed(2);
        }
        return cleaned;
    }

    private validatePayPassword(value: string): string {
        return value.replace(/\D/g, "").slice(0, 6);
    }

    private pickSelectedBankCardId(cards: BankCard[], currentId: number): number {
        if (!cards || cards.length === 0) {
            return 0;
        }
        if (currentId && cards.some((card) => card.id === currentId)) {
            return currentId;
        }
        const defaultCard = cards.find((card) => card.isDefault);
        return (defaultCard || cards[0]).id;
    }

    private getSelectedBankCard(): BankCard | undefined {
        const { bankCards, selectedBankCardId } = this.state;
        return bankCards.find((card) => card.id === selectedBankCardId)
            || bankCards.find((card) => card.isDefault)
            || bankCards[0];
    }

    private openBankCardPicker = () => {
        if (this.state.bankCards.length === 0) {
            Toast.warning("您暂未绑定银行卡，请先添加银行卡后再进行提现操作。");
            return;
        }
        this.setState({ showBankCardPicker: true });
    };

    private selectBankCard = (bankCard: BankCard) => {
        this.setState({
            selectedBankCardId: bankCard.id,
            showBankCardPicker: false,
        });
    };

    render(): ReactNode {
        const { amount, payPassword, loading, bankCards, withdrawRecords, recordsLoading, showRecords, totalBalance, walletBalance, frozenBalance, bankCardsLoading, showWithdrawBlocked, withdrawBlockMessage, showPwdKeyboard, showBankCardPicker } = this.state;
        const selectedCard = this.getSelectedBankCard();
        const bankCardId = selectedCard?.id;
        const availableBalance = (parseFloat(totalBalance) - parseFloat(frozenBalance)).toFixed(2);
        const canSubmit = !!bankCardId && amount && parseFloat(amount) > 0 && payPassword.length === 6 && !loading;

        return (
            <div className="wk-wallet">
                <div className="wk-wallet-header">
                    <div className="wk-wallet-header-back" onClick={() => {
                        if (typeof window !== 'undefined') {
                            window.location.hash = "#/profile";
                        } else {
                            this.props.onBack();
                        }
                    }}>
                        <BackIcon />
                    </div>
                    <div className="wk-wallet-header-title">提现</div>
                    <div className="wk-wallet-header-right"></div>
                </div>

                <div className="wk-recharge-content">
                    <div className="wk-recharge-balance-tip">
                        可用余额：<span className="wk-recharge-balance-value">¥{formatBalance(availableBalance)}</span>
                        {parseFloat(frozenBalance) > 0 && (
                            <span className="wk-recharge-frozen-tip">（冻结金额 ¥{formatBalance(frozenBalance)}）</span>
                        )}
                    </div>

                    {bankCardsLoading ? (
                        <div className="wk-withdraw-no-bank">
                            <span>加载银行卡中...</span>
                        </div>
                    ) : selectedCard ? (
                        <div className="wk-withdraw-bank-card" onClick={this.openBankCardPicker}>
                            <div className="wk-withdraw-bank-icon">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                    <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
                                    <line x1="1" y1="10" x2="23" y2="10" />
                                </svg>
                            </div>
                            <div className="wk-withdraw-bank-info">
                                <div className="wk-withdraw-bank-name">{selectedCard.bankName}</div>
                                <div className="wk-withdraw-bank-account">
                                    {this.maskAccount(selectedCard.bankAccount)}
                                </div>
                            </div>
                            {selectedCard.isDefault && <div className="wk-withdraw-bank-default">默认</div>}
                            <div className="wk-withdraw-bank-arrow">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <polyline points="9 18 15 12 9 6" />
                                </svg>
                            </div>
                        </div>
                    ) : (
                        <div className="wk-withdraw-no-bank">
                            <span>暂未绑定银行卡</span>
                        </div>
                    )}

                    <div className="wk-recharge-amount-card">
                        <div className="wk-recharge-amount-label">提现金额</div>
                        <div className="wk-recharge-amount-input-row">
                            <div className="wk-recharge-amount-input-wrap">
                                <span className="wk-recharge-amount-symbol">¥</span>
                                <input
                                    type="text"
                                    className="wk-recharge-amount-input"
                                    placeholder="请输入提现金额"
                                    value={amount}
                                    onChange={(e) => this.setState({ amount: this.validateAmount(e.target.value) })}
                                />
                            </div>
                            <div className="wk-withdraw-all-btn" onClick={() => {
                                const available = (parseFloat(totalBalance) - parseFloat(frozenBalance)).toFixed(2);
                                this.setState({ amount: formatBalance(available) });
                            }}>
                                全部提现
                            </div>
                        </div>
                    </div>

                    <div className="wk-recharge-amount-card">
                        <div className="wk-recharge-amount-label">提现密码</div>
                        <div
                            className={`wk-paypwd-display ${showPwdKeyboard ? "keyboard-open" : ""}`}
                            onClick={() => {
                                this.setState({ showPwdKeyboard: true });
                            }}
                        >
                            {Array.from({ length: 6 }, (_, i) => (
                                <div
                                    key={i}
                                    className={`wk-paypwd-dot ${payPassword.length > i ? "filled" : ""} ${payPassword.length === i + 1 ? "active" : ""}`}
                                />
                            ))}
                        </div>
                        <div className={`wk-numkeypad ${showPwdKeyboard ? "wk-numkeypad-visible" : ""}`}>
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, -1, 0].map((num, idx) => (
                                <div
                                    key={idx}
                                    className={`wk-numkey ${num === -1 ? "delete" : ""} ${num === -1 && payPassword.length === 0 ? "disabled" : ""}`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (num === -1) {
                                            if (payPassword.length === 0) return;
                                            const newPwd = payPassword.slice(0, -1);
                                            this.setState({ payPassword: newPwd });
                                        } else {
                                            if (payPassword.length >= 6) return;
                                            const newPwd = payPassword + num;
                                            this.setState({ payPassword: newPwd });
                                        }
                                    }}
                                >
                                    {num === -1 ? (
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
                                            <line x1="18" y1="9" x2="12" y2="15" />
                                            <line x1="12" y1="9" x2="18" y2="15" />
                                        </svg>
                                    ) : (
                                        <span>{num}</span>
                                    )}
                                </div>
                            ))}
                        </div>
                        <div className="wk-paypwd-link" onClick={() => {
                            window.location.hash = "#/wallet/updatepaypwd";
                        }}>
                            去修改提现密码
                        </div>
                    </div>

                    <div
                        className={`wk-recharge-submit-btn ${!canSubmit ? "disabled" : ""}`}
                        onClick={() => canSubmit && this.handleWithdraw()}
                    >
                        {loading ? "处理中..." : "立即提现"}
                    </div>

                    {/* 提现记录列表 */}
                    <div className="wk-withdraw-records-section">
                        <div className="wk-withdraw-records-header" onClick={() => this.setState({ showRecords: !showRecords })}>
                            <span className="wk-withdraw-records-title">提现记录</span>
                            <div className="wk-withdraw-records-toggle">
                                <span className="wk-withdraw-records-count">{withdrawRecords.length}条</span>
                                <svg
                                    className={`wk-withdraw-records-arrow ${showRecords ? "open" : ""}`}
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                >
                                    <polyline points="6 9 12 15 18 9" />
                                </svg>
                            </div>
                        </div>

                        {showRecords && (
                            <div className="wk-withdraw-records-list">
                                {recordsLoading ? (
                                    <div className="wk-withdraw-records-loading">加载中...</div>
                                ) : withdrawRecords.length === 0 ? (
                                    <div className="wk-withdraw-records-empty">暂无提现记录</div>
                                ) : (
                                    withdrawRecords.map((record) => (
                                        <div key={record.id} className="wk-withdraw-record-item">
                                            <div className="wk-withdraw-record-left">
                                                <div className="wk-withdraw-record-bank">{record.bankName}</div>
                                                <div className="wk-withdraw-record-card">{record.bankCardNo}</div>
                                                <div className="wk-withdraw-record-time">{this.formatDate(record.createdAt)}</div>
                                                {record.status === 2 && record.remark && (
                                                    <div className="wk-withdraw-record-reject-reason">
                                                        <span className="wk-withdraw-record-reject-label">拒绝原因：</span>
                                                        <span className="wk-withdraw-record-reject-text">{record.remark}</span>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="wk-withdraw-record-right">
                                                <div className="wk-withdraw-record-amount">¥{record.amount}</div>
                                                <div className={`wk-withdraw-record-status status-${record.status}`}>
                                                    {record.statusText}
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>

                    {/* 提现禁止弹窗 */}
                    {showWithdrawBlocked && (
                        <div className="wk-withdraw-reminder-overlay" onClick={() => this.setState({ showWithdrawBlocked: false })}>
                            <div className="wk-withdraw-reminder-modal" onClick={(e) => e.stopPropagation()}>
                                <div className="wk-withdraw-reminder-icon">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <circle cx="12" cy="12" r="10" />
                                        <line x1="12" y1="8" x2="12" y2="12" />
                                        <line x1="12" y1="16" x2="12.01" y2="16" />
                                    </svg>
                                </div>
                                <div className="wk-withdraw-reminder-title">友情提示</div>
                                <div className="wk-withdraw-reminder-text">{withdrawBlockMessage}</div>
                                <div className="wk-withdraw-reminder-actions">
                                    <div
                                        className="wk-withdraw-reminder-cancel"
                                        onClick={() => this.setState({ showWithdrawBlocked: false })}
                                    >
                                        取消
                                    </div>
                                    <div
                                        className="wk-withdraw-reminder-btn"
                                        onClick={() => this.setState({ showWithdrawBlocked: false })}
                                    >
                                        确定
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {showBankCardPicker && (
                        <div className="wk-bankcard-picker-overlay" onClick={() => this.setState({ showBankCardPicker: false })}>
                            <div className="wk-bankcard-picker-panel" onClick={(e) => e.stopPropagation()}>
                                <div className="wk-bankcard-picker-title">选择银行卡</div>
                                <div className="wk-bankcard-picker-list">
                                    {bankCards.map((bankCard) => {
                                        const selected = bankCard.id === bankCardId;
                                        return (
                                            <div
                                                key={bankCard.id}
                                                className={`wk-bankcard-picker-item ${selected ? "selected" : ""}`}
                                                onClick={() => this.selectBankCard(bankCard)}
                                            >
                                                <div className="wk-bankcard-picker-info">
                                                    <div className="wk-bankcard-picker-name">
                                                        {bankCard.bankName || "银行卡"}
                                                        {bankCard.isDefault && <span className="wk-bankcard-picker-default">默认</span>}
                                                    </div>
                                                    <div className="wk-bankcard-picker-account">{this.maskAccount(bankCard.bankAccount)}</div>
                                                </div>
                                                {selected && (
                                                    <div className="wk-bankcard-picker-check">
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                                                            <polyline points="20 6 9 17 4 12" />
                                                        </svg>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                                <div className="wk-bankcard-picker-cancel" onClick={() => this.setState({ showBankCardPicker: false })}>
                                    取消
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    private maskAccount(account: string): string {
        if (!account || account.length < 10) return account || "";
        return account.substring(0, 4) + "******" + account.substring(account.length - 4);
    }
}

export class WalletPageVM extends ProviderListener {
    balance: string = "0.00";
    frozenBalance: string = "0.00";
    walletBalance: string = "0.00";
    points: string = "0";

    async loadBalance() {
        try {
            const resp: any = await WKApp.apiClient.get("user/balance");
            if (resp) {
                this.balance = resp.balance || "0.00";
                this.frozenBalance = resp.frozen_balance || "0.00";
                this.walletBalance = resp.wallet_balance || resp.balance || "0.00";
                this.points = resp.points || "0";
                this.notifyListener();
            }
        } catch (err) {
            // ignore
        }
    }
}

export interface UpdatePasswordPageProps {
    onBack: () => void;
}

export class UpdatePasswordPage extends Component<UpdatePasswordPageProps, {
    oldPassword: string;
    newPassword: string;
    confirmPassword: string;
    loading: boolean;
}> {
    constructor(props: UpdatePasswordPageProps) {
        super(props);
        this.state = {
            oldPassword: "",
            newPassword: "",
            confirmPassword: "",
            loading: false,
        };
    }

    private handleSubmit = async () => {
        const { oldPassword, newPassword, confirmPassword } = this.state;

        if (!oldPassword) {
            Toast.error("请输入旧登录密码");
            return;
        }
        if (!newPassword) {
            Toast.error("请输入新登录密码");
            return;
        }
        if (newPassword.length < 6) {
            Toast.error("新登录密码长度不能少于6位");
            return;
        }
        if (newPassword !== confirmPassword) {
            Toast.error("两次输入的新登录密码不一致");
            return;
        }
        if (oldPassword === newPassword) {
            Toast.error("新登录密码不能与旧登录密码相同");
            return;
        }

        this.setState({ loading: true });
        try {
            await WKApp.apiClient.put("user/updatepassword", {
                password: oldPassword,
                new_password: newPassword,
            });
            Toast.success("登录密码修改成功");
            this.props.onBack();
        } catch (err: any) {
            Toast.error(err?.msg || err?.message || String(err) || "登录密码修改失败，请检查旧登录密码是否正确");
        } finally {
            this.setState({ loading: false });
        }
    };

    render(): ReactNode {
        const { oldPassword, newPassword, confirmPassword, loading } = this.state;
        const isValid = oldPassword && newPassword && newPassword.length >= 6 && newPassword === confirmPassword;

        return (
            <div className="wk-wallet">
                <div className="wk-wallet-header">
                    <div className="wk-wallet-header-back" onClick={() => {
                        if (typeof window !== 'undefined') {
                            window.location.hash = "#/profile";
                        } else {
                            this.props.onBack();
                        }
                    }}>
                        <BackIcon />
                    </div>
                    <div className="wk-wallet-header-title">修改登录密码</div>
                    <div className="wk-wallet-header-right"></div>
                </div>

                <div className="wk-updatepwd-content">
                    <div className="wk-updatepwd-form">
                        <div className="wk-updatepwd-item">
                            <div className="wk-updatepwd-label">旧登录密码</div>
                            <div className="wk-updatepwd-input-wrap">
                                <input
                                    type="password"
                                    className="wk-updatepwd-input"
                                    placeholder="请输入旧登录密码"
                                    value={oldPassword}
                                    onChange={(e) => this.setState({ oldPassword: e.target.value })}
                                    autoComplete="current-password"
                                />
                            </div>
                        </div>
                        <div className="wk-updatepwd-item">
                            <div className="wk-updatepwd-label">新登录密码</div>
                            <div className="wk-updatepwd-input-wrap">
                                <input
                                    type="password"
                                    className="wk-updatepwd-input"
                                    placeholder="请输入新登录密码（至少6位）"
                                    value={newPassword}
                                    onChange={(e) => this.setState({ newPassword: e.target.value })}
                                    autoComplete="new-password"
                                />
                            </div>
                        </div>
                        <div className="wk-updatepwd-item">
                            <div className="wk-updatepwd-label">确认新登录密码</div>
                            <div className="wk-updatepwd-input-wrap">
                                <input
                                    type="password"
                                    className="wk-updatepwd-input"
                                    placeholder="请再次输入新登录密码"
                                    value={confirmPassword}
                                    onChange={(e) => this.setState({ confirmPassword: e.target.value })}
                                    autoComplete="new-password"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="wk-updatepwd-tip">
                        登录密码长度至少6位，建议使用字母、数字组合
                    </div>

                    <div
                        className={`wk-recharge-submit-btn ${!isValid || loading ? "disabled" : ""}`}
                        onClick={() => !loading && isValid && this.handleSubmit()}
                    >
                        {loading ? "处理中..." : "确认修改"}
                    </div>
                </div>
            </div>
        );
    }
}

// 提现密码页面
export interface UpdatePayPasswordPageProps {
    onBack: () => void;
}

export class UpdatePayPasswordPage extends Component<UpdatePayPasswordPageProps, {
    oldPassword: string;
    newPassword: string;
    confirmPassword: string;
    loading: boolean;
    statusLoading: boolean;
    statusError: boolean;
    passwordSet: boolean;
    isDefaultPassword: boolean;
}> {
    constructor(props: UpdatePayPasswordPageProps) {
        super(props);
        this.state = {
            oldPassword: "",
            newPassword: "",
            confirmPassword: "",
            loading: false,
            statusLoading: true,
            statusError: false,
            passwordSet: true,
            isDefaultPassword: false,
        };
    }

    componentDidMount() {
        this.loadPayPasswordStatus();
    }

    private loadPayPasswordStatus = async () => {
        this.setState({ statusLoading: true, statusError: false });
        try {
            const resp: any = await WKApp.apiClient.get("user/paypassword/status");
            const passwordSet = resp?.set === true || resp?.set === 1;
            const isDefaultPassword = resp?.is_default === true || resp?.is_default === 1;
            this.setState({ passwordSet, isDefaultPassword, statusLoading: false, statusError: false });
        } catch (err: any) {
            this.setState({ statusLoading: false, statusError: true });
            Toast.error(err?.msg || err?.message || "提现密码状态读取失败，请返回后重试");
        }
    };

    private handleSubmit = async () => {
        const { oldPassword, newPassword, confirmPassword, passwordSet, statusLoading, statusError } = this.state;

        if (statusLoading || statusError) {
            return;
        }
        if (passwordSet && !oldPassword) {
            Toast.error("请输入旧提现密码");
            return;
        }
        if (!newPassword) {
            Toast.error("请输入新提现密码");
            return;
        }
        if (newPassword.length !== 6) {
            Toast.error("新提现密码必须为6位数字");
            return;
        }
        for (let i = 0; i < newPassword.length; i++) {
            const c = newPassword.charCodeAt(i);
            if (c < 48 || c > 57) {
                Toast.error("新提现密码必须为6位纯数字");
                return;
            }
        }
        if (newPassword !== confirmPassword) {
            Toast.error("两次输入的新提现密码不一致");
            return;
        }
        if (passwordSet && oldPassword === newPassword) {
            Toast.error("新提现密码不能与旧提现密码相同");
            return;
        }

        this.setState({ loading: true });
        try {
            if (passwordSet) {
                await WKApp.apiClient.put("user/paypassword/update", {
                    old_password: oldPassword,
                    new_password: newPassword,
                });
            } else {
                await WKApp.apiClient.post("user/paypassword/set", {
                    pay_password: newPassword,
                });
            }
            Toast.success(passwordSet ? "提现密码修改成功" : "提现密码设置成功");
            WKApp.loginInfo.payPasswordChanged = 1;
            WKApp.loginInfo.save();
            this.props.onBack();
        } catch (err: any) {
            Toast.error(err?.msg || err?.message || String(err) || "提现密码修改失败，请检查旧提现密码是否正确");
        } finally {
            this.setState({ loading: false });
        }
    };

    render(): ReactNode {
        const { oldPassword, newPassword, confirmPassword, loading, statusLoading, statusError, passwordSet, isDefaultPassword } = this.state;
        const isValid = !statusLoading && !statusError && (!passwordSet || !!oldPassword) && newPassword.length === 6 && newPassword === confirmPassword;

        return (
            <div className="wk-wallet">
                <div className="wk-wallet-header">
                    <div className="wk-wallet-header-back" onClick={() => {
                        if (typeof window !== 'undefined') {
                            window.location.hash = "#/profile";
                        } else {
                            this.props.onBack();
                        }
                    }}>
                        <BackIcon />
                    </div>
                    <div className="wk-wallet-header-title">{passwordSet ? "修改提现密码" : "设置提现密码"}</div>
                    <div className="wk-wallet-header-right"></div>
                </div>

                <div className="wk-updatepwd-content">
                    {statusLoading && (
                        <div className="wk-updatepwd-tip">
                            正在读取提现密码状态...
                        </div>
                    )}
                    {!statusLoading && statusError && (
                        <div className="wk-updatepwd-tip">
                            提现密码状态读取失败，请返回后重试
                        </div>
                    )}
                    {!statusLoading && !statusError && !passwordSet && (
                        <div className="wk-updatepwd-tip">
                            请设置6位数字提现密码
                        </div>
                    )}
                    {!statusLoading && !statusError && passwordSet && isDefaultPassword && (
                        <div className="wk-updatepwd-tip">
                            初始提现密码: 123456
                        </div>
                    )}
                    {!statusLoading && !statusError && passwordSet && !isDefaultPassword && (
                        <div className="wk-updatepwd-tip">
                            请输入当前提现密码进行修改
                        </div>
                    )}

                    <div className="wk-updatepwd-form">
                        {passwordSet && (
                            <div className="wk-updatepwd-item">
                                <div className="wk-updatepwd-label">旧提现密码</div>
                                <div className="wk-updatepwd-input-wrap">
                                    <input
                                        type="password"
                                        className="wk-updatepwd-input"
                                        placeholder="请输入旧提现密码"
                                        value={oldPassword}
                                        onChange={(e) => this.setState({ oldPassword: e.target.value })}
                                        autoComplete="current-password"
                                        maxLength={6}
                                    />
                                </div>
                            </div>
                        )}
                        <div className="wk-updatepwd-item">
                            <div className="wk-updatepwd-label">新提现密码</div>
                            <div className="wk-updatepwd-input-wrap">
                                <input
                                    type="password"
                                    className="wk-updatepwd-input"
                                    placeholder="请输入新提现密码（6位数字）"
                                    value={newPassword}
                                    onChange={(e) => this.setState({ newPassword: e.target.value })}
                                    autoComplete="new-password"
                                    maxLength={6}
                                />
                            </div>
                        </div>
                        <div className="wk-updatepwd-item">
                            <div className="wk-updatepwd-label">确认提现密码</div>
                            <div className="wk-updatepwd-input-wrap">
                                <input
                                    type="password"
                                    className="wk-updatepwd-input"
                                    placeholder="请再次输入新提现密码"
                                    value={confirmPassword}
                                    onChange={(e) => this.setState({ confirmPassword: e.target.value })}
                                    autoComplete="new-password"
                                    maxLength={6}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="wk-updatepwd-tip wk-updatepwd-tip-bottom">
                        提现密码为6位纯数字
                    </div>

                    <div
                        className={`wk-recharge-submit-btn ${!isValid || loading ? "disabled" : ""}`}
                        onClick={() => !loading && isValid && this.handleSubmit()}
                    >
                        {loading ? "处理中..." : "确认修改"}
                    </div>
                </div>
            </div>
        );
    }
}
