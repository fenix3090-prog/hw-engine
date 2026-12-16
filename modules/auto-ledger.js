// Проверяем законченные записи. Совпадение имени или старая отметка импорта
// сами по себе не доказывают, что всё содержимое уже в реестре.
import {readLegacyRows,legacySignature} from './ledger-import.js';
import {clone} from './utils.js';
import {findRow,ownRows,saveRow,identity,status,eq,sheet,personal,adult} from './person-ledger.js';

export const powers=/^(?:Ранг(?:, талант и навыки|, способности и свойства)?|Таланты и способности|Способности|Навыки|Путь|Тип силы|Школа|Талант)$/i;
export const privateFields=/^(?:Интимная физиология|Игрушки|Интимные предметы|Сексуальный опыт|Беременность|Цикл|Лактация|Фертильность|Сексуальное отношение|Био-свойства|Изменения организма)$/i;
const uncertain=/(?:\?|возможно|наверно|вероятно|подозр|якобы|может быть|предполож|неясно|планирует|в прошлом|раньше|когда-то|вчера|завтра|по слухам|примерно|около |если |не подтвержд|утратил|больше не|бывший|до этого|перестал|вместо|временно|(?:^|\s)(?:был[аио]?|будет|не было|станет|хотел[аи]?|отменён|снят[аоы]?)(?=\s|$))/i;
const same=(a,b)=>a===b||typeof a==='string'&&typeof b==='string'&&eq(a,b);
const tidy=t=>String(t).trim().replace(/[.;]+$/,'').trim();
const atom=/^(?:(?:реальный|настоящий)(?: ранг)?\s*:\s*)?(?:[а-яё][а-яё -]*(?:\([^()]*\))?\s*,\s*)?(?:ранг\s*[:—-]?\s*)?(?:\d{1,2}|абсолют|вне рангов)(?:\s*\([^()]+\))?$/i;
const ordinal=/^(?:[а-яё][а-яё -]*\s+)?\d{1,2}\s*(?:[-‐‑–—]?(?:го|ого))?\s+ранга(?:\s*\([^()]+\))?$/i;
const ranked=/^(?:Ранг(?:, талант и навыки|, способности и свойства)?)$/i;
function rankRows(st,e,k,t){
    const mask=/(?:^|[\s;.,]+)видимый(?:\s+ранг| миру и кристаллам Гильдии)?\s*:\s*/i.exec(t);
    const main=tidy(mask?t.slice(0,mask.index):t);
    const shown=mask?tidy(t.slice(mask.index+mask[0].length)):'';
    if(mask&&!/^(?:[^/\d()]{1,60}\/\s*)?(?:ранг\s*[:—-]?\s*)?(?:\d{1,2}|абсолют|вне рангов)(?:\s*\([^()]+\))?$/i.test(shown))return;
    const talent=/,\s*талант\s*[:—-]?\s*([A-FS]|нет)(?:\s*\(([^()]+)\))?$/i.exec(main);
    let prefix=talent?main.slice(0,talent.index):main;
    prefix=prefix.replace(/^(?:реальный|настоящий)(?: ранг)?\s*:\s*/i,'');
    const high=/\s*\/\s*абсолют(?:\s*\(([^()]+)\))?$/i.exec(prefix);
    const body=tidy(high?prefix.slice(0,high.index):prefix);
    if(!atom.test(body)&&!ordinal.test(body))return;
    const rows=readLegacyRows(st,e,k,t);
    const rank=rows?.find(x=>x.kind==='rank');
    if(!rank||rank.real==null||mask&&rank.visible==null||high&&rank.real!=='Абсолют'&&!rank.standing)return;
    if(talent&&!rows.some(x=>x.kind==='talent'&&eq(x.grade,talent[1])&&(!talent[2]||eq(x.note,talent[2]))))return;
    // The compact reader previously dropped qualifiers such as «ветеран».
    const notes=[rank.note].filter(Boolean);
    if(mask&&/миру и кристаллам/i.test(mask[0]))notes.push('Маскировка для мира и кристаллов Гильдии');
    const include=s=>{if(s&&!notes.some(q=>q.toLowerCase().includes(s.toLowerCase()))&&!rank.path?.includes(s))notes.push(s);};
    for(const text of [body,high?.[0]||'',shown]){
        for(const part of text.matchAll(/\(([^()]+)\)/g)){if(!part[1].split(/,\s*/).every(a=>notes.some(q=>q.includes(a))))include(part[1]);}
    }
    const label=shown.match(/^([^/]+)\//)?.[1]?.trim();
    if(label&&!rank.note?.includes(label))include('Для окружающих — '+label);
    if(notes.length)rank.note=notes.join(' · ');
    if(rank.note?.length>500)return;
    return rows;
}
export function readTyped(st,e,k,text){
    const t=tidy(text);
    if(!t||uncertain.test(t)||/[\[\]{}]|\|\||https?:\/\//i.test(t))return;
    if(powers.test(k)){
        if(/^(?:7|семь)\s+аспект/i.test(t))return readLegacyRows(st,e,'Таланты и способности',t);
        const grade=/^(?:талант\s*[:—-]?\s*)?(?:[A-FS]|нет)(?:\s*\([^()]+\))?$/i.test(t);
        if(/^талант$/i.test(k)&&!grade)return;
        if(!grade&&!ranked.test(k)&&/^(?:талант)(?![ыа-яё])/i.test(t))return;
        if(/^Таланты и способности$/i.test(k)&&!grade&&!/^(?:освоенные навыки|навыки|способности|таланты|тип силы|путь|школа)\s*[:=—-]/i.test(t))return;
        if(/(?:[,;]|^)\s*(?:нет|нет данных|неизвестно|отсутствуют|не указано|—|-)\s*(?=,|;|$)/i.test(t)&&!/^талант$/i.test(k))return;
        if(!/^(?:тип силы|путь|школа)$/i.test(k)&&/^(?:тип силы|путь|школа)\s*[:=—-]\s*[^|;:\n]{1,86}$/i.test(t))return readLegacyRows(st,e,k,t);
        if(grade&&(/талант/i.test(k)||/^талант/i.test(t)))return readLegacyRows(st,e,'Талант',t.replace(/^талант\s*[:—-]?\s*/i,''));
        if(/^(?:путь|тип силы|школа)$/i.test(k)&&!/^[А-ЯЁа-яё -]{2,75}$/i.test(t))return;
        if(!/^(?:навыки|таланты|способности|освоенные навыки)\s*[:=—-]/i.test(t)&&ranked.test(k))return rankRows(st,e,k,t);
        if(/(?:^|\s)(?:не |пока |лиш[её]н|потерян|обучается|учится|намерен|должен|вчера|ур\.?\s*10\s*\(?[1-9]\d?%)/i.test(t))return;
        if(/[.!?]\s+[А-ЯЁ]/.test(t))return;
        const rows=readLegacyRows(st,e,k,t);
        if(!rows||rows.some(r=>r.kind==='rank'&&ranked.test(k)||r.name?.split(/\s+/).length>7))return;
        return rows;
    }
    if(!privateFields.test(k)||!adult(e))return;
    if(/(?:место|эффект|влияние|часов|до)\s*:/i.test(t)){
        const keys=Array.from(t.matchAll(/(?:^|;)\s*(место|эффект|влияние|часов|до)\s*:/gi),m=>m[1].toLowerCase().replace('влияние','эффект'));
        if(new Set(keys).size!==keys.length||keys.includes('часов')||keys.includes('до'))return;
    }
    if(/^Сексуальный опыт$/i.test(k))return;
    // No implicit current date for historical measurements or incomplete parameters.
    if(/[\n|]|\d{4}-\d\d-\d\d|\b\d\d:\d\d|прошло|\d+[- ]?(?:й|го)? день назад|(?:вчера|сегодня)\s/i.test(t))return;
    if(/цикл/i.test(k+' '+t)&&/[()]/.test(t))return;
    if(/(?:^|[;:])\s*(?:нет|нет данных|неизвестно|отсутствуют|не указано|—|-)\s*(?=;|$)/i.test(t))return;
    if(/(?:отец)\s*[:—-]?\s*(?:нет|неизвестно|отсутствует)/i.test(t))return;
    const rows=readLegacyRows(st,e,k,t);
    if(!rows||rows.some(r=>!personal(r.kind)))return;
    return rows;
}
export function typedKey(e,r){
    return r.kind==='pair'?JSON.stringify([[e.n,r.partner].sort(),r.kind,r.name]):JSON.stringify([e.n,identity(r)]);
}
export function conflicts(a,b){
    return Object.keys(a).some(k=>k!=='at'&&a[k]!=null&&b[k]!=null&&!same(a[k],b[k]));
}
function compatible(candidate,existing,st){
    if(!existing||!status(existing,st.time).active)return false;
    if(['cycle','preg','item'].includes(existing.kind)&&existing.at!==candidate.at)return false;
    return Object.entries(candidate).every(([k,v])=>k==='at'||same(existing[k],v));
}
export function represented(st,e,r){
    return compatible(r,findRow(st,e,r)?.r,st);
}
export function writeTyped(st,e,r,k,mark){
    const existing=findRow(st,e,r)?.r;
    if(compatible(r,existing,st))return true;
    if(existing){
        // Only supplement an old import, never replace current values or reset dates.
        if(!existing.import||existing.end||existing.until||existing.updated||conflicts(r,existing)||
           !['rank','skill','ability','talent'].includes(r.kind))return false;
        if(r.kind!=='rank'&&(!r.note||existing.note))return false;
    }else if(e.hwSheet?.seen?.includes(mark)||e.hwSheet?.seen?.includes(legacySignature(k,r))||ownRows(e).some(x=>identity(r)===identity(x)))return false;
    const before=e.hwSheet?clone(e.hwSheet):undefined;
    try{
        const data=existing?{...existing,...r,at:existing.at}:r;
        const added=saveRow(st,e,data,existing?.id||'','import');
        added.import=existing?.import||k;
        if(!represented(st,e,r))throw Error('Не все параметры перенесены');
        const seen=sheet(e).seen??=[];
        if(!seen.includes(mark))seen.push(mark);
        return true;
    }catch{
        if(before)e.hwSheet=before;else delete e.hwSheet;
        return false;
    }
}
