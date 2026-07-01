"use strict";
/**
 * ProfileManager - 多账号 Profile 管理器
 *
 * 每个登录账号（uid）在磁盘上拥有独立的存储目录：
 *   app.getPath("userData")/profiles/{uid}/
 *     ├── session.id        - 该 profile 的独立会话 ID（用于 localStorage 隔离）
 *     └── (Electron partition 数据，存储在 Electron Session 的 diskPath 中)
 *
 * 账号索引存储在：
 *   app.getPath("userData")/profiles.json
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.profileManager = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const electron_1 = require("electron");
const PROFILES_FILE = "profiles.json";
class ProfileManager {
    constructor() {
        this.basePath = "";
        this.profilesPath = "";
        this.registry = null;
        // basePath 和 profilesPath 延迟初始化，因为 app.getPath 在 app ready 前可能不稳定
    }
    /** 延迟初始化路径（仅在 app ready 后调用） */
    ensureInitialized() {
        if (this.profilesPath)
            return; // 已初始化
        try {
            this.basePath = electron_1.app.getPath("userData");
        }
        catch (_) {
            // app 尚未 ready，使用 fallback 路径
            const appData = process.env.APPDATA || process.env.HOME || "/tmp";
            this.basePath = path_1.default.join(appData, "tsdaodao-client");
        }
        this.profilesPath = path_1.default.join(this.basePath, "profiles");
        this.ensureDir(this.profilesPath);
    }
    getProfilesFilePath() {
        this.ensureInitialized();
        return path_1.default.join(this.basePath, PROFILES_FILE);
    }
    ensureDir(p) {
        if (!fs_1.default.existsSync(p)) {
            fs_1.default.mkdirSync(p, { recursive: true });
        }
    }
    // ------------------------------------------------------------------
    // 目录路径
    // ------------------------------------------------------------------
    /** 获取某 uid 的 profile 目录，不存在则自动创建 */
    getProfilePath(uid) {
        this.ensureInitialized();
        const dir = path_1.default.join(this.profilesPath, uid);
        this.ensureDir(dir);
        return dir;
    }
    /** 获取某 uid 的 session.id 文件路径 */
    getSessionIdFilePath(uid) {
        return path_1.default.join(this.getProfilePath(uid), "session.id");
    }
    // ------------------------------------------------------------------
    // Session ID（用于前端 localStorage 隔离）
    // ------------------------------------------------------------------
    /**
     * 读取或创建某 uid 的 session ID。
     * session ID 是前端 localStorage 的命名空间前缀。
     * 同一 uid 下的所有 localStorage 数据共享同一个 session ID，
     * 以便应用重启后能恢复 session。
     */
    getOrCreateSessionId(uid) {
        const filePath = this.getSessionIdFilePath(uid);
        try {
            if (fs_1.default.existsSync(filePath)) {
                const sid = fs_1.default.readFileSync(filePath, "utf8").trim();
                if (sid && sid.length >= 4)
                    return sid;
            }
        }
        catch (_) { /* ignore */ }
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        let newSid = "";
        for (let i = 0; i < 12; i++) {
            newSid += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        try {
            const dir = path_1.default.dirname(filePath);
            if (!fs_1.default.existsSync(dir))
                fs_1.default.mkdirSync(dir, { recursive: true });
            fs_1.default.writeFileSync(filePath, newSid, "utf8");
        }
        catch (_) { /* ignore */ }
        return newSid;
    }
    // ------------------------------------------------------------------
    // Registry（账号索引）
    // ------------------------------------------------------------------
    loadRegistry() {
        if (this.registry)
            return this.registry;
        this.ensureInitialized();
        try {
            const raw = fs_1.default.readFileSync(this.getProfilesFilePath(), "utf8");
            const parsed = JSON.parse(raw);
            // 确保解析结果是有效的 Registry 结构
            if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.profiles)) {
                console.warn("[ProfileManager] Invalid registry format, resetting to empty");
                this.registry = { profiles: [] };
            }
            else {
                this.registry = parsed;
            }
        }
        catch (err) {
            console.warn("[ProfileManager] Failed to load registry, resetting to empty:", err);
            this.registry = { profiles: [] };
        }
        return this.registry;
    }
    saveRegistry() {
        this.ensureInitialized();
        try {
            const filePath = this.getProfilesFilePath();
            const dir = path_1.default.dirname(filePath);
            if (!fs_1.default.existsSync(dir))
                fs_1.default.mkdirSync(dir, { recursive: true });
            fs_1.default.writeFileSync(filePath, JSON.stringify(this.registry, null, 2), "utf8");
        }
        catch (e) {
            console.error("[ProfileManager] Failed to save registry:", e);
        }
    }
    /** 列出所有已保存的账号 */
    listProfiles() {
        return this.loadRegistry().profiles;
    }
    /** 获取单个账号信息 */
    getProfile(uid) {
        return this.loadRegistry().profiles.find((p) => p.uid === uid);
    }
    /** 添加或更新账号信息（登录成功后调用） */
    addOrUpdateProfile(info) {
        var _a, _b;
        const reg = this.loadRegistry();
        const idx = reg.profiles.findIndex((p) => p.uid === info.uid);
        if (idx >= 0) {
            // 合并：保留 token 和 password（用于自动登录），更新其他字段
            reg.profiles[idx] = Object.assign(Object.assign(Object.assign({}, reg.profiles[idx]), info), { token: (_a = info.token) !== null && _a !== void 0 ? _a : reg.profiles[idx].token, password: (_b = info.password) !== null && _b !== void 0 ? _b : reg.profiles[idx].password });
        }
        else {
            reg.profiles.push(info);
        }
        reg.lastActiveUid = info.uid;
        this.saveRegistry();
    }
    /** 删除账号（从 registry 中完全移除，profile 目录保留） */
    removeProfile(uid) {
        var _a;
        const reg = this.loadRegistry();
        reg.profiles = reg.profiles.filter((p) => p.uid !== uid);
        if (reg.lastActiveUid === uid) {
            reg.lastActiveUid = reg.profiles.length > 0 ? (_a = reg.profiles[0]) === null || _a === void 0 ? void 0 : _a.uid : undefined;
        }
        this.saveRegistry();
    }
    /**
     * 退出登录（清除登录态但保留凭证）。
     * 与 removeProfile 的区别：不会从 registry 中移除账号，下次登录时可自动填充凭证。
     * - 清除 login_info.json（token/登录态）
     * - 保留 credentials.json（用户名+密码）
     * - 保留 profiles.json 中的账号条目
     */
    logoutProfile(uid) {
        if (!uid)
            return;
        // 清除登录信息文件（token 等）
        try {
            const loginInfoPath = this.getLoginInfoFilePath(uid);
            if (fs_1.default.existsSync(loginInfoPath)) {
                fs_1.default.unlinkSync(loginInfoPath);
            }
        }
        catch (e) {
            console.error("[ProfileManager] Failed to delete login info:", e);
        }
        // 更新 registry：清除 lastActiveUid
        const reg = this.loadRegistry();
        if (reg.lastActiveUid === uid) {
            reg.lastActiveUid = undefined;
        }
        this.saveRegistry();
        console.log(`[ProfileManager] Logged out profile: ${uid} (credentials preserved)`);
    }
    /** 获取上次活动的账号 uid */
    getLastActiveUid() {
        return this.loadRegistry().lastActiveUid;
    }
    /** 设置上次活动的账号 uid */
    setLastActiveUid(uid) {
        const reg = this.loadRegistry();
        reg.lastActiveUid = uid;
        this.saveRegistry();
    }
    // ------------------------------------------------------------------
    // 账号凭证（用户名+密码，用于记住密码自动登录）
    // ------------------------------------------------------------------
    /** 获取某 uid 的凭证文件路径 */
    getCredentialsFilePath(uid) {
        return path_1.default.join(this.getProfilePath(uid), "credentials.json");
    }
    /** 获取已保存的账号凭证 */
    getCredentials(uid) {
        try {
            const filePath = this.getCredentialsFilePath(uid);
            if (fs_1.default.existsSync(filePath)) {
                const raw = fs_1.default.readFileSync(filePath, "utf8");
                return JSON.parse(raw);
            }
        }
        catch (_) { /* ignore */ }
        return null;
    }
    /** 保存账号凭证（用户名和密码） */
    saveCredentials(uid, credentials) {
        try {
            const filePath = this.getCredentialsFilePath(uid);
            const dir = path_1.default.dirname(filePath);
            if (!fs_1.default.existsSync(dir))
                fs_1.default.mkdirSync(dir, { recursive: true });
            fs_1.default.writeFileSync(filePath, JSON.stringify(credentials), "utf8");
        }
        catch (e) {
            console.error("[ProfileManager] Failed to save credentials:", e);
        }
    }
    // ------------------------------------------------------------------
    // 登录信息（token/name/shortNo 等），用于跨 partition 恢复登录态
    // 当临时 uid 窗口登录成功并切换到真实 uid 窗口时，新窗口可从这里恢复
    // ------------------------------------------------------------------
    /** 持久化保存的 LoginInfo 字段子集 */
    getLoginInfoFilePath(uid) {
        return path_1.default.join(this.getProfilePath(uid), "login_info.json");
    }
    /** 保存登录信息到主进程（按真实 uid 维度持久化） */
    saveLoginInfo(uid, loginInfo) {
        if (!uid)
            return;
        try {
            const filePath = this.getLoginInfoFilePath(uid);
            const dir = path_1.default.dirname(filePath);
            if (!fs_1.default.existsSync(dir))
                fs_1.default.mkdirSync(dir, { recursive: true });
            fs_1.default.writeFileSync(filePath, JSON.stringify(loginInfo), "utf8");
        }
        catch (e) {
            console.error("[ProfileManager] Failed to save login info:", e);
        }
    }
    /** 读取已保存的登录信息（按 uid） */
    getLoginInfo(uid) {
        if (!uid)
            return null;
        try {
            const filePath = this.getLoginInfoFilePath(uid);
            if (fs_1.default.existsSync(filePath)) {
                const raw = fs_1.default.readFileSync(filePath, "utf8");
                return JSON.parse(raw);
            }
        }
        catch (_) { /* ignore */ }
        return null;
    }
    // ------------------------------------------------------------------
    // 迁移：兼容旧版单账号数据
    // ------------------------------------------------------------------
    /**
     * 检测并迁移旧版（单账号时代）的 session.id 数据到新的 profiles 目录。
     * 旧数据迁移到 __legacy__ profile。
     * 迁移完成后不再保留旧的 session.id。
     */
    migrateLegacyData(logger) {
        this.ensureInitialized();
        const legacySessionFile = path_1.default.join(this.basePath, "session.id");
        if (!fs_1.default.existsSync(legacySessionFile))
            return null;
        const legacyUid = "__legacy__";
        const targetSidFile = this.getSessionIdFilePath(legacyUid);
        try {
            const legacySid = fs_1.default.readFileSync(legacySessionFile, "utf8").trim();
            if (legacySid && legacySid.length >= 4) {
                // 写入新位置
                const targetDir = path_1.default.dirname(targetSidFile);
                if (!fs_1.default.existsSync(targetDir))
                    fs_1.default.mkdirSync(targetDir, { recursive: true });
                fs_1.default.writeFileSync(targetSidFile, legacySid, "utf8");
                // 注册 legacy profile
                this.addOrUpdateProfile({
                    uid: legacyUid,
                    name: "旧账号",
                    lastLoginAt: Date.now(),
                });
                // 备份旧文件（可选）
                const backupPath = legacySessionFile + ".bak";
                fs_1.default.writeFileSync(backupPath, legacySid, "utf8");
                fs_1.default.unlinkSync(legacySessionFile);
                logger === null || logger === void 0 ? void 0 : logger.info(`[ProfileManager] Migrated legacy session data to profile: ${legacyUid}`);
                return legacyUid;
            }
        }
        catch (e) {
            logger === null || logger === void 0 ? void 0 : logger.error("[ProfileManager] Failed to migrate legacy data:", e);
        }
        return null;
    }
}
exports.profileManager = new ProfileManager();
