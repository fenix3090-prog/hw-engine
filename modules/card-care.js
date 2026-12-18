// Чтение карточек для моделей и World Info. Сохранения и перенос томов
// копируют полное состояние и намеренно не используют это представление.
import {adult,rowsFor,personal,status,summaryLine} from './person-ledger.js';
import {privateAttribute,lifeField} from './personal-data.js';
import {isPerson} from './character-memory.js';
import {safeKey} from './transfer-fields.js';
import {current} from './runtime-field.js';
export {reference} from './runtime-field.js';

const key=k=>String(k).trim().toLowerCase().replace(/ё/g,'е');
const technical=/^(?:портрет|изображение|картинка|url|ключ api|пароль|токен доступа|api[_ -]?key|secret|password)$/i;
const unsafe=/data:[\w.+-]+\/|https?:\/\/|<\/?[a-z][^>]*>|[\x00-\x08\x0b\x0c\x0e-\x1f]/i;
export function reader(e,schema=[],off=()=>false,{currentOnly=false,ledgerOff=off,forEntity}={}){
    const hidden=new Set(),counts=new Map(),values=new Map();
    for(const a of schema)if(a?.hidden)hidden.add(key(a.name));
    for(const [k,v] of Object.entries(e.m||{}))if(v?.hidden)hidden.add(key(k));else if(v?.hidden===false)hidden.delete(key(k));
    const retired=new Set((e.hwRetired||[]).map(r=>key(r.k)));
    for(const [k,value] of Object.entries(e.a||{})){
        const n=key(k);
        counts.set(n,(counts.get(n)||0)+1);values.set(n,value);
    }
    const limited=isPerson(e)&&!adult(e);
    const allowed=(k,value)=>!!safeKey(k)&&!technical.test(k)&&!hidden.has(key(k))&&!(counts.get(key(k))>1)&&
        !(limited&&privateAttribute(k))&&!unsafe.test(String((currentOnly?onlyCurrent(value):value)??''));
    const read=k=>allowed(k,e.a?.[k])&&!retired.has(key(k))&&!off(k);
    // Import records have their own content. Allow only the provenance gate here:
    // never select source prose, and distinguish a merely superseded label from a hidden field.
    read.ledgerSource=k=>{
        const n=key(k);
        if(!allowed(k,values.get(n)))return false;
        // A physically removed field is only provenance for a successfully migrated row.
        // If a retired field still has a raw value, do not allow it to surface.
        return retired.has(n)?!counts.has(n):!ledgerOff(k);
    };
    read.forEntity=forEntity;
    return read;
}
export function ledgerReadable(owner,r,read,subject=owner){
    if(!r.import)return true;
    const source=owner===subject?read:read?.forEntity?.(owner);
    if(source?.ledgerSource)return source.ledgerSource(r.import);
    const allowed=reader(owner).ledgerSource(r.import);
    return allowed&&(!source||!Object.hasOwn(owner.a||{},r.import)||source(r.import));
}
export const safeLedgerText=s=>!unsafe.test(s)&&current(s)===s;
function onlyCurrent(value){
    const active=current(value);
    return active===value?value:active.trimEnd();
}
export function view(e,read=reader(e),{currentOnly=false}={}){
    return {...e,a:Object.fromEntries(Object.entries(e.a||{}).filter(([k])=>read(k))
        .map(([k,v])=>[k,currentOnly?onlyCurrent(v):v]))};
}
export function ledgerLines(st,e,read,personalAllowed=false,cap=1800){
    if(!st?.time||(!e.p&&e.g!=='Characters'&&e.g!=='Спутники и творения'))return [];
    const lines=[];
    for(const {owner,r} of rowsFor(st,e)){
        if(personal(r.kind)&&!personalAllowed||!ledgerReadable(owner,r,read,e))continue;
        if(!status(r,st.time).active)continue;
        const s=summaryLine(r,st.time,false)+(r.kind==='rank'&&r.visible!=null?' (окружающим только видимый ранг)':'');
        if(!s||!safeLedgerText(s)||s.length>cap)continue;
        lines.push(s);cap-=s.length+1;
    }
    return lines;
}
const scalar=/^(?:Возраст|Ранг|Ранг и путь|Ранг, талант и навыки|Ранг, способности и свойства|Талант|Навыки|Способности|Таланты и способности|Состояние и место|Адрес|Местоположение|Локация|Положение|Владелец и место|Экипировка|При себе|Текущая задача|Текущий приказ|Хозяин|Создатель|Текущее время|Количество|Здоровье|Целостность|Заряд|Прочность|Запас сил|Дозы|Страницы|Прочитано страниц|До какого дня|Ориентация|Сведения о (?:беременности|цикле|фертильности|лактации))$/i;
export function fixed(e,k,v=e.a?.[k]){
    return scalar.test(k)||/^(?:Описание и возраст|Описание и семья)$/i.test(k)&&/\d|возраст/i.test(v)||
        e.m?.[k]?.type==='number'||typeof v==='number'||!!e.m?.[k]?.rule;
}
export function eligible(e,k,v,meta={}){
    return typeof v==='string'&&v.trim()&&meta.type!=='number'&&!meta.hidden&&!fixed(e,k,v)&&
        !/\{\{|\}\}|\[\[|\]\]/.test(v)&&!unsafe.test(v);
}
export function formatHint(k){
    if(lifeField(k))return 'Только текст этой записи. Текущие показатели и счётчики ведутся отдельно.';
    if(/знания|со слов|наблюдени|подозрен|память|событи/i.test(k))return 'Сохрани источник, время, степень уверенности и круг осведомлённых.';
    if(/довер|обязательств|цели|мотив|связи|границ/i.test(k))return 'Сохрани причину, адресата, условие, срок и статус.';
    if(/способност|навык|сил|талант/i.test(k))return 'Сохрани название, происхождение, уровень и ограничения.';
    return '';
}
