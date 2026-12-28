// HW Engine v20.0 — Интерактивная лента хроники (Timeline) по игровым дням
import { esc } from './utils.js';

export function renderTimelineHtml(st, chaptersMap, query, { dayNo, stamp, sub }) {
    const q = String(query || '').trim().toLowerCase();
    const groups = new Map();
    const push = (day, item) => {
        if (!groups.has(day)) groups.set(day, []);
        groups.get(day).push(item);
    };

    for (const s of st?.sum || []) {
        const txt = sub(s.s || '');
        if (q && !txt.toLowerCase().includes(q)) continue;
        push(dayNo(s.a), { kind: 'sum', time: `${stamp(s.a)} — ${stamp(s.b)}`, text: txt });
    }
    for (const l of st?.log || []) {
        const txt = sub(l.s || '');
        if (q && !txt.toLowerCase().includes(q)) continue;
        push(dayNo(l.t), { kind: 'log', time: stamp(l.t), text: txt, msgIdx: l.i });
    }
    const sortedDays = [...groups.keys()].sort((a, b) => b - a);
    const chapList = Object.entries(chaptersMap || {}).sort((a, b) => Number(a[0]) - Number(b[0]));

    if (!sortedDays.length && !chapList.length) {
        return `<p class='hw-ed-note'>Записей хроники под этот запрос пока нет.</p>`;
    }

    const chHtml = (!q && chapList.length)
        ? `<div class='hw-tl-chaps'><b>Закладки глав:</b> ${chapList.map(([idx, t]) => `<button type='button' class='hw-cmd-btn' data-tljump='${idx}'>${esc(t)}</button>`).join(' ')}</div>`
        : '';

    const daysHtml = sortedDays.map(day => {
        const items = groups.get(day);
        return `<div class='hw-tl-day'>`
            + `<div class='hw-tl-dayhd'><b>День ${day}</b> <small>событий: ${items.length}</small></div>`
            + items.map(it =>
                `<div class='hw-tl-item k-${it.kind}'>`
                + `<span class='hw-tl-tm'>${esc(it.time)}</span>`
                + `<div class='hw-tl-txt'>${esc(it.text)}</div>`
                + (Number.isFinite(it.msgIdx) ? `<button type='button' class='hw-cmd-fill' data-tljump='${it.msgIdx}' title='Перейти к ходу #${it.msgIdx}'><i class='fa-solid fa-arrow-up-right-from-square'></i></button>` : '')
                + `</div>`
            ).join('')
            + `</div>`;
    }).join('');

    return chHtml + `<div class='hw-tl-list'>${daysHtml}</div>`;
}
