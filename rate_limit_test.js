(function () {
    'use strict';

    // ── Resolve test target ──────────────────────────────────
    function resolveGroupChannel() {
        const vm = window.__wkApp?._conversationPage?.vm;
        if (vm?.channel && vm.channel.channelType === 2) {
            return vm.channel.getChannelKey();
        }
        const map = window.__wkApp?.ConversationVM?._sendTimestamps;
        if (map && map.size > 0) {
            for (const key of map.keys()) {
                if (key.endsWith('_2')) return key;
            }
        }
        return null;
    }

    const GROUP_KEY = resolveGroupChannel();
    console.log('[TEST] Group channel found:', GROUP_KEY || '(none — open a group chat first)');

    // ── Resolve app root (works in web and electron) ─────────
    function resolveApp() {
        if (window.__wkApp) return window.__wkApp;
        if (window.WKApp) return window.WKApp;
        // Electron renderer: modules are on the window under their package name
        const keys = Object.keys(window).filter(k =>
            k.includes('tsdaodaobase') || k.includes('tsdaodaoui')
        );
        if (keys.length > 0) return window[keys[0]]?.default || window[keys[0]];
        return null;
    }

    const App = resolveApp();
    const VMProto = App?.ConversationVM?.prototype;
    const origSendMessage = VMProto?.sendMessage?.bind(VMProto);
    const origAddToQueue = VMProto?.addSendMessageToQueue?.bind(VMProto);

    if (!origSendMessage) {
        console.error('[TEST] FATAL: ConversationVM.prototype.sendMessage not found on window.__wkApp or window.WKApp');
        return;
    }

    // ── Metrics ──────────────────────────────────────────────
    const M = {
        addToQueueCalls: [],
        sendMessageCalls: [],
        rateLimitBlocks: [],
        sdkFailures: [],
        sdkSuccesses: [],
        inputClearedEvents: [],
        timestampSnapshots: [],
    };

    // ── Helper: snapshot timestamps ────────────────────────────
    function snapshot(label) {
        const map = App?.ConversationVM?._sendTimestamps;
        if (!map) return;
        const entries = {};
        for (const [k, v] of map) {
            entries[k] = v ? v.length : 0;
        }
        M.timestampSnapshots.push({ label, entries });
        console.log(`[timestamps @${label}]`, JSON.stringify(entries));
    }

    // ── Patch addSendMessageToQueue ──────────────────────────
    VMProto.addSendMessageToQueue = function (message) {
        const entry = {
            clientMsgNo: message?.clientMsgNo,
            channel: message?.channel?.getChannelKey?.() || 'NULL/undefined',
            channelNull: !message?.channel,
        };
        M.addToQueueCalls.push(entry);
        console.log(`[addToQueue #${M.addToQueueCalls.length}]`, entry);
        return origAddToQueue(message);
    };

    // ── Patch sendMessage ────────────────────────────────────
    let _smIdx = 0;
    VMProto.sendMessage = function (content, channel) {
        const idx = ++_smIdx;
        const key = channel?.getChannelKey?.() || 'UNDEFINED';
        const chType = channel?.channelType;
        console.log(`[sendMessage #${idx}] entering channel=${key} type=${chType}`);
        return origSendMessage(content, channel).then(
            (msg) => {
                M.sdkSuccesses.push({ idx, clientMsgNo: msg?.clientMsgNo });
                console.log(`[sendMessage #${idx}] SDK SUCCESS clientMsgNo=${msg?.clientMsgNo}`);
                return msg;
            },
            (e) => {
                if (e?.isRateLimit) {
                    M.rateLimitBlocks.push({ idx, key });
                    console.log(`[sendMessage #${idx}] RATE LIMIT BLOCKED channel=${key}`);
                } else {
                    M.sdkFailures.push({ idx, key, msg: e?.message });
                    console.log(`[sendMessage #${idx}] SDK FAILED channel=${key} error=${e?.message}`);
                }
                return Promise.reject(e);
            }
        );
    };

    // ── Patch MessageInput setState to track input clearing ──
    let _origSetState = null;
    for (const C of Object.values(App || {})) {
        if (typeof C === 'function' && C.prototype && C.prototype.setState) {
            _origSetState = C.prototype.setState;
            C.prototype.setState = function (state, cb) {
                if (state && state.value === '' && this.state && this.state.value !== '') {
                    M.inputClearedEvents.push({ value: this.state.value.slice(0, 20) });
                    console.log(`[input cleared] was: "${this.state.value.slice(0, 20)}..."`);
                }
                return _origSetState.call(this, state, cb);
            };
            break;
        }
    }

    snapshot('init');

    // ═══════════════════════════════════════════════════════════
    // TEST B: addSendMessageToQueue with null channel
    // ═══════════════════════════════════════════════════════════
    console.log('\n══════════════════════════════');
    console.log('[TEST B] addSendMessageToQueue(null channel)');
    console.log('══════════════════════════════');
    (function () {
        const before = M.addToQueueCalls.length;
        try {
            VMProto.addSendMessageToQueue({
                clientMsgNo: 'test-null-' + Date.now(),
                channel: null,
            });
            console.log('[TEST B] PASS — call completed, no crash ✓');
        } catch (e) {
            console.error('[TEST B] FAIL — threw:', e.message);
            return;
        }
        const after = M.addToQueueCalls.length;
        if (after === before) {
            console.log('[TEST B] PASS — no addToQueue call was registered (early return works) ✓');
        } else {
            console.log('[TEST B] addToQueue was called despite null channel — check the guard');
        }
        const sqSize = App?.ConversationVM?.sendQueue?.size || 0;
        console.log('[TEST B] sendQueue size:', sqSize, '(should be unchanged)');
    })();

    // ═══════════════════════════════════════════════════════════
    // TEST C: sendMessage with undefined channel
    // ═══════════════════════════════════════════════════════════
    console.log('\n══════════════════════════════');
    console.log('[TEST C] sendMessage(undefined channel)');
    console.log('══════════════════════════════');
    (async function () {
        try {
            await VMProto.sendMessage(null, undefined);
            console.log('[TEST C] FAIL — should have thrown for undefined channel');
        } catch (e) {
            if (e?.message?.includes('channel is required')) {
                console.log('[TEST C] PASS — threw "channel is required" ✓');
            } else {
                console.log('[TEST C] Threw:', e?.message || e);
            }
        }
    })();

    // ═══════════════════════════════════════════════════════════
    // TEST D: SDK failure does NOT rollback timestamp
    // ═══════════════════════════════════════════════════════════
    console.log('\n══════════════════════════════');
    console.log('[TEST D] SDK failure → no timestamp rollback');
    console.log('══════════════════════════════');
    (async function () {
        if (!GROUP_KEY) {
            console.log('[TEST D] SKIP — no group channel');
            return;
        }
        const chatMgr = App?.WKSDK?.shared?.()?.chatManager;
        if (!chatMgr) {
            console.log('[TEST D] SKIP — cannot access chatManager');
            return;
        }
        const origSend = chatMgr.send.bind(chatMgr);
        chatMgr.send = function () {
            console.log('[TEST D] Simulating SDK send failure...');
            chatMgr.send = origSend; // restore
            return Promise.reject(new Error('TEST: simulated SDK failure'));
        };

        snapshot('before-testD');
        const before = App.ConversationVM._sendTimestamps.get(GROUP_KEY)?.length || 0;
        try {
            await VMProto.sendMessage(
                new App.MessageText('test-D-' + Date.now()),
                new App.Channel(GROUP_KEY.split('_')[0], 2)
            );
        } catch (e) { /* expected */ }

        snapshot('after-testD');
        const after = App.ConversationVM._sendTimestamps.get(GROUP_KEY)?.length || 0;
        console.log('[TEST D] timestamps before SDK fail:', before);
        console.log('[TEST D] timestamps after SDK fail:', after);
        if (after >= before) {
            console.log('[TEST D] PASS — timestamp NOT rolled back ✓');
        } else {
            console.log('[TEST D] FAIL — timestamp was rolled back!');
        }
    })();

    // ═══════════════════════════════════════════════════════════
    // TEST E: Rapid-fire 5 sends (if group channel available)
    // ═══════════════════════════════════════════════════════════
    console.log('\n══════════════════════════════');
    console.log('[TEST E] Rapid-fire 5 sends in group');
    console.log('══════════════════════════════');
    (async function () {
        if (!GROUP_KEY) {
            console.log('[TEST E] SKIP — open a group chat to run this test');
            return;
        }
        const texts = ['E-测试1', 'E-测试2', 'E-测试3', 'E-测试4', 'E-测试5'];
        const before = M.rateLimitBlocks.length;
        const queueBefore = M.addToQueueCalls.length;
        snapshot('before-testE');
        for (let i = 0; i < texts.length; i++) {
            await new Promise(r => setTimeout(r, 80));
            try {
                await VMProto.sendMessage(
                    new App.MessageText(texts[i]),
                    new App.Channel(GROUP_KEY.split('_')[0], 2)
                );
            } catch (e) {
                if (e?.isRateLimit) {
                    console.log(`[TEST E] msg#${i + 1} BLOCKED by rate limit ✓`);
                }
            }
            snapshot(`after-msg${i + 1}`);
        }
        snapshot('after-testE');
        const newBlocks = M.rateLimitBlocks.length - before;
        const newQueueCalls = M.addToQueueCalls.length - queueBefore;
        console.log('\n[TEST E] RESULTS:');
        console.log('  rate-limit blocks:', newBlocks, '(expect ≥ 2 for 5 sends with limit=3)');
        console.log('  addToQueue calls:', newQueueCalls, '(expect ≤ 3)');
        console.log('  sdkSuccesses:', M.sdkSuccesses.length);
        console.log('  sdkFailures:', M.sdkFailures.length);
        if (newBlocks >= 2) {
            console.log('[TEST E] PASS — rapid-fire correctly blocked ✓');
        } else {
            console.log('[TEST E] CHECK — rate-limit blocks:', newBlocks);
        }
    })();

    // ═══════════════════════════════════════════════════════════
    // Final Summary
    // ═══════════════════════════════════════════════════════════
    setTimeout(() => {
        console.log('\n══════════════════════════════');
        console.log('[SUMMARY] All tests complete');
        console.log('══════════════════════════════');
        console.log('TEST B (null channel guard):     see output above');
        console.log('TEST C (undefined channel guard): see output above');
        console.log('TEST D (no timestamp rollback):  see output above');
        console.log('TEST E (rapid-fire 5 sends):     see output above');
        console.log('Total sendMessage calls:', _smIdx);
        console.log('Total rate-limit blocks:', M.rateLimitBlocks.length);
        console.log('Total SDK failures:', M.sdkFailures.length);
        console.log('Total SDK successes:', M.sdkSuccesses.length);
        console.log('Total addToQueue calls:', M.addToQueueCalls.length);
        console.log('Total input cleared events:', M.inputClearedEvents.length);
        console.log('Timestamp snapshots:', M.timestampSnapshots.length);
        console.log('Current timestamps:', Object.fromEntries(
            [...(App?.ConversationVM?._sendTimestamps || new Map())].map(([k, v]) => [k, v?.length])
        ));
        console.log('══════════════════════════════');
    }, 3000);

})();
