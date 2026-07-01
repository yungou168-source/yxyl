"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const fs_1 = __importDefault(require("fs"));
const tmp_1 = __importDefault(require("tmp"));
const path_1 = __importStar(require("path"));
const logo_1 = require("./logo");
const config_1 = __importDefault(require("./config"));
const update_1 = __importDefault(require("./update"));
const notification_1 = require("./notification");
const profileHandlers_1 = require("./profileHandlers");
// ─── 类型补全（兼容 Electron 26+ 新增 API）────────────────────────────
// Before any app.getPath calls, set up raw file logging
const getLogPath = () => {
    if (electron_1.app.isReady()) {
        return path_1.default.join(electron_1.app.getPath("userData"), "logs", "main.log");
    }
    // Fallback: use APPDATA env var (available even before app ready)
    const appData = process.env.APPDATA || process.env.HOME || "/tmp";
    return path_1.default.join(appData, "tsdaodao-client", "logs", "main.log");
};
const getCrashPath = () => {
    if (electron_1.app.isReady()) {
        return path_1.default.join(electron_1.app.getPath("userData"), "crash.log");
    }
    const appData = process.env.APPDATA || process.env.HOME || "/tmp";
    return path_1.default.join(appData, "tsdaodao-client", "crash.log");
};
const rawLog = (msg) => {
    try {
        const logPath = getLogPath();
        const dir = path_1.default.dirname(logPath);
        if (!fs_1.default.existsSync(dir))
            fs_1.default.mkdirSync(dir, { recursive: true });
        fs_1.default.appendFileSync(logPath, `[${new Date().toISOString()}] ${msg}\n`);
    }
    catch (e) {
        // Last resort: console
        console.log(msg);
    }
};
rawLog("========== App Starting (raw log) ==========");
rawLog(`Process args: ${process.argv.join(" ")}`);
rawLog(`Platform: ${process.platform}, Arch: ${process.arch}`);
rawLog(`Working dir: ${process.cwd()}`);
// Setup electron-log AFTER basic raw logging is working
let logger = null;
try {
    const electronLog = require("electron-log");
    logger = electronLog.default || electronLog;
    logger.transports.file.level = "info";
    logger.transports.console.level = "debug";
    logger.transports.file.resolvePathFn = () => getLogPath();
    rawLog("electron-log initialized successfully");
}
catch (e) {
    rawLog(`electron-log init failed: ${e}`);
    // Create a dummy logger
    logger = {
        info: rawLog,
        error: rawLog,
        warn: rawLog,
    };
}
logger.info("========== App Starting ==========");
logger.info(`App version: ${electron_1.app.getVersion ? electron_1.app.getVersion() : "N/A"}`);
logger.info(`Electron version: ${process.versions.electron}`);
logger.info(`Chrome version: ${process.versions.chrome}`);
logger.info(`Node version: ${process.versions.node}`);
logger.info(`Platform: ${process.platform}`);
logger.info(`Arch: ${process.arch}`);
try {
    logger.info(`App path: ${electron_1.app.getAppPath()}`);
}
catch (e) {
    logger.info(`App path: N/A (not ready)`);
}
try {
    logger.info(`User data path: ${electron_1.app.getPath("userData")}`);
}
catch (e) {
    logger.info(`User data path: N/A (not ready)`);
}
logger.info(`Is packaged: ${electron_1.app.isPackaged}`);
// ─────────────────────────────────────────────────────────────
// Profile Manager 多账号支持
// 每个登录账号拥有独立的 profile 目录，存储在 app.getPath("userData")/profiles/{uid}/
// ─────────────────────────────────────────────────────────────
logger.info(`Process execPath: ${process.execPath}`);
// 迁移旧版单账号数据（首次运行时的兼容性处理）
profileHandlers_1.profileManager.migrateLegacyData(logger);
logger.info("===================================");
// Global error handlers
process.on("uncaughtException", (error) => {
    const msg = `[${new Date().toISOString()}] FATAL Uncaught Exception: ${(error === null || error === void 0 ? void 0 : error.stack) || error}`;
    try {
        fs_1.default.appendFileSync(getCrashPath(), msg + "\n");
    }
    catch (e) { }
    logger.error("Uncaught Exception:", error);
});
process.on("unhandledRejection", (reason, promise) => {
    const msg = `[${new Date().toISOString()}] FATAL Unhandled Rejection: ${reason}`;
    try {
        fs_1.default.appendFileSync(getCrashPath(), msg + "\n");
    }
    catch (e) { }
    logger.error("Unhandled Rejection at:", promise, "reason:", reason);
});
let Screenshots = null;
try {
    Screenshots = require("electron-screenshots");
    logger.info("electron-screenshots module loaded successfully");
}
catch (e) {
    logger.error("Failed to load electron-screenshots module:", e);
}
// 顶层变量声明
let forceQuit = false;
let mainWindow;
let isMainWindowFocusedWhenStartScreenshot = false;
let screenshots;
let tray;
let trayIcon;
let settings = {};
let screenShotWindowId = 0;
let isFullScreen = false;
let isAlwaysOnTop = false;
let isOsx = process.platform === "darwin";
let isWin = !isOsx;
const isDevelopment = !electron_1.app.isPackaged;
const defaultSettings = {
    minimizeToTray: true,
};
function getSettingsPath() {
    return path_1.default.join(electron_1.app.getPath("userData"), "settings.json");
}
function normalizeSettings(nextSettings = {}) {
    return Object.assign(Object.assign(Object.assign({}, defaultSettings), nextSettings), { minimizeToTray: typeof nextSettings.minimizeToTray === "boolean"
            ? nextSettings.minimizeToTray
            : defaultSettings.minimizeToTray });
}
function loadSettings() {
    try {
        const settingsPath = getSettingsPath();
        if (fs_1.default.existsSync(settingsPath)) {
            settings = normalizeSettings(JSON.parse(fs_1.default.readFileSync(settingsPath, "utf8")));
        }
        else {
            settings = normalizeSettings();
        }
        logger.info(`[Settings] Loaded from ${settingsPath}`);
    }
    catch (e) {
        settings = normalizeSettings();
        logger.error("[Settings] load failed, using defaults:", e);
    }
}
function saveSettings() {
    try {
        const settingsPath = getSettingsPath();
        fs_1.default.mkdirSync(path_1.default.dirname(settingsPath), { recursive: true });
        fs_1.default.writeFileSync(settingsPath, JSON.stringify(normalizeSettings(settings), null, 2), "utf8");
    }
    catch (e) {
        logger.error("[Settings] save failed:", e);
    }
}
function isMinimizeToTrayEnabled() {
    return settings.minimizeToTray !== false;
}
function getBestAvailableWindow() {
    if (mainWindow && !mainWindow.isDestroyed())
        return mainWindow;
    const lastUid = profileHandlers_1.profileManager.getLastActiveUid();
    const lastWindow = lastUid ? profileHandlers_1.profileWindows.get(lastUid) : undefined;
    if (lastWindow && !lastWindow.isDestroyed())
        return lastWindow;
    for (const [, win] of profileHandlers_1.profileWindows) {
        if (win && !win.isDestroyed())
            return win;
    }
    return electron_1.BrowserWindow.getAllWindows().find((win) => !win.isDestroyed());
}
function showAndFocusWindow(win) {
    if (!win || win.isDestroyed())
        return;
    if (win.isMinimized())
        win.restore();
    if (!win.isVisible())
        win.show();
    win.focus();
}
function hideWindowToTray(win, profileUid) {
    var _a, _b;
    if (!win || win.isDestroyed())
        return;
    try {
        if (!tray || ((_a = tray.isDestroyed) === null || _a === void 0 ? void 0 : _a.call(tray))) {
            updateTray(0, false);
        }
        if (win.isMinimized())
            win.restore();
        if ((!tray || ((_b = tray.isDestroyed) === null || _b === void 0 ? void 0 : _b.call(tray))) && !isOsx) {
            win.minimize();
            logger.warn(`[ProfileWindow] Tray unavailable, minimized window${profileUid ? ` for uid=${profileUid}` : ""}`);
            return;
        }
        win.hide();
        logger.info(`[ProfileWindow] Hidden to tray${profileUid ? ` for uid=${profileUid}` : ""}`);
    }
    catch (e) {
        logger.error("[ProfileWindow] hide to tray failed, minimizing instead:", e);
        if (!win.isDestroyed())
            win.minimize();
    }
}
function closeOrHideWindow(win, profileUid) {
    if (!win || win.isDestroyed())
        return;
    if (isMinimizeToTrayEnabled()) {
        hideWindowToTray(win, profileUid);
    }
    else {
        win.__tsddAllowClose = true;
        win.close();
    }
}
let mainMenu = [
    {
        label: "颐享养老",
        submenu: [
            { label: `关于颐享养老` },
            { label: "服务", role: "services" },
            { type: "separator" },
            {
                label: "退出",
                accelerator: "Command+Q",
                click() {
                    // 退出时关闭所有 profile 窗口
                    forceQuit = true;
                    for (const [, win] of profileHandlers_1.profileWindows) {
                        if (!win.isDestroyed())
                            win.destroy();
                    }
                    profileHandlers_1.profileWindows.clear();
                    setTimeout(() => electron_1.app.quit(), 100);
                },
            },
        ],
    },
    {
        label: "编辑",
        submenu: [
            { role: "undo", label: "撤销" },
            { role: "redo", label: "重做" },
            { type: "separator" },
            { role: "cut", label: "剪切" },
            { role: "copy", label: "复制" },
            { role: "paste", label: "粘贴" },
            { role: "pasteAndMatchStyle", label: "粘贴并匹配样式" },
            { role: "delete", label: "删除" },
            { role: "selectAll", label: "全选" },
        ],
    },
    {
        label: "显示",
        submenu: [
            {
                label: isFullScreen ? "退出全屏" : "全屏",
                accelerator: "Shift+Cmd+F",
                click() {
                    const focused = electron_1.BrowserWindow.getFocusedWindow();
                    const target = focused || mainWindow;
                    if (!target || target.isDestroyed())
                        return;
                    isFullScreen = !isFullScreen;
                    target.setFullScreen(isFullScreen);
                },
            },
            {
                label: "切换会话",
                accelerator: "Shift+Cmd+M",
                click() {
                    const focused = electron_1.BrowserWindow.getFocusedWindow();
                    const target = focused || mainWindow;
                    if (!target || target.isDestroyed())
                        return;
                    target.show();
                    target.webContents.send("show-conversations");
                },
            },
            { type: "separator" },
            { role: "toggleDevTools", label: "切换开发者工具" },
            { role: "togglefullscreen", label: "切换全屏" },
        ],
    },
    {
        label: "窗口",
        role: "window",
        submenu: [
            {
                label: "新建账号窗口",
                accelerator: "Command+N",
                click() { createNewWindow(); },
            },
            {
                label: "账号列表",
                click() {
                    const focused = electron_1.BrowserWindow.getFocusedWindow();
                    const target = focused || mainWindow;
                    if (!target || target.isDestroyed())
                        return;
                    target.webContents.send("show-account-switcher");
                },
            },
            { type: "separator" },
            { label: "最小化", role: "minimize" },
            { label: "关闭窗口", role: "close" },
        ],
    },
    {
        label: "帮助",
        role: "help",
        submenu: [
            { type: "separator" },
            { role: "reload", label: "刷新" },
            { role: "forceReload", label: "强制刷新" },
        ],
    },
];
/**
 * 根据当前 profile 列表动态构建托盘菜单。
 * 菜单包含：显示最新活动窗口、账号列表子菜单、退出。
 */
