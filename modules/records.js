// Тип определяют по самой записи. Текст сцены может описывать владельца, торговца или другую карточку.
export const notesGroup = 'Записи';
export const mindGroup = 'Установки';
const actor = 'Characters', item = 'Предметы', companion = 'Спутники и творения';
const matter = /(?:^|[^\p{L}\p{N}])(?:предмет|артефакт|список|перечень|реестр|записка|книга|фолиант|письмо|послание|свиток|дневник|журнал|карта|черт[её]ж|схема|записки|документ|грамота|договор|расписка|печать|жетон|меч|кинжал|клинок|сабля|шпага|копь[её]|лук|арбалет|стрелы|щит|посох|жезл|палочка|кольцо|кольца|перстень|ошейник|браслет|цепь|цепочка|амулет|талисман|оберег|серьги|серьга|кулон|подвеска|диадема|корона|зелье|эликсир|настойка|флакон|пузыр[её]к|бутылка|порошок|мазь|ключ|ключи|сундук|шкатулка|ларец|кошель|кошел[её]к|мешок|мешочек|сумка|рюкзак|плащ|доспехи?|броня|латы|шлем|перчатки|сапоги|платье|одежда|рубаха|рубашка|камзол|корсет|бель[её]|монета|монеты|слиток|инструмент|молот|бадья|стол|кровать|стул|трон|инвентарь|кристалл|руна|камень|сфера|линза|монокль|сумочка|зеркало|пластины?|пояс|маска|часы|компас|пакет|сосуд|брошь|фигурка|статуэтка|шкатулочка|тетрадь|блокнот|пергамент|знак|медальон|бусы|ножны|печатка|шнурок|бумага|ремень|подарок|фонарь)(?![\p{L}\p{N}])/iu;
const mind = /^(?:[\s«"'[(]*)(?:(?:ментальн|мысленн|психическ|магическ|подсознательн|внедр[её]нн|постгипнотическ)[а-яё]*\s+)?(?:установк[аи](?:\s+(?:(?:в|на|для)\s+)?(?:под)?сознани[яеию]| и внушения)?|внушени[ея]|ментальн(?:ый блок|ая закладка)|программа сознания|приказ сознания|изменение сознания)(?![\p{L}\p{N}])/iu;
const itemKey = /^(?:описание и свойства|владелец(?: и место)?|состояние и статус|holder|lockey|инвентарный номер|состояние вещи|состояние ткани|влияние на носителя|прочитано страниц|носитель предмета|прочность предмета)$/i;
const npcKey = /^(?:знания и источники|связи с другими|мысли и мотивы|причины (?:не)?доверия|манера речи|опорные черты|личные цели|отношение к герою|личные наблюдения|особенности физиологии|характер|внешност|возраст|родств|отношен|сознан|информированност|здоровь|навык|экипировк|интимн|сексуальн|ранг, талант|ориентация|установки и внушения|биография|вид, происхождение|целостность и здоровье)/i;
const role = /^(?:голем|гомункул|автоматон|андроид|фамильяр|питомец|стражник|слуга|служанка|охранник|кузнец|воин|рыцарь|девушка|женщина|парень|мужчина|юноша|человек|торговец|торговка|скупщик|староста|эльф|эльфийка|горничная|трактирщик|лекарь|спутник|продавец)(?![\p{L}\p{N}])/iu;
function value(v) {
    return typeof v==='string' ? v.trim() : v==null ? '' : typeof v==='object' ? String(v.value??v.append??v.set??'').trim() : String(v);
}
export function actorGroup(group) {
    return group===actor || group===companion;
}
const companionName=/^(?:голем|гомункул|конструкт|автоматон|фамильяр|питомец|монстр)(?![\p{L}\p{N}])/iu;
export function classifyCard({name,group='',templateGroup='',attributes={},holder,locKey,summary=''},legacy=false,currentFormat=false) {
    const n=String(name||'').trim(), declared=group||templateGroup;
    if(declared && !actorGroup(declared) && ![item,mindGroup,notesGroup].includes(declared))return declared;
    const entries=Object.entries(attributes||{}).filter(([,v])=>value(v)&&!/^(?:нет|отсутствует|неизвестно|не применимо|н\/д|[-—])\.?$/i.test(value(v)));
    const keys=entries.map(([key])=>key.trim());
    const bio=keys.some(k=>npcKey.test(k));
    const place=keys.some(k=>/\s+\/\s+/.test(k)||/^(?:расположение(?: и облик)?|облик и устав|обитатели и опасность|статус и прогресс|тайники, вещи и люди)$/i.test(k));
    if(!declared && place)return 'Локации';
    const desc=value(attributes?.['Описание и возраст']||attributes?.Описание||summary);
    // В ранних версиях поля неподходящего шаблона складывались в «Описание и возраст».
    const embedded=/(?:^|\n|\s)(?:Описание и свойства|Владелец и место|Состояние и статус)\s*:/i.test(desc);
    const inventory=!!(value(holder)||value(locKey)||keys.some(k=>itemKey.test(k))||embedded);
    if(declared===mindGroup)return mindGroup;
    if(declared===companion)return declared;
    if(currentFormat&&!legacy&&[actor,item,notesGroup,''].includes(declared)){
        const has=(...names)=>keys.some(k=>names.includes(k.toLowerCase()));
        const constructive=has('создатель')&&has('источник энергии','ограничения приказов','целостность');
        const living=has('вид')&&has('связь с хозяином','знает команды','потребности');
        if(templateGroup===companion||constructive||living||!inventory&&companionName.test(n))return companion;
        if(!bio&&!role.test(n)&&isDocumentRecord(n,attributes))return item;
    }
    if(mind.test(n) && !keys.some(k=>/^(?:внешност|родств|возраст|биография|вид, происхождение)/i.test(k)))return mindGroup;
    if(declared===item)return item;
    if(templateGroup===item && (inventory||!bio) && !role.test(n) && !keys.some(k=>/^(?:внешност|родств|возраст|биография)/i.test(k)))return item;
    if(bio || role.test(n) || role.test(desc))return declared===notesGroup?actor:declared||actor;
    if(inventory || templateGroup===item || isDocumentRecord(n,attributes) ||
        keys.some(k=>/^(?:текст документа|тип документа|текст книги|текст записки)$/i.test(k)))return item;
    // Имена с прозвищами и названия профессий могут содержать название вещи.
    if(matter.test(n)&&!/[—]|,\s|«[^»]+»\s+\p{Lu}/u.test(n) && !/^(?:мастер|хозяин|владелец|господин|леди|сэр|лорд|барон|капитан|маг|продавщица|торговец|страж)\s/i.test(n))return item;
    if(declared)return declared;
    if(!legacy && keys.some(k=>/^(?:описание и возраст|состояние и место)$/i.test(k)))return actor;
    return notesGroup;
}

// Миграция только однозначных ошибок. При смене типа все непустые значения остаются доступны.
export function recoverCard(e,templateGroup) {
    if(!e || e.p || e.groupLocked || (e.manual && templateGroup!==item) || e.g!==actor)return '';
    const target=classifyCard({name:e.n,group:e.g,attributes:e.a,holder:e.holder,locKey:e.locKey,templateGroup},true);
    return target===item || target===mindGroup ? target : '';
}

// Поля владельца или общее упоминание книги в описании не делают вещь документом.
const documentWords=/(?:^|[^\p{L}\p{N}])(?:книг[аиуеой]?|записка|записки|записок|запись|записи|записей|список|списк[аиу]|списков|перечень|реестр|письм[оа]|дневник|свиток|документ[аы]?|журнал|трактат|договор|контракт|бумаг[аи]|манускрипт|рукопись|указ|грамот[аы]|архив|отч[её]т|заметк[аи]|послание|расписка|пергамент|фолиант|летопись|тетрадь|блокнот|гримуар|рецепт|черт[её]ж|карта)(?![\p{L}\p{N}])/iu;
export function isBookSchema(fields) {
    const names=fields.map(k=>String(k||'').trim().toLowerCase());
    return names.includes('автор или источник') && names.includes('краткое описание содержимого') &&
        (names.includes('название') || names.includes('полное описание'));
}
export function isDocumentTemplate(t) {
    const title=String(t?.title||'').trim();
    const byFields=isBookSchema(t?.attributes?.map(a=>a?.name||'')||[]);
    return byFields || documentWords.test(title) && !/персонаж|локаци|местност|спутник|творени|задани|квест|монстр|питомец|магазин|лавка|библиотек|важны[ей] предмет|(?:^|\s)npc(?:$|\s)/i.test(title);
}
export function importantTemplate(t) {
    return /^(?:важны[ей] предмет[ы]?|предмет\s*\/\s*артефакт|предметы?$|артефакт$)/i.test(String(t?.title||'').trim());
}
export function isDocumentRecord(n,attrs={}) {
    if(matter.test(n)&&!documentWords.test(n))return false;
    if(/^описание и свойства\s*:/i.test(value(attrs?.Название))&&!documentWords.test(n))return false;
    return documentWords.test(n) || Object.entries(attrs||{}).some(([k,v])=>value(v)&&/^(?:автор (?:книги|записки)|тип документа|текст (?:письма|записки|документа)|страницы|список записей|главы|содержание (?:книги|списка))$/i.test(k));
}
export function selectItemTemplate(templates,n,attrs,proposed) {
    const exact=templates.find(t=>t.title===proposed);
    const doc=isDocumentRecord(n,attrs);
    if(exact&&isDocumentTemplate(exact)===doc && !(doc&&importantTemplate(exact)))return exact;
    if(doc){
        const paper=templates.find(isDocumentTemplate);
        if(paper)return paper;
    }
    return templates.find(t=>importantTemplate(t)&&!isDocumentTemplate(t))||templates.find(t=>!isDocumentTemplate(t))||templates[0];
}
