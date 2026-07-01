import { Notification, BrowserWindow, ipcMain, nativeImage } from "electron";
import { join } from "path";

export interface ElectronNotificationOptions {
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  silent?: boolean;
  fromUid?: string;
  channel?: any;
  urgency?: 'normal' | 'critical' | 'low';
  timeoutType?: 'default' | 'never';
  actions?: Array<{ type: 'button'; text: string }>;
}

class ElectronNotificationManager {
  private static instance: ElectronNotificationManager;
  private activeNotifications: Map<string, Notification> = new Map();
  private mainWindow: BrowserWindow | null = null;

  private constructor() {
    this.setupIpcHandlers();
  }

  public static getInstance(): ElectronNotificationManager {
    if (!ElectronNotificationManager.instance) {
      ElectronNotificationManager.instance = new ElectronNotificationManager();
    }
    return ElectronNotificationManager.instance;
  }

  public setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window;
  }

  private setupIpcHandlers(): void {
    ipcMain.handle('show-native-notification', async (_event, options: ElectronNotificationOptions) => {
      return this.showNotification(options);
    });
    ipcMain.handle('close-native-notification', async (_event, tag: string) => {
      this.closeNotification(tag);
    });
    ipcMain.handle('close-all-native-notifications', async () => {
      this.closeAllNotifications();
    });
    // Handle incoming call notifications from the renderer process
    ipcMain.on('show-call-notification', (_event, data: { fromUID: string; channelInfo: any }) => {
      this.handleCallNotification(data.fromUID, data.channelInfo);
    });
    ipcMain.on('close-call-notification', (_event, fromUID: string) => {
      this.closeNotification(`call-${fromUID}`);
    });
    ipcMain.on('close-call-notifications', () => {
      this.closeAllNotifications();
    });
  }

  private getDefaultIcon(): string {
    const isDevelopment = process.env.NODE_ENV !== "production";
    if (isDevelopment) {
      const possiblePaths = [
        join(__dirname, "../../public/logo192.png"),
        join(__dirname, "../../public/logo.png"),
        join(__dirname, "../../resources/icons/256x256.png"),
        join(__dirname, "../../resources/icons/128x128.png"),
        join(__dirname, "../../resources/logo.png")
      ];
      const fs = require('fs');
      for (const p of possiblePaths) {
        if (fs.existsSync(p)) return p;
      }
      return possiblePaths[0];
    } else {
      const possiblePaths = [
        join(process.resourcesPath, "app/build/logo192.png"),
        join(process.resourcesPath, "app/build/logo.png"),
        join(process.resourcesPath, "app/resources/icons/256x256.png"),
        join(process.resourcesPath, "app/resources/icons/128x128.png"),
        join(process.resourcesPath, "app/resources/logo.png"),
        join(process.resourcesPath, "build/logo.png"),
        join(process.resourcesPath, "resources/icons/256x256.png"),
        join(process.resourcesPath, "resources/icons/128x128.png"),
        join(process.resourcesPath, "resources/logo.png")
      ];
      const fs = require('fs');
      for (const p of possiblePaths) {
        if (fs.existsSync(p)) return p;
      }
      return possiblePaths[0];
    }
  }

  private createNativeImage(iconPath?: string): Electron.NativeImage | undefined {
    const fs = require('fs');
    if (!iconPath) {
      try {
        const defaultIconPath = this.getDefaultIcon();
        if (!fs.existsSync(defaultIconPath)) return undefined;
        const image = nativeImage.createFromPath(defaultIconPath);
        if (image.isEmpty()) return undefined;
        return image;
      } catch (e) {
        return undefined;
      }
    }
    try {
      if (!iconPath || iconPath.startsWith('http')) {
        return this.createNativeImage();
      }
      if (!fs.existsSync(iconPath)) return this.createNativeImage();
      const image = nativeImage.createFromPath(iconPath);
      if (image.isEmpty()) return this.createNativeImage();
      return image;
    } catch (e) {
      return this.createNativeImage();
    }
  }

  public showNotification(options: ElectronNotificationOptions): boolean {
    try {
      if (options.tag) this.closeNotification(options.tag);
      const icon = this.createNativeImage(options.icon);
      const notification = new Notification({
        title: options.title,
        body: options.body,
        icon: icon,
        silent: options.silent || false,
        urgency: options.urgency || 'normal',
        timeoutType: options.timeoutType || 'default',
        actions: options.actions || [],
      });

      notification.on('click', () => {
        if (this.mainWindow && !this.mainWindow.isDestroyed()) {
          if (this.mainWindow.isMinimized()) this.mainWindow.restore();
          this.mainWindow.show();
          this.mainWindow.focus();
          this.mainWindow.webContents.send('notification-clicked', {
            tag: options.tag,
            title: options.title,
            body: options.body,
            channel: options.channel,
          });
        }
        if (options.tag) this.activeNotifications.delete(options.tag);
      });

      notification.on('close', () => {
        if (options.tag) this.activeNotifications.delete(options.tag);
      });

      notification.on('action', (_event, index) => {
        if (this.mainWindow) {
          this.mainWindow.webContents.send('notification-action-clicked', {
            tag: options.tag,
            actionIndex: index,
          });
        }
      });

      notification.show();
      if (options.tag) this.activeNotifications.set(options.tag, notification);
      return true;
    } catch (error) {
      console.error('Failed to show native notification:', error);
      return false;
    }
  }

  public closeNotification(tag: string): void {
    const notification = this.activeNotifications.get(tag);
    if (notification) {
      notification.close();
      this.activeNotifications.delete(tag);
    }
  }

  public closeAllNotifications(): void {
    this.activeNotifications.forEach((n) => n.close());
    this.activeNotifications.clear();
  }

  public handleCallNotification = (fromUID: string, channelInfo: any): void => {
    this.showNotification({
      title: channelInfo?.orgData?.displayName || channelInfo?.title || "通知",
      body: `${channelInfo?.title || fromUID}正在呼叫您`,
      tag: `call-${fromUID}`,
      urgency: 'critical',
      timeoutType: 'never',
      actions: [
        { type: 'button' as const, text: '接听' },
        { type: 'button' as const, text: '拒绝' }
      ],
    });
  };

  public handleGenericNotification = (options: { title: string; body: string; tag?: string; icon?: string }): void => {
    this.showNotification({
      title: options.title,
      body: options.body,
      tag: options.tag,
      icon: options.icon,
      urgency: 'normal',
      timeoutType: 'default',
    });
  };

  public testIconLoading(): void {
    const defaultIconPath = this.getDefaultIcon();
    const fs = require('fs');
    console.log('Icon exists:', fs.existsSync(defaultIconPath));
    const icon = this.createNativeImage();
    console.log('Icon loaded:', !!icon);
    if (icon) console.log('Icon size:', icon.getSize());
  };
}

export const electronNotificationManager = ElectronNotificationManager.getInstance();
export default ElectronNotificationManager;
