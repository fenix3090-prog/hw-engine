// HW Engine v20.6 — Журнал тайн и дедукции (Secrets Ledger) с интеграцией в анти-метагейминг
import {memoryKey,sceneScorer} from './memory-context.js';
import { esc } from './utils.js';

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
    const header='[ЖУРНАЛ ТАЙН: осведомлены только перечисленные персонажи; подозрение не равно знанию]';
    const score=sceneScorer(query),here=new Set((st.here||[]).map(memoryKey));
    const queryText=memoryKey(query),hero=st.ents?.find(e=>e.p);
    const candidates=[];
    for(const [i,s] of list.entries()){
        const title=memoryKey(s.title), description=String(s.desc||'');
        const clues=(Array.isArray(s.clues)?s.clues:[]).filter(Boolean);
        const knowers=Array.isArray(s.knowers)?s.knowers:[],suspects=Array.isArray(s.suspects)?s.suspects:[];
        const hasKnower=knowers.some(n=>here.has(memoryKey(n)));
        const heroKnows=(!knowers.length&&!s.unassigned)||(hero&&knowers.some(n=>memoryKey(n)===memoryKey(hero.n)));
        const secretNamed=title.length>=3&&queryText.includes(title);
        if(description&&((hasKnower&&(secretNamed||score(s.title+' '+clues.join(' '))>0))||(heroKnows&&secretNamed))){
            const scope=knowers.length?'знают: '+knowers.join(', '):'знает только {{user}}';
            candidates.push({i,rank:8+score(s.title+' '+clues.join(' ')),text:
                '• «'+String(s.title||'').slice(0,90)+'» ('+scope+') — '+description.slice(0,level>=2?160:450)});
            continue;
        }
        // Без знающего участника не включаем сам секрет, даже если его текст
        // лексически совпадает со сценой. Подозревающему — лишь относящаяся улика.
        if(suspects.some(n=>here.has(memoryKey(n)))){
            const clue=[...clues].reverse().filter(c=>score(c)>0&&!memoryKey(c).includes(memoryKey(description)||'\0')).sort((a,b)=>score(b)-score(a))[0];
            if(clue)candidates.push({i,rank:score(clue),text:
                '• Подозрение ('+suspects.filter(n=>here.has(memoryKey(n))).join(', ')+'): улика — '+String(clue).slice(0,160)});
        }
    }
    const selected=candidates.sort((a,b)=>b.rank-a.rank||a.i-b.i).slice(0,[14,10,5,3][level]??3);
    return selected.length?[header,...selected.map(x=>x.text)].join('\n'):'';
}

export function renderSecretsHtml(list, filter = 'all', query = '',limit=Infinity) {
    const q = memoryKey(query).replace(/ё/gu,'е');
    const flt = (list || []).filter(s => {
        if (filter !== 'all' && s.status !== filter) return false;
        if (q && !`${s.title} ${s.desc} ${(s.knowers || []).join(' ')} ${(s.suspects || []).join(' ')} ${(s.clues || []).join(' ')}`.toLowerCase().replace(/ё/gu,'е').includes(q)) return false;
        return true;
    });
    if (!flt.length) {
        return `<p class='hw-ed-note'>Нет подходящих записей.</p>`;
    }
    return `<div class='hw-diff-list'>` + flt.slice(0,limit).map(s => {
        const realIdx = list.indexOf(s);
        const stObj = SECRET_STATUSES.find(x => x.id === s.status) || SECRET_STATUSES[0];
        const knHtml = (s.knowers || []).map(n => `<span class='hw-mx-tag scene'>${esc(n)}</span>`).join('') || `<span class='hw-mx-tag'>${s.unassigned?'не указано':'только герой'}</span>`;
        const spHtml = (s.suspects || []).map(n => `<span class='hw-mx-tag cap'>? ${esc(n)}</span>`).join('');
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
            + `<div class='hw-diff-row'>${esc(s.desc || 'Разгадка пока неизвестна.')}</div>`
            + `<div class='hw-mx-tags' style='margin-top:5px'><small style='color:var(--hw-dim);margin-right:4px'>Знают:</small>${knHtml}${spHtml}</div>`
            + (s.t?`<small class="hw-chron-origin">${s.originType==='history'?'Из истории':s.originType==='auto'?'Автозапись':'Запись'} · ${esc(s.t)}</small>`:'')
            + cluesHtml
            + `</div>`;
    }).join('') + `</div>` + (flt.length>limit?`<button type="button" class="menu_button hw-text-action" data-mact2="more">Показать ещё (${flt.length-limit})</button>`:'');
}
