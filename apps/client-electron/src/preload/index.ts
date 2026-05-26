import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("__POWERED_ELECTRON__", true);

contextBridge.exposeInMainWorld("ipc", {
  send: (channel: string, ...args: any[]) => ipcRenderer.send(channel, ...args),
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
});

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
