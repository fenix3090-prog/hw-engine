import {shortWhen,requestedDay,calendarDay} from './chronology.js';
// История мира хранится в метаданных чата один раз. Снимки содержат только ID вершины.
// Узлы альтернативных ответов не удаляются, запрос идёт по цепочке активного снимка.
import {hashArchiveText,messageHash,createArchiveSourceResolver} from './archive-v3.js';
import {memoryKey,sceneScorer} from './memory-context.js';
import {clamp,firstWord,estimateTokens} from './utils.js';
import {sceneMemoryQuery,sameSceneLocation,ensureEntityIds} from './entity-memory.js';
import {fieldValue,isModernSnapshot,replaced} from './current-format.js';
import {retired} from './retire-fields.js';

export const playDefaults = Object.freeze({agency:'slow',auto:true, compact:false, strict:false,life:true,tailBudget:'normal',smartBudget:true,packHistory:true,leanTracker:true,omissionReview:false,fastChat:true,leanContext:true,trackerBudget:"6500",economy:true,news:true,worldBudget:'90', pace:'normal', director:'low',
    booksMode:'auto', booksAuto:true, books:[], excludeBooks:[], globalBooks:false, intent:'local', repeats:true, rules:true});
export function preferences(md){
    const o={...playDefaults,...md?.hw_play};
    for(const k of ['books','excludeBooks'])o[k]=Array.isArray(o[k])?o[k].filter(x=>typeof x==='string'):[];
    return o;
}
const txt=(s,n=240)=>typeof s==='string' ? s.replace(/\s+/g,' ').trim().slice(0,n) : '';
const short=v=>{ const x=String(v??'').trim();return x.length>420?x.slice(0,200)+' […] '+x.slice(-180):x; };
const list=v=>Array.isArray(v)?v:[];
export const types={change:'Изменение',belief:'Мнение',emotion:'Переживание',promise:'Обещание',goal:'План',rumor:'Слух',
    bond:'Отношение',place:'Место',item:'Предмет',voice:'Манера речи',trade:'Сделка',event:'Событие',known:'Узнал'};
