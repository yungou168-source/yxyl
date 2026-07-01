"use strict";
/**
 * Profile IPC Handlers - 主进程与渲染进程之间的 Profile 相关通信
 *
 * 这些 handlers 负责：
 * - 渲染进程查询/操作用户账号（列表、添加、删除）
 * - 新建账号窗口、切换账号等
 *
 * Phase 4: 新增 profile:replace-temp-uid handler，
 * 用于新建账号窗口登录成功后，将临时 uid 替换为真实 uid。
 * 由于 Electron 不支持运行时修改 BrowserWindow 的 partition，
 * 策略是：主进程记录映射 -> 渲染进程关闭窗口 -> 主进程在 closed 事件中自动重建真实 uid 窗口。
 *
 * 后续补充完善：
 * - profile:refresh-menu 刷新托盘菜单
 * - profile:create-new-window 新建账号窗口
 * - profile:switch-account 切换账号
 * - profile:logout 退出当前账号
 *
 * Bug Fixes:
 * - 修复多开窗口数量无限制
 * - 修复切换账号竞态条件（先创建再关闭旧窗口）
 * - 修复退出逻辑 shouldQuit 计算错误
 * - 修复 json 解析异常时崩溃
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.tempToRealUidMap = exports.profileManager = exports.profileWindows = void 0;
exports.registerCreateProfileWindowFn = registerCreateProfileWindowFn;
exports.registerRefreshTrayMenuFn = registerRefreshTrayMenuFn;
exports.shouldSuppressWindowAllClosed = shouldSuppressWindowAllClosed;
exports.registerProfileHandlers = registerProfileHandlers;
exports.handleTempWindowClosed = handleTempWindowClosed;
exports.cleanupProfileWindow = cleanupProfileWindow;
const electron_1 = require("electron");
const profileManager_1 = require("./profileManager");
Object.defineProperty(exports, "profileManager", { enumerable: true, get: function () { return profileManager_1.profileManager; } });
// 窗口数量限制（最多同时打开10个客户端窗口）
const MAX_WINDOW_COUNT = 10;
// 动态导入 index.ts 中的 createProfileWindow（避免循环依赖）
let createProfileWindowFn = null;
function registerCreateProfileWindowFn(fn) {
    createProfileWindowFn = fn;
}
// 托盘菜单刷新回调（由 index.ts 设置）
let refreshTrayMenuFn = null;
function registerRefreshTrayMenuFn(fn) {
    refreshTrayMenuFn = fn;
}
/** 已打开的 profile 窗口映射：uid -> BrowserWindow */
exports.profileWindows = new Map();
let suppressWindowAllClosedUntil = 0;
function shouldSuppressWindowAllClosed() {
    return Date.now() < suppressWindowAllClosedUntil;
}
function closeWindowDirectly(win, options) {
    win.__tsddAllowClose = true;
    if (options === null || options === void 0 ? void 0 : options.suppressWindowAllClosed) {
        suppressWindowAllClosedUntil = Date.now() + 1500;
    }
    win.close();
}
/** 获取当前有效的（非临时/非待删除）窗口数量 */
function getActiveWindowCount() {
    let count = 0;
    for (const uid of exports.profileWindows.keys()) {
        // 排除所有 __new__ 临时 uid（无论是否在映射中）
        if (!uid.startsWith("__new__")) {
            count++;
        }
    }
    return count;
}
// ------------------------------------------------------------------
// IPC Handlers
// ------------------------------------------------------------------
function registerProfileHandlers() {
    // 获取账号列表
    electron_1.ipcMain.handle("profile:list", () => {
        return profileManager_1.profileManager.listProfiles();
    });
    // 获取单个账号信息
    electron_1.ipcMain.handle("profile:get", (_event, uid) => {
        return profileManager_1.profileManager.getProfile(uid);
    });
    // 获取已保存的账号凭证（用户名和密码，用于记住密码）
    electron_1.ipcMain.handle("profile:get-credentials", (_event, uid) => {
        return profileManager_1.profileManager.getCredentials(uid);
    });
    // 保存账号登录信息到主进程（按真实 uid 持久化），用于跨 partition 恢复登录态
    electron_1.ipcMain.handle("profile:save-login-info", (_event, uid, loginInfo) => {
        profileManager_1.profileManager.saveLoginInfo(uid, loginInfo);
    });
    // 读取已保存的登录信息
    electron_1.ipcMain.handle("profile:get-login-info", (_event, uid) => {
        return profileManager_1.profileManager.getLoginInfo(uid);
    });
    // 获取上次活动的账号
    electron_1.ipcMain.handle("profile:get-last-active", () => {
        return profileManager_1.profileManager.getLastActiveUid();
    });
    // 注册/更新账号信息（登录成功后在渲染进程调用）
    electron_1.ipcMain.handle("profile:on-login", (_event, profileInfo) => {
        profileManager_1.profileManager.addOrUpdateProfile(profileInfo);
        // 如果有凭证则保存
        if (profileInfo.uid && profileInfo._credentials) {
            profileManager_1.profileManager.saveCredentials(profileInfo.uid, profileInfo._credentials);
        }
        refreshTrayMenuFn === null || refreshTrayMenuFn === void 0 ? void 0 : refreshTrayMenuFn();
    });
    // 删除账号
    electron_1.ipcMain.handle("profile:remove", (_event, uid) => {
        const win = exports.profileWindows.get(uid);
        if (win && !win.isDestroyed()) {
            closeWindowDirectly(win);
        }
        exports.profileWindows.delete(uid);
        profileManager_1.profileManager.removeProfile(uid);
        refreshTrayMenuFn === null || refreshTrayMenuFn === void 0 ? void 0 : refreshTrayMenuFn();
    });
    // 获取当前窗口对应的 uid
    electron_1.ipcMain.handle("profile:get-current-uid", (event) => {
        const win = electron_1.BrowserWindow.fromWebContents(event.sender);
        if (!win)
            return undefined;
        for (const [uid, w] of exports.profileWindows) {
            if (w === win)
                return uid;
        }
        return undefined;
    });
    // 获取指定 uid 的 session ID
    electron_1.ipcMain.handle("profile:get-session-id", (_event, uid) => {
        return profileManager_1.profileManager.getOrCreateSessionId(uid);
    });
    // 检查是否已存在某 uid 的窗口
    electron_1.ipcMain.handle("profile:has-window", (_event, uid) => {
        const win = exports.profileWindows.get(uid);
        return win !== undefined && !win.isDestroyed();
    });
    // 获取当前窗口数量
    electron_1.ipcMain.handle("profile:get-window-count", () => {
        return getActiveWindowCount();
    });
    // 获取最大窗口数量限制
    electron_1.ipcMain.handle("profile:get-max-window-count", () => {
        return MAX_WINDOW_COUNT;
    });
    // 切换到已有窗口（激活窗口）
    electron_1.ipcMain.handle("profile:focus-window", (_event, uid) => {
        const win = exports.profileWindows.get(uid);
        if (!win || win.isDestroyed())
            return false;
        win.show();
        if (win.isMinimized())
            win.restore();
        win.focus();
        return true;
    });
    // 关闭指定 uid 的窗口
    electron_1.ipcMain.handle("profile:close-window", (_event, uid) => {
        const win = exports.profileWindows.get(uid);
        if (win && !win.isDestroyed()) {
            closeWindowDirectly(win, {
                suppressWindowAllClosed: uid.startsWith("__new__") && exports.tempToRealUidMap.has(uid),
            });
        }
        exports.profileWindows.delete(uid);
    });
    // Phase 4: 替换新建账号窗口的临时 uid 为真实 uid
    electron_1.ipcMain.handle("profile:replace-temp-uid", (_event, { tempUid, realUid }) => {
        try {
            if (!tempUid || !tempUid.startsWith("__new__")) {
                console.warn(`[ProfileHandlers] replace-temp-uid: invalid tempUid=${tempUid}, ignoring`);
                return false;
            }
            console.log(`[ProfileHandlers] replace-temp-uid registered: ${tempUid} -> ${realUid}`);
            exports.tempToRealUidMap.set(tempUid, realUid);
            return true;
        }
        catch (err) {
            console.error("[ProfileHandlers] profile:replace-temp-uid failed:", err);
            return false;
        }
    });
    // 补充：刷新托盘菜单
    electron_1.ipcMain.handle("profile:refresh-menu", () => {
        if (refreshTrayMenuFn) {
            try {
                refreshTrayMenuFn();
            }
            catch (e) {
                console.error("[ProfileHandlers] refreshTrayMenuFn failed:", e);
            }
        }
    });
    // 补充：新建账号窗口（支持传入预填凭证）
    electron_1.ipcMain.handle("profile:create-new-window", (_event, credentials) => {
        // 检查窗口数量限制
        if (getActiveWindowCount() >= MAX_WINDOW_COUNT) {
            console.warn(`[ProfileHandlers] Max window count (${MAX_WINDOW_COUNT}) reached, rejecting new window`);
            return { success: false, error: `已达到最大窗口数量限制（${MAX_WINDOW_COUNT}个）` };
        }
        const tempUid = `__new__${Date.now()}`;
        if (createProfileWindowFn) {
            // 将凭证编码为 URL 参数传递给新窗口
            const extraQueryParams = {};
            if (credentials === null || credentials === void 0 ? void 0 : credentials.username)
                extraQueryParams.username = credentials.username;
            if (credentials === null || credentials === void 0 ? void 0 : credentials.password)
                extraQueryParams.password = credentials.password;
            createProfileWindowFn(tempUid, "新账号", extraQueryParams);
            console.log(`[ProfileHandlers] New account window created: ${tempUid}, credentials: ${!!(credentials === null || credentials === void 0 ? void 0 : credentials.username)}`);
        }
        else {
            console.error("[ProfileHandlers] createProfileWindowFn not registered yet!");
            return { success: false, error: "主进程未就绪" };
        }
        return { success: true, tempUid };
    });
    // 补充：切换账号
    electron_1.ipcMain.handle("profile:switch-account", async (event, targetUid) => {
        try {
            const currentWin = electron_1.BrowserWindow.fromWebContents(event.sender);
            if (!currentWin)
                return { success: false, error: "当前窗口无效" };
            // 获取当前窗口的 uid
            let currentUid;
            for (const [uid, w] of exports.profileWindows) {
                if (w === currentWin) {
                    currentUid = uid;
                    break;
                }
            }
            const targetProfile = profileManager_1.profileManager.getProfile(targetUid);
            const titleSuffix = (targetProfile === null || targetProfile === void 0 ? void 0 : targetProfile.name) || (targetProfile === null || targetProfile === void 0 ? void 0 : targetProfile.shortNo) || targetUid;
            // 如果目标窗口已存在，直接聚焦并关闭当前窗口
            const existingWin = exports.profileWindows.get(targetUid);
            if (existingWin && !existingWin.isDestroyed()) {
                existingWin.show();
                if (existingWin.isMinimized())
                    existingWin.restore();
                existingWin.focus();
                // 关闭当前窗口（延迟100ms，避免竞态）
                const winToClose = currentWin;
                setTimeout(() => {
                    if (winToClose && !winToClose.isDestroyed()) {
                        closeWindowDirectly(winToClose);
                    }
                }, 100);
                return { success: true };
            }
            // 目标窗口不存在，先创建
            if (!createProfileWindowFn)
                return { success: false, error: "主进程未就绪" };
            createProfileWindowFn(targetUid, titleSuffix);
            // 再关闭当前窗口
            const winToClose2 = currentWin;
            setTimeout(() => {
                if (winToClose2 && !winToClose2.isDestroyed()) {
                    closeWindowDirectly(winToClose2);
                }
            }, 100);
            return { success: true };
        }
        catch (err) {
            console.error("[ProfileHandlers] profile:switch-account failed:", err);
            return { success: false, error: String(err) };
        }
    });
    // 补充：退出当前账号（清除登录态但保留凭证，重新加载显示登录页）
    electron_1.ipcMain.handle("profile:logout", async (event) => {
        try {
            const currentWin = electron_1.BrowserWindow.fromWebContents(event.sender);
            if (!currentWin)
                return { closed: false, shouldQuit: false, error: "当前窗口无效" };
            // 获取当前窗口的 uid
            let currentUid;
            for (const [uid, w] of exports.profileWindows) {
                if (w === currentWin) {
                    currentUid = uid;
                    break;
                }
            }
            // 清除登录态但保留凭证
            if (currentUid && !currentUid.startsWith("__new__")) {
                profileManager_1.profileManager.logoutProfile(currentUid);
            }
            refreshTrayMenuFn === null || refreshTrayMenuFn === void 0 ? void 0 : refreshTrayMenuFn();
            // 计算关闭后是否应该退出应用（窗口数量<=1时退出）
            const shouldQuit = exports.profileWindows.size <= 1;
            // 关闭窗口（下次打开时可从主进程恢复登录态）
            if (!currentWin.isDestroyed()) {
                closeWindowDirectly(currentWin);
            }
            return { closed: true, shouldQuit };
        }
        catch (err) {
            console.error("[ProfileHandlers] profile:logout failed:", err);
            return { closed: false, shouldQuit: false, error: String(err) };
        }
    });
    // 退出登录（保留凭证+保留窗口，重新加载显示登录页，不退出应用）
    electron_1.ipcMain.handle("profile:logout-keep-window", async (event) => {
        try {
            const currentWin = electron_1.BrowserWindow.fromWebContents(event.sender);
            if (!currentWin)
                return { success: false, error: "当前窗口无效" };
            let currentUid;
            for (const [uid, w] of exports.profileWindows) {
                if (w === currentWin) {
                    currentUid = uid;
                    break;
                }
            }
            if (currentUid && !currentUid.startsWith("__new__")) {
                profileManager_1.profileManager.logoutProfile(currentUid);
            }
            refreshTrayMenuFn === null || refreshTrayMenuFn === void 0 ? void 0 : refreshTrayMenuFn();
            return { success: true };
        }
        catch (err) {
            console.error("[ProfileHandlers] profile:logout-keep-window failed:", err);
            return { success: false, error: String(err) };
        }
    });
    // 退出登录并重新加载当前窗口（清除登录态后刷新页面回到登录页）
    electron_1.ipcMain.handle("profile:logout-reload", async (event) => {
        try {
            const currentWin = electron_1.BrowserWindow.fromWebContents(event.sender);
            if (!currentWin)
                return { success: false, error: "当前窗口无效" };
            let currentUid;
            for (const [uid, w] of exports.profileWindows) {
                if (w === currentWin) {
                    currentUid = uid;
                    break;
                }
            }
            if (currentUid && !currentUid.startsWith("__new__")) {
                profileManager_1.profileManager.logoutProfile(currentUid);
            }
            refreshTrayMenuFn === null || refreshTrayMenuFn === void 0 ? void 0 : refreshTrayMenuFn();
            // 重新加载当前窗口
            if (!currentWin.isDestroyed()) {
                currentWin.webContents.reload();
            }
            return { success: true };
        }
        catch (err) {
            console.error("[ProfileHandlers] profile:logout-reload failed:", err);
            return { success: false, error: String(err) };
        }
    });
}
/**
 * Phase 4: 临时 uid -> 真实 uid 映射
 */
