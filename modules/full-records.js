import {adult,person,validate,eq,findRow,types,status} from './person-ledger.js';
import {fieldOK,amount} from './entity-profiles.js';
import {readLegacyRows,legacyMark} from './ledger-import.js';
import {readTyped,typedKey,conflicts,writeTyped,represented,powers} from './auto-ledger.js';

const ambiguous=/(?:^|[^\p{L}])(?:раньше|уже не|больше не|бывш\p{L}*|прежде|возможно|вероятно|якобы|наверное|прошло|снят[аы]?|законч\p{L}*|перестал\p{L}*|когда-то|вчера|завтра|до этого|назад|если|предполож\p{L}*|по слухам|примерно|около|неизвестно|считает|хочет|планирует|истор\p{L}*|было|был[аи]?|утрачен\p{L}*|может|не|нет)(?=$|[^\p{L}])|[?]|\d{4}-\d\d-\d\d|\d\d:\d\d/iu;
const tidy=t=>String(t).trim().replace(/[.;]+$/,'').trim();
const exact=(s,v,max=100)=>typeof v==='string'&&v.trim()&&v===v.trim()&&v.length<=max&&s.includes(v)&&!/[<>{}\[\]\n|]/.test(v);
const fold=s=>String(s).toLowerCase().replace(/ё/g,'е').trim();
export function partner(st,actor,mention){
    if(!adult(actor)||typeof mention!=='string'||!mention.trim())return;
    const direct=person(st,mention);
    if(direct)return direct!==actor&&adult(direct)?direct:null;
    // Только однозначные падежи первого имени. Похожие имена не объединяем.
    const m=fold(mention);
    const matches=st.ents.filter(e=>{
        const n=fold(e.n.split(/\s+[—–-]\s+/)[0]);
        if(n.length<3||/\s/.test(n))return false;
        const variants=/а$/.test(n)?['ой','ою','е','у','ы','и']:/я$/.test(n)?['ей','е','и','ю']:/[йь]$/.test(n)?['ем','ём','я','ю']:['ом','ем','а','у'];
        const stem=/[аяйь]$/.test(n)?n.slice(0,-1):n;
        return variants.some(s=>stem+s===m);
    });
    if(matches.length===1&&matches[0]!==actor&&adult(matches[0]))return matches[0];
}
function exactPairs(st,e,t){
    const rows=[];
    for(const m of t.matchAll(/\[\s*с\s+([^:\]\n]{1,95}):\s*([^\[\]]+)\]/gi)){
        const other=partner(st,e,m[1]);
        if(!other)continue;
        for(const piece of m[2].split(/[,;]\s*/)){
            if(ambiguous.test(piece))continue;
            const parsed=readLegacyRows(st,e,'Сексуальный опыт','[с '+other.n+': '+piece+']');
            if(parsed?.length===1)rows.push(parsed[0]);
        }
    }
    return rows;
}
function personalRows(st,e,u){
    const key=u.src.k,t=tidy(u.text);
    if(!adult(e))return [];
    if(/^(?:сексуальный|интимный) опыт$/i.test(key)){
        if(/(?:раньше|вчера|было|до этого|из них|всего за день|за сегодня)/i.test(t))return [];
        return exactPairs(st,e,t);
    }
    if(ambiguous.test(t)||/[\[\]{}]|\|\||(?:часов|до)\s*:/i.test(t))return [];
    const m=/^(цикл|менструальный цикл|беременность|фертильность|лактация|игрушки|интимные предметы|био-свойства|особые био-свойства|изменения организма|особенности)\s*[:—-]\s*(.+)$/i.exec(t);
    const label=(m?.[1]||key).replace(/^менструальный цикл$/i,'Цикл').replace(/^особые био-свойства$/i,'Био-свойства');
    const value=m?.[2]||t;
    if(/^цикл$/i.test(label)){
        const hit=/^(?:(?:ид[её]т\s+)?день\s*)?(\d{1,3})(?:(?:[-‑ ]?й)?\s+день)?\s*(?:\/|из)\s*(\d{1,3})(?:\s*дней)?(?:\s*\(([^()]{1,300})\))?$/i.exec(value);
        if(hit)return [{kind:'cycle',day:hit[1],period:hit[2],note:hit[3]?'При переносе · '+hit[3]:undefined}];
    }
    if(/^(?:сексуальное отношение|интимные отношения)$/i.test(key)){
        const hit=/^(?:к|с)\s+([^:\n]+):\s*(.+)$/i.exec(t),other=hit&&partner(st,e,hit[1]);
        if(other)return [{kind:'relation',partner:other.n,state:hit[2]}];
    }
    if(/^(?:беременность|фертильность|цикл|менструальный цикл|лактация)$/i.test(label)&&/(?:первоначал|по состоянию на|на дату|на утро|сегодня|дней назад|тогда)/i.test(value))return [];
    return readTyped(st,e,label,value)||[];
}
function suggested(st,e,unit,field,f){
    if(!f||typeof f!=='object'||!Object.hasOwn(types,f.kind)||!exact(unit.text,f.quote,500)||ambiguous.test(unit.text))return;
    const {quote:q,kind,name}=f;
    if(!unit.src.priv){
        if(!powers.test(unit.src.k)||!exact(q,name))return;
        if(kind==='talent'&&/талант/i.test(q)&&/^[A-FS]$/.test(f.grade)&&q.includes(f.grade))return {kind,name,grade:f.grade,note:q};
        if(kind==='skill'&&/навык|умени|освоил/i.test(q)||kind==='ability'&&/способност|аспект/i.test(q))return {kind,name,note:q};
        return;
    }
    if(!adult(e))return;
    if(['body','change'].includes(kind)&&/^(Особенности|Изменения) физиологии$/.test(field)&&exact(q,name)&&!/^(?:нет|ничего|обычно|нет данных)$/i.test(name))
        return {kind,name,note:q===name?'':q};
    if(kind==='item'&&field==='Личные принадлежности'&&exact(q,name)&&!/(?:сня|раньше|временно|час|минут|до\s|остав|убра|хранит|лежит|в сумке)/i.test(unit.text)&&/надет|носит|установлен|использу|действу|место\s*:/i.test(q)){
        if(f.where&&!exact(q,f.where)||f.effect&&!exact(q,f.effect,240))return;
        return {kind,name,where:f.where,effect:f.effect,note:q};
    }
    if(!['pair','relation'].includes(kind)||!exact(q,f.partner))return;
    const other=partner(st,e,f.partner);if(!other)return;
    if(kind==='relation'&&field==='Отношение к близости'&&exact(q,f.state,240))return {kind,partner:other.n,state:f.state};
    if(kind!=='pair'||field!=='История близости'||!exact(q,name)||!Number.isSafeInteger(f.count)||f.count<0)return;
    if(/за день|за сегодня|из них|в этот раз|несколько|более|меньше|минимум|максимум|примерно|\d+\s*[-–—]\s*\d+/i.test(q))return;
    // Число должно быть связано с тем же видом события и именем, а не с датой или возрастом.
    const at=q.indexOf(name);
    if(q.indexOf(f.partner)>at||!/итог|всего|за всё время|за все время/i.test(q))return;
    const hit=/^\s*(?:[:—–×-]\s*)?(\d+)\s*раз(?:а)?(?:[.,; ]|$)/i.exec(q.slice(at+name.length));
    if(hit&&+hit[1]===f.count)return {kind,partner:other.n,name,count:f.count};
}
export function collectFacts(st,src,unit,move){
    const e=st.ents[src.i],rows=[],resources=[];
    const raw=src.priv?personalRows(st,e,unit):powers.test(src.k)?readTyped(st,e,src.k,unit.text)||[]:[];
    for(const x of raw)try{rows.push(validate(st,e,x));}catch{}
    for(const fact of move.facts){
        if(fact?.kind==='resource'){
            const {name,value,quote}=fact;
            if(!src.resources.includes(name)||!exact(unit.text,quote,300)||!exact(quote,value,30)||ambiguous.test(unit.text)||!fieldOK(name,value))continue;
            const numbers=quote.match(/\d+(?:\s*\/\s*\d+)?/g)||[];
            const basis={'Прочитано страниц':'прочита','Страницы':'страниц','Дозы':'доз','Заряд':'заряд','Количество':'количеств','Здоровье':'здоров','Запас сил':'запас сил','Целостность':'целостн','Прочность':'прочн','До какого дня':'до дня'};
            if(numbers.length===1&&numbers[0]===value&&fold(quote).includes(basis[name])&&!(name==='Страницы'&&/прочита/i.test(quote)))resources.push({name,value});
            continue;
        }
        try{
            const r=suggested(st,e,unit,move.field,fact);
            if(!r)continue;
            const record=validate(st,e,r);
            if(!rows.some(x=>typedKey(e,x)===typedKey(e,record)))rows.push(record);
        }catch{/* Неподтверждённое число не меняет счётчики. Исходный текст остаётся доступен. */}
    }
    return {rows,resources};
}
export function installFacts(st,packets,warnings){
    const keyed=new Map(),assets=new Map();
    const add=(map,key,v)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(v);};
    for(const p of packets){
        const {src,rows,resources}=p,e=st.ents[src.i];
        for(const r of rows)add(keyed,fold(typedKey(e,r)),{e,r,src});
        for(const x of resources)add(assets,JSON.stringify([src.i,x.name]),{e,src,...x});
    }
    const warn=(src,what)=>warnings.push({who:src.who,k:src.k,why:what+' · есть расхождение, сохранён текст без изменения счётчика'});
    for(const entries of keyed.values()){
        const {e,r,src}=entries[0],merged={...r};
        let clash=false;
        for(const item of entries){
            if(item.e!==e&&r.kind==='pair'){
                if(item.r.partner!==e.n||item.r.count!==r.count)clash=true;
                continue;
            }
            if(conflicts(merged,item.r))clash=true;
            else Object.assign(merged,item.r);
        }
        const old=findRow(st,e,merged)?.r;
        if(!clash&&old&&r.kind==='item'&&old.at!==r.at&&old.name===r.name){warn(src,types[r.kind]);continue;}
        if(!clash&&old&&status(old,st.time).active){
            const s=status(old,st.time);
            if(merged.kind==='cycle'&&s.day===merged.day&&old.period===merged.period)continue;
            if(merged.kind==='preg'&&s.day===merged.day&&(!merged.father||eq(merged.father,old.father)))continue;
        }
        const prior=!old&&entries.some(x=>x.e.hwSheet?.seen?.includes(legacyMark(x.src.k,x.r)));
        if(clash||prior||!represented(st,e,merged)&&!writeTyped(st,e,merged,src.k,legacyMark(src.k,merged))){
            if(r.kind!=='pair'){warn(src,types[r.kind]);continue;}
            const reason=clash?'Исходники расходятся.':prior?'Запись уже учитывалась.':
                old&&old.count!==r.count?'Текущий итог отличается.':'Запись защищена от замены.';
            warnings.push({who:src.who,k:src.k,why:reason+' '+countNote(entries,old)+' Текст сохранён, счётчик не изменён.'});
        }
    }
    const blocked=new Set();
    for(const list of assets.values()){
        const {e,src,name,value}=list[0];
        if(list.some(x=>x.value!==value)||e.a[name]?.trim()&&e.a[name]!==value){blocked.add(list);warn(src,name);}
    }
    for(const list of assets.values()){
        const {e,src,name,value}=list[0];if(blocked.has(list)||e.a[name]?.trim())continue;
        if(['Страницы','Прочитано страниц'].includes(name)){
            const read=k=>e.a[k]||assets.get(JSON.stringify([src.i,k]))?.[0]?.value;
            const pages=read('Страницы'),count=read('Прочитано страниц');
            if(pages&&count&&(!amount(pages,'Страницы')||!amount(count,'Прочитано страниц')||+count>+pages)){warn(src,name);continue;}
        }
        e.a[name]=value;
    }
}

