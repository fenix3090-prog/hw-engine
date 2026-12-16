// На диске остаются первоначальная схема и архив для восстановления.
// Выбор рабочих полей одинаков для обоих форматов ответа и шаблонов.
import {legacy} from './auto-transfer.js';
import {lifeField,formerLife} from './personal-data.js';
import {isPerson,memoryGroup} from './character-memory.js';
import {items,pets} from './entity-profiles.js';
import {reference} from './card-care.js';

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
export function current(value){
    if(typeof value!=='string')return value;
    const pos=value.search(reference);
    return pos===-1?value:value.slice(0,pos);
}
export function activeTemplate(t){
    if(!['Characters',pets,items].includes(t.target_group))return t;
    const e={g:t.target_group};
    return {...t,attributes:(t.attributes||[]).filter(a=>!replaced(e,a.name)&&!a.hidden)};
}
// Однозначные текстовые названия старых пресетов. Итоги, шкалы и составные
// записи угадывать нельзя. Явное текущее поле из этого ответа всегда главнее.
const aliases=new Map(Object.entries({
    'информированность':'Знания и источники','знания':'Знания и источники',
    'мысли':'Мысли и мотивы','планы':'Личные цели','родство и отношения':'Связи с другими'
}));
export function incoming(e,key,all){
    if(!replaced(e,key))return key;
    const target=isPerson(e)&&aliases.get(key.trim().toLowerCase());
    return target&&!Object.keys(all).some(k=>k.trim().toLowerCase()===target.toLowerCase())?target:'';
}
const terms=[
    [/Сознание и планы/gi,'Мысли и мотивы'],[/Информированность/gi,'Знания и источники'],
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
