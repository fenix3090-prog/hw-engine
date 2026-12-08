// HW Engine v20.6 — Тактический / Боевой режим (инициатива, позиции, раунды, HP/энергия, пошаговые секунды)
import { esc, firstWord } from './utils.js';

export const TACTICAL_MODES = [
    { id: 'combat', label: 'Бой', stepSec: 10, icon: 'fa-swords' },
    { id: 'stealth', label: 'Скрытная вылазка', stepSec: 20, icon: 'fa-user-ninja' },
    { id: 'social', label: 'Напряжённые переговоры', stepSec: 30, icon: 'fa-scale-balanced' },
];

export function ensureTactical(st) {
    if (!st.tac || typeof st.tac !== 'object') {
        st.tac = { active: false, mode: 'combat', round: 1, stepSec: 15, secAcc: 0, autoRound: true, units: [] };
    }
    st.tac.units = Array.isArray(st.tac.units) ? st.tac.units : [];
    if (st.tac.autoRound === undefined) st.tac.autoRound = true;
    return st.tac;
}

export function initTacticalUnitsFromScene(st, presentEnts, heroEnt) {
    const tac = ensureTactical(st);
    const list = [];
    if (heroEnt) {
        list.push({ name: heroEnt.n, isHero: true, init: 14, hp: 100, maxHp: 100, mp: 100, maxMp: 100, pos: 'Центр / укрытие', acted: false, note: '' });
    }
    for (const e of presentEnts || []) {
        if (e.p) continue;
        list.push({ name: e.n, isHero: false, init: 10 + Math.floor(Math.random() * 8), hp: 100, maxHp: 100, mp: 100, maxMp: 100, pos: 'Напротив (5м)', acted: false, note: '' });
    }
    list.sort((a, b) => b.init - a.init);
    tac.units = list;
    tac.round = 1;
    tac.secAcc = 0;
    return tac;
}

export function advanceTacticalRound(st, { parseT, fmtT }) {
    const tac = ensureTactical(st);
    tac.round = (Number(tac.round) || 1) + 1;
    for (const u of tac.units) u.acted = false;
    const step = Math.max(5, Number(tac.stepSec) || 15);
    tac.secAcc = (Number(tac.secAcc) || 0) + step;
    if (tac.secAcc >= 60) {
        const mins = Math.floor(tac.secAcc / 60);
        tac.secAcc %= 60;
        const d = parseT(st.time);
        if (d) st.time = fmtT(new Date(d.getTime() + mins * 60000));
    }
    return tac;
}

export function tacticalPromptForNarrator(st) {
    const tac = st?.tac;
    if (!tac || !tac.active) return '';
    const mObj = TACTICAL_MODES.find(m => m.id === tac.mode) || TACTICAL_MODES[0];
    const unitLines = (tac.units || []).map((u, i) =>
        `${i + 1}. ${u.name} (иниц.${u.init}) — HP:${u.hp}/${u.maxHp}, Энергия:${u.mp}/${u.maxMp}, Позиция: ${u.pos || 'рядом'}${u.note ? ` [${u.note}]` : ''}`
    ).join('\n');
    return `[ТАКТИЧЕСКИЙ РЕЖИМ: ${mObj.label.toUpperCase()} · Раунд ${tac.round} · Шаг хода ~${tac.stepSec} сек.\n`
        + `Отыгрывай действия строго в масштабе одного тактического раунда (~${tac.stepSec} секунд), соблюдая дистанции, ранения, затраты сил и порядок инициативы:\n${unitLines || '(участники не заданы)'}]`;
}

export function renderTacticalHudStrip(st) {
    const tac = st?.tac;
    if (!tac || !tac.active) return '';
    const mObj = TACTICAL_MODES.find(m => m.id === tac.mode) || TACTICAL_MODES[0];
    return `<div class='hw-tac-hud'>`
        + `<span data-act='tactical' style='cursor:pointer' title='Открыть панель тактического режима'><i class='fa-solid ${mObj.icon}'></i> <b>${esc(mObj.label)} · Р.${tac.round}</b> <small>(${tac.stepSec}с)</small></span>`
        + `<span class='hw-sv-btns'>`
        + `<button type='button' data-act='tac-next' title='Следующий раунд (+${tac.stepSec} сек)'>+1 Р.</button>`
        + `<button type='button' data-act='tac-off' title='Завершить тактический режим'>✕</button>`
        + `</span></div>`;
}
