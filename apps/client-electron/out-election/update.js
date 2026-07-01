"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const electron_updater_1 = require("electron-updater");
const electron_log_1 = __importDefault(require("electron-log"));
const path_1 = __importDefault(require("path"));
const config_1 = __importDefault(require("./config"));
const feedUrl = `${config_1.default.updateUrl}v1/common/pcupdater/`;
let mainWindow;
const sendUpdateMessage = (opt) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(opt.cmd, opt.data);
    }
};
function checkUpdate(win) {
    electron_log_1.default.info("checkUpdate() called");
    electron_updater_1.autoUpdater.logger = electron_log_1.default;
    electron_updater_1.autoUpdater.disableWebInstaller = false;
    if (!electron_1.app.isPackaged) {
        Object.defineProperty(electron_1.app, "isPackaged", {
            get: () => true,
        });
        electron_updater_1.autoUpdater.updateConfigPath = path_1.default.join(electron_1.app.getAppPath(), "./resources/app-update.yml");
    }
    mainWindow = win;
    electron_updater_1.autoUpdater.autoDownload = false;
    electron_updater_1.autoUpdater.setFeedURL(feedUrl);
    electron_updater_1.autoUpdater.on("error", (error) => {
        electron_log_1.default.info("autoUpdater error:", error.message || error);
        sendUpdateMessage({ cmd: "update-error", data: error });
    });
    electron_updater_1.autoUpdater.on("update-available", (message) => {
        electron_log_1.default.info('检查到有更新');
        electron_log_1.default.info(message);
        sendUpdateMessage({ cmd: "update-available", data: message });
    });
    electron_updater_1.autoUpdater.on("update-not-available", (message) => {
        electron_log_1.default.info('无可用更新');
        sendUpdateMessage({ cmd: "update-not-available", data: message });
    });
    electron_updater_1.autoUpdater.on("download-progress", (progress) => {
        const downloadPercent = parseInt(`${progress.percent}`);
        sendUpdateMessage({ cmd: "download-progress", data: downloadPercent });
    });
    electron_updater_1.autoUpdater.on("update-downloaded", (releaseObj) => {
        electron_log_1.default.info('下载完毕！提示安装更新');
        sendUpdateMessage({ cmd: "update-downloaded", data: releaseObj });
    });
    electron_1.ipcMain.on("check-update", () => {
        electron_log_1.default.info("手动触发检查更新");
        // Set a timeout to prevent hanging
        const timeout = setTimeout(() => {
            electron_log_1.default.warn("checkForUpdates timed out after 10 seconds");
        }, 10000);
        electron_updater_1.autoUpdater.checkForUpdates().finally(() => clearTimeout(timeout));
    });
    electron_1.ipcMain.on("update-app", () => {
        electron_updater_1.autoUpdater.downloadUpdate();
    });
    electron_1.ipcMain.on("install-update", () => {
        electron_updater_1.autoUpdater.quitAndInstall();
    });
    // Only auto-check on startup if in packaged mode
    if (electron_1.app.isPackaged) {
        electron_log_1.default.info("Auto-checking for updates on startup...");
        const startupTimeout = setTimeout(() => {
            electron_log_1.default.warn("Startup update check timed out after 15 seconds");
        }, 15000);
        electron_updater_1.autoUpdater.checkForUpdates()
            .catch((err) => {
            // Error already logged via "error" event handler, suppress unhandled rejection
            electron_log_1.default.info("Startup update check promise rejected (expected if server unreachable):", (err === null || err === void 0 ? void 0 : err.message) || err);
        })
            .finally(() => clearTimeout(startupTimeout));
    }
    else {
        electron_log_1.default.info("Skipping startup update check in development mode");
    }
}
exports.default = checkUpdate;
