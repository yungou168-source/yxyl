"use strict";
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
var electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld("__POWERED_ELECTRON__", true);
electron_1.contextBridge.exposeInMainWorld("ipc", {
    send: function (channel) {
        var args = [];
        for (var _i = 1; _i < arguments.length; _i++) {
            args[_i - 1] = arguments[_i];
        }
        return electron_1.ipcRenderer.send.apply(electron_1.ipcRenderer, __spreadArray([channel], args, false));
    },
    invoke: function (channel) {
        var args = [];
        for (var _i = 1; _i < arguments.length; _i++) {
            args[_i - 1] = arguments[_i];
        }
        return electron_1.ipcRenderer.invoke.apply(electron_1.ipcRenderer, __spreadArray([channel], args, false));
    },
    on: function (channel, listener) {
        electron_1.ipcRenderer.on(channel, listener);
    },
    once: function (channel, listener) {
        electron_1.ipcRenderer.once(channel, listener);
    },
});
// Expose native notification API
electron_1.contextBridge.exposeInMainWorld("electronNotification", {
    show: function (options) { return electron_1.ipcRenderer.invoke('show-native-notification', options); },
    close: function (tag) { return electron_1.ipcRenderer.invoke('close-native-notification', tag); },
    closeAll: function () { return electron_1.ipcRenderer.invoke('close-all-native-notifications'); },
    onClicked: function (callback) {
        console.log("onClicked");
        electron_1.ipcRenderer.on('notification-clicked', function (event, data) { return callback(data); });
    },
    onActionClicked: function (callback) {
        electron_1.ipcRenderer.on('notification-action-clicked', function (event, data) { return callback(data); });
    },
    // Test notification icon
    testNotificationIcon: function () { return electron_1.ipcRenderer.invoke('test-notification-icon'); },
});
