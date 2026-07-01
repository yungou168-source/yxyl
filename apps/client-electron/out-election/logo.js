"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = getLogoPath;
exports.getNoMessageTrayIcon = getNoMessageTrayIcon;
const path_1 = __importDefault(require("path"));
const electron_1 = require("electron");
const fs_1 = __importDefault(require("fs"));
function resolveUnpackedPath(iconPath) {
    if (!electron_1.app.isPackaged)
        return iconPath;
    if (fs_1.default.existsSync(iconPath))
        return iconPath;
    const unpackedPath = iconPath.replace("app.asar", "app.asar.unpacked");
    if (fs_1.default.existsSync(unpackedPath))
        return unpackedPath;
    return iconPath;
}
function safeGetPath(relativePath) {
    let fullPath = path_1.default.join(electron_1.app.getAppPath(), relativePath);
    return resolveUnpackedPath(fullPath);
}
function getLogoPath() {
    let logoPath = path_1.default.join(electron_1.app.getAppPath(), "./resources/logo.png");
    logoPath = resolveUnpackedPath(logoPath);
    if (!fs_1.default.existsSync(logoPath)) {
        console.warn(`Logo file not found: ${logoPath}`);
    }
    return logoPath;
}
function getNoMessageTrayIcon() {
    let iconPath;
    if (process.platform === 'darwin') {
        iconPath = safeGetPath('./resources/tray/macTrayTemplate.png');
    }
    else if (process.platform === 'win32') {
        iconPath = safeGetPath('./resources/tray/128x128.png');
    }
    else if (electron_1.screen.getPrimaryDisplay().scaleFactor > 1) {
        iconPath = safeGetPath('./resources/tray/128x128.png');
    }
    else {
        iconPath = safeGetPath('./resources/tray/128x128.png');
    }
    if (!fs_1.default.existsSync(iconPath)) {
        console.warn(`Tray icon not found: ${iconPath}, falling back to app icon`);
        const appIconPath = path_1.default.join(electron_1.app.getAppPath(), 'resources/icons/icon.png');
        const resolvedAppIcon = resolveUnpackedPath(appIconPath);
        if (fs_1.default.existsSync(resolvedAppIcon)) {
            return electron_1.nativeImage.createFromPath(resolvedAppIcon);
        }
        return electron_1.nativeImage.createEmpty();
    }
    return iconPath;
}
