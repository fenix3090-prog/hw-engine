import {calendarDay,campaignDate,recordLabel,requestedDay,chapterDate} from './chronology.js';
// HW Engine 22.6. Подбор контекста никогда не меняет сохранённые события.
import { estimateTokens, ruStem, clamp } from './utils.js';

export const memoryKey = s => String(s ?? '').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
const sourceKey=e=>e?.turnId&&e?.sourceHash ? JSON.stringify([e.turnId,e.sourceHash,e.userHash||''])
    : Number.isInteger(e?.chatIdx)&&e.chatIdx>=0 ? JSON.stringify([e.chatIdx,e.sourceHash||'',e.userHash||'']) : '';
export function memoryEventKey(e,{source=true}={}){
    const witnesses=[...new Set((Array.isArray(e?.who)?e.who:[]).map(memoryKey).filter(Boolean))].sort();
    const detached=e?.src==='mb'||e?.src==='prev_vol';
    const order=source?(detached ? [e.src,e.origin||'',e.id||''] : sourceKey(e)):'';
    return JSON.stringify([memoryKey(e?.t),memoryKey(e?.s),memoryKey(e?.loc),witnesses,order]);
}
const stop = new Set('или или как для мне нас вас уже тут был были было что кто когда где ещё его она они это этот есть только все про при чтобы потом после свои сейчас'.split(' '));
export function terms(text) {
    return new Set((memoryKey(text).match(/[а-яёa-z0-9]{3,}/g) || []).filter(w => !stop.has(w)).map(ruStem));
}
export function sceneScorer(query) {
    const q = terms(query);
    return text => {
        if (!q.size) return 0;
        let points = 0;
        for (const word of terms(text)) if (q.has(word)) points += word.length >= 5 ? 2 : 1;
        return Math.min(12, points);
    };
}

// Порядок вывода остаётся хронологическим даже при выборе по релевантности.
export function relevantRows(rows, limit, score, recent = 1) {
    if (rows.length <= limit) return rows;
    const tail = Math.max(0, rows.length - Math.min(limit, recent));
    const selected = rows.slice(0, tail).map((v,i) => ({ i, w:score(v) }))
        .sort((a,b) => b.w-a.w || b.i-a.i).slice(0,limit-(rows.length-tail)).sort((a,b) => a.i-b.i);
    return [...selected.map(x => rows[x.i]), ...rows.slice(tail)];
}

export function memoryLimit({context, budget, used, limit}) {
    const auto = context > 0 ? clamp(Math.floor(context * 0.095), 180, 6000) : 3600;
    return Math.max(0, Math.min(Number(limit) > 0 ? Number(limit) : auto,
        budget > 0 ? Math.floor(budget-used) : Infinity));
}

