// Сведения о завершённых разговорах. Ничего не отправляем от лица игрока.
import {firstWord,hasName,estimateTokens} from './utils.js';
import {memoryKey,sceneScorer} from './memory-context.js';
import {activeArchiveEntry} from './archive-v3.js';

const dialogue=/познаком|представил(?:ся|ась|ись)|договорил|согласил|обсудил|разговаривал|беседовал|поприветствовал|поздоровал|подтвердил|обещал|ответил|признал|рассказал|объяснил|поправил|узнал[аи]? (?:от|что)/i;
const correction=/уже зна|уже знаком|уже говор|поправил|уточнил|напомнил|подтвердил|исправил|передумал|оказывается|на самом деле/i;
function exchange(text){
    return dialogue.test(text)&&!/(?:не |хочет |ещё предстоит |собирается |может быть |слышал о |не успел )(?=познаком|представ|договор|обсуд|разгов|встрет|соглас|рассказ|обещ|ответ)/i.test(text);
}
export function continuity(st,view,chat,query,archive,active=activeArchiveEntry){
    const score=sceneScorer(query);
    const here=new Set(st.here||[]);
    const relevant=st.ents.filter(e=>!e.p && (e.g==='Characters'||e.g==='Спутники и творения') &&
        (here.has(e.n)||hasName(query,e.n))).sort((a,b)=>Number(here.has(b.n))-Number(here.has(a.n))).slice(0,7);
    if(!relevant.length)return '';
    const lines=[],seen=new Set();
    const known=r=>r?.s&&active(r,chat,st);
    const evidence=(st.log||[]).filter(known);
    const present=relevant.map(e=>e.n);
    const ambiguous=new Set(present.filter(n=>st.ents.some(e=>e.n!==n && firstWord(e.n)===firstWord(n))));
    let budget=470;
    const add=(line,key)=>{
        const cost=estimateTokens(line);
        if(budget<cost || seen.has(key))return;
        budget-=cost;
        seen.add(key);lines.push(line);
    };
    for(const e of relevant){
        const name=ambiguous.has(e.n)?e.n:firstWord(e.n);
        const facts=(e.knows||[]).filter(x=>view.accepted(e,x));
        const pool=[...(e.mem||[]).filter(known),...evidence.filter(x=>x.who?.includes(e.n))];
        for(const row of view.valid.slice(0,50)){
            if(row.n.who?.includes(e.n) && row.n.s)pool.push(row.n);
        }
        let meetings=pool.filter(x=>exchange(x.s));
        if(!meetings.length){
            const last=archive.findLast(x=>x.who?.includes(e.n)&&exchange(x.s)&&known(x));
            if(last)meetings=[last];
        }
        const accepted=facts.filter(x=>correction.test(x)).sort((a,b)=>score(b)-score(a))[0];
        const retold=view.rows.find(r=>r.kind==='belief' && !r.historic && !r.closed && r.who===e.n && correction.test(r.text));
        if(retold)add(name+' уже слышал(а) · '+retold.text.slice(0,200),e.n+retold.text);
        if(accepted)add(name+' уже в курсе · '+accepted.slice(0,200),e.n+accepted);
        const last=meetings.sort((a,b)=>String(b.t||'').localeCompare(String(a.t||'')))[0];
        if(last)add(name+' участвовал(а) в прежнем разговоре или был(а) его свидетелем. Учитывай уже состоявшееся знакомство, если оно следует из эпизода · '+last.s.slice(0,200),e.n+last.s);
        const fixed=pool.filter(x=>correction.test(x.s)).sort((a,b)=>String(b.t||'').localeCompare(String(a.t||'')))[0];
        if(fixed && fixed!==last)add(name+' помнит уточнение · '+fixed.s.slice(0,200),e.n+fixed.s);
    }
    if(!lines.length)return '';
    return '[ПРОДОЛЖЕНИЕ СЦЕНЫ. Не начинай заново уже состоявшиеся разговоры и не повторяй удивление. Сведения личные, даты и последние изменения в карточках приоритетны.]\n'+lines.join('\n');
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
    node.rows.push({kind:'belief',topic:'Уточнение · '+memoryKey(sentence).slice(0,55),source:'слышал',confidence:80,
        who:name,text:'Игрок сообщил «'+sentence+'»',quote:sentence});
}
