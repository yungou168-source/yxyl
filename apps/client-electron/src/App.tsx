import React, { useState, useEffect, Component, ReactNode } from 'react';
import './index.css';
import './Layout/index.css';
import './Pages/Main/index.css';
import './Pages/Main/tab_normal_screen.css';
import { WKApp } from '@tsdaodao/base';
import { ConfigProvider } from '@douyinfe/semi-ui';
import { MainPage } from './Pages/Main';
import { AccountSwitcher } from './Pages/AccountSwitcher';
import { WalletProvider, useWalletBalance, formatBalance } from '@tsdaodao/wallet/context';
import { WalletPage, RechargePage, WithdrawPage, UpdatePasswordPage } from '@tsdaodao/wallet';
import { BankCardList } from '@tsdaodao/bankcard';
import { BillListPage } from '@tsdaodao/bill';
import { Login } from '@tsdaodao/login';
import { Toast } from '@douyinfe/semi-ui';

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
    const logMsg = `[React ErrorBoundary] ${error.message}\nStack: ${error.stack}\nComponentStack: ${errorInfo.componentStack || 'N/A'}`;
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
  const [currentRoute, setCurrentRoute] = useState<AppRoute | null>(null);
  const [walletRoute, setWalletRoute] = useState<AppRoute | null>(null);
  const [showAccountSwitcher, setShowAccountSwitcher] = useState(false);

  useEffect(() => {
    const checkLogin = () => {
      const loggedIn = WKApp.loginInfo.isLogined();
      console.log("[DEBUG] App checkLogin - isLogined:", loggedIn, "uid:", WKApp.loginInfo.uid);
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

  const handleLoginSuccess = () => {
    setIsLoggedIn(true);
    // 注册账号信息到主进程，用于多账号管理
    registerProfileOnLogin();
  };

  /** 登录成功后向主进程注册账号信息 */
  const registerProfileOnLogin = async () => {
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
      console.log("[App] registerProfileOnLogin - currentUid from window:", currentUid, "real uid:", uid);

      const profileInfo: ProfileInfo = {
        uid,
        name: WKApp.loginInfo.name,
        lastLoginAt: Date.now(),
        token: WKApp.loginInfo.token,
        shortNo: WKApp.loginInfo.shortNo,
      };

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

  const handleLogout = async () => {
    // 非 Electron 环境跳过
    if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) {
      console.warn("[App] handleLogout: not in Electron or profileAPI unavailable, fallback to local logout");
      WKApp.loginInfo.logout();
      WKApp.shared.logout();
      return;
    }
    try {
      await window.profileAPI.logout();
    } catch (err) {
      console.error("[App] handleLogout failed:", err);
      // fallback: 本地登出
      WKApp.loginInfo.logout();
      WKApp.shared.logout();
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
                width: 360,
                maxWidth: '90vw',
              }}>
                <Login onLoginSuccess={handleLoginSuccess} />
              </div>
            </div>
          ) : walletRoute !== null ? (
            <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
              <div style={{ height: 44, background: '#fff', borderBottom: '1px solid #eee', display: 'flex', alignItems: 'center', padding: '0 16px', flexShrink: 0 }}>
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
                {walletRoute === 'bankcard' && <BankCardList />}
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
