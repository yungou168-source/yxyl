import React, { useState, useEffect, useCallback } from "react";
import "./index.css";
import { WKApp } from "@tsdaodao/base";
import WKAvatar from "@tsdaodao/base/src/Components/WKAvatar";
import { Channel, ChannelTypePerson } from "wukongimjssdk";
import { Toast, ConfigProvider } from "@douyinfe/semi-ui";
import { LandingPage, AdPopup } from "../App/LandingPage";
import { Login } from "@tsdaodao/login";
import { WalletPage, RechargePage, WithdrawPage, UpdatePasswordPage, UpdatePayPasswordPage } from "@tsdaodao/wallet";
import { BankCardList, BankCardEditPage } from "@tsdaodao/bankcard";
import { BillListPage } from "@tsdaodao/bill";
import { WalletProvider, useWalletBalance, formatBalance } from "@tsdaodao/wallet/context";

const AD_IMAGE_URL = '/ad.png';

// Tab type
type TabType = "home" | "profile";

// Hash route types for wallet pages
type WalletRoute = "main" | "recharge" | "withdraw" | "bankcard" | "bill" | "bankcardEdit" | "updatepwd" | "updatepaypwd";

// Parse bankcard edit param from hash (base64 encoded JSON)
function getBankCardFromHash(hash: string): { bankCard: any } | null {
  try {
    const match = hash.match(/bankcard\/edit(?:\?(.*))?$/);
    if (!match) return null;
    const params = new URLSearchParams(match[1] || "");
    const encoded = params.get("data");
    if (!encoded) return null;
    const decoded = atob(encoded);
    const bankCard = JSON.parse(decoded);
    return { bankCard };
  } catch {
    return null;
  }
}

