// HW Engine v19.1 — структурированный трекер заданий и договорённостей (чекбоксы, статусы, дедлайны)
import { esc } from './utils.js';

export const QUEST_STATUSES = [
    { id: 'active', label: 'Активно', icon: 'fa-compass' },
    { id: 'done', label: 'Выполнено', icon: 'fa-circle-check' },
    { id: 'failed', label: 'Провалено', icon: 'fa-circle-xmark' },
];

export function questStatusOf(ent) {
    if (ent?.qStatus && QUEST_STATUSES.some(s => s.id === ent.qStatus)) return ent.qStatus;
    const raw = Object.values(ent?.a || {}).join(' ').toLowerCase();
    if (/выполнен|завершен|завершён|сделано|успешно\s+закрыт/.test(raw)) return 'done';
    if (/провален|отменен|отменён|сорван/.test(raw)) return 'failed';
    return 'active';
}

export function extractQuestChecklist(ent) {
    const steps = [];
    if (Array.isArray(ent?.qSteps) && ent.qSteps.length) {
        ent.qSteps.forEach((s, i) => {
            if (!s) return;
            steps.push({ src: 'qSteps', idx: i, done: !!s.done, text: String(s.text ?? '').trim() });
        });
    }
    for (const [k, v] of Object.entries(ent?.a || {})) {
        const lines = String(v ?? '').split('\n');
        lines.forEach((line, li) => {
            const m = /^\s*(?:[-•*]\s*)?\[([ xX✓✔])\]\s*(.+)$/.exec(line);
            if (m) {
                steps.push({ src: 'attr', attrKey: k, lineIdx: li, done: m[1].trim() !== '', text: m[2].trim() });
            }
        });
    }
    return steps;
}

export function toggleQuestStepInEnt(ent, stepIdx) {
    const steps = extractQuestChecklist(ent);
    const target = steps[stepIdx];
    if (!target) return false;
    if (target.src === 'qSteps') {
        if (ent.qSteps?.[target.idx]) {
            ent.qSteps[target.idx].done = !ent.qSteps[target.idx].done;
            return true;
        }
        return false;
    }
    const raw = String(ent.a?.[target.attrKey] ?? '');
    const lines = raw.split('\n');
    if (target.lineIdx >= lines.length) return false;
    lines[target.lineIdx] = lines[target.lineIdx].replace(/\[([ xX✓✔])\]/, target.done ? '[ ]' : '[x]');
    ent.a[target.attrKey] = lines.join('\n');
    return true;
}

export function renderQuestControlsHtml(ent, st, { sub, stamp, leftStr }) {
    const status = questStatusOf(ent);
    const stObj = QUEST_STATUSES.find(s => s.id === status) || QUEST_STATUSES[0];
    const steps = extractQuestChecklist(ent);
    const doneCnt = steps.filter(s => s.done).length;
    const dueHtml = ent.qDue
        ? `<span class='hw-q-due'><i class='fa-regular fa-clock'></i> до ${esc(stamp(ent.qDue))} (${esc(leftStr(st.time, ent.qDue))})</span>`
        : '';
    const statusSel = `<select class='hw-q-sel' data-chg='quest-status' title='Статус задания'>`
        + QUEST_STATUSES.map(x => `<option value='${x.id}'${x.id === status ? ' selected' : ''}>${esc(x.label)}</option>`).join('')
        + `</select>`;
    const stepsHtml = steps.length
        ? `<div class='hw-q-steps'>` + steps.map((s, idx) =>
            `<div class='hw-q-step${s.done ? ' done' : ''}' data-act='q-toggle' data-qstep='${idx}' role='button' tabindex='0'>`
            + `<i class='fa-${s.done ? 'solid fa-square-check' : 'regular fa-square'}'></i>`
            + `<span>${esc(sub(s.text))}</span></div>`
        ).join('') + `</div>`
        : '';
    return `<div class='hw-q-box q-${status}'>`
        + `<div class='hw-q-top'><span class='hw-q-badge q-${status}'><i class='fa-solid ${stObj.icon}'></i> ${esc(stObj.label)}${steps.length ? ` · ${doneCnt}/${steps.length}` : ''}</span>${statusSel}${dueHtml}</div>`
        + stepsHtml
        + `<div class='hw-q-acts'><button type='button' data-act='q-step-add'><i class='fa-solid fa-plus'></i> Шаг</button><button type='button' data-act='q-due'><i class='fa-regular fa-clock'></i> Дедлайн</button></div>`
        + `</div>`;
}

export function renderQuestHeadBadge(ent, st, { leftStr }) {
    const status = questStatusOf(ent);
    const stObj = QUEST_STATUSES.find(s => s.id === status) || QUEST_STATUSES[0];
    const steps = extractQuestChecklist(ent);
    const prog = steps.length ? ` ${steps.filter(s => s.done).length}/${steps.length}` : '';
    const due = ent.qDue ? ` · ${leftStr(st.time, ent.qDue)}` : '';
    return `<div class='hw-q-headrow'><span class='hw-q-badge q-${status}'><i class='fa-solid ${stObj.icon}'></i> ${esc(stObj.label)}${esc(prog)}${esc(due)}</span></div>`;
}
