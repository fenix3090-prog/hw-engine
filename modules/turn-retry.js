import {normalizeTurnClock,parseTurnLines} from './turn-lines.js';
// Независимый повтор учёта. Повреждённый ответ не пересылается модели и не сливается с повтором.
import {hasTurnChange,parseTurnResponse,substantiveTurnText} from './turn-response.js';

export function retryPrompt({cards,templates,rules,allowPowers,action,narrative,ledger=false,allowBack=false}){
    const system=[
        'Ты ведёшь учёт совершившихся событий. Ответь без JSON. Каждая запись на отдельной строке без нумерации. Не цитируй эти инструкции. Первая строка HW-TURN, последняя END.',
        'Сразу после HW-TURN запиши две отдельные строки. Вместо образцов подставь данные текущей сцены.',
        'TIME|ГГГГ-ММ-ДД ЧЧ:ММ',
        'LOG|Итог хода одним предложением',
        allowBack?'TIME — реальная дата и время текущей сцены по контексту мира и лорбука (допускается смена года и времени суток).':'TIME — конец действия по часам мира. Если минута та же, повтори исходное время. Не переводи часы назад.',
        'Далее до END используй нужные строки без заглушек. Не удаляй данные. Перепиши полные имена с фамилией, номером и уточнением после тире. В HERE и WHO только NPC, разделитель точка с запятой. Не включай игрока. Неизвестного персонажа сначала опиши в NEW.',
        'LOC|новый адрес героя',
        'HERE|имена находящихся рядом NPC через ; (либо -, если герой один)',
        'RENAME|старое временное имя карточки|новое настоящее имя (если у персонажа с временным именем вроде «Плащ», «Девочка Хэррисон», «Мужик у пикапа» выяснилось имя/фамилия — ВСЕГДА переименуй через RENAME, не создавай дубль; устойчивое прозвище ставь в «...», напр. Плащ → Маркус «Плащ»)',
        'NEW|группа|имя новой карточки (в качестве группы пиши точное имя из списка ниже, напр. Characters, Предметы, Локации, Спутники и творения)',
        'SET|имя карточки|поле|полное новое значение с накопленными фактами, числами, оценками автономности (~дн./~ч/~км) и метками ||',
        'KNOW|имя NPC|новый известный ему факт',
        ledger?'LEDGER|полное имя|одна запись реестра без who в компактном JSON (поле kind пиши внутри JSON, не отдельной колонкой), например {"kind":"skill","name":"Навигация","level":1,"quote":"Имя освоил навигацию"}. Только по точной цитате ответа. Не дублируй в SET.':'',
        'WHO|имена очевидцев через ;',
        'TIMER|ГГГГ-ММ-ДД ЧЧ:ММ|название срока|описание',
        allowPowers?'GRIM|подтип|название нового магического эффекта|его описание':'Не добавляй силы и магические эффекты.',
        'Одна команда занимает одну строку. Не переноси значения на следующую строку (в накопительных полях разделяй пункты через «; »). Не повторяй одно поле карточки, объедини его изменения в одном SET. В полях инвентаря, припасов, снаряжения, запасов и топлива ВСЕГДА сохраняй точное количество и оценку автономности (~дн., ~ч, ~км) для каждого расходника — никогда не стирай их при обновлении! Пропусти команду, если нечего указать.',
        'Для новых карточек укажи NEW перед SET. Руны, установки и печати являются эффектами. В Предметы заноси только физические вещи. Сохрани характер персонажей, не повышай доверие за вежливость.',
        'Доступные группы и поля',
        ...templates.map(t=>t.target_group+' → '+(t.attributes||[]).map(a=>a.name).join(', ')),
        rules||''
    ].filter(Boolean).join('\n');
    const user=[cards,'ХОД ИГРОКА',action||'(нет)','ОТВЕТ РАССКАЗЧИКА',narrative,
        'Верни только строки от HW-TURN до END без Markdown. Не пропусти TIME и LOG.'].join('\n');
    return {system,user};
}
function fail(reason){
    throw Object.assign(new Error(reason),{turnIssue:reason});
}

// Одна минута может включать несколько реплик. Сверяемся со снимком до хода.
export function checkTurnTime(p,st,parseT,allowBack=false){
    if(p.time==null)return p;
    const candidate=normalizeTurnClock(p.time),after=candidate&&parseT(candidate);
    if(!after)fail('неверная дата или время хода');
    const before=parseT(st.time);
    if(!allowBack&&before&&after<before)
        fail('модель вернула '+candidate+', раньше начала хода '+st.time+'. Часы не переведены назад');
    p.time=candidate;
    return p;
}

export function parseTurnAccounting(raw,{st,parseT,currentFormat,acceptField,acceptCreate,allowBack=false}){
    const p=checkTurnTime(parseTurnResponse(raw),st,parseT,allowBack);
    const timeMoved=p.time&&(allowBack?p.time!==st.time:parseT(p.time)>parseT(st.time));
    if(currentFormat&&!substantiveTurnText(p.log)&&!timeMoved&&
        !hasTurnChange(p,{acceptField,acceptCreate}))fail('нет итога, времени или применимых изменений хода');
    return p;
}

