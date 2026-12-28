import {clean,localAlias,localCue,suspect} from './transfer-fields.js';
import {pets} from './entity-profiles.js';
import {prepareFull} from './full-transfer.js';
import {auditHistory} from './full-records.js';
import {personalChoices} from './personal-data.js';

// Возвращаем исходный фрагмент целиком, не исправляя орфографию, имена и числа.
// Неразобранная фраза не становится приказом, счётчиком или текущей задачей.
const neutral=new Map([
    ['Сознание и планы','Мысли и мотивы'],['Мысли','Мысли и мотивы'],
    ['Информированность','Знания и источники'],['Память','Знания и источники'],['Знания','Знания и источники'],
    ['Ранг, способности и свойства','Особенности существа'],['Привязка и приказы','Особенности существа']
]);
const headings=new Map(Object.entries({
    мысли:'Мысли и мотивы',мотивы:'Мысли и мотивы',мысль:'Мысли и мотивы',план:'Личные цели',
    приказ:'Текущий приказ',привязка:'Связь с хозяином',связь:'Связь с хозяином',
    команды:'Знает команды',ограничения:'Ограничения приказов',наблюдения:'Личные наблюдения'
}));
const isMood=k=>/^(?:Мысли|Сознание и планы)$/.test(k);
function localField(u){
    const {src,choices,text}=u;
    const restricted=k=>choices.includes(k)?k:null;
    const fallback=restricted(neutral.get(src.k));
    if(u.verbatim)return fallback;
    if(src.priv){
        const allowed=personalChoices(src.k,text);
        if(allowed.length===1)return restricted(allowed[0]);
        if(/^к\s+[^:\n]{1,90}:\s*\S/i.test(text)&&/отношени/i.test(src.k))return restricted('Отношение к близости');
        if(/^(?:эффект|влияние)\s*[:—]/i.test(text))return restricted('Влияние личных предметов');
        if(/^(?:предмет|место)\s*[:—]/i.test(text)||/;\s*место\s*:/i.test(text))return restricted('Личные принадлежности');
        if(/^(?:фетиш|привлекает|предпочита|нравится|интересы|склонност)/i.test(text))return restricted('Личные предпочтения');
        if(/^(?:не приемлет|отказывается|табу|границ|недопустим)/i.test(text))return restricted('Границы близости');
        return null;
    }
    const label=/^([а-яё][а-яё /–-]{1,59})\s*[:=—]\s*\S/i.exec(text);
    const key=label&&clean(label[1]);
    // Не вырываем условия и опровержения из контекста.
    if(suspect({k:src.k,text:src.value},src.value))return src.backup?null:fallback;
    if(src.backup&&/^Родство и отношения$/i.test(src.k)&&/^(?:мать|отец|сын|дочь|сестра|брат|друг|подруга|супруг[аи]?|жена|муж|родители|семья|родство)(?:\s|[:—-])/i.test(text))return restricted('Связи с другими');
    const byName=key&&(choices.find(s=>clean(s)===key)||headings.get(key)||localAlias(key));
    const direct=byName||localCue(text);
    if(direct&&restricted(direct))return direct;
    if(isMood(src.k)&&/^(?:планирует|собирается|намеревается|старается|желает)\s/i.test(text))return restricted('Личные цели');
    if(src.group===pets&&/^приказано\s/i.test(text))return restricted('Текущий приказ');
    return fallback;
}
export function finishRemainder(st,api,archive=[],rules=[],only='',archiveInactive=false){
    const prep=prepareFull(st,api,archive,rules,only,{remainder:true,archiveInactive});
    const result=new Map();
    for(const u of prep.units){
        const field=localField(u);
        result.set(u,{field,facts:[],issue:field?'':'Нет однозначного соответствия без ИИ'});
    }
    const plan=prep.finish(result);
    plan.remainder=true;
    plan.history=api.generalOnly?[]:auditHistory(st,archive,only,api);
    return plan;
}
