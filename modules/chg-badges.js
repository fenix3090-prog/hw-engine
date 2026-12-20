// Управление синими отметками обновлений (.hw-dot) без разрушения истории отката st.chg.
import { hashArchiveText } from './archive-v3.js';

export const CHG_DOT_TTL_MS = 180000; // 3 минуты реального времени

export function changeScope(st) {
    const t = String(st?.time || '');
    const n = Array.isArray(st?.log) ? st.log.length : 0;
    return `${t}|${n}`;
}

export function entrySignature(st, key) {
    if (!st || !key) return '';
    if (key === '__pend__') {
        if (!Array.isArray(st.pend) || !st.pend.length) return '';
        return hashArchiveText(changeScope(st) + '|pend|' + JSON.stringify(st.pend));
    }
    const val = st.chg?.[key];
    if (!val || typeof val !== 'object') return '';
    return hashArchiveText(changeScope(st) + '|' + key + '|' + JSON.stringify(val));
}

export function ensureSeenStore(md) {
    if (!md || typeof md !== 'object') return { dismissed: {}, observed: {} };
    if (!md.hw_chg_seen || typeof md.hw_chg_seen !== 'object') {
        md.hw_chg_seen = { dismissed: {}, observed: {} };
    }
    if (!md.hw_chg_seen.dismissed || typeof md.hw_chg_seen.dismissed !== 'object') md.hw_chg_seen.dismissed = {};
    if (!md.hw_chg_seen.observed || typeof md.hw_chg_seen.observed !== 'object') md.hw_chg_seen.observed = {};
    return md.hw_chg_seen;
}

function pruneStore(store, maxKeys = 140) {
    const dk = Object.keys(store.dismissed);
    if (dk.length > maxKeys) {
        for (const k of dk.slice(0, dk.length - maxKeys)) delete store.dismissed[k];
    }
    const ok = Object.keys(store.observed);
    if (ok.length > maxKeys) {
        for (const k of ok.slice(0, ok.length - maxKeys)) delete store.observed[k];
    }
}

export function isKeyUnread(st, md, key, now = Date.now(), ttlMs = CHG_DOT_TTL_MS) {
    const sig = entrySignature(st, key);
    if (!sig) return false;
    const store = ensureSeenStore(md);
    if (store.dismissed[key] === sig) return false;
    let obs = store.observed[key];
    if (!obs || obs.sig !== sig) {
        const stampAt = (Number.isFinite(st?.chgAt) && st.chgAt > 0 && st.chgAt <= now) ? st.chgAt : now;
        obs = { sig, at: stampAt };
        store.observed[key] = obs;
        pruneStore(store);
    }
    if (ttlMs > 0 && (now - obs.at) >= ttlMs) return false;
    return true;
}

export function visibleChgFor(st, md, key, now = Date.now(), ttlMs = CHG_DOT_TTL_MS) {
    if (key === '__pend__') return isKeyUnread(st, md, key, now, ttlMs) ? st.pend : null;
    return isKeyUnread(st, md, key, now, ttlMs) ? (st.chg?.[key] || null) : null;
}

export function dismissKeys(st, md, keys) {
    if (!st || !md || !Array.isArray(keys)) return 0;
    const store = ensureSeenStore(md);
    let count = 0;
    for (const k of keys) {
        const sig = entrySignature(st, k);
        if (!sig) continue;
        if (store.dismissed[k] !== sig) {
            store.dismissed[k] = sig;
            count++;
        }
    }
    if (count) pruneStore(store);
    return count;
}

export function dismissAllCurrent(st, md) {
    if (!st || !md) return 0;
    const keys = Object.keys(st.chg || {});
    if (Array.isArray(st.pend) && st.pend.length) keys.push('__pend__');
    return dismissKeys(st, md, keys);
}

export function nextExpiryDelay(st, md, keys, now = Date.now(), ttlMs = CHG_DOT_TTL_MS) {
    if (!st || !md || ttlMs <= 0 || !Array.isArray(keys)) return 0;
    const store = ensureSeenStore(md);
    let soonest = Infinity;
    for (const k of keys) {
        if (!isKeyUnread(st, md, k, now, ttlMs)) continue;
        const obs = store.observed[k];
        if (!obs) continue;
        const left = ttlMs - (now - obs.at);
        if (left > 0 && left < soonest) soonest = left;
    }
    return Number.isFinite(soonest) ? Math.max(500, soonest + 120) : 0;
}
