"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.electronNotificationManager = void 0;
var electron_1 = require("electron");
var path_1 = require("path");
var ElectronNotificationManager = /** @class */ (function () {
    function ElectronNotificationManager() {
        var _this = this;
        this.activeNotifications = new Map();
        this.mainWindow = null;
        /**
         * Handle call notification
         */
        this.handleCallNotification = function (fromUID, channelInfo, callType) {
            var _a;
            console.log('Handling call notification in main process:', { fromUID: fromUID, channelInfo: channelInfo, callType: callType });
            var notificationOptions = {
                title: ((_a = channelInfo === null || channelInfo === void 0 ? void 0 : channelInfo.orgData) === null || _a === void 0 ? void 0 : _a.displayName) || (channelInfo === null || channelInfo === void 0 ? void 0 : channelInfo.title) || "通知",
                body: "".concat((channelInfo === null || channelInfo === void 0 ? void 0 : channelInfo.title) || fromUID, "\u6B63\u5728\u547C\u53EB\u60A8"),
                tag: "call-".concat(fromUID),
                icon: undefined, // Will use default icon
                urgency: 'critical', // High priority for calls
                timeoutType: 'never', // Don't auto-dismiss call notifications
                actions: [
                    { type: 'button', text: '接听' },
                    { type: 'button', text: '拒绝' }
                ],
            };
            _this.showNotification(notificationOptions);
        };
        /**
         * Handle generic notification
         */
        this.handleGenericNotification = function (options) {
            console.log('Handling generic notification in main process:', options);
            var notificationOptions = {
                title: options.title,
                body: options.body,
                tag: options.tag,
                icon: options.icon,
                urgency: 'normal',
                timeoutType: 'default',
            };
            _this.showNotification(notificationOptions);
        };
        this.setupIpcHandlers();
    }
    ElectronNotificationManager.getInstance = function () {
        if (!ElectronNotificationManager.instance) {
            ElectronNotificationManager.instance = new ElectronNotificationManager();
        }
        return ElectronNotificationManager.instance;
    };
    ElectronNotificationManager.prototype.setMainWindow = function (window) {
        this.mainWindow = window;
    };
    ElectronNotificationManager.prototype.setupIpcHandlers = function () {
        var _this = this;
        // Handle notification requests from renderer process
        electron_1.ipcMain.handle('show-native-notification', function (_event, options) { return __awaiter(_this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                return [2 /*return*/, this.showNotification(options)];
            });
        }); });
        // Handle notification close requests
        electron_1.ipcMain.handle('close-native-notification', function (_event, tag) { return __awaiter(_this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                this.closeNotification(tag);
                return [2 /*return*/];
            });
        }); });
        // Handle close all notifications
        electron_1.ipcMain.handle('close-all-native-notifications', function () { return __awaiter(_this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                this.closeAllNotifications();
                return [2 /*return*/];
            });
        }); });
    };
    ElectronNotificationManager.prototype.getDefaultIcon = function () {
        // Return path to default app icon
        var isDevelopment = process.env.NODE_ENV !== "production";
        if (isDevelopment) {
            // In development, try multiple possible locations
            var possiblePaths = [
                (0, path_1.join)(__dirname, "../../public/logo192.png"),
                (0, path_1.join)(__dirname, "../../public/logo.png"),
                (0, path_1.join)(__dirname, "../../resources/icons/256x256.png"),
                (0, path_1.join)(__dirname, "../../resources/icons/128x128.png"),
                (0, path_1.join)(__dirname, "../../resources/logo.png")
            ];
            // Return the first path that exists
            var fs = require('fs');
            for (var _i = 0, possiblePaths_1 = possiblePaths; _i < possiblePaths_1.length; _i++) {
                var path = possiblePaths_1[_i];
                if (fs.existsSync(path)) {
                    console.log('Using development icon:', path);
                    return path;
                }
            }
            // Fallback to the first path if none exist
            return possiblePaths[0];
        }
        else {
            // In production, try multiple possible locations
            var possiblePaths = [
                (0, path_1.join)(process.resourcesPath, "app/build/logo192.png"),
                (0, path_1.join)(process.resourcesPath, "app/build/logo.png"),
                (0, path_1.join)(process.resourcesPath, "app/resources/icons/256x256.png"),
                (0, path_1.join)(process.resourcesPath, "app/resources/icons/128x128.png"),
                (0, path_1.join)(process.resourcesPath, "app/resources/logo.png"),
                // Alternative paths for different build configurations
                (0, path_1.join)(process.resourcesPath, "build/logo.png"),
                (0, path_1.join)(process.resourcesPath, "resources/icons/256x256.png"),
                (0, path_1.join)(process.resourcesPath, "resources/icons/128x128.png"),
                (0, path_1.join)(process.resourcesPath, "resources/logo.png")
            ];
            // Return the first path that exists
            var fs = require('fs');
            for (var _a = 0, possiblePaths_2 = possiblePaths; _a < possiblePaths_2.length; _a++) {
                var path = possiblePaths_2[_a];
                if (fs.existsSync(path)) {
                    console.log('Using production icon:', path);
                    return path;
                }
            }
            // Fallback to the first path if none exist
            return possiblePaths[0];
        }
    };
    ElectronNotificationManager.prototype.createNativeImage = function (iconPath) {
        var fs = require('fs');
        if (!iconPath) {
            try {
                var defaultIconPath = this.getDefaultIcon();
                console.log('Attempting to load default icon from:', defaultIconPath);
                if (!fs.existsSync(defaultIconPath)) {
                    console.warn('Default icon file does not exist:', defaultIconPath);
                    return undefined;
                }
                var image = electron_1.nativeImage.createFromPath(defaultIconPath);
                if (image.isEmpty()) {
                    console.warn('Default icon is empty or invalid:', defaultIconPath);
                    return undefined;
                }
                console.log('Successfully loaded default icon:', defaultIconPath);
                return image;
            }
            catch (error) {
                console.warn('Could not load default icon:', error);
                return undefined;
            }
        }
        try {
            // If it's a URL, we'll need to download it first or use a placeholder
            if (iconPath.startsWith('http')) {
                console.log('URL icon detected, falling back to default icon');
                // For now, use default icon for URLs
                // In a production app, you might want to download and cache the image
                return this.createNativeImage(); // Recursive call without iconPath to use default
            }
            else {
                console.log('Attempting to load custom icon from:', iconPath);
                if (!fs.existsSync(iconPath)) {
                    console.warn('Custom icon file does not exist:', iconPath, 'falling back to default');
                    return this.createNativeImage(); // Fallback to default
                }
                var image = electron_1.nativeImage.createFromPath(iconPath);
                if (image.isEmpty()) {
                    console.warn('Custom icon is empty or invalid:', iconPath, 'falling back to default');
                    return this.createNativeImage(); // Fallback to default
                }
                console.log('Successfully loaded custom icon:', iconPath);
                return image;
            }
        }
        catch (error) {
            console.warn('Could not load notification icon:', error, 'falling back to default');
            return this.createNativeImage(); // Fallback to default
        }
    };
    ElectronNotificationManager.prototype.showNotification = function (options) {
        var _this = this;
        try {
            // Close existing notification with same tag
            if (options.tag) {
                this.closeNotification(options.tag);
            }
            var icon = this.createNativeImage(options.icon);
            var notification = new electron_1.Notification({
                title: options.title,
                body: options.body,
                icon: icon,
                silent: options.silent || false,
                urgency: options.urgency || 'normal',
                timeoutType: options.timeoutType || 'default',
                actions: options.actions || [],
            });
            // Set up event handlers
            notification.on('click', function () {
                console.log('Notification clicked');
                // Bring main window to front
                if (_this.mainWindow) {
                    if (_this.mainWindow.isMinimized()) {
                        _this.mainWindow.restore();
                    }
                    _this.mainWindow.show();
                    _this.mainWindow.focus();
                    // Send click event to renderer process with channel info
                    _this.mainWindow.webContents.send('notification-clicked', {
                        tag: options.tag,
                        title: options.title,
                        body: options.body,
                        channel: options.channel,
                    });
                }
                // Clean up
                if (options.tag) {
                    _this.activeNotifications.delete(options.tag);
                }
            });
            notification.on('close', function () {
                console.log('Notification closed');
                if (options.tag) {
                    _this.activeNotifications.delete(options.tag);
                }
            });
            notification.on('action', function (_event, index) {
                console.log('Notification action clicked:', index);
                if (_this.mainWindow) {
                    _this.mainWindow.webContents.send('notification-action-clicked', {
                        tag: options.tag,
                        actionIndex: index,
                    });
                }
            });
            // Show the notification
            notification.show();
            // Store reference if tag is provided
            if (options.tag) {
                this.activeNotifications.set(options.tag, notification);
            }
            return true;
        }
        catch (error) {
            console.error('Failed to show native notification:', error);
            return false;
        }
    };
    ElectronNotificationManager.prototype.closeNotification = function (tag) {
        var notification = this.activeNotifications.get(tag);
        if (notification) {
            notification.close();
            this.activeNotifications.delete(tag);
        }
    };
    ElectronNotificationManager.prototype.closeAllNotifications = function () {
        this.activeNotifications.forEach(function (notification) {
            notification.close();
        });
        this.activeNotifications.clear();
    };
    /**
     * Test method to verify icon loading
     */
    ElectronNotificationManager.prototype.testIconLoading = function () {
        console.log('=== Testing Icon Loading ===');
        var defaultIconPath = this.getDefaultIcon();
        console.log('Default icon path:', defaultIconPath);
        var fs = require('fs');
        console.log('Default icon exists:', fs.existsSync(defaultIconPath));
        var icon = this.createNativeImage();
        console.log('Default icon loaded successfully:', !!icon);
        if (icon) {
            console.log('Icon size:', icon.getSize());
            console.log('Icon is empty:', icon.isEmpty());
        }
        // Test with a specific icon from resources
        var resourceIconPath = require('path').join(__dirname, "../../../resources/icons/256x256.png");
        console.log('Resource icon path:', resourceIconPath);
        console.log('Resource icon exists:', fs.existsSync(resourceIconPath));
        var resourceIcon = this.createNativeImage(resourceIconPath);
        console.log('Resource icon loaded successfully:', !!resourceIcon);
        if (resourceIcon) {
            console.log('Resource icon size:', resourceIcon.getSize());
            console.log('Resource icon is empty:', resourceIcon.isEmpty());
        }
        console.log('=== Icon Loading Test Complete ===');
    };
    ;
    return ElectronNotificationManager;
}());
// Export singleton instance
exports.electronNotificationManager = ElectronNotificationManager.getInstance();
exports.default = ElectronNotificationManager;
