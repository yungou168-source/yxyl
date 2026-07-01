"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRandomSid = getRandomSid;
function getRandomSid() {
    return Math.random().toString(36).slice(-6);
    ;
}
