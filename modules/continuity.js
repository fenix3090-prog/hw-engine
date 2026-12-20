import {shortWhen,calendarDay} from './chronology.js';
import {locateSite,localNodes} from './geography.js';
// Сведения о завершённых разговорах. Ничего не отправляем от лица игрока.
import {firstWord,hasName,estimateTokens} from './utils.js';
import {memoryKey,sceneScorer} from './memory-context.js';
import {activeArchiveEntry,createArchiveSourceResolver} from './archive-v3.js';
import {isModernSnapshot,replaced,fieldValue} from './current-format.js';
import {retired} from './retire-fields.js';

const dialogue=/познаком|представил(?:ся|ась|ись)|договорил|согласил|обсудил|разговаривал|беседовал|поприветствовал|поздоровал|подтвердил|обещал|ответил|признал|рассказал|объяснил|поправил|узнал[аи]? (?:от|что)|видел[аи]?|увидел[аи]?|заметил[аи]?|помог(?:ла|ли)?|передал[аи]?|отдал[аи]?|подарил[аи]?|поцеловал[аи]?|обнял[аи]?|ударил[аи]?|ранил[аи]?|вылечил[аи]?|исцелил[аи]?/i;
const correction=/уже зна|уже знаком|уже говор|поправил|уточнил|напомнил|подтвердил|исправил|передумал|оказывается|на самом деле/i;
const cardMemoryFields=['Знания и источники','Значимые события','Обязательства','Причины доверия','Причины недоверия','Связи с другими'];
function cardMemoryItems(e,modern,score){
    const out=[];
    for(const k of cardMemoryFields){
        if(e.m?.[k]?.hidden||retired(e,k)||(modern&&replaced(e,k)))continue;
        const val=fieldValue(e,k,{modern});
        if(typeof val!=='string'||!val.trim())continue;
        const chunks=val.split(/\n+/).map(s=>s.trim()).filter(s=>s.length>=6&&!/^(?:нет|пусто|неизвестно|—|-)\.?$/i.test(s));
        for(let i=0;i<chunks.length;i++){
            const text=chunks[i];
            const bonus=(k==='Знания и источники'||k==='Значимые события'||k==='Обязательства'?3:1)+(i===chunks.length-1?1:0);
            out.push({k,text,rank:score(text)*4+bonus});
        }
    }
    return out.sort((a,b)=>b.rank-a.rank);
}
function exchange(text){
    return dialogue.test(text)&&!/(?:не |хочет |ещё предстоит |собирается |может быть |слышал о |не успел )(?=познаком|представ|договор|обсуд|разгов|встрет|соглас|рассказ|обещ|ответ)/i.test(text);
}
export function continuity(st,view,chat,query,archive,active=activeArchiveEntry){
    const score=sceneScorer(query);
    const when=(r,body=r?.s)=>' ['+shortWhen(st.time,r?.t,body)+']';
    const here=new Set(st.here||[]),modern=isModernSnapshot(st);
    const relevant=st.ents.filter(e=>!e.p && (e.g==='Characters'||e.g==='Спутники и творения') &&
        (here.has(e.n)||!modern&&hasName(query,e.n))).sort((a,b)=>Number(here.has(b.n))-Number(here.has(a.n))).slice(0,7);
    const revisit=/вернул|возвращ|снова|опять|помни|в прошлый раз|забрать заказ|забираю заказ|за долгом|как договаривались/i.test(query)&&locateSite(st,st.loc);
    if(!relevant.length&&!revisit)return '';
    const lines=[],seen=new Set();
    const locate=createArchiveSourceResolver(chat,st);
    const known=r=>r?.s&&active(r,chat,st,locate);
    const witness=(r,e)=>Array.isArray(r.witnessIds)&&r.witnessIds.length?r.witnessIds.includes(e.hwId):r.who?.includes(e.n);
    const evidence=(st.log||[]).filter(known);
    const present=relevant.map(e=>e.n);
    const ambiguous=new Set(present.filter(n=>st.ents.some(e=>e.n!==n && firstWord(e.n)===firstWord(n))));
    let budget=950;
    const add=(line,key)=>{
        const cost=estimateTokens(line);
        if(budget<cost || seen.has(key))return;
        budget-=cost;
        seen.add(key);lines.push(line);
    };
    for(const e of relevant){
        const name=ambiguous.has(e.n)?e.n:firstWord(e.n);
        const facts=(e.knows||[]).filter(x=>view.accepted(e,x));
        const pool=[...(e.mem||[]).filter(known),...evidence.filter(x=>witness(x,e))];
        for(const row of view.valid.slice(0,50)){
            if(witness(row.n,e)&&row.n.s)pool.push(row.n);
        }
        let meetings=pool.filter(x=>exchange(x.s));
        if(!meetings.length){
            const last=(archive||[]).findLast(x=>witness(x,e)&&exchange(x.s)&&known(x));
            if(last)meetings=[last];
        }
        const retold=view.rows.find(r=>r.kind==='belief' && !r.historic && !r.closed && (r.whoId?r.whoId===e.hwId:r.who===e.n)&&(!modern||!replaced(e,r.topic))&&(correction.test(r.text)||score(r.text)>0));
        if(retold)add(name+' уже слышал(а)'+when(retold,retold.text)+' · '+retold.text.slice(0,200),e.n+retold.text);

        // Выбираем до 3 самых важных подтверждённых фактов из e.knows (уточнения + релевантные + самые свежие)
        const pickedFacts=[];
        const pickFact=f=>{if(f&&!pickedFacts.includes(f)&&pickedFacts.length<3)pickedFacts.push(f);};
        const corrFact=facts.filter(x=>correction.test(x)).sort((a,b)=>score(b)-score(a))[0];
        pickFact(corrFact);
        for(const f of [...facts].sort((a,b)=>score(b)-score(a)))if(score(f)>0)pickFact(f);
        for(const f of [...facts].reverse())pickFact(f);
        const usedFactText=new Set(pickedFacts.map(memoryKey));
        for(const f of pickedFacts){
            const t=view.learnedAt?.(e,f);
            add(name+' уже знает'+(calendarDay(t)!=null?' [узнал(а) '+shortWhen(st.time,t,f)+']':'')+' · '+f.slice(0,200),e.n+'|k|'+memoryKey(f));
        }

        // Подтягиваем ключевые знания/события/обязательства из актуальных полей карточки (важно в современном формате!)
        const cardItems=cardMemoryItems(e,modern,score);
        let cardAdded=0;
        for(const item of cardItems){
            if(cardAdded>=2)break;
            const normItem=memoryKey(item.text);
            if([...usedFactText].some(u=>u.includes(normItem.slice(0,40))||normItem.includes(u.slice(0,40))))continue;
            usedFactText.add(normItem);
            add(name+' помнит ('+item.k.toLowerCase()+') · '+item.text.slice(0,210),e.n+'|c|'+normItem.slice(0,60));
            cardAdded++;
        }

        const last=meetings.sort((a,b)=>String(b.t||'').localeCompare(String(a.t||'')))[0];
        if(last)add(name+' участвовал(а) в прежнем разговоре или событии'+when(last)+' · '+last.s.slice(0,200),e.n+last.s);
        const fixed=pool.filter(x=>correction.test(x.s)).sort((a,b)=>String(b.t||'').localeCompare(String(a.t||'')))[0];
        if(fixed && fixed!==last)add(name+' помнит уточнение'+when(fixed)+' · '+fixed.s.slice(0,200),e.n+fixed.s);
    }
    if(revisit){
        const address=revisit.tab||revisit.locName;
        const samePlace=x=>{const a=locateSite(st,x.loc);return a?.nodeId===revisit.nodeId&&a?.region===revisit.region;};
        const history=view.valid.map(x=>x.n);
        let away=false;
        if(localNodes(st,address).length===1)for(const x of (history.length?history:evidence.slice().reverse())){
            if(!x.loc||!x.s)continue;
            if(!samePlace(x)){away=true;continue;}
            if(!away||x.s.length>180||/тайн|ш[её]пот|секрет|возможно|по слухам|предполож/i.test(x.s))continue;
            if(!/купил|продал|заказал|обещал|договорил|оставил|взял|передал|заплатил|долг|встретил|отказал/i.test(x.s))continue;
            if(!lines.some(l=>l.includes(x.s)))add('Прошлый визит в «'+address+'»'+when(x)+' · '+x.s+' Это контекст героя, не общее знание.',address+x.s);
            break;
        }
    }
    if(!lines.length)return '';
    return '[ПРОДОЛЖЕНИЕ СЦЕНЫ И ПАМЯТЬ УЧАСТНИКОВ. Персонажи ниже ТОЧНО ПОМНЯТ перечисленные факты, договорённости и прежние события — НЕ заставляй их забывать, переспрашивать уже известное или удивляться заново. Сведения личные (не передавай чужие знания другим), даты и последние изменения в карточках приоритетны.]\n'+lines.join('\n');
}

