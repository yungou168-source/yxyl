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

declare global {
  interface Window {
    __WK_PERF_APP_START__?: number;
    __WK_PERF_CHAT_OPEN_START__?: number;
    __WK_LOAD_PERF_PROBE_INSTALLED__?: boolean;
  }
}

const isDevPerf = process.env.NODE_ENV === "development" && typeof performance !== "undefined";
if (isDevPerf) {
  window.__WK_PERF_APP_START__ = performance.now();
}

const installLoadPerfProbe = () => {
  if (!isDevPerf || typeof PerformanceObserver === "undefined") return;
  if (window.__WK_LOAD_PERF_PROBE_INSTALLED__) return;
  window.__WK_LOAD_PERF_PROBE_INSTALLED__ = true;
  const seen = new Map<string, number>();
  const interesting = (name: string) => {
    return /\/(users|groups)\/[^/]+\/avatar/.test(name) ||
      name.indexOf("conversation/sync") !== -1 ||
      name.indexOf("message/channel/sync") !== -1 ||
      name.indexOf("sticker/user/") !== -1 ||
      name.indexOf("/sticker/") !== -1 ||
      name.indexOf("emoji") !== -1 ||
      name.indexOf("file/") !== -1;
  };
  const normalize = (name: string) => name.split("#")[0];
  try {
    const observer = new PerformanceObserver((list) => {
      list.getEntries().forEach((entry) => {
        const item = entry as PerformanceResourceTiming & { responseStatus?: number };
        if (!item.name || !interesting(item.name)) return;
        const key = normalize(item.name);
        const count = (seen.get(key) || 0) + 1;
        seen.set(key, count);
        const ttfb = item.responseStart > 0 ? item.responseStart - item.startTime : undefined;
        console.log("[LoadPerf][resource]", JSON.stringify({
          url: item.name,
          type: item.initiatorType,
          status: item.responseStatus,
          duration: Math.round(item.duration),
          ttfb: ttfb === undefined ? undefined : Math.round(ttfb),
          transferSize: item.transferSize,
          duplicate: count > 1 ? count : undefined,
          cacheBroken: count > 1 && item.transferSize > 0 ? true : undefined,
        }));
      });
    });
    observer.observe({ type: "resource", buffered: true } as PerformanceObserverInit);
  } catch (e) {
    console.warn("[LoadPerf] resource observer unavailable:", e);
  }
};

installLoadPerfProbe();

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
} catch (e) {
  logErr("Failed to load login info:", e);
}

// 新账号登录后，主进程会按 uid 创建独立窗口，后续打开时通过 URL 参数传递 uid，startup() 中会从主进程恢复登录态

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
