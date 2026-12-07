// HW Engine v19.2 — Двухслойный звук: музыка по настроению + эмбиент погоды/локации + пользовательские треки
import { clamp } from './utils.js';

const musicEl = new Audio();
musicEl.loop = true;

const ambientEl = new Audio();
ambientEl.loop = true;

export function syncAudioEngine({ active, musicOn, volume, ambientOn, ambientVol, mood, customTracks, scenarioMusic, ambientUrl }) {
    if (!active) {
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
    musicEl.pause();
    ambientEl.pause();
}
