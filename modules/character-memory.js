// Семантика дополнительных полей. Пустые блоки не заводятся.
const sections={
    'При себе':'Вещи и хранение','Оставлено':'Вещи и хранение',
    'Личные цели':'Личная память','Обязательства':'Личная память',
    'Личные наблюдения':'Личная память','Со слов':'Личная память','Подозрения':'Личная память',
    'Границы':'Характер и связи','Отношение к герою':'Характер и связи',
    'Привычки':'Характер и связи','Хронические состояния':'Личная память'
};
export const memoryGroup=k=>Object.hasOwn(sections,k)?sections[k]:'';
export const isPerson=e=>!!e?.p||e?.g==='Characters';
const byName=new Map(Object.keys(sections).map(k=>[k.toLowerCase(),k]));
export const fieldName=k=>byName.get(String(k).trim().toLowerCase());
export const memoryGuide='Поля людей в set/create. Экипировка — надето, При себе — несёт, Оставлено — вещь и место. Убери прежнее при переносе. Отдельно Личные цели, Обязательства, Границы, Привычки, Отношение к герою, Хронические состояния. Знания через npc_knows с источником. Личные наблюдения ≠ Со слов ≠ Подозрения.';
const storage=/^(?:Оставлено|Обязательства|Личные наблюдения|Со слов|Подозрения|Привычки|Границы|Хронические состояния)$/;
const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();
// В накопительных полях короткая дельта не должна затереть соседние факты.
// Удаление атомарно по целой строке, без удаления всего абзаца по одному слову.
export function patchFacts(key,old,value){
    if(!memoryGroup(key))return value;
    if(typeof value==='string'&&!storage.test(key))return value;
    const before=String(old??'').trim();
    if(typeof value==='string'&&value.trim().startsWith(before)&&before)return value;
    const rows=before.split('\n').filter(Boolean);
    const list=x=>[x].flat().filter(t=>typeof t==='string').flatMap(t=>t.split('\n')).map(t=>t.trim()).filter(Boolean);
    const remove=new Set(list(value?.remove).map(norm));
    const out=rows.filter(t=>!remove.has(norm(t)));
    const seen=new Set(out.map(norm));
    for(const text of list(typeof value==='string'?value:value?.append)){
        if(seen.has(norm(text))||/^(?:[-—–]|нет|неизвестно|отсутствует)[.!]?$/i.test(text)&&before)continue;
        out.push(text);seen.add(norm(text));
    }
    return out.join('\n');
}
const worn=/^(?:Экипировка|Одежда|Наряд)$/i;
const groups=[
    [worn,[
        [/^(?:при себе|в сумке|в карман[ае]х?|нес[её]т с собой|в рюкзаке|в руках|инвентарь)\s*[:—-]\s*\S/i,'При себе'],
        [/^(?:оставлено|снято|хранится|на хранении|лежит|оставил[аи]?|оставлен[аы]?|в шкафу|на столе|на полу)(?:\s*[:—-]\s*|\s+(?:в|на|у|под)\s+)\S/i,'Оставлено'],
        [/^[^.!?[\]]{2,65}\s+(?:лежит|валяется|лежат|оставлен[оаы]?|хранится|висят|висит)\s+(?:на|в|у|под)\s+\S/i,'Оставлено']
    ]],
    [/^(?:Сознание и планы|Планы|Мысли|Информированность|Знания|Память|Родство и отношения|Характер и мировоззрение|Здоровье и зависимости|Описание и возраст)$/i,[
        [/^(?:планы?|цел[ьи]|личные цели|намерения)\s*[:—-]\s*\S/i,'Личные цели'],
        [/^(?:обещани[ея]|обязательства|обещал[аи]?|долги)\s*[:—-]\s*\S/i,'Обязательства'],
        [/^(?:отношение к герою|отношение к игроку)\s*[:—-]\s*\S/i,'Отношение к герою'],
        [/^(?:границы|принципы)\s*[:—-]\s*\S/i,'Границы'],
        [/^привычки\s*[:—-]\s*\S/i,'Привычки'],
        [/^(?:хронические болезни|хронические состояния)\s*[:—-]\s*\S/i,'Хронические состояния'],
        [/^(?:видел[аи]? лично|лично видел[аи]?|личные наблюдения)\s*[:—-]\s*\S/i,'Личные наблюдения'],
        [/^(?:слухи?|слышал[аи]?|пересказ|со слов(?: [^:]+)?)\s*[:—-]\s*\S/i,'Со слов'],
        [/^(?:подозревает|подозрения|догадки|предположения)\s*[:—-]\s*\S/i,'Подозрения']
    ]]
];
// Не разделяем ярлыки ||, прямую речь и неоднозначные абзацы. Не переносим
// догадку с отрицанием, упоминание другого лица или событие в прошедшем времени.
export function splitSections(a,keys=Object.keys(a||{})){
    const out={...a};
    for(const key of keys){
        const rules=groups.find(([re])=>re.test(key))?.[1],v=a?.[key];
        if(!rules||typeof v!=='string'||!v.trim())continue;
        const keep=[];
        let moved=false;
        for(const line of v.split('\n')){
            const parts=/[\[\]«»"“”]|[|]{2}/.test(line)?[line]:line.split(/\s*(?:;|\s\|\s)\s*|(?<=[.!?])\s+(?=[А-ЯЁ])/);
            const remains=[];
            for(const piece of parts){
                const part=piece.trim();
                const to=!/[\[\]«»"“”]|\|\||\b\d\d:\d\d|(?:^|\s)(?:не|будет|если|раньше|вчера|возможно|завтра|будто|был|была|было|будут|хочет|хотел|планирует)(?:\s|,|$)/i.test(part)&&rules.find(([re])=>re.test(part))?.[1];
                if(!to||typeof out[to]!=='string'&&out[to]!=null){remains.push(piece);continue;}
                const fact=part.replace(new RegExp('^'+to+'\\s*[:—-]\\s*','i'),'').trim();
                const prior=String(out[to]||'');
                if(!prior.split('\n').some(x=>norm(x)===norm(fact)))out[to]=[prior,fact].filter(Boolean).join('\n');
                moved=true;
            }
            if(remains.length===parts.length)keep.push(line);
            else if(remains.length)keep.push(remains.join('; '));
        }
        if(moved)out[key]=keep.join('\n').trim();
    }
    return out;
}
export function organize(e,keys,chg){
    if(!isPerson(e)||!e.a)return;
    const fields=splitSections(e.a,keys);
    for(const [k,v] of Object.entries(fields)){
        if(e.a[k]===v)continue;
        if(chg)((chg[e.n]??={})[k]??=String(e.a[k]??'').slice(0,800));
        e.a[k]=v;
    }
}
// Приоритет у конкретного предмета, имени или темы. Журнал и полная карточка не меняются.
export function focusFacts(attrs,scene,cap=450){
    const words=new Set((String(scene).toLowerCase().match(/[а-яёa-z0-9]{4,}/g)||[]).map(w=>w.slice(0,5)));
    const scores=[];
    for(const a of attrs.filter(a=>memoryGroup(a.name))){
        const lines=String(a.value??'').trim().split('\n');
        for(const [i,t] of lines.entries()){
            if(!t.trim())continue;
            const score=(t.toLowerCase().match(/[а-яёa-z0-9]{4,}/g)||[]).reduce((n,w)=>n+Number(words.has(w.slice(0,5))),0);
            const priority=/Границы|Личные цели|Отношение к герою|Обязательства/.test(a.name)?4:/При себе/.test(a.name)?2:0;
            scores.push({a,t,score:score*7+priority+i/lines.length});
        }
    }
    const selected=new Map();
    for(const {a,t} of scores.sort((a,b)=>b.score-a.score)){
        const before=selected.get(a)||'';
        const left=cap-(before?1:a.name.length+3);
        if(left<20)continue;
        let part=t;
        if(part.length>left){
            if(part.includes('[')||left<65)continue;
            part=t.slice(0,left-1).replace(/\s+\S*$/,'')+'…';
        }
        cap=left-part.length;
        selected.set(a,before?before+'\n'+part:part);
    }
    return attrs.flatMap(a=>!memoryGroup(a.name)?[a]:selected.has(a)?[{...a,value:selected.get(a)}]:[]);
}
// Только при перегрузке массовой сцены. Активные эффекты и ограничения остаются.
export function crowdFields(attrs,scene){
    return attrs.filter(a=>/характер|услови|запрет|принцип|цели|план|обязательств|границы|отношени|состояние|здоровье|доверие|статус|установк|внушен|эффект/i.test(a.name)||
        /\[[^\]]+[:|]/.test(String(a.value))||a.meta?.rule&&a.meta?.type==='number'||
        a.name.toLowerCase().split(/[^а-яёa-z]+/).some(w=>w.length>=5&&scene.includes(w.slice(0,5))));
}

// Для автоматического перемещения нужны однозначное имя и отдельная строка.
// Речь о «синем шарфе» не должна менять «синий шарф Лили» и строку с чарами.
export function reconcileObjects(e,touched,chg){
    if(!isPerson(e))return;
    const keys=['Экипировка','При себе','Оставлено'];
    if(!keys.some(k=>touched.has(k)))return;
    const identity=(k,t)=>{
        let part=t.trim().replace(/^(?:надето|на себе|при себе|оставлено)\s*:\s*/i,'');
        if(!part||/[()[\]«»",;|!?]|\b\d|(?:^|\s)(?:не|нет|и|или|под|был[оаи]?|будет|если|для|завтра|вчера)(?:\s|$)/i.test(part))return '';
        if(k==='Оставлено'){
            const match=/^(.+?)(?:\s+[-—–]\s+|\s+(?:в|на|у)\s+)(.+)$/i.exec(part);
            if(!match)return '';
            part=match[1].replace(/\s+(лежит|висит|остал[асьея]+|оставлен[аоы]?|хранится)$/i,'');
        }
        part=norm(part.replace(/\.$/,''));
        return /^[а-яёa-z][а-яёa-z -]{3,48}$/i.test(part)?part:'';
    };
    const entries=[];
    for(const k of keys){
        if(typeof e.a[k]!=='string')continue;
        const old=new Set(String(chg?.[e.n]?.[k]||'').split('\n').map(norm));
        for(const row of e.a[k].split('\n')){
            const id=identity(k,row);
            if(id)entries.push({k,id,row,added:touched.has(k)&&!old.has(norm(row))});
        }
    }
    for(const addition of entries.filter(x=>x.added)){
        const matches=entries.filter(x=>x.id===addition.id);
        if(matches.length!==2)continue;
        const prev=matches.find(x=>!x.added&&x.k!==addition.k);
        if(!prev||e.a[prev.k].includes('||'))continue;
        const prior=e.a[prev.k];
        if(chg)((chg[e.n]??={})[prev.k]??=prior.slice(0,800));
        e.a[prev.k]=prior.split('\n').filter(t=>t!==prev.row).join('\n').trim();
    }
}
