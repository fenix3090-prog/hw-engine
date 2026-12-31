// HW Engine v19.3 — Визуальный календарь на месяц: таймеры, дедлайны заданий, проекты базы и расписание мира
import { esc } from './utils.js';

const RU_MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const RU_WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function parseYmd(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(str || '').trim());
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

export function fmtYmd(y, m, d) {
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function collectCalendarEvents(st, recurringEvents = []) {
    const byDate = new Map();
    const push = (ymd, ev) => {
        if (!ymd) return;
        if (!byDate.has(ymd)) byDate.set(ymd, []);
        byDate.get(ymd).push(ev);
    };
    for (const t of st?.tm || []) {
        const ymd = String(t?.u || '').slice(0, 10);
        push(ymd, { kind: 'timer', time: String(t.u || '').slice(11, 16), title: t.n, note: t.d || '' });
    }
    for (const e of st?.ents || []) {
        if (e.g === 'Quests' && e.qDue) {
            const ymd = String(e.qDue).slice(0, 10);
            push(ymd, { kind: 'quest', time: String(e.qDue).slice(11, 16), title: e.n, note: `Статус: ${e.qStatus || 'active'}` });
        }
    }
    for (const p of st?.eco?.projects || []) {
        if (!p.done && p.due) {
            const ymd = String(p.due).slice(0, 10);
            if (/^\d{4}-\d{2}-\d{2}/.test(ymd)) {
                push(ymd, { kind: 'project', time: '', title: p.name, note: `Готовность: ${p.progress || 0}%` });
            }
        }
    }
    for (const ev of recurringEvents || []) {
        if (st?.ev?.[ev.id] === 'done') continue;
        const nextT = String(st?.ev?.[ev.id] || ev.next_trigger_time || '');
        const ymd = nextT.slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}/.test(ymd)) {
            push(ymd, { kind: 'world', time: nextT.slice(11, 16), title: ev.title, note: ev.description || '' });
        }
    }
    return byDate;
}

export function renderCalendarHtml(year, month1to12, todayYmd, selectedYmd, byDate) {
    const first = new Date(Date.UTC(year, month1to12 - 1, 1));
    const daysInMonth = new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
    const startWd = (first.getUTCDay() + 6) % 7; // 0 = Пн .. 6 = Вс

    const cells = [];
    for (let i = 0; i < startWd; i++) cells.push(`<div class='hw-cal-cell empty'></div>`);
    for (let d = 1; d <= daysInMonth; d++) {
        const ymd = fmtYmd(year, month1to12, d);
        const evs = byDate.get(ymd) || [];
        const isToday = ymd === todayYmd;
        const isSel = ymd === selectedYmd;
        const dots = evs.slice(0, 4).map(e => `<i class='hw-cal-dot k-${e.kind}' title='${esc(e.title)}'></i>`).join('');
        cells.push(
            `<button type='button' class='hw-cal-cell${isToday ? ' today' : ''}${isSel ? ' sel' : ''}${evs.length ? ' has' : ''}' data-cday='${ymd}'>`
            + `<span class='hw-cal-num'>${d}</span>`
            + (dots ? `<span class='hw-cal-dots'>${dots}</span>` : '')
            + `</button>`
        );
    }

    const selEvs = byDate.get(selectedYmd) || [];
    const selList = selEvs.length
        ? selEvs.map(e =>
            `<div class='hw-cal-ev k-${e.kind}'>`
            + `<b>${e.time ? `${esc(e.time)} · ` : ''}${esc(e.title)}</b>`
            + (e.note ? `<small>${esc(e.note)}</small>` : '')
            + `</div>`
        ).join('')
        : `<p class='hw-ed-note'>На ${esc(selectedYmd)} событий и дедлайнов нет.</p>`;

    return `<div class='hw-cal-head'>`
        + `<button type='button' class='menu_button' data-cnav='-1'><i class='fa-solid fa-chevron-left'></i></button>`
        + `<b>${RU_MONTHS[month1to12 - 1] || month1to12} ${year}</b>`
        + `<button type='button' class='menu_button' data-cnav='1'><i class='fa-solid fa-chevron-right'></i></button>`
        + `</div>`
        + `<div class='hw-cal-wds'>${RU_WEEKDAYS.map(w => `<span>${w}</span>`).join('')}</div>`
        + `<div class='hw-cal-grid'>${cells.join('')}</div>`
        + `<div class='hw-cal-leg'><span><i class='hw-cal-dot k-timer'></i> Таймер</span><span><i class='hw-cal-dot k-quest'></i> Задание</span><span><i class='hw-cal-dot k-project'></i> Проект</span><span><i class='hw-cal-dot k-world'></i> Событие мира</span></div>`
        + `<div class='hw-cal-day'>`
        + `<div class='hw-cal-dayhd'><b>События на ${esc(selectedYmd)}</b><button type='button' class='menu_button hw-text-action' data-cadd='${esc(selectedYmd)}'><i class='fa-solid fa-plus'></i> Таймер на эту дату</button></div>`
        + selList
        + `</div>`;
}
