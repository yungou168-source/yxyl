import React from 'react';
import ReactDOM from 'react-dom';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import { BaseModule, WKApp } from '@tsdaodao/base';
import { LoginModule } from '@tsdaodao/login';
import { DataSourceModule } from '@tsdaodao/datasource';
import { ContactsModule } from '@tsdaodao/contacts';
import { BankCardModule } from '@tsdaodao/bankcard';
import { WalletModule } from '@tsdaodao/wallet';
import { BillModule } from '@tsdaodao/bill';

// Global error handlers for renderer process (browser-compatible version)
window.onerror = (message, source, lineno, colno, error) => {
  const err = `[RENDERER ERROR] ${message} at ${source}:${lineno}:${colno}\nStack: ${error?.stack || "no stack"}`;
  console.error(err);
  // Forward to main process log if available
  if ((window as any).__POWERED_ELECTRON__) {
    (window as any).ipc?.send?.('renderer-log', { level: 'error', msg: err });
  }
  return false;
};
window.onunhandledrejection = (event) => {
  const reasonStr = event.reason instanceof Error
    ? `${event.reason.message}\nStack: ${event.reason.stack}`
    : String(event.reason);
  const err = `[RENDERER UNHANDLED] Promise rejected: ${reasonStr}`;
  console.error(err);
  if ((window as any).__POWERED_ELECTRON__) {
    (window as any).ipc?.send?.('renderer-log', { level: 'error', msg: err });
  }
};

// API地址: 生产环境指向 www.backback.org，与 web 版保持一致
// 浏览器环境中强制使用生产 API
const apiURL =
  process.env.NODE_ENV === "development"
    ? "https://www.backback.org/v1/"
    : "https://www.backback.org/v1/";

// Browser-compatible logging
const log = (...args: any[]) => {
  console.log("[client-electron]", ...args);
};
const logErr = (...args: any[]) => {
  console.error("[client-electron]", ...args);
};

log("========== Renderer Starting ==========");
log(`API URL: ${apiURL}`);
log(`Is Electron: ${!!(window as any).__POWERED_ELECTRON__}`);
log(`Is Tauri: ${!!(window as any).__TAURI_IPC__}`);
log(`Node Env: ${process.env.NODE_ENV}`);

try {
  WKApp.apiClient.config.apiURL = apiURL;
  log("API URL configured");
} catch (e) {
  logErr("Failed to configure API URL:", e);
}

try {
  WKApp.apiClient.config.tokenCallback = () => WKApp.loginInfo.token;
  log("Token callback configured");
} catch (e) {
  logErr("Failed to configure token callback:", e);
}

try {
  WKApp.config.appVersion = `${process.env.REACT_APP_VERSION || "0.0.0"}`;
} catch (e) {
  logErr("Failed to set app version:", e);
}

try {
  WKApp.loginInfo.load();
  log("Login info loaded");
  log(`[DEBUG] LoginInfo - uid: "${WKApp.loginInfo.uid}", token: "${WKApp.loginInfo.token ? WKApp.loginInfo.token.slice(0, 8) + "..." : "EMPTY"}", isLogined: ${WKApp.loginInfo.isLogined()}, sid: "${WKApp.loginInfo.getSID()}"`);
} catch (e) {
  logErr("Failed to load login info:", e);
}

// 关键修复：当 localStorage 拿不到登录态时（例如新建账号窗口登录成功后切换到真实 uid 窗口，
// 临时 partition 已被销毁），从主进程按真实 uid 拉取之前保存的登录信息。
// 这样可以避免"重新登录才能发送消息"的问题。
(async () => {
  try {
    if (!(window as any).__POWERED_ELECTRON__ || !(window as any).profileAPI) return;
    if (WKApp.loginInfo.isLogined()) return; // 已经从 localStorage 恢复，无需再查主进程

    const params = new URLSearchParams(window.location.search);
    const currentUid = params.get("uid");
    if (!currentUid || currentUid.startsWith("__new__")) return; // 临时窗口：等待用户登录

    const saved = await (window as any).profileAPI.getLoginInfo(currentUid);
    if (saved && saved.token) {
      WKApp.loginInfo.appID = saved.appID || "";
      WKApp.loginInfo.uid = saved.uid || currentUid;
      WKApp.loginInfo.token = saved.token;
      WKApp.loginInfo.shortNo = saved.shortNo || "";
      WKApp.loginInfo.name = saved.name || "";
      WKApp.loginInfo.sex = saved.sex ?? 0;
      WKApp.loginInfo.payPasswordChanged = saved.payPasswordChanged || 0;
      // 持久化到 localStorage（当前 partition 已经有 sid），方便后续启动也能命中
      WKApp.loginInfo.save();
      log(`[DEBUG] Login info restored from main process for uid=${currentUid}, token=${saved.token.slice(0, 8)}...`);
    } else {
      log(`[DEBUG] No saved login info found in main process for uid=${currentUid}`);
    }
  } catch (e) {
    logErr("Failed to restore login info from main process:", e);
  }
})();

// LoginModule 需要立即初始化，因为它在登录页面也需要注册路由
// 但 LoginModule 不依赖 baseContext，所以可以安全地提前初始化
const loginModule = new LoginModule();
try {
  loginModule.init();
  log("LoginModule initialized (login page needs routes)");
} catch (e) {
  logErr("Failed to initialize LoginModule:", e);
}

const modules = [
  { name: "BaseModule", mod: new BaseModule() },
  { name: "DataSourceModule", mod: new DataSourceModule() },
  // LoginModule 已单独初始化，不再加入队列
  { name: "ContactsModule", mod: new ContactsModule() },
  { name: "BankCardModule", mod: new BankCardModule() },
  { name: "WalletModule", mod: new WalletModule() },
  { name: "BillModule", mod: new BillModule() },
];

// 注册其他模块到队列，但不立即初始化
for (const m of modules) {
  try {
    WKApp.shared.registerModule(m.mod);
    log(`Queued: ${m.name}`);
  } catch (e) {
    logErr(`Failed to queue ${m.name}:`, e);
  }
}

log("Modules initialized/queued, starting app...");

// 立即启动应用（与 Web 版本保持一致）
try {
  WKApp.shared.startup();
  log("WKApp.startup() completed");
} catch (e) {
  logErr("Failed to call WKApp.startup():", e);
}

ReactDOM.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
  document.getElementById('root')
);

log("ReactDOM.render() called");

reportWebVitals();
