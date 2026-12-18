import {fieldText,foldField} from './runtime-field.js';

// Право озвучивать героя и темп сцены задаются независимо.
export const roleNames = Object.freeze({
    director:'По указаниям', free:'Свободный', hiwaifu:'HiWaifu', strict:'Строго по игроку'
});

const behaviorNames=['Границы','Опорные черты','Манера речи','Отношение к герою'];
export function behaviorFields(attrs,_modern=false,source=attrs){
    const labels={'Границы':'границы','Опорные черты':'черты','Манера речи':'речь','Отношение к герою':'отношение к герою'};
    const entity={a:attrs};
    const text=k=>{const v=fieldText(entity,k,true);return typeof v==='string'?v.trim():'';};
    const keys=new Set([...Object.keys(attrs||{}),...Object.keys(source||{})].map(foldField));
    const modernBehavior=behaviorNames.filter(k=>keys.has(foldField(k)));
    if(modernBehavior.length)return modernBehavior.map(k=>({label:labels[k],value:text(k)})).filter(row=>row.value);
    // «Характер и мировоззрение» — ещё действующее основное поле исходной кампании.
    // Дополнительные поля, если они уже существуют, точнее этого общего абзаца.
    const value=text('Характер и мировоззрение')||text('Характер');
    return value?[{label:'характер',value}]:[];
}

export function heroMode(settings,play) {
    if(play?.strict === true)return 'strict';
    return Object.hasOwn(roleNames,settings?.heroAct) ? settings.heroAct : 'director';
}

const roleInstructions={
    director:'Ход игрока задаёт сцену. Покажи указанные действия и решения {{user}}. Любую заданную речь героя обязательно покажи в этом ответе до реакции NPC. Дословный текст сохрани, поручение спросить или сказать преврати в прямую речь. Формат отдельного абзаца — @{{user}}: «…». Не добавляй несказанных обещаний и новых выборов. Если задано только действие или молчание, не придумывай реплику.',
    free:'Веди также {{user}}. Можешь самостоятельно продолжать диалог, описывать чувства, действия и принимать естественные для героя решения с учётом характера. Пиши реплики отдельными абзацами @{{user}}: «…». Соблюдай прямые указания игрока, включая молчание.',
    hiwaifu:'Разверни заданные действия и речь {{user}}. Покажи реплику героя в виде @{{user}}: «…» до ответа собеседника. Допустимы короткие живые реакции и жесты в ходе беседы. Ключевые решения, обязательства и смену цели оставь игроку. Соблюдай просьбу о молчании.',
    strict:'Веди мир и остальных персонажей. Описывай последствия уже заявленных действий. Считай слова игрока уже произнесёнными. Не повторяй и не дописывай реплики героя. Его мысли, эмоции, решения и новые действия оставь игроку.'
};
const perspectives={
    1:'Первое лицо от имени {{user}}. В авторском тексте используй «я», «мне». Остальные персонажи в третьем лице.',
    2:'Второе лицо. Обращайся к {{user}} на «ты». Остальные персонажи в третьем лице.',
    3:'Третье лицо. Называй героя по имени {{user}} и соответствующим местоимением.'
};
const tenses={auto:'выбери по контексту и сохраняй в сцене',past:'прошедшее',present:'настоящее'};
const lengths={s:'80–180',m:'120–350',l:'300–600'};

