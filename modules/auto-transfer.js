import {referenceFor} from './general-memory.js';
import {formerLife,privateAttribute} from './personal-data.js';
// Миграция строится на отдельной копии карточек. Сначала собираем все источники,
// затем сверяем противоречия и лишь после повторного чтения результата убираем дубли.
import {clone} from './utils.js';
import {isPerson,memoryFields} from './character-memory.js';
import {items,pets,overlay,profile,fieldOK,amount} from './entity-profiles.js';
import {ownRows,types,verifySheets} from './person-ledger.js';
import {legacyMark,readLegacyRows} from './ledger-import.js';
import {readTyped,typedKey,conflicts,represented,writeTyped,powers,privateFields} from './auto-ledger.js';
import {localCue,localAlias,clean,eligible,fields,suspect} from './transfer-fields.js';
import {cleanupList,planCleanup,omitted,retired} from './retire-fields.js';
import {stale} from './transfer-draft.js';

const mental=/^(?:Сознание и планы|Планы|Мысли|Информированность|Знания|Память|Родство и отношения|Здоровье и зависимости|Инвентарь и изученная материя|Инвентарь)$/i;
const oldItem=/^(?:Состояние и статус|Свойства|Параметры|Прогресс чтения|Статус)$/i;
const oldPet=/^(?:Привязка и приказы|Целостность и здоровье|Ранг, способности и свойства)$/i;
const stock=/^(?:Сознание и планы|Родство и отношения|Здоровье и зависимости|Ранг, талант и навыки|Ранг, способности и свойства|Привязка и приказы|Целостность и здоровье|Состояние и статус)$/i;
const retained=/^(?:Описание и свойства|Владелец и место|Вид, происхождение и облик|Состояние и место|Экипировка|Характер и мировоззрение|Внешность и параметры|Описание и семья|Описание и возраст)$/i;
export const legacy=(e,k)=>e.g===items?oldItem.test(k):e.g===pets?oldPet.test(k)||powers.test(k):isPerson(e)&&(mental.test(k)||powers.test(k)||privateFields.test(k));
const list=/^(?:Обязательства|Опасения|Личные цели|Личные наблюдения|Со слов|Подозрения|Значимые события|Особые приметы|Границы|Привычки|Причины доверия|Причины недоверия|Связи с другими|Опорные черты|Освоенные навыки|Изученная материя|Оставлено)$/;
const aliases=new Map(Object.entries({
    план:'Личные цели',намерения:'Личные цели',обещания:'Обязательства',долги:'Обязательства',мысли:'Мысли и мотивы',
    'отношение к игроку':'Отношение к герою','важные события':'Значимые события','хронические болезни':'Хронические состояния',
    самочувствие:'Самочувствие и лечение',запасы:'При себе','в сумке':'При себе','оставленные вещи':'Оставлено',
    'скопированные/украденные навыки':'Скопированные навыки',заряды:'Заряд',зарядов:'Заряд',прочитано:'Прочитано страниц',
    доз:'Дозы',приказ:'Текущий приказ',носит:'Ношение',команды:'Знает команды',зачарования:'Чары',страниц:'Страницы',
    'кол-во':'Количество',автор:'Автор или источник',запас:'Запас сил'
}));
const title=/^([а-яё][а-яё \/–-]{1,53})(?:\s*(\([^()]+\)))?\s*[:=—]\s*([\s\S]+)$/i;
const protectedText=/[\[\]{}]|\|\||https?:\/\/|<\/?[a-z]|[\u0000-\u0008]/i;
const noData=/^(?:неизвестно|нет данных|не указано|[-—–]+)[.!]?$/i;
const same=(a,b)=>a.trim().replace(/\r\n/g,'\n')===b.trim().replace(/\r\n/g,'\n');
const present=(prior,v)=>same(prior,v)||!v.includes('\n')&&prior.split('\n').some(x=>same(x,v));
const hasData=x=>x!=null&&String(x).trim()!=='';
const record=(k,v)=>({field:k,value:v});
function destinations(e,api,available){
    const labels=isPerson(e)?memoryFields:overlay(profile(e,api.category)).map(x=>x.name);
    return new Map(labels.filter(k=>available.has(k)&&!powers.test(k)&&!retired(e,k)&&!e.m?.[k]?.rule).map(k=>[clean(k),k]));
}
function classify(e,k,part,allowed,source){
    const m=title.exec(part)||(!isPerson(e)&&/^(количество|заряд|заряды|зарядов|прочитано|дозы|доз|прочность|целостность|здоровье|страницы|страниц|запас сил)()\s+(\d+(?:\s*\/\s*\d+)?\.?)$/i.exec(part));
    let label=m&&clean(m[1]),field=m&&(aliases.get(label)||localAlias(label)||allowed.get(label));
    let value=m?m[3].trim():part;
    if(m&&m[2])value=m[2]+' '+value;
    if(field&&/^(?:в сумке|долги|запасы|скопированные\/украденные навыки)$/i.test(label))value=part;
    if(!field&&e.g===items&&oldItem.test(k)){
        if(/^(?:надето|при себе|оставлено)[.]?$/i.test(part))field='Ношение';
        else if(/^(?:изношен[аоы]?|нов[аоы]?|пот[её]рт[аоы]?|поврежд[её]н[аоы]?|цел[аоы]?)[.]?$/i.test(part))field='Износ';
        if(field)value=part.replace(/\.$/,'');
    }
    if(!field&&isPerson(e)){
        const plain=part.replace(/^(?:день\s+\d+|\d{4}-\d\d-\d\d)[, ]*(?:\d{1,2}:\d{2})?\s*[:—-]?\s+/i,'');
        if(!suspect({k,text:source},part))field=localCue(plain);
        if(k==='Родство и отношения'&&/^(?:семья|мать|отец|сын|дочь|сестра|брат|муж|жена|дети|родители|супруг[аи]?|родство|бабушка|дедушка|тётя|дядя|друг|подруга|помолвлен[а]?|женат|замужем)(?:\s|[:—-])/i.test(part))field='Связи с другими';
        if(k==='Здоровье и зависимости'&&/^(?:здоров[аы]?|самочувствие|болен|больна|бессмерт[ен]+а?)(?:\s|[,.]|$)/i.test(part))field='Самочувствие и лечение';
        if(k==='Таланты и способности'&&/^создан[аы]? (?:тени|тень|копи[ия])/i.test(part))field='Значимые события';
        if(!m&&!field&&k==='Мысли')field='Мысли и мотивы';
        if(!m&&!field&&/^(?:Мысли|Сознание и планы|Планы)$/.test(k)){
            if(/^(?:думает|размышляет|надеется|беспокоится|сомневается|обдумывает|задумывается|считает)\s/i.test(part))field='Мысли и мотивы';
            if(/^(?:собирается|планирует|намеревается|старается|желает)\s/i.test(part))field='Личные цели';
        }
        if(!m&&!field&&/^(?:Память|Знания|Информированность)$/.test(k)){
            if(/^(?:помнит,? как|помнит,? что|вспоминает,? как)\s/i.test(part))field='Значимые события';
            if(/^(?:слышал[аи]? (?:от|по)|со слов|по словам|по слухам)\s/i.test(part))field='Со слов';
        }
        value=part;
    }
    if(isPerson(e)&&privateFields.test(k))return;
    if(/^(?:Обязательства|Текущая задача|Личные цели)$/.test(field)&&/(?:отмен[её]н|отменил|передумал|нарушил обещание|уже выполнил|обещание исполнено|опроверг|вместо этого|больше не|уже не|раньше|прежде|вчера|заблуждал|не обещал|возможно|вероятно|обещание снято|отказался|отказалась|\?)/i.test(part))return;
    if(isPerson(e)&&field&&field!=='Со слов'&&field!=='Подозрения'&&/(?:^|[.,;]\s*)(?:со слов |по словам |по слухам |якобы |по версии |не факт|возможно,|неверно|не подтвердил|отменил|передумал|опроверг)/i.test(value))return;
    if(!field||!allowed.has(clean(field))||clean(field)===clean(k)||!value||noData.test(value)||protectedText.test(value))return;
    if(k==='Экипировка'&&(!['При себе','Оставлено'].includes(field)||suspect({k,text:source},part)||/(?:надел|снят|раздет|передал|переодет|уже |затем|сейчас|сегодня|на рынке:)/i.test(source)))return;
    if(!isPerson(e)&&(/(?:раньше|прежде|возможно|неизвестно|скорее всего|вчера|вместо|утрачен|было|теперь|больше не|\?)/i.test(part)||/^(?:носит|запас)$/.test(label)))return;
    if(!isPerson(e)&&/^(?:Заряд|Прочность|Дозы|Количество|Здоровье|Целостность|Запас сил|Прочитано страниц|Страницы)$/.test(field)&&/[|\n]/.test(source)&&/(?:было|вчера|вместо|затем|сначала|позже|но теперь|неверно|сейчас|раньше|в прошлом|исправление)/i.test(source))return;
    if(!fieldOK(field,value))value=value.replace(/\.$/,'');
    if(!fieldOK(field,value))return;
    return record(field,value);
}
// Граница учитывает кавычки и вложенные скобки. Нераспознанное продолжение
// не отделяем от говорящего, даты, отрицания или условия.
function segments(text,k){
    if(/^(?:7|семь)\s+аспект/i.test(text)){
        const end=/(?:^|[\s;])7[.)]\s*[^()]{2,62}\(/i.exec(text);
        if(!end)return [text];
        let d=1,p=end.index+end[0].length;
        while(p<text.length&&d){if(text[p]==='(')d++;if(text[p]===')')d--;p++;}
        if(d||text.slice(p).match(/^\s*[;,]?\s*\d+[.)]/))return [text];
        const tail=text.slice(p).replace(/^[\s.;,|]+/,'');
        return [text.slice(0,p),...(tail?segments(tail,k):[])];
    }
    const parts=[],stack=[],pairs={'(':')','«':'»','"':'"','“':'”'};
    let start=0;
    const push=end=>{const t=text.slice(start,end).trim();if(t)parts.push(t);};
    for(let i=0;i<text.length;i++){
        const c=text[i];
        if(stack.length&&stack.at(-1)===c){stack.pop();continue;}
        if(Object.hasOwn(pairs,c)){stack.push(pairs[c]);continue;}
        if(stack.length)continue;
        if(')»”'.includes(c))return [];
        if(!'|;\n.,•'.includes(c))continue;
        const next=text.slice(i+1,i+151).trimStart();
        if(/^видимый(?:\s|:)/i.test(next)&&powers.test(k))continue;
        if(privateFields.test(k)&&/^(место|эффект|влияние|часов|до)\s*:/i.test(next))continue;
        if(c!== '|'&&c!=='\n'){
            const headed=title.test(next);
            if(!headed&&!(c!==','&&(localCue(next)||/^(?:думает|размышляет|надеется|собирается|планирует|намеревается|вспоминает)\s/i.test(next)||/^создан[аы]? (?:тени|тень|копи[ия])/i.test(next))))continue;
            if(c===','&&(!headed||powers.test(k)))continue;
        }
        push(i+(c==='.'?1:0));start=i+1;
    }
    if(stack.length)return [];
    push(text.length);
    return parts;
}
function readSource(st,e,k,raw,allowed){
    const text=raw.trim();
    if(!text)return [];
    if(protectedText.test(text)){
        // Ярлыки остаются на месте. Точные итоги по парам можно также внести в реестр.
        const rows=k==='Сексуальный опыт'&&/^(?:\s*\[\s*с\s+[^\[\]]+\]\s*[.,;|]?)+$/i.test(text)&&readLegacyRows(st,e,k,text);
        return [{rows:rows||null,keep:true}];
    }
    if(/^(?:по словам|со слов|вчера|прежде|раньше|когда-то|в прошлом|если |(?:день\s+\d+|\d{4}-\d\d-\d\d)\s*[:|]\s*\n)/i.test(text)&&/[|\n]/.test(text))return [{keep:true}];
    if(k==='Экипировка'&&suspect({k,text},text))return [{keep:true}];
    const parts=segments(text,k);
    if(!parts.length)return [{keep:true}];
    if(parts.length>1&&parts.some(part=>/^(?:раньше|вчера|прежде|возможно|затем|сначала|позже|вместо|больше не|уже не|теперь|до этого|в прошлом|на самом деле|передумал|оговорка|отмена|опровержение)(?:[а-яё]*[ :,.]|$)/i.test(part)))return [{keep:true}];
    if(parts.length>1&&/^(?:день\s+\d+|\d{4}-\d\d-\d\d)\s*(?:,?\s*\d{1,2}:\d{2})?\s*[:—-]?$/i.test(parts[0]))return [{keep:true}];
    const blocks=parts.map(part=>{
        const info=classify(e,k,part,allowed,text);
        if(info)return info;
        if(e.g!==items&&(powers.test(k)||privateFields.test(k))){
            const rows=readTyped(st,e,k,part);
            if(rows)return {rows};
        }
        return {keep:true};
    });
    // Не вырываем вторую фразу из пересказа, цитаты или условия.
    if(blocks.length>1&&(/^(?:по словам|со слов|говорят|если|вчера|раньше|возможно|слух|передумал|до этого|в прошлом|сообщил|сказал)/i.test(text)||/(?:^|[.;|]\s*)(?:но |однако |хотя |затем |вместо |уже не |опроверг|отменил|передумал)/i.test(text)))return [{keep:true}];
    if(blocks.length>1&&blocks.some(x=>x.keep)&&!powers.test(k)&&!text.includes('|')&&!retained.test(k)&&!text.includes('\n'))return [{keep:true}];
    return blocks;
}
const id=(i,k)=>JSON.stringify([i,k]);
const signature=st=>JSON.stringify([st.time,st.ents.map(e=>[e.n,e.g,e.p,e.tpl,e.cat,e.hwProfile,e.a,e.m,e.hwSheet,e.hwRetired,e.holder,e.locKey,e.posManual])]);
const templateRef=ref=>ref.key.startsWith('["tpl",');
const rejected='Нет однозначного переноса';
const protectedReason='Защищённое поле или особое правило';
function blocked(e,k,available){
    return !available.has(k)||e.m?.[k]?.rule||retired(e,k)||typeof e.a[k]!=='string';
}
function group(map,key,obj){
    if(!map.has(key))map.set(key,[]);
    map.get(key).push(obj);
}
function stored(st,e,b){
    if(b.keep)return false;
    if(b.rows)return b.rows.every(r=>represented(st,e,r));
    return !!b.field&&present(String(e.a[b.field]??''),b.value);
}
function checkPages(e,pending){
    const value=k=>e.a[k]?.trim?.()||pending.get(k)?.[0]?.value;
    const a=value('Страницы'),b=value('Прочитано страниц');
    return !hasData(a)||!hasData(b)||!!(amount(a,'Страницы')&&amount(b,'Прочитано страниц')&&+a>=+b);
}
function applyTexts(e,pending){
    const pages=checkPages(e,pending);
    for(const [k,requests] of pending){
        if(!pages&&/^(?:Страницы|Прочитано страниц)$/.test(k))continue;
        if(hasData(e.a[k]))continue;
        const values=[...new Set(requests.map(b=>b.value))];
        if(values.length>1&&(!list.test(k)||values.some(v=>/^(?:нет|ничего|пусто|отсутствуют)(?:[.! ]|$)/i.test(v))))continue;
        e.a[k]=values.join('\n');
    }
}
function applyRows(work,requests){
    for(const group of requests.values()){
        const first=group[0],merged={...first.r};
        let clash=false;
        for(const x of group){
            if(merged.kind==='pair'&&first.e!==x.e){
                if(merged.count!==x.r.count||first.e.n!==x.r.partner||x.e.n!==merged.partner)clash=true;
                continue;
            }
            if(conflicts(merged,x.r)){clash=true;break;}
            Object.assign(merged,x.r);
        }
        if(clash||group.some(x=>x.e.hwSheet?.seen?.includes(legacyMark(x.k,x.r))&&!represented(work,x.e,x.r)))continue;
        writeTyped(work,first.e,merged,first.k,legacyMark(first.k,merged));
    }
}
const rowNames=b=>b.rows?b.rows.map(r=>types[r.kind]+(r.name?' · '+r.name:'')):b.field?[b.field]:[];
function templateAllowed(api,x){
    return stock.test(x.k)&&!hasData(x.value)&&(!api.standard||api.standard(x.refs[0].key,x.k));
}
export function buildPlan(st,api,archive=[],rules=[],only='',options={}){
    const before=signature(st),schema=api.stamp?.();
    verifySheets(st);
    const backups=new Map(archive.filter(x=>x.id).map(x=>[x.id,x.k]));
    if(st.ents.some(e=>e.hwRetired?.some(x=>backups.get(x.id)!==x.k)))throw Error('Не хватает копии ранее удалённого поля. Автопереход остановлен.');
    const counts=new Map(),reports=[],skipped=[],pending=new Map(),typed=new Map();
    const work={time:st.time,ents:st.ents.map(e=>({...e,a:clone(e.a),m:clone(e.m),hwSheet:clone(e.hwSheet),hwRetired:clone(e.hwRetired)}))};
    const visible=new Map(),sources=new Map();
    for(const e of work.ents)counts.set(clean(e.n),(counts.get(clean(e.n))||0)+1);
    for(const [i,e] of work.ents.entries()){
        if(!eligible(e)||only&&only!==e.n)continue;
        if(counts.get(clean(e.n))!==1){skipped.push({who:e.n,k:'',why:'Совпадают имена карточек'});continue;}
        const available=new Set(fields(e,api).map(x=>x.name)),allowed=destinations(e,api,available);
        visible.set(i,available);
        const queue=new Map(),rawNames=new Set(),duplicates=new Set();
        for(const k of Object.keys(e.a)){
            if(rawNames.has(clean(k)))duplicates.add(clean(k));
            rawNames.add(clean(k));
        }
        for(const [k,v] of Object.entries(e.a)){
            if(privateAttribute(k)&&(api.generalOnly||!available.has(k)))continue;
            if(options.full&&isPerson(e)&&formerLife.test(k))continue;
            const old=legacy(e,k);
            if(!old&&!retained.test(k)&&k!=='Описание')continue;
            if(blocked(e,k,available)||duplicates.has(clean(k))){
                if(old)skipped.push({who:e.n,k,why:protectedReason});
                continue;
            }
            const blocks=readSource(work,e,k,v,allowed);
            // Если несколько строк претендуют на единственную текущую задачу,
            // не записываем часть источника до разбора всей группы во втором проходе.
            if((api.generalOnly||api.keepNotes)&&options.full&&old&&referenceFor(e,k)){
                const fieldsOnly=blocks.filter(b=>b.field);
                if(fieldsOnly.some(b=>hasData(e.a[b.field])&&!stored(work,e,b)||
                    !list.test(b.field)&&fieldsOnly.some(other=>other.field===b.field&&other.value!==b.value)))continue;
            }
            // Не удалять сложное описание по первому совпадению в первом предложении.
            if(options.full&&mental.test(k)&&blocks.some(b=>b.field&&/[.!?]\s+[А-ЯЁA-Z]/.test(b.value)))continue;
            if(options.full&&old&&blocks.some(b=>b.keep)&&!powers.test(k))continue;
            if(!old&&!blocks.some(b=>b.field))continue;
            const src={i,k,who:e.n,old,blocks};
            sources.set(id(i,k),src);
            for(const b of blocks){
                if(b.field)group(queue,b.field,b);
                for(const r of b.rows||[])group(typed,typedKey(e,r),{e,k,r});
            }
        }
        pending.set(i,queue);
    }
    for(const [i,queue] of pending)applyTexts(work.ents[i],queue);
    applyRows(work,typed);
    // Сверяем каждую часть с конечными данными, а не с набором предложений.
    const all=cleanupList(st,api,archive,only,true),remove=[],ready=new Set(),covered=new Set();
    const candidates=new Map(all.filter(x=>!x.restore&&!x.templateOnly).map(x=>[id(x.i,x.k),x]));
    const shared=new Map();
    for(const x of all){
        if(!x.templateOnly||x.restore||!templateAllowed(api,x))continue;
        const key=x.refs[0].key;
        if(!omitted(rules,key,x.k))shared.set(id(key,x.k),x);
    }
    for(const [key,src] of sources){
        const {i,k,who,blocks,old}=src,e=work.ents[i],prev=st.ents[i];
        const done=blocks.filter(b=>stored(work,e,b)),okPages=checkPages(e,pending.get(i))||!blocks.some(b=>/^(?:Страницы|Прочитано страниц)$/.test(b.field));
        const complete=done.length===blocks.length&&okPages;
        const existed=blocks.every(b=>stored(st,prev,b));
        if(existed&&okPages)covered.add(key);
        const row=candidates.get(key);
        const targets=done.flatMap(rowNames);
        if(complete&&old&&row){
            // Снятие общей строки затрагивает создание новых карточек. Существующие
            // карточки с неполным переносом сохраняют свои значения и метаданные.
            const refs=row.refs.filter(r=>!templateRef(r)||shared.has(id(r.key,k)));
            remove.push({...row,refs});ready.add(key);
        }else if(old){
            skipped.push({who,k,conflict:!!row&&!blocks.some(x=>x.keep),why:!row?protectedReason:blocks.some(x=>x.keep)?rejected:'Есть другое значение или ограничение'});
        }
        const added=blocks.filter(b=>!b.keep&&stored(work,e,b)&&!stored(st,prev,b)).flatMap(rowNames);
        if(added.length||ready.has(key))reports.push({who,k,targets:[...new Set(targets)],removed:ready.has(key),added:added.length});
    }
    for(const x of shared.values())remove.push(x);
    const plan=remove.length?planCleanup(work,remove,archive,rules):{archive,rules,apply:()=>[]};
    plan.apply(work);
    verifySheets(work);
    const changed=[],reported=new Set(reports.map(x=>x.who));
    let writes=0,rows=0;
    for(const [i] of visible){
        const a=work.ents[i],b=st.ents[i];
        const diff=Object.keys(a.a).filter(k=>a.a[k]!==b.a[k]);
        const sheet=JSON.stringify(a.hwSheet)!==JSON.stringify(b.hwSheet);
        const deleted=Object.keys(b.a).filter(k=>!(k in a.a));
        if(!diff.length&&!sheet&&!deleted.length)continue;
        // Вычисляемый тип предмета мог зависеть от строки, которая станет архивной.
        if(deleted.length&&a.g===items&&!a.hwProfile&&profile(a,api.category)!==profile(b,api.category))a.hwProfile=profile(b,api.category);
        writes+=diff.length;
        if(sheet){
            const originals=new Map(ownRows(b).map(r=>[r.id,JSON.stringify(r)]));
            const delta=ownRows(a).filter(r=>originals.get(r.id)!==JSON.stringify(r));
            rows+=delta.length;
            if(delta.length&&!reported.has(a.n))reports.push({who:a.n,k:'Реестр',targets:delta.map(r=>types[r.kind]),removed:false,added:delta.length});
        }
        changed.push({i,deleted});
    }
    const templates=plan.rules.filter(r=>!omitted(rules,r.key,r.k));
    const valid=next=>signature(next)===before&&schema===api.stamp?.();
    function apply(next){
        if(!valid(next))throw Error(stale);
        for(const {i,deleted} of changed){
            const src=work.ents[i],e=next.ents[i];
            for(const k of ['a','m','hwSheet','hwRetired','hwProfile'])if(src[k]!==undefined)e[k]=clone(src[k]);
            for(const k of deleted)if(next.chg?.[e.n])delete next.chg[e.n][k];
        }
        return changed.map(({i})=>work.ents[i].n);
    }
    return {checked:visible.size,changed:changed.length,removed:ready.size,writes,rows,templates,skipped,reports,archive:plan.archive,
        rules:plan.rules,apply,valid,covered,hasChanges:!!(changed.length||templates.length)};
}
// В отдельном старом окне нельзя считать предварительный план уже записанными данными.
export function auditRows(st,api,rows,archive,rules,only){
    let check;
    try{check=buildPlan(st,api,archive,rules,only);}
    catch{check={covered:new Set()};} // Даже при повреждении старого реестра оставляем доступ к возврату из архива.
    for(const x of rows)if(!x.restore&&!x.templateOnly&&legacy(st.ents[x.i],x.k)&&!check.covered.has(id(x.i,x.k)))x.blocked=true;
}
