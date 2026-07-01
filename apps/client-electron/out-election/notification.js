"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.electronNotificationManager = void 0;
const electron_1 = require("electron");
const path_1 = require("path");
class ElectronNotificationManager {
    constructor() {
        this.activeNotifications = new Map();
        this.mainWindow = null;
        this.handleCallNotification = (fromUID, channelInfo) => {
            var _a;
            this.showNotification({
                title: ((_a = channelInfo === null || channelInfo === void 0 ? void 0 : channelInfo.orgData) === null || _a === void 0 ? void 0 : _a.displayName) || (channelInfo === null || channelInfo === void 0 ? void 0 : channelInfo.title) || "通知",
                body: `${(channelInfo === null || channelInfo === void 0 ? void 0 : channelInfo.title) || fromUID}正在呼叫您`,
                tag: `call-${fromUID}`,
                urgency: 'critical',
                timeoutType: 'never',
                actions: [
                    { type: 'button', text: '接听' },
                    { type: 'button', text: '拒绝' }
                ],
            });
        };
        this.handleGenericNotification = (options) => {
            this.showNotification({
                title: options.title,
                body: options.body,
                tag: options.tag,
                icon: options.icon,
                urgency: 'normal',
                timeoutType: 'default',
            });
        };
        this.setupIpcHandlers();
    }
    static getInstance() {
        if (!ElectronNotificationManager.instance) {
            ElectronNotificationManager.instance = new ElectronNotificationManager();
        }
        return ElectronNotificationManager.instance;
    }
    setMainWindow(window) {
        this.mainWindow = window;
    }
    setupIpcHandlers() {
        electron_1.ipcMain.handle('show-native-notification', async (_event, options) => {
            return this.showNotification(options);
        });
        electron_1.ipcMain.handle('close-native-notification', async (_event, tag) => {
            this.closeNotification(tag);
        });
        electron_1.ipcMain.handle('close-all-native-notifications', async () => {
            this.closeAllNotifications();
        });
        // Handle incoming call notifications from the renderer process
        electron_1.ipcMain.on('show-call-notification', (_event, data) => {
            this.handleCallNotification(data.fromUID, data.channelInfo);
        });
        electron_1.ipcMain.on('close-call-notification', (_event, fromUID) => {
            this.closeNotification(`call-${fromUID}`);
        });
        electron_1.ipcMain.on('close-call-notifications', () => {
            this.closeAllNotifications();
        });
    }
    getDefaultIcon() {
        const isDevelopment = process.env.NODE_ENV !== "production";
        if (isDevelopment) {
            const possiblePaths = [
                (0, path_1.join)(__dirname, "../../public/logo192.png"),
                (0, path_1.join)(__dirname, "../../public/logo.png"),
                (0, path_1.join)(__dirname, "../../resources/icons/256x256.png"),
                (0, path_1.join)(__dirname, "../../resources/icons/128x128.png"),
                (0, path_1.join)(__dirname, "../../resources/logo.png")
            ];
            const fs = require('fs');
            for (const p of possiblePaths) {
                if (fs.existsSync(p))
                    return p;
            }
            return possiblePaths[0];
        }
        else {
            const possiblePaths = [
                (0, path_1.join)(process.resourcesPath, "app/build/logo192.png"),
                (0, path_1.join)(process.resourcesPath, "app/build/logo.png"),
                (0, path_1.join)(process.resourcesPath, "app/resources/icons/256x256.png"),
                (0, path_1.join)(process.resourcesPath, "app/resources/icons/128x128.png"),
                (0, path_1.join)(process.resourcesPath, "app/resources/logo.png"),
                (0, path_1.join)(process.resourcesPath, "build/logo.png"),
                (0, path_1.join)(process.resourcesPath, "resources/icons/256x256.png"),
                (0, path_1.join)(process.resourcesPath, "resources/icons/128x128.png"),
                (0, path_1.join)(process.resourcesPath, "resources/logo.png")
            ];
            const fs = require('fs');
            for (const p of possiblePaths) {
                if (fs.existsSync(p))
                    return p;
            }
            return possiblePaths[0];
        }
    }
    createNativeImage(iconPath) {
        const fs = require('fs');
        if (!iconPath) {
            try {
                const defaultIconPath = this.getDefaultIcon();
                if (!fs.existsSync(defaultIconPath))
                    return undefined;
                const image = electron_1.nativeImage.createFromPath(defaultIconPath);
                if (image.isEmpty())
                    return undefined;
                return image;
            }
            catch (e) {
                return undefined;
            }
        }
        try {
            if (!iconPath || iconPath.startsWith('http')) {
                return this.createNativeImage();
            }
            if (!fs.existsSync(iconPath))
                return this.createNativeImage();
            const image = electron_1.nativeImage.createFromPath(iconPath);
            if (image.isEmpty())
                return this.createNativeImage();
            return image;
        }
        catch (e) {
            return this.createNativeImage();
        }
    }
    showNotification(options) {
        try {
            if (options.tag)
                this.closeNotification(options.tag);
            const icon = this.createNativeImage(options.icon);
            const notification = new electron_1.Notification({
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
                    if (this.mainWindow.isMinimized())
                        this.mainWindow.restore();
                    this.mainWindow.show();
                    this.mainWindow.focus();
                    this.mainWindow.webContents.send('notification-clicked', {
                        tag: options.tag,
                        title: options.title,
                        body: options.body,
                        channel: options.channel,
                    });
                }
                if (options.tag)
                    this.activeNotifications.delete(options.tag);
            });
            notification.on('close', () => {
                if (options.tag)
                    this.activeNotifications.delete(options.tag);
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
            if (options.tag)
                this.activeNotifications.set(options.tag, notification);
            return true;
        }
        catch (error) {
            console.error('Failed to show native notification:', error);
            return false;
        }
    }
    closeNotification(tag) {
        const notification = this.activeNotifications.get(tag);
        if (notification) {
            notification.close();
            this.activeNotifications.delete(tag);
        }
    }
    closeAllNotifications() {
        this.activeNotifications.forEach((n) => n.close());
        this.activeNotifications.clear();
    }
    testIconLoading() {
        const defaultIconPath = this.getDefaultIcon();
        const fs = require('fs');
        console.log('Icon exists:', fs.existsSync(defaultIconPath));
        const icon = this.createNativeImage();
        console.log('Icon loaded:', !!icon);
        if (icon)
            console.log('Icon size:', icon.getSize());
    }
    ;
}
exports.electronNotificationManager = ElectronNotificationManager.getInstance();
exports.default = ElectronNotificationManager;
