// На диске остаются первоначальная схема и архив для восстановления.
// Выбор рабочих полей одинаков для обоих форматов ответа и шаблонов.
import {legacy} from './auto-transfer.js';
import {lifeField,formerLife} from './personal-data.js';
import {fieldName,isPerson,memoryGroup} from './character-memory.js';
import {extraField,items,pets,overlay} from './entity-profiles.js';
import {fieldText,foldField as fold} from './runtime-field.js';
export {current,isModernSnapshot,joinCurrent} from './runtime-field.js';
import {retired} from './retire-fields.js';
import {safeKey} from './transfer-fields.js';

export function replaced(e,name){
    const k=String(name??'').trim().replace(/\s+/g,' ');
    if(!k||lifeField(k)||memoryGroup(k))return false;
    return legacy(e,k)||isPerson(e)&&formerLife.test(k);
}
export function migrated(rules){
    return rules.some(r=>{
        if(r.format===2)return true;
        try{
            const [type,g]=JSON.parse(r.key);
            return type==='tpl'&&replaced({g},r.k);
        }catch{return false;}
    });
}

// Это проекция рабочих шаблонов; сохранённое определение для переноса не меняем.
const core={
    Characters:['Характер и мировоззрение','Знания и источники','Мысли и мотивы','Текущая задача','Личные цели','Связи с другими','Самочувствие и лечение','При себе','Оставлено'],
    'Спутники и творения':['Вид','Связь с хозяином','Текущий приказ','Здоровье','Целостность'],
    'Предметы':['Состояние вещи','Количество','Ношение']
};
const fallbackCore={
    'Характер и мировоззрение':{name:'Характер и мировоззрение',value:'',type:'text',group:'Личность',rule:'Черты характера, принципы, манера речи и границы персонажа.'}
};
export function activeTemplate(t){
    const e={g:t.target_group},attributes=(t.attributes||[]).filter(a=>a&&safeKey(a.name)&&!a.hidden&&!replaced(e,a.name));
    if(!Object.hasOwn(core,e.g))return {...t,attributes};
    const defaults=overlay(e.g==='Characters'?'npc':e.g===pets?'creation':'other');
    // Не переоткрываем поле, скрытое в исходном шаблоне.
    const declared=new Set((t.attributes||[]).filter(Boolean).map(a=>fold(a.name)));
    const extras=new Map(defaults.filter(a=>!declared.has(fold(a.name))).map(a=>[a.name,{...a,hwOptional:false}]));
    for(const [k,def] of Object.entries(fallbackCore))if(!declared.has(fold(k))&&!extras.has(k))extras.set(k,{...def,hwOptional:false});
    return {...t,attributes:[...attributes,...core[e.g].map(k=>extras.get(k)).filter(Boolean)]};
}
export function writable(e,k,schema=[]){
    if(!e||!safeKey(k)||replaced(e,k)||retired(e,k))return false;
    const keyed=fold(k);
    if(Object.entries(e.m||{}).some(([n,m])=>fold(n)===keyed&&m?.hidden)||
        schema.some(a=>fold(a?.name)===keyed&&a.hidden))return false;
    const keys=Object.keys(e.a||{}).filter(n=>fold(n)===keyed);
    if(keys.length>1)return false;
    if(/^(?:holder|lockey)$/i.test(k))return e.g===items;
    return !!(keys.length||schema.some(a=>fold(a?.name)===keyed)||extraField(e,k)||
        isPerson(e)&&(lifeField(k)||fieldName(k)||keyed==='возраст')||
        (['Локации','Установки','Записи'].includes(e.g)&&keyed==='описание'));
}
// Сохраняем одну рабочую подпись при разных вариантах е/ё и регистра.
export function canonicalField(e,k,schema=[]){
    if(!writable(e,k,schema))return '';
    const n=fold(k);
    if(n==='holder'||n==='lockey')return n==='holder'?'holder':'locKey';
    return Object.keys(e.a||{}).find(key=>fold(key)===n)||
        schema.find(a=>fold(a?.name)===n)?.name||extraField(e,k)||fieldName(k)||lifeField(k)||
        (n==='возраст'?'Возраст':n==='описание'?'Описание':k.trim());
}
// Используется расчётами, а не для экспорта. Старые источники не меняются.
export function fieldValue(e,k,{modern=false}={}){
    if(!e||!safeKey(k)||retired(e,k)||modern&&replaced(e,k))return undefined;
    return fieldText(e,k,modern);
}
// Однозначные текстовые названия старых пресетов. Итоги, шкалы и составные
// записи угадывать нельзя. Явное текущее поле из этого ответа всегда главнее.
const aliases=new Map(Object.entries({
    'информированность':'Знания и источники','знания':'Знания и источники',
    'мысли':'Мысли и мотивы','планы':'Личные цели',
    'беременность':'Сведения о беременности'
}));
export function incoming(e,key,all){
    if(!replaced(e,key))return key;
    const target=isPerson(e)&&aliases.get(fold(key));
    if(!target)return '';
    const keys=Object.keys(all||{});
    return !keys.some(k=>fold(k)===fold(target))&&keys.filter(k=>aliases.get(fold(k))===target).length<=1?target:'';
}
const terms=[
    [/Сознание и планы/gi,'Мысли и мотивы; Личные цели'],[/Информированность/gi,'Знания и источники'],
    [/Родство и отношения/gi,'Связи с другими'],[/Здоровье и зависимости/gi,'Самочувствие и лечение'],
    [/Инвентарь и изученная материя/gi,'При себе, Оставлено, Изученная материя'],
    [/Ранг, талант и навыки|Ранг, способности и свойства|Таланты и способности/gi,'реестр развития ledger'],
    [/Привязка и приказы/gi,'Связь с хозяином, Текущий приказ'],[/Целостность и здоровье/gi,'Целостность, Здоровье'],
    [/Состояние и статус/gi,'Состояние вещи'],[/Ориентация и фетиши/gi,'Личные предпочтения'],
    [/Сексуальный опыт/gi,'История близости'],[/Интимная физиология/gi,'Особенности физиологии'],
    [/Сексуальное отношение/gi,'Отношение к близости']
];
export function instructions(text){
    for(const [re,target] of terms)text=text.replace(re,target);
    return text;
}
export const guide='Используй только действующие поля. NPC · Знания и источники, Личные наблюдения, Со слов, Подозрения, Связи с другими, Мысли и мотивы, Текущая задача, Личные цели, Самочувствие и лечение. Спутники · Связь с хозяином, Текущий приказ, Здоровье, Целостность. Вещи · Состояние вещи, Количество, Заряд. Ранги, таланты, уровни, прогресс и счётчики только через ledger по цитате без дублирования в полях.';
