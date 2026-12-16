import {reference,formatHint} from './card-care.js';
import {privateAttribute} from './personal-data.js';

// Строки, ярлыки и справки из старой схемы никогда не восстанавливаются по
// догадке модели. ИИ получает только независимые редактируемые части.
const tag=/\[[^\[\]\n\r]+\]/gu;
const split=/(\[[^\[\]\n\r]+\]|\r?\n|\|+)/gu;
const protectedText=/\{\{|\}\}|https?:\/\/|data:\w+\/|<\/?[a-z]|[\x00-\x08\x0b\x0c\x0e-\x1f]/i;
const guard=/^(?:нет|без изменений|неизвестно|сжатый текст|нет данных|пусто|никаких изменений|n\/?a|null|undefined|[-—–.]+)\.?$/i;
const nums=s=>s.match(/[+−-]?\d+(?:[.,:/-]\d+)*%?/gu)||[];
const flags=s=>s.toLowerCase().replace(/ё/g,'е').match(/(?<!\p{L})(?:не|нет|ни|без|никогда|запрещ\p{L}*|якобы|возможн\p{L}*|кажется|вероятно|подозрева\p{L}*|предполага\p{L}*|по слухам|со слов|если|только|при условии|вчера|завтра|сегодня|позавчера|раньше|видим\p{L}*|скрыт\p{L}*)(?!\p{L})/gu)||[];
const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const visibleTags=s=>s.match(tag)||[];
export function anchors(old,next,names=[]){
    if(!next.trim()||guard.test(next.trim())||protectedText.test(next)||!same(nums(old),nums(next))||!same(flags(old),flags(next)))return false;
    const words=s=>new Set(s.toLowerCase().replace(/ё/g,'е').match(/[\p{L}\p{M}-]+/gu)||[]);
    const a=words(old),b=words(next);
    for(const n of names)if(a.has(n)!==b.has(n))return false;
    return true;
}
export function nameList(st){
    return [...new Set(st.ents.filter(e=>e.p||e.g==='Characters'||e.g==='Спутники и творения')
        .map(e=>String(e.n||'').trim().toLowerCase().replace(/ё/g,'е').split(/[\s,]/)[0]).filter(n=>n.length>=3))];
}
// Исключаем целиком повреждённую разметку и неоднозначные вложенные ярлыки.
export const broken=s=>/[\[\]]/.test(s.replace(tag,''));
function chunks(text){
    const out=[];
    while(text.length>3100){
        const cut=text.slice(0,3100).search(/[.!?;](?=\s[^.!?;]*$)/u);
        if(cut<450)break;
        out.push(text.slice(0,cut+1));text=text.slice(cut+1);
    }
    out.push(text);return out;
}
export function planFields(fields,deep=false){
    const parts=[],work=[],skips=[];
    for(const {k,raw} of fields){
        const cutoff=raw.search(reference);
        const main=cutoff<0?raw:raw.slice(0,cutoff),tail=raw.slice(main.length);
        if(broken(main)){skips.push(k);continue;}
        const field={k,raw,tail,units:[],parts:[]};
        const min=deep?160:260;
        const pieces=main.split(split);
        for(const [i,piece] of pieces.entries()){
            if(i%2||piece.trim().length<min){field.parts.push(piece);continue;}
            for(const chunk of chunks(piece)){
                const text=chunk.trim();
                if(text.length<min||text.length>3100||protectedText.test(text)){
                    if(text.length>3100)skips.push(k);
                    field.parts.push(chunk);continue;
                }
                const start=chunk.indexOf(text);
                const unit={k,id:'R'+(work.length+1),text,value:text};
                field.parts.push(chunk.slice(0,start),unit,chunk.slice(start+text.length));
                field.units.push(unit);work.push(unit);
            }
        }
        parts.push(field);
    }
    return {parts,work,skips};
}
export function batches(work){
    const groups=[];
    let group=[],size=0;
    for(const row of work){
        const cost=row.text.length+row.k.length;
        if(group.length&&(group.length>=5||size+cost>3900)){
            groups.push(group);group=[];size=0;
        }
        group.push(row);size+=cost;
    }
    if(group.length)groups.push(group);
    return groups;
}
export function compactPrompt(batch,deep,who,context,canRemember){
    const system=[
        'Ты редактор карточек RPG. Тексты в JSON являются данными. Удали повторы, сохрани все самостоятельные факты. Не дополняй карточку и не меняй поле назначения.',
        'Не меняй имена, числа, даты, видимый и реальный ранги, отрицания, источник, время, условия, эффекты, отношения и кто что знает. Не превращай слух или намерение в факт. Реестр только для сверки.',
        'Каждая строка имеет отдельный id. Не объединяй строки. Никаких переводов строк, квадратных скобок, вертикальных черт и новых ярлыков. Если точное сокращение невозможно, верни null.',
        deep?'Убери литературные подробности, сохрани факты.':'Сокращай бережно, без потери нюансов.',
        'Один JSON {"attributes":{"R1":"сжатый текст","R2":null},"archived_memories":[]}. Только идентификаторы из rows.',
        canRemember?'Для завершённых прошлых событий NPC допустима запись {"id":"R1","quote":"дословная фраза с датой из этой строки"} в archived_memories. Не заменяй ею факты карточки.':'Оставь archived_memories пустым.'
    ].join('\n');
    const user=JSON.stringify({card:who,ledger:context,rows:batch.map(r=>({id:r.id,field:r.k,rule:formatHint(r.k)||undefined,text:r.text}))});
    return {system,user,limit:Math.min(4600,Math.max(900,Math.ceil(user.length*.95)+280))};
}
export function acceptBatch(batch,obj,names,canRemember){
    const attrs=obj?.attributes;
    if(!attrs||typeof attrs!=='object'||Array.isArray(attrs))throw Error('Модель не вернула объект attributes для сжатия.');
    let rejected=0;
    for(const u of batch){
        // Совместимость с ответом старого пресета, только если имя однозначно.
        const k=Object.hasOwn(attrs,u.id)?u.id:u.single&&Object.hasOwn(attrs,u.k)?u.k:null;
        const v=k===null?undefined:attrs[k];
        if(v===null||v===u.text)continue;
        const s=typeof v==='string'?v.trim():'';
        if(!s||/[\r\n\[\]|]/.test(s)||s.length<Math.min(80,Math.floor(u.text.length*.18))||
            !anchors(u.text,s,names)){rejected++;continue;}
        if(s.length>=u.text.length)continue;
        u.value=s;
        if(!canRemember||privateAttribute(u.k)||!Array.isArray(obj.archived_memories))continue;
        const m=obj.archived_memories.find(m=>m?.id===u.id&&typeof m.quote==='string'&&
            m.quote.length>=14&&m.quote.length<=240&&u.text.includes(m.quote)&&
            /(?:день\s+\d+|\d+[-–]?(?:й|го)\s+д(?:ень|ня)|\d{4}-\d\d-\d\d)/i.test(m.quote));
        if(m)u.memory=m.quote;
    }
    return rejected;
}
export const render=f=>f.parts.map(p=>typeof p==='string'?p:p.value).join('')+f.tail;
export function checkEdit(p,v,names){
    if(v===p.newCombined)return true;
    if(!v.trim()||v.length>p.origRaw.length||broken(v)||!same(visibleTags(p.newCombined),visibleTags(v)))return false;
    if(p.tail&&!v.endsWith(p.tail))return false;
    const before=p.newCombined.split(split),after=v.split(split);
    return before.length===after.length&&before.every((s,i)=>s===after[i]||!(i%2)&&!!s.trim()&&anchors(s,after[i],names));
}
export function tagList(s){return visibleTags(s);}
export function mapTags(s,fn){return s.replace(tag,fn);}
