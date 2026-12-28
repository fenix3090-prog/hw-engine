// Состояние хранится вместе с карточкой. Время — только календарь мира, без системных таймеров.
import {calendarDay} from './chronology.js';
import {isPerson} from './character-memory.js';
import {fieldText,foldField,hiddenField} from './runtime-field.js';

export const types={
    rank:'Ранг и путь',talent:'Талант',skill:'Навык',ability:'Способность',
    body:'Особенность организма',change:'Изменение организма',item:'Предмет и влияние',
    cycle:'Цикл',preg:'Беременность',fertility:'Фертильность',milk:'Лактация',
    pair:'Счётчик по партнёру',relation:'Личное отношение'
};
export const origins=['Врождённое','Изучено','Скопировано','Получено','Заимствовано','Временное','Изъято'];
export const levels=['F','E','D','C','B','A','S','Нет'];
export const personal=k=>!['rank','talent','skill','ability'].includes(k);
export const learnable=k=>k==='skill'||k==='ability';
export const trainable=k=>learnable(k)||k==='talent';
export const perPartner=k=>k==='pair'||k==='relation';
export const timed=k=>trainable(k)||['item','change','milk'].includes(k);
export const eq=(x,y)=>fold(x)===fold(y);
const fold=s=>String(s??'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
const fields=(e,k)=>Object.keys(e?.a||{}).filter(n=>foldField(n)===foldField(k));

const present=x=>x!==undefined&&x!==null&&x!=='';
const check=(x,message)=>{if(!x)throw Error(message);};
export function minute(t){
    const d=calendarDay(t),m=String(t).match(/^\d{1,4}-\d\d-\d\d[ T](\d\d):(\d\d)(?::[0-5]\d)?$/);
    return d==null||!m?null:d*1440+Number(m[1])*60+Number(m[2]);
}
export const asDate=m=>new Date(m*60000).toISOString().slice(0,16).replace('T',' ');
const day=t=>calendarDay(t);
// Читаем только явный возраст владельца карточки. Родство, работа,
// внешний вид, чужие возрасты и длительность событий не доказывают возраст.
const ageCache=new WeakMap();
export function ageInfo(e){
    if(!isPerson(e))return {age:null,adult:false,reason:'other'};
    const ageFields=['Возраст','Описание и возраст','Описание и семья'];
    const a=Object.fromEntries(ageFields.map(k=>[k,fieldText(e,k,true)]));
    const unavailable=ageFields.some(k=>(hiddenField(e,k)||fields(e,k).length>1)&&fields(e,k).some(n=>String(e.a[n]??'').trim()));
    const manual=e.hwSheet?.adult===true&&!unavailable;
    const prev=ageCache.get(e);
    if(prev&&prev.name===e.n&&prev.manual===manual&&prev.unavailable===unavailable&&prev.ageText===a.Возраст&&prev.desc===a['Описание и возраст']&&prev.family===a['Описание и семья'])return prev.info;
    const self=fold(e.n).split(/\s+[—–-]\s+/)[0];
    const numbers=new Set();
    let ambiguous=false;
    const read=(raw,labeled)=>{
        let s=String(raw).trim().replace(/^\s*[:=—–-]?\s*/,'').replace(/^\(\s*/,'');
        if(!s)return;
        if(/^\d{1,4}\s*(?:[-–—/]|или)\s*\d{1,4}(?:\s*(?:лет|год[а]?))?(?:$|[\s,.;!|)\]])/i.test(s)){
            ambiguous=true;
            return;
        }
        if(/^(?:около|примерно|~|на вид|внешне|от\s|до\s|младше|меньше|старше|не более|не меньше|более|[<>])/i.test(s)){
            if(labeled)ambiguous=true;
            return;
        }
        const m=/^(\d{1,4})(?!\d)(?:\s*(лет|год[а]?|г\.)|[-‑]летн(?:ий|яя|ее))?(?=$|[\s,.;!|)\]])/i.exec(s);
        if(!m){if(labeled&&/^\d/.test(s))ambiguous=true;return;}
        const suffix=s.slice(m[0].length).trimStart();
        if(m[0].includes('летн')&&suffix&&!/^[,.;!|)\]]/.test(suffix)&&!fold(suffix).startsWith(self+' '))return;
        if(!labeled&&!m[2]&&!m[0].includes('летн')){
            if(+m[1]<18&&/^\d+\s*[-–—/]\s*\d+\s*(?:лет|год)/i.test(s))ambiguous=true;
            return;
        }
        if(/^(?:[-–—/]\s*\d|или\s*\d|назад|на вид|по виду|внешне|тому|с тех пор|стажа|уч[её]бы|службы|\?)/i.test(suffix)){
            if(labeled)ambiguous=true;
            return;
        }
        if(m[2]&&suffix&&!/^[,.;!|)\](—–-]/.test(suffix)&&!labeled){
            if(+m[1]<18)ambiguous=true;
            return;
        }
        if(!m[2]&&!m[0].includes('летн')&&suffix&&!/^[,.;!|)\]]/.test(suffix)){
            if(labeled)ambiguous=true;
            return;
        }
        if(/^[,.]\d/.test(suffix)){if(labeled)ambiguous=true;return;}
        numbers.add(Number(m[1]));
    };
    for(const k of ageFields){
        const v=String(a[k]??'').trim().replace(/[*\x60]/g,'');
        if(!v)continue;
        if(k==='Возраст'&&!/^возраст/i.test(v))read(v,true);
        for(const m of v.matchAll(/(?:^|[\n|,;.(\[])\s*возраст(?=\s|[:=—–-])\s*/gi)){
            const prefix=fold(v.slice(0,m.index).split(/[\n|;.]/).at(-1));
            if(prefix&&prefix!==self&&/(?:^|\s)(?:доч[ьи]|сын[ау]?|брат[ау]?|сестр[аеы]|мать|матери|отец|отца|реб[её]н[ок]|супруг[аи]?|жена|муж)(?:\s|,|$)/i.test(prefix))continue;
            read(v.slice(m.index+m[0].length),true);
        }
        if(k==='Возраст')continue;
        read(v,false);
        const first=/^([^,;|\n()[\]—–]{1,90}?)\s*(?:[,;|(—–]|\s-\s)\s*([\s\S]*)$/.exec(v);
        if(first&&(self&&fold(first[1])===self||/^(?:мужчина|женщина|девушка|юноша|парень)$/i.test(first[1].trim())))read(first[2],false);
    }
    const age=numbers.size===1?[...numbers][0]:null;
    const reason=numbers.size>1?'conflict':ambiguous||unavailable&&age===null?'ambiguous':age!==null?'known':'unrestricted';
    const info=Object.freeze({age,reason,adult:developed(e)});
    ageCache.set(e,{name:e.n,manual,unavailable,ageText:a.Возраст,desc:a['Описание и возраст'],family:a['Описание и семья'],info});
    return info;
}
export const ageOf=e=>ageInfo(e).age;
export const adult=e=>developed(e);
export const developed=e=>isPerson(e)||e?.g==='Спутники и творения';
export function person(st,n){
    if(!n||typeof n!=='string')return null;
    if(/^\{\{user\}\}$/i.test(n.trim()))return st?.ents?.find(e=>e.p)||null;
    const people=(st?.ents||[]).filter(developed);
    const exact=people.filter(e=>eq(e.n,n));
    if(exact.length)return exact.length===1?exact[0]:null;
    const byName=people.filter(e=>eq(e.n.split(/\s+[—–-]\s+/)[0],n));
    return byName.length===1?byName[0]:null;
}
export const ownRows=e=>e?.hwSheet?.v===1&&Array.isArray(e.hwSheet.rows)?e.hwSheet.rows:[];
export function sheet(e){
    check(developed(e),'Не найдена карточка персонажа.');
    if(!e.hwSheet)e.hwSheet={v:1,rows:[]};
    check(e.hwSheet.v===1&&Array.isArray(e.hwSheet.rows),'Нужна совместимая версия HW для этой карточки.');
    return e.hwSheet;
}
export function rowsFor(st,e){
    const out=[];
    const ok=developed(e);
    for(const r of ownRows(e)){
        if(personal(r.kind)&&!ok)continue;
        if(perPartner(r.kind)&&!person(st,r.partner))continue;
        out.push({owner:e,r});
    }
    if(ok)for(const other of st?.ents||[]){
        if(other===e||eq(other.n,e.n)||!developed(other))continue;
        for(const r of ownRows(other))if(r.kind==='pair'&&eq(r.partner,e.n))out.push({owner:other,r:{...r,partner:other.n}});
    }
    return out;
}
function num(v,lo,hi,title){
    check((typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v.trim()))&&Number.isSafeInteger(+v)&&+v>=lo&&+v<=hi,title+' · нужно целое число от '+lo+' до '+hi+'.');
    return +v;
}
const text=(v,max=150)=>{
    if(!present(v))return '';
    check(typeof v==='string'&&v.trim().length<=max,'Проверь текст. Ограничение · '+max+' символов.');
    return v.trim();
};
function keyRank(v){return /^абсолют$|^вне рангов$/i.test(v)?'Абсолют':num(v,0,10,'Ранг');}
export function validate(st,e,input){
    check(input&&Object.hasOwn(types,input.kind)&&developed(e),'Неизвестный тип записи.');
    const k=input.kind,r={kind:k};
    if(perPartner(k)){
        const other=person(st,input.partner);
        check(other&&other!==e&&other.n!==e.n,'Выбери другую карточку персонажа.');
        r.partner=other.n;
    }
    if(['item','body','change','pair'].includes(k)||trainable(k)){
        r.name=text(input.name,100);
        check(r.name&&!/^(?:нет|неизвестно|[—-])$/i.test(r.name),'Укажи название.');
    }
    for(const a of ['note','source']){
        const v=text(input[a],a==='note'?500:120);
        if(v)r[a]=v;
    }
    r.at=text(input.at||st.time,19);
    if(minute(r.at)!=null)r.at=asDate(minute(r.at));
    check(minute(r.at)!=null&&minute(st.time)!=null&&minute(r.at)<=minute(st.time),'Проверь дату начала. Она должна быть не позже текущего времени мира.');
    if(k==='rank'){
        if(present(input.real))r.real=keyRank(input.real);
        if(present(input.visible))r.visible=keyRank(input.visible);
        if(present(input.standing)){
            check(input.standing==='Абсолют','Проверь особый статус.');
            if(r.real!=='Абсолют')r.standing=input.standing;
        }
        for(const a of ['path','school'])if(present(input[a]))r[a]=text(input[a],90);
        check(present(r.real)||present(r.visible)||r.path||r.school||r.standing,'Укажи ранг или путь.');
    }
    if(k==='pair')r.count=num(input.count,0,999999,'Количество');
    if(k==='cycle'){
        r.period=num(input.period??28,1,365,'Продолжительность');
        r.day=num(input.day,1,r.period,'День цикла');
    }
    if(k==='preg'){
        r.day=num(input.day,1,10,'День беременности');
        if(input.father){
            const name=text(input.father,110);
            const father=person(st,name);
            if(father)check(developed(father),'Проверь данные второго родителя.');
            r.father=father?.n||name;
            check(!eq(r.father,e.n),'Проверь имя второго родителя.');
        }
    }
    if(k==='fertility')r.value=num(input.value,0,100,'Процент');
    if(k==='milk'||k==='relation'){
        r.state=text(input.state,240);
        check(r.state,'Укажи состояние.');
    }
    if(k==='talent'){
        r.grade=levels.find(l=>eq(l,input.grade));
        check(r.grade,'Выбери класс таланта.');
    }
    if(learnable(k)){
        if(present(input.level))r.level=num(input.level,0,10,'Уровень');
        if(present(input.progress))r.progress=num(input.progress,0,99,'Прогресс');
        if(r.level===10)r.progress=0;
        if(present(input.progress)&&!present(r.level))check(false,'Для учёта прогресса укажи уровень.');
    }
    if(trainable(k)){
        if(input.origin){r.origin=origins.find(o=>eq(o,input.origin));check(r.origin,'Проверь происхождение.');}
        for(const a of ['teacher','limits','grim'])if(input[a])r[a]=text(input[a],a==='limits'?280:140);
    }
    if(k==='item'){
        if(input.where)r.where=text(input.where,100);
        if(input.effect)r.effect=text(input.effect,240);
        for(const a of ['arousal','shame'])if(present(input[a])){
            const v=input[a];
            check(/^[+-]?\d+$/.test(String(v))&&Math.abs(Number(v))<=7,'Влияние должно быть целым числом от −7 до +7.');
            if(+v)r[a]=+v;
        }
        if(present(input.minutes))r.minutes=num(input.minutes,0,5256000,'Уже прошло минут');
    }
    if(timed(k)&&input.until){
        r.until=text(input.until,16);
        check(minute(r.until)!=null&&minute(r.until)>minute(r.at),'Срок должен быть позже даты начала.');
    }
    if(r.origin==='Временное')check(r.until,'Укажи дату окончания временной способности.');
    return r;
}
export const dueDay=r=>day(r.at)+10-r.day;
export function activePregnancy(e,time){
    if(!e||!time)return null;
    const rows=ownRows(e);
    for(let i=rows.length-1;i>=0;i--){
        const r=rows[i];
        if(r?.kind!=='preg')continue;
        const x=status(r,time);
        if(x.active)return {r,status:x};
    }
    return null;
}
export function status(r,time){
    const now=minute(time),start=minute(r.at);
    if(now==null||start==null||now<start)return {active:false,label:'До начала записи'};
    const end=Math.min(minute(r.until)??Infinity,minute(r.end)??Infinity);
    const active=now<end;
    const span=day(time)-day(r.at);
    if(r.kind==='preg'&&!(r.end&&day(r.end)<dueDay(r)&&!active)){
        const d=r.day+span,left=10-d;
        const due=asDate(dueDay(r)*1440).slice(0,10);
        if(left<=0)return {active:left> -3,delivered:true,due,remaining:Math.max(0,3+left),
            label:left> -3?'Восстановление · осталось дней '+(3+left):'Роды · '+due};
        return {active:true,due,day:d,label:'День '+d+'/10 · '+(d<4?'ранний срок':d<7?'средний срок':'поздний срок')+' · роды '+due};
    }
    const duration=r.kind==='item'?Math.max(0,(r.minutes||0)+Math.min(now,end)-start):0;
    if(!active)return {active:false,minutes:duration,label:(r.end&&end===minute(r.end)?'Завершено':'Истёк срок')+' · '+asDate(end)};
    if(r.kind==='cycle'){
        const d=(r.day-1+span)%r.period+1;
        return {active:true,day:d,label:'День '+d+'/'+r.period};
    }
    return {active:true,minutes:duration,label:r.kind==='item'?Math.floor(duration/60)+' ч '+duration%60+' мин':''};
}
export function identity(r){
    return JSON.stringify([r.kind,fold(r.partner),fold(r.name)]);
}
export function findRow(st,e,r){
    const candidates=r.kind==='pair'?rowsFor(st,e):ownRows(e).filter(x=>x.kind===r.kind).map(x=>({owner:e,r:x}));
    const key=identity(r);
    return candidates.find(x=>identity(x.r)===key&&
        (status(x.r,st.time).active||['rank','pair','relation','cycle','fertility'].includes(r.kind)));
}
function history(e,time,msg){
    const s=sheet(e);
    (s.log??=[]).push([time,msg]);
}
export function rowTitle(r){
    if(r.kind==='rank')return [r.path,r.school,present(r.real)?'ранг '+r.real:'',r.standing&&'статус '+r.standing,present(r.visible)?'видимый '+r.visible:''].filter(Boolean).join(' · ');
    if(r.kind==='pair')return r.partner+' · '+r.name+' × '+r.count;
    if(r.kind==='relation')return r.partner+' · '+r.state;
    if(r.kind==='fertility')return r.value+'%';
    if(r.kind==='preg')return r.father?'Отец · '+r.father:'';
    if(r.kind==='cycle')return '';
    if(r.kind==='milk')return r.state;
    return [r.name,r.grade,present(r.level)?'ур. '+r.level:'',present(r.progress)?r.progress+'/100':'',r.where,r.effect].filter(Boolean).join(' · ');
}
function nextId(e){
    const s=sheet(e);
    if(!Number.isSafeInteger(s.seq))s.seq=0;
    let id;
    do{id='r'+(++s.seq);}while(s.rows.some(r=>r.id===id));
    return id;
}
export function saveRow(st,e,fields,id='',mode='manual'){
    const old=id&&ownRows(e).find(r=>r.id===id);
    check(!id||old&&fields.kind===old.kind,'Запись изменилась.');
    const r=validate(st,e,fields);
    const s=sheet(e),duplicate=findRow(st,e,r);
    if(r.kind==='preg'){
        for(const other of s.rows.filter(x=>x.kind==='preg'&&x.id!==id)){
            const end=x=>Math.min(day(x.end)??Infinity,dueDay(x)+3);
            check(day(r.at)-r.day+1>=end(other)||day(other.at)-other.day+1>=end(r),'Этот срок пересекается с другой записью беременности или восстановления.');
        }
    }
    check(!duplicate||id&&duplicate.owner===e&&duplicate.r.id===id||old&&!status(old,st.time).active&&!status({...r,end:old.end},st.time).active,'Такая запись уже есть. Открой её для изменения.');
    if(old){
        if(old.end){
            check(minute(old.end)>=minute(r.at),'Дата начала позже завершения.');
            r.end=old.end;
        }
        if(old.steps)r.steps=old.steps;
        if(perPartner(r.kind)&&!eq(r.partner,old.partner))throw Error('Для другого партнёра создай отдельную запись.');
        if(r.kind==='pair'&&r.count!==old.count||r.kind==='relation'&&r.state!==old.state){
            r.updated=st.time;
            const key=r.kind==='pair'?'count':'state';
            if(!r.steps)r.steps=[[old.at,old[key]]];
            r.steps.push([st.time,r[key]]);
        }
        else if(old.updated)r.updated=old.updated;
        if(old.import)r.import=old.import;
        r.id=id;
        if(mode!=='import'&&!eq(rowTitle(r),rowTitle(old))&&!personal(r.kind))
            history(e,st.time,types[r.kind]+' · '+rowTitle(old)+' → '+rowTitle(r));
        s.rows[s.rows.indexOf(old)]=r;
    }else{
        r.id=nextId(e);
        s.rows.push(r);
        if(mode!=='import'&&trainable(r.kind))history(e,st.time,'Получено · '+rowTitle(r));
    }
    return r;
}
export function action(st,e,id,op,args={}){
    const s=sheet(e),r=s.rows.find(x=>x.id===id);
    check(r,'Запись уже изменилась.');
    if(op==='delete'){
        s.rows.splice(s.rows.indexOf(r),1);
        if(!personal(r.kind))history(e,st.time,'Удалено · '+rowTitle(r));
        return;
    }
    check(status(r,st.time).active,'Запись сейчас не действует.');
    if(op==='finish'){
        check(timed(r.kind)||r.kind==='preg'&&!status(r,st.time).delivered,'Запись нельзя завершить.');
        r.end=st.time;
        if(trainable(r.kind))history(e,st.time,'Завершено · '+rowTitle(r));
        return;
    }
    if(op==='train'){
        check(learnable(r.kind),'Выбери навык или способность.');
        check(present(r.level),'Сначала укажи текущий уровень.');
        check(r.level<10,'Уже достигнут максимальный уровень.');
        const points=num(args.points,1,100,'Прогресс'),progress=(r.progress||0)+points;
        const teacher=text(args.teacher,100);
        if(teacher)r.teacher=teacher;
        r.level+=Math.floor(progress/100);
        r.progress=r.level===10?0:progress%100;
        history(e,st.time,r.name+' +'+points+' · ур. '+r.level+(teacher?' · '+teacher:''));
        return;
    }
    check(trainable(r.kind)&&['copy','give','take'].includes(op),'Неизвестная операция.');
    const other=person(st,args.to);
    check(other&&other!==e,'Выбери другого персонажа.');
    const title=op==='copy'?'Скопировано':op==='take'?'Изъято':'Получено';
    const fresh=saveRow(st,other,{...r,at:st.time,origin:title,source:e.n});
    if(op!=='copy')r.end=st.time;
    history(e,st.time,(op==='copy'?'Копия':op==='take'?'Изъято':'Передано')+' · '+r.name+' → '+other.n);
    return fresh;
}


export function parentEvents(st,e){
    const events=[];
    for(const a of st.ents||[]){
        if(!adult(a))continue;
        for(const r of ownRows(a)){
            if(r.kind!=='preg'||(!eq(a.n,e.n)&&!eq(r.father,e.n)))continue;
            const x=status(r,st.time);
            if(x.delivered)events.push({when:x.due,mother:a.n,father:r.father||'не указан',remaining:x.remaining});
        }
    }
    return events;
}
// Календарное состояние вычисляется от даты записи. Повторный просмотр и перевод часов назад не прибавляют дни.
export function calendarEvents(st,from){
    const prev=minute(from),now=minute(st.time);
    if(prev==null||now==null||now<=prev)return [];
    const result=[];
    for(const e of st.ents||[]){
        for(const r of ownRows(e)){
            if(personal(r.kind)&&!adult(e))continue;
            if(r.kind==='preg'){
                const x=status(r,st.time);
                if(!x.delivered)continue;
                if(day(from)<dueDay(r))result.push({t:e.n+' · Роды',d:x.due+' · второй родитель '+(r.father||'не указан')+'. Не придумывай имя ребёнка.'});
                if(day(from)<dueDay(r)+3&&day(st.time)>=dueDay(r)+3)result.push({t:e.n,d:'Завершилось восстановление после родов.'});
            }else if(r.until&&minute(r.until)>prev&&minute(r.until)<=now&&(!r.end||r.end>r.until)&&minute(r.at)<=prev){
                result.push({t:e.n,d:'Завершено · '+(r.name||types[r.kind])+' ('+r.until+')'});
            }
        }
    }
    return result;
}
export function renameLinks(st,from,to){
    for(const e of st.ents||[])for(const r of ownRows(e)){
        for(const k of ['source','teacher','father','partner'])if(r[k]===from)r[k]=to;
    }
}
export function verifySheets(st){
    for(const e of st.ents||[]){
        if(!e.hwSheet)continue;
        const s=sheet(e);
        const ids=new Set();
        for(const r of s.rows){
            check(r&&Object.hasOwn(types,r.kind)&&typeof r.id==='string'&&!ids.has(r.id)&&minute(r.at)!=null,'Повреждён реестр · '+e.n);
            ids.add(r.id);
        }
    }
}
export function summaryLine(r,now,detail=false){
    const current=status(r,now);
    return [types[r.kind],rowTitle(r),current.label,
        ...(detail?[r.origin,r.teacher&&'наставник '+r.teacher,r.limits,r.grim&&'Гримуар · '+r.grim,r.note,r.until&&'до '+r.until]:[])].filter(Boolean).join(' · ');
}


// Поправки рассчитываются поверх базовой шкалы при чтении, не записываются обратно в неё.
export function activeModifiers(e,now){
    if(!adult(e))return '';
    const items=ownRows(e).filter(x=>x.kind==='item'&&status(x,now).active);
    const out=[];
    for(const [k,name] of [['arousal','Возбуждение'],['shame','Стыд']]){
        const mod=items.reduce((sum,r)=>sum+(Number(r[k])||0),0);
        if(!mod)continue;
        const dedicated=fields(e,name).length>0||hiddenField(e,name);
        const scalar=fieldText(e,name,true);
        const retained=fieldText(e,'Состояние и место',true);
        const m=dedicated?/^\s*(\d{1,2})\s*\/\s*(7|10)\s*$/.exec(String(scalar||''))
            :new RegExp(name+'\\s*[:—-]?\\s*\\(?\\s*(\\d{1,2})\\s*\\/\\s*(7|10)(?!\\d)','i').exec(String(retained||''));
        const text=m&&+m[1]<=+m[2]?m[1]+' → '+Math.max(0,Math.min(+m[2],+m[1]+mod))+'/'+m[2]+' ':'';
        out.push(name+' '+text+'('+(mod>0?'+':'')+mod+')');
    }
    return out.join(' · ');
}
