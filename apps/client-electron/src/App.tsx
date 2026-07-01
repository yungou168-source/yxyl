import React, { useState, useEffect, Component, ReactNode } from 'react';
import './index.css';
import './Layout/index.css';
import './Pages/Main/index.css';
import './Pages/Main/tab_normal_screen.css';
import { WKApp } from '@tsdaodao/base';
import { ConfigProvider } from '@douyinfe/semi-ui';
import { MainPage } from './Pages/Main';
import { AccountSwitcher } from './Pages/AccountSwitcher';
import { WalletProvider } from '@tsdaodao/wallet/context';
import { WalletPage, RechargePage, WithdrawPage, UpdatePasswordPage } from '@tsdaodao/wallet';
import { BankCardList } from '@tsdaodao/bankcard';
import { BillListPage } from '@tsdaodao/bill';
import { Login } from '@tsdaodao/login';

/** 多账号 profile 信息结构，与主进程 profileManager.ts 保持一致 */
interface ProfileInfo {
  uid: string;
  name?: string;
  avatar?: string;
  lastLoginAt: number;
  token?: string;
  shortNo?: string;
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error(`[React ErrorBoundary] ${error.message}\nStack: ${error.stack}\nComponentStack: ${errorInfo.componentStack || 'N/A'}`);
    console.error('[React ErrorBoundary] Caught error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          background: '#f5f5f5',
          padding: 24,
          fontFamily: 'system-ui, sans-serif',
        }}>
          <div style={{ color: '#cc0000', fontSize: 18, fontWeight: 600, marginBottom: 12 }}>
            页面渲染出错
          </div>
          <div style={{ color: '#666', fontSize: 14, marginBottom: 8 }}>
            {this.state.error?.message}
          </div>
          <button
            onClick={() => window.location.reload()}
            style={{
              marginTop: 16,
              padding: '8px 24px',
              background: '#E46342',
              color: 'white',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 14,
            }}
          >
            刷新页面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

type AppRoute = 'main' | 'recharge' | 'withdraw' | 'bankcard' | 'bill' | 'updatepwd' | 'updatepaypwd';

function getRouteFromHash(): AppRoute | null {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash === 'wallet/recharge') return 'recharge';
  if (hash === 'wallet/withdraw') return 'withdraw';
  if (hash === 'wallet/bankcard') return 'bankcard';
  if (hash === 'wallet/bill') return 'bill';
  if (hash === 'wallet/updatepwd') return 'updatepwd';
  if (hash === 'wallet/updatepaypwd') return 'updatepaypwd';
  if (hash === 'wallet') return 'main';
  return null;
}

