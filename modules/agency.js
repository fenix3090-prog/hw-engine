// Независимость действующих лиц. Считаем только по выбранной ветке. Карточка важнее предположений.
import {current} from './current-format.js';
import {estimateTokens,hasName} from './utils.js';
import {memoryKey} from './memory-context.js';
const npcs=st=>(st.ents||[]).filter(e=>!e.p&&!e.dead&&['Characters','Спутники и творения'].includes(e.g));
const tidy=x=>String(x||'').replace(/\s+/g,' ').trim();
const core='Характер и мировоззрение';
const traits=[
    [/горд|надмен|высокомер|самолюб|заносчив|честь рода|презир/i,'ценит достоинство, сохраняет дистанцию'],
    [/мнител|недовер|подозрит|осторож|расчётлив|расчетлив|скепти/i,'проверяет слова по своим источникам'],
    [/своевол|своенрав|упрям|независим|вольнолюб|твёрд|тверд/i,'самостоятельно отстаивает своё решение'],
    [/дисциплин|долг|порядок|закон|принцип/i,'ставит свои обязательства выше удобства героя'],
    [/корыст|торгов|алчн|прагмат|выгод/i,'считает свою выгоду и риск'],
    [/тревож|робк|застенчив|боязлив|тихая/i,'может уклониться, умолчать или уйти по своим делам'],
    [/заботлив|отзывчив|доброжел|милосерд/i,'помогает на своих условиях']
];
const traitText=e=>tidy(e.a?.[core]||e.a?.['Опорные черты']||e.a?.['Характер']||e.a?.['Описание и возраст']);
const flattery=/ты (?:совсем |действительно |и правда )?не (?:так(?:ой|ая)|как (?:другие|все|остальные))|ты (?:не стал[а]? (?:врать|лгать)|не (?:солгал|соврал)|сказал[а]? правду)|(?:честност|правд|не соврал|не лгал|не вр[её]шь).{0,65}(?:стоит|дороже|редкост|уважен|ценю|ценн)|так(?:их|ого),? как ты|тебе (?:можно |я )?верить без|вижу.{0,18}ты не (?:вр[её]шь|лж[её]шь)/iu;
const surrender=/как (?:скажешь|прикажешь|решишь)|тебе решать|решать тебе|что (?:ты )?(?:думаешь|скажешь|решишь|прикажешь|предлагаешь)|как (?:ты )?(?:думаешь|считаешь|поступим)|что (?:нам |мне )?(?:дальше|делать|теперь|предпринять)|жд[её]т (?:его|твоего|вашего) (?:ответа|решения|одобрения)|каков (?:твой|ваш) приказ/iu;
const leap=/безоговорочно|беспрекословно|без[уо]словн\w*|безграничн|слепо довер|полностью довер|с первого взгляда|мгновенно проник|готов[аы]? (?:на вс[её]|следовать куда)|идеализир|всецело (?:верит|довер)|единственн[а-яё]*,{0,1} кому.{0,10}довер|особенн[а-яё]*.{0,8}не как все/i;
const substantiated=/выполнил|сдержал[аи]? (?:сво[еёю] )?(?:слово|обещан)|рискова[лв]|выручил|спас(?:ла|ли|ён|ал|[ ,.!])|защитил|вернул[аи]? (?:долг|деньги|украден|залог)|пожертвова|вступил[аи]?сь|доказал|предъявил|подтвердил(?:а|и|ось|ся)? (?:документ|свидетел|запис|ули[кч])|проверил|признал[аи]? (?:вину|ошибку)|возместил|выплатил|выдержал|отстоял|освободил|доверил|разделил[аи]? (?:риск|опасност)|годами|много лет/iu;
const weak=/^(?:спасибо|благодарю)|(?:дал|подал|прин[её]с|налил|предложил|передал).{0,22}(?:вод[уые]|ча[йю]|ед[уы]|хлеб|похл[её]бк)|напоил|покормил|просто не (?:соврал|солгал)|улыбнул|вежливо (?:кивнул|ответил)|сказал правду/iu;
const doubtful=/не (?:проверил|спас|помог|сдержал|вернул|защитил|выполнил|доказал)|якобы|хваста|(?:если|может|обещал|сказал, что|говорит, что).{0,45}(?:спас|защит|сдерж|верну|выполн|доказ)|по слухам|представил,? (?:себе )?что|приснил|хотел бы|намеревал/i;
const earned=q=>substantiated.test(q)&&!doubtful.test(q)&&!flattery.test(q);
const social=new Set(['доверие','уважение','привязанность']);
export function habits(messages,clean=x=>x){
    const t=(messages||[]).filter(x=>!x.is_user&&!x.is_system&&typeof x.mes==='string').slice(-6).map(x=>tidy(clean(x.mes)));
    return {praise:t.filter(x=>flattery.test(x)).length,permission:t.filter(x=>surrender.test(x)).length,
        questions:t.slice(-3).filter(x=>/\?[»"”*\s.]*$/.test(x)).length};
}
// Изменения характера из обычного трекера не подменяют основу персонажа. Ручная правка остаётся доступной.
export function guardPersona(st,stamps,mode){
    const notes=[];
    if(mode==='off')return notes;
    for(const e of npcs(st)){
        const before=stamps.get(e.n);if(!before)continue;
        for(const [k,old] of Object.entries(before)){
            const v=e.a?.[k];
            if(v===old)continue;
            if((k===core||k==='Характер')&&old&&String(old).trim()){
                (e.a??={})[k]=old;notes.push(e.n+' · сохранены черты характера');continue;
            }
            if(!v||typeof v!=='string')continue;
            if(['Родство и отношения','Связи с другими','Описание и возраст'].includes(k)){
                const hero=st.ents.find(x=>x.p);
                const abrupt=v.split(/(?<=[.!?])\s+/).some(t=>
                    (hasName(t,hero?.n)||/геро[йяю]|\{\{user\}\}/i.test(t))&&(flattery.test(t)||leap.test(t))&&
                    !/(?:не |перестал[аи]? |никогда не )+(?:полностью|безоговорочно|слепо)|\[(?:внушение|приказ|закладка|проклятие)/i.test(t)&&!String(old||'').includes(t));
                if(abrupt&&old){e.a[k]=old;notes.push(e.n+' · оставлено прежнее описание отношений');}
                continue;
            }
            if(!/^(?:Отношение к (?:герою|игроку|\{\{user\}\})|Сознание и планы|Мысли и мотивы)$/i.test(k))continue;
            if(!leap.test(v)&&!flattery.test(v)||/\[(?:внушение|приказ|проклятие|установка|закладка|триггер)/i.test(v))continue;
            const parts=v.split(/(?<=[.!?])\s+|\s*\|\|\s*/);
            const hero=st.ents.find(x=>x.p);
            const kept=parts.filter(s=>{
                if(!leap.test(s)&&!flattery.test(s)||String(old||'').includes(s))return true;
                if(/не (?:полностью|безоговорочно|слепо)|(?:перестал[аи]?|отказал[а-я]*|не хочет) (?:доверять|верить)/i.test(s))return true;
                if((k==='Сознание и планы'||k==='Мысли и мотивы')&&!flattery.test(s)&&!hasName(s,hero?.n)&&!/геро[йяю]|\{\{user\}\}|игрок|ему|тебе|единственн/i.test(s))return true;
                return false;
            });
            if(kept.length===parts.length)continue;
            e.a[k]=kept.join(' ')||old||'';
            notes.push(e.n+' · резкий скачок отношения не записан');
        }
    }
    return notes;
}
export function personaSnapshot(st,modern=false){
    return new Map(npcs(st).map(e=>[e.n,Object.fromEntries([core,'Характер','Связи с другими','Мысли и мотивы','Описание и возраст',...modern?[]:['Родство и отношения','Сознание и планы'],'Отношение к герою','Отношение к игроку','Отношение к {{user}}'].map(k=>[k,e.a?.[k]]))]));
}
export function checkBonds(node,st,view,answer,mode){
    if(!node||mode==='off')return;
    const hero=st.ents.find(x=>x.p);
    if(!hero)return;
    const proof=memoryKey(answer),since=String(node.t||'').slice(0,10);
    const used=new Set(),pending=new Map();
    function reason(who,why){
        const txt=who+' · '+why;
        node.issues??=[];
        if(!node.issues.includes(txt)&&node.issues.length<8)node.issues.push(txt);
        return false;
    }
    node.rows=node.rows.filter(r=>{
        if(r.kind!=='bond'||r.target!==hero.n||r.who===hero.n||!social.has(r.topic)||r.delta<=0)return true;
        const speaker=st.ents.find(e=>e.n===r.who);
        const q=tidy(r.quote);
        if(!speaker||!q||!proof.includes(memoryKey(q))||!(st.here||[]).includes(r.who)&&!hasName(answer,r.who))
            return reason(r.who,'не подтверждено наблюдение');
        if(!(hasName(q,hero.n)||/(?:^|[^а-яё])(?:ты|вы|герой|героиня)(?:[^а-яё]|$)/i.test(q))||!earned(q)||weak.test(q)||leap.test(r.text)||flattery.test(r.text))return reason(r.who,'нет основания для роста отношения');
        if((st.hwCustody?.active||[]).some(a=>a.name===r.who))return reason(r.who,'сотрудничество в неволе не доказывает симпатию');
        const prior=view.rows.filter(x=>x.kind==='bond'&&x.target===hero.n&&x.who===r.who&&x.delta>0&&social.has(x.topic));
        const tag=r.who+'|'+memoryKey(q);
        if(used.has(tag)||prior.some(x=>memoryKey(x.quote)===memoryKey(q)))return reason(r.who,'повтор того же поступка');
        const slow=mode==='slow'||traits.slice(0,3).some(([re])=>re.test(traitText(speaker)));
        if(r.topic==='привязанность'&&new Set(prior.filter(x=>String(x.t).slice(0,10)!==since&&earned(x.quote)).map(x=>String(x.t).slice(0,10))).size<(slow?2:1))
            return reason(r.who,'привязанности нужна история поступков');
        const today=prior.filter(x=>String(x.t).slice(0,10)===since).reduce((s,x)=>s+Number(x.delta),0)+(pending.get(r.who)||0);
        const delta=Math.min(r.delta,slow?2:4,(slow?3:6)-today);
        if(delta<1)return reason(r.who,'достигнут предел роста за день');
        used.add(tag);pending.set(r.who,(pending.get(r.who)||0)+delta);r.delta=delta;return true;
    });
}
export function motives(st,view,modern=false){
    const present=new Set(st.here||[]);
    const rows=[...view.latest.values()];
    return npcs(st).filter(e=>present.has(e.n)).map(e=>{
        const mine=rows.filter(x=>x.who===e.n);
        const goal=mine.filter(x=>!x.closed&&['goal','promise'].includes(x.kind)).sort((a,b)=>(b.priority||3)-(a.priority||3))[0];
        const basic=traitText(e),attitude=traits.find(([re])=>re.test(basic))?.[1]||'принимает решения по собственным интересам';
        const scope=current(e.a?.['Мысли и мотивы'])||(!modern&&e.a?.['Сознание и планы'])||'';
        const text=tidy(goal?.topic||current(e.a?.['Текущая задача'])||current(e.a?.['Личные цели'])||scope.split(/[.!?\n|]/).find(t=>/план|хочет|намерен|задач|собирается|ищет|долж[ен]/i.test(t)));
        const hero=st.ents.find(x=>x.p);
        const skeptical=mine.some(x=>x.target===hero?.n&&x.kind==='bond'&&(x.topic==='доверие'&&x.total<0||['подозрение','обида','страх'].includes(x.topic)&&x.total>0));
        const captive=(st.hwCustody?.active||[]).some(x=>x.name===e.n);
        const free=(st.hwCustody?.released||[]).some(x=>x.name===e.n);
        const line=captive?'сохраняет свои интересы, может молчать и не соглашаться':free?'помнит несвободу, определяет границы общения':skeptical?'есть причины сомневаться, проверяет слова':attitude;
        return {name:e.n,line,task:flattery.test(text)||leap.test(text)?'':text.slice(0,84),basis:basic.slice(0,115)};
    });
}
export function agencyPrompt(st,view,mode,chat,clean,modern=false){
    if(mode==='off')return '';
    const here=motives(st,view,modern);
    const h=habits(chat,clean);
    if(!here.length&&!h.praise&&!h.permission&&!/(?:персонаж|собеседник|говорю|спрашиваю|заш[её]л)/i.test(chat.at(-1)?.mes||''))return '';
    const out=['NPC действуют по своим целям. Слова героя — версия, важное проверяют. За помощь достаточно спасибо. В своей сфере NPC решает сам. Поведение героя задаёт режим отыгрыша.'];
    if(h.praise)out.push('Исключи похвалу за честность и исключительность героя. Реагируй по делу.');
    if(h.permission||h.questions>=2)out.push('Пусть NPC действует без одобрения героя. Спрашивай лишь по делу.');
    if(mode==='slow')out.push('Сближение медленное. Помни прежние мотивы и обиды.');
    const start=here.length?Math.max(0,view.valid.length)%here.length:0;
    const order=here.slice(start).concat(here.slice(0,start));
    for(const a of order.slice(0,3)){
        const text=a.name+' — '+a.line+(a.task?' · '+a.task:'');
        if(estimateTokens(out.join('\n')+'\n'+text)<=195)out.push(text);
    }
    return out.join('\n');
}