// Get wallet route from hash
function getWalletRoute(hash: string): { page: WalletRoute | null; tab: TabType; editData: { bankCard: any } | null } {
  const path = hash.replace(/^#\/?/, "");
  // 404 redirect: invalid hash routes (non-empty, non-home, non-profile) that don't match any known route
  if (path && path !== "profile" && !path.startsWith("wallet") && !path.startsWith("bankcard/edit")) {
    window.location.replace("https://www.backback.org");
    return { page: null, tab: "home", editData: null };
  }
  if (path.startsWith("wallet")) {
    if (path === "wallet/recharge") return { page: "recharge", tab: "profile", editData: null };
    if (path === "wallet/withdraw") return { page: "withdraw", tab: "profile", editData: null };
    if (path === "wallet/bankcard") return { page: "bankcard", tab: "profile", editData: null };
    if (path === "wallet/bill") return { page: "bill", tab: "profile", editData: null };
    if (path === "wallet/updatepwd") return { page: "updatepwd", tab: "profile", editData: null };
    if (path === "wallet/updatepaypwd") return { page: "updatepaypwd", tab: "profile", editData: null };
    if (path === "wallet") return { page: "main", tab: "profile", editData: null };
  }
  if (path.startsWith("bankcard/edit")) {
    return { page: "bankcardEdit", tab: "profile", editData: getBankCardFromHash(hash) };
  }
  if (path === "profile") return { page: null, tab: "profile", editData: null };
  return { page: null, tab: "home", editData: null };
}

export default function AppLayout() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentTab, setCurrentTab] = useState<TabType>("home");
  const [showLogin, setShowLogin] = useState(false);
  const [walletRoute, setWalletRoute] = useState<WalletRoute | null>(null);
  const [editData, setEditData] = useState<{ bankCard: any } | null>(null);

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
      const { page, tab, editData } = getWalletRoute(window.location.hash);
      setWalletRoute(page);
      setEditData(editData);
      setCurrentTab(tab);
      // Guard: if navigating to a wallet page but not logged in, stay on profile/login
      if (page !== null && !WKApp.loginInfo.isLogined()) {
        setWalletRoute(null);
        setCurrentTab("profile");
      }
    };
    handleHashChange();
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const handleLoginSuccess = useCallback(() => {
    setIsLoggedIn(true);
    setShowLogin(false);
    setCurrentTab("home");
  }, []);

  const handleLogout = useCallback(async () => {
    if ((window as any).__POWERED_ELECTRON__ && (window as any).profileAPI) {
      try {
        WKApp.loginInfo.logout();
        WKApp.shared.logout({ reload: false });
        await (window as any).profileAPI.logoutReload();
      } catch (err) {
        console.error("[Layout] 退出登录失败:", err);
        WKApp.loginInfo.logout();
        WKApp.shared.logout({ reload: false });
        window.location.reload();
      }
    } else {
      WKApp.loginInfo.logout();
      WKApp.shared.logout();
    }
  }, []);

  const handleBackToProfile = useCallback(() => {
    window.history.back();
  }, []);

    return (
    <ConfigProvider>
      <WalletProvider>
        {isLoaded ? (
          showLogin || !isLoggedIn ? (
            <div className="app-layout">
              <div className={`app-layout-landing ${showLogin || !isLoggedIn ? "visible" : "hidden"}`}>
                <LandingPage />
              </div>
              <div className={`app-layout-login-overlay ${showLogin || !isLoggedIn ? "visible" : ""}`}>
                <div className="app-layout-login-container">
                  <Login onLoginSuccess={handleLoginSuccess} />
                </div>
              </div>
            </div>
          ) : (
            <div className="app-layout">
              <div className="app-layout-content">
                {currentTab === "home" ? (
                  <HomePage />
                ) : walletRoute !== null ? (
                  <WalletSubPages onBack={handleBackToProfile} editData={editData} />
                ) : (
                  <ProfilePage onLogout={handleLogout} />
                )}
              </div>
              <div className="app-layout-tabbar">
                <div
                  className={`app-layout-tabbar-item ${currentTab === "home" ? "active" : ""}`}
                  onClick={() => {
                    if (walletRoute !== null) {
                      setWalletRoute(null);
                      setCurrentTab("home");
                      window.location.hash = "";
                    } else {
                      setCurrentTab("home");
                    }
                  }}
                >
                  <div className="app-layout-tabbar-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                      <polyline points="9 22 9 12 15 12 15 22"/>
                    </svg>
                  </div>
                  <span className="app-layout-tabbar-label">首页</span>
                </div>
                <div
                  className={`app-layout-tabbar-item ${currentTab === "profile" ? "active" : ""}`}
                  onClick={() => {
                    if (walletRoute !== null) {
                      setWalletRoute(null);
                      setCurrentTab("profile");
                      window.location.hash = "#/profile";
                    } else {
                      setCurrentTab("profile");
                    }
                  }}
                >
                  <div className="app-layout-tabbar-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                      <circle cx="12" cy="7" r="4"/>
                    </svg>
                  </div>
                  <span className="app-layout-tabbar-label">我的</span>
                </div>
              </div>
            </div>
          )
        ) : (
          <div className="app-layout">
            <div className="app-layout-loading" />
          </div>
        )}
      </WalletProvider>
    </ConfigProvider>
  );
}

// HomePage - contains the 养老金每日提现 module
function HomePage() {
  return (
    <div className="app-layout-home">
      <AdPopup imageUrl={AD_IMAGE_URL} />
      <LandingPage />
    </div>
  );
}