// При отсутствии итога доступен только дословный фрагмент текущего ответа.
// Не включаем игровые команды, размышления модели или намерения игрока.
function sceneExcerpt(text){
    const visible=String(text||'')
        .replace(/<(think|thinking|reasoning|options|script|style|details)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,' ')
        .replace(/\x60\x60\x60[\s\S]*?(?:\x60\x60\x60|$)|!\[[^\]\n]*\]\([^\n]*?\)|<[^>\n]*>/g,' ')
        .replace(/\s+/gu,' ').trim();
    if(!/[\p{L}\p{N}]/u.test(visible)||/^(?:[\[{]|HW-TURN\b|https?:\/\/)/i.test(visible))return '';
    if(visible.length<=240)return visible;
    const prefix=visible.slice(0,240);
    const stop=prefix.match(/^.*[.!?…][»”"]?(?=\s)/u);
    if(stop)return stop[0];
    const word=prefix.replace(/\s+\S*$/u,'');
    return word.length<240?word+'…':'';
}
const missing=v=>v==null||/^(?:[-–—]|null)?$/i.test(String(v).trim());

function finishRetry(p,{st,parseT,narrative,onRecovery,currentFormat,acceptField,acceptCreate,allowBack=false}){
    const noTime=missing(p.time),noLog=missing(p.log);
    if(noTime)delete p.time;
    if(noLog)delete p.log;
    // Без полезных данных не подтверждаем пустую оболочку как успешный ход.
    const timeMoved=p.time&&(allowBack?p.time!==st.time:parseT(p.time)>parseT(st.time));
    const changed=hasTurnChange(p,currentFormat?{acceptField,acceptCreate}:{})||timeMoved;
    if(noLog&&(!changed||narrative===undefined))fail('нет итога и недостаточно данных для сверки хода');
    const notes=[];
    if(noTime){
        if(!parseT(st.time))fail('нет времени хода и не удалось прочитать часы мира');
        p.time=st.time;
        notes.push('Модель не указала время. Часы остались на '+st.time+'.');
    }
    checkTurnTime(p,st,parseT,allowBack);
    if(Array.isArray(p.timers?.set)&&p.timers.set.some(t=>parseT(t?.until)&&parseT(t.until)<=parseT(p.time)))
        fail('срок в повторе уже истёк');
    if(noLog){
        const quote=sceneExcerpt(narrative);
        // Очевидцы могли видеть только часть сцены. Запись остаётся в общей хронике.
        p.log_who=[];p.log_imp=1;p.log_pin=false;p.log_tags=[];
        if(quote)p.log='Фрагмент сцены · '+quote;
        notes.push(quote?'Вместо пропущенного итога в хронике сохранён фрагмент сцены.':'Итог не получен. Запись в хронику пропущена.');
    }
    if(notes.length)onRecovery?.(notes,{missingLog:noLog});
    return p;
}

export function parseTurnRetry(raw,options){
    if(typeof raw!=='string')return finishRetry(parseTurnResponse(raw),options);
    if(raw.length>384000)fail('слишком длинный ответ');
    let body=raw.trim().replace(/^(?:<(think|thinking|reasoning)>[\s\S]*?<\/\1>\s*)+/i,'')
        .replace(/^```(?:txt|text)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i,'$1').trim();
    // Допускаем только целые, явно ограниченные строки, включая обёртки Markdown.
    if(/^```(?:plaintext|markdown|md|json|hw)?[ \t]*\r?\n\s*(?:\*\*)?HW[-‑–]TURN/i.test(body)&&body.endsWith('```'))
        body=body.slice(body.indexOf('\n')+1,-3).trim();
    if(!/^(?:\*\*)?HW[-‑–]TURN(?:\*\*)?[ \t]*\r?\n/i.test(body)){
        // Иногда на запрос строк профиль всё равно отвечает JSON.
        if(/^(?:\*\*)?(?:HW[-‑–]TURN|END)\b|^(?:TIME|LOG|SET|RENAME|NEW|LOC|KNOW|HERE|GRIM|WHO|TIMER|LEDGER)\s*[|｜]/im.test(body))
            fail('пропущен заголовок повторного ответа');
        return finishRetry(parseTurnResponse(raw),options);
    }
    if(!/\n[ \t]*(?:\*\*)?END(?:\*\*)?$/i.test(body))fail('оборван повторный ответ');
    const {p,warnings,skipped}=parseTurnLines(body,raw.lastIndexOf(body),options);
    const checked=finishRetry(parseTurnResponse(p),options);
    // Временные сведения о пропусках выдаём только после общей проверки пакета.
    if(warnings.length)options.onUnresolved(warnings);
    if(skipped.length)options.onSkippedRows(skipped);
    return checked;
}

// Храним только окружение ошибки на текущем ходе. В логи и снимок игры фрагмент не входит.
export function issueSnapshot(raw,error,mode){
    const info={mode,reason:error?.turnIssue||'не удалось прочитать изменения',length:raw.length};
    const pos=error?.turnIndex;
    if(!Number.isInteger(pos)||pos<0||pos>raw.length||raw.length>384000)return info;
    const visible=raw.replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,x=>' '.repeat(x.length));
    const a=visible.slice(Math.max(0,pos-60),pos),b=visible.slice(pos,pos+61);
    const mask=s=>s.replace(/[\p{L}\p{N}\p{M}]+/gu,'•');
    info.masked=mask(a)+'⟶'+mask(b);
    info.snippet=a+'⟶'+b;
    return info;
}
