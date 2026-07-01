import { WKApp, BankCard } from "@tsdaodao/base";
import { Toast } from "@douyinfe/semi-ui";
import React, { Component, ReactNode } from "react";
import { Switch, Input } from "@douyinfe/semi-ui";
import "./index.css";

const BackIcon = () => (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="15 18 9 12 15 6" />
    </svg>
);

interface BankCardEditPageProps {
    bankCard?: BankCard;
}

interface BankCardEditPageState {
    bankName: string;
    bankAccount: string;
    accountName: string;
    phone: string;
    isDefault: boolean;
    loading: boolean;
}

export class BankCardEditPage extends Component<
    BankCardEditPageProps,
    BankCardEditPageState
> {
    constructor(props: BankCardEditPageProps) {
        super(props);
        const { bankCard } = props;
        this.state = {
            bankName: bankCard?.bankName || "",
            bankAccount: bankCard?.bankAccount || "",
            accountName: bankCard?.accountName || "",
            phone: bankCard?.phone || "",
            isDefault: bankCard?.isDefault || false,
            loading: false,
        };
    }

    private get canSubmit(): boolean {
        const { bankName, bankAccount, accountName, phone } = this.state;
        const cleanAccount = bankAccount.replace(/\s/g, "");
        if (!bankName.trim()) return false;
        if (!cleanAccount || cleanAccount.length < 16) return false;
        if (!accountName.trim()) return false;
        if (!phone.trim() || !/^1[3-9]\d{9}$/.test(phone)) return false;
        return true;
    }

    private validateBankAccount(value: string): string {
        const cleaned = value.replace(/\D/g, "");
        if (cleaned.length > 19) return this.state.bankAccount;
        return cleaned;
    }

    private validatePhone(value: string): string {
        const cleaned = value.replace(/\D/g, "");
        if (cleaned.length > 11) return this.state.phone;
        return cleaned;
    }

    private async handleSubmit() {
        if (!this.canSubmit) {
            Toast.error("请填写完整信息");
            return;
        }
        const { bankName, bankAccount, accountName, phone, isDefault } = this.state;
        const { bankCard } = this.props;
        const cleanAccount = bankAccount.replace(/\s/g, "");

        this.setState({ loading: true });
        try {
            if (bankCard) {
                await WKApp.dataSource.bankCardDataSource.bankCardUpdate(bankCard.id, {
                    bankName,
                    bankAccount: cleanAccount,
                    accountName,
                    phone,
                    isDefault,
                });
                Toast.success("修改成功");
            } else {
                await WKApp.dataSource.bankCardDataSource.bankCardAdd({
                    bankName,
                    bankAccount: cleanAccount,
                    accountName,
                    phone,
                    isDefault,
                });
                Toast.success("添加成功");
            }
            if (typeof window !== 'undefined') {
                window.history.back();
            } else {
                WKApp.routeLeft.pop();
            }
        } catch (err: any) {
            Toast.error(err?.msg || err?.message || String(err) || (bankCard ? "修改失败" : "添加失败"));
        } finally {
            this.setState({ loading: false });
        }
    }

    private formatBankAccount(value: string): string {
        const cleaned = value.replace(/\D/g, "");
        const parts = [];
        for (let i = 0; i < cleaned.length; i += 4) {
            parts.push(cleaned.substring(i, i + 4));
        }
        return parts.join(" ");
    }

    private handleBankAccountChange(value: string) {
        const cleaned = this.validateBankAccount(value);
        const formatted = this.formatBankAccount(cleaned);
        this.setState({ bankAccount: formatted });
    }

    private preventBankAccountClipboardInput = (event: React.SyntheticEvent) => {
        event.preventDefault();
    };

    private preventBankAccountBeforeInput = (event: React.FormEvent) => {
        const nativeEvent = event.nativeEvent as InputEvent;
        if (
            nativeEvent.inputType === "insertFromPaste" ||
            nativeEvent.inputType === "insertFromDrop" ||
            nativeEvent.inputType === "insertReplacementText"
        ) {
            event.preventDefault();
        }
    };

    render(): ReactNode {
        const { bankName, bankAccount, accountName, phone, isDefault, loading } =
            this.state;
        const { bankCard } = this.props;
        const isEdit = !!bankCard;

        return (
            <div className="wk-bankcard-edit">
                <div className="wk-bankcard-edit-header">
                    <div
                        className="wk-bankcard-edit-back"
                        onClick={() => {
                            if (typeof window !== 'undefined') {
                                window.history.back();
                            } else {
                                WKApp.routeLeft.pop();
                            }
                        }}
                    >
                        <BackIcon />
                    </div>
                    <div className="wk-bankcard-edit-title">
                        {isEdit ? "编辑银行卡" : "添加银行卡"}
                    </div>
                    <div
                        className={`wk-bankcard-edit-submit ${this.canSubmit ? "active" : ""}`}
                        onClick={() => !loading && this.handleSubmit()}
                    >
                        {loading ? "提交中..." : "提交"}
                    </div>
                </div>

                <div className="wk-bankcard-edit-form">
                    <div className="wk-bankcard-edit-field">
                        <div className="wk-bankcard-edit-label">开户行</div>
                        <div className="wk-bankcard-edit-input">
                            <Input
                                value={bankName}
                                placeholder="请输入开户银行名称"
                                onChange={(value) =>
                                    this.setState({ bankName: value })
                                }
                                disabled={loading}
                            />
                        </div>
                    </div>

                    <div className="wk-bankcard-edit-field">
                        <div className="wk-bankcard-edit-label">卡号</div>
                        <div className="wk-bankcard-edit-input">
                            <Input
                                value={bankAccount}
                                placeholder="请输入银行卡号"
                                onPaste={this.preventBankAccountClipboardInput}
                                onDrop={this.preventBankAccountClipboardInput}
                                onBeforeInput={this.preventBankAccountBeforeInput}
                                onChange={(value) => this.handleBankAccountChange(value)}
                                disabled={loading}
                                mode="password"
                            />
                        </div>
                    </div>

                    <div className="wk-bankcard-edit-field">
                        <div className="wk-bankcard-edit-label">持卡人姓名</div>
                        <div className="wk-bankcard-edit-input">
                            <Input
                                value={accountName}
                                placeholder="请输入持卡人姓名"
                                onChange={(value) =>
                                    this.setState({ accountName: value })
                                }
                                disabled={loading}
                            />
                        </div>
                    </div>

                    <div className="wk-bankcard-edit-field">
                        <div className="wk-bankcard-edit-label">手机号</div>
                        <div className="wk-bankcard-edit-input">
                            <Input
                                value={phone}
                                placeholder="请输入银行预留手机号"
                                onChange={(value) => {
                                    const cleaned = this.validatePhone(value);
                                    this.setState({ phone: cleaned });
                                }}
                                disabled={loading}
                                mode="password"
                            />
                        </div>
                    </div>

                    <div className="wk-bankcard-edit-field wk-bankcard-edit-field-switch">
                        <div className="wk-bankcard-edit-label">设为默认</div>
                        <div className="wk-bankcard-edit-switch">
                            <Switch
                                checked={isDefault}
                                onChange={(checked) =>
                                    this.setState({ isDefault: checked })
                                }
                                disabled={loading}
                            />
                        </div>
                    </div>
                </div>

                <div className="wk-bankcard-edit-tip">
                    请确保填写的信息与银行预留信息一致，以免影响提现功能。
                </div>
            </div>
        );
    }
}
