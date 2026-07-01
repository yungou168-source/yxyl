"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var electron_1 = require("electron");
var electron_updater_1 = require("electron-updater");
var electron_log_1 = __importDefault(require("electron-log"));
var path_1 = __importDefault(require("path"));
var confing_1 = __importDefault(require("./confing"));
var feedUrl = "".concat(confing_1.default.updataUrl, "v1/common/pcupdater/");
var mainWindow;
// 封装更新相关的进程通信方法
var sendUpdateMessage = function (opt) {
    mainWindow.webContents.send(opt.cmd, opt.data);
};
function checkUpdate(win) {
    electron_updater_1.autoUpdater.logger = electron_log_1.default;
    electron_updater_1.autoUpdater.disableWebInstaller = false;
    // 用于本地调试
    if (!electron_1.app.isPackaged) {
        Object.defineProperty(electron_1.app, "isPackaged", {
            get: function () { return true; },
        });
        electron_updater_1.autoUpdater.updateConfigPath = path_1.default.join(electron_1.app.getAppPath(), "./resources/app-update.yml");
        // autoUpdater.forceDevUpdateConfig = true;
    }
    mainWindow = win;
    // 关闭自动更新
    electron_updater_1.autoUpdater.autoDownload = false;
    electron_updater_1.autoUpdater.setFeedURL(feedUrl);
    // 监听升级失败事件
    electron_updater_1.autoUpdater.on("error", function (error) {
        electron_log_1.default.info(error);
        sendUpdateMessage({
            cmd: "update-error",
            data: error,
        });
    });
    // 监听发现可用更新事件
    electron_updater_1.autoUpdater.on("update-available", function (message) {
        electron_log_1.default.info('检查到有更新');
        electron_log_1.default.info(message);
        sendUpdateMessage({
            cmd: "update-available",
            data: message,
        });
    });
    // 监听没有可用更新事件
    electron_updater_1.autoUpdater.on("update-not-available", function (message) {
        sendUpdateMessage({
            cmd: "update-not-available",
            data: message,
        });
    });
    // 更新下载进度事件
    electron_updater_1.autoUpdater.on("download-progress", function (progress) {
        electron_log_1.default.info(progress);
        // 计算下载百分比
        var downloadPercent = parseInt("".concat(progress.percent));
        sendUpdateMessage({
            cmd: "download-progress",
            data: downloadPercent,
        });
    });
    // 监听下载完成事件
    electron_updater_1.autoUpdater.on("update-downloaded", function (releaseObj) {
        electron_log_1.default.info('下载完毕！提示安装更新');
        sendUpdateMessage({
            cmd: "update-downloaded",
            data: releaseObj,
        });
    });
    // 接收渲染进程消息，开始检查更新
    electron_1.ipcMain.on("check-update", function () {
        //执行自动更新检查
        electron_log_1.default.info("开始检查更新");
        electron_updater_1.autoUpdater.checkForUpdates();
    });
    // 触发更新
    electron_1.ipcMain.on("update-app", function () {
        electron_updater_1.autoUpdater.downloadUpdate();
    });
    // 退出并安装更新包
    electron_1.ipcMain.on("install-update", function () {
        electron_updater_1.autoUpdater.quitAndInstall();
    });
}
exports.default = checkUpdate;
