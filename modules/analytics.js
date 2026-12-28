// HW Engine v19.4 — Дашборд статистики и аналитики прохождения
import { esc } from './utils.js';

export function renderCampaignStatsHtml(st, chatList, { dayNo, humanDate, clock, itemCategoryOf, ITEM_CATS, questStatusOf, weatherObjOf, economySummaryLine }) {
    const msgs = (chatList || []).filter(m => m && !m.is_system);
    const userMsgs = msgs.filter(m => m.is_user).length;
    const aiMsgs = msgs.length - userMsgs;
    const totalWords = msgs.reduce((acc, m) => acc + (String(m.mes || '').trim().split(/\s+/).filter(Boolean).length), 0);

    const ents = Array.isArray(st?.ents) ? st.ents : [];
    const chars = ents.filter(e => !e.p && e.g === 'Characters');
    const items = ents.filter(e => e.g === 'Предметы');
    const locs = ents.filter(e => e.g === 'Локации');
    const quests = ents.filter(e => e.g === 'Quests');
    const qActive = quests.filter(q => questStatusOf(q) === 'active').length;
    const qDone = quests.filter(q => questStatusOf(q) === 'done').length;
    const activeFx = (st?.fx || []).filter(x => x && x.active !== false).length;

    const catCounts = {};
    for (const it of items) {
        const cid = itemCategoryOf(it);
        catCounts[cid] = (catCounts[cid] || 0) + 1;
    }
    const catBars = ITEM_CATS.filter(c => c.id !== 'all' && catCounts[c.id]).map(c => {
        const pct = items.length ? Math.round((catCounts[c.id] / items.length) * 100) : 0;
        return `<div class='hw-st-bar'><span><i class='fa-solid ${c.icon}'></i> ${esc(c.title)}</span><div class='hw-st-track'><i style='width:${pct}%'></i></div><b>${catCounts[c.id]}</b></div>`;
    }).join('') || `<p class='hw-ed-note'>Предметов пока нет.</p>`;

    // Топ упоминаемых персонажей в последних 60 сообщениях
    const corpus = msgs.slice(-60).map(m => String(m.mes || '').toLowerCase()).join(' ');
    const charMentions = chars.map(ch => {
        const w = String(ch.n || '').trim().split(/[\s—–\-\/]+/)[0].toLowerCase();
        if (w.length < 3) return { name: ch.n, count: 0 };
        const stw = w.length >= 4 && 'аяоеёуюыиьй'.includes(w[w.length - 1]) ? w.slice(0, -1) : w;
        const cnt = (corpus.match(new RegExp(stw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')) || []).length;
        return { name: ch.n, count: cnt };
    }).filter(x => x.count > 0).sort((a, b) => b.count - a.count).slice(0, 6);
    const maxM = charMentions[0]?.count || 1;
    const mentionBars = charMentions.map(x =>
        `<div class='hw-st-bar'><span>${esc(x.name)}</span><div class='hw-st-track blue'><i style='width:${Math.round((x.count / maxM) * 100)}%'></i></div><b>${x.count}</b></div>`
    ).join('') || `<p class='hw-ed-note'>Недостаточно данных по упоминаниям.</p>`;

    return `<div class='hw-st-kpis'>`
        + `<div class='hw-st-kpi'><b>День ${dayNo(st.time)}</b><span>${esc(humanDate(st.time))}, ${clock(st.time)}</span></div>`
        + `<div class='hw-st-kpi'><b>${msgs.length}</b><span>Сообщений (${userMsgs} / ${aiMsgs})</span></div>`
        + `<div class='hw-st-kpi'><b>${(totalWords / 1000).toFixed(1)}k</b><span>Слов в истории</span></div>`
        + `<div class='hw-st-kpi'><b>${chars.length}</b><span>Персонажей (NPC)</span></div>`
        + `<div class='hw-st-kpi'><b>${items.length}</b><span>Предметов</span></div>`
        + `<div class='hw-st-kpi'><b>${locs.length}</b><span>Локаций</span></div>`
        + `<div class='hw-st-kpi'><b>${qDone}/${quests.length}</b><span>Заданий (акт.: ${qActive})</span></div>`
        + `<div class='hw-st-kpi'><b>${activeFx}</b><span>Активных эффектов</span></div>`
        + `</div>`
        + `<div class='hw-mech-sum' style='margin:10px 0'><b>Погода:</b> ${esc(weatherObjOf(st).label)} · <b>Казна:</b> ${esc(economySummaryLine(st))} · <b>Фракций:</b> ${(st.factions || []).length} · <b>Записей хроники:</b> ${(st.log || []).length} (сводок: ${(st.sum || []).length})</div>`
        + `<h4>Инвентарь по категориям</h4><div class='hw-st-bars'>${catBars}</div>`
        + `<h4>Самые частые персонажи (последние 60 ходов)</h4><div class='hw-st-bars'>${mentionBars}</div>`;
}
