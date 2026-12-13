// Сутки считаются по границам дат мира, независимо от местного времени браузера и номера тома.
const dayMs=86400000;
export function calendarDay(value){
    const m=/^(\d{1,4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::([0-5]\d))?)?$/.exec(String(value??'').trim());
    if(!m||Number(m[4])>23||Number(m[5])>59)return null;
    const d=new Date(0);
    d.setUTCFullYear(+m[1],+m[2]-1,+m[3]);
    if(d.getUTCFullYear()!==+m[1]||d.getUTCMonth()+1!==+m[2]||d.getUTCDate()!==+m[3])return null;
    return d.getTime()/dayMs;
}
const iso=d=>new Date(d*dayMs).toISOString().slice(0,10);
function countDays(n){
    const word=n%100>=11&&n%100<=14?'дней':n%10===1?'день':n%10>=2&&n%10<=4?'дня':'дней';
    return n+' '+word;
}
export function distanceLabel(n){
    if(!Number.isInteger(n))return '';
    if(n===0)return 'сегодня';
    if(n===1)return 'вчера';
    if(n===2)return 'позавчера';
    if(n===-1)return 'завтра';
    if(n===-2)return 'послезавтра';
    return n>0?countDays(n)+' назад':'через '+countDays(-n);
}
export function ageOf(now,when){
    const today=calendarDay(now),then=calendarDay(when);
    return today==null||then==null?null:today-then;
}
const amounts={один:1,два:2,три:3,четыре:4,пять:5,шесть:6,семь:7,неделю:7,восемь:8,девять:9,десять:10};
function references(s){
    const re=/(?:^|[^\p{L}\d])((?:поза)?вчера|сегодня|(?:после)?завтра|(?:(\d{1,4}|один|два|три|четыре|пять|шесть|семь|восемь|девять|десять)\s+(?:день|дня|дней)|неделю|день)\s+назад)(?![\p{L}\d])/giu;
    const hits=new Map();
    for(const m of String(s??'').matchAll(re)){
        const key=m[1].toLowerCase();
        const n=({сегодня:0,вчера:1,позавчера:2,завтра:-1,послезавтра:-2})[key]??
            (m[2]?Number(m[2])||amounts[m[2].toLowerCase()]:key.startsWith('недел')?7:1);
        if(Number.isInteger(n))hits.set(key,n);
        if(hits.size>2)break;
    }
    return hits;
}
// Относительные слова не заменяем внутри самих воспоминаний и цитат.
export function relativeHint(now,when,text){
    const age=ageOf(now,when);
    if(!(age>0)||!text)return '';
    const parts=[];
    for(const [term,n] of references(text)){
        parts.push('«'+term+'» в записи = '+distanceLabel(age+n));
        if(parts.length===2)break;
    }
    return parts.length?' · '+parts.join(', '):'';
}
export function recordLabel(now,when,stamp,text=''){
    const age=ageOf(now,when);
    if(age==null)return 'без даты';
    const raw=String(when).trim();
    let base=raw;
    if(stamp){
        const full=raw.includes(':')?raw:raw+' 00:00';
        base=String(stamp(full));
        if(!raw.includes(':'))base=base.replace(/,? 00:00$/,'');
    }
    return base+' · '+distanceLabel(age)+relativeHint(now,when,text);
}
export function shortWhen(now,when,text=''){
    const age=ageOf(now,when);
    return age==null?'без даты':distanceLabel(age)+relativeHint(now,when,text);
}
export function timeKey(entry){
    return calendarDay(entry?.t)??'';
}
export function campaignDate(start,day){
    const first=calendarDay(start),n=Number(day);
    return first!=null&&Number.isInteger(n)&&n>=1&&n<1000000?iso(first+n-1):'';
}
export function requestedDay(query,now,start){
    const today=calendarDay(now);
    if(today==null)return null;
    const s=String(query??'').toLowerCase();
    const found=new Set();
    for(const n of references(s).values())found.add(today-n);
    for(const m of s.matchAll(/(?:^|[^\d])(\d{4}-\d\d-\d\d)(?!\d)/g)){
        const d=calendarDay(m[1]);if(d!=null)found.add(d);
    }
    for(const m of s.matchAll(/(?:^|[^\p{L}\d])(?:день\s*№?\s*(\d{1,5})|(\d{1,5})(?:-?й)?\s+день)(?![\p{L}\d]|\s+назад|\s+(?:нового\s+|второго\s+|первого\s+)?тома)/giu)){
        const d=calendarDay(campaignDate(start,m[1]||m[2]));if(d!=null)found.add(d);
    }
    if(!/(?:^|[^\p{L}])том(?:е|а|у|ом)?(?![\p{L}])/u.test(s)){
        const ordinals='первый второй третий четвертый пятый шестой седьмой восьмой девятый десятый'.split(' ');
        for(const m of s.replaceAll('ё','е').matchAll(/(?:^|[^\p{L}])(?:в|за)\s+([а-я]+)\s+день(?:\s+игры)?(?![\p{L}]|\s+(?:после|до|пути|дороги|похода|пребывания))/gu)){
            const d=calendarDay(campaignDate(start,ordinals.indexOf(m[1])+1));
            if(d!=null)found.add(d);
        }
    }
    const result=found.size===1?[...found][0]:null;
    // «Сегодня иду на рынок» и планы на завтра не должны заполнять бюджет архивом.
    if(result>today || (result===today&&!/[?？]|помни|помню|было|вспом|случил|произош|утром|вечером|ранее|уже/u.test(s)))return null;
    return result;
}
export function timelineRule(now,start){
    const today=calendarDay(now),first=calendarDay(start);
    if(today==null||first==null)return '';
    const delta=today-first;
    const map=[];
    if(delta>=1)map.push('вчера — день '+delta);
    if(delta>=2)map.push('позавчера — день '+(delta-1));
    if(delta>=3)map.push('день 1 — '+distanceLabel(delta));
    return (map.length?' '+map.join(', ')+'.':'')+' Считай от дат мира. В старом тексте «сегодня» и «вчера» считай от даты записи. Различай событие, рассказ о нём и срок. Без даты не угадывай давность.';
}

