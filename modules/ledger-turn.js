import {liveKey,lifeField} from './personal-data.js';
import {partner as migratedPartner} from './full-records.js';
import {migrationPlan} from './ledger-import.js';
import {activeModifiers,activePregnancy,adult,person,ownRows,status,types,personal,perPartner,learnable,rowsFor,summaryLine,saveRow,action,findRow,calendarEvents,eq,minute} from './person-ledger.js';
import {hashArchiveText} from './archive-v3.js';
import {topic,hits} from './scene-recall.js';
import {current,isModernSnapshot,replaced} from './current-format.js';
import {ledgerReadable,safeLedgerText,reference} from './card-care.js';

const power=/ранг|аур[ауые]|талант|школ[ауые]|навык|обуч|заняти|учени|тренир|осво|изучи|выуч|науч|способност|магич|копир|переда|похит|аспект|владени|мастерств|заклинан|при[её]м[ауоы ]/i;
const bio=/беремен|зачат|родил|рожает|роды|восстановлени|цикл|лактац|фертильн|био-свойств|физиолог|телесн|организм/i;
const intimacy=/близост|интим|секс|игрушк|партн[её]р|оргазм|ласк[аиу]|половой|половая|половую|постел|возбужден|отношени[яе] к/i;
const exclusion=/(?:^|[^\p{L}])(?:не|нет|ранее|вчера|вспомнил[аи]?|помнил[аи]?|рассказал[аи]?|слух|давно|прежде|если|вдруг бы|может|будет|бы|хочет|завтра|вероятно|возможно|наверное|планирует|казалось|показалось)(?=$|[^\p{L}])|[?]|прошло[ме]|сомнева|подозрева|вспомина|раньше|когда-то|задумыва|слышал|поговарив|мечта[ел]|кажется|якобы|неизвестно|говорят/iu;
export function ledgerGuide(scene){
    const rules=[];
    if(power.test(scene))rules.push('rank(real,visible,path,school), talent(name,grade F–S), skill/ability(name,level 0–10,teacher,origin,limits,grim), train(name,points 1–100,teacher), copy/give/take(name,to). Только явное обучение или получение.');
    if(bio.test(scene))rules.push('preg(day,father) только подтверждённое начало, cycle(day,period), fertility(value %), milk(state), body/change(name,note,until). Дни двигает HW.');
    if(intimacy.test(scene))rules.push('18+ pair(partner,name,count) один раз за пару и тип, только прибавка этой сцены, relation(partner,state), item(name,where,effect,until), finish(name).');
    if(!rules.length)return '';
    return '\nТолько новые факты ответа в массиве ledger. Каждая запись содержит who (имя карточки), kind (тип), quote (точная фраза ответа с именем), поля по типу. Без пересказов, планов и повторов в set. '+rules.join(' ');
}
const word=s=>String(s||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
function named(e,quote){
    const first=word(e.n).split(/[\s—-]+/)[0];
    const stem=first.length>4?first.replace(/[аяьй]$/,''):first;
    return word(quote).split(/[^\p{L}\d]+/u).some(t=>t===first||stem.length>=3&&t.startsWith(stem)&&t.length<=stem.length+3);
}
function okProof(e,x,st,narr,opt){
    const q=word(x.quote);
    if(q.length<8||q.length>360||!word(narr).includes(q)||exclusion.test(q))return false;
    const inside=word(narr),at=inside.indexOf(q);
    const start=Math.max(0,inside.lastIndexOf('.',at-1)+1,inside.lastIndexOf('!',at-1)+1,inside.lastIndexOf('?',at-1)+1);
    if(exclusion.test(inside.slice(start,at+q.length)))return false;
    if(inside.slice(at+q.length).trimStart().startsWith('?'))return false;
    if(!named(e,q)&&!(e.p&&/(?:^| )(?:я|ты|вы) /.test(q)))return false;
    if(perPartner(x.kind)){
        const other=person(st,x.partner);
        if(!other||!named(other,q)||!intimacy.test(q))return false;
    }
    if(['copy','give','take'].includes(x.kind)){
        const to=person(st,x.to);
        if(!opt.powerAllowed||!to||!named(to,q))return false;
        const proof={copy:/копир/,give:/переда|дарова/,take:/изъя|похит|забра/};
        if(!proof[x.kind].test(q))return false;
    }
    if(x.kind==='preg'&&(!/подтвер[дж]|забеременел[аи]?|беременн[аоы]?|зачат[аиояе]|зародыш|двойн|плод|установлен[оа]? (?:беремен|зачат)/i.test(q)||/(?:не\s+беременн|не\s+заберемен|будто|если\s+бы|или\s+нет|может\s+быть)/i.test(q)))return false;
    if(x.kind==='milk'&&!/лактац|молоко/.test(q))return false;
    if(x.kind==='cycle'&&!/цикл/.test(q))return false;
    if(x.kind==='fertility'&&!/фертильн/.test(q))return false;
    if(x.kind==='item'&&(!/надел|встав|размест|закреп|надета|использовал/.test(q)||/сня[лт]|убра|извл[её]к/.test(q)))return false;
    if(x.kind==='pair'&&(!/близост|интим|секс|половой|половая|половую/.test(q)||/обсуд|говорил|бесед|отказ|предлага|предлож|думал|решили|собира|хотел/.test(q)))return false;
    if(x.kind==='relation'&&!/отношени|чувств|симпати|влечени/.test(q))return false;
    if(x.kind==='talent'&&!/талант/.test(q))return false;
    if(['skill','ability'].includes(x.kind)&&x.level!=null&&/^\d+$/.test(String(x.level))&&
        !new RegExp('(?:^|\\D)'+Number(x.level)+'(?!\\d)').test(q)){
        // Уровень 1 допустим при явном первом освоении, более высокий нужно подтвердить.
        if(+x.level!==1)return false;
    }
    if(['skill','ability'].includes(x.kind)&&!/обуч|овладел|осво|изучи|выуч|науч|получ|приобр|скопир|изъя|переда|пробуди|открыл/.test(q))return false;
    if(['skill','ability','train','give','take','copy','finish','item'].includes(x.kind)){
        const words=word(x.name).match(/[\p{L}]{3,}/gu)||[];
        if(!words.some(t=>q.includes(t.slice(0,Math.min(t.length,5)))))return false;
    }
    if(x.kind==='rank'&&!/ранг/.test(q))return false;
    if(x.kind==='train'&&!/тренир|обуч|учил|науч|усво|осво|практик|заняти|упражн|прогресс/.test(q))return false;
    if(x.kind==='finish'&&!/сня[лт]|убра|извл[её]к|прекрат|законч/.test(q))return false;
    if(['rank','talent','skill','ability'].includes(x.kind)&&!power.test(q))return false;
    if(['item','pair'].includes(x.kind)&&!intimacy.test(q))return false;
    if(['cycle','fertility','milk','body','change'].includes(x.kind)&&!bio.test(q))return false;
    return true;
}
function integrate(st,e,x){
    const k=x.kind;
    if(['give','take','copy','finish','train'].includes(k)){
        const rows=ownRows(e).filter(r=>eq(r.name,x.name)&&status(r,st.time).active&&
            (k==='train'?learnable(r.kind):k==='finish'?r.kind==='item':!personal(r.kind)));
        if(rows.length!==1)throw Error('Нужно однозначное название');
        action(st,e,rows[0].id,k,x);
        return;
    }
    if(!Object.hasOwn(types,k))throw Error('Проверь тип записи');
    const data={kind:k};
    for(const key of ['name','partner','path','school','grade','real','visible','level','teacher','source','limits','grim','note','day','period','value','state','where','effect','until','father'])
        if(x[key]!==undefined&&x[key]!==null&&x[key]!=='')data[key]=x[key];
    if(k==='talent')data.name||='Основной талант';
    if(perPartner(k))data.partner=person(st,x.partner)?.n||'';
    else delete data.partner;
    if(['rank','cycle','preg','milk','fertility','relation'].includes(k))delete data.name;
    const found=findRow(st,e,data);
    if(k==='pair'){
        const count=Number(x.count??1);
        if(count>1&&!new RegExp('(?:^|\\D)'+count+'(?!\\d)').test(x.quote))throw Error('Количество не подтверждено');
        if(!Number.isInteger(count)||count<1||count>20||typeof x.count==='boolean')throw Error('Проверь количество');
        if(found){
            const r=ownRows(found.owner).find(r=>r.id===found.r.id);
            saveRow(st,found.owner,{...r,count:r.count+count},r.id);
            return;
        }
        data.count=count;
    }
    if(k==='preg'&&data.father){
        const father=person(st,data.father);
        if(!father||!named(father,x.quote))delete data.father;
    }
    if(k==='preg'&&data.day==null)data.day=1;
    if(['preg','cycle'].includes(k)&&+data.day!==1&&!new RegExp('(?:^|\\D)'+Number(data.day)+'(?!\\d)').test(x.quote))throw Error('Проверь дату');
    if(k==='fertility'&&!word(x.quote).includes(String(data.value)+'%'))throw Error('Нужен подтверждённый процент');
    if(['skill','ability','talent'].includes(k)&&typeof x.origin==='string')data.origin=x.origin;
    if(data.until&&typeof data.until==='string'&&minute(data.until)==null)throw Error('Проверь срок');
    if(k==='rank'){
        if(!/повыс|получ|достиг|подня|смен|измен|присво|сниз|подтверд|скрыл|оказал|открыл|показал/.test(word(x.quote)))throw Error('Нет подтверждения изменения ранга');
        for(const n of [data.real,data.visible])if(n!=null&&/^\d+$/.test(String(n))&&!new RegExp('(?:^|\\D)'+Number(n)+'(?!\\d)').test(x.quote))throw Error('Проверь ранг');
        for(const v of [data.real,data.visible])if(v!=null&&!word(x.quote).includes(word(v)))throw Error('Проверь ранг');
    }
    if(found){
        if(!['rank','talent','relation','fertility','milk','preg'].includes(k))return;
        saveRow(st,e,{...found.r,...data},found.r.id);
    }else saveRow(st,e,data);
    if(k==='preg'){
        const activePreg=ownRows(e).find(r=>r.kind==='preg'&&status(r,st.time).active);
        if(activePreg){
            const cur=status(activePreg,st.time);
            e.a??={};
            e.a['Сведения о беременности']=[cur.label,activePreg.father?'отец: '+activePreg.father:'',activePreg.note||''].filter(Boolean).join(' · ');
        }
    }
}
// Резервный протокол SET. Принимаем только однозначные новые записи из изменённого
// поля с прямым подтверждением в ответе. Суммарные старые счётчики не являются прибавкой.
function fromLegacy(st,patch,narrative){
    if(!power.test(narrative)&&!bio.test(narrative))return [];
    const result=[];
    const changes=[...Object.entries(patch.set||{}),...(Array.isArray(patch.create)?patch.create:[]).map(x=>[x.name,x.attributes])];
    for(const [who,attrs] of changes.slice(0,18)){
        const e=person(st,who);
        if(!e||!attrs||!Object.keys(attrs).some(k=>/навык|способности|беремен|физиолог|талант|ранг/i.test(k)))continue;
        const removed=new Set((e.hwRetired||[]).map(r=>word(r.k)));
        const values=Object.fromEntries(Object.entries(attrs).filter(([k])=>!removed.has(word(k))).map(([k,v])=>[k,typeof v==='string'||typeof v==='number'?String(v):typeof v?.append==='string'?v.append:'']));
        const model={...e,a:{Возраст:e.a?.Возраст,'Описание и возраст':e.a?.['Описание и возраст'],'Описание и семья':e.a?.['Описание и семья'],...values}};
        const plan=migrationPlan({time:st.time,ents:[model,...st.ents.filter(x=>x!==e)]},e.n);
        for(const x of plan.out){
            if(x.conflict||x.before||!x.r||!['skill','ability','preg','rank','talent'].includes(x.r.kind))continue;
            for(const q of String(narrative).split(/(?<=[.!?])\s+|\n/).slice(-32)){
                const cmd={...x.r,who:e.n,quote:q};
                if(cmd.kind==='talent'&&!word(q).includes('талант '+word(cmd.grade)))continue;
                if(okProof(e,cmd,st,narrative,{})){
                    result.push(cmd);break;
                }
            }
        }
    }
    return result.slice(0,24);
}
export function applyLedger(st,patch,opt,prev,currentFormat=isModernSnapshot(st)){
    const alerts=calendarEvents(st,prev);
    if(alerts.length)(st.pend??=[]).push(...alerts);
    if(!opt.sourceHash||!opt.narrative)return 0;
    const ledger=Array.isArray(patch.ledger)?patch.ledger.slice(0,24):patch.ledger&&typeof patch.ledger==='object'?[patch.ledger]:[];
    if(!currentFormat&&ledger.length<24){
        try{
            const more=fromLegacy(st,patch,opt.narrative).filter(x=>!ledger.some(y=>eq(y?.who,x.who)&&
                (x.kind===y?.kind||['train','give','copy','take'].includes(y?.kind))&&eq(y?.name,x.name)));
            ledger.push(...more.slice(0,24-ledger.length));
        }
        catch{if(!ledger.length)return 1;}
    }
    if(!ledger.length)return 0;
    const token=hashArchiveText(JSON.stringify([opt.volume||1,opt.chatIdx,opt.sourceHash,opt.userHash]));
    if(st.hwSheetTurn===token)return 0;
    const done=new Set();
    let errors=0;
    for(const x of ledger){
        try{
            const e=person(st,x?.who);
            if(!e||!okProof(e,x,st,opt.narrative,opt)){errors++;continue;}
            const pair=x.kind==='pair',names=pair?[e.n,person(st,x.partner).n].sort():[e.n];
            const key=JSON.stringify([names,x.kind,word(x.name),x.kind==='relation'?word(x.partner):'']);
            if(done.has(key))continue;
            integrate(st,e,x);
            done.add(key);
        }catch{errors++;}
    }
    if(done.size)st.hwSheetTurn=token;
    if(errors)st.hwSheetCheck={t:st.time,count:errors};
    return errors;
}
// Ссылки на действующие реестры выводим только в контексте подходящей сцены.
export function ledgerHint(st,e,scene,cap=300,read=null){
    if(!st?.time||!e)return '';
    const p=power.test(scene),b=bio.test(scene),a=intimacy.test(scene);
    if(!p&&!b&&!a&&!e.hwSheet)return '';
    const topics=topic(scene),lines=[],catalogue=[];
    const overview=/каки[ех]|перечисл|все (?:его |её |мои |свои )?(?:аспект|навык|способност|талант)|что умеет|список/i.test(scene);
    const allowed=(owner,r)=>ledgerReadable(owner,r,read,e);
    const sourceInPrompt=r=>r.import&&String(current(e.a?.[r.import])??'').trim()&&
        (read?read(r.import):!isModernSnapshot(st)||!replaced(e,r.import));
    const modifiers=(!read||!Object.hasOwn(e.a||{},'Состояние и место')||read('Состояние и место'))&&
        ownRows(e).every(r=>r.kind!=='item'||allowed(e,r))&&activeModifiers(e,st.time);
    if(modifiers)lines.push([11,'Временный итог, не прибавляй повторно · '+modifiers]);
    const preg=activePregnancy(e,st.time);
    const candidates=(a?rowsFor(st,e):ownRows(e).map(r=>({owner:e,r}))).filter(({owner,r})=>allowed(owner,r)).map(({r})=>r);
    for(const r of candidates){
        if(preg&&(r.kind==='cycle'||r.kind==='fertility'))continue;
        if(personal(r.kind)&&!adult(e))continue;
        const x=status(r,st.time);
        if(x.label==='До начала записи')continue;
        // «Аспект» есть во всех семи названиях. Само слово не выбирает их все.
        const match=r.name&&hits(r.name.replace(/^Аспект\s+/i,''),topics);
        if(!x.active){
            if(candidates.some(o=>o!==r&&r.kind===o.kind&&eq(r.name,o.name)&&status(o,st.time).active))continue;
            if(match&&['skill','ability','talent','item','change'].includes(r.kind))
                lines.push([7,r.name+' · больше не действует']);
            else if(r.kind==='preg'&&x.delivered&&b)lines.push([4,x.label]);
            continue;
        }
        if(!personal(r.kind)&&!p&&!match)continue;
        if(!personal(r.kind)&&!match&&r.import&&r.kind!=='rank'&&r.level==null&&!r.until&&!r.limits){
            if(!sourceInPrompt(r)){
                if(r.kind==='talent'&&/талант|ранг/i.test(scene))lines.push([7,summaryLine(r,st.time,false)]);
                else if(overview&&r.name&&safeLedgerText(r.name))catalogue.push(r.name);
            }
            continue;
        }
        if(personal(r.kind)&&!a&&!b&&r.kind!=='preg'&&!(r.kind==='item'&&r.effect)&&!match)continue;
        if(perPartner(r.kind)&&!a)continue;
        const checkRank=r.kind==='rank'&&/ранг|аур[ауые]|маскиров|кристалл/i.test(scene);
        const score=checkRank?12:match?10:r.kind==='preg'?9:r.kind==='rank'?8:r.kind==='item'?6:4;
        const showNote=!!r.note&&(match||r.kind==='preg');
        const text=summaryLine(r,st.time,false)+(r.kind==='rank'&&r.visible!=null?' (окружающим только видимый ранг)':'')+
            (r.limits?' · '+r.limits:'')+(r.teacher?' · наставник '+r.teacher:'')+(showNote?' · '+r.note:'');
        lines.push([score,text]);
        if(checkRank&&r.note&&!sourceInPrompt(r))lines.push([5,'Условия ранга · '+r.note]);
    }
    if(catalogue.length)lines.push([6,'Умеет · '+catalogue.join(', ')]);
    let left=cap;
    const out=[];
    for(const [,s] of lines.sort((a,b)=>b[0]-a[0])){
        if(!safeLedgerText(s))continue;
        if(left<22)break;
        const t=s.length<=left?s:s.slice(0,left-1).replace(/\s+\S*$/,'')+'…';
        out.push(t);left-=t.length+3;
    }
    return out.length?'Реестр HW приоритетнее старого текста · '+out.join(' | '):'';
}
export function trackerLedger(st,full,scene,readCard=null){
    const guide=ledgerGuide(scene);
    if(!guide)return '';
    const parts=[];
    let left=850;
    for(const e of full){
        if(left<80)break;
        const text=ledgerHint(st,e,scene,Math.min(210,left-60),readCard?.(e));
        if(!text)continue;
        const line=e.n+' · '+text;
        if(line.length<=left){parts.push(line);left-=line.length+1;}
    }
    return guide+(parts.length?'\n'+parts.join('\n'):'');
}


// Однозначные устаревшие числа заменяем только в представлении для рассказчика.
// Неперенесённые части старых полей, ярлыки и оригиналы для редактирования остаются.
export function liveText(st,e,k,value){
    if(isModernSnapshot(st)){
        if(e&&replaced(e,k))return '';
        value=current(value);
    }
    if(typeof value!=='string')return value;
    const pos=value.search(reference);
    if(pos>=0)return liveText(st,e,k,value.slice(0,pos))+value.slice(pos);
    const personalKey=lifeField(k);
    if(personalKey&&Object.hasOwn(liveKey,personalKey))k=liveKey[personalKey];
    if(!st?.time||!e||!value||!e.hwSheet&&!/^сексуальный опыт$/i.test(k))return value;
    const rows=ownRows(e);
    const preg=activePregnancy(e,st.time);
    const last=kind=>rows.filter(r=>r.kind===kind&&minute(r.at)<=minute(st.time)).at(-1);
    if(/^ранг(?:, талант и навыки|, способности и свойства)?$/i.test(k)){
        const rank=last('rank'),talent=rows.find(r=>r.kind==='talent'&&r.name==='Основной талант'&&status(r,st.time).active);
        if(rank?.real!=null){
            const split=value.search(/видимый[^:|\n]{0,60}:/i);
            const mask=split>=0?value.slice(split):'';
            if(split>=0)value=value.slice(0,split);
            if(/^ранг$/i.test(k)&&/^\d+$/.test(value.trim()))value=String(rank.real);
            value=value.replace(/(^|,\s*)(ранг\s*[:—-]?\s*)\d{1,2}(?!\d)/i,(_m,a,b)=>a+b+rank.real);
            value=value.replace(/(реальный\s*:\s*)(?:вне рангов\s*\/\s*абсолют|\d{1,2})(?!\d)/i,(_m,b)=>b+rank.real);
            if(typeof rank.real==='number'){
                value=value.replace(/(^|\s)(\d{1,2})(?=\s*(?:[-‐‑–—]?\s*(?:го|ого))?\s+ранга)/i,(_m,a)=>a+rank.real);
            }
            value+=mask;
        }
        if(rank?.visible!=null)value=value.replace(/(видим[^:|]{0,60}:\s*[^|.]*?ранг\s*)\d+/i,(_m,b)=>b+rank.visible);
        if(talent)value=value.replace(/(талант\s*[:—-]?\s*)(?:[A-FS]|нет)(?=[\s,.|()]|$)/i,(_m,a)=>a+talent.grade);
    }
    if(/^(?:ранг, (?:талант и навыки|способности и свойства)|навыки|освоенные навыки|способности)$/i.test(k)&&!value.includes('[')){
        value=value.replace(/(^|[|,;\n:]\s*)([^|,;:\n()\d]+?)\s+ур(?:\.|овень)?\s*\d+(?:\s*\/\s*10)?(?:\s*\(?\d+%\)?)?/gi,(chunk,start,name)=>{
            const match=rows.filter(r=>learnable(r.kind)&&eq(r.name,name.trim())&&r.level!=null&&status(r,st.time).active);
            if(match.length!==1)return chunk;
            const r=match[0];
            return start+name+' ур. '+r.level+(r.progress!=null?' ('+r.progress+'%)':'');
        });
    }
    if(/^талант$/i.test(k)&&/^(?:[A-FS]|нет)$/i.test(value.trim())){
        const r=rows.find(x=>x.kind==='talent'&&x.name==='Основной талант'&&status(x,st.time).active);
        if(r)value=r.grade;
    }
    if(!adult(e))return value;
    if(/^сексуальный опыт$/i.test(k)&&value.includes('[')){
        const pairs=rowsFor(st,e).map(x=>x.r).filter(r=>r.kind==='pair'&&status(r,st.time).active);
        return value.replace(/\[с\s+([^:\]\n]+):\s*([^\[\]]+)\]/gi,(all,who,rest)=>{
            const other=person(st,who)||migratedPartner(st,e,who);
            if(!other)return all;
            return '[с '+who+': '+rest.replace(/(^|[,;]\s*)([^0-9—|:()]{1,70}?)(\s*[—–:×-]\s*)(\d+)(?=\s*(?:раз(?:а)?)?\s*(?:[,;]|$))/gi,(m,p,n,d)=>{
                const r=pairs.find(x=>eq(x.partner,other.n)&&eq(x.name,n));
                return r?p+n+d+r.count:m;
            })+']';
        });
    }
    if(!rows.length||!/^(интимная физиология|цикл|беременность|фертильность|лактация|игрушки|интимные предметы)$/i.test(k))return value;
    const one=!/^интимная физиология$/i.test(k);
    return value.split(/(?<!\|)\|(?!\|)/).map(segment=>{
        if(segment.includes('[')||segment.includes('||'))return segment;
        const m=one?['',k,segment.trim()]:/^\s*(цикл|беременность|фертильность|лактация|игрушки|интимные предметы)\s*:\s*(.+?)\s*$/i.exec(segment);
        if(!m)return segment;
        const kind=({'цикл':'cycle','беременность':'preg','фертильность':'fertility','лактация':'milk','игрушки':'item','интимные предметы':'item'})[m[1].toLowerCase()];
        const r=last(kind);
        if(preg&&kind==='cycle'){
            const paused=preg.status.delivered
                ?'приостановлен (восстановление после родов, осталось дней '+preg.status.remaining+')'
                :'приостановлен на время беременности (возобновится после родов и восстановления)';
            return one?('Цикл '+paused):(' '+m[1]+': '+paused+' ');
        }
        if(preg&&kind==='fertility'){
            const note=preg.status.delivered
                ?'восстановление после родов (повторное зачатие временно невозможно)'
                :'сейчас беременна (повторное зачатие невозможно до родов и восстановления)';
            const base=r&&r.value!=null
                ?(r.value+'%')
                :String(m[2]||'')
                    .replace(/(?:[-—–,;:\s]*)(?:риск\s+беременност\w*|вероятност\w*\s+зачати\w*|высок(?:ий|ая)\s+риск|опасные\s+дни|скоро\s+овуляц\w*|овуляц\w*)[^.;|]*/gi,'')
                    .replace(/[—–,;\s.-]+$/,'').trim();
            const outVal=base&&!/^(?:зачатие\s+возможно|фертильн\w*)$/i.test(base)?(base+' · '+note):note;
            return (one?'':' '+m[1]+': ')+outVal+(one?'':' ');
        }
        if(!r)return segment;
        const state=status(r,st.time);
        if(personalKey&&kind==='item'){
            // Сверяем каждую перенесённую строку со своим предметом.
            // Прошедший эффект одного предмета нельзя приписать другому.
            const active=rows.filter(x=>x.kind==='item'&&status(x,st.time).active);
            const summary=x=>[x.name,x.where,x.effect].filter(Boolean).join(' · ');
            return segment.split('\n').map(line=>{
                const name=line.split(';')[0].replace(/^\s*(?:игрушки|интимные предметы)\s*[:—-]\s*/i,'').trim().replace(/\.$/,'');
                if(/^(?:нет|—|-)$/i.test(name))return active.map(summary).join(', ')||'нет';
                const related=rows.filter(x=>x.kind==='item'&&eq(x.name,name)&&minute(x.at)<=minute(st.time));
                if(!related.length)return line;
                const current=related.find(x=>status(x,st.time).active);
                return current?summary(current):name+' · действие завершено';
            }).join('\n');
        }
        if(kind==='item'&&!/^(?:нет|—|-)\.?$/i.test(m[2])&&!rows.some(x=>x.kind==='item'&&eq(m[2].split(';')[0],x.name)))return segment;
        const val=kind==='item'?rows.filter(x=>x.kind==='item'&&status(x,st.time).active).map(x=>x.name).join(', ')||'нет':
            kind==='cycle'?state.label:kind==='preg'?[state.label,r.father&&'отец '+r.father,r.note].filter(Boolean).join(', '):
            kind==='milk'?state.active?r.state:'завершено':r.value+'%';
        if(personalKey&&['cycle','preg','fertility','milk'].includes(kind)&&/\d{4}-\d\d-|вчера|прежде|раньше|до этого|в прошлом/i.test(segment))return segment;
        if(personalKey&&kind==='cycle'&&r.note&&state.active)return val+' · '+r.note;
        return (one?'':' '+m[1]+': ')+val+' ';
    }).join('|').trim();
}

