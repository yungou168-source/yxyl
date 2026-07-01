
import React, { Component } from "react";
import { Button, Toast, Avatar, Spin } from '@douyinfe/semi-ui';
import './login.css'
import { WKApp, Provider } from "@tsdaodao/base"
import { LoginType, LoginVM } from "./login_vm";
import classNames from "classnames";

type LoginState = {
    passwordVisible: boolean;
    registerPasswordVisible: boolean;
    confirmPasswordVisible: boolean;
    savedProfiles: SavedProfile[];
    loadingProfiles: boolean;
    prefillPending: boolean;
}

type SavedProfile = {
    uid: string;
    name?: string;
    avatar?: string;
    lastLoginAt: number;
    token?: string;
    shortNo?: string;
}

type LoginProps = {
    onLoginSuccess?: () => void
    prefillUsername?: string
    prefillPassword?: string
}

class Login extends Component<LoginProps, LoginState> {
    constructor(props: any) {
        super(props);
        this.state = {
            passwordVisible: false,
            registerPasswordVisible: false,
            confirmPasswordVisible: false,
            savedProfiles: [],
            loadingProfiles: true,
        };
    }

    componentDidMount() {
        // 如果有预填凭证（URL 参数传入），在 VM 就绪后自动登录
        const { prefillUsername, prefillPassword } = this.props;
        if (prefillUsername || prefillPassword) {
            this.setState({ prefillPending: true });
        }
        this.loadSavedProfiles();
    }

    componentDidUpdate(prevProps: LoginProps, prevState: LoginState) {
        // 当 _vm 就绪（首次渲染完成）且有待处理的预填凭证时，自动登录
        // 关键修复：使用 vm 实例稳定性检测替代 vmReady 状态
        const prevVm = (prevState as any)._vm;
        const currentVm = (this as any)._vm;
        if (this.state.prefillPending && !prevVm && currentVm) {
            const vm = currentVm as LoginVM;
            const { prefillUsername, prefillPassword } = this.props;
            if (prefillUsername) vm.username = prefillUsername;
            if (prefillPassword) vm.password = prefillPassword;
            this.setState({ prefillPending: false });
            // Electron 环境：自动触发登录
            const isElectron = typeof window !== 'undefined' && !!(window as any).__POWERED_ELECTRON__;
            if (isElectron) {
                setTimeout(async () => {
                    if (!vm.username || !vm.password) return;
                    let fullPhone = vm.username;
                    if (fullPhone.length === 11 && fullPhone.substring(0, 1) === "1") {
                        fullPhone = `0086${fullPhone}`;
                    } else if (!fullPhone.startsWith("+") && !fullPhone.startsWith("00")) {
                        fullPhone = `00${fullPhone}`;
                    }
                    try {
                        await vm.requestLoginWithUsernameAndPwd(fullPhone, vm.password);
                    } catch (err: any) {
                        console.error("[Login] Auto login failed:", err);
                    }
                }, 100);
            }
        }
    }

    async loadSavedProfiles() {
        try {
            // 使用 __POWERED_ELECTRON__ 检测 Electron 环境
            if (typeof window !== 'undefined' && (window as any).__POWERED_ELECTRON__ && (window as any).profileAPI) {
                const profiles = await (window as any).profileAPI.list().catch((err: any) => {
                    console.error("[Login] profileAPI.list failed:", err);
                    return [];
                });
                // 过滤掉临时 uid，只显示已保存的正式账号
                const saved = (Array.isArray(profiles) ? profiles : []).filter((p: SavedProfile) => p && p.uid && !p.uid.startsWith('__new__'));
                this.setState({ savedProfiles: saved, loadingProfiles: false });
            } else {
                this.setState({ savedProfiles: [], loadingProfiles: false });
            }
        } catch (err) {
            console.error("[Login] loadSavedProfiles failed:", err);
            this.setState({ savedProfiles: [], loadingProfiles: false });
        }
    }

    handlePhoneInput = (e: React.FormEvent<HTMLInputElement>) => {
        const input = e.target as HTMLInputElement;
        let value = input.value.replace(/\D/g, '');
        if (value.length > 11) {
            value = value.slice(0, 11);
        }
        const vm = (this as any)._vm as LoginVM;
        if (vm) {
            vm.username = value;
        }
    };

    onPhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const vm = (this as any)._vm as LoginVM;
        if (vm) {
            vm.username = e.target.value;
        }
    };

    togglePasswordVisible = () => {
        this.setState(prev => ({ passwordVisible: !prev.passwordVisible }));
    };

    toggleRegisterPasswordVisible = () => {
        this.setState(prev => ({ registerPasswordVisible: !prev.registerPasswordVisible }));
    };

    toggleConfirmPasswordVisible = () => {
        this.setState(prev => ({ confirmPasswordVisible: !prev.confirmPasswordVisible }));
    };

    handleRegisterPhoneInput = (e: React.FormEvent<HTMLInputElement>) => {
        const input = e.target as HTMLInputElement;
        let value = input.value.replace(/\D/g, '');
        if (value.length > 11) {
            value = value.slice(0, 11);
        }
        input.value = value;
        const event = { ...e, target: input };
        const vm = (this as any)._vm as LoginVM;
        if (vm) {
            vm.registerPhone = value;
            vm.registerPhoneChecked = false;
            vm.registerPhoneAvailable = false;
            vm.checkUsernameAvailable(value);
        }
    };

    /** 快速切换到已保存的账号（自动填充并登录） */
    handleQuickLogin = async (profile: SavedProfile) => {
        if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
            Toast.error("非客户端环境，无法切换账号");
            return;
        }
        try {
            // 获取已保存的凭证（用户名+密码）
            let credentials: { username?: string; password?: string } | null = null;
            try {
                credentials = await (window as any).profileAPI.getCredentials(profile.uid);
            } catch (e) {
                console.warn("[Login] getCredentials failed:", e);
            }

            if (!credentials || !credentials.username || !credentials.password) {
                // 没有记住密码，则创建新窗口让用户输入
                const result = await (window as any).profileAPI.createNewWindow().catch((err: any) => {
                    console.error("[Login] createNewWindow failed:", err);
                    return { success: false, error: "新建窗口失败" };
                });
                if (!result || !result.success) {
                    Toast.error((result as any)?.error || "新建窗口失败");
                }
                return;
            }

            // 记住密码：自动填充凭证到 VM 并自动登录
            const vm = (this as any)._vm as LoginVM;
            if (!vm) {
                Toast.error("登录组件未就绪");
                return;
            }

            vm.username = credentials.username;
            vm.password = credentials.password;
            this.setState({});

            // 等待 UI 更新后自动触发登录
            setTimeout(async () => {
                try {
                    let fullPhone = credentials!.username || "";
                    if (fullPhone.length === 11 && fullPhone.substring(0, 1) === "1") {
                        fullPhone = `0086${fullPhone}`;
                    } else if (!fullPhone.startsWith("+") && !fullPhone.startsWith("00")) {
                        fullPhone = `00${fullPhone}`;
                    }
                    await vm.requestLoginWithUsernameAndPwd(fullPhone, credentials!.password || "");
                } catch (err: any) {
                    Toast.error(err?.msg || err?.message || "登录失败");
                }
            }, 100);
        } catch (err) {
            console.error("[Login] handleQuickLogin failed:", err);
            Toast.error("切换账号失败");
        }
    };

    /** 新建账号窗口 */
    handleCreateNewAccount = async () => {
        if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
            Toast.error("非客户端环境，无法新建账号窗口");
            return;
        }
        try {
            const result = await (window as any).profileAPI.createNewWindow().catch((err: any) => {
                console.error("[Login] createNewWindow failed:", err);
                return { success: false, error: "新建窗口失败" };
            });
            if (!result || !result.success) {
                Toast.error((result as any)?.error || "新建窗口失败");
            }
        } catch (err) {
            console.error("[Login] handleCreateNewAccount failed:", err);
        }
    };

    getDisplayName(profile: SavedProfile): string {
        return profile.name || profile.shortNo || profile.uid || '未知账号';
    }

    formatLastLogin(timestamp: number): string {
        if (!timestamp) return '';
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now.getTime() - date.getTime();
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        if (days === 0) return '今天';
        if (days === 1) return '昨天';
        if (days < 7) return `${days}天前`;
        return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
    }

    render() {
        const { savedProfiles, loadingProfiles } = this.state;

        return <Provider create={() => {
            const vm = new LoginVM();
            (this as any)._vm = vm;
            vm.onLoginSuccess = this.props.onLoginSuccess;
            return vm;
        }} render={(vm: LoginVM) => {
            const showLogin = vm.panelType === "login";
            const showRegister = vm.panelType === "register";

            // 使用 __POWERED_ELECTRON__ 检测 Electron 环境
            const isElectron = typeof window !== 'undefined' && !!(window as any).__POWERED_ELECTRON__;

            return <div className="wk-login">
                <div className="wk-login-content">
                    {/* 已保存账号快捷登录区域 */}
                    {isElectron && (
                        <div className="wk-login-saved-accounts" style={{
                            marginBottom: 16,
                            padding: '12px',
                            background: '#FAFAFA',
                            borderRadius: 8,
                            border: '1px solid #EEE',
                        }}>
                            <div style={{ fontSize: 12, color: '#999', marginBottom: 8 }}>
                                已保存的账号
                            </div>
                            {loadingProfiles ? (
                                <div style={{ display: 'flex', justifyContent: 'center', padding: 8 }}>
                                    <Spin />
                                </div>
                            ) : savedProfiles.length === 0 ? (
                                <div style={{ textAlign: 'center', color: '#CCC', fontSize: 13, padding: '4px 0' }}>
                                    暂无已保存账号
                                </div>
                            ) : (
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    {savedProfiles.slice(0, 4).map((profile) => (
                                        <div
                                            key={profile.uid}
                                            onClick={() => this.handleQuickLogin(profile)}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 6,
                                                padding: '6px 12px',
                                                background: '#FFF',
                                                border: '1px solid #EEE',
                                                borderRadius: 20,
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                            }}
                                            title={`最后登录: ${this.formatLastLogin(profile.lastLoginAt)}`}
                                        >
                                            <Avatar size="extra-small" style={{ background: '#E46342', color: '#FFF' }}>
                                                {this.getDisplayName(profile).charAt(0)}
                                            </Avatar>
                                            <span style={{ fontSize: 13, color: '#333', maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {this.getDisplayName(profile)}
                                            </span>
                                        </div>
                                    ))}
                                    {savedProfiles.length > 4 && (
                                        <div
                                            onClick={this.handleCreateNewAccount}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                padding: '6px 12px',
                                                background: '#FFF',
                                                border: '1px dashed #DDD',
                                                borderRadius: 20,
                                                cursor: 'pointer',
                                                fontSize: 13,
                                                color: '#999',
                                            }}
                                        >
                                            +{savedProfiles.length - 4} 更多
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Login Panel */}
                    <div className={classNames("wk-login-panel", showLogin ? "wk-login-panel-active" : "wk-login-panel-hidden")}>
                        <div className="wk-login-panel-logo">
                            <img src={`${process.env.PUBLIC_URL}/logo.png`} alt="logo" onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                            }} />
                        </div>
                        <div className="wk-login-panel-title">颐享养老</div>
                        <div className="wk-login-panel-form">
                            <div className="wk-login-form-group">
                                <div className="wk-login-input-wrapper">
                                    <span className="wk-login-input-prefix">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
                                        </svg>
                                    </span>
                                    <input
                                        type="text"
                                        maxLength={11}
                                        placeholder="请输入手机号"
                                        className="wk-login-input-phone"
                                        value={vm.username || ""}
                                        onChange={this.handlePhoneInput}
                                        autoComplete="tel"
                                    />
                                    {vm.username && vm.username.length > 0 && (
                                        <span className="wk-login-input-clear" onClick={(e: React.MouseEvent) => {
                                            const input = (e.currentTarget.previousSibling as HTMLInputElement);
                                            if (input) {
                                                input.value = '';
                                                input.dispatchEvent(new Event('input', { bubbles: true }));
                                                vm.username = '';
                                            }
                                        }}>
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                <line x1="18" y1="6" x2="6" y2="18"/>
                                                <line x1="6" y1="6" x2="18" y2="18"/>
                                            </svg>
                                        </span>
                                    )}
                                </div>
                                {vm.username && vm.username.length > 0 && vm.username.length !== 11 && (
                                    <div className="wk-login-input-hint wk-login-input-hint-error">
                                        请输入11位手机号
                                    </div>
                                )}
                            </div>
                            <div className="wk-login-form-group">
                                <div className="wk-login-input-wrapper">
                                    <span className="wk-login-input-prefix">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                                            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                                        </svg>
                                    </span>
                                    <input
                                        type={this.state.passwordVisible ? "text" : "password"}
                                        placeholder="请输入密码"
                                        className="wk-login-input-password"
                                        value={vm.password || ""}
                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                            vm.password = e.target.value;
                                        }}
                                        onKeyDown={(e: React.KeyboardEvent) => {
                                            if (e.key === 'Enter') {
                                                (document.querySelector('.wk-login-content-form-ok') as HTMLButtonElement)?.click();
                                            }
                                        }}
                                        autoComplete="current-password"
                                    />
                                    <span className="wk-login-input-suffix" onClick={this.togglePasswordVisible}>
                                        {this.state.passwordVisible ? (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                                                <line x1="1" y1="1" x2="23" y2="23"/>
                                            </svg>
                                        ) : (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                                <circle cx="12" cy="12" r="3"/>
                                            </svg>
                                        )}
                                    </span>
                                </div>
                            </div>
                            <div className="wk-login-content-form-buttons">
                                <Button
                                    loading={vm.loginLoading}
                                    className="wk-login-content-form-ok"
                                    type='primary'
                                    theme='solid'
                                    onClick={async () => {
                                        if (!vm.username) {
                                            Toast.error("手机号不能为空！");
                                            return;
                                        }
                                        if (vm.username.length !== 11) {
                                            Toast.error("请输入11位有效手机号！");
                                            return;
                                        }
                                        if (!/^1[3-9]\d{9}$/.test(vm.username)) {
                                            Toast.error("手机号格式不正确！");
                                            return;
                                        }
                                        if (!vm.password) {
                                            Toast.error("密码不能为空！");
                                            return;
                                        }
                                        let fullPhone = vm.username;
                                        if (vm.username.length === 11 && vm.username.substring(0, 1) === "1") {
                                            fullPhone = `0086${vm.username}`;
                                        } else {
                                            if (vm.username.startsWith("+")) {
                                                fullPhone = `00${vm.username.substring(1)}`;
                                            } else if (!vm.username.startsWith("00")) {
                                                fullPhone = `00${vm.username}`;
                                            }
                                        }
                                        vm.requestLoginWithUsernameAndPwd(fullPhone, vm.password).catch((err: any) => {
            Toast.error(err?.msg || err?.message || String(err) || "登录失败，请检查账号密码");
                                        });
                                    }}
                                >
                                    登 录
                                </Button>
                            </div>
                        </div>
                        <div className="wk-login-panel-switch">
                            <button onClick={() => {
                                vm.panelType = "register";
                            }}>还没有账号？立即注册</button>
                        </div>
                    </div>

                    {/* Register Panel */}
                    <div className={classNames("wk-login-panel", showRegister ? "wk-login-panel-active" : "wk-login-panel-hidden")}>
                        <div className="wk-login-panel-logo">
                            <img src={`${process.env.PUBLIC_URL}/logo.png`} alt="logo" onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                            }} />
                        </div>
                        <div className="wk-login-panel-title">注册账号</div>
                        <div className="wk-login-panel-form">
                            <div className="wk-login-form-group">
                                <div className="wk-login-input-wrapper">
                                    <span className="wk-login-input-prefix">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                                            <circle cx="12" cy="7" r="4"/>
                                        </svg>
                                    </span>
                                    <input
                                        type="text"
                                        placeholder="请输入昵称"
                                        maxLength={20}
                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                            vm.registerName = e.target.value;
                                        }}
                                    />
                                </div>
                            </div>
                            <div className="wk-login-form-group">
                                <div className="wk-login-input-wrapper">
                                    <span className="wk-login-input-prefix">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
                                        </svg>
                                    </span>
                                    <input
                                        type="text"
                                        maxLength={11}
                                        placeholder="请输入手机号"
                                        onChange={this.handleRegisterPhoneInput}
                                    />
                                </div>
                                {vm.registerPhone && vm.registerPhone.length > 0 && vm.registerPhone.length !== 11 && (
                                    <div className="wk-login-input-hint wk-login-input-hint-error">
                                        请输入11位手机号
                                    </div>
                                )}
                                {vm.registerPhone && vm.registerPhone.length === 11 && vm.registerPhoneChecked && !vm.registerPhoneAvailable && (
                                    <div className="wk-login-input-hint wk-login-input-hint-error">
                                        该手机号已注册
                                    </div>
                                )}
                                {vm.registerPhone && vm.registerPhone.length === 11 && vm.registerPhoneChecked && vm.registerPhoneAvailable && (
                                    <div className="wk-login-input-hint wk-login-input-hint-success">
                                        该手机号可用
                                    </div>
                                )}
                            </div>
                            <div className="wk-login-form-group">
                                <div className="wk-login-input-wrapper">
                                    <span className="wk-login-input-prefix">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                                            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                                        </svg>
                                    </span>
                                    <input
                                        type={this.state.registerPasswordVisible ? "text" : "password"}
                                        placeholder="请输入密码（6位以上）"
                                        maxLength={20}
                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                            vm.registerPassword = e.target.value;
                                        }}
                                        autoComplete="new-password"
                                    />
                                    <span className="wk-login-input-suffix" onClick={this.toggleRegisterPasswordVisible}>
                                        {this.state.registerPasswordVisible ? (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                                                <line x1="1" y1="1" x2="23" y2="23"/>
                                            </svg>
                                        ) : (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                                <circle cx="12" cy="12" r="3"/>
                                            </svg>
                                        )}
                                    </span>
                                </div>
                            </div>
                            <div className="wk-login-form-group">
                                <div className="wk-login-input-wrapper">
                                    <span className="wk-login-input-prefix">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                                            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                                        </svg>
                                    </span>
                                    <input
                                        type={this.state.confirmPasswordVisible ? "text" : "password"}
                                        placeholder="请确认密码"
                                        maxLength={20}
                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                            vm.registerConfirmPassword = e.target.value;
                                        }}
                                        onKeyDown={(e: React.KeyboardEvent) => {
                                            if (e.key === 'Enter') {
                                                (document.querySelector('.wk-login-register-btn') as HTMLButtonElement)?.click();
                                            }
                                        }}
                                        autoComplete="new-password"
                                    />
                                    <span className="wk-login-input-suffix" onClick={this.toggleConfirmPasswordVisible}>
                                        {this.state.confirmPasswordVisible ? (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                                                <line x1="1" y1="1" x2="23" y2="23"/>
                                            </svg>
                                        ) : (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                                <circle cx="12" cy="12" r="3"/>
                                            </svg>
                                        )}
                                    </span>
                                </div>
                            </div>
                            <div className="wk-login-form-group">
                                <div className="wk-login-input-wrapper">
                                    <span className="wk-login-input-prefix">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                            <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                                            <circle cx="8.5" cy="7" r="4"/>
                                            <line x1="20" y1="8" x2="20" y2="14"/>
                                            <line x1="23" y1="11" x2="17" y2="11"/>
                                        </svg>
                                    </span>
                                    <input
                                        type="text"
                                        placeholder="请输入邀请码（选填）"
                                        maxLength={20}
                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                            vm.registerInviteCode = e.target.value;
                                        }}
                                        autoComplete="off"
                                    />
                                </div>
                            </div>
                            <div className="wk-login-content-form-buttons">
                                <Button
                                    loading={vm.registerLoading}
                                    className="wk-login-register-btn"
                                    type='primary'
                                    theme='solid'
                                    onClick={async () => {
                                        if (!vm.registerName || !vm.registerName.trim()) {
                                            Toast.error("请输入昵称！");
                                            return;
                                        }
                                        if (vm.registerName.trim().length < 2) {
                                            Toast.error("昵称至少2个字符！");
                                            return;
                                        }
                                        if (!vm.registerPhone) {
                                            Toast.error("请输入手机号！");
                                            return;
                                        }
                                        if (vm.registerPhone.length !== 11) {
                                            Toast.error("请输入11位有效手机号！");
                                            return;
                                        }
                                        if (!/^1[3-9]\d{9}$/.test(vm.registerPhone)) {
                                            Toast.error("手机号格式不正确！");
                                            return;
                                        }
                                        if (vm.registerPhoneChecked && !vm.registerPhoneAvailable) {
                                            Toast.error("该手机号已注册，请直接登录！");
                                            return;
                                        }
                                        if (vm.registerPhone.length === 11 && !vm.registerPhoneChecked) {
                                            Toast.error("正在检查手机号是否可用，请稍候...");
                                            return;
                                        }
                                        if (!vm.registerPassword) {
                                            Toast.error("请输入密码！");
                                            return;
                                        }
                                        if (vm.registerPassword.length < 6) {
                                            Toast.error("密码至少6位！");
                                            return;
                                        }
                                        if (!vm.registerConfirmPassword) {
                                            Toast.error("请确认密码！");
                                            return;
                                        }
                                        if (vm.registerPassword !== vm.registerConfirmPassword) {
                                            Toast.error("两次输入的密码不一致！");
                                            return;
                                        }

                                        vm.requestRegister(vm.registerName.trim(), vm.registerPhone, vm.registerPassword, vm.registerInviteCode?.trim() || '').catch((err: any) => {
                                            Toast.error(err?.msg || err?.message || String(err) || "注册失败，请稍后重试");
                                        });
                                    }}
                                >
                                    注 册
                                </Button>
                            </div>
                        </div>
                        <div className="wk-login-panel-switch">
                            <button onClick={() => {
                                vm.panelType = "login";
                            }}>已有账号？立即登录</button>
                        </div>
                    </div>
                </div>
            </div>
        }}>

        </Provider>
    }
}

export default Login
