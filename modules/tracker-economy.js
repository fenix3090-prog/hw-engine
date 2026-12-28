import {lifeField} from './personal-data.js';
import {fieldPassage,topic} from './scene-recall.js';
import {estimateTokens,esc} from './utils.js';
import {hashArchiveText} from './archive-v3.js';
import {current,reference} from './runtime-field.js';

const baseSystem='Ты ведёшь учёт RPG. Единственный ответ — JSON фактических изменений. Не пиши рассуждения, пустые секции, старые значения и правила. Не откатывай постоянные свойства. Время строго вперёд или стоит (стоп-кадр, 0 минут). Диалог 1–3 мин, быт до 10, явный пропуск по тексту. Создавай именные сущности со всеми известными полями шаблона, без массовки. В log только имена, факты, обещания и последствия либо "". Контролируй точные сроки, договорённости и «Активные таймеры» без дублей.';
const common=[
    'Состояние и место NPC — Возбуждение, Страх, Стыд, Покорность, Дурман, при необходимости Гнев/Боль. Обычно X/7 (0 покой, 1–2 фон, 3–4 явно, 5–6 сильно, 7 предел), X/10 только при подтверждённом сверхпределе. Спокойные нули опусти, кроме возбуждения в близких сценах.',
    'Сверяй Мир / Время, адреса, слои одежды, опыт и партнёров, зависимости, сроки [ВРЕМЕННО] и [ЗАКЛАДКА]. Утром обновляй раны, задания с дня 4, цикл (1–5, 11–17 риск, у зверолюдок выше фон), беременность X/10 с отцом и стадиями 1–3, 4–6, 7–9, на 10 роды, запись обоим родителям и 3 дня восстановления до исцеления.',
    'Репутация и молва только словами (Имя в народе | Отношение кругов | Свежая молва). Реакции индивидуальны, только на доступные улики и сведения.'
];
function isStockTrackerSystem(s){
    const raw=String(s?.tracker_system||'');
    if(s?.custom_tracker_system)return false;
    return hashArchiveText(JSON.stringify(s?.tracker_system))==='18mn5yc_1ditco9'
        ||(/технический модуль учёта состояния текстовой RPG/i.test(raw)&&/Не выдумывай событий/i.test(raw));
}
function isStockTrackerNotes(s){
    if(s?.custom_tracker_notes)return false;
    if(hashArchiveText(JSON.stringify(s?.tracker_notes))==='hsy6y5_1x4qstq')return true;
    const arr=Array.isArray(s?.tracker_notes)?s.tracker_notes:[];
    return arr.length>=5&&/Уровни состояний/i.test(String(arr[0]||''))&&/Аспект Сознания/i.test(String(arr[1]||''))&&/Аспект Жизни/i.test(String(arr[2]||''));
}
export function isStockHeroTalents(v){
    const raw=String(v||'');
    return hashArchiveText(raw)==='1cyprb1_imf9hf'
        ||(/^7\s+Аспектов\s+Владыки:/i.test(raw.trim())&&/Сознания/i.test(raw)&&/Похищения/i.test(raw)&&raw.length<1200);
}
export function trackerHeader(s,notes,routine,scene='',currentFormat=false){
    const original=isStockTrackerSystem(s);
    const stock=isStockTrackerNotes(s);
    // Не сокращаем пользовательскую редакцию.
    const base=currentFormat?common.map((n,i)=>i===1?
        'Сверяй Мир / Время, адреса, экипировку, ношение, оставленные вещи и подтверждённые сроки. Игровые часы, дни и счётчики ведёт HW. Не переписывай их в свободном тексте; новые подтверждённые изменения передавай один раз через ledger.':n):common;
    const guidance=!stock?s.tracker_notes:routine?base:base.concat(notes.filter((n,i)=>
        i===3 || i===1&&/сознани|внуш|заклад|приказ|мысл|установк|ментал|памят|подчин|телепат/i.test(scene) ||
        i===2&&/плот[иь]|жизн|тело|телес|био|исцел|ожив|здоров|зачати|вылеч|регенер|ранен|трансформ|бессмерт/i.test(scene) ||
        i===4&&/ошейник|табу|корон|реликви/i.test(scene)
    ));
    return (original?baseSystem:s.tracker_system)+'\n'+(guidance||[]).join('\n');
}

