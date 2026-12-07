// HW Engine v19.1 — Матрица отношений и знаний NPC («Кто что знает»)
import { esc, firstWord } from './utils.js';

function pickAttr(ent, patterns) {
    for (const pat of patterns) {
        for (const [k, v] of Object.entries(ent?.a || {})) {
            if (pat.test(k) && String(v ?? '').trim()) return { key: k, val: String(v).trim() };
        }
    }
    return { key: '', val: '' };
}

export function buildMatrixRows(st, { classifyChars, getCharLocationInfo, imgOf, safeUrl, fxCurrentSummary }) {
    const chars = (st.ents || []).filter(e => !e.p && e.g === 'Characters');
    const { now } = classifyChars(st, chars);
    const nowSet = new Set(now.map(e => e.n));
    const activeFx = Array.isArray(st.fx) ? st.fx.filter(x => x && x.active !== false) : [];

    return chars.map(ch => {
        const loc = getCharLocationInfo(st, ch);
        const rel = pickAttr(ch, [/родств|отношен/i, /довери|симпат|лояльн/i, /характер|мировоззр/i]);
        const know = pickAttr(ch, [/информирован/i, /знан|тайн/i, /сознан|план/i]);
        const infl = pickAttr(ch, [/установк|внушен/i, /эффект|чар/i]);
        const charFx = activeFx
            .filter(fx => firstWord(fx.target).toLowerCase() === firstWord(ch.n).toLowerCase())
            .map(fx => {
                const info = fxCurrentSummary(st, fx);
                return `[${fx.tag}] ${fx.name} (${info.phaseStr})`;
            });
        return {
            ent: ch,
            name: ch.n,
            avatar: safeUrl(imgOf(ch)),
            letter: (firstWord(ch.n)[0] || '?').toUpperCase(),
            inScene: nowSet.has(ch.n),
            isCaptive: !!loc?.isCaptive,
            locLabel: loc?.label || 'Неизвестно',
            relKey: rel.key,
            relVal: rel.val,
            knowKey: know.key || 'Информированность',
            knowVal: know.val,
            inflVal: [infl.val, ...charFx].filter(Boolean).join('\n'),
        };
    });
}

export function renderMatrixHtml(rows, filter, query, sub) {
    const q = String(query || '').trim().toLowerCase();
    const filtered = rows.filter(r => {
        if (filter === 'scene' && !r.inScene) return false;
        if (filter === 'captive' && !r.isCaptive) return false;
        if (q) {
            const hay = `${r.name} ${r.locLabel} ${r.relVal} ${r.knowVal} ${r.inflVal}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });
    if (!filtered.length) {
        return `<div class='hw-gr-empty'>Нет персонажей под выбранный фильтр.</div>`;
    }
    return `<div class='hw-mx-grid'>` + filtered.map(r => {
        const av = r.avatar
            ? `<span class='hw-mini-av'><img src='${esc(r.avatar)}' referrerpolicy='no-referrer' alt=''></span>`
            : `<span class='hw-mini-av'><b>${esc(r.letter)}</b></span>`;
        const badges = (r.inScene ? `<span class='hw-mx-tag scene'>В сцене</span>` : '')
            + (r.isCaptive ? `<span class='hw-mx-tag cap'><i class='fa-solid fa-lock'></i> Заточение</span>` : '')
            + `<span class='hw-mx-tag loc'><i class='fa-solid fa-location-dot'></i> ${esc(r.locLabel)}</span>`;
        return `<div class='hw-mx-card' data-mxent='${esc(r.name)}'>`
            + `<div class='hw-mx-hd'>${av}<b class='hw-mx-nm'>${esc(r.name)}</b><div class='hw-mx-tags'>${badges}</div>`
            + `<div class='hw-mx-btns'>`
            + `<button type='button' class='hw-cmd-btn util' data-mxact='edit-know' data-ent='${esc(r.name)}' data-key='${esc(r.knowKey)}' title='Изменить, что знает этот персонаж'><i class='fa-solid fa-eye'></i> Знания</button>`
            + `<button type='button' class='hw-cmd-btn' data-mxact='goto' data-ent='${esc(r.name)}' title='Открыть полную карточку'>Профиль</button>`
            + `</div></div>`
            + `<div class='hw-mx-cols'>`
            + `<div class='hw-mx-col'><b>Отношения и характер</b><div>${esc(sub(r.relVal || '—')).slice(0, 340)}</div></div>`
            + `<div class='hw-mx-col'><b>Что знает / о чём не знает</b><div>${esc(sub(r.knowVal || 'Обычная бытовая осведомлённость (тайны героя неизвестны).')).slice(0, 360)}</div></div>`
            + (r.inflVal ? `<div class='hw-mx-col full'><b>Активные влияния / эффекты</b><div>${esc(sub(r.inflVal)).slice(0, 360)}</div></div>` : '')
            + `</div></div>`;
    }).join('') + `</div>`;
}
