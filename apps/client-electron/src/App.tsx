import React, { useState, useEffect, Component, ReactNode } from 'react';
import './index.css';
import './Layout/index.css';
import './Pages/Main/index.css';
import './Pages/Main/tab_normal_screen.css';
import { WKApp } from '@tsdaodao/base';
import { ConfigProvider } from '@douyinfe/semi-ui';
import { MainPage } from './Pages/Main';
import { WalletProvider, useWalletBalance, formatBalance } from '@tsdaodao/wallet/context';
import { WalletPage, RechargePage, WithdrawPage, UpdatePasswordPage } from '@tsdaodao/wallet';
import { BankCardList } from '@tsdaodao/bankcard';
import { BillListPage } from '@tsdaodao/bill';
import { Login } from '@tsdaodao/login';
import { Toast } from '@douyinfe/semi-ui';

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

  const handleLoginSuccess = () => {
    setIsLoggedIn(true);
  };

  const handleLogout = () => {
    WKApp.loginInfo.logout();
    WKApp.shared.logout();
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
