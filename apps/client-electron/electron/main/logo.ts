import path from "path";
import { app, screen, nativeImage } from "electron";
import fs from "fs";

function resolveUnpackedPath(iconPath: string): string {
  if (!app.isPackaged) return iconPath;
  if (fs.existsSync(iconPath)) return iconPath;
  const unpackedPath = iconPath.replace("app.asar", "app.asar.unpacked");
  if (fs.existsSync(unpackedPath)) return unpackedPath;
  return iconPath;
}

function safeGetPath(relativePath: string): string {
  let fullPath = path.join(app.getAppPath(), relativePath);
  return resolveUnpackedPath(fullPath);
}

export default function getLogoPath(): string {
  let logoPath = path.join(app.getAppPath(), "./resources/logo.png");
  logoPath = resolveUnpackedPath(logoPath);
  if (!fs.existsSync(logoPath)) {
    console.warn(`Logo file not found: ${logoPath}`);
  }
  return logoPath;
}

export function getNoMessageTrayIcon() {
  let iconPath: string;
  if (process.platform === 'darwin') {
    iconPath = safeGetPath('./resources/tray/macTrayTemplate.png');
  } else if (process.platform === 'win32') {
    iconPath = safeGetPath('./resources/tray/128x128.png');
  } else if (screen.getPrimaryDisplay().scaleFactor > 1) {
    iconPath = safeGetPath('./resources/tray/128x128.png');
  } else {
    iconPath = safeGetPath('./resources/tray/128x128.png');
  }

  if (!fs.existsSync(iconPath)) {
    console.warn(`Tray icon not found: ${iconPath}, falling back to app icon`);
    const appIconPath = path.join(app.getAppPath(), 'resources/icons/icon.png');
    const resolvedAppIcon = resolveUnpackedPath(appIconPath);
    if (fs.existsSync(resolvedAppIcon)) {
      return nativeImage.createFromPath(resolvedAppIcon);
    }
    return nativeImage.createEmpty();
  }
  return iconPath;
}