const header = '[ПАМЯТЬ РАССКАЗЧИКА. Это прошлое. Продолжай последнюю сцену. Актуальные карточки и поздние изменения важнее. Знания NPC ограничены их свидетельствами и личными фактами.]';
export function selectMemory({ st, history, recall, query, limit, stamp, sub, stateText = '', recallMax = 2600, start='', focusDate }) {
    if (!(limit>0)) return {text:'',tokens:0,limit:0,total:0,chosen:[]};
    const score = sceneScorer(query);
    const rows = [];
    const target=focusDate===undefined?requestedDay(query,st.time,start):focusDate;
    const today=calendarDay(st.time);
    const presentLines=stateText.split('\n');
    const dated=(t,v)=>recordLabel(st.time,t,stamp,sub(String(v||'')));
    function add(kind, a, date, label, priority) {
        const s = sub(String(a?.s || '')).trim();
        if(!s)return;
        const day=calendarDay(date);
        if(day!=null&&today!=null&&day>today)return;
        // Повтор одной сцены в разные дни не является дублем.
        // Хронику событий считаем представленной только по полному совпадению
        // идентичности, а не случайному тексту карточки или записи другого свидетеля.
        if(kind!=='archive'&&!a.loc&&!a.who?.length&&presentLines.some(line=>line.startsWith('• ')&&line.endsWith(': '+s)&&line.includes(label.split(' · знания NPC')[0])))return;
        const witnesses = Array.isArray(a.who) && a.who.length ? ' · свидетели: ' + a.who.join(', ') : '';
        const where = a.loc ? ' · '+ a.loc : '';
        const prefix = sub('• [' + label + where + witnesses + '] ');
        const line = prefix + s;
        const quote = a.q && !s.includes(a.q) ? ' | Цитата: ' + sub(a.q) : '';
        const rank = priority + (day!=null&&day===target?28:0) + score(s + ' ' + (a.tags || []).join(' ')) * 2 + (a.pin ? 10 : 0) + (Number(a.imp)||0);
        rows.push({kind, bookText:a.origin?s:'',date: String(date || ''), line, prefix, quote, rank, key:memoryEventKey({...a,t:date,s}), seq:rows.length, day});
    }
    const days = history ? (st.days || []) : [];
    const periods = history ? (st.sum || []) : [];
    days.forEach((a,i)=>{
        let date=a.date?(calendarDay(a.date)!=null?a.date:''):campaignDate(start,a.day);
        const conflict=date&&today!=null&&calendarDay(date)>today;
        if(conflict&&!a.date)date='';
        add('days',a,date,date?dated(date,a.s):!conflict&&!a.date&&Number(a.day)>0?'День '+a.day:'дата неизвестна',i===days.length-1 ? 17 : 1);
    });
    periods.forEach((a,i)=>{
        const same=calendarDay(a.a)!=null&&calendarDay(a.a)===calendarDay(a.b);
        const label=same?dated(a.a,a.s)+' — '+(String(a.b).includes(':')?stamp(a.b):a.b):
            'период '+dated(a.a)+' — '+dated(a.b);
        add('sum',a,a.b,label,i===periods.length-1 ? 12 : 1);
    });
    (history?.logs||[]).forEach((a,i,arr)=>add('log',a,a.t,dated(a.t,a.s),4+Math.max(0,8-(arr.length-i))));
    for (const a of recall) {
        const book=a.src==='mb';
        const date=a.t || (book&&!a.origin?chapterDate({title:/^\[([^\]]+)\]/.exec(a.s||'')?.[1],body:a.s},st.time,start):'');
        const origin=book?(a.origin||'Книга')+' · ':!date?'Архив · ':'';
        const semBoost = (a._sim >= 0.26 ? Math.min(10, Math.round((a._sim - 0.22) * 35)) : 0) + (a._witnessMatch ? 5 : 0);
        add('archive',a,date,origin+dated(date,a.s)+(a.who?.length?'':' · знания NPC не подтверждены'),
            11+Math.min(16,95*(a._score||0))+semBoost);
    }
    rows.sort((a,b)=>b.rank-a.rank || b.seq-a.seq);
    const chosen=[], seen=new Set();
    let remaining=limit-estimateTokens(header), arcSpace=clamp(Number(recallMax)||2600,400,10000);
    function pick(r) {
        if (!r || seen.has(r.key)) return;
        if (remaining<5) return;
        const fits=line=>estimateTokens('\n'+line)<=remaining && (r.kind!=='archive' || line.length+1<=arcSpace);
        if (!fits(r.line)) {
            // В длинной главе ищем целое предложение с темой вопроса. Исходная глава остаётся целой.
            if (r.line.length<420 || r.kind==='log') return;
            const sentences=r.line.slice(r.prefix.length).split(/(?<=[.!?…])\s+/u);
            const excerpt=sentences.map((s,i)=>({s,i,rank:score(s)})).filter(t=>t.rank>0)
                .sort((a,b)=>b.rank-a.rank || b.i-a.i)
                .find(t=>fits(r.prefix+'(фрагмент) '+t.s));
            if (!excerpt) return;
            r={...r,line:r.prefix+'(фрагмент) '+excerpt.s,quote:''};
        }
        const cost=estimateTokens('\n'+r.line);
        if (r.kind==='archive') arcSpace-=r.line.length+1;
        seen.add(r.key);
        remaining-=cost;
        chosen.push(r);
    }
    // Сначала оставляем место для подходящего архивного факта, затем добираем сводки.
    if(target!=null)for(const r of rows)if(r.day===target){pick(r);if(chosen.length)break;}
    for(const r of rows) if(r.kind==='archive') { pick(r); if(chosen.length) break; }
    for(const r of rows) pick(r);
    for(const r of chosen) {
        if (!r.quote || r.quote.length>arcSpace || estimateTokens(r.quote)>remaining) continue;
        remaining-=estimateTokens(r.quote);
        arcSpace-=r.quote.length;
        r.line+=r.quote;
    }
    chosen.sort((a,b)=>a.date.localeCompare(b.date)||a.seq-b.seq);
    const text=chosen.length ? [header,...chosen.map(r=>r.line)].join('\n') : '';
    return { text, tokens:estimateTokens(text), limit, total:rows.length, chosen };
}
