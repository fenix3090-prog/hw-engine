// Literal, attributed descriptions only. Never infer identity from location, dialogue or an LLM summary.
import {current} from './runtime-field.js';
import {identityKey} from './consistency.js';

const fold=s=>String(s||'').trim().toLowerCase().replace(/ё/g,'е');
const ageWords=new Map([
    ['двадцать',20],['двадцати',20],['тридцать',30],['тридцати',30],['сорок',40],['сорока',40],
    ['пятьдесят',50],['пятидесяти',50],['шестьдесят',60],['шестидесяти',60],['семьдесят',70],
    ['семидесяти',70],['восемьдесят',80],['восьмидесяти',80],['девяносто',90],['девяноста',90]
]);
const look=/^(?:лет\s+(?:на\s+)?|на вид\s+(?:лет\s+)?|около\s+|примерно\s+|приблизительно\s+)(\d{1,3}|[а-яё]+)(?:\s*(?:лет|год[а]?))?$/iu;
const ageRange=/^(?:(?:на вид|примерно|около)\s*[~≈]?|[~≈])\s*(\d{1,3})\s*[-–—]\s*(\d{1,3})(?:\s*(?:лет|года?))?$/iu;
const physique=/^(?:грузн(?:ый|ая)|жилист(?:ый|ая)|худощав(?:ый|ая)|мускулист(?:ый|ая)|плотн(?:ый|ая)|коренаст(?:ый|ая)|стройн(?:ый|ая)|сутул(?:ый|ая)|широкоплеч(?:ий|ая))$/iu;
const shade='(?:сер|голуб|зел[её]н|кар|син|ч[её]рн|рыж|светл|т[её]мн|рус|сед|каштанов)';
const colour=new RegExp('^с ('+shade+')(?:ыми|ими) (глазами|волосами)$','iu');
const ambiguous=/\b(?:OOC|flashback)\b|воспоминан|фл[еэ]шб[еэ]к|во сне|лет назад|год(?:а)? назад|представил|мерещил|по словам|по слухам|если бы|вспомнил|фотографи|на портрете|когда[- ]то был|раньше был|в прошлом|на снимке|показалось|притвор|под маской|иллюзи|грим[ае]|маскиров|в документах|фантази[яи]|день рождения|исполнил(?:ось|ся)|повзрослел|постарел|помолодел/iu;
// An exact age requires a complete present-tense assertion and an explicit
// subject. Never infer it from an approximate appearance or dialogue.
const exactSubject=String.raw`(\p{Lu}[\p{L}'’-]{1,39}(?:\s+\p{Lu}[\p{L}'’-]{1,39}){0,2})`;
const directAge=new RegExp(String.raw`^(?:(?:По паспорту|Согласно паспорту|По документам|На самом деле|В действительности|Сейчас)\s+|(?:(?:Теперь )?было точно известно|Стало известно|Выяснилось|Оказалось|Паспорт подтвердил),\s+что\s+)?${exactSubject}\s+(?:[—–-]\s+)?(?:сейчас\s+)?(\d{1,3})\s+(год|года|лет)$`,'iu');
const namedAge=new RegExp(String.raw`^(?:Настоящий |Реальный |Точный )?возраст\s+${exactSubject}\s*(?:[—–:-])\s*(\d{1,3})\s+(год|года|лет)$`,'iu');
function explicitAge(line){
    const m=line.match(directAge)||line.match(namedAge);
    if(!m||+m[2]<1||!/^\p{Lu}/u.test(m[1]))return;
    if(/(?:примерно|около|почти|якобы|выглядел|было|будет|исполнится|приблизительно|уже|лишь|только|на вид|всего|ещё|еще)(?:\s|$)/iu.test(m[1]))return;
    const age=+m[2],ones=age%10;
    const unit=age%100>=11&&age%100<=14?'лет':ones===1?'год':ones>=2&&ones<=4?'года':'лет';
    if(m[3].toLowerCase()!==unit)return;
    return {subject:m[1].replace(/\s+сейчас$/iu,''),data:{verifiedAge:age,ageText:age+' '+unit},quote:line};
}
function observed(line){
    if(ambiguous.test(line)||/[?«»"“”„<>]/u.test(line))return;
    const exact=explicitAge(line);
    if(exact)return exact;
    const match=line.match(/^([\p{L}][\p{L}'’-]{1,39}(?:\s+\p{Lu}[\p{L}'’-]{1,39}){0,2})\s+(?:[—–-]|выглядел[ао]?)\s+([^.;!\n]{2,360})$/u);
    if(!match)return;
    const data={};
    for(let part of match[2].split(',').slice(0,5)){
        part=part.trim().replace(/^(?:мужчина|женщина|парень|девушка)\s+/iu,'');
        const age=part.match(look),range=part.match(ageRange),feature=part.match(colour);
        if(range){
            const lo=+range[1],hi=+range[2];
            if(data.age||data.range||!lo||lo>=hi||hi>150)return;
            data.range=[lo,hi];
        }else if(age){
            const n=Number(age[1])||ageWords.get(fold(age[1]));
            if(!n||data.age||data.range||n>150)return;
            data.age=n;
        }else if(physique.test(part)){
            if(data.build)return;
            data.build=part.toLowerCase();
        }else if(feature){
            const key=feature[2].startsWith('глаз')?'eyes':'hair';
            if(data[key])return;
            data[key]=feature[1].toLowerCase()+(/^(син|кар)$/iu.test(feature[1])?'ие':'ые');
        }else if(!/^(?:мужчина|женщина|парень|девушка)$/iu.test(part))break;
    }
    if(Object.keys(data).length)return {subject:match[1],data,quote:line};
}
export function observations(entities,narrative){
    const map=new Map(),index=new Map();
    for(const e of entities||[]){
        const name=fold(e?.n);
        if(!name)continue;
        for(const key of new Set([name,name.split(/\s+/)[0]]))index.set(key,index.has(key)?null:e);
    }
    for(const section of String(narrative||'').split(/\r?\n/u)){
        if(/^\s*(?:[—–\-«"„“>]|[^\n:]{1,48}:\s*[«"„“—])/u.test(section)||ambiguous.test(section)||/врал|солгал|лгал|поддел|поддельн|фальшив|вымышлен|неправд|соврал|предполож|неверн|легенд[аеыу]|по слухам/iu.test(section))continue;
        // A quotation can span many sentences. Never treat a sentence inside one as narration.
        if(/[«"„“»”<>]/u.test(section))continue;
        for(const s of section.split(/(?<=[.!?])\s+/u)){
            const hit=observed(s.trim().replace(/[.!]$/u,'').replace(/\*{1,2}/g,''));
            if(!hit)continue;
            const e=index.get(fold(hit.subject));
            if(!e||e.p||e.g!=='Characters'||/[#№]\s*\d/.test(e.n))continue;
            if(!map.has(e)){map.set(e,hit);continue;}
            const prev=map.get(e);
            if(!prev)continue;
            // Compatible observations in separate sentences should not cancel
            // each other. Conflicting readings of a property are inconclusive.
            const both={...prev.data,...hit.data};
            if(Object.keys(prev.data).some(k=>k in hit.data&&JSON.stringify(prev.data[k])!==JSON.stringify(hit.data[k]))){
                map.set(e,null);continue;
            }
            if(both.verifiedAge){delete both.age;delete both.range;}
            else if(both.age&&both.range){map.set(e,null);continue;}
            map.set(e,{...prev,data:both,quote:prev.quote+'. '+hit.quote});
        }
    }
    for(const [e,v] of map)if(!v)map.delete(e);
    return map;
}

const unsure=String.raw`возраст\s+(?:не\s*(?:рассмотрен|уточн[её]н|определ[её]н|установлен|известен)|скрыт)`;
const num=String.raw`\d{1,3}(?:\s*[-–—]\s*\d{1,3})?`;
const estimate=new RegExp('(?:'+[
    String.raw`${unsure}\s*\(\s*(?:на вид|примерно|около)?\s*[~≈]?\s*${num}(?:\s*лет)?\s*\)`,
    String.raw`(?:на вид(?:\s+(?:около|примерно))?|выглядит на|[~≈])\s*(?:лет\s*)?[~≈]?\s*${num}(?:\s*(?:лет|года?))?`,
    String.raw`(?:примерно|около)\s+${num}\s*(?:лет|года?)`,
    String.raw`${unsure}(?!\s*\()`
].join('|')+String.raw`)(?=[ \t]*(?:$|[.;,)\n]))`,'iu');
const exactAge=/(?:^|[ ,(;])(?:возраст\s*[:—-]?\s*(\d{1,3})|(\d{1,3})\s*(?:лет|год[а]?))(?=$|[ .,;)\n])/iu;
const features={
    build:[/телосложение\s+(?:скрыто|не видно|неизвестно|неясно|не рассмотрено|не определено)(?!\p{L})/iu,''],
    eyes:[/(?:цвет глаз|глаза)\s+(?:скрыт[ы]?|не вид(?:ен|ны|но)|неизвест(?:ен|ны)|не рассмотрен[ы]?)(?!\p{L})/iu,'глаза '],
    hair:[/(?:цвет волос|волосы)\s+(?:скрыт[ы]?|не вид(?:ен|ны|но)|неизвест(?:ен|ны)|не рассмотрен[ы]?)(?!\p{L})/iu,'волосы ']
};
function established(key,text){
    const value=String(text??'').trim().replace(estimate,'');
    if(/^возраст$/iu.test(key)&&/^\d{1,3}$/.test(value))return +value;
    const m=value.split(/[.;\n]/u)[0].match(exactAge);
    return m?Number(m[1]||m[2]):null;
}
function once(text,re,value,key){
    const m=text.match(re);
    if(!m||re.test(text.slice(m.index+m[0].length)))return text;
    const left=text.slice(0,m.index);
    // A unitless approximation can also be a weight, price or some other quantity.
    if(re===estimate&&/^[~≈]/u.test(m[0])){
        if(!/(?:^|[,;(]|возраст\s*:?|мужчина|женщина)\s*$/iu.test(left))return text;
        if(!/лет|год/iu.test(m[0])&&!/возраст/iu.test(key+' '+left))return text;
    }
    if(left.lastIndexOf('[')>left.lastIndexOf(']')||/[«"„“]/u.test(left)||/[\p{L}\d]$/u.test(left))return text;
    return left+value+text.slice(m.index+m[0].length);
}
export function observationPlan(st,narrative,fields){
    const result=new Map();
    const direct=observations(st.ents,narrative);
    for(const [e,hit] of direct){
        const attrs=fields(e).filter(x=>identityKey(x.name));
        const confirmed=attrs.map(x=>established(x.name,current(x.value))).find(Boolean);
        const manual=new Set((Array.isArray(st.hwCorrections)?st.hwCorrections:[]).filter(r=>r?.name===e.n).map(r=>r.key));
        const edits=new Map();
        for(const a of attrs){
            const key=a.name,old=current(a.value);
            if(typeof old!=='string'||!old.trim()||a.meta?.hidden||a.meta?.type==='number'||e.m?.[key]?.rule||manual.has(key)||
               st.hwTurnEdits?.profileFields?.includes(JSON.stringify([e.n,key])))continue;
            const head=old.match(/^[^.;\n]*(?:;[^.\n]*)?/u)?.[0]||'';
            if(!head||/вспомина|раньше|когда-то|в прошлом|по словам|со слов|по слухам|(?:сын|доч[ьи]|отец|мат[ьи]|брат|сестра|напарник)(?!\p{L})/iu.test(head))continue;
            let next=head;
            if(hit.data.verifiedAge&&(!confirmed||confirmed===hit.data.verifiedAge)&&/возраст|описание и (?:роль|семья|прошлое)/iu.test(key)&&
               !/не менее|не более|старше|младше/iu.test(head)){
                const simple=/^возраст$/iu.test(key);
                const value=simple?String(hit.data.verifiedAge):hit.data.ageText;
                if(simple&&/^(?:неизвест[её]н|не указан|не определ[её]н|\?)$/iu.test(head.trim()))next=value;
                else next=once(next,estimate,value,key);
            }
            if((hit.data.age||hit.data.range)&&!confirmed&&!/не менее|не более|старше|младше/iu.test(head))
                next=once(next,estimate,(hit.data.range?'на вид '+hit.data.range.join('–'):'на вид около '+hit.data.age)+' лет',key);
            for(const [id,[re,prefix]] of Object.entries(features)){
                if(hit.data[id])next=once(next,re,prefix+hit.data[id]);
            }
            if(next!==head)edits.set(key,{before:old,after:next+old.slice(head.length)});
        }
        result.set(e,{...hit,confirmed,manual,edits});
    }
    return result;
}
export function observedWarnings(st,narrative,read){
    const out=[];
    for(const [e,{data,confirmed}] of observationPlan(st,narrative,e=>Object.entries(read(e)?.a||{}).map(([name,value])=>({name,value})))){
        if(confirmed&&data.verifiedAge&&confirmed!==data.verifiedAge)out.push({
            kind:'age',title:e.n+' · расходятся два значения возраста',
            detail:'По карточке '+confirmed+', в ответе '+data.ageText+'. Сверь источник и дату события.'
        });
        if(confirmed&&data.age&&Math.abs(confirmed-data.age)>5)out.push({
            kind:'age',title:e.n+' · расходятся возраст и впечатление',
            detail:'По карточке '+confirmed+', в описании на вид около '+data.age+'. Возможна разница между внешностью и возрастом. Проверь, соответствует ли она игре.'
        });
    }
    return out;
}

// An observation must not turn into a date of birth or a definite numeric stat in the technical answer.
function qualified(text,n){
    const re=new RegExp('(^|[ ,(;])((?:возраст\\s*[:—-]?\\s*)?'+n+'\\s*(?:лет|года?))(?=$|[ .,;)\\n])','iu');
    const m=text.match(re);
    if(!m||m.index>78||/(?:на вид|внешне|выглядит|возрастом около|около|примерно|через|моложе|старше|свыше|более|уже|ему было|ей было|спустя|почти)\s*$/iu.test(text.slice(0,m.index))||
       /(?:назад|стажа|службы|опыта|работы)/iu.test(text.slice(m.index+m[0].length).trimStart().slice(0,12)))return text;
    return text.replace(re,(_,left)=>left+'на вид около '+n+' лет');
}
export function guardProjection(obs,key,old,proposal){
    if(!obs||!identityKey(key))return proposal;
    if(obs.manual.has(key))return current(old);
    if(obs.data.verifiedAge){
        const prior=established(key,current(old));
        if(prior&&prior!==obs.data.verifiedAge)return current(old);
        if(obs.edits.has(key)){
            const edit=obs.edits.get(key);
            if(typeof proposal!=='string'||/^возраст$/iu.test(key)||proposal.length<Math.max(28,edit.before.length*.5))return edit.after;
        }
        return proposal;
    }
    const age=obs.data.age;
    if(!age&&!obs.data.range)return proposal;
    const value=current(old);
    if(/^возраст$/iu.test(key))return value;
    if(obs.data.range){
        // A range has no exact midpoint. Keep the matching estimate if SET invents one.
        if(typeof proposal==='string'&&established(key,proposal)&&established(key,proposal)!==established(key,value))return value;
        if(proposal?.append&&[proposal.append].flat().some(part=>established(key,part)))return value;
        return proposal;
    }
    if(proposal?.append&&obs.edits.has(key)&&[proposal.append].flat().some(part=>typeof part==='string'&&
        (established(key,part)===age||estimate.test(part))))return obs.edits.get(key).after;
    if(typeof proposal!=='string')return proposal;
    const stored=established(key,value);
    if(obs.confirmed&&established(key,proposal)===age&&obs.confirmed!==age)return value;
    if(stored&&established(key,proposal)!==stored)return value;
    if(!obs.confirmed&&established(key,proposal)===age){
        if(obs.edits.has(key)&&proposal.length<Math.max(32,value.length*.5))return obs.edits.get(key).after;
        return qualified(proposal,age);
    }
    return proposal;
}
// Only qualify an unambiguous assertion in the NEW memory record. Never rewrite an existing entry.
export function qualifyMemories(p,plan){
    const names=new Map();
    for(const obs of plan.values())if(obs.data.age&&!obs.confirmed)names.set(fold(obs.subject),obs.data.age);
    if(!names.size)return;
    const fix=s=>{
        if(typeof s!=='string'||ambiguous.test(s))return s;
        const m=s.match(/^([\p{L}][\p{L}'’-]*(?:\s+\p{Lu}[\p{L}'’-]*){0,2})\s*(?:[—–,:(-]\s*|\s+)(?=(?:мужчина |женщина |возраст\s*[:—-]?\s*)?\d{1,3}\s*(?:лет|года?))/u);
        if(!m||!names.has(fold(m[1])))return s;
        return m[0]+qualified(s.slice(m[0].length),names.get(fold(m[1])));
    };
    if(typeof p.log==='string')p.log=fix(p.log);
    else if(p.log&&typeof p.log==='object')for(const k of ['text','s'])if(typeof p.log[k]==='string')p.log[k]=fix(p.log[k]);
    for(const key of ['npc_knows','anchor_add','lore_add']){
        if(!Array.isArray(p[key]))continue;
        for(const [i,row] of p[key].entries()){
            if(typeof row==='string')p[key][i]=fix(row);
            else for(const k of ['text','s','fact'])if(typeof row?.[k]==='string')row[k]=fix(row[k]);
        }
    }
}