// ProfilePage - 我的 page
function ProfilePage({ onLogout }: { onLogout: () => void }) {
  const loginInfo = WKApp.loginInfo;
  const { balance, loading, reload } = useWalletBalance();

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <div className="app-layout-profile">
      {/* Profile Header */}
      <div className="profile-header">
        <div className="profile-avatar">
          <WKAvatar
            channel={loginInfo.uid ? new Channel(loginInfo.uid, ChannelTypePerson) : undefined}
            style={{ width: "60px", height: "60px", borderRadius: "50%" }}
            fallbackName={loginInfo.name}
          />
        </div>
        <div className="profile-info">
          <div className="profile-name">{loginInfo.name || "用户"}</div>
          <div className="profile-phone">{loginInfo.shortNo ? `账号: ${loginInfo.shortNo}` : ""}</div>
        </div>
      </div>

      {/* Wallet Section */}
      <div className="profile-wallet-card">
        <div className="profile-wallet-balance-rows">
          <div className="profile-wallet-balance-item">
            <span className="profile-wallet-balance-label">冻结金额</span>
            <span className="profile-wallet-balance-frozen-value" onClick={(e) => e.stopPropagation()}>
              {loading ? "加载中..." : `¥${formatBalance(balance.frozenBalance)}`}
            </span>
          </div>
          <div className="profile-wallet-balance-item">
            <span className="profile-wallet-balance-label">可用余额</span>
            <span className="profile-wallet-balance-value" onClick={(e) => e.stopPropagation()}>
              {loading ? "加载中..." : `¥${formatBalance(Number(balance.balance) - Number(balance.frozenBalance))}`}
            </span>
          </div>
        </div>
        <div className="profile-wallet-actions">
          <div className="profile-wallet-action-btn profile-wallet-recharge-btn" onClick={(e) => {
            e.stopPropagation();
            Toast.info("充值功能暂未开放，请联系客服进行人工充值");
          }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <line x1="12" y1="5" x2="12" y2="19" />
              <polyline points="19 12 12 5 5 12" />
            </svg>
            充值
          </div>
          <div className="profile-wallet-action-btn profile-wallet-withdraw-btn" onClick={(e) => {
            e.stopPropagation();
            window.location.hash = "#/wallet/withdraw";
          }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="5 12 12 19 19 12" />
            </svg>
            提现
          </div>
        </div>
      </div>

      {/* Profile Menu List */}
      <div className="profile-menu">
        <div className="profile-menu-item" onClick={() => {
          window.location.hash = "#/wallet/bankcard";
        }}>
          <div className="profile-menu-item-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
              <line x1="1" y1="10" x2="23" y2="10" />
            </svg>
          </div>
          <span className="profile-menu-item-label">银行卡</span>
          <div className="profile-menu-item-arrow">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </div>
        </div>
        <div className="profile-menu-item" onClick={() => {
          window.location.hash = "#/wallet/bill";
        }}>
          <div className="profile-menu-item-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
          </div>
          <span className="profile-menu-item-label">账单</span>
          <div className="profile-menu-item-arrow">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </div>
        </div>
        <div className="profile-menu-item" onClick={() => {
          window.location.hash = "#/wallet/updatepwd";
        }}>
          <div className="profile-menu-item-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <span className="profile-menu-item-label">修改密码</span>
          <div className="profile-menu-item-arrow">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </div>
        </div>
        <div className="profile-menu-item" onClick={() => {
          window.location.hash = "#/wallet/updatepaypwd";
        }}>
          <div className="profile-menu-item-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 9.9-1" />
            </svg>
          </div>
          <span className="profile-menu-item-label">提现密码</span>
          <div className="profile-menu-item-arrow">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </div>
        </div>
        <div className="profile-menu-item" onClick={onLogout}>
          <div className="profile-menu-item-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </div>
          <span className="profile-menu-item-label">退出登录</span>
          <div className="profile-menu-item-arrow">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

// WalletSubPages - renders wallet sub-pages using context for real balance
function WalletSubPages({ onBack, editData }: { onBack: () => void; editData: { bankCard: any } | null }) {
  const path = window.location.hash.replace(/^#\/?/, "");

  if (path === "wallet/recharge") {
    return <RechargePage onBack={onBack} />;
  }
  if (path === "wallet/withdraw") {
    return <WithdrawPage onBack={onBack} />;
  }
  if (path === "wallet/bankcard") {
    return <BankCardList onBack={onBack} />;
  }
  if (path === "wallet/bill") {
    return <BillListPage />;
  }
  if (path === "wallet/updatepwd") {
    return <UpdatePasswordPage onBack={onBack} />;
  }
  if (path === "wallet/updatepaypwd") {
    return <UpdatePayPasswordPage onBack={onBack} />;
  }
  if (path === "bankcard/edit" || path.startsWith("bankcard/edit")) {
    return <BankCardEditPage bankCard={editData?.bankCard} />;
  }
  if (path === "wallet") {
    return <WalletPage />;
  }
  return null;
}
