// HW Engine v20.7 — Матрица отношений, знаний, тайн и личной памяти NPC
import {turnNames} from './turn-names.js';
import { esc, firstWord } from './utils.js';
import { foldField, fieldText } from './runtime-field.js';

const text=(ent,k)=>{const v=fieldText(ent,k,true);return typeof v==='string'?v.trim():'';};
function pickAttr(ent, patterns) {
    for (const pat of patterns) {
        for (const k of Object.keys(ent?.a || {})) {
            const value=pat.test(k)&&text(ent,k);
            if(value)return {key:k,val:value};
        }
    }
    return { key: '', val: '' };
}

export function buildMatrixRows(st, { classifyChars, getCharLocationInfo, imgOf, safeUrl, fxCurrentSummary, fields, modern=false }) {
    const chars = (st.ents || []).filter(e => !e.p && e.g === 'Characters');
    const { now } = classifyChars(st, chars);
    const nowSet = new Set(now.map(e => e.n));
    const activeFx = Array.isArray(st.fx) ? st.fx.filter(x => x && x.active !== false) : [];
    const secrets = Array.isArray(st.secrets) ? st.secrets : [];

    const index=turnNames(chars.map(e=>({name:e.n,group:e.g})));
    return chars.map(ch => {
        const owns=name=>index.find(name,true).name===ch.n;
        const loc = getCharLocationInfo(st, ch);
        const src=fields?{a:Object.fromEntries(fields(ch).map(a=>[a.name,a.value]))}:ch;
        const has=new Set([...Object.keys(ch.a||{}),...Object.keys(src.a||{})].map(foldField));
        function group(keys,fallback){
            const list=keys.map(k=>[k,text(src,k)]).filter(([,v])=>v);
            if(list.length)return {key:list[0][0],val:list.map(([k,v])=>list.length===1?v:k+' · '+v).join('\n')};
            if(keys.some(k=>has.has(foldField(k))))return {key:'',val:''};
            return pickAttr(src,fallback);
        }
        const rel=group(['Отношение к герою','Связи с другими','Причины доверия','Причины недоверия','Границы','Опорные черты','Манера речи'],
            modern?[/^характер и мировоззрение$/i]:[/^родство и отношения$/i,/^характер/i]);
        const know=group(['Знания и источники','Личные наблюдения','Со слов','Подозрения'],modern?[]:[/^информированность$/i,/^знания$/i]);
        const infl=pickAttr(src,[/^установки и внушения$/i,/^активные эффекты$/i]);
        const charFx = activeFx
            .filter(fx => owns(fx.target))
            .map(fx => {
                const info = fxCurrentSummary(st, fx);
                return `[${fx.tag}] ${fx.name} (${info.phaseStr})`;
            });
        const knowsSecrets = secrets.filter(s => (s.knowers || []).some(k => owns(k))).map(s => s.title);
        const suspectsSecrets = secrets.filter(s => (s.suspects || []).some(k => owns(k))).map(s => s.title);
        const memCount = Array.isArray(ch.mem) ? ch.mem.length : 0;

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
            knowKey: 'Знания и источники',
            knowVal: know.val,
            inflVal: [infl.val, ...charFx].filter(Boolean).join('\n'),
            knowsSecrets,
            suspectsSecrets,
            memCount,
        };
    });
}

export function renderMatrixHtml(rows, filter, query, sub) {
    const q = String(query || '').trim().toLowerCase();
    const filtered = rows.filter(r => {
        if (filter === 'scene' && !r.inScene) return false;
        if (filter === 'captive' && !r.isCaptive) return false;
        if (q) {
            const hay = `${r.name} ${r.locLabel} ${r.relVal} ${r.knowVal} ${r.inflVal} ${r.knowsSecrets.join(' ')} ${r.suspectsSecrets.join(' ')}`.toLowerCase();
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
            + `<span class='hw-mx-tag loc'><i class='fa-solid fa-location-dot'></i> ${esc(r.locLabel)}</span>`
            + (r.memCount ? `<span class='hw-mx-tag' title='Записей в личной памяти NPC'><i class='fa-solid fa-brain'></i> ${r.memCount}</span>` : '');
        const secBits = [
            ...(r.knowsSecrets.map(s => `<span class='hw-mx-tag scene' title='Знает тайну'>✓ ${esc(s)}</span>`)),
            ...(r.suspectsSecrets.map(s => `<span class='hw-mx-tag cap' title='Подозревает тайну'>? ${esc(s)}</span>`)),
        ].join('');
        return `<div class='hw-mx-card' data-mxent='${esc(r.name)}'>`
            + `<div class='hw-mx-hd'>${av}<b class='hw-mx-nm'>${esc(r.name)}</b><div class='hw-mx-tags'>${badges}</div>`
            + `<div class='hw-mx-btns'>`
            + `<button type='button' class='hw-cmd-btn util' data-mxact='insight' data-ent='${esc(r.name)}' title='Прочитать внутренний голос / мысли NPC'><i class='fa-solid fa-brain'></i> Мысли</button>`
            + `<button type='button' class='hw-cmd-btn util' data-mxact='edit-know' data-ent='${esc(r.name)}' data-key='${esc(r.knowKey)}' title='Изменить, что знает этот персонаж'><i class='fa-solid fa-eye'></i> Знания</button>`
            + `<button type='button' class='hw-cmd-btn' data-mxact='goto' data-ent='${esc(r.name)}' title='Открыть полную карточку'>Профиль</button>`
            + `</div></div>`
            + `<div class='hw-mx-cols'>`
            + `<div class='hw-mx-col'><b>Отношения и характер</b><div>${esc(sub(r.relVal || '—')).slice(0, 340)}</div></div>`
            + `<div class='hw-mx-col'><b>Что знает / о чём не знает</b><div>${esc(sub(r.knowVal || 'Обычная бытовая осведомлённость (тайны героя неизвестны).')).slice(0, 360)}</div>${secBits ? `<div class='hw-mx-tags' style='margin-top:4px'>${secBits}</div>` : ''}</div>`
            + (r.inflVal ? `<div class='hw-mx-col full'><b>Активные влияния / эффекты</b><div>${esc(sub(r.inflVal)).slice(0, 360)}</div></div>` : '')
            + `</div></div>`;
    }).join('') + `</div>`;
}
