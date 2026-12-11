// HW Engine v21.9.1 — Единая строго последовательная очередь сохранений (исключает гонки saveChat / saveMetadata и ошибки «Chat could not be saved»)

let _timer = null;
let _running = false;
let _wantChat = false;
let _wantMeta = false;
let _lastCtxGetter = null;
let _resolvers = [];
let _lastDoneAt = 0;

const DEBOUNCE_MS = 600;
const MIN_GAP_MS = 500;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runWithRetry(fn, label) {
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            await fn();
            return true;
        } catch (e) {
            console.warn(`[HW] ${label} err (attempt ${attempt + 1}/2)`, e);
            if (attempt === 0) await sleep(700);
        }
    }
    return false;
}

async function pump() {
    if (_running) return;
    _running = true;
    try {
        while (_wantChat || _wantMeta) {
            const gap = MIN_GAP_MS - (Date.now() - _lastDoneAt);
            if (gap > 0) await sleep(gap);

            const doChat = _wantChat;
            const doMeta = _wantMeta;
            _wantChat = false;
            _wantMeta = false;

            const list = _resolvers.splice(0);
            const ctx = typeof _lastCtxGetter === 'function' ? _lastCtxGetter() : null;

            // В SillyTavern saveChat() записывает сразу и сообщения, и chat_metadata в один файл .jsonl.
            // Объединяем параллельные вызовы в одну последовательную запись, чтобы не ловить EPERM/гонку на сервере.
            if (ctx) {
                if (doChat && typeof ctx.saveChat === 'function') {
                    await runWithRetry(() => ctx.saveChat(), 'saveChat');
                } else if (doMeta && typeof ctx.saveMetadata === 'function') {
                    await runWithRetry(() => ctx.saveMetadata(), 'saveMetadata');
                }
            }
            _lastDoneAt = Date.now();
            for (const r of list) r();
        }
    } finally {
        _running = false;
        if ((_wantChat || _wantMeta) && !_timer) {
            _timer = setTimeout(() => { _timer = null; pump(); }, DEBOUNCE_MS);
        }
    }
}

function enqueue(getCtx, isChat, immediate) {
    _lastCtxGetter = getCtx;
    if (isChat) _wantChat = true;
    else _wantMeta = true;

    return new Promise((resolve) => {
        _resolvers.push(resolve);
        if (immediate) {
            if (_timer) { clearTimeout(_timer); _timer = null; }
            pump();
        } else if (!_timer && !_running) {
            _timer = setTimeout(() => { _timer = null; pump(); }, DEBOUNCE_MS);
        }
    });
}

export function scheduleSaveChat(getCtx, immediate = false) {
    return enqueue(getCtx, true, immediate);
}

export function scheduleSaveMetadata(getCtx, immediate = false) {
    return enqueue(getCtx, false, immediate);
}
