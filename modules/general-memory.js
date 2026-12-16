// Место для исходного текста, когда текущий факт из него устанавливать нельзя.
// Все назначения дополнительно проверяются по доступной схеме конкретной карточки.
import {isPerson} from './character-memory.js';
import {pets} from './entity-profiles.js';

// Для составных записей выбираем текстовое поле того же раздела.
// Доступность проверяется по общей схеме до разбора и перед записью.
export function personalReference(k){
    if(/^Ориентация и фетиши$/i.test(k))return 'Личные предпочтения';
    if(/^(?:Сексуальное отношение|Интимные отношения)$/i.test(k))return 'Отношение к близости';
    if(/^Интимная физиология$/i.test(k))return 'Особенности физиологии';
    if(/^(?:Сексуальный|Интимный) опыт$/i.test(k))return 'История близости';
    if(/^(?:Игрушки|Интимные предметы(?: и игрушки)?)$/i.test(k))return 'Личные принадлежности';
    return '';
}
export function referenceFor(e,k){
    if(e.g===pets&&/^(?:Привязка и приказы|Ранг, способности и свойства)$/i.test(k))return 'Особенности существа';
    if(!isPerson(e))return '';
    if(/^(?:Сознание и планы|Планы|Мысли)$/i.test(k))return 'Мысли и мотивы';
    if(/^(?:Знания|Память|Информированность)$/i.test(k))return 'Знания и источники';
    if(/^Родство и отношения$/i.test(k))return 'Связи с другими';
    if(/^Ранг, талант и навыки$/i.test(k))return 'Свойства и ограничения сил';
    if(/^Инвентарь(?: и изученная материя)?$/i.test(k))return 'Значимые события';
    return '';
}
export const referenceText=(k,t)=>'Старая запись «'+k+'» (актуальность не подтверждена)\n'+t;
// Пунктуацию в простом тексте можно оставить как есть. Не переносим сломанный
// служебный синтаксис в новое поле, где он мог бы изменить работу ярлыков.
export function intactText(value){
    const text=value.trim().replace(/(?<!\|)\|$/,'').trim();
    if(!text)return [];
    const rest=value.replace(/\{\{(?:user|char)\}\}/gi,'').replace(/\[[^\[\]\r\n]+\]/g,label=>{
        const parts=label.slice(1,-1).split('||');
        return parts.length<=2&&parts.every(x=>x.trim())?'':label;
    });
    if(/[\[\]{}]|\|\|/.test(rest))return [];
    return [{raw:value,text,verbatim:true}];
}
