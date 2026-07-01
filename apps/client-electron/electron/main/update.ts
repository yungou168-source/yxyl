import { app, BrowserWindow, ipcMain } from "electron";
import { autoUpdater } from "electron-updater";
import logger from "electron-log";
import path from "path";
import TSDD_CONFIG from "./config";
const feedUrl = `${TSDD_CONFIG.updateUrl}v1/common/pcupdater/`;

let mainWindow: BrowserWindow;
const sendUpdateMessage = (opt: { cmd: string; data: any }) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(opt.cmd, opt.data);
  }
};

function checkUpdate(win: BrowserWindow) {
  logger.info("checkUpdate() called");
  autoUpdater.logger = logger;
  autoUpdater.disableWebInstaller = false;
  if (!app.isPackaged) {
    Object.defineProperty(app, "isPackaged", {
      get: () => true,
    });
    autoUpdater.updateConfigPath = path.join(
      app.getAppPath(),
      "./resources/app-update.yml"
    );
  }

  mainWindow = win;
  autoUpdater.autoDownload = false;
  autoUpdater.setFeedURL(feedUrl);

  autoUpdater.on("error", (error) => {
    logger.info("autoUpdater error:", error.message || error);
    sendUpdateMessage({ cmd: "update-error", data: error });
  });

  autoUpdater.on("update-available", (message) => {
    logger.info('检查到有更新');
    logger.info(message);
    sendUpdateMessage({ cmd: "update-available", data: message });
  });

  autoUpdater.on("update-not-available", (message) => {
    logger.info('无可用更新');
    sendUpdateMessage({ cmd: "update-not-available", data: message });
  });

  autoUpdater.on("download-progress", (progress) => {
    const downloadPercent = parseInt(`${progress.percent}`);
    sendUpdateMessage({ cmd: "download-progress", data: downloadPercent });
  });

  autoUpdater.on("update-downloaded", (releaseObj) => {
    logger.info('下载完毕！提示安装更新');
    sendUpdateMessage({ cmd: "update-downloaded", data: releaseObj });
  });

  ipcMain.on("check-update", () => {
    logger.info("手动触发检查更新");
    // Set a timeout to prevent hanging
    const timeout = setTimeout(() => {
      logger.warn("checkForUpdates timed out after 10 seconds");
    }, 10000);
    autoUpdater.checkForUpdates().finally(() => clearTimeout(timeout));
  });

  ipcMain.on("update-app", () => {
    autoUpdater.downloadUpdate();
  });

  ipcMain.on("install-update", () => {
    autoUpdater.quitAndInstall();
  });

  // Only auto-check on startup if in packaged mode
  if (app.isPackaged) {
    logger.info("Auto-checking for updates on startup...");
    const startupTimeout = setTimeout(() => {
      logger.warn("Startup update check timed out after 15 seconds");
    }, 15000);
    autoUpdater.checkForUpdates()
      .catch((err: any) => {
        // Error already logged via "error" event handler, suppress unhandled rejection
        logger.info("Startup update check promise rejected (expected if server unreachable):", err?.message || err);
      })
      .finally(() => clearTimeout(startupTimeout));
  } else {
    logger.info("Skipping startup update check in development mode");
  }
}

export default checkUpdate;
