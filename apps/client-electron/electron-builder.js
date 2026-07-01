const path = require('path');
const { join } = path;

module.exports = {
  productName: "颐享养老",
  appId: "com.backback.yixiang",
  copyright: "Copyright © backback",
  directories: {
    output: "dist",
  },
  npmRebuild: false,
  asar: true,
  asarUnpack: [
    "node_modules/node-screenshots-darwin-x64/**/*",
    "node_modules/node-screenshots-darwin-arm64/**/*",
    "node_modules/electron-screenshots/**/*",
    "resources/icons/**/*",
    "resources/tray/**/*",
    "resources/mac/**/*",
    "resources/app-update.yml",
    "**/*.node",
    "electron/preload/out/**/*"
  ],
  buildDependenciesFromSource: true,
  electronDownload: {
    mirror: "https://registry.npmmirror.com/-/binary/electron/",
  },
  // 只打包 client-electron 自己的渲染进程 build，不再依赖 apps/web/build
  files: ["resources/**/*", "electron/**/*", "out-election/**/*", "build/**/*", "resources/icons/**/*", "node_modules/**/*", "electron/preload/out/**/*"],
  extraMetadata: {
    main: "out-election/index.js",
    name: "tsdaodao-client",
  },
  publish: [{
    provider: "generic",
    url: "https://www.backback.org/v1/common/pcupdater/"
  }],
  mac: {
    extendInfo: {
      NSMicrophoneUsageDescription: "授权访问麦克风",
      NSCameraUsageDescription: "授权访问摄像头",
    },
    hardenedRuntime: true,
    entitlements: "resources/mac/entitlements.mac.plist",
    entitlementsInherit: "resources/mac/entitlements.mac.plist",
    category: "public.app-category.instant-messaging",
    target: [
      {
        target: 'dmg',
        arch: ['x64', 'arm64']
      },
      {
        target: 'zip',
        arch: ['x64', 'arm64']
      },
    ],
    artifactName: '${productName}-${version}-${arch}.${ext}',
    icon: "resources/icons/icon.icns",
  },
  dmg: {
    icon: "resources/icons/icon.icns",
    iconSize: 100,
    contents: [
      { x: 380, y: 280, type: "link", path: "/Applications" },
      { x: 110, y: 280, type: "file" },
    ],
    window: { width: 500, height: 500 },
  },
  win: {
    icon: join(__dirname, "resources/icons/icon.ico"),
    verifyUpdateCodeSignature: false,
    target: [
      {
        target: 'msi',
        arch: ['x64']
      },
      {
        target: 'nsis',
        arch: ['x64']
      },
      {
        target: 'zip',
        arch: ['x64']
      },
    ],
    artifactName: "${productName}-${version}-${arch}.${ext}"
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    deleteAppDataOnUninstall: false,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: "颐享养老",
  },
  linux: {
    target: ["AppImage", "deb"],
    icon: "resources/icons/icon.icns",
  },
};
