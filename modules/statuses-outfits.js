// HW Engine v20.0 — Временные статусы персонажей (с поправками к броскам) и Образы / Костюмы (Outfits)
import { esc } from './utils.js';

export const STATUS_PRESETS = [
    { id: 'tired', name: 'Усталость', mod: -2, hours: 8, icon: 'fa-battery-quarter', color: '#f2a65a' },
    { id: 'wounded', name: 'Ранение', mod: -3, hours: 24, icon: 'fa-kit-medical', color: '#ff6b6b' },
    { id: 'drunk', name: 'Опьянение', mod: -1, hours: 5, icon: 'fa-wine-glass', color: '#d09eff' },
    { id: 'stress', name: 'Стресс', mod: -2, hours: 6, icon: 'fa-bolt', color: '#ff9472' },
    { id: 'sick', name: 'Простуда / жар', mod: -2, hours: 36, icon: 'fa-thermometer', color: '#7cc8ff' },
    { id: 'inspired', name: 'Вдохновение', mod: 2, hours: 6, icon: 'fa-sparkles', color: '#62d989' },
    { id: 'focused', name: 'Собранность', mod: 1, hours: 4, icon: 'fa-bullseye', color: '#5cc8ff' },
];

export function pruneExpiredStatuses(st, parseT) {
    const now = parseT(st?.time);
    if (!now || !Array.isArray(st?.ents)) return;
    for (const e of st.ents) {
        if (!Array.isArray(e.statuses) || !e.statuses.length) continue;
        e.statuses = e.statuses.filter(s => {
            if (!s?.until) return true;
            const u = parseT(s.until);
            return !u || now < u;
        });
    }
}

export function statusBonusSum(ent) {
    if (!Array.isArray(ent?.statuses)) return 0;
    return ent.statuses.reduce((acc, s) => acc + (Number(s?.mod) || 0), 0);
}

export function renderStatusChipsHtml(ent, st, { leftStr }) {
    const list = Array.isArray(ent?.statuses) ? ent.statuses : [];
    const chips = list.map((s, idx) => {
        const modStr = Number(s.mod) ? ` (${s.mod > 0 ? `+${s.mod}` : s.mod})` : '';
        const left = s.until ? ` · ${leftStr(st.time, s.until)}` : '';
        return `<span class='hw-st-chip' style='--st-c:${esc(s.color || '#e6b95c')}' title='Клик — снять статус «${esc(s.name)}»' data-act='st-del' data-sti='${idx}'>`
            + `<i class='fa-solid ${esc(s.icon || 'fa-circle-info')}'></i> ${esc(s.name)}${esc(modStr)}${esc(left)} <b>×</b></span>`;
    }).join('');
    return `<div class='hw-st-row'>${chips}<button type='button' class='hw-st-add' data-act='st-add' title='Добавить временный статус (усталость, ранение, вдохновение…)'>+ Статус</button></div>`;
}

export function statusesPromptForNarrator(st) {
    const lines = [];
    for (const e of st?.ents || []) {
        if (!Array.isArray(e.statuses) || !e.statuses.length) continue;
        const txt = e.statuses.map(s => `${s.name}${s.mod ? ` (${s.mod > 0 ? `+${s.mod}` : s.mod})` : ''}${s.until ? ` до ${s.until}` : ''}`).join(', ');
        lines.push(`• ${e.n}: ${txt}`);
    }
    return lines.length ? `[СОСТОЯНИЯ И СТАТУСЫ ПЕРСОНАЖЕЙ (учитывай в самочувствии и действиях)]\n${lines.join('\n')}` : '';
}

export function findClothingAttrKey(ent) {
    const keys = Object.keys(ent?.a || {});
    return keys.find(k => /одежд|экипиров|наряд|внешност/i.test(k)) || 'Одежда';
}

export function renderOutfitsStripHtml(ent) {
    const list = Array.isArray(ent?.outfits) ? ent.outfits : [];
    if (!list.length) return '';
    return `<div class='hw-out-row'><span class='hw-who-lbl'>Образы:</span>`
        + list.map((o, idx) => `<button type='button' class='hw-out-chip${ent.activeOutfit === o.id ? ' on' : ''}' data-act='outfit-use' data-oi='${idx}' title='Переодеть в образ «${esc(o.name)}»'>${esc(o.name)}</button>`).join('')
        + `</div>`;
}