export default function App() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [walletRoute, setWalletRoute] = useState<AppRoute | null>(null);
  const [showAccountSwitcher, setShowAccountSwitcher] = useState(false);

  // 记住密码：从 URL 参数读取预填凭证
  const [prefillCredentials, setPrefillCredentials] = useState<{ username?: string; password?: string } | null>(null);

  useEffect(() => {
    // 从 URL 参数读取预填凭证（由主进程创建窗口时传入）
    const params = new URLSearchParams(window.location.search);
    const username = params.get("username") || undefined;
    const password = params.get("password") || undefined;
    if (username || password) {
      setPrefillCredentials({ username, password });
    }
  }, []);

  useEffect(() => {
    const checkLogin = () => {
      const loggedIn = WKApp.loginInfo.isLogined();
      setIsLoggedIn(loggedIn);
      setIsLoaded(true);
    };
    checkLogin();
    const interval = setInterval(checkLogin, 500);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      setWalletRoute(getRouteFromHash());
    };
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // 监听主进程发送的 "show-account-switcher" 消息（菜单点击"账号列表"时触发）
  useEffect(() => {
    // 仅在 Electron 环境下监听 IPC 消息
    if (!(window as any).__POWERED_ELECTRON__) return;

    const handleShowAccountSwitcher = () => {
      setShowAccountSwitcher(true);
    };

    (window as any).ipc?.on?.('show-account-switcher', handleShowAccountSwitcher);

    return () => {
      (window as any).ipc?.off?.('show-account-switcher', handleShowAccountSwitcher);
    };
  }, []);

  const handleLoginSuccess = (credentials?: { username?: string; password?: string }) => {
    setIsLoggedIn(true);
    registerProfileOnLogin(credentials);
  };

  /** 登录成功后向主进程注册账号信息 */
  const registerProfileOnLogin = async (credentials?: { username?: string; password?: string }) => {
    // 非 Electron 环境跳过
    if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
      console.warn("[App] registerProfileOnLogin: not in Electron or profileAPI unavailable, skip");
      return;
    }
    try {
      const uid = WKApp.loginInfo.uid;
      if (!uid) {
        console.warn("[App] registerProfileOnLogin: uid is empty, skip");
        return;
      }
      // 获取当前窗口的临时 uid（如果是新建账号窗口，URL 中的 uid 是 __new__{timestamp}）
      const currentUid = await window.profileAPI.getCurrentUid();
      console.log("[App] registerProfileOnLogin - currentUid from window:", currentUid, "real uid:", uid, "hasCredentials:", !!credentials);

      // 记住密码：仅在有凭证（用户名密码登录）时保存到当前 session 的 localStorage
      // localStorage 是 partition 级别的（每个 uid 一份），因此后续重新打开窗口也能读取
      const sid = WKApp.loginInfo.getSID();
      if (sid && credentials?.password) {
        localStorage.setItem(`pwd:${sid}`, credentials.password);
      }

      const profileInfo: ProfileInfo = {
        uid,
        name: WKApp.loginInfo.name,
        lastLoginAt: Date.now(),
        token: WKApp.loginInfo.token,
        shortNo: WKApp.loginInfo.shortNo,
        // 仅在确实有凭证时附带 credentials，主进程会保存到 credentials.json
        _credentials: credentials,
      } as any;

      // 关键修复：把登录态（token/name/shortNo/...）也保存到主进程（按真实 uid 持久化）。
      // 临时窗口关闭后真实 uid 窗口启动时，可通过 getLoginInfo 恢复登录态，
      // 避免"重新登录才能发送消息"的问题。
      try {
        await window.profileAPI.saveLoginInfo(uid, {
          appID: WKApp.loginInfo.appID,
          token: WKApp.loginInfo.token,
          shortNo: WKApp.loginInfo.shortNo,
          name: WKApp.loginInfo.name,
          sex: WKApp.loginInfo.sex,
          payPasswordChanged: WKApp.loginInfo.payPasswordChanged,
        });
        console.log("[App] Login info saved to main process for uid:", uid);
      } catch (err) {
        console.error("[App] Failed to save login info to main process:", err);
      }

      // 如果是新建账号窗口（临时 uid），需要主进程处理替换
      if (currentUid && currentUid.startsWith("__new__")) {
        console.log("[App] Detected new account window, requesting uid replacement:", currentUid, "->", uid);
        // 先注册到主进程
        await window.profileAPI.onLogin(profileInfo);
        // 请求主进程替换临时 uid（主进程记录映射，等渲染进程关闭窗口后自动重建）
        const replaced = await window.profileAPI.replaceTempUid(currentUid, uid);
        console.log("[App] Temp uid replacement registered:", replaced);
        // 关闭窗口（会触发主进程的 closed 事件，自动创建真实 uid 窗口）
        await window.profileAPI.closeWindow(currentUid);
        console.log("[App] Temp window closed, waiting for new window to open...");
      } else {
        // 已登录账号重新打开，或正常登录，直接注册
        await window.profileAPI.onLogin(profileInfo);
        console.log("[App] Profile registered:", uid);
      }
    } catch (err) {
      console.error("[App] registerProfileOnLogin failed:", err);
    }
  };

  const handleBack = () => {
    window.history.back();
  };

  if (!isLoaded) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#f5f5f5' }}>
        <div style={{ color: '#999', fontSize: 14 }}>加载中...</div>
      </div>
    );
  }

  return (
    <ConfigProvider>
      <ErrorBoundary>
        <WalletProvider>
          {/* 账号切换器弹窗 */}
          <AccountSwitcher
            visible={showAccountSwitcher}
            onClose={() => setShowAccountSwitcher(false)}
          />

          {!isLoggedIn ? (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100vh',
              background: 'linear-gradient(135deg, #8b0000, #cc0000)',
            }}>
              <div style={{
                background: 'white',
                borderRadius: 16,
                padding: '40px 32px',
                boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
                width: 520,
                maxWidth: '95vw',
              }}>
                <Login onLoginSuccess={handleLoginSuccess} prefillUsername={prefillCredentials?.username} prefillPassword={prefillCredentials?.password} />
              </div>
            </div>
          ) : walletRoute !== null ? (
            <div style={{ height: '100vh', overflow: 'auto' }}>
              <div style={{ display: 'none' }}>
                <button
                  onClick={handleBack}
                  style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '4px 8px', fontSize: 14, color: '#666' }}
                >
                  ← 返回
                </button>
                <span style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: 500, marginRight: 40 }}>
                  {walletRoute === 'main' ? '我的钱包' :
                   walletRoute === 'recharge' ? '充值' :
                   walletRoute === 'withdraw' ? '提现' :
                   walletRoute === 'bankcard' ? '银行卡' :
                   walletRoute === 'bill' ? '账单' :
                   walletRoute === 'updatepwd' ? '修改密码' :
                   walletRoute === 'updatepaypwd' ? '支付密码' : ''}
                </span>
              </div>
              <div style={{ flex: 1, overflow: 'auto' }}>
                {walletRoute === 'main' && <WalletPage />}
                {walletRoute === 'recharge' && <RechargePage onBack={handleBack} />}
                {walletRoute === 'withdraw' && <WithdrawPage onBack={handleBack} />}
                {walletRoute === 'bankcard' && <BankCardList onBack={handleBack} />}
                {walletRoute === 'bill' && <BillListPage />}
                {walletRoute === 'updatepwd' && <UpdatePasswordPage onBack={handleBack} />}
                {walletRoute === 'updatepaypwd' && <div style={{ padding: 20 }}>支付密码功能</div>}
              </div>
            </div>
          ) : (
            <MainPage />
          )}
        </WalletProvider>
      </ErrorBoundary>
    </ConfigProvider>
  );
}