// Общий итог пары хранится у одного из участников. Не суммируем две версии.
function countNote(entries,old){
    const {e,r}=entries[0];
    const totals=[...new Set(entries.map(x=>x.e.n+' · '+x.r.count))];
    return e.n+' ↔ '+r.partner+' · '+r.name+'. '+totals.join(' / ')+'. В реестре '+(old?old.count:'нет записи')+'.';
}
// Только чтение. Включает перенос, который был подтверждён в предыдущей
// версии. Более поздние изменения счётчика не считаем ошибками переноса.
export function auditHistory(st,archive,only='',api){
    const byId=new Map(archive.map(x=>[x.id,x])),pairs=new Map();
    for(const e of st.ents){
        if(!adult(e)||e.m?.['История близости']?.hidden||api?.locked(e)('История близости'))continue;
        for(const ref of e.hwRetired||[]){
            if(!/^(?:сексуальный|интимный) опыт$/i.test(ref.k))continue;
            const a=byId.get(ref.id);
            if(!a||a.inactive||a.k!==ref.k||a.who!==e.n||a.meta?.hidden||typeof a.value!=='string')continue;
            for(const r of exactPairs(st,e,a.value)){
                const key=JSON.stringify([a.at,fold(typedKey(e,r))]);
                if(!pairs.has(key))pairs.set(key,[]);
                pairs.get(key).push({e,r,a});
            }
        }
    }
    const result=[];
    for(const entries of pairs.values()){
        const {e,r,a}=entries[0];
        if(only&&only!==e.n&&only!==r.partner)continue;
        const old=findRow(st,e,r)?.r;
        if(old&&[old.at,old.updated,old.steps?.at(-1)?.[0]].some(v=>typeof v==='string'&&v>a.at))continue;
        const values=new Set(entries.map(x=>x.r.count));
        if(values.size<2&&(!old||values.has(old.count)))continue;
        result.push({who:e.n,k:a.k,why:countNote(entries,old)+' Архив от '+a.at+'. Текущие числа не меняются.'});
    }
    return result;
}
