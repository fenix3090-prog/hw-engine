// Независимость действующих лиц. Считаем только по выбранной ветке. Карточка важнее предположений.
import {fieldValue,isModernSnapshot} from './current-format.js';
import {hiddenField} from './runtime-field.js';
import {estimateTokens,hasName,firstWord,escRe,sameEntityName} from './utils.js';
import {memoryKey} from './memory-context.js';
const npcs=st=>(st.ents||[]).filter(e=>!e.p&&!e.dead&&['Characters','Спутники и творения'].includes(e.g));
const tidy=x=>String(x||'').replace(/\s+/g,' ').trim();
const core='Характер и мировоззрение';
const traits=[
    [/зл(?:ая|ой|ые)|озлобл|враждеб|ненавид|презира|резк(?:ая|ий)|язвительн|непокор|дерзк|мстительн/i,'резкая и враждебная, держит жёсткую позицию и не смягчается за разговоры'],
    [/холодн|цинич|брезглив|отстран[её]н|суров|мрачн|замкнут|сварлив|груб(?:ая|ый|ые)|колюч/i,'холодная и отстранённая, язвит или держит дистанцию без тёплой вежливости'],
    [/горд|надмен|высокомер|самолюб|заносчив|честь рода|презир/i,'ценит достоинство, держит жёсткую дистанцию и не склоняет голову'],
    [/мнител|недовер|подозрит|осторож|расчётлив|расчетлив|скепти/i,'проверяет слова по своим источникам'],
    [/своевол|своенрав|упрям|независим|вольнолюб|твёрд|тверд|вспыльчив|горяч/i,'самостоятельно отстаивает своё решение'],
    [/дисциплин|долг|порядок|закон|принцип/i,'ставит свои обязательства выше удобства героя'],
    [/корыст|торгов|алчн|прагмат|выгод/i,'считает свою выгоду и риск'],
    [/тревож|робк|застенчив|боязлив|тихая|пуглив/i,'может уклониться, умолчать или уйти по своим делам'],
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
export const crueltyTriggerRe=/(?:слома[лт]|лома[ею]|вывихн|ударил|бить|изби|пощ[её]чин|хлестн|кнут|плеть|розг|пытка|пыта[еюл]|душ[иау]|придуш|тащ[иау]|волок|швырн|пина|пнул|наступи[лт]\s+на|прикова|связа[лт]|кандал|ошейник|угрож|пригроз|убью|убить|отреж|выкол|изувеч|кров[ьи]|хруст\s+кост|сломанн|насиль|изнасил|принуд|унизи|плюн|обжег|ожог|казн|ранен|крик\s+боли)/iu;
export const crueltyPassivityRe=/(?:смиренно|безропотно|покорно|молча|спокойно)\s+(?:принял[аи]?|снесла|сн[её]с|стерпел[аи]?|подчинил[аи]?сь|перенесл[аи]?|перен[её]с|выдержал[аи]?|склонил[аи]?\s+голову|опустил[аи]?\s+(?:глаза|взгляд))|не\s+(?:стала|стал|стали)\s+(?:сопротивляться|спорить|возражать|кричать)|(?:лишь|только)\s+тихо\s+(?:вздохнул[аи]?|кивнул[аи]?)|(?:присутствующие|окружающие|свидетели|остальные)\s+(?:молча|спокойно|равнодушно)\s+(?:смотрели|наблюдали|промолчали|сделали\s+вид)|принял[аи]?\s+(?:это|наказание|боль|удары)\s+как\s+(?:должное|заслуженное)/iu;
export const therapySpeakRe=/(?:ты|вы|он)\s+(?:нарушил[аи]?|переш[её]л[аи]?)\s+(?:мои|личные|эмоциональные)\s+границ|(?:я\s+)?чувствую\s+(?:себя\s+)?уязвим|мне\s+нужно\s+время\s*,?\s*чтобы\s+(?:вс[её]\s+)?(?:осмысл|переварить|принять)|мне\s+нужно\s+время\s+(?:осмысл|переварить)|ты\s+задел[а]?\s+мо[юё]\s+(?:гордост|чувств)|мне\s+(?:больно\s+и\s+страшно|страшно\s+и\s+больно)\s+доверять|мне\s+(?:сейчас\s+)?некомфортно\s+(?:от\s+того|с\s+тобой)|давай\s+(?:проговорим|обсудим\s+(?:наши|мои)\s+(?:чувства|границы))|я\s+сейчас\s+испытываю\s+(?:злость|гнев|обиду|страх|боль|уязвимость)|я\s+злюсь\s*,?\s*потому\s+что\s+ты\s+нарушил|(?:эмоциональн\w+\s+границ|токсичн\w+\s+отношен|экологичн\w+\s+общен)/iu;
export const quickResetRe=/(?:вытер(?:ла|ли)?|смахнул[аи]?)\s+сл[её]зы\s+и\s+(?:спокойно|деловито|ровно|улыбнул[аи]?сь|перешл[аи]?|переш[её]л)|(?:мгновенно|тут\s+же|сразу)\s+(?:успокоил[аи]?сь|остыл[аи]?|взял[аи]?\s+себя\s+в\s+руки\s+и\s+(?:спокойно|деловито|ровно))|как\s+ни\s+в\s+ч[её]м\s+не\s+бывало\s+(?:продолжил|ответил|улыбнул|перешл|заговорил)|словно\s+ничего\s+не\s+(?:случилось|произошло)[^.!?\n]{0,30}(?:спокойно|деловито|улыбнул|продолжил)|быстро\s+взял[аи]?\s+себя\s+в\s+руки\s+и\s+(?:спокойно|деловито|ровно)/iu;
const acuteEmotionRe=/(?:ярост[ьи]|взбесил|вспыли|закричал|крик\s+(?:ужаса|боли)|рыдал[аи]?|разрыдал|заплакал[аи]?|в\s+истерик|трясл[оа]сь\s+от\s+(?:страх|гнев|ужас|обид)|скандал|предательств|ненавиж|отвращени|в\s+шоке|побледнел[аи]?\s+от\s+ужаса|слёзы\s+текли|дрож[аи]\w*\s+от\s+(?:страх|ярост|ужас))/iu;
export const EFFECT_TAG_RE=/\[(ВНУШЕНИЕ|УСТАНОВКА|ЗАКЛАДКА|ПРИКАЗ|ЗАПРЕТ|ТРИГГЕР|ЭФФЕКТ|БИО-СВОЙСТВО|МЕТКА|РУНА|ПЕЧАТЬ|ПРОКЛЯТИЕ|ЧАРЫ|ЗАЧАРОВАНИЕ|РИТУАЛ)\s*:([^\]\n]+)\]/gi;
export function activeInfluencesOf(st,e,modern=isModernSnapshot(st)){
    if(!e)return [];
    const out=[],seen=new Set();
    const push=(key,label)=>{
        const k=String(key||'').toLowerCase().replace(/ё/g,'е').trim();
        if(!k||seen.has(k))return;
        seen.add(k);
        out.push(label);
    };
    const eFirst=firstWord(e.n).toLowerCase();
    const sameFirstCount=(st?.ents||[]).filter(x=>!x.p&&['Characters','Спутники и творения'].includes(x.g)&&firstWord(x.n).toLowerCase()===eFirst).length;
    for(const fx of (st?.fx||[])){
        if(!fx||fx.active===false||!fx.target)continue;
        const match=sameEntityName(fx.target,e.n)||(sameFirstCount<=1&&firstWord(fx.target).toLowerCase()===eFirst);
        if(!match)continue;
        const stageTxt=fx.inPhase0?'Фаза 0':((Number(fx.stage)||0)>0?('Этап '+fx.stage):'активно');
        const cntTxt=(Number(fx.count)||0)>0?(' · срабатываний: '+fx.count):'';
        const noteTxt=fx.note?(' · '+tidy(fx.note).slice(0,80)):'';
        push('fx|'+fx.name,`[${fx.tag||'ЭФФЕКТ'}: «${fx.name}» (${stageTxt}${cntTxt})${noteTxt}]`);
    }
    const checkKeys=new Set(['Установки и внушения','Состояние и место','Экипировка','Внешность и параметры','Особенности физиологии','Изменения физиологии','Отношение к близости','Отношение к герою','Границы','Мысли и мотивы',...Object.keys(e.a||{})]);
    for(const k of checkKeys){
        const val=read(e,k,modern);
        if(typeof val!=='string'||!val.includes('['))continue;
        EFFECT_TAG_RE.lastIndex=0;
        let m;
        while((m=EFFECT_TAG_RE.exec(val))!==null){
            const tag=m[1].toUpperCase();
            const body=tidy(m[2].split('||')[0]).slice(0,95);
            if(!body)continue;
            const head=body.split(/[—–:-]/)[0].trim();
            push(tag+'|'+head,`[${tag}: ${body}]`);
            if(out.length>=6)break;
        }
        if(out.length>=6)break;
    }
    return out;
}
export const hostileTraitRe=/(?:зл(?:ая|ой|ые)|озлобл|враждеб|ненавид|презир|горд|надмен|высокомер|холодн|цинич|брезглив|сварлив|груб(?:ая|ый|ые)|колюч|язвительн|резк(?:ая|ий)|суров|мрачн|замкнут|отстран[её]н|мстительн|упрям|непокор|дерзк|чужакам\s+не\s+верит|не\s+доверя|недоверчив|хозяев\s+презир|пленн|узни|заточ)/iu;
export const captiveGratitudeRe=/[«"„][^»"\n]{0,80}(?:спасибо|благодарю|признательн[аоы]?|ты\s+добр[аы]?|вы\s+добры)[^»"\n]{0,60}[»"”]|(?:прошептал[аи]?|буркнул[аи]?|выдавил[аи]?|тихо\s+сказал[аи]?|поблагодарил[аи]?)[^.!?\n]{0,40}(?:спасибо|благодарн|за\s+(?:хлеб|корк|еду|воду|похл[её]бк|одеял|милост|пощад|забот))|(?:благодарн\w*|признательн\w*|тепл\w*\s+(?:взгляд|благодарн))\s+(?:за\s+(?:хлеб|корк|еду|воду|похл[её]бк|одеял|ужин|обед|завтрак|милост|то,?\s+что\s+не))/iu;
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
        passivity:t.filter(x=>crueltyPassivityRe.test(x)).length,
        therapy:t.filter(x=>therapySpeakRe.test(x)).length,
        quickReset:t.filter(x=>quickResetRe.test(x)).length,
        captiveGratitude:t.filter(x=>captiveGratitudeRe.test(x)).length,
        questions:t.slice(-3).filter(x=>/\?[»"”*\s.]*$/.test(x)).length};
}
function hasHighEmotionalCharge(st,modern){
    const present=new Set(st?.here||[]);
    const emotionValRe=/(?:страх|гнев|стыд|боль|тревог|ярост|обид|отвращ|ужас)[^.;|\n]{0,18}?\(?\s*(\d{1,2})\s*\/\s*(?:7|10)(?!\d)/gi;
    for(const e of npcs(st)){
        if(present.size&&!present.has(e.n))continue;
        const statusBlob=[read(e,'Состояние и место',modern),read(e,'Страх',modern),read(e,'Гнев',modern),read(e,'Стыд',modern),read(e,'Боль',modern)].filter(Boolean).join(' | ');
        for(const m of statusBlob.matchAll(emotionValRe)){
            if(Number(m[1])>=4)return true;
        }
        for(const k of ['Страх','Гнев','Стыд','Боль']){
            const raw=String(read(e,k,modern)||'').trim();
            const sm=/^(\d{1,2})\s*\/\s*(?:7|10)$/.exec(raw);
            if(sm&&Number(sm[1])>=4)return true;
        }
    }
    return false;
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
        const influences=activeInfluencesOf(st,e,modern);
        const hostile=captive||hostileTraitRe.test(basic+' '+scope);
        const line=captive?'в плену: помнит, кто тюремщик; не благодарит за еду/воду/подачки; сохраняет характер':free?'помнит несвободу, держит жёсткие границы':skeptical?'есть причины сомневаться, проверяет слова':attitude;
        const limit=tidy(read(e,'Границы',modern)).slice(0,95);
        const speech=tidy(read(e,'Манера речи',modern)).slice(0,75);
        return {name:e.n,line,limit,speech,captive,hostile,influences,task:flattery.test(text)||leap.test(text)?'':text.slice(0,84),basis:basic.slice(0,150)};
    });
}
export function agencyPrompt(st,view,mode,chat,clean,modern=isModernSnapshot(st)){
    if(mode==='off')return '';
    const here=motives(st,view,modern);
    const h=habits(chat,clean);
    const recentTail=(chat||[]).filter(m=>m&&!m.is_system).slice(-3).map(m=>clean(m.mes||'')).join(' ');
    const influencedHere=here.filter(a=>a.influences?.length);
    const captiveHere=here.some(a=>a.captive)||(st.hwCustody?.active||[]).some(a=>(st.here||[]).includes(a.name));
    const hostileHere=captiveHere||here.some(a=>a.hostile);
    const freeHostileHere=here.some(a=>a.hostile&&!a.influences?.length);
    const cruelScene=crueltyTriggerRe.test(recentTail)||h.passivity>0||captiveHere;
    const emotionalInertia=cruelScene||hasHighEmotionalCharge(st,modern)||acuteEmotionRe.test(recentTail)||h.quickReset>0;
    const multiNpc=here.length>=2;
    if(!here.length&&!h.praise&&!h.permission&&!h.rationalize&&!h.polygraph&&!h.therapy&&!h.quickReset&&!h.captiveGratitude&&!cruelScene&&!/(?:персонаж|собеседник|говорю|спрашиваю|заш[её]л)/i.test(chat.at(-1)?.mes||''))return '';
    const out=[
        'СУБЪЕКТНОСТЬ И ТРЕНИЕ NPC: у каждого NPC свои принципы, мораль, гордость и интересы. СТРОГО ЗАПРЕЩЕНО автоматически соглашаться с героем, сглаживать острые углы или мысленно оправдывать его спорные, эгоистичные или жёсткие поступки («у него были причины», «в его словах есть логика», «он по-своему прав», «вздохнула и уступила»). Если действия или аргументы героя противоречат характеру и принципам NPC — персонаж открыто возражает, отказывает, спорит, осуждает, злится, ставит условия или уходит; даже близкие и союзники не обязаны одобрять его решения. Подчинение вопреки принципам допустимо ТОЛЬКО из-за прямого страха/принуждения (при сохранении внутреннего протеста) либо при наличии в карточке прямого активного тега [ВНУШЕНИЕ]/[УСТАНОВКА]/[ПРИКАЗ] на этот пункт. Не решай новый выбор за игрока.',
        'ЗАПРЕТ «ДЕТЕКТОРА ЛЖИ» И ВЕРЫ НА СЛОВО: у NPC НЕТ телепатии и дара распознавать правду по голосу, глазам, интонации или чутью. КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНЫ штампы «я слышу, что ты не врёшь», «вижу по глазам — говоришь правду», «в твоём голосе нет фальши/лжи», «почувствовала искренность», «поверила на слово». Слова, обещания и объяснения героя для NPC — лишь недоказанная версия; даже когда герой говорит чистую правду, персонаж НЕ знает этого наверняка и естественно сомневается, переспрашивает, ищет подвох, не верит или требует доказательств и гарантий.'
    ];
    const allInfluenced=here.length>0&&influencedHere.length===here.length;
    if(influencedHere.length)out.push('ПРИОРИТЕТ АКТИВНЫХ ВНУШЕНИЙ И ЭФФЕКТОВ (Амброзия, установки, закладки, руны, био-свойства): на присутствующих NPC ниже действуют активные магические эффекты из трекера и карточек — их точные текущие стадии и подробности переданы отдельным блоком в самом конце промпта! Они ИМЕЮТ ВЫСШИЙ ПРИОРИТЕТ над обычным сопротивлением характера в тех вопросах, которые затрагивают. ОБЯЗАТЕЛЬНО ярко проявляй симптомы текущей стадии/фазы эффекта (ломку, тягу, жар, импульсы, подчинение, запреты или внушённые чувства) в теле, поступках и мыслях *«курсивом»* — характер и гордость действуют ТОЛЬКО вне зоны действия эффекта либо выражаются через живой внутренний конфликт с навязанным чувством, но НИКОГДА не отменяют и не ослабляют стадию эффекта.');
    if(cruelScene)out.push('РЕАКЦИЯ НА ЖЕСТОКОСТЬ И НАСИЛИЕ: ЗАПРЕЩЕНА кукольная пассивность, «смиренное принятие» боли/унижения и равнодушие окружающих! Жертва насилия, боли, угроз или унижения инстинктивно дёргается, вырывается, кричит, задыхается от шока, плачет, проклинает, ненавидит или цепенеет в живом ужасе (страх может заставить замолчать, но не стирает боль, шок и ненависть). Свидетели (близкие, семья, слуги, стража, прохожие) НЕ стоят безучастно — они вскидываются, пытаются вмешаться или остановить, закрыть жертву, отшатнуться в ужасе, закричать или позвать помощь в рамках своего характера и статуса. Покорное принятие допустимо ТОЛЬКО при прямом активном [ВНУШЕНИЕ]/[УСТАНОВКА]/[ПРИКАЗ] в карточке (но даже тогда живое тело инстинктивно реагирует на боль).');
    out.push(allInfluenced
        ?'ВЕРНОСТЬ ХАРАКТЕРУ И ЗАПРЕТ БЫСТРОГО СМЯГЧЕНИЯ: вне зоны действия активных внушений и стадий эффектов каждый NPC держит свой характер, темперамент, манеру речи и границы из карточки; там же, где действует Амброзия или активное внушение, их симптомы и директивы имеют безусловный приоритет.'
        :'ВЕРНОСТЬ ХАРАКТЕРУ И ЗАПРЕТ БЫСТРОГО СМЯГЧЕНИЯ: КАЖДЫЙ NPC (свободный или пленный) реагирует строго из своего характера, темперамента, манеры речи и границ в карточке (кроме пунктов, прямо изменённых активным внушением или эффектом). Пара бесед, вежливый тон или мелкая бытовая услуга НЕ ломают базовую натуру персонажа: холодный и циничный остаётся колким и расчётливым, гордый держит дистанцию, недоверчивый ищет подвох, корыстный требует выгоду, робкий уклоняется, вспыльчивый срывается, доброжелательный помогает лишь на своих условиях. Не переводи резких, отстранённых или враждебных персонажей в мягкую вежливость и благодарность ради удобства сцены.');
    if(captiveHere)out.push('СТОЙКОСТЬ ПЛЕННИКОВ И ЗАПРЕТ БЛАГОДАРНОСТИ ЗА ПОДАЧКИ: пленные NPC НЕ смягчаются за пару диалогов и КАТЕГОРИЧЕСКИ НЕ говорят «спасибо» или «благодарю» тюремщику за корку хлеба, воду, одеяло или отсутствие побоев. Еда и вода в неволе — подачка ради выживания, а не доброта: узник берёт её молча, сквозь зубы, с презрением или подозрением на подвох. Страх перед силой рождает настороженность, злость и ненависть — НИКОГДА вежливость или растроганность (кроме прямого активного тега [ВНУШЕНИЕ]/[УСТАНОВКА]/[ПРИКАЗ] или текущей стадии эффекта).');
    if(h.captiveGratitude&&hostileHere&&(freeHostileHere||!influencedHere.length))out.push('СЛОМ НЕУМЕСТНОЙ ВЕЖЛИВОСТИ: в последних ответах враждебный, холодный, гордый или пленный NPC благодарил за мелочь/подачку или внезапно смягчился вопреки характеру — ЖЁСТКО верни его каноническую резкость, дистанцию, презрение и недоверие без «спасибо» и тёплых ноток.');
    if(emotionalInertia)out.push('ЭМОЦИОНАЛЬНАЯ ИНЕРЦИЯ («ОТХОДНЯК»): сильные эмоции (шок, гнев, обида, стыд, страх, отвращение) НЕ выключаются за одну реплику. Даже если тема разговора сменилась или конфликт формально закрыт, осадок тянется дальше — дрожь в руках, сухость, колкости, избегание взгляда, сбитый голос, нежелание подходить близко или внезапный отказ помогать. Персонаж не обязан быстро «остывать» ради удобства сцены.');
    if(multiNpc)out.push('ЭФФЕКТ СВИДЕТЕЛЕЙ И ВЗАИМОДЕЙСТВИЕ МЕЖДУ NPC (в сцене несколько NPC): 1) Тон, дистанция и поведение каждого NPC резко зависят от того, кто ещё видит и слышит сцену (наедине, при семье, слугах, страже или чужаках персонаж держит разные социальные маски ради репутации и субординации; при появлении третьего лица откровенность или враждебность прячутся за внешней ролью). 2) Персонажи не выстраиваются полукругом в ожидании героя — они переглядываются, перебивают друг друга, спорят, шепчутся, что-то скрывают друг от друга и живут со своей бытовой усталостью и незавершёнными делами.');
    if(h.quickReset)out.push('СЛОМ МГНОВЕННОГО СБРОСА ЭМОЦИЙ: в последних ответах NPC слишком быстро «вытирали слёзы» и переходили к деловому тону — удерживай живой эмоциональный осадок и напряжение.');
    if(h.therapy)out.push('СЛОМ «ЯЗЫКА ПСИХОТЕРАПИИ»: в последних ответах NPC проговаривали свои чувства и «границы» как на сеансе у психолога — убери исповеди вслух, показывай переживания через подтекст, защиту, колкость, недомолвки, ложь или уход от ответа.');
    if(h.passivity)out.push('СЛОМ ПАССИВНОСТИ: в последних ответах NPC слишком безропотно принимали жестокость или молча наблюдали — верни живую, острую эмоциональную и физическую реакцию жертвы и свидетелей.');
    if(h.polygraph)out.push('СЛОМ ШАБЛОНА «ДЕТЕКТОРА ЛЖИ»: в последних ответах NPC чудесным образом «слышали/видели» правдивость слов героя и верили на слово — в этом ходе ЖЁСТКО убери любые фразы о «правде в голосе/глазах»; персонаж НЕ может знать, врёт ли герой, и реагирует со здоровым сомнением или проверкой фактов.');
    if(h.rationalize)out.push('АНТИ-ОПРАВДАНИЕ: в последних ответах NPC слишком легко соглашались и оправдывали героя — в этом ходе сломай этот шаблон: сохраняй реальное несогласие, моральное трение и твёрдые границы без самооправдания.');
    if(h.praise)out.push('Исключи похвалу за честность и исключительность героя. Реагируй по делу.');
    if(h.permission||h.questions>=2)out.push('Не заканчивай саму сцену вопросом NPC. Если разрешение не нужно, покажи решение NPC поступком (блок <options> в конце ответа при этом обязателен).');
    if(mode==='slow')out.push('Сближение медленное. Помни прежние мотивы, принципы и обиды.');
    const start=here.length?Math.max(0,view.valid.length)%here.length:0;
    const order=here.slice(start).concat(here.slice(0,start));
    const recent=(chat||[]).filter(m=>m&&!m.is_user&&!m.is_system).slice(-3).map(m=>memoryKey(clean(m.mes||''))).join(' ');
    for(const a of order.slice(0,4)){
        const bits=[];
        if(a.influences?.length)bits.push('АКТИВНЫЕ ВЛИЯНИЯ/ЭФФЕКТЫ (ПРОЯВЛЯТЬ ОБЯЗАТЕЛЬНО): '+a.influences.slice(0,4).join('; '));
        if(a.basis)bits.push('характер: '+a.basis);
        else if(a.line)bits.push(a.line);
        if(a.captive&&!a.influences?.length)bits.push('в плену: не благодарит за подачки, сохраняет характер');
        else if(a.captive)bits.push('в плену: вне зоны действия эффектов сохраняет характер и не благодарит за подачки');
        else if(!a.basis&&a.line)bits.push(a.line);
        if(a.limit&&!a.basis.toLowerCase().includes(a.limit.toLowerCase())&&!recent.includes(memoryKey(a.limit)))bits.push('границы: '+a.limit);
        if(a.speech)bits.push('речь: '+a.speech);
        if(a.task&&!recent.includes(memoryKey(a.task)))bits.push('цель: '+a.task);
        const text=a.name+' — '+bits.join(' · ');
        if(estimateTokens(out.join('\n')+'\n'+text)<=1600)out.push(text);
    }
    return out.join('\n');
}
