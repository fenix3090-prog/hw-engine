// HW Engine v19.1 — структурированный трекер заданий и договорённостей (чекбоксы, статусы, дедлайны)
import { esc } from './utils.js';

export const QUEST_STATUSES = [
    { id: 'active', label: 'Активно', icon: 'fa-compass' },
    { id: 'done', label: 'Выполнено', icon: 'fa-circle-check' },
    { id: 'failed', label: 'Провалено', icon: 'fa-circle-xmark' },
];

export function questStatusOf(ent) {
    if (ent?.qStatus && QUEST_STATUSES.some(s => s.id === ent.qStatus)) return ent.qStatus;
    // Не принимаем условия будущего выполнения или отдельные пункты списка за итог задания.
    const fields = Object.entries(ent?.a||{});
    const status = fields.filter(([k])=>/^(?:статус|состояние|итог|прогресс)(?: задания| квеста)?$/i.test(k));
    for (const [k,v] of status.length ? status : fields) {
        const raw=String(v??'').trim().toLowerCase().replace(/ё/g,'е');
        if (/^(?:задача |квест |задание |договор |миссия )?(?:еще |пока )?не\s+(?:выполнен|завершен|сделан|закрыт)/.test(raw)) return 'active';
        if (/^(?:задача |квест |задание |договор |миссия )?(?:успешно )?(?:выполнен|завершен|сделан|закрыт)(?:о|а|ы)?(?:$|[.!,:;\s—-])/.test(raw)) return 'done';
        if (/^(?:задача |квест |задание |договор |миссия )?(?:провален|отменен|сорван)(?:о|а|ы)?(?:$|[.!,:;\s—-])/.test(raw)) return 'failed';
    }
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

// Состояние из qStatus, qSteps и qDue хранится отдельно от e.a.
export function questMemoryText(ents, query, compactLevel=0) {
    const words=new Set((String(query||'').toLowerCase().match(/[а-яёa-z0-9]{4,}/g)||[]).map(w=>w.slice(0,4)));
    const candidates=(ents||[]).filter(e=>e.g==='Quests').map((e,i)=>{
        const status=questStatusOf(e);
        const steps=extractQuestChecklist(e).filter(x=>x.src==='qSteps' && x.text);
        const keywords=String(e.n+' '+steps.map(s=>s.text).join(' ')).toLowerCase().match(/[а-яёa-z0-9]{4,}/g)||[];
        const relevant=keywords.some(w=>words.has(w.slice(0,4)));
        const label=QUEST_STATUSES.find(x=>x.id===status)?.label||status;
        const line='• '+e.n+' — '+label+(e.qDue && status==='active'?' · до '+e.qDue:'');
        const open=steps.filter(x=>!x.done).slice(0,compactLevel>=2?1:3);
        const done=steps.filter(x=>x.done).slice(-2);
        const detail=status==='active'?[...done,...open].map(x=>(x.done?'✓ ':'○ ')+x.text.slice(0,150)):[];
        return {line:[line,...detail].join(' · '),i,priority:(relevant?5:0)+(status==='active'?1:0)};
    });
    if(!candidates.length) return '';
    const chosen=candidates.sort((a,b)=>b.priority-a.priority || b.i-a.i).slice(0,compactLevel>=2?6:12);
    return '[ЗАДАНИЯ И ДОГОВОРЁННОСТИ. ✓ выполнено, ○ осталось. Закрытое не начинай заново.]\n'+chosen.map(x=>x.line).join('\n');
}
