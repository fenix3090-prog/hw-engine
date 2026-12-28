// HW Engine v27.0.3 — Автоматическая калибровка стартовой даты и времени по контексту игры, карточке и лорбуку
const TIME_HINT_RE = /(?:год[ауы]?|дат[ауые]|время|эпох[аиу]|сезон|осень|зима|весна|лето|январ|феврал|март|апрел|май|ма[яе]|июн|июл|август|сентябр|октябр|ноябр|декабр|календар|хронолог|вспышк|апокалипс|век[ае]?|сумерк|рассвет|закат|полден|полноч|утро|вечер|ноч[ьи]|час[ао]?в?|минут|year|date|time|era|season|autumn|fall|winter|spring|summer|timeline|calendar|outbreak|setting|world|dusk|dawn|sunset|noon|midnight|\b(?:1[0-9]{3}|20[0-9]{2}|21[0-9]{2})\b)/i;

function clip(s, maxLen) {
    const t = String(s || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return t.length > maxLen ? t.slice(0, maxLen).trimEnd() + '…' : t;
}

function normalizeEntries(rawEntries) {
    if (!rawEntries) return [];
    const list = Array.isArray(rawEntries) ? rawEntries : Object.values(rawEntries);
    return list.filter(e => e && typeof e === 'object' && !e.disable && e.enabled !== false && String(e.content || '').trim());
}

export async function collectClockContext(ctx, fetchBook) {
    const parts = [];
    const ch = ctx?.characters?.[ctx?.characterId] || null;
    const chData = ch?.data || ch || {};
    const chName = String(ch?.name || chData?.name || '').trim();
    if (chName) parts.push(`Игра / Карточка: ${chName}`);

    const scenario = clip(chData.scenario || ch?.scenario || '', 700);
    if (scenario) parts.push(`Сценарий:\n${scenario}`);

    const desc = clip(chData.description || ch?.description || '', 800);
    if (desc) parts.push(`Описание мира / персонажа:\n${desc}`);

    const firstMes = clip(chData.first_mes || ch?.first_mes || '', 600);
    if (firstMes) parts.push(`Вступление (первое сообщение):\n${firstMes}`);

    const loreSnippets = [];
    const seenSnippets = new Set();
    const pushLoreEntry = (title, content, priority = 0) => {
        const txt = clip(content, 360);
        if (!txt) return;
        const key = txt.slice(0, 60).toLowerCase();
        if (seenSnippets.has(key)) return;
        seenSnippets.add(key);
        loreSnippets.push({ priority, line: (title ? `[${title}] ` : '') + txt });
    };

    const inspectEntries = (entries) => {
        for (const e of normalizeEntries(entries)) {
            const title = String(e.comment || e.title || (Array.isArray(e.key) ? e.key.slice(0, 2).join(', ') : (Array.isArray(e.keys) ? e.keys.slice(0, 2).join(', ') : ''))).trim();
            const content = String(e.content || '').trim();
            const hasTimeHint = TIME_HINT_RE.test(title) || TIME_HINT_RE.test(content);
            if (hasTimeHint) pushLoreEntry(title, content, 2);
            else if (e.constant) pushLoreEntry(title, content, 1);
        }
    };

    if (chData?.character_book?.entries) {
        inspectEntries(chData.character_book.entries);
    }

    const bookNames = new Set();
    const addBook = (nm) => {
        const clean = String(nm || '').trim();
        if (clean) bookNames.add(clean);
    };
    addBook(chData?.extensions?.world);
    if (Array.isArray(ctx?.chatMetadata?.world_info)) {
        ctx.chatMetadata.world_info.forEach(addBook);
    } else {
        addBook(ctx?.chatMetadata?.world_info);
    }
    const mbName = ctx?.chatMetadata?.STMemoryBooks?.bookName || ctx?.chatMetadata?.memoryBook;
    addBook(mbName);

    if (typeof fetchBook === 'function' && bookNames.size) {
        for (const bName of [...bookNames].slice(0, 3)) {
            try {
                const book = await fetchBook(bName);
                if (book?.entries) inspectEntries(book.entries);
            } catch (_) { /* ignore unavailable book */ }
        }
    }

    if (loreSnippets.length) {
        loreSnippets.sort((a, b) => b.priority - a.priority);
        let acc = '';
        for (const item of loreSnippets) {
            if (acc.length + item.line.length + 4 > 1400) break;
            acc += (acc ? '\n• ' : '• ') + item.line;
        }
        if (acc) parts.push(`Выдержки из Лорбука / World Info:\n${acc}`);
    }

    return clip(parts.join('\n\n'), 3200);
}

export function buildBootstrapClockHint(contextText) {
    return `\n\n=== КАЛИБРОВКА СТАРТОВОЙ ДАТЫ И ВРЕМЕНИ (ПЕРВЫЙ ХОД НОВОЙ ИГРЫ — КРИТИЧНО) ===\n`
        + `Текущие часы стоят на временной заглушке и ЕЩЁ НЕ ОТКАЛИБРОВАНЫ под эту игру! Запрет «не переводить часы назад» на ЭТОТ ход снят.\n`
        + `Ты ОБЯЗАН вычислить и вернуть в поле "time" ("ГГГГ-ММ-ДД ЧЧ:ММ") реальную стартовую дату и время текущей сцены, опираясь на:\n`
        + `1) Эпоху, год и сезон из карточки игры, лорбука и текста чата (например: если это The Walking Dead — канонический старт вспышки осень 2010 года, если другой год не назван прямо в чате; если фэнтези/сай-фай с календарём в лорбуке — бери год из лорбука; если современность — актуальный год).\n`
        + `2) Точное время суток прямо в тексте текущей сцены (если сказано «света осталось минут двадцать» / «сумерки» / «закат» — ставь ~18:30–20:30 по сезону, а НЕ 09:00; если «рассвет» — ~06:00; если «полдень» — ~12:00; если «глубокая ночь» — ~01:00–03:00).\n`
        + (contextText ? `\nКонтекст карточки и лорбука для определения даты:\n${contextText}` : '');
}

export async function detectClockWithAi(ctx, { callTech, parsePatch, parseT, fmtT, fetchBook, stripNarr }) {
    const worldCtx = await collectClockContext(ctx, fetchBook);
    const chat = (ctx?.chat || []).filter(m => m && !m.is_system);
    const sampleMsgs = chat.length <= 6
        ? chat
        : [...chat.slice(0, 2), ...chat.slice(-4)];
    const chatSnippet = sampleMsgs.map((m, i) => {
        const who = m.is_user ? 'Игрок' : 'Рассказчик';
        const txt = typeof stripNarr === 'function' ? stripNarr(m.mes || '') : String(m.mes || '');
        return `[${i + 1} · ${who}]: ${clip(txt, 550)}`;
    }).join('\n\n');

    const sys = 'Ты — модуль калибровки игровых часов для текстовой RPG. По контексту карточки игры, лорбука и сообщений чата определи точную текущую дату и время ("time") и дату старта Дня 1 ("start_time") в формате строго "ГГГГ-ММ-ДД ЧЧ:ММ".\n'
        + 'Правила:\n'
        + '1) Учитывай эпоху, канонический год сеттинга (например, 2010 для The Walking Dead, если в чате не указан иной год), время года и погоду из карточки/лорбука.\n'
        + '2) Время суток ("ЧЧ:ММ") определяй строго по последней сцене (например, «до темноты 20 минут» / «сумерки» осенью → ~18:40, «рассвет» → ~06:00, «полдень» → ~12:00).\n'
        + '3) Если с начала чата прошёл 1 день или меньше, "start_time" совпадает с началом первого дня.\n'
        + 'Ответь СТРОГО одним JSON-объектом без пояснений до и после:\n'
        + '{"time":"2010-10-15 18:40","start_time":"2010-10-15 18:40","reason":"краткое пояснение в 1 предложении"}';

    const user = `${worldCtx ? `=== КАРТОЧКА И ЛОРБУК ===\n${worldCtx}\n\n` : ''}=== СООБЩЕНИЯ ЧАТА ===\n${chatSnippet || '(чат пока пуст)'}`;
    const raw = await callTech(sys, user, 450, 0.15, '', { task: 'Калибровка даты и времени' });
    const parsed = parsePatch(raw);
    const dt = parseT(parsed?.time);
    if (!dt) throw new Error('Техмодель не вернула корректную дату в формате ГГГГ-ММ-ДД ЧЧ:ММ');
    const stDt = parseT(parsed?.start_time) || dt;
    return {
        time: fmtT(dt),
        startTime: fmtT(stDt),
        reason: String(parsed?.reason || '').trim(),
    };
}
