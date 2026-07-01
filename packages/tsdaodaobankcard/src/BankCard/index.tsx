import { WKApp, BankCard, Bank, ProviderListener } from "@tsdaodao/base";
import React, { Component, ReactNode, useEffect, useRef } from "react";
import { BankCardListVM } from "./vm";
import { Spin, Toast } from "@douyinfe/semi-ui";
import "./index.css";

const BackIcon = () => (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="15 18 9 12 15 6" />
    </svg>
);

const AddIcon = () => (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
);

const EmptyBankCardIcon = () => (
    <svg viewBox="0 0 24 24" width="80" height="80" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
        <line x1="1" y1="10" x2="23" y2="10" />
    </svg>
);

interface AddBankCardModalState {
    visible: boolean;
    bankList: Bank[];
    selectedBank: Bank | null;
    bankAccount: string;
    accountName: string;
    phone: string;
    isDefault: boolean;
    loading: boolean;
    bankLoading: boolean;
}

interface BankCardListProps {
    onBack?: () => void;
}

// ===== 自定义 Modal Portal =====
interface CustomModalProps {
    visible: boolean;
    title: string;
    onCancel: () => void;
    children: ReactNode;
    footer?: ReactNode;
}

function CustomModal({ visible, title, onCancel, children, footer }: CustomModalProps) {
    const overlayRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (visible) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [visible]);

    if (!visible) return null;

    return (
        <div
            className="custom-modal-overlay"
            ref={overlayRef}
            onClick={(e) => {
                if (e.target === overlayRef.current) onCancel();
            }}
        >
            <div className="custom-modal-box">
                <div className="custom-modal-header">
                    <div className="custom-modal-title">{title}</div>
                    <div className="custom-modal-close" onClick={onCancel}>
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="18" y1="6" x2="6" y2="18"/>
                            <line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                    </div>
                </div>
                <div className="custom-modal-body">{children}</div>
                {footer && <div className="custom-modal-footer">{footer}</div>}
            </div>
        </div>
    );
}

// ===== 自定义确认弹窗 =====
interface ConfirmModalProps {
    visible: boolean;
    title: string;
    content: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
    onCancel: () => void;
    danger?: boolean;
}

