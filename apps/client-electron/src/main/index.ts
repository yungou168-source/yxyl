import {
  app,
  BrowserWindow,
  screen,
  globalShortcut,
  ipcMain,
  nativeImage as NativeImage,
  systemPreferences,
  Menu,
  Tray,
} from "electron";
import fs from "fs";
import tmp from 'tmp';
import path, { join } from "path";

// Before any app.getPath calls, set up raw file logging
const getLogPath = () => {
  if (app.isReady()) {
    return path.join(app.getPath("userData"), "logs", "main.log");
  }
  // Fallback: use APPDATA env var (available even before app ready)
  const appData = process.env.APPDATA || process.env.HOME || "/tmp";
  return path.join(appData, "tsdaodao-client", "logs", "main.log");
};

const getCrashPath = () => {
  if (app.isReady()) {
    return path.join(app.getPath("userData"), "crash.log");
  }
  const appData = process.env.APPDATA || process.env.HOME || "/tmp";
  return path.join(appData, "tsdaodao-client", "crash.log");
};

const rawLog = (msg: string) => {
  try {
    const logPath = getLogPath();
    const dir = path.dirname(logPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${msg}\n`);
  } catch (e) {
    // Last resort: console
    console.log(msg);
  }
};

rawLog("========== App Starting (raw log) ==========");
rawLog(`Process args: ${process.argv.join(" ")}`);
rawLog(`Platform: ${process.platform}, Arch: ${process.arch}`);
rawLog(`Working dir: ${process.cwd()}`);

// Setup electron-log AFTER basic raw logging is working
let logger: any = null;
try {
  const electronLog = require("electron-log");
  logger = electronLog.default || electronLog;
  logger.transports.file.level = "info";
  logger.transports.console.level = "debug";
  logger.transports.file.resolvePathFn = () => getLogPath();
  rawLog("electron-log initialized successfully");
} catch (e) {
  rawLog(`electron-log init failed: ${e}`);
  // Create a dummy logger
  logger = {
    info: rawLog,
    error: rawLog,
    warn: rawLog,
  };
}

logger.info("========== App Starting ==========");
logger.info(`App version: ${app.getVersion ? app.getVersion() : "N/A"}`);
logger.info(`Electron version: ${process.versions.electron}`);
logger.info(`Chrome version: ${process.versions.chrome}`);
logger.info(`Node version: ${process.versions.node}`);
logger.info(`Platform: ${process.platform}`);
logger.info(`Arch: ${process.arch}`);
try { logger.info(`App path: ${app.getAppPath()}`); } catch (e) { logger.info(`App path: N/A (not ready)`); }
try { logger.info(`User data path: ${app.getPath("userData")}`); } catch (e) { logger.info(`User data path: N/A (not ready)`); }
logger.info(`Is packaged: ${app.isPackaged}`);

// Persistent session ID - reused across app restarts to maintain localStorage continuity
function getPersistentSid(): string {
  const sidFilePath = (() => {
    try {
      if (app.isReady()) {
        return path.join(app.getPath("userData"), "session.id");
      }
    } catch (_) { /* not ready yet */ }
    const appData = process.env.APPDATA || process.env.HOME || "/tmp";
    return path.join(appData, "tsdaodao-client", "session.id");
  })();

  try {
    const dir = path.dirname(sidFilePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (fs.existsSync(sidFilePath)) {
      const existing = fs.readFileSync(sidFilePath, "utf8").trim();
      if (existing && existing.length >= 4) {
        return existing;
      }
    }
  } catch (_) { /* ignore read errors */ }

  // Generate and persist a new SID
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let newSid = "";
  for (let i = 0; i < 12; i++) {
    newSid += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  try {
    const dir = path.dirname(sidFilePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(sidFilePath, newSid, "utf8");
  } catch (_) { /* ignore write errors */ }
  return newSid;
}

logger.info(`Persistent SID: ${getPersistentSid()}`);
logger.info(`Process execPath: ${process.execPath}`);
logger.info("===================================");

// Global error handlers
process.on("uncaughtException", (error: any) => {
  const msg = `[${new Date().toISOString()}] FATAL Uncaught Exception: ${error?.stack || error}`;
  try { fs.appendFileSync(getCrashPath(), msg + "\n"); } catch (e) {}
  logger.error("Uncaught Exception:", error);
});

process.on("unhandledRejection", (reason: any, promise: any) => {
  const msg = `[${new Date().toISOString()}] FATAL Unhandled Rejection: ${reason}`;
  try { fs.appendFileSync(getCrashPath(), msg + "\n"); } catch (e) {}
  logger.error("Unhandled Rejection at:", promise, "reason:", reason);
});

let Screenshots: any = null;
try {
  Screenshots = require("electron-screenshots");
  logger.info("electron-screenshots module loaded successfully");
} catch (e) {
  logger.error("Failed to load electron-screenshots module:", e);
}

import logo, { getNoMessageTrayIcon } from "./logo";
import TSDD_CONFIG from "./config";
import checkUpdate from './update';
import { electronNotificationManager } from './notification';

let forceQuit = false;
let mainWindow: any;
let isMainWindowFocusedWhenStartScreenshot = false;
let screenshots: any;
let tray: any;
let trayIcon: any;
let settings: any = {};
let screenShotWindowId = 0;
let isFullScreen = false;

let isOsx = process.platform === "darwin";
let isWin = !isOsx;

const isDevelopment = process.env.NODE_ENV !== "production";

let mainMenu: (Electron.MenuItemConstructorOptions | Electron.MenuItem)[] = [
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
          forceQuit = true;
          mainWindow = null;
          setTimeout(() => app.exit(0), 1000);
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
        label: isFullScreen ? "全屏" : "退出全屏",
        accelerator: "Shift+Cmd+F",
        click() {
          isFullScreen = !isFullScreen;
          mainWindow.show();
          mainWindow.setFullScreen(isFullScreen);
        },
      },
      {
        label: "切换会话",
        accelerator: "Shift+Cmd+M",
        click() {
          mainWindow.show();
          mainWindow.webContents.send("show-conversations");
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
        label: "新建窗口",
        accelerator: "Command+N",
        click() { createNewWindow(); },
      },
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

let trayMenu: Electron.MenuItemConstructorOptions[] = [
  {
    label: "显示窗口",
    click() {
      let isVisible = mainWindow.isVisible();
      isVisible ? mainWindow.hide() : mainWindow.show();
    },
  },
  { type: "separator" },
  {
    label: "退出",
    accelerator: "Command+Q",
    click() {
      forceQuit = true;
      mainWindow = null;
      setTimeout(() => app.exit(0), 1000);
    },
  },
];

let flashTimer: any = null;
function updateTray(unread = 0, isFlash = false): any {
  logger.info(`updateTray called - unread: ${unread}, isFlash: ${isFlash}`);
  settings.showOnTray = true;
  if (process.platform === "linux") return;
  if (settings.showOnTray) {
    let contextmenu = Menu.buildFromTemplate(trayMenu);
    try {
      trayIcon = getNoMessageTrayIcon();
      logger.info(`trayIcon path: ${trayIcon}`);
    } catch (e) {
      logger.error("getNoMessageTrayIcon failed:", e);
      return;
    }
    setTimeout(() => {
      try {
        if (!tray) {
          tray = new Tray(trayIcon);
          if (process.platform === "linux") tray.setContextMenu(contextmenu);
          tray.on("right-click", () => tray.popUpContextMenu(contextmenu));
          tray.on("click", () => mainWindow.show());
          logger.info("Tray created successfully");
        }
        if (isOsx) tray.setTitle(unread > 0 ? " " + unread : "");
        mainWindow.flashFrame(isFlash);
        if (isFlash) {
          clearInterval(flashTimer);
          let flag = false;
          flashTimer = setInterval(() => {
            flag = !flag;
            tray.setImage(flag ? NativeImage.createEmpty() : trayIcon);
          }, 1000);
        } else {
          tray.setImage(trayIcon);
          clearInterval(flashTimer);
        }
        logger.info(`updateTray complete - unread: ${unread}`);
      } catch (e) {
        logger.error("updateTray inner error:", e);
      }
    });
  } else {
    if (!tray) return;
    tray.destroy();
    tray = null;
  }
}

function createMenu() {
  var menu = Menu.buildFromTemplate(mainMenu);
  if (isOsx) {
    Menu.setApplicationMenu(menu);
  } else {
    Menu.setApplicationMenu(menu);
    if (mainWindow) mainWindow.setMenu(menu);
  }
}

function regShortcut() {
  globalShortcut.register("CommandOrControl+shift+a", () => {
    isMainWindowFocusedWhenStartScreenshot = mainWindow.isFocused();
    screenshots.startCapture();
  });
  globalShortcut.register("ctrl+shift+i", () => {
    let windows = BrowserWindow.getAllWindows();
    windows.forEach((win: any) => win.openDevTools());
  });
}

const getWindowConfig = () => {
  // Note: macOS microphone permission is configured via entitlements.mac.plist:
  // - com.apple.security.device.audio-input = true (allows microphone access)
  // - com.apple.security.device.camera = true (allows camera access)
  // webSecurity defaults to true, enabling WebRTC getUserMedia() to work properly.
  // When getUserMedia({audio: true}) is called, the system will prompt for permission.

  // Load custom icon for the window
  let iconPath: string | undefined;
  if (app.isPackaged) {
    // In packaged app, icons are unpacked from asar to app.asar.unpacked
    iconPath = join(__dirname, "../../resources/icons/icon.png");
    // After asarUnpack, the actual path is in .asar.unpacked folder
    const unpackedPath = iconPath.replace("app.asar", "app.asar.unpacked");
    if (fs.existsSync(unpackedPath)) {
      iconPath = unpackedPath;
    }
  } else {
    // In development, use the source resources folder
    iconPath = join(__dirname, "../../resources/icons/icon.png");
  }

  let icon: Electron.NativeImage | undefined;
  if (fs.existsSync(iconPath)) {
    try {
      icon = NativeImage.createFromPath(iconPath);
      if (icon.isEmpty()) {
        icon = undefined;
      }
    } catch (e) {
      logger.warn("Failed to load window icon:", e);
      icon = undefined;
    }
  }

  return {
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
      preload: (() => {
        // 打包后 __dirname 是 asar 内部路径，如 /path/to/app.asar/out/main
        // preload 应该在 /path/to/app.asar/out/preload/index.js
        // 但如果打包配置把 preload 移到了 asar.unpacked，则在 /path/to/app.asar.unpacked/out/preload/index.js
        const isPacked = app.isPackaged;
        if (isPacked) {
          // asar 内部路径
          const asarPreload = path.join(__dirname, "../../preload/index.js");
          // 尝试从 app.asar.unpacked 加载（如果打包配置把 preload 解压了）
          const unpackedPreload = path.join(process.resourcesPath, "app.asar.unpacked/out/preload/index.js");
          // 使用 unpacked 路径，因为 electron-builder 把它解压了
          if (fs.existsSync(unpackedPreload)) {
            console.log("[DEBUG] Using unpacked preload:", unpackedPreload);
            return unpackedPreload;
          }
          // 尝试 asar 内部路径
          if (fs.existsSync(asarPreload)) {
            console.log("[DEBUG] Using asar preload:", asarPreload);
            return asarPreload;
          }
          // 降级：使用 unpacked 路径（打包后肯定存在）
          console.log("[DEBUG] Using unpacked preload (fallback):", unpackedPreload);
          return unpackedPreload;
        } else {
          // 开发模式
          return path.join(__dirname, "../preload/index.js");
        }
      })(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  };
};

const createNewWindow = () => {
  const NODE_ENV = process.env.NODE_ENV;
  const newWindow = new BrowserWindow(getWindowConfig());
  newWindow.center();
  newWindow.once("ready-to-show", () => {
    newWindow.show();
    newWindow.focus();
  });
  newWindow.on("close", () => newWindow.destroy());

  if (NODE_ENV == "development") {
    newWindow.loadURL("http://localhost:3001?sid=" + getPersistentSid());
  } else {
    // 独立客户端: build/ 与 out/ 同级，不再依赖 apps/web/build
    const CLIENT_BUILD = join(__dirname, "../../build/index.html");
    newWindow.loadFile(CLIENT_BUILD, { query: { sid: getPersistentSid() } });
  }

  if (!isOsx) {
    const menu = Menu.buildFromTemplate(mainMenu);
    newWindow.setMenu(menu);
  }
  return newWindow;
};

const createMainWindow = async () => {
  const NODE_ENV = process.env.NODE_ENV;
  logger.info(`createMainWindow() - NODE_ENV: ${NODE_ENV}`);

  try {
    mainWindow = new BrowserWindow(getWindowConfig());
    logger.info("BrowserWindow created");
  } catch (e) {
    logger.error("Failed to create BrowserWindow:", e);
    return;
  }

  mainWindow.center();
  mainWindow.once("ready-to-show", () => {
    logger.info("mainWindow ready-to-show");
    mainWindow.show();
    mainWindow.focus();
  });
  mainWindow.on("close", (e: any) => {
    if (forceQuit || !tray) {
      mainWindow = null;
    } else {
      e.preventDefault();
      if (mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(false);
        mainWindow.once("leave-full-screen", () => mainWindow.hide());
      } else {
        mainWindow.hide();
      }
    }
  });

  if (NODE_ENV === "development") {
    mainWindow.loadURL("http://localhost:3001");
  } else {
    // 独立客户端: build/ 与 out/ 同级，不再依赖 apps/web/build
    const CLIENT_BUILD = join(__dirname, "../../build/index.html");
    mainWindow.loadFile(CLIENT_BUILD, { query: { sid: getPersistentSid() } });
  }

  ipcMain.on("screenshots-start", (event) => {
    screenShotWindowId = event.sender.id;
    screenshots.startCapture();
  });

  ipcMain.on("get-media-access-status", async (_event, mediaType: 'camera' | 'microphone') => {
    const status = systemPreferences.getMediaAccessStatus(mediaType);
    if (status !== 'granted' && (mediaType === 'camera' || mediaType === 'microphone')) {
      await systemPreferences.askForMediaAccess(mediaType);
      return systemPreferences.getMediaAccessStatus(mediaType);
    }
    return status;
  });

  ipcMain.on("conversation-anager-unread-count", (_event, num) => {
    updateTray(num, false);
  });

  ipcMain.handle("set-window-title", (_event, title: string) => {
    try {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setTitle(title);
        logger.info(`Window title updated to: ${title}`);
      }
    } catch (e) {
      logger.error("Failed to set window title:", e);
    }
    return true;
  });

  ipcMain.on("restart-app", () => restartApp());

  ipcMain.handle("test-notification-icon", () => {
    electronNotificationManager.testIconLoading();
    electronNotificationManager.showNotification({
      title: "Icon Test",
      body: "Testing notification icon display",
      tag: "icon-test",
      urgency: 'normal',
      timeoutType: 'default',
    });
    return true;
  });

  createMenu();
  electronNotificationManager.setMainWindow(mainWindow);
  if (process.env.NODE_ENV === "development") {
    electronNotificationManager.testIconLoading();
  }
  try {
    logger.info("Step 6: Running checkUpdate...");
    checkUpdate(mainWindow);
    logger.info("Step 6: checkUpdate() called");
  } catch (e) {
    logger.error("Step 6 failed - checkUpdate:", e);
  }
};

function restartApp() {
  app.relaunch();
  app.exit(0);
}

function onDeepLink(url: string) {
  mainWindow.webContents.send("deep-link", url);
}

app.setName(TSDD_CONFIG.name);
app.on("open-url", (_event, url) => onDeepLink(url));

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

app.on("ready", () => {
  // Forward renderer console logs to main process
  ipcMain.on("renderer-log", (_event, { level, msg }) => {
    if (level === "error") {
      logger.error(`[RENDERER] ${msg}`);
    } else if (level === "warn") {
      logger.warn(`[RENDERER] ${msg}`);
    } else {
      logger.info(`[RENDERER] ${msg}`);
    }
  });

  logger.info("app.on('ready') fired");

  try {
    logger.info("Step 1: Registering shortcuts...");
    regShortcut();
    logger.info("Step 1: Shortcuts registered");
  } catch (e) {
    logger.error("Step 1 failed - regShortcut:", e);
  }

  try {
    logger.info("Step 2: Creating main window...");
    createMainWindow();
    logger.info("Step 2: createMainWindow() called");
  } catch (e) {
    logger.error("Step 2 failed - createMainWindow:", e);
  }

  if (isWin) {
    try {
      app.setAppUserModelId("颐享养老");
      logger.info("Step 3: App user model ID set");
    } catch (e) {
      logger.error("Step 3 failed - setAppUserModelId:", e);
    }
  }

  try {
    logger.info("Step 4: Initializing screenshots module...");
    if (Screenshots) {
      screenshots = new Screenshots({ singleWindow: true });
      logger.info("Step 4: Screenshots module initialized successfully");

      const onScreenShotEnd = (result?: any) => {
        if (isMainWindowFocusedWhenStartScreenshot) {
          if (result) mainWindow.webContents.send("screenshots-ok", result);
          mainWindow.show();
          isMainWindowFocusedWhenStartScreenshot = false;
        } else if (screenShotWindowId) {
          let windows = BrowserWindow.getAllWindows();
          let tms = windows.filter((win: any) => win.webContents.id === screenShotWindowId);
          if (tms.length > 0) {
            if (result) tms[0].webContents.send("screenshots-ok", result);
            tms[0].show();
          }
          screenShotWindowId = 0;
        }
      };

      screenshots.on('windowCreated', ($win: any) => {
        $win.on('focus', () => globalShortcut.register('esc', () => {
          if ($win?.isFocused()) screenshots.endCapture();
        }));
        $win.on('blur', () => globalShortcut.unregister('esc'));
        $win.on('close', () => globalShortcut.unregister('esc'));
      });

      screenshots.on("ok", (_e: any, buffer: any) => {
        let filename = tmp.tmpNameSync() + '.png';
        let image = NativeImage.createFromBuffer(buffer);
        fs.writeFileSync(filename, image.toPNG());
        onScreenShotEnd({ filePath: filename });
      });

      screenshots.on("cancel", () => onScreenShotEnd());
      screenshots.on("save", () => onScreenShotEnd());
      logger.info("Step 4: Screenshots event listeners attached");
    } else {
      logger.warn("Step 4: Screenshots module not available (disabled)");
    }
  } catch (e) {
    logger.error("Step 4 failed - screenshots init:", e);
  }

  try {
    logger.info("Step 5: Setting up tray...");
    updateTray();
    logger.info("Step 5: Tray setup complete");
  } catch (e) {
    logger.error("Step 5 failed - updateTray:", e);
  }

  logger.info("========== App Ready ==========");
});

app.on("activate", () => {
  if (!mainWindow) return createMainWindow();
  if (!mainWindow.isVisible()) mainWindow.show();
});

app.on("before-quit", () => {
  forceQuit = true;
  if (!tray) return;
  tray.destroy();
  tray = null;
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  process.platform !== "darwin" && app.quit();
});