const kinds=Object.keys(types).filter(k=>!['known','change','event'].includes(k));
const sources=['видел','слышал','пересказ','догадка','обман','изменено','забыл'];
const axes=['доверие','уважение','привязанность','страх','благодарность','подозрение','обида','долг'];
const keyOf=r=>JSON.stringify([r.kind,r.whoId||r.who,r.targetId||r.target||'',memoryKey(r.topic)]);
export function resolvePerson(st,name) {
    const people=st.ents.filter(e=>['Characters','Спутники и творения'].includes(e.g));
    const key=memoryKey(name);
    if(!key)return '';
    const exact=people.filter(e=>memoryKey(e.n)===key);
    if(exact.length)return exact.length===1?exact[0].n:'';
    const pool=people.filter(e=>memoryKey(firstWord(e.n))===key);
    return pool.length===1 ? pool[0].n : '';
}
const textOff=(e,k,modern)=>!!e?.m?.[k]?.hidden||retired(e,k)||modern&&replaced(e,k);
const valueFields=(e,{modern,readCard})=>{
    const card=readCard?.(e)||e;
    const attrs=Object.fromEntries(Object.keys(card.a||{}).filter(k=>!textOff(card,k,modern))
        .map(k=>[k,fieldValue(card,k,{modern})]).filter(([,v])=>v!=null));
    return {...attrs,...Object.fromEntries(['holder','locKey','qStatus','qDue'].filter(k=>e[k]!=null).map(k=>[k,e[k]]))};
};
function deltaRows(prev,st,options){
    const {modern}=options;
    const out=[],old=new Map(list(prev.ents).map(e=>[e.hwId,e]));
    for(const e of list(st.ents)){
        const key={who:e.n,whoId:e.hwId};
        const last=old.get(e.hwId);
        if(!last){out.push({...key,kind:'change',topic:'Карточка',text:'Создана'});continue;}
        old.delete(e.hwId);
        if(last.n!==e.n)out.push({...key,kind:'change',topic:'Название',old:short(last.n),text:short(e.n)});
        if(last.g!==e.g)out.push({...key,kind:'change',topic:'Группа',old:short(last.g),text:short(e.g)});
        const a=valueFields(last,options), b=valueFields(e,options);
        for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
            if(textOff(last,k,modern)||textOff(e,k,modern))continue;
            if(String(a[k]??'')===String(b[k]??''))continue;
            out.push({...key,kind:'change',topic:k,old:short(a[k]),text:short(b[k])||'∅'});
        }
        for(const x of list(e.knows))if(!list(last.knows).includes(x))out.push({...key,kind:'known',topic:'Знание',text:x});
    }
    for(const e of old.values())out.push({kind:'change',who:e.n,whoId:e.hwId,topic:'Карточка',text:'Удалена'});
    if(st.loc!==prev.loc){
        const hero=list(st.ents).find(e=>e.p)||list(prev.ents).find(e=>e.p);
        out.push({kind:'change',who:hero?.n||'Герой',...(hero?.hwId?{whoId:hero.hwId}:{}),topic:'Место',old:prev.loc,text:st.loc});
    }
    return out;
}
function entityIdFor(st,name,groups){
    if(!name)return '';
    const matches=list(st.ents).filter(e=>memoryKey(e.n)===memoryKey(name)&&(!groups||groups.includes(e.g)));
    return matches.length===1?matches[0].hwId||'':'';
}
function parseInsight(x,st,proof) {
    if(!kinds.includes(x?.kind))return null;
    const kind=x.kind, text=txt(x.text), quote=txt(x.quote,140), topic=txt(x.topic,75)||text.slice(0,75);
    if(!text || quote.length<4 || !proof.includes(memoryKey(quote)))return null;
    const who=['place','item','trade'].includes(kind)?txt(x.who,100)||st.loc:resolvePerson(st,x.who);
    if(!who)return null;
    const target=resolvePerson(st,x.target)||txt(x.target,80);
    const groups=kind==='item'?['Предметы']:kind==='place'?['Локации']:kind==='trade'?null:['Characters','Спутники и творения'];
    const whoId=entityIdFor(st,who,groups),targetId=entityIdFor(st,target);
    const r={kind,who,text,topic,quote,...(whoId?{whoId}:{})};
    if(target)r.target=target;
    if(targetId)r.targetId=targetId;
    if(['belief','rumor'].includes(kind)){
        r.source=sources.includes(x.source)?x.source:'догадка';
        r.confidence=Number.isFinite(x.confidence)?clamp(x.confidence,0,100):50;
        if(r.source==='забыл')r.closed=true;
    }
    if(['promise','goal'].includes(kind)) {
        if(x.done===true)r.closed=true;
        if(/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(x.due))r.due=x.due;
        r.priority=clamp(Number(x.priority)||3,1,5);
    }
    if(kind==='bond'){
        if(!axes.includes(topic) || !resolvePerson(st,x.target) || !Number.isFinite(x.delta) || !x.delta)return null;
        r.delta=clamp(Math.round(x.delta),-25,25);
    }
    if(kind==='trade' && x.market) {
        const {stock,capacity,price,restock,unit}=x.market;
        if([stock,capacity,price,restock].every(v=>Number.isFinite(v)&&v>=0&&v<1e8) && capacity>0 && stock<=capacity && price>0)
            r.market={stock,capacity,price,restock,unit:txt(unit,20)};
    }
    if(kind==='rumor'&&x.public===true&&!/не (?:объяв|говор|расска|сообщ|зна|разнес)|не при всех|втайне|секрет|ш[её]пот/i.test(quote)&&/публичн|при всех|весь город|по городу|при народе|на площади|всем извест|все знают|по деревне|толп|на весь|люди говорят|вслух при|разнесл|объяви|ходят слухи/i.test(quote))r.public=true;
    if(r.market)for(const prop of ['cash','demand']){
        const v=x.market[prop];if(Number.isFinite(v)&&v>=0&&v<1e8)r.market[prop]=v;
    }
    if(kind==='emotion') r.strength=clamp(Number(x.strength)||50,1,100);
    if(txt(x.trigger))r.trigger=txt(x.trigger,70);
    if(txt(x.reason))r.reason=txt(x.reason,140);
    return r;
}