// Только явно подписанная дата главы или проверенный диапазон сообщений текущего чата.
// Номер главы, реальное время создания и номера сообщений другого чата ничего не датируют.
export function chapterDate(entry,now,start,snapshot){
    const first=calendarDay(start),today=calendarDay(now);
    if(first==null||today==null)return '';
    const labels=new Set();
    const title=String(entry.title||'').trim(),body=String(entry.body||'').trim();
    const prefix=/^[\s[(«#*]*(?:(?:игровой\s+)?день\s*№?\s*(\d{1,5})(?!\d)|(\d{4}-\d\d-\d\d)(?!\d))/iu;
    for(const raw of [title,body]){
        const m=prefix.exec(raw);
        if(!m)continue;
        if(m[1]&&/^\s*(?:[-–—·,:]\s*)?(?:(?:первого|второго|третьего|нового|текущего)\s+)?том(?:а|\s+\d)(?!\p{L})/iu.test(raw.slice(m[0].length)))return '';
        if(/^\s*(?:[-–—/]\s*(?:день\s*)?\d|(?:и|по|,)\s*(?:день\s*)?\d+(?![\d:]))/iu.test(raw.slice(m[0].length)))return '';
        const value=calendarDay(m[2]||campaignDate(start,m[1]));
        if(value==null||value<first||value>today)return '';
        labels.add(value);
    }
    if(entry.main&&snapshot&&entry.src&&entry.startMsg!=null&&entry.endMsg!=null){
        const a=Number(entry.startMsg),b=Number(entry.endMsg);
        if(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=a){
            const left=calendarDay(snapshot(a,entry.src)),right=calendarDay(snapshot(b,entry.src));
            if(labels.size && [left,right].some(d=>d!=null&&!labels.has(d)))return '';
            if(left!=null&&right!=null){
                if(left!==right||left<first||left>today)return '';
                labels.add(left);
            }
        }
    }
    if(labels.size!==1)return '';
    // Смешанные главы не приписываем одному дню.
    for(const m of body.matchAll(/(?:^|[^\p{L}])(?:день\s*№?\s*(\d{1,5})(?!\d)|(\d{4}-\d\d-\d\d)(?!\d))/giu)){
        if(!labels.has(calendarDay(m[2]||campaignDate(start,m[1]))))return '';
    }
    if(/(?:^|[^\p{L}])день\s*№?\s*\d{1,5}\s*(?:[-–—/]|и|по|,)\s*(?:день\s*)?\d+(?![\d:])/iu.test(body))return '';
    return iso([...labels][0]);
}


// При прореживании HW удаляет часть снимков, но сохраняет привязанные к ответам узлы истории.
// Индексы отсоединённого тома нельзя использовать в текущем чате.
export function sceneIndex(view) {
    const dates=new Map();
    for(const {n} of view?.valid||[]){
        if(n.detached||!Number.isInteger(n.idx)||!n.hash||calendarDay(n.t)==null)continue;
        if(!dates.has(n.idx))dates.set(n.idx,{hash:'v2:'+n.hash,time:n.t});
        else if(dates.get(n.idx)?.time!==n.t)dates.set(n.idx,null);
    }
    return dates;
}
export function sceneTime(m,i,verified,index){
    if(!m||m.is_user||/^\[ТОМ\s+\d+/i.test(String(m.mes||'').trimStart()))return '';
    if(m.extra?.hw_src)return verified(m,m.extra.hw_src)?m.extra?.hw_state?.time||'':'';
    const node=index?.get(i);
    return node&&verified(m,node.hash)?node.time:'';
}

// Помечаем только точные копии ответов со сверенным снимком. Содержание чата и подписи
// не меняются. Пересказ старого тома может объединять много дней, поэтому не датируем его целиком.
export function markSceneDates(wire,chat,now,stamp,verified,skip=[],index){
    if(!Array.isArray(wire)||!Array.isArray(chat)||wire===chat||calendarDay(now)==null)return 0;
    if(!wire.some(m=>m?.role==='system'&&typeof m.content==='string'&&m.content.includes('[Сейчас День ')))return 0;
    if(wire.some(m=>m?.role==='assistant'&&typeof m.content==='string'&&m.content.startsWith('[HW · конец сцены · ')))return 0;
    const pool=new Map();
    const clean=x=>String(x||'').replace(/\n*<options>[\s\S]*?(?:<\/options>|$)/gi,'').trim();
    for(let i=chat.length-1;i>=Math.max(0,chat.length-80);i--){
        const m=chat[i];
        if(!m||m.is_user||m.is_system)continue;
        const key=clean(m.mes);
        if(key.length<12||/^\[ТОМ\s+\d+/i.test(key))continue;
        const t=sceneTime(m,i,verified,index);
        if(pool.has(key)||skip.some(([a,b])=>i>=a&&i<=b)||!(ageOf(now,t)>0)){
            pool.set(key,null);continue;
        }
        pool.set(key,t);
    }
    const seen=new Set();
    for(let i=wire.length-1;i>=0&&seen.size<3;i--){
        const m=wire[i];
        if(m?.role!=='assistant'||typeof m.content!=='string'||m.content.startsWith('[HW · '))continue;
        const t=pool.get(clean(m.content)),d=calendarDay(t);
        if(d==null||seen.has(d))continue;
        wire[i]={...m,content:'[HW · конец сцены · '+recordLabel(now,t,stamp)+']\n'+m.content};
        seen.add(d);
    }
    return seen.size;
}

