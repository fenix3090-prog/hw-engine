// Независимость действующих лиц. Считаем только по выбранной ветке. Карточка важнее предположений.
import {fieldValue,isModernSnapshot} from './current-format.js';
import {hiddenField} from './runtime-field.js';
import {estimateTokens,hasName,firstWord,escRe} from './utils.js';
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
const modernKeys=[core,'Опорные черты','Границы','Связи с другими','Мысли и мотивы','Описание и возраст','Отношение к герою'];
const companion=e=>e.g==='Спутники и творения';
const companionKeys=['Характер','Поведение'];
const currentKeys=e=>companion(e)?[...modernKeys,...companionKeys]:modernKeys;
const legacyKeys=['Характер','Родство и отношения','Сознание и планы','Отношение к игроку','Отношение к {{user}}'];
const blocked=hiddenField;
const read=(e,k,modern)=>fieldValue(e,k,{modern});
const traitText=(e,modern)=>tidy([...(modern?['Опорные черты',core,'Границы',...(companion(e)?companionKeys:[])]:[core,'Опорные черты','Характер','Границы'])].map(k=>read(e,k,modern)).filter(Boolean).join(' · ')
    ||(!modern&&read(e,'Описание и возраст',modern)));
const belongs=(id,name,e)=>id?!!e?.hwId&&id===e.hwId:name===e?.n;
const flattery=/ты (?:совсем |действительно |и правда )?не (?:так(?:ой|ая)|как (?:другие|все|остальные))|ты (?:не стал[а]? (?:врать|лгать)|не (?:солгал|соврал)|сказал[а]? правду)|(?:честност|правд|не соврал|не лгал|не вр[её]шь).{0,65}(?:стоит|дороже|редкост|уважен|ценю|ценн)|так(?:их|ого),? как ты|тебе (?:можно |я )?верить без|вижу.{0,18}ты не (?:вр[её]шь|лж[её]шь)/iu;
const surrender=/как (?:скажешь|прикажешь|решишь)|тебе решать|решать тебе|что (?:ты )?(?:думаешь|скажешь|решишь|прикажешь|предлагаешь)|как (?:ты )?(?:думаешь|считаешь|поступим)|что (?:нам |мне )?(?:дальше|делать|теперь|предпринять)|жд[её]т (?:его|твоего|вашего) (?:ответа|решения|одобрения)|каков (?:твой|ваш) приказ/iu;
const rationalize=/(?:возможно|наверное|пожалуй),?\s+(?:он|ты|вы)\s+прав|в\s+(?:его|твоих|ваших)\s+словах\s+(?:есть|была)\s+(?:логик|смысл|резон|правд|доля)|по-своему\s+прав|(?:у\s+него|у\s+тебя|у\s+вас)\s+(?:были|есть)\s+(?:веские\s+|свои\s+)?причины|(?:вынужден[аы]?|пришлось|невольно)\s+(?:признать|согласиться|уступить|смириться)|внутренне\s+(?:согласил|признал|оправд)|логика\s+в\s+этом\s+(?:есть|была)|(?:с\s+тяж[её]лым\s+вздохом|вздохнув,?\s+она|вздохнув,?\s+он).{0,25}(?:согласил|уступил|кивнул|принял)|в\s+конце\s+концов,?\s+(?:он|ты)\s+(?:прав|глава|хозяин|сделал)/iu;
export const truthSensorRe=/(?:я\s+)?(?:слышу|вижу|чувствую|знаю|понимаю|уверен[а]?)\s*,?\s*(?:что\s+)?(?:ты|вы|он)\s+(?:мне\s+|нам\s+)?(?:не\s+(?:вр[её]ш?ь?|лж[её]ш?ь?|обманываеш?ь?|лукавиш?ь?)|говори[тш]ь?\s+правду|искрен(?:ен|на|не))|(?:слышит|видит|чувствует|понял[аи]?|ощутил[аи]?|уловил[аи]?)\s*,?\s*(?:что\s+)?(?:он|ты|вы)\s+(?:ей\s+|ему\s+|им\s+|мне\s+)?(?:не\s+(?:вр[её]т|вр[её]шь|лж[её]т|лж[её]шь|обманывает|лукавит)|говори[тш]ь?\s+правду|искренен)|по\s+(?:его\s+|тво[её]му\s+|вашему\s+)?(?:голосу|глазам|взгляду|тону|лицу|интонац\w*)[^.!?\n]{0,36}(?:видно|слышно|ясно|понятно|чувствовалось|не\s+вр[её]|не\s+лж[её]|правд[ау]|искренн|нет\s+(?:лжи|фальши|обмана))|в\s+(?:его|тво[её]м|вашем|этом)\s+(?:голосе|тоне|взгляде|глазах|словах)[^.!?\n]{0,28}(?:не\s+было|нет|не\s+слышно|не\s+чувствовалось|ни\s+капли|ни\s+тени)[^.!?\n]{0,20}(?:лжи|фальши|обмана|лукавств|сомнен)|(?:поверил[аи]?|верит)\s+(?:ему\s+|тебе\s+|вам\s+)?(?:на\s+слово|сразу|безоговорочно)|не\s+(?:мог(?:ла|ли)?|может)\s+не\s+(?:верить|поверить)|странно\s*,?\s*но\s+(?:ей|ему|им)\s+верилось/iu;
const leap=/безоговорочно|беспрекословно|без[уо]словн\w*|безграничн|слепо довер|полностью довер|с первого взгляда|мгновенно проник|готов[аы]? (?:на вс[её]|следовать куда)|идеализир|всецело (?:верит|довер)|единственн[а-яё]*,{0,1} кому.{0,10}довер|особенн[а-яё]*.{0,8}не как все/i;
const substantiated=/выполнил|сдержал[аи]? (?:сво[еёю] )?(?:слово|обещан)|рискова[лв]|выручил|спас(?:ла|ли|ён|ал|[ ,.!])|защитил|вернул[аи]? (?:долг|деньги|украден|залог)|пожертвова|вступил[аи]?сь|доказал|предъявил|подтвердил(?:а|и|ось|ся)? (?:документ|свидетел|запис|ули[кч])|проверил|признал[аи]? (?:вину|ошибку)|возместил|выплатил|выдержал|отстоял|освободил|доверил|разделил[аи]? (?:риск|опасност)|годами|много лет/iu;
const weak=/^(?:спасибо|благодарю)|(?:дал|подал|прин[её]с|налил|предложил|передал).{0,22}(?:вод[уые]|ча[йю]|ед[уы]|хлеб|похл[её]бк)|напоил|покормил|просто не (?:соврал|солгал)|улыбнул|вежливо (?:кивнул|ответил)|сказал правду/iu;
const doubtful=/не (?:проверил|спас|помог|сдержал|вернул|защитил|выполнил|доказал)|якобы|хваста|(?:если|может|обещал|сказал, что|говорит, что).{0,45}(?:спас|защит|сдерж|верну|выполн|доказ)|по слухам|представил,? (?:себе )?что|приснил|хотел бы|намеревал/i;
const earned=q=>substantiated.test(q)&&!doubtful.test(q)&&!flattery.test(q);
// Для роста отношений важны действующее лицо и контекст цитаты. Упоминание
// героя как получателя помощи, пересказ, обещание или гипотеза не равны поступку.
const hearsay=/якобы|по слухам|по словам|говорят|(?:сказа[лн]|рассказа[лн]|говори[лт]|заяви[лт]|уверя[ел]|утвержда[ел]|совра[л]|слышал)[а-яё]*[,:]?\s*(?:что|будто|[:«"])|(?:будто|приснил|показалось|снилось|представил|если бы|если |надеял|хотел бы|не уверен|может быть)/iu;
function observedDeed(proof,quote,hero,allowFirst){
    const q=memoryKey(quote),pos=proof.indexOf(q);
    if(pos<0||!earned(q)||weak.test(q)||!q)return false;
    const before=proof.slice(0,pos).split(/[.!?…\n]/u).at(-1).slice(-180),after=proof.slice(pos+q.length).split(/[.!…\n]/u)[0].slice(0,100);
    if(doubtful.test(before+q)||hearsay.test(before+q)||/\?/.test(q)||/^[»"’”)*\s]*\?/.test(after)||/«[^»]*$/u.test(before)||/[«»]/u.test(q))return false;
    const names=[hero.n,...(allowFirst?[firstWord(hero.n)]:[]),'герой','героиня','ты','вы','игрок'];
    const subject=new RegExp('(?:^|[^а-яёa-z0-9_])(?:'+[...new Set(names)].map(escRe).join('|')+')(?![а-яёa-z0-9_])(?:\\s+(?:сам|сама|самостоятельно|лично|действительно|всё-таки|все-таки|вовремя|наконец))?\\s+$','iu');
    const actions=new RegExp(substantiated.source,'giu');
    for(const m of q.matchAll(actions)){
        if(/годами|много лет|спас[её]н/iu.test(m[0]))continue;
        if(subject.test(q.slice(0,m.index)))return true;
    }
    return false;
}
const social=new Set(['доверие','уважение','привязанность']);
export function habits(messages,clean=x=>x){
    const t=(messages||[]).filter(x=>!x.is_user&&!x.is_system&&typeof x.mes==='string').slice(-6).map(x=>tidy(clean(x.mes)));
    return {praise:t.filter(x=>flattery.test(x)).length,permission:t.filter(x=>surrender.test(x)).length,
        rationalize:t.filter(x=>rationalize.test(x)).length,
        polygraph:t.filter(x=>truthSensorRe.test(x)).length,
        questions:t.slice(-3).filter(x=>/\?[»"”*\s.]*$/.test(x)).length};
}
// Изменения характера из обычного трекера не подменяют основу персонажа. Ручная правка остаётся доступной.
export function guardPersona(st,stamps,mode){
    const notes=[];
    if(mode==='off')return notes;
    for(const e of npcs(st)){
        const before=stamps.get(e.hwId||e.n);if(!before)continue;
        const modern=stamps.modern===true||isModernSnapshot(st);
        for(const [k,old] of Object.entries(before)){
            if(blocked(e,k)||modern&&!currentKeys(e).includes(k))continue;
            const raw=e.a?.[k],v=read(e,k,modern),prior=read({...e,a:{[k]:old}},k,modern);
            if(v===prior)continue;
            const tail=typeof raw==='string'&&typeof v==='string'&&raw.startsWith(v)?raw.slice(v.length):'';
            if((k===core||k==='Характер'||k==='Опорные черты'||k==='Границы')&&prior&&String(prior).trim()){
                (e.a??={})[k]=old;notes.push(e.n+' · сохранены черты характера');continue;
            }
            if(!v||typeof v!=='string')continue;
            if(['Родство и отношения','Связи с другими','Описание и возраст'].includes(k)){
                const hero=st.ents.find(x=>x.p);
                const sentences=v.split(/(?<=[.!?])\s+/);
                const kept=sentences.filter(t=>!(
                    (hasName(t,hero?.n)||/геро[йяю]|\{\{user\}\}/i.test(t))&&(flattery.test(t)||leap.test(t))&&
                    !/(?:не |перестал[аи]? |никогда не )+(?:полностью|безоговорочно|слепо)|\[(?:внушение|приказ|закладка|проклятие)/i.test(t)&&!String(prior||'').includes(t)));
                if(kept.length!==sentences.length){e.a[k]=kept.length?kept.join(' ')+tail:old||'';notes.push(e.n+' · скачок отношений не записан');}
                continue;
            }
            if(!/^(?:Отношение к (?:герою|игроку|\{\{user\}\})|Сознание и планы|Мысли и мотивы)$/i.test(k))continue;
            if(!leap.test(v)&&!flattery.test(v)&&!rationalize.test(v)&&!truthSensorRe.test(v)||/\[(?:внушение|приказ|проклятие|установка|закладка|триггер)/i.test(v))continue;
            const parts=v.split(/(?<=[.!?])\s+|\s*\|\|\s*/);
            const hero=st.ents.find(x=>x.p);
            const kept=parts.filter(s=>{
                if(!leap.test(s)&&!flattery.test(s)&&!rationalize.test(s)&&!truthSensorRe.test(s)||String(prior||'').includes(s))return true;
                if(/не (?:полностью|безоговорочно|слепо)|(?:перестал[аи]?|отказал[а-я]*|не хочет) (?:доверять|верить)/i.test(s))return true;
                if((k==='Сознание и планы'||k==='Мысли и мотивы')&&!flattery.test(s)&&!hasName(s,hero?.n)&&!/геро[йяю]|\{\{user\}\}|игрок|ему|тебе|единственн/i.test(s))return true;
                return false;
            });
            if(kept.length===parts.length)continue;
            e.a[k]=kept.length?kept.join(' ')+tail:old||'';
            notes.push(e.n+' · резкий скачок отношения не записан');
        }
    }
    return notes;
}
export function personaSnapshot(st,modern=isModernSnapshot(st)){
    modern ||= isModernSnapshot(st);
    const map=new Map(npcs(st).map(e=>[e.hwId||e.n,Object.fromEntries(
        [...currentKeys(e),...(modern?[]:legacyKeys)].filter(k=>!blocked(e,k)).map(k=>[k,e.a?.[k]]))]));
    map.modern=modern;
    return map;
}
export function checkBonds(node,st,view,answer,mode,modern=isModernSnapshot(st)){
    if(!node||mode==='off')return;
    modern ||= isModernSnapshot(st);
    const hero=st.ents.find(x=>x.p);
    if(!hero)return;
    const proof=memoryKey(answer),allowFirst=!st.ents.some(e=>e!==hero&&firstWord(e.n).toLowerCase()===firstWord(hero.n).toLowerCase()),since=String(node.t||'').slice(0,10);
    const used=new Set(),pending=new Map();
    function reason(who,why){
        const txt=who+' · '+why;
        node.issues??=[];
        if(!node.issues.includes(txt)&&node.issues.length<8)node.issues.push(txt);
        return false;
    }
    node.rows=node.rows.filter(r=>{
        if(r.kind!=='bond'||!belongs(r.targetId,r.target,hero)||belongs(r.whoId,r.who,hero)||!social.has(r.topic)||r.delta<=0)return true;
        const speaker=st.ents.find(e=>belongs(r.whoId,r.who,e));
        const q=tidy(r.quote);
        if(!speaker||!q||!proof.includes(memoryKey(q))||!(st.here||[]).includes(speaker?.n)&&!node.who?.includes(speaker?.n))
            return reason(r.who,'не подтверждено наблюдение');
        if(!observedDeed(proof,q,hero,allowFirst)||leap.test(r.text)||flattery.test(r.text))return reason(r.who,'нет основания для роста отношения');
        if((st.hwCustody?.active||[]).some(a=>a.name===r.who))return reason(r.who,'сотрудничество в неволе не доказывает симпатию');
        const prior=view.rows.filter(x=>x.kind==='bond'&&belongs(x.targetId,x.target,hero)&&belongs(x.whoId,x.who,speaker)&&x.delta>0&&social.has(x.topic));
        const tag=r.who+'|'+memoryKey(q);
        if(used.has(tag)||prior.some(x=>memoryKey(x.quote)===memoryKey(q)))return reason(r.who,'повтор того же поступка');
        const slow=mode==='slow'||traits.slice(0,3).some(([re])=>re.test(traitText(speaker,modern)));
        if(r.topic==='привязанность'&&new Set(prior.filter(x=>String(x.t).slice(0,10)!==since&&earned(x.quote)).map(x=>String(x.t).slice(0,10))).size<(slow?2:1))
            return reason(r.who,'привязанности нужна история поступков');
        const today=prior.filter(x=>String(x.t).slice(0,10)===since).reduce((s,x)=>s+Number(x.delta),0)+(pending.get(r.who)||0);
        const delta=Math.min(r.delta,slow?2:4,(slow?3:6)-today);
        if(delta<1)return reason(r.who,'достигнут предел роста за день');
        used.add(tag);pending.set(r.who,(pending.get(r.who)||0)+delta);r.delta=delta;return true;
    });
}
export function motives(st,view,modern=isModernSnapshot(st)){
    modern ||= isModernSnapshot(st);
    const present=new Set(st.here||[]);
    const rows=[...view.latest.values()];
    return npcs(st).filter(e=>present.has(e.n)).map(e=>{
        const mine=rows.filter(x=>belongs(x.whoId,x.who,e));
        const goal=mine.filter(x=>!x.closed&&['goal','promise'].includes(x.kind)).sort((a,b)=>(b.priority||3)-(a.priority||3))[0];
        const basic=traitText(e,modern),attitude=traits.find(([re])=>re.test(basic))?.[1]||'принимает решения по собственным интересам';
        const scope=String(read(e,'Мысли и мотивы',modern)||(!modern&&read(e,'Сознание и планы',modern))||'');
        const text=tidy(goal?.topic||read(e,'Текущая задача',modern)||read(e,'Личные цели',modern)||(companion(e)&&read(e,'Текущий приказ',modern))||scope.split(/[.!?\n|]/).find(t=>/план|хочет|намерен|задач|собирается|ищет|долж[ен]/i.test(t)));
        const hero=st.ents.find(x=>x.p);
        const skeptical=mine.some(x=>hero&&belongs(x.targetId,x.target,hero)&&x.kind==='bond'&&(x.topic==='доверие'&&x.total<0||['подозрение','обида','страх'].includes(x.topic)&&x.total>0));
        const captive=(st.hwCustody?.active||[]).some(x=>x.name===e.n);
        const free=(st.hwCustody?.released||[]).some(x=>x.name===e.n);
        const line=captive?'сохраняет свои интересы, может молчать и не соглашаться':free?'помнит несвободу, определяет границы общения':skeptical?'есть причины сомневаться, проверяет слова':attitude;
        const limit=tidy(read(e,'Границы',modern)).slice(0,95);
        return {name:e.n,line,limit,task:flattery.test(text)||leap.test(text)?'':text.slice(0,84),basis:basic.slice(0,115)};
    });
}
export function agencyPrompt(st,view,mode,chat,clean,modern=isModernSnapshot(st)){
    if(mode==='off')return '';
    const here=motives(st,view,modern);
    const h=habits(chat,clean);
    if(!here.length&&!h.praise&&!h.permission&&!h.rationalize&&!h.polygraph&&!/(?:персонаж|собеседник|говорю|спрашиваю|заш[её]л)/i.test(chat.at(-1)?.mes||''))return '';
    const out=[
        'СУБЪЕКТНОСТЬ И ТРЕНИЕ NPC: у каждого NPC свои принципы, мораль, гордость и интересы. СТРОГО ЗАПРЕЩЕНО автоматически соглашаться с героем, сглаживать острые углы или мысленно оправдывать его спорные, эгоистичные или жёсткие поступки («у него были причины», «в его словах есть логика», «он по-своему прав», «вздохнула и уступила»). Если действия или аргументы героя противоречат характеру и принципам NPC — персонаж открыто возражает, отказывает, спорит, осуждает, злится, ставит условия или уходит; даже близкие и союзники не обязаны одобрять его решения. Подчинение вопреки принципам допустимо ТОЛЬКО из-за прямого страха/принуждения (при сохранении внутреннего протеста) либо при наличии в карточке прямого активного тега [ВНУШЕНИЕ]/[УСТАНОВКА]/[ПРИКАЗ] на этот пункт. Не решай новый выбор за игрока.',
        'ЗАПРЕТ «ДЕТЕКТОРА ЛЖИ» И ВЕРЫ НА СЛОВО: у NPC НЕТ телепатии и дара распознавать правду по голосу, глазам, интонации или чутью. КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНЫ штампы «я слышу, что ты не врёшь», «вижу по глазам — говоришь правду», «в твоём голосе нет фальши/лжи», «почувствовала искренность», «поверила на слово». Слова, обещания и объяснения героя для NPC — лишь недоказанная версия; даже когда герой говорит чистую правду, персонаж НЕ знает этого наверняка и естественно сомневается, переспрашивает, ищет подвох, не верит или требует доказательств и гарантий.'
    ];
    if(h.polygraph)out.push('СЛОМ ШАБЛОНА «ДЕТЕКТОРА ЛЖИ»: в последних ответах NPC чудесным образом «слышали/видели» правдивость слов героя и верили на слово — в этом ходе ЖЁСТКО убери любые фразы о «правде в голосе/глазах»; персонаж НЕ может знать, врёт ли герой, и реагирует со здоровым сомнением или проверкой фактов.');
    if(h.rationalize)out.push('АНТИ-ОПРАВДАНИЕ: в последних ответах NPC слишком легко соглашались и оправдывали героя — в этом ходе сломай этот шаблон: сохраняй реальное несогласие, моральное трение и твёрдые границы без самооправдания.');
    if(h.praise)out.push('Исключи похвалу за честность и исключительность героя. Реагируй по делу.');
    if(h.permission||h.questions>=2)out.push('Не заканчивай каждый ответ вопросом. Если разрешение не нужно, покажи решение NPC поступком.');
    if(mode==='slow')out.push('Сближение медленное. Помни прежние мотивы, принципы и обиды.');
    const start=here.length?Math.max(0,view.valid.length)%here.length:0;
    const order=here.slice(start).concat(here.slice(0,start));
    const recent=(chat||[]).filter(m=>m&&!m.is_user&&!m.is_system).slice(-3).map(m=>memoryKey(clean(m.mes||''))).join(' ');
    for(const a of order.slice(0,4)){
        const bits=[a.line,a.limit&&!recent.includes(memoryKey(a.limit))?'границы: '+a.limit:'',a.task&&!recent.includes(memoryKey(a.task))?a.task:''].filter(Boolean);
        const text=a.name+' — '+bits.join(' · ');
        if(estimateTokens(out.join('\n')+'\n'+text)<=540)out.push(text);
    }
    return out.join('\n');
}
