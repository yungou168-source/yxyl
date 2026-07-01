import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("__POWERED_ELECTRON__", true);

contextBridge.exposeInMainWorld("ipc", {
  send: (channel: string, ...args: any[]) => {
    try {
      ipcRenderer.send(channel, ...args);
    } catch (err) {
      console.error(`[Preload] ipc.send(${channel}) failed:`, err);
    }
  },
  invoke: (channel: string, ...args: any[]): Promise<any> =>
    ipcRenderer.invoke(channel, ...args),
  on: (channel: string, listener: (event: Electron.IpcRendererEvent, ...args: any[]) => void) => {
    ipcRenderer.on(channel, listener);
  },
  once: (channel: string, listener: (event: Electron.IpcRendererEvent, ...args: any[]) => void) => {
    ipcRenderer.once(channel, listener);
  },
  setWindowTitle: (title: string): Promise<boolean> =>
    ipcRenderer.invoke("set-window-title", title),
  fetchImageBuffer: (url: string): Promise<{ data: number[], contentType: string }> =>
    ipcRenderer.invoke("fetch-image-buffer", url),
  copyImageToClipboard: (data: number[], contentType: string): Promise<{ success: boolean }> =>
    ipcRenderer.invoke("copy-image-to-clipboard", data, contentType),
  fetchVideoBuffer: (url: string): Promise<{ data: number[], contentType: string }> =>
    ipcRenderer.invoke("fetch-video-buffer", url),
  // 窗口置顶
  setAlwaysOnTop: (flag: boolean): Promise<boolean> =>
    ipcRenderer.invoke("window-set-always-on-top", flag),
  getAlwaysOnTop: (): Promise<boolean> =>
    ipcRenderer.invoke("window-get-always-on-top"),
  // 开机自启
  setAutoLaunch: (enable: boolean): Promise<boolean> =>
    ipcRenderer.invoke("app-set-auto-launch", enable),
  getAutoLaunch: (): Promise<boolean> =>
    ipcRenderer.invoke("app-get-auto-launch"),
  // 最小化到托盘
  setMinimizeToTray: (enable: boolean): Promise<boolean> =>
    ipcRenderer.invoke("app-set-minimize-to-tray", enable),
  getMinimizeToTray: (): Promise<boolean> =>
    ipcRenderer.invoke("app-get-minimize-to-tray"),
  // 通话防休眠
  preventSleep: (): Promise<boolean> =>
    ipcRenderer.invoke("app-prevent-sleep"),
  allowSleep: (): Promise<boolean> =>
    ipcRenderer.invoke("app-allow-sleep"),
});