function buildTrayMenu() {
    const profiles = profileHandlers_1.profileManager.listProfiles();
    const accountItems = profiles.map((p) => ({
        label: p.name || p.shortNo || p.uid,
        click: () => {
            const win = profileHandlers_1.profileWindows.get(p.uid);
            if (win && !win.isDestroyed()) {
                win.show();
                win.focus();
            }
        },
    }));
    const separator = { type: "separator" };
    const items = [
        {
            label: "显示窗口",
            click: () => {
                const focused = electron_1.BrowserWindow.getFocusedWindow();
                const target = focused || getBestAvailableWindow();
                if (!target || target.isDestroyed()) {
                    // 尝试显示最近活动的窗口
                    const lastUid = profileHandlers_1.profileManager.getLastActiveUid();
                    const win = lastUid ? profileHandlers_1.profileWindows.get(lastUid) : undefined;
                    showAndFocusWindow(win);
                }
                else {
                    target.isVisible() ? target.hide() : showAndFocusWindow(target);
                }
            },
        },
        separator,
        ...(accountItems.length > 0
            ? [
                { label: "账号", submenu: [...accountItems, separator, { label: "添加新账号", click: () => createNewWindow() }] },
                separator,
            ]
            : []),
        {
            label: "新建账号窗口",
            click: () => createNewWindow(),
        },
        separator,
        {
            label: "退出",
            accelerator: "Command+Q",
            click: () => {
                forceQuit = true;
                for (const [, win] of profileHandlers_1.profileWindows) {
                    if (!win.isDestroyed())
                        win.destroy();
                }
                profileHandlers_1.profileWindows.clear();
                electron_1.app.quit();
            },
        },
    ];
    return items;
}
let trayMenu = buildTrayMenu();
function buildTrayContextMenu() {
    trayMenu = buildTrayMenu();
    return electron_1.Menu.buildFromTemplate(trayMenu);
}
let flashTimer = null;
function updateTray(unread = 0, isFlash = false) {
    logger.info(`updateTray called - unread: ${unread}, isFlash: ${isFlash}`);
    settings.showOnTray = true;
    if (process.platform === "linux")
        return;
    if (settings.showOnTray) {
        // 每次都重新构建菜单（确保账号列表最新）
        const contextmenu = buildTrayContextMenu();
        try {
            trayIcon = (0, logo_1.getNoMessageTrayIcon)();
            logger.info(`trayIcon path: ${trayIcon}`);
        }
        catch (e) {
            logger.error("getNoMessageTrayIcon failed:", e);
            return;
        }
        setTimeout(() => {
            try {
                if (!tray) {
                    tray = new electron_1.Tray(trayIcon);
                    tray.setContextMenu(contextmenu);
                    tray.on("right-click", () => {
                        tray.setContextMenu(buildTrayContextMenu());
                        if (process.platform === "win32") {
                            tray.popUpContextMenu();
                        }
                    });
                    tray.on("click", () => {
                        // 显示最近活动的窗口
                        const lastUid = profileHandlers_1.profileManager.getLastActiveUid();
                        const win = lastUid ? profileHandlers_1.profileWindows.get(lastUid) : undefined;
                        if (win && !win.isDestroyed()) {
                            win.isVisible() ? win.hide() : showAndFocusWindow(win);
                        }
                        else {
                            const fallback = getBestAvailableWindow();
                            if (fallback && !fallback.isDestroyed()) {
                                fallback.isVisible() ? fallback.hide() : showAndFocusWindow(fallback);
                            }
                        }
                    });
                    logger.info("Tray created successfully");
                }
                else {
                    tray.setContextMenu(contextmenu);
                }
                if (isOsx)
                    tray.setTitle(unread > 0 ? " " + unread : "");
                // 闪烁：取最近活动的窗口
                const targetWin = (() => {
                    const lastUid = profileHandlers_1.profileManager.getLastActiveUid();
                    return (lastUid ? profileHandlers_1.profileWindows.get(lastUid) : undefined) || getBestAvailableWindow();
                })();
                if (targetWin && !targetWin.isDestroyed())
                    targetWin.flashFrame(isFlash);
                if (isFlash) {
                    clearInterval(flashTimer);
                    let flag = false;
                    flashTimer = setInterval(() => {
                        flag = !flag;
                        tray.setImage(flag ? electron_1.nativeImage.createEmpty() : trayIcon);
                    }, 1000);
                }
                else {
                    tray.setImage(trayIcon);
                    clearInterval(flashTimer);
                }
                logger.info(`updateTray complete - unread: ${unread}`);
            }
            catch (e) {
                logger.error("updateTray inner error:", e);
            }
        });
    }
    else {
        if (!tray)
            return;
        tray.destroy();
        tray = null;
    }
}
function createMenu() {
    var menu = electron_1.Menu.buildFromTemplate(mainMenu);
    if (isOsx) {
        electron_1.Menu.setApplicationMenu(menu);
    }
    else {
        electron_1.Menu.setApplicationMenu(menu);
        // 非 macOS：每个新 profile 窗口都会在 createProfileWindow 中单独 setMenu
    }
}
function regShortcut() {
    electron_1.globalShortcut.register("CommandOrControl+shift+a", () => {
        // 截图操作使用当前焦点窗口
        isMainWindowFocusedWhenStartScreenshot = electron_1.BrowserWindow.getFocusedWindow() !== null;
        screenshots.startCapture();
    });
    electron_1.globalShortcut.register("ctrl+shift+i", () => {
        electron_1.BrowserWindow.getAllWindows().forEach((win) => win.openDevTools());
    });
    // 显示/隐藏应用主窗口
    electron_1.globalShortcut.register("CommandOrControl+shift+w", () => {
        const target = electron_1.BrowserWindow.getFocusedWindow() || mainWindow;
        if (target && !target.isDestroyed()) {
            if (target.isVisible()) {
                target.hide();
            }
            else {
                target.show();
                target.focus();
            }
        }
        logger.info("[Shortcut] Toggle window visibility");
    });
    // 切换窗口置顶
    electron_1.globalShortcut.register("CommandOrControl+shift+t", () => {
        const target = electron_1.BrowserWindow.getFocusedWindow() || mainWindow;
        if (target && !target.isDestroyed()) {
            const current = target.isAlwaysOnTop();
            target.setAlwaysOnTop(!current);
            isAlwaysOnTop = !current;
            logger.info(`[Shortcut] Toggle always on top: ${!current}`);
        }
    });
}
/**
 * 构建 BrowserWindow 配置。
 * @param profileUid - 用于 Electron partition 隔离的 profile UID。
 *                    使用 `persist:{uid}` 前缀确保数据写入磁盘并持久化。
 * @param extraTitleSuffix - 窗口标题后缀（如显示账号名）
 */
