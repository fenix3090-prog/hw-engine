// Постоянная часть Хроники. Никаких запросов к модели или обращений к открытому чату.
import { firstWord, clone } from './utils.js';
import { memoryKey, memoryEventKey, sceneScorer } from './memory-context.js';
import { ensureSecrets, SECRET_STATUSES } from './secrets.js';

export function ensureMemoryV2(st) {
    if (!st || typeof st !== 'object') return st;
    st.log = Array.isArray(st.log) ? st.log : [];
    st.sum = Array.isArray(st.sum) ? st.sum : [];
    st.days = Array.isArray(st.days) ? st.days : [];
    st.anchors = Array.isArray(st.anchors) ? st.anchors : [];
    st.lore = Array.isArray(st.lore) ? st.lore : [];
    return st;
}

export const sourceProps=e=>Number.isInteger(e?.chatIdx)&&e.chatIdx>=0 ? {
    chatIdx:e.chatIdx,
    ...(e.sourceHash?{sourceHash:String(e.sourceHash)}:{}),
    ...(e.userHash?{userHash:String(e.userHash)}:{}),
    ...(e.userHash&&Number.isInteger(e.userIdx)&&e.userIdx>=0?{userIdx:e.userIdx}:{}),
    ...(e.turnId?{turnId:String(e.turnId)}:{})
} : {};
export const audience=e=>Array.isArray(e?.who)?[...new Set(e.who.filter(n=>typeof n==='string'&&n.trim()))]:[];
export function addAnchor(st, entry, batch) {
    ensureMemoryV2(st);
    const txt = String(entry?.s || '').trim();
    if (!txt) return;
    const row={...sourceProps(entry),t:String(entry.t||(entry.originType==='history'?'':st.time)||''),s:txt,who:audience(entry),loc:String(entry.loc||''),
        ...(entry.id?{sourceId:entry.id}:{}),...(entry.originType?{originType:entry.originType}:{})};
    const signature=memoryEventKey(row);
    if(batch?batch.keys.has(signature):st.anchors.some(a=>memoryEventKey(a)===signature))return;
    if(batch)batch.keys.add(signature);
    st.anchors.push(row);
    return row;
}

export function addLoreFact(st, factObj) {
    ensureMemoryV2(st);
    const title = String(factObj?.title || factObj?.k || '').trim().slice(0, 80);
    const text = String(factObj?.text || factObj?.v || (typeof factObj === 'string' ? factObj : '')).trim();
    if (!text) return;
    const keys = Array.isArray(factObj?.keys)
        ? factObj.keys.map(x => String(x || '').trim()).filter(Boolean).slice(0, 8)
        : (title ? [title, firstWord(title)] : []);
    const exist = st.lore.find(x => title ? memoryKey(x.title) === memoryKey(title) : memoryKey(x.text) === memoryKey(text));
    if (exist) {
        exist.text = text;
        if (keys.length) exist.keys = [...new Set([...(exist.keys || []), ...keys])];
        if (factObj?.always !== undefined) exist.always = !!factObj.always;
    } else {
        const row={
            id: 'lr_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
            title: title || text.slice(0, 44),
            text,
            keys,
            always: !!factObj?.always,
        };
        st.lore.push(row);
        return row;
    }
    return exist;
}