// ─────────────────────────────────────────────────────────────
// Profile / 多账号 IPC 通道
// ─────────────────────────────────────────────────────────────
contextBridge.exposeInMainWorld("profileAPI", {
  /** 获取已保存的账号列表 */
  list: (): Promise<ProfileInfo[]> =>
    ipcRenderer.invoke("profile:list"),

  /** 获取单个账号信息 */
  get: (uid: string): Promise<ProfileInfo | undefined> =>
    ipcRenderer.invoke("profile:get", uid),

  /** 获取上次活动的账号 uid */
  getLastActive: (): Promise<string | undefined> =>
    ipcRenderer.invoke("profile:get-last-active"),

  /** 注册/更新账号（登录成功时调用） */
  onLogin: (info: ProfileInfo): Promise<void> =>
    ipcRenderer.invoke("profile:on-login", info),

  /** 删除账号 */
  remove: (uid: string): Promise<void> =>
    ipcRenderer.invoke("profile:remove", uid),

  /** 获取当前窗口对应的 uid */
  getCurrentUid: (): Promise<string | undefined> =>
    ipcRenderer.invoke("profile:get-current-uid"),

  /** 获取指定 uid 的 session ID */
  getSessionId: (uid: string): Promise<string> =>
    ipcRenderer.invoke("profile:get-session-id", uid),

  /** 检查某 uid 的窗口是否已打开 */
  hasWindow: (uid: string): Promise<boolean> =>
    ipcRenderer.invoke("profile:has-window", uid),

  /** 聚焦到已有账号窗口 */
  focusWindow: (uid: string): Promise<boolean> =>
    ipcRenderer.invoke("profile:focus-window", uid),

  /** 关闭指定账号窗口 */
  closeWindow: (uid: string): Promise<void> =>
    ipcRenderer.invoke("profile:close-window", uid),

  /** Phase 4: 新建账号窗口登录成功后，将临时 uid 替换为真实 uid */
  replaceTempUid: (tempUid: string, realUid: string): Promise<boolean> =>
    ipcRenderer.invoke("profile:replace-temp-uid", { tempUid, realUid }),

  /** 补充：刷新托盘菜单 */
  refreshMenu: (): Promise<void> =>
    ipcRenderer.invoke("profile:refresh-menu"),

  /** 补充：新建账号窗口（可传入预填账号信息） */
  createNewWindow: (credentials?: { username: string; password: string }): Promise<{ success: boolean; error?: string; tempUid?: string }> =>
    ipcRenderer.invoke("profile:create-new-window", credentials),

  /** 补充：切换到其他账号窗口 */
  switchAccount: (uid: string): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke("profile:switch-account", uid),

  /** 补充：退出当前账号（关闭当前窗口） */
  logout: (): Promise<{ closed: boolean; shouldQuit: boolean }> =>
    ipcRenderer.invoke("profile:logout"),

  /** 退出登录（保留凭证+保留窗口，重新加载显示登录页） */
  logoutKeepWindow: (): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke("profile:logout-keep-window"),

  /** 退出登录并重新加载当前窗口（回到登录页） */
  logoutReload: (): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke("profile:logout-reload"),

  /** 获取已保存的账号凭证（用户名和密码） */
  getCredentials: (uid: string): Promise<{ username?: string; password?: string } | null> =>
    ipcRenderer.invoke("profile:get-credentials", uid),

  /** 把当前账号的登录信息（token/name/shortNo/sex/...）保存到主进程，
   *  以便在临时窗口关闭、真实 uid 窗口重建后，新窗口能从主进程恢复登录态。
   *  调用前请确保已调用 profileAPI.onLogin 注册账号。 */
  saveLoginInfo: (uid: string, loginInfo: {
    appID?: string;
    token?: string;
    shortNo?: string;
    name?: string;
    sex?: number;
    payPasswordChanged?: number;
  }): Promise<void> =>
    ipcRenderer.invoke("profile:save-login-info", uid, loginInfo),

  /** 渲染进程启动时调用：从主进程读取该 uid 上次保存的登录信息（如果存在） */
  getLoginInfo: (uid: string): Promise<{
    appID?: string;
    token?: string;
    shortNo?: string;
    name?: string;
    sex?: number;
    payPasswordChanged?: number;
  } | null> =>
    ipcRenderer.invoke("profile:get-login-info", uid),
});

// Type for renderer
interface ProfileInfo {
  uid: string;
  name?: string;
  avatar?: string;
  lastLoginAt: number;
  token?: string;
  shortNo?: string;
}
declare global {
  interface Window {
    ipc: {
      send: (channel: string, ...args: any[]) => void;
      invoke: (channel: string, ...args: any[]) => Promise<any>;
      on: (channel: string, listener: (...args: any[]) => void) => void;
      once: (channel: string, listener: (...args: any[]) => void) => void;
      setWindowTitle: (title: string) => Promise<boolean>;
      fetchImageBuffer: (url: string) => Promise<{ data: number[]; contentType: string }>;
      copyImageToClipboard: (data: number[], contentType: string) => Promise<{ success: boolean }>;
      fetchVideoBuffer: (url: string) => Promise<{ data: number[]; contentType: string }>;
      // 窗口置顶
      setAlwaysOnTop: (flag: boolean) => Promise<boolean>;
      getAlwaysOnTop: () => Promise<boolean>;
      // 开机自启
      setAutoLaunch: (enable: boolean) => Promise<boolean>;
      getAutoLaunch: () => Promise<boolean>;
      // 最小化到托盘
      setMinimizeToTray: (enable: boolean) => Promise<boolean>;
      getMinimizeToTray: () => Promise<boolean>;
      // 通话防休眠
      preventSleep: () => Promise<boolean>;
      allowSleep: () => Promise<boolean>;
    };
    // 系统电源/休眠事件
    systemEvents?: {
      onSuspend: (cb: () => void) => void;
      onResume: (cb: () => void) => void;
      onPowerStateChange: (cb: (state: 'ac' | 'battery') => void) => void;
    };
    profileAPI: {
      list: () => Promise<ProfileInfo[]>;
      get: (uid: string) => Promise<ProfileInfo | undefined>;
      getLastActive: () => Promise<string | undefined>;
      onLogin: (info: ProfileInfo) => Promise<void>;
      remove: (uid: string) => Promise<void>;
      getCurrentUid: () => Promise<string | undefined>;
      getSessionId: (uid: string) => Promise<string>;
      hasWindow: (uid: string) => Promise<boolean>;
      focusWindow: (uid: string) => Promise<boolean>;
      closeWindow: (uid: string) => Promise<void>;
      replaceTempUid: (tempUid: string, realUid: string) => Promise<boolean>;
      refreshMenu: () => Promise<void>;
      createNewWindow: (credentials?: { username: string; password: string }) => Promise<{ success: boolean; error?: string; tempUid?: string }>;
      switchAccount: (uid: string) => Promise<{ success: boolean; error?: string }>;
      logout: () => Promise<{ closed: boolean; shouldQuit: boolean }>;
      logoutKeepWindow: () => Promise<{ success: boolean; error?: string }>;
      logoutReload: () => Promise<{ success: boolean; error?: string }>;
      getCredentials: (uid: string) => Promise<{ username?: string; password?: string } | null>;
      saveLoginInfo: (uid: string, loginInfo: {
        appID?: string;
        token?: string;
        shortNo?: string;
        name?: string;
        sex?: number;
        payPasswordChanged?: number;
      }) => Promise<void>;
      getLoginInfo: (uid: string) => Promise<{
        appID?: string;
        token?: string;
        shortNo?: string;
        name?: string;
        sex?: number;
        payPasswordChanged?: number;
      } | null>;
    };
  }
}