// Поясняем формат вопроса на одном примере, только если в ходе есть указание на речь.
// Это подсказка к форме ответа. Само намерение определяет рассказчик по полному ходу.
const spokenCue='Сначала озвучь порученную герою реплику. Одного пересказа или ответа NPC недостаточно.';
export function speechHint(text) {
    const s=String(text||'').toLowerCase().replace(/ё/g,'е');
    if(/(?:^|[^\p{L}])(?:молч\p{L}*|без слов|про себя|мысленно|не (?:буду |стал |хочу |нужно )?(?:говор|скаж|сказ|спр[ао]|отвеч|ответ|произн|уточн)|ничего не|промолч|безмолв)/u.test(s))return '';
    if(/^\s*(?:[—–]\s*\p{L}|я\s*:\s*[«"—])/u.test(s))return spokenCue;
    // Явная фраза персонажа и чужая речь в кавычках сами по себе не поручение герою.
    if(!/^(?:\s|[*_(])*(?:я|спросил[а]?|ответил[а]?|сказал[а]?|произнес[а]?|говорил[а]?|попросил[а]?)(?!\p{L})/u.test(s)&&
        /(?:^|[^\p{L}])(?:спросил|ответил|сказал|произнес|говорил|попросил)[аи]?(?!\p{L})/u.test(s))return '';
    const action=s.replace(/«[^»]*»|"[^"]*"/g,' ');
    if(!/(?:^|[^\p{L}])(?:спро(?:шу|сить|си|сил[аи]?|сим)|спрашива(?:ю|ть|ем|й|л[аи]?)|поинтерес(?:уюсь|оваться|уйся|овался|овалась)|уточн(?:ю|ить|и|ил[аи]?|яю)|скаж(?:у|и|ем)|сказ(?:ать|ал[аи]?)|говор(?:ю|ить|и|им|ил[аи]?)|отве(?:чу|ть|тить|тил[аи]?|чаю|чать)|произнес(?:у|ти)?|произношу|объясн(?:ить|ю|и|яю)|попрос(?:ить|и|ил[аи]?)|попрошу|прошу|поздоров(?:аться|аюсь|айся)|шепчу|кричу|расскаж(?:у|и)|рассказать)(?!\p{L})/u.test(action))return '';
    return spokenCue;
}

export function roleGuide(settings,play,{text='',type='normal',triggered=false}={}) {
    if(type==='quiet'||type==='impersonate')return '';
    const mode=heroMode(settings,play);
    const passive=['surface','deep'].includes(settings.mindRead);
    const continued=type==='continue';
    const parts=[
        'Герой {{user}}. Режим «'+roleNames[mode]+'». '+roleInstructions[mode],
        continued?'Продолжай с места обрыва. Не повторяй исполненные действия и реплики, заверши оборванную речь.':'',
        perspectives[settings.pov]||perspectives[3],
        'Время повествования — '+(tenses[settings.tense]||tenses.auto)+'. Объём сцены — '+(lengths[settings.len]||lengths.m)+' слов без блока вариантов.',
        typeof settings.style==='string'&&settings.style.trim()?'Манера рассказчика — '+settings.style.trim():'',
        settings.strictPowers&&!triggered?'В этом ходе нет команды применять силы.'+(passive?' Пассивное чтение мыслей сохраняется.':''):'',
        !continued&&mode==='director'?speechHint(text):''
    ].filter(Boolean);
    return '[СТИЛЬ ПОВЕСТВОВАНИЯ — текущий ход HW\n'+parts.join('\n')+']';
}

// Точечная совместимость с исходным пресетом «Право Владыки». Меняется только
// временный системный текст при наличии собственного блока стиля в запросе.
export const reminder='[Веди сцену по блоку «СТИЛЬ ПОВЕСТВОВАНИЯ». Сначала исполни указания игрока в выбранном режиме героя, затем покажи реакцию мира. Учитывай темп. Ставь @Имя: перед прямой речью. Не выводи служебные карточки.]';
export const formatRule='Оформляй реплики героя по выбранному режиму отыгрыша.';
export const actorRule='Кто озвучивает героя и принимает решения, определяет текущий режим в блоке «СТИЛЬ ПОВЕСТВОВАНИЯ». Без этого блока оставляй речь и выбор героя игроку.';
export const lengthRule='Объём и темп задаёт HW Engine. Остановись, когда продолжение требует нового выбора игрока.';
export const loreRule='Прошедшие события смотри в хронике. Персонаж помнит только то, что мог узнать сам.';
export function alignPreset(messages,player) {
    if(!Array.isArray(messages))return false;
    const blocks=[];
    for(const m of messages){
        if(m?.role!=='system')continue;
        if(typeof m.content==='string')blocks.push([m,'content']);
        else if(Array.isArray(m.content))for(const part of m.content){
            if(typeof part?.text==='string'&&(!part.type||part.type==='text'))blocks.push([part,'text']);
        }
    }
    const style=blocks.find(([m,k])=>m[k].includes('[СТИЛЬ ПОВЕСТВОВАНИЯ — текущий ход HW\n'));
    if(!style)return false;
    const guide=style[0][style[1]].split('[СТИЛЬ ПОВЕСТВОВАНИЯ — текущий ход HW\n').at(-1);
    const heading=guide.split('\n',1)[0];
    const cue=heading.includes('Режим «По указаниям»')&&guide.includes(spokenCue)
        ? '[Перед ответом собеседника дай порученную реплику героя отдельным абзацем в формате @'+(player||'{{user}}')+': «…». Слова героя должны прозвучать в сцене.]'
        : reminder;
    let changed=false;
    for(const [m,k] of blocks){
        const src=m[k];
        if(!src.includes(reminder)&&!/Вне рангов: Право Владыки|Напоминание рассказчику|Формат каждого ответа/.test(src))continue;
        let next=src;
        for(const who of new Set(['{{user}}',player].filter(Boolean))){
            if(src.includes('Вне рангов: Право Владыки')){
                next=next.replaceAll('Никогда не пиши реплики, мысли, чувства и решения за '+who+'; его действия описывай только в пределах того, что заявил игрок.',actorRule)
                    .replaceAll('Блок «ХРОНИКА ИГРЫ» — твоя долгая память: всё, что в нём перечислено, уже произошло, и персонажи это помнят.',loreRule);
            }
            if(src.includes('Формат каждого ответа:')&&src.includes('метки говорящего: @Имя:')){
                next=next.replaceAll('Реплики '+who+' не пиши.',formatRule)
                    .replaceAll('Объём — по блоку «СТИЛЬ ПОВЕСТВОВАНИЯ» (по умолчанию 120–350 слов): один такт реакции мира, затем остановка (правило «ТОЧКА СТОП»).',lengthRule);
            }
            next=next.replaceAll('[Напоминание рассказчику: не пиши за '+who+'; отыграй один такт и остановись на первом вопросе, касании или моменте выбора; реплики персонажей — отдельными абзацами с меткой @Имя:; не выводи карточки и статус-блоки.]',reminder);
        }
        if(cue!==reminder)next=next.replaceAll(reminder,()=>cue);
        if(next!==src){m[k]=next;changed=true;}
    }
    return changed;
}

