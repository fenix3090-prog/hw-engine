// HW Engine v20.0 — Двухслойный звук: музыка по настроению + эмбиент + автопауза при сворачивании вкладки
import { clamp } from './utils.js';

const musicEl = new Audio();
musicEl.loop = true;

const ambientEl = new Audio();
ambientEl.loop = true;

let _lastOpts = null;
let _visBound = false;

function bindVisibilityAutoPause() {
    if (_visBound || typeof document === 'undefined') return;
    _visBound = true;
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            musicEl.pause();
            ambientEl.pause();
        } else if (_lastOpts && _lastOpts.active) {
            syncAudioEngine(_lastOpts);
        }
    });
}

export function syncAudioEngine(opts) {
    bindVisibilityAutoPause();
    _lastOpts = opts;
    const { active, musicOn, volume, ambientOn, ambientVol, mood, customTracks, scenarioMusic, ambientUrl } = opts || {};
    if (!active || (typeof document !== 'undefined' && document.hidden)) {
        musicEl.pause();
        ambientEl.pause();
        return;
    }
    const customUrl = String(customTracks?.[mood] || '').trim();
    const baseUrl = customUrl || (scenarioMusic || []).find(m => m.mood === mood)?.url || '';
    if (!musicOn || !baseUrl) {
        musicEl.pause();
    } else {
        musicEl.volume = clamp(Number(volume) || 0, 0, 1);
        if (musicEl.dataset.url !== baseUrl) {
            musicEl.dataset.url = baseUrl;
            musicEl.src = baseUrl;
        }
        musicEl.play().catch(() => {});
    }

    const amb = String(ambientUrl || '').trim();
    if (!ambientOn || !amb) {
        ambientEl.pause();
    } else {
        ambientEl.volume = clamp(Number(ambientVol) || 0, 0, 1);
        if (ambientEl.dataset.url !== amb) {
            ambientEl.dataset.url = amb;
            ambientEl.src = amb;
        }
        ambientEl.play().catch(() => {});
    }
}

export function stopAllAudio() {
    _lastOpts = null;
    musicEl.pause();
    ambientEl.pause();
}


export function resolveAutoAmbientUrl(st, rules, fallbackUrl) {
    const list = Array.isArray(rules) ? rules : [];
    const wId = String(st?.weather?.id || '').toLowerCase();
    const loc = String(st?.loc || '').toLowerCase();
    for (const r of list) {
        const key = String(r?.key || '').trim().toLowerCase();
        const url = String(r?.url || '').trim();
        if (!key || !url) continue;
        if (key === wId || (loc && loc.includes(key))) return url;
    }
    return String(fallbackUrl || '').trim();
}
