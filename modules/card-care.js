// Чтение карточек для моделей и World Info. Сохранения и перенос томов
// копируют полное состояние и намеренно не используют это представление.
import {adult,rowsFor,personal,status,summaryLine} from './person-ledger.js';
import {privateAttribute,lifeField} from './personal-data.js';
import {isPerson} from './character-memory.js';
import {safeKey} from './transfer-fields.js';

const key=k=>String(k).trim().toLowerCase().replace(/ё/g,'е');
const technical=/^(?:портрет|изображение|картинка|url|ключ api|пароль|токен доступа|api[_ -]?key|secret|password)$/i;
const unsafe=/data:[\w.+-]+\/|https?:\/\/|<\/?[a-z][^>]*>|[\x00-\x08\x0b\x0c\x0e-\x1f]/i;
export const reference=/^\s*Старая запись «[^»]+» \(актуальность не подтверждена\)/im;
export function reader(e,schema=[],off=()=>false){
    const hidden=new Set(),counts=new Map();
    for(const a of schema)if(a?.hidden)hidden.add(key(a.name));
    for(const [k,v] of Object.entries(e.m||{}))if(v?.hidden)hidden.add(key(k));else if(v?.hidden===false)hidden.delete(key(k));
    for(const r of e.hwRetired||[])hidden.add(key(r.k));
    for(const k of Object.keys(e.a||{}))counts.set(key(k),(counts.get(key(k))||0)+1);
    const limited=isPerson(e)&&!adult(e);
    return k=>!!safeKey(k)&&!technical.test(k)&&!hidden.has(key(k))&&!(counts.get(key(k))>1)&&!off(k)&&
        !(limited&&privateAttribute(k))&&!unsafe.test(String(e.a?.[k]??''));
}
export function view(e,read=reader(e)){
    return {...e,a:Object.fromEntries(Object.entries(e.a||{}).filter(([k])=>read(k)))};
}
export function ledgerLines(st,e,read,personalAllowed=false,cap=1800){
    if(!st?.time||(!e.p&&e.g!=='Characters'&&e.g!=='Спутники и творения'))return [];
    const lines=[];
    for(const {r} of rowsFor(st,e)){
        if(personal(r.kind)&&!personalAllowed||r.import&&!read(r.import)&&Object.hasOwn(e.a||{},r.import))continue;
        if(!status(r,st.time).active)continue;
        const s=summaryLine(r,st.time,false)+(r.kind==='rank'&&r.visible!=null?' (окружающим только видимый ранг)':'');
        if(!s||unsafe.test(s)||s.length>cap)continue;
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