export function prepareNode(prev,st,patch,ctx,idx,userIdx,entry,issues=[],{modern=isModernSnapshot(st),readCard}={}) {
    modern ||= isModernSnapshot(st);
    ensureEntityIds(prev);ensureEntityIds(st);
    const msg=ctx.chat[idx], user=userIdx>=0?ctx.chat[userIdx]:null;
    const proof=memoryKey([user?.mes,msg?.mes].join(' '));
    const rows=deltaRows(prev,st,{modern,readCard});
    const seen=new Set();
    for(const x of list(patch.insights).slice(0,12)){
        const r=parseInsight(x,st,proof);
        if(!r || seen.has(keyOf(r)))continue;
        seen.add(keyOf(r));rows.push(r);
    }
    const who=list(entry?.who),witnessIds=who.map(n=>entityIdFor(st,n,['Characters','Спутники и творения'])).filter(Boolean);
    const node={prev:prev.hwHead||'',idx,hash:messageHash(msg),t:st.time,loc:st.loc||'',s:txt(entry?.s||patch.log,600),
        who,rows,...(witnessIds.length?{witnessIds}:{}),...(msg?.extra?.hw_turn_id?{turnId:msg.extra.hw_turn_id}:{})};
    if(user) Object.assign(node,{userIdx,userHash:messageHash(user)});
    if(issues.length)node.issues=issues.slice(0,8);
    if(!rows.length && !issues.length && !node.s)return null;
    return node;
}
export function commitNode(md,st,node){
    if(!node)return;
    const log=md.hw_story??={version:1,nodes:{}};
    if(log.version!==1 || !log.nodes || typeof log.nodes!=='object' || Array.isArray(log.nodes))throw Error('Неизвестный формат истории. Исходные данные сохранены.');
    const id='n'+hashArchiveText(JSON.stringify(node));
    log.nodes[id]=node;
    st.hwHead=id;
}
export function lineage(md,st,chat) {
    const nodes=md?.hw_story?.nodes;
    const valid=[],invalid=[],visited=new Set();
    let id=st.hwHead;
    const resolve=createArchiveSourceResolver(chat,st);
    while(id && !visited.has(id)){
        visited.add(id);
        const n=nodes?.[id];
        if(!n || !Array.isArray(n.rows)){invalid.push({id,broken:true});break;}
        const at=n.detached?null:resolve({chatIdx:n.idx,sourceHash:n.hash,userHash:n.userHash,userIdx:n.userIdx,turnId:n.turnId});
        (n.detached||at!==null?valid:invalid).push({id,n,index:at});
        id=n.prev;
    }
    if(id && nodes?.[id]?.rows)invalid.push({id,broken:true});
    return {valid,invalid};
}
export function detachStory(md,st,chat,vol) {
    const {valid,invalid}=lineage(md,st,chat);
    if(invalid.some(x=>x.broken))throw Error('Неполная цепочка истории. Перенос прерван.');
    const nodes={};
    let prev='';
    for(const {id,n} of valid.reverse()){
        const {idx,userHash,hash,userIdx,turnId,...data}=n;
        nodes[id]={...data,prev,detached:true,volume:n.volume||vol,original:n.original??idx};
        prev=id;
    }
    if(prev)st.hwHead=prev;else delete st.hwHead;
    if(Array.isArray(st.hwMuted))st.hwMuted=st.hwMuted.filter(k=>nodes[k.split('.')[0]]);
    return {version:1,nodes};
}
export function validateStory(log,head){
    if(!log && !head)return;
    if(log?.version!==1||!log.nodes||Array.isArray(log.nodes))throw Error('Неверный формат истории');
    const seen=new Set();
    while(head){
        const n=log.nodes[head];
        if(seen.has(head)||!/^n[a-z0-9_]+$/.test(head)||!n?.detached||!Array.isArray(n.rows)||n.rows.some(r=>!r||!Object.hasOwn(types,r.kind)||typeof r.text!=='string'))throw Error('Повреждена история тома');
        seen.add(head);head=n.prev;
    }
}