function buildWindowConfig(profileUid, extraTitleSuffix) {
    // Note: macOS microphone permission is configured via entitlements.mac.plist:
    // - com.apple.security.device.audio-input = true (allows microphone access)
    // - com.apple.security.device.camera = true (allows camera access)
    // webSecurity defaults to true, enabling WebRTC getUserMedia() to work properly.
    // When getUserMedia({audio: true}) is called, the system will prompt for permission.
    // Load custom icon for the window
    // Use app.getAppPath() for reliable path resolution (works for both asar and unpacked)
    const appRoot = electron_1.app.getAppPath();
    let iconPath;
    const asarIconPath = (0, path_1.join)(appRoot, "resources/icons/icon.png");
    if (electron_1.app.isPackaged && fs_1.default.existsSync(asarIconPath)) {
        iconPath = asarIconPath;
    }
    // For unpacked (asar disabled), resources is at appRoot/resources/
    if (!iconPath || !fs_1.default.existsSync(iconPath)) {
        const unpackedIconPath = (0, path_1.join)(appRoot, "resources/icons/icon.png");
        if (fs_1.default.existsSync(unpackedIconPath)) {
            iconPath = unpackedIconPath;
        }
    }
    let icon;
    if (fs_1.default.existsSync(iconPath)) {
        try {
            icon = electron_1.nativeImage.createFromPath(iconPath);
            if (icon.isEmpty()) {
                icon = undefined;
            }
        }
        catch (e) {
            logger.warn("Failed to load window icon:", e);
            icon = undefined;
        }
    }
    const title = extraTitleSuffix
        ? `${config_1.default.name} - ${extraTitleSuffix}`
        : config_1.default.name;
    return {
        title,
        width: 1200,
        height: 800,
        minWidth: 960,
        minHeight: 600,
        hasShadow: false,
        show: false,
        resizable: true,
        autoHideMenuBar: isWin,
        icon,
        webPreferences: {
            // 关键：partition 决定渲染进程的本地存储隔离
            // 'persist:{uid}' -> Electron 会将 Cookie/IndexedDB/localStorage/CacheStorage 等
            // 持久化到 app.getPath("sessionStorage")/partitions/persist_{uid}/ 目录下
            partition: `persist:${profileUid}`,
            preload: (() => {
                const appRoot = electron_1.app.getAppPath();
                // For both asar and unpacked, preload is at appRoot/electron/preload/out/index.js
                const preloadPath = (0, path_1.join)(appRoot, "electron/preload/out/index.js");
                console.log("[DEBUG] Preload path:", preloadPath, "exists:", fs_1.default.existsSync(preloadPath));
                return preloadPath;
            })(),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
        },
    };
}
;
/**
 * 为指定 profile 创建一个独立的 BrowserWindow。
 * 窗口加载页面时带上 ?uid={profileUid}&sid={sessionId} 参数，
 * 前端渲染进程通过这些参数决定使用哪份 localStorage 数据。
 * @param profileUid - 账号的 uid（作为 Electron partition 标识）
 * @param extraTitleSuffix - 窗口标题后缀（可选，用于显示账号名称）
 * @param extraQueryParams - 额外的 URL query 参数
 */
