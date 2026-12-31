import {identityKey} from './consistency.js';
import {labelled} from './legacy-parts.js';
import {hits,topic,fieldPassage} from './scene-recall.js';
// Семантика дополнительных полей. Пустые блоки не заводятся.
const sections={
    'Знания и источники':'Личная память','Свойства и ограничения сил':'Личная память',
    'Изученная материя':'Вещи и хранение','Скопированные навыки':'Личная память',
    'Мысли и мотивы':'Личная память','Самочувствие и лечение':'Здоровье и особенности',
    'При себе':'Вещи и хранение','Оставлено':'Вещи и хранение',
    'Личные цели':'Личная память','Обязательства':'Личная память',
    'Личные наблюдения':'Личная память','Со слов':'Личная память','Подозрения':'Личная память',
    'Границы':'Характер и связи','Отношение к герою':'Характер и связи',
    'Привычки':'Характер и связи','Хронические состояния':'Здоровье и особенности',
    'Опорные черты':'Характер и связи','Манера речи':'Характер и связи','Опасения':'Характер и связи',
    'Причины доверия':'Характер и связи','Причины недоверия':'Характер и связи','Связи с другими':'Характер и связи',
    'Текущая задача':'Личная память','Значимые события':'Личная память','Освоенные навыки':'Личная память',
    'Особые приметы':'Здоровье и особенности','Травмы':'Здоровье и особенности','Зависимости':'Здоровье и особенности'
};
export const memoryGroup=k=>Object.hasOwn(sections,k)?sections[k]:'';
export const isPerson=e=>!!e?.p||e?.g==='Characters';
const byName=new Map(Object.keys(sections).map(k=>[k.toLowerCase(),k]));
export const fieldName=k=>byName.get(String(k).trim().toLowerCase());
export const memoryGuide='Люди, set/create по фактам. Экипировка — замени текущим нарядом без append, При себе — несёт, Оставлено — где. Убери прежнее. Чужие вещи запиши владельцу. Различай Личные цели, Текущая задача, Обязательства, Границы, Манера речи, Причины доверия, Причины недоверия. npc_knows с датой и источником. Личные наблюдения ≠ Со слов ≠ Подозрения.';
// Имена дополнительных полей подсказываем, только когда их касается сцена.
const topics=[
    [/матери[ияю]|изученн.*веществ/i,'Изученная материя'],
    [/скопир|похит.*навык/i,'Скопированные навыки'],
    [/самочувств|лечени|выздорав/i,'Самочувствие и лечение'],
    [/обуч|науч|освои|овладе|навык/i,'Освоенные навыки'],
    [/шрам|родим|особая примет|татуир/i,'Особые приметы'],
    [/ранен|травм|ушиб|болезн|исцел|зависим/i,'Травмы, Хронические состояния, Зависимости'],
    [/вспом|воспоминан|прошло[ме]|год.*назад/i,'Значимые события'],
    [/боится|испуг|опасается|опасени|страшно/i,'Опасения'],
    [/ссор|друж|знаком|родств|союзник/i,'Связи с другими'],
    [/привыч|принцип|характер|по натуре/i,'Опорные черты, Привычки']
];
export function guideForScene(text){
    const keys=topics.filter(([re])=>re.test(text)).slice(0,3).map(([,k])=>k);
    return memoryGuide+(keys.length?' При изменении отдельно '+keys.join(', ')+'.':'');
}
export const rebuildGuide='В attributes допустимы ещё поля «'+Object.keys(sections).join('», «')+'». Только подтверждённые данные этого персонажа. Не дублируй их в общем поле. Сохраняй дату события, источник и степень уверенности. Не превращай слух или догадку в знание, намерение в поступок, вежливость в доверие. Не выдумывай пустые характеристики.';
const storage=/^(?:Знания и источники|Скопированные навыки|Изученная материя|Оставлено|Обязательства|Личные наблюдения|Со слов|Подозрения|Привычки|Границы|Хронические состояния|Причины доверия|Причины недоверия|Значимые события|Освоенные навыки|Особые приметы|Связи с другими|Опорные черты)$/;
const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();
// В накопительных полях короткая дельта не должна затереть соседние факты.
// Удаление атомарно по целой строке, без удаления всего абзаца по одному слову.
export function patchFacts(key,old,value){
    if(!memoryGroup(key))return value;
    if(typeof value==='string'&&!storage.test(key))return value;
    const before=String(old??'').trim();
    if(typeof value==='string'&&before&&(value.trim()===before||value.trim().startsWith(before+'\n')))return value;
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
    [/^(?:Сознание и планы|Планы|Мысли|Информированность|Знания|Память|Родство и отношения|Характер и мировоззрение|Здоровье и зависимости|Описание и возраст|Ранг, талант и навыки|Таланты и способности|Внешность и параметры|Описание и семья|История|Биография|Характер|Отношения|Сексуальное отношение|Сексуальный опыт)$/i,[
        [/^(?:опорные черты|черты характера)\s*:\s*\S/i,'Опорные черты'],
        [/^(?:манера речи|стиль речи)\s*:\s*\S/i,'Манера речи'],
        [/^(?:опасения|страхи)\s*:\s*\S/i,'Опасения'],
        [/^причины доверия\s*:\s*\S/i,'Причины доверия'],
        [/^причины недоверия\s*:\s*\S/i,'Причины недоверия'],
        [/^связи с другими\s*:\s*\S/i,'Связи с другими'],
        [/^текущая задача\s*:\s*\S/i,'Текущая задача'],
        [/^(?:значимые события|важные события)\s*:\s*\S/i,'Значимые события'],
        [/^(?:особые приметы|отличительные приметы)\s*:\s*\S/i,'Особые приметы'],
        [/^(?:освоенные навыки|изученные навыки)\s*:\s*\S/i,'Освоенные навыки'],
        [/^травмы\s*:\s*\S/i,'Травмы'],
        [/^зависимости\s*:\s*\S/i,'Зависимости'],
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
// Без явной подписи переносим только прежние однозначные записи о вещах.
// Не делим строки с ярлыком, датой в качестве общей шапки или неясной областью цитаты.
export function splitSections(a,keys=Object.keys(a||{}),blocked=()=>false){
    const out={...a};
    for(const key of keys){
        const rules=groups.find(([re])=>re.test(key))?.[1],v=a?.[key];
        if(!rules||typeof v!=='string'||!v.trim()||blocked(key)||/[\[\]«»"“”]|\|\|/.test(v)&&!worn.test(key))continue;
        if(!worn.test(key)&&/(?:^|\n)\s*(?:\d{4}-\d\d-\d\d|день\s*\d+|со слов [^:\n]+:\s*\n)/i.test(v))continue;
        const keep=[];
        let moved=false;
        for(const line of v.split('\n')){
            if(/[\[\]«»"“”]|\|\||\b\d\d:\d\d/.test(line)){keep.push(line);continue;}
            const parts=labelled(line,next=>rules.some(([re])=>re.test(next)),';|');
            const remains=[];
            const targets=parts.map(piece=>{
                const part=piece.trim();
                if(worn.test(key)&&/(?:^|\s)(?:не|будет|если|раньше|вчера|возможно|завтра|будто|был|была|было|будут|хочет|хотел|планирует)(?:\s|,|$)/i.test(part))return;
                const to=rules.find(([re])=>re.test(part))?.[1];
                if(!to||blocked(to)||typeof out[to]!=='string'&&out[to]!=null)return;
                if(Object.keys(out).some(k=>k!==to&&fieldName(k)===to))return;
                return to;
            });
            // Не отрываем уточнение или отрицание от предшествующего факта.
            if(!worn.test(key)&&targets.some((to,i)=>to&&i+1<parts.length&&!targets[i+1]&&parts[i+1].trim())){
                keep.push(line);continue;
            }
            for(const [i,piece] of parts.entries()){
                const to=targets[i];
                if(!to){remains.push(piece);continue;}
                const fact=piece.trim().replace(new RegExp('^'+to+'\\s*[:—-]\\s*','i'),'').trim();
                if(!fact||/^(?:пусто|нет данных|неизвестно|[—–-]+)[.!]?$/i.test(fact)){remains.push(piece);continue;}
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
export function personFields(e,keys,block){
    if(!isPerson(e)||!e.a)return e?.a||{};
    return splitSections(e.a,keys,k=>!!(block?.(k)||e.m?.[k]?.hidden||e.m?.[k]?.type==='number'||e.m?.[k]?.rule));
}
export function organize(e,keys,chg,block){
    if(!isPerson(e)||!e.a)return;
    const fields=personFields(e,keys,block);
    for(const [k,v] of Object.entries(fields)){
        if(e.a[k]===v)continue;
        if(chg)((chg[e.n]??={})[k]??=String(e.a[k]??'').slice(0,800));
        e.a[k]=v;
    }
}
// Приоритет у конкретного предмета, имени или темы. Журнал и полная карточка не меняются.
export function focusFacts(attrs,scene,cap=450){
    const words=topic(scene);
    const scores=[];
    for(const a of attrs.filter(a=>memoryGroup(a.name))){
        const lines=String(a.value??'').trim().split('\n').filter(l=>l.trim());
        const fieldEntries=[];
        for(const [i,t] of lines.entries()){
            const score=hits(t,words);
            const hasEffectTag=/\[(?:внушение|установка|закладка|приказ|запрет|триггер|эффект|руна|печать|чары|метка|био-свойство|проклятие)\s*:/i.test(t);
            const priority=hasEffectTag?12
                :/^(?:Знания и источники|Значимые события|Отношение к герою|Обязательства)$/i.test(a.name)?6
                :/^(?:Связи с другими|Границы|Текущая задача|Личные цели|Опорные черты|Причины недоверия|Причины доверия|Мысли и мотивы)$/i.test(a.name)?5
                :/^(?:Личные наблюдения|Со слов|Подозрения|Травмы|Зависимости|Самочувствие и лечение|При себе|Манера речи|Опасения)$/i.test(a.name)?3:1;
            fieldEntries.push({a,t,i,score:score*7+priority+i/Math.max(1,lines.length)});
        }
        // Гарантируем приоритет лучшей/свежей строки каждого непустого поля, чтобы одно длинное поле не вытесняло знания и события.
        if(fieldEntries.length){
            const best=fieldEntries.reduce((m,x)=>x.score>m.score?x:m,fieldEntries[0]);
            best.score+=2.5;
            scores.push(...fieldEntries);
        }
    }
    const selected=new Map();
    for(const {a,t,i} of scores.sort((a,b)=>b.score-a.score)){
        const before=selected.get(a)||[];
        const left=cap-(before.length?1:a.name.length+3);
        if(left<20)continue;
        let part=t;
        if(part.length>left){
            if(part.includes('[')||left<65)continue;
            part=fieldPassage(t,left,words)??t.slice(0,left-1).replace(/\s+\S*$/,'')+'…';
        }
        cap=left-part.length;
        before.push({i,part});
        selected.set(a,before);
    }
    return attrs.flatMap(a=>!memoryGroup(a.name)?[a]:selected.has(a)?[{...a,value:selected.get(a).sort((a,b)=>a.i-b.i).map(row=>row.part).join('\n')}]:[]);
}
// Только при перегрузке массовой сцены. Активные эффекты, знания и ограничения остаются.
export function crowdFields(attrs,scene){
    return attrs.filter(a=>!memoryGroup(a.name)||identityKey(a.name)||/характер|знания|событи|связи|мысли|наблюден|со слов|подозрен|зависим|причины недоверия|причины доверия|текущая задача|опорные черты|травмы|услови|запрет|принцип|цели|план|обязательств|границы|отношени|состояние|здоровье|доверие|статус|установк|внушен|эффект/i.test(a.name)||
        /\[[^\]]+[:|]/.test(String(a.value))||a.meta?.rule&&a.meta?.type==='number'||
        a.name.toLowerCase().split(/[^а-яёa-z]+/).some(w=>w.length>=5&&scene.includes(w.slice(0,5))));
}

// Для автоматического перемещения нужны однозначное имя и отдельная строка.
// Речь о «синем шарфе» не должна менять «синий шарф владельца» и строку с чарами.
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
export const memoryFields=Object.keys(sections);
