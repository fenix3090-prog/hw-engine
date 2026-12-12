// HW Engine v20.6 — Журнал тайн и дедукции (Secrets Ledger) с интеграцией в анти-метагейминг
import {sceneScorer} from './memory-context.js';
import { esc, firstWord } from './utils.js';

export const SECRET_STATUSES = [
    { id: 'hidden', label: 'Скрыта', icon: 'fa-mask', color: '#8ab4f8' },
    { id: 'suspected', label: 'Есть подозрения', icon: 'fa-eye', color: '#f2c94c' },
    { id: 'revealed', label: 'Раскрыта', icon: 'fa-burst', color: '#ff7b7b' },
];

export function ensureSecrets(st) {
    st.secrets = Array.isArray(st.secrets) ? st.secrets : [];
    return st.secrets;
}

export function secretsPromptForNarrator(st,query='',level=0) {
    const list = ensureSecrets(st);
    if (!list.length) return '';
    const lines = ['[ЖУРНАЛ ТАЙН И ОСВЕДОМЛЁННОСТИ — СТРОГО СОБЛЮДАЙ КТО ЗНАЕТ КАЖДУЮ ТАЙНУ]'];
    const score=sceneScorer(query);
    const here=new Set(st.here||[]);
    const relevant=list.map((s,i)=>({s,i,rank:score(s.title+' '+s.desc+' '+(s.clues||[]).join(' '))*3+
        ([...(s.knowers||[]),...(s.suspects||[])].some(n=>here.has(n))?4:0)+(s.status==='hidden'?1:0)}))
        .sort((a,b)=>b.rank-a.rank||b.i-a.i).slice(0,[14,10,5,3][level]);
    for (const {s} of relevant) {
        const stObj = SECRET_STATUSES.find(x => x.id === s.status) || SECRET_STATUSES[0];
        const kn = (s.knowers || []).length ? `знают: ${s.knowers.join(', ')}` : 'знает только {{user}}';
        const sp = (s.suspects || []).length ? `; подозревают: ${s.suspects.join(', ')}` : '';
        const cl = level<2 && (s.clues || []).length ? ` | Улики: ${s.clues.join('; ')}` : '';
        lines.push(`• «${s.title}» [${stObj.label}] (${kn}${sp}) — ${level>=2 ? String(s.desc||'').slice(0,160) : s.desc || ''}${cl}`);
    }
    return lines.join('\n');
}

export function renderSecretsHtml(list, filter = 'all', query = '') {
    const q = String(query || '').trim().toLowerCase();
    const flt = (list || []).filter(s => {
        if (filter !== 'all' && s.status !== filter) return false;
        if (q && !`${s.title} ${s.desc} ${(s.knowers || []).join(' ')} ${(s.suspects || []).join(' ')} ${(s.clues || []).join(' ')}`.toLowerCase().includes(q)) return false;
        return true;
    });
    if (!flt.length) {
        return `<p class='hw-ed-note'>Тайн под этот фильтр пока нет. Добавьте секрет вручную или попросите ИИ собрать скрытые интриги.</p>`;
    }
    return `<div class='hw-diff-list'>` + flt.map(s => {
        const realIdx = list.indexOf(s);
        const stObj = SECRET_STATUSES.find(x => x.id === s.status) || SECRET_STATUSES[0];
        const knHtml = (s.knowers || []).map(n => `<span class='hw-mx-tag scene'>${esc(firstWord(n))}</span>`).join('') || `<span class='hw-mx-tag'>только герой</span>`;
        const spHtml = (s.suspects || []).map(n => `<span class='hw-mx-tag cap'>? ${esc(firstWord(n))}</span>`).join('');
        const cluesHtml = (s.clues || []).length
            ? `<div class='hw-sec-clues'><b>Улики:</b> ${s.clues.map(c => esc(c)).join(' · ')}</div>`
            : '';
        return `<div class='hw-diff-card'>`
            + `<div class='hw-diff-hd'><b><i class='fa-solid ${stObj.icon}' style='color:${stObj.color}'></i> ${esc(s.title)}</b>`
            + `<span class='hw-sv-btns'>`
            + `<select class='hw-q-sel' data-scst='${realIdx}'>${SECRET_STATUSES.map(o => `<option value='${o.id}'${o.id === s.status ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`
            + `<button type='button' class='hw-cmd-fill' data-scact='clue' data-i='${realIdx}' title='Добавить улику'><i class='fa-solid fa-magnifying-glass-plus'></i></button>`
            + `<button type='button' class='hw-cmd-fill' data-scact='edit' data-i='${realIdx}' title='Править'><i class='fa-solid fa-pen'></i></button>`
            + `<button type='button' class='hw-cmd-fill' data-scact='del' data-i='${realIdx}' title='Удалить'><i class='fa-solid fa-trash-can'></i></button>`
            + `</span></div>`
            + `<div class='hw-diff-row'>${esc(s.desc || '')}</div>`
            + `<div class='hw-mx-tags' style='margin-top:5px'><small style='color:var(--hw-dim);margin-right:4px'>Знают:</small>${knHtml}${spHtml}</div>`
            + cluesHtml
            + `</div>`;
    }).join('') + `</div>`;
}