const marker='⟪часть⟫';
const important=/состояние|место|локация|адрес|таймер|срок|статус|положение|здоровье|деньги|время|прогресс|оружи|боеприпас|экипиров|одежд|инвентар|снаряжен|припас|запас|топлив/i;
const relevance=(field,q)=>field.toLowerCase().split(/[^а-яёa-z]+/).some(w=>w.length>=5&&q.includes(w.slice(0,5)));
const key=s=>String(s).trim().toLowerCase();
function excerpt(v,n,words){
    const simple=v.replace(/\s*\|\|[^\]\n]+(?=\])/g,'');
    if(simple.length<=n)return marker+' '+simple;
    const relevant=fieldPassage(simple,n,words);
    if(relevant)return marker+' '+relevant;
    const a=Math.floor(n*.53),b=n-a;
    const first=simple.slice(0,a).replace(/\[[^\]]*$/,'').replace(/[\uD800-\uDBFF]$/,'');
    const last=simple.slice(-b).replace(/^[^\[]*?\]/,'').replace(/^[\uDC00-\uDFFF]/,'');
    return first+marker+last;
}
export function cardPlan(requested,tight,scene,smart=false){
    const cap=Math.min(tight?2900:Infinity, [3500,6500,11000].includes(+requested)?+requested:6500);
    const rules=new Map(), partial=new WeakMap(), rows=[], query=String(scene).toLowerCase(),words=topic(scene);
    let reduced=0;
    return {
        partial,
        field(ent,a,v){
            const priority=(important.test(a.name)?9:0)+(relevance(a.name,query)?6:0)+
                (ent.p?2:0)+(v.length<280?3:0)+(/^[А-ЯЁ][а-яё]{2,}/.test(ent.n)&&query.includes(ent.n.split(' ')[0].toLowerCase())?3:0);
            const passive=smart&&(ent.g==='Characters'||ent.p)&&!relevance(a.name,query)&&
                !/характер|цели|план|границы|обязательств|отношени|услови|запрет|зависи|установк|внушен|эффект|состояние|здоровье/i.test(a.name)&&
                !/\[[^\]]+[:|]/.test(v)&&(
                a.name==='Таланты и способности'&&isStockHeroTalents(v)?
                    !/маги|эфир|заклин|рун[ауеы]|чар[аы]|аспект|знан|талант|сверх|похищ|краж|матери|физиолог|способнос|исцеле|плот[иь]|тело|близост|измен/i.test(query):
                lifeField(a.name)||/интимная физиология|сексуальный опыт|ориентация и фетиши/i.test(a.name)?
                    !/близост|интим|физиолог|телес|обнаж|секс|влечен|поцел|страст|рожат|беремен|зачат|цикл|менстру/i.test(query):
                /внешность и параметры|описание и возраст|описание и семья/i.test(a.name)?
                    !/внешн|взгля|смотр|глаз|волос|рост|лицо|лет|семь|возраст|оде[жт]|облик|красив|измен|узна/i.test(query):
                /личные наблюдения|со слов|подозрения|оставлено|привычки/i.test(a.name)&&v.length>410);
            const row={ent,a,v,priority,cost:estimateTokens(v),passive};
            rows.push(row);
            return ()=>'- '+a.name+': '+row.v;
        },
        rules(ent,hints){
            if(!hints.length)return;
            const id=hints.join(' | ');
            if(!rules.has(id))rules.set(id,[]);
            rules.get(id).push(ent.n);
        },
        render(blocks,lines=false){
            const ruleText=Array.from(rules,([text,names])=>'Правила полей · '+names.join(', ')+' — '+text).join('\n');
            const base=estimateTokens(ruleText)+rows.reduce((n,x)=>n+estimateTokens(x.a.name)+2,0);
            let budget=cap-base;
            for(const r of rows){
                r.floor=Math.min(r.cost,r.passive?22:r.priority>=9?105:r.priority>=5?60:26);
                budget-=r.floor;
            }
            rows.sort((a,b)=>b.priority-a.priority||a.cost-b.cost);
            for(const r of rows){
                const extra=r.passive?0:Math.min(Math.max(0,budget),r.cost-r.floor,Math.max(0,(r.priority>=8?1300:690)-r.floor));
                budget-=extra;
                if(r.cost<=r.floor+extra||r.a.meta?.type==='number')continue;
                r.v=excerpt(r.v,Math.max(8,Math.floor((r.floor+extra-3)*3.1)),r.ent.p||r.ent.g==='Characters'?words:null);
                if(!partial.has(r.ent))partial.set(r.ent,new Set());
                partial.get(r.ent).add(key(r.a.name));
                reduced++;
            }
            const list=blocks.map(fn=>fn()).join('\n\n');
            return [ruleText,list,reduced&&lines?'В строке SET для поля '+marker+' укажи только новый факт. Не копируй маркер.':reduced?'Поле '+marker+' показано частично. Не переписывай его целиком. Для нового факта используй {"append":"только добавка"}, для точечной правки {"replace":["точная уникальная старая фраза","новая фраза"]}. Не копируй маркер.':''].filter(Boolean).join('\n');
        },
        get reduced(){return reduced;}
    };
}
// Обрезанное представление живёт лишь до ответа модели. Правка применяется к оригиналу.
export function protectedValue(partial,ent,field,value){
    const limited=partial?.get(ent)?.has(key(field))||partial?.get(ent)?.has('*');
    if(!limited&&!Array.isArray(value?.replace))return value;
    // Match only the active value that the tracker saw. setAttr keeps the old tail verbatim.
    const previous=String(current(ent.a[field])??'');
    if(!previous)return Array.isArray(value?.replace)?previous:value;
    if(Array.isArray(value?.replace)){
        const [from,to]=value.replace;
        if(typeof from!=='string'||typeof to!=='string'||from.trim().length<3||from.includes(marker)||to.includes(marker))return previous;
        const pos=previous.indexOf(from);
        if(pos<0||previous.lastIndexOf(from)!==pos)return previous;
        const before=previous.slice(0,pos);
        if(before.lastIndexOf('[')>before.lastIndexOf(']')||from.includes('[')||from.includes(']'))return previous;
        const proposed=before+to+previous.slice(pos+from.length);
        return reference.test(proposed)?previous:proposed;
    }
    const stubRef=/(?:см\.?\s*(?:прежн|выше|ранее|прошл|исходн)|как\s+(?:прежде|раньше|выше)|без\s+изменений|то\s+же\s+самое|остальное\s+без\s+измен)/i;
    const snapField=/^(?:экипировка|одежда|одежда и снаряжение|оружие и боеприпасы|инвентарь и припасы|снаряжение и припасы|инвентарь|припасы|запасы|топливо|состояние и место|здоровье и раны|здоровье, раны и усталость|усталость и потребности|описание и возраст|описание и роль|описание и прошлое|внешность и параметры|внешность и приметы|отношение к герою|лояльность|деньги|казна|ранг и уровень|слава и репутация)/i;
    if(typeof value==='string'&&value.startsWith(previous))return (value.includes(marker)||stubRef.test(value))?previous:value;
    // Snapshot fields (weapons, inventory, outfit, status, health, profile) must NEVER turn a clipped rewrite into {append}, which duplicates the whole paragraph!
    if(limited&&snapField.test(key(field))&&typeof value==='string'){
        const clean=value.trim();
        if(!clean||clean.includes(marker)||stubRef.test(clean))return previous;
        if(key(field)==='экипировка')return previous;
        return clean.length>=Math.max(40,Math.floor(previous.length*0.55))?clean:previous;
    }
    const add=typeof value==='string'?value:value?.append;
    const parts=[add].flat().filter(t=>typeof t==='string'&&t.trim()&&!t.includes(marker)&&!stubRef.test(t)&&!previous.includes(t.trim()));
    return parts.length?{append:parts}:previous;
}
export function usageNumbers(row,usage){
    if(!usage||typeof usage!=='object')return;
    const input=usage.prompt_tokens??usage.input_tokens??usage.promptTokenCount;
    const output=usage.completion_tokens??usage.output_tokens??usage.candidatesTokenCount;
    const cached=usage.prompt_tokens_details?.cached_tokens??usage.input_tokens_details?.cached_tokens??usage.prompt_cache_hit_tokens??usage.cachedContentTokenCount;
    if(Number.isSafeInteger(input)&&input>0)row.billedInput=input;
    if(Number.isSafeInteger(output)&&output>=0)row.billedOutput=output;
    if(Number.isSafeInteger(cached)&&cached>0&&cached<=input)row.cached=cached;
}
const names={stop:'Отмена',transient:'Сбой сети',json:'Ошибка JSON',limit:'Контекст',rate:'Частота',quota:'Квота',temperature:'Температура',truncated:'Обрезан',incomplete:'Не завершён',empty:'Пустой ответ',auth:'Доступ',profile:'Профиль',other:'Сбой'};
export function usageHtml(log){
    if(!log.length)return '<p>Здесь появятся запросы к технической модели из HW Engine в этом чате после обновления.</p>';
    const total=log.reduce((n,r)=>n+(r.billedInput??r.input),0),approx=log.some(x=>x.billedInput==null);
    const display=x=>'<tr><td>'+esc(x.time)+'</td><td>'+esc(x.name)+(x.attempt?' · повтор':'')+'</td><td>'+
        (x.billedInput??'~'+x.input)+' → '+(x.billedOutput??(x.output==null?'—':'~'+x.output))+
        (x.cached?'<br><small>из кэша '+x.cached+'</small>':'')+'</td><td>'+esc(names[x.result]||x.result)+'</td></tr>';
    return '<details open><summary>Техническая модель · последние попытки ('+log.length+') · '+(approx?'~':'')+total+' входных токенов</summary>'+
        '<div style="overflow:auto"><table style="width:100%"><tr><th>Время</th><th>Задача</th><th>Вход → выход</th><th>Итог</th></tr>'+
        log.map(display).join('')+
        '</table></div><small>Числа без ~ получены из ответа API. С ~ приведена оценка HW по тексту без скрытых рассуждений и дополнений сервера. Здесь только запросы HW за текущий чат, включая неудачные попытки. Журнал очищается при смене чата.</small></details>';
}