function ConfirmModal({ visible, title, content, confirmText = "确定", cancelText = "取消", onConfirm, onCancel, danger }: ConfirmModalProps) {
    useEffect(() => {
        if (visible) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [visible]);

    if (!visible) return null;

    return (
        <div className="custom-modal-overlay" onClick={(e) => {
            if (e.currentTarget === e.target) onCancel();
        }}>
            <div className="custom-confirm-box">
                <div className="custom-confirm-title">{title}</div>
                <div className="custom-confirm-content">{content}</div>
                <div className="custom-confirm-actions">
                    <button className="custom-confirm-btn-cancel" onClick={onCancel}>{cancelText}</button>
                    <button className={`custom-confirm-btn-ok ${danger ? "danger" : ""}`} onClick={onConfirm}>{confirmText}</button>
                </div>
            </div>
        </div>
    );
}

export class BankCardList extends Component<BankCardListProps, AddBankCardModalState> {
    private vm: BankCardListVM = new BankCardListVM();
    // 确认弹窗状态
    private confirmModal = {
        visible: false,
        title: "",
        content: "",
        onOk: () => {},
        danger: false,
    };

    constructor(props: {}) {
        super(props);
        this.state = {
            visible: false,
            bankList: [],
            selectedBank: null,
            bankAccount: "",
            accountName: "",
            phone: "",
            isDefault: false,
            loading: false,
            bankLoading: false,
        };
    }

    componentDidMount() {
        this.vm.loadBankCards().then(() => {
            this.forceUpdate();
        });
    }

    private maskBankAccount(account: string): string {
        if (!account || account.length < 10) return account || "";
        return (
            account.substring(0, 4) +
            "******" +
            account.substring(account.length - 4)
        );
    }

    private handleEdit(bankCard: BankCard) {
        if (typeof window !== 'undefined') {
            const cardToEncode = {
                ...bankCard,
                bankAccount: bankCard.bankAccount.replace(/\s/g, ""),
            };
            const encoded = btoa(JSON.stringify(cardToEncode));
            window.location.hash = `#/bankcard/edit?data=${encoded}`;
        } else {
            WKApp.routeLeft.push(<BankCardEditPageWrapper bankCard={bankCard} />);
        }
    }

    private async openAddModal() {
        this.setState({ visible: true, bankLoading: true });
        try {
            const banks = await WKApp.dataSource.bankCardDataSource.bankList();
            this.setState({ bankList: banks });
        } catch {
            this.setState({ bankList: [] });
        } finally {
            this.setState({ bankLoading: false });
        }
    }

    private closeAddModal() {
        this.setState({
            visible: false,
            selectedBank: null,
            bankAccount: "",
            accountName: "",
            phone: "",
            isDefault: false,
            loading: false,
        });
    }

    private validateBankAccount(value: string): string {
        const cleaned = value.replace(/\D/g, "");
        if (cleaned.length > 19) return this.state.bankAccount;
        return cleaned;
    }

    private preventBankAccountClipboardInput = (event: React.SyntheticEvent) => {
        event.preventDefault();
    };

    private preventBankAccountBeforeInput = (event: React.FormEvent<HTMLInputElement>) => {
        const nativeEvent = event.nativeEvent as InputEvent;
        if (
            nativeEvent.inputType === "insertFromPaste" ||
            nativeEvent.inputType === "insertFromDrop" ||
            nativeEvent.inputType === "insertReplacementText"
        ) {
            event.preventDefault();
        }
    };

    private validatePhone(value: string): string {
        const cleaned = value.replace(/\D/g, "");
        if (cleaned.length > 11) return this.state.phone;
        return cleaned;
    }

    private formatBankAccount(value: string): string {
        const cleaned = value.replace(/\D/g, "");
        const parts = [];
        for (let i = 0; i < cleaned.length; i += 4) {
            parts.push(cleaned.substring(i, i + 4));
        }
        return parts.join(" ");
    }

    private get canSubmit(): boolean {
        const { selectedBank, bankAccount, accountName, phone } = this.state;
        if (!selectedBank) return false;
        const cleanAccount = bankAccount.replace(/\s/g, "");
        if (!cleanAccount || cleanAccount.length < 15) return false;
        // 姓名：2-4个汉字
        const chineseCount = (accountName.match(/[\u4e00-\u9fa5]/g) || []).length;
        if (chineseCount < 2 || chineseCount > 4) return false;
        // 手机号：11位且符合格式
        const cleanPhone = phone.replace(/\D/g, "");
        if (!/^1[3-9]\d{9}$/.test(cleanPhone)) return false;
        return true;
    }

    private async handleSubmit() {
        if (!this.canSubmit) return;
        const { selectedBank, bankAccount, accountName, phone, isDefault } = this.state;

        this.setState({ loading: true });
        try {
            await WKApp.dataSource.bankCardDataSource.bankCardAdd({
                bankName: selectedBank!.name,
                bankAccount: bankAccount.replace(/\s/g, ""),
                accountName,
                phone,
                isDefault,
            });
            Toast.success("添加成功");
            this.closeAddModal();
            this.vm.loadBankCards().then(() => this.forceUpdate());
        } catch (err: any) {
            console.error("添加银行卡失败:", err);
            Toast.error(err?.msg || err?.message || String(err) || "添加失败，请重试");
        } finally {
            this.setState({ loading: false });
        }
    }

    private showConfirm(title: string, content: string, onOk: () => void, danger = false) {
        this.confirmModal = { visible: true, title, content, onOk, danger };
        this.forceUpdate();
    }

    private closeConfirm() {
        this.confirmModal.visible = false;
        this.forceUpdate();
    }

    private handleBankSelect(value: string) {
        const bank = this.state.bankList.find(b => String(b.id) === value) || null;
        this.setState({ selectedBank: bank });
    }

    render(): ReactNode {
        const vm = this.vm;
        const { visible, bankList, selectedBank, bankAccount, accountName, phone, isDefault, loading, bankLoading } = this.state;
        const { visible: confirmVisible, title: confirmTitle, content: confirmContent, onOk: confirmOk, danger } = this.confirmModal;

        return (
            <div className="wk-bankcard-list">

                <div className="wk-bankcard-header">
                    <div
                        className="wk-bankcard-header-back"
                        onClick={() => {
                            if (typeof window !== 'undefined') {
                                if (this.props.onBack) {
                                    this.props.onBack();
                                } else {
                                    window.history.back();
                                }
                            } else {
                                WKApp.routeLeft.pop();
                            }
                        }}
                    >
                        <BackIcon />
                    </div>
                    <div className="wk-bankcard-header-title">银行卡</div>
                    <div
                        className="wk-bankcard-header-add"
                        onClick={() => this.openAddModal()}
                    >
                        <AddIcon />
                    </div>
                </div>

                <div className="wk-bankcard-content">
                    {vm.loading ? (
                        <div className="wk-bankcard-loading">
                            <Spin size="large" />
                        </div>
                    ) : vm.bankCards.length === 0 ? (
                        <div className="wk-bankcard-empty">
                            <div className="wk-bankcard-empty-icon">
                                <EmptyBankCardIcon />
                            </div>
                            <div className="wk-bankcard-empty-text">暂无银行卡</div>
                            <div
                                className="wk-bankcard-empty-add-btn"
                                onClick={() => this.openAddModal()}
                            >
                                添加银行卡
                            </div>
                        </div>
                    ) : (
                        <div className="wk-bankcard-items">
                            {vm.bankCards.map((bankCard: BankCard) => (
                                <div
                                    key={bankCard.id}
                                    className="wk-bankcard-item"
                                    onClick={() => this.handleEdit(bankCard)}
                                >
                                    <div className="wk-bankcard-item-header">
                                        <div className="wk-bankcard-item-bankname">
                                            {bankCard.bankName || "银行卡"}
                                        </div>
                                        {bankCard.isDefault && (
                                            <div className="wk-bankcard-item-default">
                                                默认
                                            </div>
                                        )}
                                    </div>
                                    <div className="wk-bankcard-item-account">
                                        {this.maskBankAccount(bankCard.bankAccount)}
                                    </div>
                                    <div className="wk-bankcard-item-footer">
                                        <div className="wk-bankcard-item-name">
                                            {bankCard.accountName}
                                        </div>
                                        <div className="wk-bankcard-item-actions">
                                            {!bankCard.isDefault && (
                                                <div
                                                    className="wk-bankcard-item-action-btn"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        this.showConfirm(
                                                            "设为默认",
                                                            `确定将「${bankCard.bankName}」设为默认银行卡？`,
                                                            () => { this.closeConfirm(); vm.setDefaultBankCard(bankCard); }
                                                        );
                                                    }}
                                                >
                                                    设为默认
                                                </div>
                                            )}
                                            <div
                                                className="wk-bankcard-item-action-btn wk-bankcard-item-action-delete"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    this.showConfirm(
                                                        "删除银行卡",
                                                        `确定删除「${bankCard.bankName}」(${this.maskBankAccount(bankCard.bankAccount)})？`,
                                                        () => { this.closeConfirm(); this.vm.deleteBankCard(bankCard).then(() => this.forceUpdate()); },
                                                        true
                                                    );
                                                }}
                                            >
                                                删除
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* 添加银行卡弹窗 - 使用自定义 Modal */}
                <CustomModal
                    visible={visible}
                    title="添加银行卡"
                    onCancel={() => this.closeAddModal()}
                >
                    {bankLoading ? (
                        <div style={{ textAlign: "center", padding: "32px 0" }}>
                            <Spin size="large" />
                            <div style={{ marginTop: 12, color: "#999", fontSize: 13 }}>加载中...</div>
                        </div>
                    ) : (
                        <div className="add-bankcard-form">
                            <div className="add-bankcard-field">
                                <select
                                    className="add-bankcard-input add-bankcard-select"
                                    value={selectedBank ? String(selectedBank.id) : ""}
                                    onChange={(e) => this.handleBankSelect(e.target.value)}
                                    disabled={loading}
                                    style={{
                                        appearance: "none",
                                        WebkitAppearance: "none",
                                        background: "#fafafa url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\") no-repeat right 14px center",
                                        paddingRight: "36px",
                                        cursor: "pointer",
                                    }}
                                >
                                    <option value="">请选择开户银行</option>
                                    {bankList.map((bank) => (
                                        <option key={bank.id} value={String(bank.id)}>
                                            {bank.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="add-bankcard-field">
                                <input
                                    type="text"
                                    className="add-bankcard-input"
                                    placeholder="银行卡号"
                                    value={bankAccount}
                                    onPaste={this.preventBankAccountClipboardInput}
                                    onDrop={this.preventBankAccountClipboardInput}
                                    onBeforeInput={this.preventBankAccountBeforeInput}
                                    onChange={(e) => {
                                        const cleaned = this.validateBankAccount(e.target.value);
                                        const formatted = this.formatBankAccount(cleaned);
                                        this.setState({ bankAccount: formatted });
                                    }}
                                    disabled={loading}
                                    maxLength={23}
                                    inputMode="numeric"
                                />
                            </div>

                            <div className="add-bankcard-field">
                                <input
                                    type="text"
                                    className="add-bankcard-input"
                                    placeholder="姓名"
                                    value={accountName}
                                    onChange={(e) => {
                                        // 只允许输入汉字，最多4个
                                        const chineseOnly = e.target.value.replace(/[^\u4e00-\u9fa5]/g, "").slice(0, 4);
                                        this.setState({ accountName: chineseOnly });
                                    }}
                                    disabled={loading}
                                    maxLength={4}
                                />
                            </div>

                            <div className="add-bankcard-field">
                                <input
                                    type="tel"
                                    className="add-bankcard-input"
                                    placeholder="手机号"
                                    value={phone}
                                    onChange={(e) => {
                                        const cleaned = this.validatePhone(e.target.value);
                                        this.setState({ phone: cleaned });
                                    }}
                                    disabled={loading}
                                    maxLength={11}
                                    inputMode="numeric"
                                />
                            </div>

                            <div className="add-bankcard-switch-row">
                                <div className="add-bankcard-label">设为默认</div>
                                <div
                                    className={`add-bankcard-switch ${isDefault ? "active" : ""}`}
                                    onClick={() => !loading && this.setState({ isDefault: !isDefault })}
                                >
                                    <div className="add-bankcard-switch-dot" />
                                </div>
                            </div>

                            <div className="add-bankcard-actions">
                                <button
                                    className={`add-bankcard-btn-confirm ${this.canSubmit && !loading ? "active" : ""}`}
                                    onClick={() => this.handleSubmit()}
                                    disabled={!this.canSubmit || loading}
                                >
                                    {loading ? "提交中..." : "确定"}
                                </button>
                            </div>
                        </div>
                    )}
                </CustomModal>

                {/* 确认弹窗 */}
                <ConfirmModal
                    visible={confirmVisible}
                    title={confirmTitle}
                    content={confirmContent}
                    onConfirm={confirmOk}
                    onCancel={() => this.closeConfirm()}
                    danger={danger}
                />
            </div>
        );
    }
}

// PC端编辑银行卡页面的包装组件（供 PC 端 routeLeft.push 使用）
class BankCardEditPageWrapper extends Component<{ bankCard: BankCard }> {
    render() {
        const { BankCardEditPage } = require("./BankCardEdit");
        return <BankCardEditPage bankCard={this.props.bankCard} />;
    }
}
