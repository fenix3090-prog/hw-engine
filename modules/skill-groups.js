// Map old catalog paths for display/import without rewriting saved cards and effect ids.
const groups=new Map([
    ['mind','super'],['сознание','super'],['ether','super'],['эфир','super'],
    ['life','body'],['жизнь','body'],['плоть','body'],['matter','gear'],['материя','gear'],['прочие','other']
]);
const routes=[
    [/^(?:руна|руны|печать|печати|ритуал)$/iu,'super','Руны и ритуалы'],
    [/^(?:чары|заклинание|эфир|зачарование|проклятие|барьер|магия)$/iu,'super','Магия и чары'],
    [/^(?:внушение|установка|приказ|закладка|запрет|триггер|сознание)$/iu,'super','Псионика и ментал'],
    [/^(?:знания?|анализ)$/iu,'science','Знания и анализ'],
    [/^(?:тень|скрытность)$/iu,'survival','Скрытность и взлом'],
    [/^(?:похищение|способность)$/iu,'super','Суперспособность'],
    [/^(?:био-свойство|плоть|жизнь)$/iu,'body','Особенность тела'],
    [/^метка$/iu,'body','Метка и примета'],
    [/^эффект$/iu,'body','Эффект состояния'],
    [/^временно(?:е)?$/iu,'body','Временный эффект'],
    [/^(?:артефакт|реликвия)$/iu,'gear','Артефакт / Реликвия'],
    [/^физ-свойство$/iu,'gear','Модификация / Обвес'],
    [/^(?:материя|свойство)$/iu,'gear','Свойство вещи']
];
export function skillGroup(raw){
    const value=String(raw||'').trim().toLowerCase();
    return groups.get(value)||value;
}
export function skillPath(entry){
    const key=String(entry?.aspect||'').trim().toLowerCase();
    if(!entry||key&&key!=='other'&&!groups.has(key))return entry;
    const sub=String(entry.sub||'').trim();
    const path=routes.find(([re])=>re.test(sub));
    if(path)return {...entry,aspect:path[1],sub:path[2]};
    if(groups.has(key)){
        const aspect=groups.get(key);
        return {...entry,aspect,sub:({super:/mind|сознание/.test(key)?'Псионика и ментал':'Магия и чары',body:'Эффект состояния',gear:'Свойство вещи',other:'Разное'})[aspect]};
    }
    return entry;
}