contextBridge.exposeInMainWorld("electronNotification", {
  show: (options: any) => ipcRenderer.invoke('show-native-notification', options),
  close: (tag: string) => ipcRenderer.invoke('close-native-notification', tag),
  closeAll: () => ipcRenderer.invoke('close-all-native-notifications'),
  onClicked: (callback: (data: any) => void) => {
    ipcRenderer.on('notification-clicked', (_event, data) => callback(data));
  },
  onActionClicked: (callback: (data: any) => void) => {
    ipcRenderer.on('notification-action-clicked', (_event, data) => callback(data));
  },
  testNotificationIcon: () => ipcRenderer.invoke('test-notification-icon'),
  // Call notification methods
  showCallNotification: (fromUID: string, channelInfo: any) => {
    ipcRenderer.send('show-call-notification', { fromUID, channelInfo });
  },
  closeCallNotification: (fromUID: string) => {
    ipcRenderer.send('close-call-notification', fromUID);
  },
  closeCallNotifications: () => {
    ipcRenderer.send('close-call-notifications');
  },
});

contextBridge.exposeInMainWorld("electronLog", {
  debug: (...args: any[]) => ipcRenderer.send('renderer-log', { level: 'debug', msg: args.map(String).join(' ') }),
  info: (...args: any[]) => ipcRenderer.send('renderer-log', { level: 'info', msg: args.map(String).join(' ') }),
  error: (...args: any[]) => ipcRenderer.send('renderer-log', { level: 'error', msg: args.map(String).join(' ') }),
  warn: (...args: any[]) => ipcRenderer.send('renderer-log', { level: 'warn', msg: args.map(String).join(' ') }),
});

// 系统电源/休眠事件（由主进程 powerMonitor 转发）
contextBridge.exposeInMainWorld("systemEvents", {
  onSuspend: (cb: () => void) => ipcRenderer.on('system-suspend', () => cb()),
  onResume: (cb: () => void) => ipcRenderer.on('system-resume', () => cb()),
  onPowerStateChange: (cb: (state: 'ac' | 'battery') => void) =>
    ipcRenderer.on('power-state-change', (_e, state) => cb(state)),
});

// Catch all uncaught errors in renderer process
window.addEventListener('error', (event) => {
  const error = event.error || {};
  const stack = error.stack || (event as any).reason?.stack || '';
  const message = event.message || String(error);
  ipcRenderer.send('renderer-log', {
    level: 'error',
    msg: `[Uncaught Error] ${message}\nStack: ${stack}`,
  });
});

// Catch all unhandled promise rejections in renderer process
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const reasonStr = reason instanceof Error
    ? `${reason.message}\nStack: ${reason.stack}`
    : String(reason);
  ipcRenderer.send('renderer-log', {
    level: 'error',
    msg: `[Unhandled Promise Rejection] ${reasonStr}`,
  });
});