function createProfileWindow(profileUid, extraTitleSuffix, extraQueryParams) {
    const win = new electron_1.BrowserWindow(buildWindowConfig(profileUid, extraTitleSuffix));
    logger.info(`[ProfileWindow] Creating window for uid=${profileUid}, title=${extraTitleSuffix || "(default)"}`);
    // 注册到 profile 窗口管理器
    profileHandlers_1.profileWindows.set(profileUid, win);
    // 最小化到托盘：窗口关闭时隐藏而非退出
    win.on("close", (event) => {
        if (!forceQuit && !win.__tsddAllowClose && isMinimizeToTrayEnabled()) {
            event.preventDefault();
            hideWindowToTray(win, profileUid);
            return;
        }
    });
    // 窗口关闭时从管理器移除
    win.on("closed", () => {
        (0, profileHandlers_1.cleanupProfileWindow)(profileUid);
        if (mainWindow === win) {
            mainWindow = getBestAvailableWindow();
            if (mainWindow && !mainWindow.isDestroyed()) {
                notification_1.electronNotificationManager.setMainWindow(mainWindow);
            }
        }
        logger.info(`[ProfileWindow] Window closed for uid=${profileUid}`);
    });
    win.once("ready-to-show", () => {
        win.show();
        win.focus();
    });
    // 构建 URL 参数
    const sid = profileHandlers_1.profileManager.getOrCreateSessionId(profileUid);
    const query = Object.assign({ uid: profileUid, sid }, extraQueryParams);
    const queryString = Object.entries(query)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join("&");
    if (isDevelopment) {
        win.loadURL(`http://localhost:3001?${queryString}`);
    }
    else {
        const appPath = electron_1.app.getAppPath();
        const CLIENT_BUILD = (0, path_1.join)(appPath, "build/index.html");
        logger.info(`[DEBUG] Loading production build from: ${CLIENT_BUILD}`);
        logger.info(`[DEBUG] File exists: ${fs_1.default.existsSync(CLIENT_BUILD)}`);
        logger.info(`[DEBUG] app.getAppPath(): ${appPath}`);
        logger.info("[DEBUG] Calling win.loadFile()...");
        win.loadFile(CLIENT_BUILD, { query }).then(() => {
            logger.info("[DEBUG] win.loadFile() succeeded (page loading started)");
        }).catch((err) => {
            logger.error(`[ERROR] win.loadFile() failed: ${err}`);
        });
    }
    // 非 macOS 系统设置菜单
    if (!isOsx) {
        win.setMenu(electron_1.Menu.buildFromTemplate(mainMenu));
    }
    // 监听所有可能的加载事件
    win.webContents.on("did-fail-load", (event, errorCode, errorDescription) => {
        logger.error(`[WEBVIEW] Failed to load: ${errorCode} - ${errorDescription}`);
    });
    win.webContents.on("did-finish-load", () => {
        logger.info("[WEBVIEW] Finished loading successfully");
    });
    win.webContents.on("page-title-updated", (event, title) => {
        logger.info(`[WEBVIEW] Page title updated: ${title}`);
    });
    win.webContents.on("render-process-gone", (event, details) => {
        logger.error(`[WEBVIEW] Render process gone: ${details.reason}`);
        logger.error(`[WEBVIEW] Render process gone details: ${JSON.stringify(details)}`);
    });
    win.webContents.on("crashed", (event, killed) => {
        logger.error(`[WEBVIEW] Renderer crashed! killed=${killed}`);
    });
    win.webContents.on("console-message", (event, level, message, line, sourceId) => {
        const levels = ["verbose", "info", "warn", "error"];
        const levelName = levels[level] || "unknown";
        if (level >= 2) {
            logger.info(`[WEBVIEW console][${levelName}] ${message} (${sourceId}:${line})`);
        }
    });
    win.webContents.on("dom-ready", () => {
        logger.info("[WEBVIEW] DOM is ready");
    });
    // 非 macOS 系统设置菜单
    if (!isOsx) {
        win.setMenu(electron_1.Menu.buildFromTemplate(mainMenu));
    }
    return win;
}
/** Phase 4: 注册 createProfileWindow 函数到 profileHandlers，供临时窗口替换逻辑使用 */
(0, profileHandlers_1.registerCreateProfileWindowFn)(createProfileWindow);
/** 新建账号窗口（临时 uid，等待登录成功后由渲染进程替换为真实 uid） */
const createNewWindow = () => {
    // 检查窗口数量限制
    let activeCount = 0;
    for (const uid of profileHandlers_1.profileWindows.keys()) {
        if (!uid.startsWith("__new__")) {
            activeCount++;
        }
    }
    if (activeCount >= 10) {
        logger.warn(`[ProfileWindow] Max window count (10) reached, rejecting new window`);
        return;
    }
    const tempUid = `__new__${Date.now()}`;
    createProfileWindow(tempUid, "新账号");
};
// 保留旧 createMainWindow 引用，改为调用 createProfileWindow
const createMainWindow = async () => {
    // 已登录账号：打开上次活动的账号
    // 未登录账号：打开一个临时窗口（由前端处理账号选择/登录）
    const lastUid = profileHandlers_1.profileManager.getLastActiveUid();
    let profileUid;
    let titleSuffix;
    if (lastUid) {
        profileUid = lastUid;
        const profile = profileHandlers_1.profileManager.getProfile(lastUid);
        titleSuffix = (profile === null || profile === void 0 ? void 0 : profile.name) || (profile === null || profile === void 0 ? void 0 : profile.shortNo) || lastUid;
    }
    else {
        // 没有已保存账号时，使用临时 uid 创建新窗口
        profileUid = `__new__${Date.now()}`;
        titleSuffix = "新账号";
    }
    logger.info(`[ProfileWindow] createMainWindow - using uid=${profileUid}, title=${titleSuffix}`);
    mainWindow = createProfileWindow(profileUid, titleSuffix);
    // 托盘和通知管理器绑定到主（首个活动的）窗口
    notification_1.electronNotificationManager.setMainWindow(mainWindow);
    if (isDevelopment) {
        notification_1.electronNotificationManager.testIconLoading();
    }
    createMenu();
    // 注册托盘菜单刷新函数（由 profileHandlers 调用）
    (0, profileHandlers_1.registerRefreshTrayMenuFn)(() => {
        try {
            const contextmenu = buildTrayContextMenu();
            if (tray && !tray.isDestroyed()) {
                tray.setContextMenu(contextmenu);
            }
        }
        catch (e) {
            logger.error("refreshTrayMenu failed:", e);
        }
    });
    try {
        logger.info("Step 6: Running checkUpdate...");
        (0, update_1.default)(mainWindow);
        logger.info("Step 6: checkUpdate() called");
    }
    catch (e) {
        logger.error("Step 6 failed - checkUpdate:", e);
    }
};
function restartApp() {
    electron_1.app.relaunch();
    electron_1.app.exit(0);
}
function onDeepLink(url) {
    // 优先使用 mainWindow，如果不存在或已销毁则尝试获取第一个可用窗口
    const fallback = electron_1.BrowserWindow.getAllWindows().find(w => !w.isDestroyed()) || null;
    const target = (mainWindow && !mainWindow.isDestroyed()) ? mainWindow : fallback;
    if (target && !target.isDestroyed()) {
        target.webContents.send("deep-link", url);
    }
}
electron_1.app.setName(config_1.default.name);
electron_1.app.on("open-url", (_event, url) => onDeepLink(url));
// ─────────────────────────────────────────────────────────────
// 多账号多窗口：移除单实例锁，允许多个 profile 窗口同时运行
// ─────────────────────────────────────────────────────────────
// app.on("window-all-closed") 改为：所有 profile 窗口都关闭时才退出
// (macOS 例外，由 app.on("activate") 处理 dock 点击)
electron_1.app.on("ready", () => {
    loadSettings();
    // ─── 全局 IPC Handlers（不依赖特定窗口）──────────────────────
    electron_1.ipcMain.on("renderer-log", (_event, { level, msg }) => {
        if (level === "error") {
            logger.error(`[RENDERER] ${msg}`);
        }
        else if (level === "warn") {
            logger.warn(`[RENDERER] ${msg}`);
        }
        else {
            logger.info(`[RENDERER] ${msg}`);
        }
    });
    electron_1.ipcMain.on("screenshots-start", (event) => {
        screenShotWindowId = event.sender.id;
        screenshots.startCapture();
    });
    electron_1.ipcMain.on("get-media-access-status", async (_event, mediaType) => {
        const status = electron_1.systemPreferences.getMediaAccessStatus(mediaType);
        if (status !== 'granted' && (mediaType === 'camera' || mediaType === 'microphone')) {
            await electron_1.systemPreferences.askForMediaAccess(mediaType);
            return electron_1.systemPreferences.getMediaAccessStatus(mediaType);
        }
        return status;
    });
    electron_1.ipcMain.on("conversation-anager-unread-count", (_event, num) => {
        updateTray(num, false);
    });
    electron_1.ipcMain.on("window-minimize", (event) => {
        try {
            const targetWin = electron_1.BrowserWindow.fromWebContents(event.sender) || getBestAvailableWindow();
            if (targetWin && !targetWin.isDestroyed())
                targetWin.minimize();
        }
        catch (e) {
            logger.error("window-minimize error:", e);
        }
    });
    electron_1.ipcMain.on("window-toggle-maximize", (event) => {
        try {
            const targetWin = electron_1.BrowserWindow.fromWebContents(event.sender) || getBestAvailableWindow();
            if (targetWin && !targetWin.isDestroyed()) {
                if (targetWin.isMaximized())
                    targetWin.unmaximize();
                else
                    targetWin.maximize();
            }
        }
        catch (e) {
            logger.error("window-toggle-maximize error:", e);
        }
    });
    electron_1.ipcMain.on("window-close", (event) => {
        try {
            const targetWin = electron_1.BrowserWindow.fromWebContents(event.sender) || getBestAvailableWindow();
            if (targetWin && !targetWin.isDestroyed()) {
                closeOrHideWindow(targetWin);
            }
        }
        catch (e) {
            logger.error("window-close error:", e);
        }
    });
    // ─── 窗口置顶 ────────────────────────────────────────────
    electron_1.ipcMain.handle("window-set-always-on-top", (_event, flag) => {
        try {
            const targetWin = electron_1.BrowserWindow.getFocusedWindow() || mainWindow;
            if (targetWin && !targetWin.isDestroyed()) {
                targetWin.setAlwaysOnTop(flag);
                isAlwaysOnTop = flag;
                logger.info(`Always on top: ${flag}`);
            }
        }
        catch (e) {
            logger.error("window-set-always-on-top error:", e);
        }
        return true;
    });
    electron_1.ipcMain.handle("window-get-always-on-top", () => isAlwaysOnTop);
    // ─── 开机自启 ────────────────────────────────────────────
    electron_1.ipcMain.handle("app-set-auto-launch", (_event, enable) => {
        try {
            electron_1.app.setLoginItem({
                openAtLogin: enable,
                openAsHidden: isOsx,
                path: process.execPath,
                args: ['--hidden'],
            });
            settings.autoLaunch = enable;
            saveSettings();
            logger.info(`Auto-launch set to: ${enable}`);
        }
        catch (e) {
            logger.error("app-set-auto-launch error:", e);
        }
        return true;
    });
    electron_1.ipcMain.handle("app-get-auto-launch", () => {
        return settings.autoLaunch || false;
    });
    // ─── 最小化到托盘设置 ─────────────────────────────────────
    electron_1.ipcMain.handle("app-set-minimize-to-tray", (_event, enable) => {
        settings.minimizeToTray = !!enable;
        saveSettings();
        logger.info(`Minimize to tray set to: ${enable}`);
        return true;
    });
    electron_1.ipcMain.handle("app-get-minimize-to-tray", () => {
        return isMinimizeToTrayEnabled(); // 默认为 true
    });
    // ─── 通话防休眠 ───────────────────────────────────────────
    electron_1.ipcMain.handle("app-prevent-sleep", () => {
        try {
            electron_1.powerMonitor.preventDisplaySleep();
            logger.info("Display sleep prevented (call active)");
        }
        catch (e) {
            logger.error("preventDisplaySleep error:", e);
        }
        return true;
    });
    electron_1.ipcMain.handle("app-allow-sleep", () => {
        try {
            electron_1.powerMonitor.resumeDefaultDisplaySleepMode();
            logger.info("Display sleep resumed (call ended)");
        }
        catch (e) {
            logger.error("resumeDefaultDisplaySleepMode error:", e);
        }
        return true;
    });
    electron_1.ipcMain.handle("set-window-title", (_event, title) => {
        try {
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.setTitle(title);
                logger.info(`Window title updated to: ${title}`);
            }
        }
        catch (e) {
            logger.error("Failed to set window title:", e);
        }
        return true;
    });
    electron_1.ipcMain.handle("fetch-image-buffer", async (_event, url) => {
        try {
            if (!url || typeof url !== "string" || (!url.startsWith("http://") && !url.startsWith("https://"))) {
                throw new Error("Invalid image URL");
            }
            const response = await fetch(url);
            if (!response.ok)
                throw new Error(`HTTP ${response.status}`);
            const arrayBuffer = await response.arrayBuffer();
            const contentType = response.headers.get("content-type") || "image/png";
            return { data: Array.from(new Uint8Array(arrayBuffer)), contentType };
        }
        catch (e) {
            logger.error("fetch-image-buffer failed:", e);
            throw e;
        }
    });
    electron_1.ipcMain.handle("copy-image-to-clipboard", async (_event, data, contentType) => {
        try {
            if (!data || !Array.isArray(data) || data.length === 0) {
                throw new Error("Invalid image data");
            }
            const uint8Array = new Uint8Array(data);
            const image = electron_1.nativeImage.createFromBuffer(Buffer.from(uint8Array), { scaleFactor: 1 });
            if (image.isEmpty()) {
                throw new Error("Failed to create image from buffer");
            }
            electron_1.clipboard.writeImage(image);
            logger.info(`[IPC] copy-image-to-clipboard: success, size=${uint8Array.length}, type=${contentType}`);
            return { success: true };
        }
        catch (e) {
            logger.error("copy-image-to-clipboard failed:", e);
            throw e;
        }
    });
    // 视频文件代理（携带认证头，用于 PC 端视频播放）
    electron_1.ipcMain.handle("fetch-video-buffer", async (_event, url) => {
        try {
            if (!url || typeof url !== "string" || (!url.startsWith("http://") && !url.startsWith("https://"))) {
                throw new Error("Invalid video URL");
            }
            const response = await fetch(url);
            if (!response.ok)
                throw new Error(`HTTP ${response.status}`);
            const arrayBuffer = await response.arrayBuffer();
            const contentType = response.headers.get("content-type") || "video/mp4";
            logger.info(`[IPC] fetch-video-buffer: success, size=${arrayBuffer.byteLength}, type=${contentType}`);
            return { data: Array.from(new Uint8Array(arrayBuffer)), contentType };
        }
        catch (e) {
            logger.error("fetch-video-buffer failed:", e);
            throw e;
        }
    });
    electron_1.ipcMain.on("restart-app", () => restartApp());
    electron_1.ipcMain.handle("test-notification-icon", () => {
        notification_1.electronNotificationManager.testIconLoading();
        notification_1.electronNotificationManager.showNotification({
            title: "Icon Test",
            body: "Testing notification icon display",
            tag: "icon-test",
            urgency: 'normal',
            timeoutType: 'default',
        });
        return true;
    });
    logger.info("app.on('ready') fired");
    try {
        logger.info("Step 1: Registering shortcuts...");
        regShortcut();
        logger.info("Step 1: Shortcuts registered");
    }
    catch (e) {
        logger.error("Step 1 failed - regShortcut:", e);
    }
    try {
        logger.info("Step 1b: Registering profile IPC handlers...");
        (0, profileHandlers_1.registerProfileHandlers)();
        logger.info("Step 1b: Profile IPC handlers registered");
    }
    catch (e) {
        logger.error("Step 1b failed - registerProfileHandlers:", e);
    }
    try {
        logger.info("Step 2: Creating main window...");
        createMainWindow();
        logger.info("Step 2: createMainWindow() called");
    }
    catch (e) {
        logger.error("Step 2 failed - createMainWindow:", e);
    }
    if (isWin) {
        try {
            electron_1.app.setAppUserModelId("颐享养老");
            logger.info("Step 3: App user model ID set");
        }
        catch (e) {
            logger.error("Step 3 failed - setAppUserModelId:", e);
        }
    }
    try {
        logger.info("Step 4: Initializing screenshots module...");
        if (Screenshots) {
            screenshots = new Screenshots({ singleWindow: true });
            logger.info("Step 4: Screenshots module initialized successfully");
            const onScreenShotEnd = (result) => {
                if (isMainWindowFocusedWhenStartScreenshot) {
                    // mainWindow 可能未定义或已销毁，检查后再使用
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        if (result)
                            mainWindow.webContents.send("screenshots-ok", result);
                        mainWindow.show();
                    }
                    isMainWindowFocusedWhenStartScreenshot = false;
                }
                else if (screenShotWindowId) {
                    let windows = electron_1.BrowserWindow.getAllWindows();
                    let tms = windows.filter((win) => win.webContents.id === screenShotWindowId);
                    if (tms.length > 0 && !tms[0].isDestroyed()) {
                        if (result)
                            tms[0].webContents.send("screenshots-ok", result);
                        tms[0].show();
                    }
                    screenShotWindowId = 0;
                }
            };
            screenshots.on('windowCreated', ($win) => {
                $win.on('focus', () => electron_1.globalShortcut.register('esc', () => {
                    if ($win === null || $win === void 0 ? void 0 : $win.isFocused())
                        screenshots.endCapture();
                }));
                $win.on('blur', () => electron_1.globalShortcut.unregister('esc'));
                $win.on('close', () => electron_1.globalShortcut.unregister('esc'));
            });
            screenshots.on("ok", (_e, buffer) => {
                let filename = tmp_1.default.tmpNameSync() + '.png';
                let image = electron_1.nativeImage.createFromBuffer(buffer);
                fs_1.default.writeFileSync(filename, image.toPNG());
                onScreenShotEnd({ filePath: filename });
            });
            screenshots.on("cancel", () => onScreenShotEnd());
            screenshots.on("save", () => onScreenShotEnd());
            logger.info("Step 4: Screenshots event listeners attached");
        }
        else {
            logger.warn("Step 4: Screenshots module not available (disabled)");
        }
    }
    catch (e) {
        logger.error("Step 4 failed - screenshots init:", e);
    }
    try {
        logger.info("Step 5: Setting up tray...");
        updateTray();
        logger.info("Step 5: Tray setup complete");
    }
    catch (e) {
        logger.error("Step 5 failed - updateTray:", e);
    }
    logger.info("========== App Ready ==========");
    // ─── 电源监控 ────────────────────────────────────────────────
    electron_1.powerMonitor.on('suspend', () => {
        logger.info("[PowerMonitor] System suspended");
        electron_1.BrowserWindow.getAllWindows().forEach((win) => {
            if (!win.isDestroyed())
                win.webContents.send('system-suspend');
        });
    });
    electron_1.powerMonitor.on('resume', () => {
        logger.info("[PowerMonitor] System resumed");
        electron_1.BrowserWindow.getAllWindows().forEach((win) => {
            if (!win.isDestroyed())
                win.webContents.send('system-resume');
        });
    });
    electron_1.powerMonitor.on('on-ac', () => {
        logger.info("[PowerMonitor] Plugged in to AC");
        electron_1.BrowserWindow.getAllWindows().forEach((win) => {
            if (!win.isDestroyed())
                win.webContents.send('power-state-change', 'ac');
        });
    });
    electron_1.powerMonitor.on('on-battery', () => {
        logger.info("[PowerMonitor] On battery");
        electron_1.BrowserWindow.getAllWindows().forEach((win) => {
            if (!win.isDestroyed())
                win.webContents.send('power-state-change', 'battery');
        });
    });
});
// ─── 生命周期事件 ───────────────────────────────────────────
// 所有窗口关闭时，关闭托盘最小化开关则退出；开启时保持后台运行。
electron_1.app.on("window-all-closed", () => {
    if ((0, profileHandlers_1.shouldSuppressWindowAllClosed)()) {
        logger.info("[App] All windows closed during internal window replacement; skip quit.");
        return;
    }
    if (forceQuit || !isMinimizeToTrayEnabled()) {
        electron_1.app.quit();
        return;
    }
    if (process.platform === "darwin")
        return;
    logger.info("[App] All windows closed while minimize-to-tray is enabled; keeping app alive.");
});
// macOS dock 点击：没有窗口时重建主窗口
electron_1.app.on("activate", () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
        createMainWindow();
    }
    else if (!mainWindow.isVisible()) {
        mainWindow.show();
    }
});
// 退出前：设置强制退出标志、销毁托盘、注销快捷键
electron_1.app.on("before-quit", () => {
    forceQuit = true;
    if (tray) {
        tray.destroy();
        tray = null;
    }
    electron_1.globalShortcut.unregisterAll();
});