export function viewStory(md,st,chat) {
    const {valid,invalid}=lineage(md,st,chat);
    const latest=new Map(),bonds=new Map(),rejected=new Set(),confirmed=new Set(),hidden=new Set(list(st.hwMuted));
    const rows=[],alerts=[],learned=new Map(),forgotten=new Set();
    const ref=(r,text)=>JSON.stringify([r.whoId||r.who,text]);
    for(const {id,n} of invalid){
        alerts.push(n?'Изменён источник #'+n.idx+'. Его записи исключены.':'Обрыв истории '+id);
        for(const r of list(n?.rows)) if(r.kind==='known')rejected.add(ref(r,r.text));
    }
    for(const {id,n,index} of valid){
        for(let i=n.rows.length-1;i>=0;i--){
            const r=n.rows[i], key=keyOf(r), rid=id+'.'+i;
            if(r.kind==='belief' && r.source==='забыл' && !hidden.has(rid))forgotten.add(ref(r,r.text));
            if(r.kind==='known'){
                const idFact=ref(r,r.text);
                (hidden.has(rid)?rejected:confirmed).add(idFact);
                if(!hidden.has(rid)&&!forgotten.has(idFact)&&calendarDay(n.t)!=null)learned.set(idFact,n.t);
            }
            if(hidden.has(rid))continue;
            const historic=latest.has(key) && !['emotion','trade','known','bond'].includes(r.kind);
            const row={...r,id:rid,node:id,t:n.t,idx:index??n.idx,volume:n.volume,loc:n.loc,cause:r.reason||n.s,historic,witnesses:list(n.who)};
            if(!historic && !latest.has(key))latest.set(key,row);
            if(r.kind==='bond')bonds.set(key,(bonds.get(key)||0)+r.delta);
            rows.push(row);
        }
    }
    for(const [key,amount] of bonds) latest.get(key).total=clamp(amount,-100,100);
    for(const k of confirmed)rejected.delete(k);
    for(const r of latest.values())if(r.kind==='belief' && r.source==='забыл')rejected.add(ref(r,r.text));
    const names=list(st.ents).map(e=>memoryKey(e.n));
    const legacy=e=>names.filter(n=>n===memoryKey(e.n)).length<=1&&!String(e.hwId||'').startsWith('ent_n_');
    const fact=(e,x)=>JSON.stringify([e.hwId||e.n,x]),oldFact=(e,x)=>JSON.stringify([e.n,x]);
    const accepted=(e,x)=>!rejected.has(fact(e,x))&&(confirmed.has(fact(e,x))||!legacy(e)||!rejected.has(oldFact(e,x)));
    const learnedAt=(e,x)=>accepted(e,x)?learned.get(fact(e,x))||(legacy(e)?learned.get(oldFact(e,x)):undefined):undefined;
    return {valid,invalid,rows,alerts,latest,accepted,hidden,learnedAt,entities:list(st.ents)};
}
export function describe(r) {
    const prefix=types[r.kind]+' · '+r.who+(r.target?' → '+r.target:'');
    const detail=r.topic && !r.text.startsWith(r.topic)?' · '+r.topic:'';
    const extra=[r.source,r.confidence!=null?r.confidence+'%':'',r.strength&&'сила '+r.strength,r.closed?'закрыто':r.due,
        r.delta && 'Δ '+r.delta+(r.total!=null?' (сумма '+r.total+')':'')].filter(Boolean).join(', ');
    return prefix+detail+(extra?' ('+extra+')':'')+' — '+(r.old?r.old+' → ':'')+r.text;
}
const personal=new Set(['belief','voice','emotion','rumor','bond','goal']);
export function storyPrompt(view,st,query,level,full,focusDate=requestedDay(query,st.time)) {
    const score=sceneScorer(query),localScore=sceneScorer(sceneMemoryQuery(st,query)),modern=isModernSnapshot(st);
    const here=new Set([...list(st.here),...full.filter(e=>e.p).map(e=>e.n)].map(memoryKey));
    const cards=new Map(list(st.ents).map(e=>[memoryKey(e.n),e]));
    const cardsById=new Map(list(st.ents).filter(e=>e.hwId).map(e=>[e.hwId,e]));
    const past=focusDate!=null||/раньше|было|вспом|помни|прежн|истори|почему|обещ|тогда|куда дел|как менял/i.test(query);
    const rows=[];
    for(const raw of view.rows){
        const ownerCard=raw.whoId?cardsById.get(raw.whoId):cards.get(memoryKey(raw.who));
        const targetCard=raw.targetId?cardsById.get(raw.targetId):cards.get(memoryKey(raw.target));
        const r={...raw,...(ownerCard?{who:ownerCard.n}:{}),...(targetCard?{target:targetCard.n}:{})};
        if(r.kind==='known' || (r.closed && !past) || (r.historic && (!past || ['belief','promise','goal','rumor'].includes(r.kind))))continue;
        const owner=memoryKey(r.who),ownerHere=(!r.whoId||!!ownerCard)&&here.has(owner);
        const nearby=ownerHere||(!r.targetId||!!targetCard)&&here.has(memoryKey(r.target));
        if((personal.has(r.kind)||r.kind==='promise')&&!ownerHere&&r.public!==true)continue;
        if(r.kind==='change'&&(ownerCard&&textOff(ownerCard,r.topic,modern)
            ||modern&&!ownerCard&&['Characters','Спутники и творения','Предметы'].some(g=>replaced({g},r.topic))))continue;
        if(r.kind==='change'&&['Characters','Спутники и творения'].includes(ownerCard?.g)&&!ownerHere)continue;
        if(r.kind==='bond' && r.total==null) continue;
        const now=r.due && r.due<=st.time && !r.historic;
        const atPlace=sameSceneLocation(r.loc,st.loc)||sameSceneLocation(r.who,st.loc);
        const due=r.kind==='promise'||r.kind==='goal';
        if(r.kind==='change' && !past) continue;
        const terms=[r.who,r.target,r.topic,r.text,r.trigger,past?r.old:''].join(' ');
        const hit=score(terms),localHit=atPlace||nearby?localScore(terms):hit;
        const sameDay=focusDate!=null&&calendarDay(r.t)===focusDate;
        if(!hit && !now && !(sameDay&&r.kind==='change') && !(nearby && r.kind!=='change') && !(atPlace && ['place','item','trade'].includes(r.kind)))continue;
        const rank=(sameDay?18:0)+hit*4+Math.max(0,localHit-hit)*2+(now?15:0)+(nearby?5:0)+(due?r.priority||3:0)+(r.trigger&&score(r.trigger)?10:0)
            +(r.strength||0)/30+(r.kind==='voice'?3:0)-(r.historic?4:0);
        rows.push({r,rank});
    }
    if(!rows.length)return '';
    const lines=['[История. Изменения датированы, текущее состояние смотри в карточках. Мнения и слухи субъективны и доступны только носителю. Срок не означает выполнения.]'];
    let budget=[1250,900,570,370][level];
    for(const {r} of rows.sort((a,b)=>b.rank-a.rank)){
        const line='• '+(r.t||'')+' ['+shortWhen(st.time,r.t,r.text+' '+(r.cause||''))+']'+(r.historic?' (прежде)':'')+' '+describe(r)+(past&&r.cause&&r.cause!==r.text&&(r.public||r.witnesses?.some(n=>memoryKey(n)===memoryKey(r.who)))?' · '+r.cause.slice(0,95):'');
        const cost=estimateTokens(line);
        if(cost>budget)continue;
        lines.push(line); budget-=cost;
        if(lines.length>10||budget<18)break;
    }
    return lines.length>1?lines.join('\n'):'';
}
export const trackerGuide=[
    'Если есть новые сведения, добавь до 4 кратких insights:[{kind,who,topic,text,quote}] с дословной quote 4–100 знаков из хода. Не додумывай. who = носитель, target = участник. При обновлении сохрани topic и имена.',
    'kind: goal (план), promise (обещание), для них due "ГГГГ-ММ-ДД ЧЧ:ММ", priority 1..5, done:true при исполнении. emotion: strength 1..100, trigger. voice: речь. bond: topic доверие/уважение/привязанность/страх/благодарность/подозрение/обида/долг, delta ±1..25, reason.',
    'belief и rumor: source видел/слышал/пересказ/догадка/обман/изменено/забыл, confidence 0..100. Не дублируй в npc_knows. rumor public:true только при цитате о публичной огласке. Не передавай тайны отсутствующим.',
    'place/item/trade: who = место/вещь/рынок. trade: topic = товар, target = торговец, market:{stock,capacity,price,restock,unit,cash,demand} (остаток, максимум, цена, производство в сутки, валюта, бюджет NPC, суточный спрос). Только известные числа, два последних необязательны.'
].join('\n');

// Активная ветка уже упорядочена от нового хода к старому. Копии журнала в чате нет.
export function journeys(view){
    const places=new Map();
    const ents=list(view?.entities);
    const cards=new Map(ents.map(e=>[memoryKey(e.n),e]));
    const cardsById=new Map(ents.filter(e=>e?.hwId).map(e=>[e.hwId,e]));
    for(const raw of list(view?.rows)){
        const ownerCard=raw.whoId?cardsById.get(raw.whoId):cards.get(memoryKey(raw.who));
        const targetCard=raw.targetId?cardsById.get(raw.targetId):cards.get(memoryKey(raw.target));
        const r={...raw,...(ownerCard?{who:ownerCard.n}:{}),...(targetCard?{target:targetCard.n}:{})};
        if(r.kind!=='change'||r.topic!=='Место'||!r.text)continue;
        const name=String(r.text).trim(),key=name.toLowerCase().replace(/ё/g,'е');
        if(!key)continue;
        if(!places.has(key))places.set(key,{name,last:r.t,visits:0});
        const point=places.get(key);
        point.visits++;point.first=r.t;
    }
    return [...places.values()];
}