// Своё поле для последней поправки, если трекер опустил её в коротком журнале.
// Одного упоминания человека недостаточно. Нужен подтверждённый собеседник.
export function rememberClarification(node,st,user,narr){
    if(!node || !user || !narr || !correction.test(user))return;
    if(!/понял|принял|кивнул|согласил|ясно|удивил|ответил/i.test(narr))return;
    if(node.who?.length!==1)return;
    const name=node.who[0];
    if(!st.here?.includes(name)||!hasName(narr,name))return;
    if(!String(narr).split(/[.!?\n]/).some(s=>hasName(s,name)&&/понял|принял|кивнул|согласил|ясно|удивил|ответил/i.test(s) && !/не (?:понял|принял|согласил|слыш)/i.test(s)))return;
    const sentence=String(user).split(/(?<=[.!?…])\s+/u).find(s=>correction.test(s));
    if(!sentence || sentence.length>210 || /\?|если бы|возможно|наверное|может быть|не уверен|кажется/i.test(sentence))return;
    if(node.rows.some(r=>r.who===name && ['known','belief'].includes(r.kind)))return;
    const whoId=st.ents?.find(e=>e.n===name)?.hwId;
    node.rows.push({kind:'belief',...(whoId?{whoId}:{}),topic:'Уточнение · '+memoryKey(sentence).slice(0,55),source:'слышал',confidence:80,
        who:name,text:'Игрок сообщил «'+sentence+'»',quote:sentence});
}