const text=v=>typeof v==='string'?v.trim():'';
const usable=(v,limit)=>text(v).length<=limit&&!/^(?:[-–—.…]+|нет|неизвестно|null|undefined|n\/a|название|текст|тайна|имя)$/iu.test(text(v))?text(v):'';
const key=v=>memoryKey(v).replace(/ё/g,'е').replace(/[.!…]+$/u,'');
const details=(x,limit=8)=>Array.isArray(x)?x.slice(0,limit):x?[x]:[];
const unique=values=>[...new Map(values.filter(Boolean).map(v=>[key(v),v])).values()];
const append=(list,more)=>unique([...(list||[]),...more]);
const titleKey=v=>key(v).replace(/[«»"“”]/g,'');
const statuses=SECRET_STATUSES.map(x=>x.id);
export const sections=['anchors','lore','secrets'];
export const fieldLabels={anchors:'Якоря',lore:'Канон мира',secrets:'Тайны'};
const doubt=/(?:^|[^\p{L}])(?:слух\p{L}*|якобы|возможно|вероятно|кажется|предполож\p{L}*|подозре\p{L}*|считает|слышал\p{L}*|по словам|по версии|может быть|если|вдруг|хочет|планирует|собирается|отрица\p{L}*|опроверг\p{L}*|не подтвержд\p{L}*|неизвестно)(?!\p{L})|\?/iu;
const privateWords=/(?:^|[^\p{L}])(?:тайн\p{L}*|секрет\p{L}*|скрыва\p{L}*|никто не знает|улика|подозрен\p{L}*|загадка)(?!\p{L})/iu;
const milestone=/(?:^|[^\p{L}])(?:поклял(?:ся|ась|ись)|поклялась|(?:дал|дала|дали|принёс|принесла|принесли|нарушил[аи]?|сдержал[аи]?) (?:вечную |торжественную )?(?:клятву|присягу|обет|обещание)|(?:заключил[аи]?|подписал[аи]?|расторг\p{L}*) (?:мирный |вечный )?(?:союз|договор|мир|перемирие|пакт)|принял[аи]? присягу|вступил[аи]? в брак|навсегда лишил\p{L}*|объявил[аи]? войну|отр[её]к\p{L}* от престола)(?!\p{L})/iu;
const notDone=/(?:^|[^\p{L}])(?:не|никогда не|ни разу не|вспомнил\p{L}*|вспоминал\p{L}*|напомнил\p{L}*|рассказал\p{L}*|когда-то|вчера|прежде|раньше)(?!\p{L})/iu;
const namedFact=/^(?:канон(?: мира)?|факт мира|правило мира|закон мира|мироустройство)\s*[:—-]\s*(.+)$/iu;
const naturalFact=/^(?:столица [^,.!?]{2,62} (?:—|-|это|называется) |(?:официальная |основная )?валюта [^,.!?]{2,64} (?:—|-|это) |(?:на территории|во? )\s*[\p{Lu}][\p{L} -]{1,48} (?:по закону |законом )(?:запрещен[аоы]?|разрешен[аоы]?|установлен[аоы]?|запрещён|разрешён)|по закону [\p{L} -]{2,55} (?:запрещено|разрешено))/u;
const secretMark=/^(?:тайна|секрет)\s*[:—-]\s*(.+)$/iu;
const clueMark=/^улика\s*[«"]([^»"]+)[»"]\s*[:—-]\s*(.+)$/iu;
const directTitle=value=>{
    const m=value.match(/^([^:—\n]{3,76})\s*[:—]\s*(.{3,})$/u);
    return m?{title:m[1].trim(),body:m[2].trim()}:{title:value.slice(0,64).trim(),body:value};
};
// Расширенный разбор используется только при подборе с предпросмотром.
// В обычном ходе действуют прежние более строгие требования к автозаписи.
const locationFact=/^(?:(?:стар(?:ая|ый|ое)|главн(?:ая|ый|ое)|заброшенн(?:ая|ый|ое))\s+)?(?:лесопилка|пос[её]лок|город|штаб|база|дорога|трасса|гора|река|деревня|крепость|замок|убежище|лагерь|школа|поселение|станция|больница|остров|порт|завод|ферма|мост|столица|усадьба|тракт|храм|вход|выход|граница|цитадель|бункер|форт)(?!\p{L})[^.!?]{0,62} (?:находится|расположен[аоы]?|стоит|лежит|вед[её]т|проходит|раскинул(?:ся|ась|ось|ись)) (?:на|под|за|во?|от|ко?|между|через|около|у|рядом|вдоль|возле|недалеко) /iu;
const lawFact=/^(?:(?:на|во?|по|у) [\p{L}«»\d -]{2,68} (?:строго |всегда |принято |законом )?(?:запрещено|разрешено|запрещён|запрещены|принято|действу(?:ет|ют) (?:закон|правило|комендантский час|запрет)|расплачиваются|платят (?:только|монетами)|в ходу)|(?:по (?:правилам|обычаям|закону|уставу)|согласно (?:уставу|закону|правилам)) [\p{L}«» -]{2,60}[, ]|(?:магия|заражение|инфекция|вирус|укус|проклятие)(?: [\p{L}-]+){0,4} (?:переда[её]тся|действует только|не действует на|распространяется через|приводит к|всегда вызывает|неизбежно вызывает|смертелен)|(?:ходячие|мертвецы|зараж[её]нные|зомби|нежить|вампиры|оборотни|драконы|эльфы|гномы|мутанты|андроиды|призраки) (?:всегда |обычно |особенно |только )?(?:реагируют на|идут на (?:звук|шум)|не переносят|боятся|чувствуют|ориентируются по|уязвимы для|не умеют|невосприимчивы к|питаются))(?!\p{L})/iu;
const turningPoint=/(?:^|[^\p{L}])(?:спас(?:ла|ли)?|погиб(?:ла|ли)?|погибли|умер(?:ла|ли)?|пожертвовал[аи]? собой|эвакуировал(?:ись|ась|ся|[аи])?|предал[аи]?|обещал[аи]?|пообещал[аи]?|договорил(?:ись|ся|ась)|вступил[аи]? в (?:группу|отряд|гильдию|альянс)|присоединил(?:ся|ась|ись) к|потерял[аи]? (?:дом|базу|семью)|основал[аи]? (?:город|колонию|поселение|лагерь))(?!\p{L})/iu;
const concealed=/(?:^|[^\p{L}])(?:скрыл(?:а|и)? от|скрыва(?:л[аи]?|ет|ют) от|утаил[аи]?|держ(?:ал[аи]?|ит|ат) в (?:тайне|секрете)|никто не (?:знает|знал), что|(?:наш[её]л|нашл[аи]|обнаружил[аи]?) (?:новую |первую |важную )?улику|улика\s*[:—-]|загадка\s*[:—-])/iu;
const risky=v=>privateWords.test(v)||concealed.test(v)||/(?:^|[^\p{L}])(?:скрыл[аи]?|тайком|улик[ауи]|умолчал[аи]?|не рассказал[аи]?|втайне)(?!\p{L})/iu.test(v);
const uncertain=v=>doubt.test(v)||/^(?:[—–\-«"“„>]|говорят|ходят слухи)|(?:^|\s)(?:наверное|похоже|вроде|будто|будет|мог(?:ли|ла)? бы|сказал[аи]?|утверждал[аи]?|приснилось|предстоит|говорил[аи]?|может,|по слухам|по легенде|сегодня|сейчас)(?!\p{L})/iu.test(v);
function inferredLore(line,history){
    if(!line||line.length>440)return;
    const tagged=line.match(namedFact);
    if(!tagged&&!naturalFact.test(line[0].toLowerCase()+line.slice(1))&&
        !(history&&(locationFact.test(line)||lawFact.test(line))))return;
    if(history?risky(line)||uncertain(line):privateWords.test(line)||doubt.test(line))return;
    const {title,body}=directTitle(tagged?tagged[1]:line);
    return {title,text:body};
}
function hints(f){
    const words=(f.title+' '+f.text).match(/[\p{L}]{4,}/gu)||[];
    return unique(words.filter(w=>!/^(?:канон|мира|всегда|котор\p{L}*|будет|есть|этот|этом|через|только|когда|где|после|может|кажд\p{L}*)$/iu.test(w))).slice(0,5);
}
function fact(st,v,entry,originType){
    const body=usable(typeof v==='string'?v:v?.text||v?.v,900);
    const title=usable(v?.title||v?.k||body.slice(0,58),80);
    if(!title||!body||doubt.test(title+' '+body)||privateWords.test(title+' '+body))return;
    // Ни совпавший заголовок, ни другая формулировка ключей не разрешают перезапись.
    if(st.lore.some(x=>titleKey(x.title)===titleKey(title)||key(x.text)===key(body)))return;
    const keys=unique([...details(v?.keys).map(k=>usable(k,65)),...hints({title,text:body})]).slice(0,8);
    const row=addLoreFact(st,{title,text:body,keys});
    if(row){row.originType=originType; row.t=entry?.t||(originType==='history'?'':st.time)||'';}
}
function person(st,raw){
    const name=usable(raw,128);
    if(!name)return '';
    const people=(st.ents||[]).filter(e=>e?.p||['Characters','Спутники и творения'].includes(e?.g));
    const exact=people.filter(e=>key(e.n)===key(name));
    if(exact.length===1)return exact[0].n;
    if(/^(?:герой|игрок|\{\{user\}\})$/iu.test(name))return people.find(e=>e.p)?.n||'';
    const short=people.filter(e=>key(firstWord(e.n))===key(name));
    return short.length===1?short[0].n:'';
}
function recordSecret(st,v,entry,originType){
    const title=usable(v?.title,90);
    if(!title)return;
    const matches=st.secrets.filter(s=>titleKey(s.title)===titleKey(title));
    if(matches.length>1)return;
    const old=matches[0];
    const desc=usable(v.desc||v.text,800);
    const clues=details(v.clues??v.clue,6).map(c=>usable(c,380)).filter(Boolean);
    if(!old&&!desc&&!clues.length)return;
    if(!old&&desc&&st.secrets.some(s=>key(s.desc)===key(desc)))return;
    const names=xs=>unique(details(xs,16).map(n=>person(st,n)));
    const who=names(v.knowers),sp=names(v.suspects);
    const row=old||{id:'sc_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7),
        title,desc,status:'hidden',knowers:[],suspects:[],clues:[],originType,unassigned:true};
    // В старых ручных записях пустой список обозначал героя. У новых автоматических
    // записей без доказательств осведомлённости список действительно пуст.
    const hero=st.ents?.find(e=>e.p)?.n;
    const was=old?JSON.stringify(old):'';
    if(!row.desc&&desc)row.desc=desc;
    if(who.length&&!row.knowers?.length&&!row.unassigned&&hero)who.unshift(hero);
    row.knowers=append(row.knowers,who);
    if(row.knowers.length)delete row.unassigned;
    const known=new Set(row.knowers.map(key));
    row.suspects=append(row.suspects,sp).filter(n=>!known.has(key(n)));
    row.clues=append(row.clues,clues);
    const level=Math.max(0,statuses.indexOf(row.status),row.suspects.length||!row.desc&&row.clues.length?1:0,
        v.status==='revealed'&&who.length?2:v.status==='suspected'&&clues.length?1:0);
    row.status=statuses[level];
    if(!old||JSON.stringify(row)!==was){
        const date=entry?.t||(originType==='history'?'':st.time)||'';
        if(!row.t||originType!=='history'||row.t<date)row.t=date;
    }
    if(!old)st.secrets.push(row);
}

export function linkedAnchor(a,event){
    if(!a?.sourceId||!event?.id||a.sourceId!==event.id||key(a.s)!==key(event.s))return false;
    if(a.turnId&&event.turnId&&a.turnId!==event.turnId)return false;
    if(a.sourceHash&&event.sourceHash&&a.sourceHash!==event.sourceHash)return false;
    return !a.t||!event.t||a.t===event.t;
}
export function unlinkAnchor(st,event){
    st.anchors=(st.anchors||[]).filter(a=>!linkedAnchor(a,event));
}
export function removeByReference(list,refs,identify,numbered=false){
    // Индексы от исходного списка. Фрагмент, совпавший с несколькими строками,
    // не является поручением удалить их все.
    const remove=new Set();
    for(const ref of refs){
        if(numbered&&Number.isInteger(ref)){if(ref>=0&&ref<list.length)remove.add(ref);continue;}
        const value=memoryKey(text(ref));
        if(!value)continue;
        const exact=[],partial=[];
        list.forEach((v,i)=>{
            const match=memoryKey(identify(v));
            if(match===value||value===memoryKey(v.id))exact.push(i);
            else if(match.includes(value))partial.push(i);
        });
        const hits=exact.length?exact:partial;
        if(hits.length===1)remove.add(hits[0]);
    }
    return list.filter((_,i)=>!remove.has(i));
}
const linesForFacts=s=>text(s).split(/\r?\n|(?<=[.!?])\s+(?=[А-ЯЁA-Z])/u).map(x=>x.trim()).filter(Boolean);
const stable=v=>typeof v==='string'&&v.length>=5&&!doubt.test(v)&&!privateWords.test(v)&&!notDone.test(v)&&milestone.test(v);
const explicitSecret=v=>text(v?.desc||v?.text);
function privateCheck(st){
    // Набор не меняется в пределах одного подбора канона или якорей.
    const hidden=(st.secrets||[]).filter(s=>s.status!=='revealed').map(s=>key(s.desc)).filter(s=>s.length>=5);
    return body=>{
        if(!hidden.length)return false;
        const value=key(body);
        return hidden.some(secret=>value.includes(secret)||value.length>=12&&secret.includes(value));
    };
}
function fillLore(st,p,entry,origin,lines,evidence,privateText){
    const explicit=details(p?.lore_add,4);
    for(const v of explicit){
        const body=text(typeof v==='string'?v:v?.text||v?.v);
        if(body&&!privateText(body))fact(st,v,entry,origin);
    }
    for(const v of [...lines,...evidence]){
        const f=inferredLore(v,origin==='history');
        if(f&&!privateText(v))fact(st,f,entry,origin);
    }
}
// После перехода между томами ссылку на сообщение заменяет идентификатор записи архива.
const sourceId=e=>JSON.stringify([e.turnId||e.sourceId||e.id,e.sourceHash||'',e.userHash||'',e.t||'']);
export function recordChronicle(st,entry,p={},options={}){
    ensureMemoryV2(st);
    ensureSecrets(st);
    const enabled=options.settings||{};
    if(enabled.modLore===false&&enabled.modSecrets===false)return;
    const history=!!options.history;
    const section=options.section;
    const origin=history?'history':'auto';
    const log=text(entry?.s);
    const lines=linesForFacts(log);
    // В самом ответе рассказчика доверяем только явным пометкам и однозначным
    // формулировкам. Текст желания игрока сюда не попадает.
    const evidence=linesForFacts(options.narrative).filter(v=>v.length<=440);
    const supplied=details(p?.secrets?.set??p?.secrets??p?.secret_add,4).filter(x=>text(x?.title));
    if(enabled.modSecrets!==false){
        for(const v of supplied)recordSecret(st,v,entry,origin);
        for(const line of [...lines,...evidence]){
            const tagged=line.match(secretMark);
            if(tagged&&!doubt.test(line)){
                const {title,body}=directTitle(tagged[1]);
                if(!st.secrets.some(s=>key(s.desc)===key(body)))recordSecret(st,{title,desc:body},entry,origin);
            }
            if(history&&!tagged&&line.length<=440&&concealed.test(line)&&!uncertain(line)&&!/(?:^|\s)не (?:скрыл|утаил|скрыва|наш|обнаружил|держ)/iu.test(line)){
                const clue=/(?:^|[^\p{L}])улик[ауи](?!\p{L})/iu.test(line);
                const value=directTitle(line);
                if(clue&&line.length<=380)recordSecret(st,{title:value.title,clues:[line]},entry,origin);
                else recordSecret(st,{title:value.title,desc:line},entry,origin);
            }
            const clue=line.match(clueMark);
            if(clue)recordSecret(st,{title:clue[1],clues:[clue[2]]},entry,origin);
        }
    }
    if(enabled.modLore===false)return;
    const hidden=options.hidden||privateCheck(st);
    const privateText=value=>(history?risky(value):privateWords.test(value))||hidden(value)||
        supplied.some(s=>explicitSecret(s)&&key(value).includes(key(explicitSecret(s))));
    if(section!=='anchors')fillLore(st,p,entry,origin,lines,evidence,privateText);
    if(section==='lore')return;
    if(options.batch&&entry?.id&&options.batch.sources.has(sourceId(entry)))return;
    const requested=details(p?.anchor_add,2).map(x=>{
        const body=usable(typeof x==='string'?x:x?.text||x?.s,700);
        const who=Array.isArray(x?.who)?unique(x.who.slice(0,20).map(n=>person(st,n))):entry?.who||[];
        return {body,who};
    }).filter(x=>x.body&&!privateText(x.body)&&!doubt.test(x.body));
    const source=entry||{...sourceProps(options.source),t:st.time,loc:st.loc};
    // Пересчёт того же подтверждённого ответа иногда перефразирует итог.
    if(!history&&source.turnId&&st.anchors.some(a=>a.originType==='auto'&&
        a.turnId===source.turnId&&a.sourceHash===source.sourceHash&&a.userHash===source.userHash))return;
    const save=(value,kind,who=source.who)=>{
        if(!options.batch&&st.anchors.some(a=>linkedAnchor(a,{...source,s:value})))return;
        const row=addAnchor(st,{...source,s:value,who,originType:kind},options.batch);
        if(row&&options.batch&&source.id)options.batch.sources.add(sourceId(row));
    };
    if(requested.length){
        for(const x of requested)save(x.body,origin,x.who);
    }else if(entry?.pin&&log&&!privateText(log))save(log,origin);
    else if(history||!privateText(log)&&!secretMark.test(log)&&!clueMark.test(log)){
        if(log&&entry.imp>=4&&(!history||!privateText(log)&&!doubt.test(log)))save(log,origin);
        else {
            const valid=history?v=>v.length<=440&&(milestone.test(v)||turningPoint.test(v))&&
                !privateText(v)&&!uncertain(v)&&!notDone.test(v):stable;
            const oath=lines.find(valid)||evidence.find(valid);
            if(oath&&!privateText(oath))save(oath,origin);
        }
    }
}

// Черновик формируется на копиях только трёх списков, а не всего мира или переписки.
export function historyProposals(state,archive,active,section,sources){
    if(!sections.includes(section))return [];
    const st={...state};
    for(const k of sections)st[k]=clone(state[k]||[]);
    const rows=sources||[...(state.log||[]),...(archive||[])],seen=new Set();
    const settings={modLore:section!=='secrets',modSecrets:section==='secrets'};
    const batch=section==='anchors'?{
        keys:new Set(st.anchors.map(a=>memoryEventKey(a))),
        sources:new Set(st.anchors.filter(a=>a.sourceId||a.turnId).map(sourceId))
    }:null;
    const hidden=privateCheck(st);
    for(const row of rows){
        if(!text(row?.s)&&!text(row?.evidence)||!active(row))continue;
        const signature=JSON.stringify([row.id,row.chatIdx,row.sourceHash,memoryKey(row.s),row.t,!!row.pin,row.imp]);
        if(seen.has(signature))continue;
        seen.add(signature);
        const src=/^\s*(?:игрок|user)\s*:/iu.test(row.s)?{...row,s:''}:row;
        recordChronicle(st,src,{}, {history:true,settings,section,batch,hidden,narrative:src.evidence});
    }
    const changes=[];
    st[section].forEach((row,i)=>{
        const old=state[section]?.[i];
        if(!old||JSON.stringify(row)!==JSON.stringify(old))changes.push({row,index:old?i:-1});
    });
    return changes;
}
export function chronicleGuide(s,lines=false){
    const out=[];
    if(s.modLore!==false)out.push(lines?
        'Важное событие — IMPACT|4 (перелом или клятва — 5). Отдельно по необходимости ANCHOR|событие либо LORE|название|закон мира.':
        'Хроника по факту. log_imp 4–5 закрепит итог, для точной формулировки вместо итога дай "anchor_add":[{"text":"событие","who":[]}]. Новые устойчивые законы, география, обычаи → "lore_add":[{"title":"название","text":"факт","keys":[]}]. Без слухов, планов и секретов.');
    if(s.modSecrets!==false)out.push((lines?
        'SECRET|точное название|компактный JSON {"desc":"суть","knowers":[],"suspects":[],"clues":[],"status":"hidden"}':
        'Тайна или улика → "secrets":{"set":[{"title":"название","desc":"суть","knowers":[],"suspects":[],"clues":[],"status":"hidden"}]}. Статусы hidden, suspected, revealed.')+
        ' Только новое. Повтори точное название. Если есть лишь улика, оставь desc пустым. Имена только по доказательствам. Присутствие не равно знанию. Суть тайны не дублируй в общем итоге.');
    return out.join('\n');
}
export function chronicleHints(st,s,scene){
    const score=sceneScorer(scene);
    function select(list){
        return (list||[]).map((x,i)=>({x,i,n:score([x.title,...(x.keys||x.clues||[])].join(' '))}))
            .filter(r=>r.n>0).sort((a,b)=>b.n-a.n||b.i-a.i).slice(0,4)
            .map(({x})=>text(x.title).slice(0,90)).filter(Boolean);
    }
    const facts=s.modLore===false?[]:select(st.lore);
    const secrets=s.modSecrets===false?[]:select(st.secrets);
    return [facts.length?'\nУже в каноне (не повторяй) '+JSON.stringify(facts):'',
        secrets.length?'\nНазвания существующих тайн '+JSON.stringify(secrets):''].join('');
}

// Другие фразы можно отметить вручную или передать для ранжирования.
// В память переносится только проверенная исходная строка.
export function historyQuotes(state,section,sources,changes){
    const choices=[];
    const known=[...(state[section]||[]),...changes.map(x=>x.row)];
    const seen=new Set(),titles=new Set();
    for(const row of known){
        for(const v of [row.s,row.text,row.desc,...(row.clues||[])])if(v)seen.add(key(v));
        if(row.title)titles.add(titleKey(row.title));
    }
    const hidden=privateCheck(state);

    for(const source of [...sources].reverse()){
        for(const v of [...linesForFacts(source.evidence),...linesForFacts(source.s)]){
            if(v.length<10||v.length>440||!usable(v,440)||/^(?:[-–—«"“„[{]|[А-ЯЁA-Z]{2,}\|)|\{\{|\}\}|\?$/u.test(v))continue;
            const value=key(v);
            if(seen.has(value))continue;
            seen.add(value);
            if(section!=='secrets'&&(risky(v)||uncertain(v)||hidden(v)))continue;
            if(section==='lore'&&namedFact.test(v)||section==='secrets'&&(secretMark.test(v)||clueMark.test(v)))continue;
            const title=v.slice(0,section==='lore'?80:90).trim();
            if(section!=='anchors'&&titles.has(titleKey(title)))continue;
            choices.push({source,title,value:v,id:choices.length+1,search:key([v,source.t,source.loc,...audience(source)].join(' '))});
        }
    }
    return choices;
}
export function selectedQuotes(section,choices){
    const st={secrets:[],anchors:[],lore:[]};
    const titles=new Set();
    for(const {source,title,value} of choices){
        if(section==='anchors')addAnchor(st,{...source,s:value,originType:'history'});
        else{
            // Два длинных предложения с одинаковым началом могут попасть в одну выборку.
            let name=title;
            for(let i=2;titles.has(titleKey(name));i++)name=title.slice(0,70)+' · '+i;
            titles.add(titleKey(name));
            if(section==='lore')fact(st,{title:name,text:value},source,'history');
            else if(section==='secrets')recordSecret(st,{title:name,desc:value},source,'history');
        }
    }
    return (st[section]||[]).map(row=>({row,index:-1}));
}