exports.tempToRealUidMap = new Map();
/**
 * Phase 4: 处理临时窗口关闭后的重建逻辑。
 */
function handleTempWindowClosed(tempUid) {
    const realUid = exports.tempToRealUidMap.get(tempUid);
    if (!realUid)
        return;
    console.log(`[ProfileHandlers] Temp window ${tempUid} closed, migrating to real uid: ${realUid}`);
    // Fix 6: localStorage 迁移
    // 将临时窗口的 session.id 复制到真实 uid 的 profile 目录
    // 这样真实 uid 窗口会使用同一个 sid，从而访问同一份 localStorage 数据
    try {
        const tempSidFile = profileManager_1.profileManager.getSessionIdFilePath(tempUid);
        const realSidFile = profileManager_1.profileManager.getSessionIdFilePath(realUid);
        // 确保真实 uid 的 profile 目录存在
        const realProfileDir = profileManager_1.profileManager.getProfilePath(realUid);
        // 如果真实 uid 还没有 session.id，则从临时窗口复制
        const fs = require("fs");
        if (!fs.existsSync(realSidFile) && fs.existsSync(tempSidFile)) {
            const tempSid = fs.readFileSync(tempSidFile, "utf8").trim();
            if (tempSid && tempSid.length >= 4) {
                fs.writeFileSync(realSidFile, tempSid, "utf8");
                console.log(`[ProfileHandlers] localStorage migration: copied sid from ${tempUid} to ${realUid}`);
            }
        }
    }
    catch (err) {
        console.error("[ProfileHandlers] localStorage migration failed:", err);
    }
    exports.tempToRealUidMap.delete(tempUid);
    exports.profileWindows.delete(tempUid);
    const profile = profileManager_1.profileManager.getProfile(realUid);
    const titleSuffix = (profile === null || profile === void 0 ? void 0 : profile.name) || (profile === null || profile === void 0 ? void 0 : profile.shortNo) || realUid;
    setTimeout(() => {
        if (createProfileWindowFn) {
            createProfileWindowFn(realUid, titleSuffix);
            console.log(`[ProfileHandlers] Real uid window created: ${realUid}`);
            refreshTrayMenuFn === null || refreshTrayMenuFn === void 0 ? void 0 : refreshTrayMenuFn();
        }
        else {
            console.error("[ProfileHandlers] createProfileWindowFn not registered yet!");
        }
    }, 100);
}
/** 从 profileWindows 中移除已销毁的窗口记录 */
function cleanupProfileWindow(uid) {
    if (exports.tempToRealUidMap.has(uid)) {
        handleTempWindowClosed(uid);
        return;
    }
    exports.profileWindows.delete(uid);
    refreshTrayMenuFn === null || refreshTrayMenuFn === void 0 ? void 0 : refreshTrayMenuFn();
}
