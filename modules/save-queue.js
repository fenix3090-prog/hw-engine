// HW Engine v20.5 — Единая очередь сохранений (коалесцирующий диспетчер saveChat / saveMetadata)

let _chatTimer = null, _chatResolvers = [];
let _metaTimer = null, _metaResolvers = [];

export function scheduleSaveChat(getCtx, immediate = false) {
    return new Promise((resolve) => {
        _chatResolvers.push(resolve);
        const flush = async () => {
            _chatTimer = null;
            const list = _chatResolvers.splice(0);
            try { await getCtx()?.saveChat?.(); } catch (e) { console.warn('[HW] saveChat err', e); }
            for (const r of list) r();
        };
        if (immediate) {
            if (_chatTimer) clearTimeout(_chatTimer);
            flush();
        } else if (!_chatTimer) {
            _chatTimer = setTimeout(flush, 250);
        }
    });
}

export function scheduleSaveMetadata(getCtx, immediate = false) {
    return new Promise((resolve) => {
        _metaResolvers.push(resolve);
        const flush = async () => {
            _metaTimer = null;
            const list = _metaResolvers.splice(0);
            try { await getCtx()?.saveMetadata?.(); } catch (e) { console.warn('[HW] saveMetadata err', e); }
            for (const r of list) r();
        };
        if (immediate) {
            if (_metaTimer) clearTimeout(_metaTimer);
            flush();
        } else if (!_metaTimer) {
            _metaTimer = setTimeout(flush, 250);
        }
    });
}
