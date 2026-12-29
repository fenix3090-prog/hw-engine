// Контекстный физический, анатомический и психологический реализм (интим, травмы/бой, жестокость/угрозы).
// Активируется СТРОГО по контексту сцены (0 токенов в спокойных диалогах) и не конфликтует с механиками других жанров.
import { fieldText } from './runtime-field.js';

export const INTIMACY_SCENE_RE = /(?:^|[^\p{L}])(?:разде[влт]|обнаж|голы[йемх]|голая|наг[оауы]|член|пенис|фаллос|эрекц|стояк|влагалищ|киск|пизд|промежност|клитор|лобк|груд[ьи]|соск|ареол|анал|сфинктер|поп[ауе]|жоп[ауе]|ягодиц|интим|секс|близост|проник|вош[её]л|войти|входит|ввести|насади|трах|оральн|минет|в\s+рот|горл[оае]|смазк|возбужд|оргазм|кончи|залит|семя|сперм|ласк|поцелу[йя]|раздвин|сжал[аи]?|размер[ауы]?|обхват|глубин|игрушк|вибрат|пробк|бель[её]|трусик|лифчик|корсет|прижал[аои]?сь\s+телом|обхватил\s+за\s+талию|б[её]др[аоеу]|пах[ауе]?)(?!\p{L})/iu;

export const COMBAT_PHYSICS_RE = /(?:^|[^\p{L}])(?:драк[ауеи]|дер[уё]т|бой|схватк|выстрел|стреля|палит|пул[яиюей]|дробь|осколок|взрыв|удар(?:ил|а|ом|ы|ить)?|бь[её]т|бить|изби|врезал|вмазал|пнул|пина[елт]|пощ[её]чин|слома[лт]|лома[ею]|вывих|хруст\s+кост|перелом|душ[иау]|придуш|перехватил\s+горло|схватил\s+за\s+горло|швырн|бросил\s+о|ударил\s+о|клинок|меч|кинжал|нож|порез|ранил|ранен|проткнул|вонзил|кров[ьи]|кровотеч|хлестн|кнут|плеть|розг|пытка|пыта[еюл]|ожог|обж[её]г|синяк|гематом|рассек|разбил\s+(?:лицо|нос|губ|бров)|в\s+пах|в\s+живот|в\s+челюст|под\s+дых|рёбр|ребр|боль[юи]?|закричал\s+от\s+боли|захват|заломил|скрутил)(?!\p{L})/iu;

export const CRUELTY_VIOLENCE_RE = /(?:^|[^\p{L}])(?:жесток|пытк|пыта[еюл]|истяза|казн[иья]|расстрел|доби[влт]|приконч|убить|убил|убь[её]|труп|мертвец|казнить|зарезать|перерезал\s+горло|вспорол|выстрелил\s+в\s+(?:голов|лицо|упор)|приставил\s+(?:ствол|нож|пистолет|клинок)|наставил\s+(?:ствол|ружь|пистолет|оружи)|связа[лн]|наручник|плен|в\s+плену|заложник|клетк|подвал|угрожа|шантаж|слома[лт]\s+(?:вол|пальц|нос|руку)|унижа|унижен|принуд|изнасил|силой\s+(?:взял|заставил|повалил)|изби[влт]|моли[лт]\s+о|умоля|пощад|закричал|вопль|истерик|паник|ужас|оцепенен|тошнот|рвот|лужа\s+крови|истека[ею]т\s+кровь|вырвал|отрубил|отрезал|выжег|клейм|утилиз|закопа[ейтм]|пристрел|расправ|беспощад|хладнокров|садизм|садист)(?!\p{L})/iu;

const numRu = s => {
    const n = Number(String(s || '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
};

function gatherBodyBlob(e, readField = null) {
    const keys = [
        'Внешность и параметры', 'Внешность и приметы', 'Внешность',
        'Описание и возраст', 'Описание и роль', 'Описание и прошлое',
        'Интимная физиология', 'Интимная физиология и опыт',
        'Особенности физиологии', 'Изменения физиологии', 'Био-свойства', 'Особенности тела',
        'Состояние и место', 'Самочувствие и лечение', 'Здоровье и раны',
        'Здоровье, раны и усталость', 'Усталость и потребности', 'Травмы',
        'Установки и внушения', 'Установки и эффекты', 'Навыки и способности',
        'Экипировка', 'Личные принадлежности', 'Игрушки', 'Интимные предметы',
    ];
    const parts = [];
    for (const k of keys) {
        if (readField && !readField(k)) continue;
        const v = fieldText(e, k, true);
        if (typeof v === 'string' && v.trim()) parts.push(v.trim());
    }
    if (e?.hwSheet?.v === 1 && Array.isArray(e.hwSheet.rows)) {
        for (const r of e.hwSheet.rows) {
            if (!r || r.end) continue;
            if (['body', 'change', 'item'].includes(r.kind)) {
                parts.push([r.name, r.note, r.where, r.effect].filter(Boolean).join(' '));
            }
        }
    }
    return parts.join(' | ');
}

function readNumericScale(e, names) {
    if (!e?.a || typeof e.a !== 'object') return null;
    for (const nm of names) {
        const hit = Object.keys(e.a).find(k => k.trim().toLowerCase() === nm);
        if (!hit) continue;
        const raw = e.a[hit];
        if (raw == null || raw === '') continue;
        const n = Number(String(raw).replace(',', '.').match(/-?\d+(?:\.\d+)?/)?.[0]);
        if (Number.isFinite(n)) {
            const maxHint = Number(e.m?.[hit]?.max);
            const max = Number.isFinite(maxHint) && maxHint > 0 ? maxHint : (n > 10 ? 100 : 10);
            return { val: n, max, pct: Math.round((n / max) * 100) };
        }
    }
    return null;
}

export function extractBodyMetrics(e, readField = null) {
    if (!e || (!e.p && !['Characters', 'Спутники и творения'].includes(e.g))) return null;
    const blob = gatherBodyBlob(e, readField);
    if (!blob && !e.a) return null;

    let lengthCm = null, widthCm = null, girthCm = null;
    const mPair = /(?:член|пенис|фаллос|ствол)[^.;|\n]{0,45}?(\d{1,2}(?:[.,]\d)?)\s*[xх×]\s*(\d(?:[.,]\d)?)\s*см/i.exec(blob);
    if (mPair) {
        lengthCm = numRu(mPair[1]);
        widthCm = numRu(mPair[2]);
    } else {
        const mLen = /(?:член|пенис|фаллос|ствол)[^.;|\n]{0,45}?(\d{1,2}(?:[.,]\d)?)\s*см/i.exec(blob);
        if (mLen) lengthCm = numRu(mLen[1]);
    }
    const mGirth = /обхват\s*(?:[:—–-]|\s)\s*(\d{1,2}(?:[.,]\d)?)\s*см/i.exec(blob);
    if (mGirth) girthCm = numRu(mGirth[1]);
    else if (widthCm != null) girthCm = Math.round(widthCm * 3.14 * 10) / 10;

    const verbalExtreme = /(?:огромн|гигантск|чудовищн|массивн|исполинск|нечеловеческ)[^.;|\n]{0,24}(?:член|пенис|фаллос|ствол)|(?:член|пенис|фаллос|ствол)[^.;|\n]{0,24}(?:огромн|гигантск|чудовищн|массивн)/i.test(blob);
    const verbalLarge = verbalExtreme || /(?:больш|крупн|толст|длинн|внушительн)[^.;|\n]{0,24}(?:член|пенис|фаллос|ствол)|(?:член|пенис|фаллос|ствол)[^.;|\n]{0,24}(?:больш|крупн|толст|внушительн)/i.test(blob);

    const mHeight = /рост\s*(?:[:—–-~≈]|\s)*(\d{2,3})\s*см/i.exec(blob);
    const heightCm = mHeight ? Number(mHeight[1]) : null;
    const mWeight = /вес\s*(?:[:—–-~≈]|\s)*(\d{2,3})\s*кг/i.exec(blob);
    const weightKg = mWeight ? Number(mWeight[1]) : null;
    const mBreast = /груд[ьи]\s*(?:[:—–-]|\s)\s*([0-9]+(?:[.,][0-9])?(?:\s*\([A-ZА-Я]{1,3}\))?|[A-G]{1,2}(?:\+|-)?)/i.exec(blob);
    const breast = mBreast ? mBreast[1].trim() : '';

    const mArousal = /возбуждени[ея]\s*(?:[:—–-]|\s)*\(?\s*(\d{1,2})\s*\/\s*(7|10)/i.exec(blob);
    const numArousal = readNumericScale(e, ['возбуждение']);
    const arousal = mArousal
        ? { val: Number(mArousal[1]), max: Number(mArousal[2]), pct: Math.round((Number(mArousal[1]) / Number(mArousal[2])) * 100) }
        : numArousal;

    const virgin = /(?:^|[^а-яё])девственн/i.test(blob) && !/не\s+девственн|лишил[ао]сь\s+девствен/i.test(blob);
    const veryTight = /(?:очень\s+узк|крайне\s+узк|маленьк\w*\s+(?:влагалищ|киск|проход|отверст|лон)|крошечн\w*\s+(?:влагалищ|киск|проход)|миниатюрн[^.;|\n]{0,24}(?:губ|влагалищ|киск|проход)|тесн(?:ое|ая|ый)|влагалищ\w*[^.;|\n]{0,24}(?:маленьк|крошечн|очень\s+узк|тесн|туг))/i.test(blob);
    const tight = veryTight || /(?:^|[^а-яё])(?:узк(?:ое|ий|ая)|туг(?:ое|ой|ая))(?=\s|$|[,.;|])/i.test(blob);
    const shallow = /неглубок|малая\s+глубин|коротк\w*\s+канал/i.test(blob);
    const analUntouched = /анал[^.;|\n]{0,35}(?:нетронут|девствен|очень\s+туг|тугой|узк|ни\s+разу)/i.test(blob);
    const lowLube = /сух[ао]|слабая\s+смазк|мало\s+смазки|без\s+смазки/i.test(blob);
    const abundantLube = /обильн[аоя]\w*\s+смазк|сильно\s+мокр/i.test(blob);
    const highSensitivity = /высокая\s+чувствительн|повышенн\w*\s+чувствительн|сверхчувствительн|гиперчувствительн|очень\s+чувствительн/i.test(blob);
    const pregnant = /беременн|на\s+\d+\s*(?:недел|месяц)/i.test(blob) && !/не\s+беременн/i.test(blob);
    const lactating = /лактац|кормящ|молоко\s+в\s+груд/i.test(blob);

    const petite = (heightCm != null && heightCm <= 163) || (weightKg != null && weightKg <= 51) || /миниатюрн|хрупк/i.test(blob);
    const muscular = (heightCm != null && heightCm >= 182) || (weightKg != null && weightKg >= 85) || /крепк\w*\s+(?:тренирован|телослож|слож)|атлетич|мускул|массивн\w*\s+(?:телослож|плеч|фигур)|широкоплеч/i.test(blob);
    const injured = /(?:ранен|перелом|вывих|кровотеч|сотрясен|трещин|порез|ожог|пулев\w*\s+ран|ножев\w*\s+ран|гематом)/i.test(blob) && !/здоров\.?\s*$/i.test(blob);

    const hasPainBlock = /\[(?:ЭФФЕКТ:\s*Снятие боли|УСТАНОВКА:\s*Мазохизм|ВРЕМЕННО:\s*Гибкость|ВРЕМЕННО:\s*Временное бессмертие)|обезбол|анестез|болевой\s+порог\s+отключ|редактор\s+боли|имплант[^.;|\n]{0,20}боли/i.test(blob);
    const hasBodyMagic = /\[(?:ПЛОТЬ|ВРЕМЕННО:\s*Гибкость|БИО-СВОЙСТВО:\s*(?:Растяжим|Эластич))|регенерац|эластичност\w*\s+тканей|магическ\w*\s+адаптац/i.test(blob);
    const hasSuperBody = /сверхчеловеч|регенерац|магическ\w*\s+щит|барьер|киберимплант|подкожн\w*\s+брон|экзоскелет|бессмерт|вампир|оборотен|демон|голем|\[(?:АРТЕФАКТ|БИО-СВОЙСТВО|ЩИТ|БАРЬЕР|БРОНЯ)/i.test(blob);

    const hasPenis = lengthCm != null || verbalLarge;
    const hasPartnerAnatomy = virgin || tight || shallow || analUntouched || !!breast || pregnant || lactating || highSensitivity || /влагалищ|клитор|смазк|маленьк|узк|анал/i.test(blob);
    const hasCombatBuild = heightCm != null || weightKg != null || petite || muscular || injured || hasSuperBody;
    if (!hasPenis && !hasPartnerAnatomy && !hasCombatBuild) return null;

    return {
        name: e.n, isHero: !!e.p,
        lengthCm, widthCm, girthCm, verbalExtreme, verbalLarge,
        heightCm, weightKg, breast, arousal,
        virgin, veryTight, tight, shallow, analUntouched, lowLube, abundantLube,
        highSensitivity, pregnant, lactating,
        petite, muscular, injured,
        hasPainBlock, hasBodyMagic, hasSuperBody,
    };
}

function sizeTier(m) {
    if (!m) return 'none';
    if (m.lengthCm != null) {
        const l = m.lengthCm, g = m.girthCm || 0;
        if (l >= 23 || g >= 18) return 'extreme';
        if (l >= 19 || g >= 15.5) return 'large';
        if (l >= 16 || g >= 13.5) return 'above_avg';
        return 'avg';
    }
    if (m.verbalExtreme) return 'extreme';
    if (m.verbalLarge) return 'large';
    return 'none';
}

export function intimacyPhysicsPrompt(st, fullEnts, sceneText = '', readerOf = null, opts = {}) {
    const mode = String(opts.mode || 'universal');
    if (mode === 'off') return '';
    const text = String(sceneText || '');
    if (!text || !INTIMACY_SCENE_RE.test(text)) return '';
    const actors = (fullEnts || []).filter(e => e && (e.p || ['Characters', 'Спутники и творения'].includes(e.g)));
    if (actors.length < 1) return '';

    const metrics = actors.map(e => extractBodyMetrics(e, readerOf ? readerOf(e) : null)).filter(Boolean);
    const males = metrics.filter(m => m.lengthCm != null || m.verbalLarge);
    const partners = metrics.filter(m => (!m.lengthCm && !m.verbalLarge) || m.virgin || m.tight || m.shallow || m.analUntouched || m.breast || m.pregnant || m.lactating);

    const lines = [];
    for (const m of males) {
        const tier = sizeTier(m);
        const dim = m.lengthCm != null
            ? `${m.lengthCm}${m.widthCm != null ? '×' + m.widthCm : ''} см${m.girthCm != null ? ` (обхват ${m.girthCm} см)` : ''}`
            : (tier === 'extreme' ? 'экстремальный размер' : 'крупный размер');
        const tag = tier === 'extreme' ? 'ОЧЕНЬ КРУПНЫЙ / ЭКСТРЕМАЛЬНЫЙ'
            : tier === 'large' ? 'ОЩУТИМО КРУПНЫЙ'
            : tier === 'above_avg' ? 'ВЫШЕ СРЕДНЕГО / ПЛОТНЫЙ' : 'обычный';
        const extra = [
            m.heightCm ? `рост ${m.heightCm} см` : '',
            m.arousal ? `возбуждение ${m.arousal.val}/${m.arousal.max}` : '',
        ].filter(Boolean).join(', ');
        lines.push(`• ${m.name}: член ${dim} — ${tag}${extra ? ` (${extra})` : ''}.`);
    }
    for (const p of partners) {
        const flags = [];
        if (p.petite) flags.push(p.heightCm ? `миниатюрная (${p.heightCm} см)` : 'миниатюрное сложение');
        if (p.breast) flags.push(`грудь ${p.breast}`);
        if (p.virgin) flags.push('девственница');
        if (p.veryTight) flags.push('очень узкий/тесный проход');
        else if (p.tight) flags.push('узкий/тугой проход');
        if (p.shallow) flags.push('небольшая глубина');
        if (p.analUntouched) flags.push('анал нетронут и тугой');
        if (p.arousal) flags.push(`возбуждение ${p.arousal.val}/${p.arousal.max}`);
        if (p.lowLube) flags.push('слабая смазка / сухо');
        else if (p.abundantLube) flags.push('обильная смазка');
        if (p.highSensitivity) flags.push('повышенная чувствительность');
        if (p.pregnant) flags.push('беременность (учитывать живот, уязвимость и физиологию)');
        if (p.lactating) flags.push('лактация / чувствительная грудь');
        if (p.injured) flags.push('есть травмы/боль — ограничивают позы и движения');
        if (p.hasPainBlock) flags.push('есть обезболивание/блок боли (но механическое растяжение и микротравмы тканей реальны)');
        if (p.hasBodyMagic) flags.push('есть адаптация/модификация тканей из карточки');
        if (flags.length) lines.push(`• ${p.name}: ${flags.join(', ')}.`);
    }

    const worldOverride = opts.isPravoVladyki
        ? 'прямое воздействие Аспекта Жизни и Плоти ([ПЛОТЬ] / [Гибкость]) или активные эффекты из карточки'
        : 'явно указанные в карточке/лоре способности, магия, импланты, аугментации или законы этого мира';

    if (mode === 'cinematic') {
        return '[ФИЗИОЛОГИЯ И ТЕЛЕСНОСТЬ В ИНТИМНОЙ СЦЕНЕ (мягкий жанровый режим)]\n'
            + (lines.length ? lines.join('\n') + '\n' : '')
            + '• Отражай реальные пропорции, анатомию, чувствительность, дыхание, смазку, вес тел и усталость из карточек (без игнорирования размеров и без мгновенной готовности). Особые правила мира и эффекты из карточек имеют приоритет.';
    }

    const maxTier = males.reduce((best, m) => {
        const order = { none: 0, avg: 1, above_avg: 2, large: 3, extreme: 4 };
        const t = sizeTier(m);
        return order[t] > order[best] ? t : best;
    }, 'none');

    const hasMismatch = (maxTier === 'extreme' || maxTier === 'large')
        && partners.some(p => !p.hasBodyMagic && (p.virgin || p.veryTight || p.tight || p.shallow || p.petite || p.analUntouched || p.lowLube || (p.arousal && p.arousal.pct <= 40)));

    const rules = [
        '1) АНАТОМИЯ, ПРОПОРЦИИ И РЕАКЦИЯ: при обнажении, осмотре или первом контакте персонаж достоверно реагирует на реальное строение, размеры, вес и особенности тела из карточки (взгляд, сбившееся дыхание, напряжение мышц, смущение, страх, интерес или отстранение — строго по опыту и характеру). Не игнорируй сантиметры, форму, чувствительность груди/сосков/клитора/головки и разницу габаритов.',
    ];
    if (hasMismatch || maxTier === 'extreme') {
        rules.push(`2) АНАТОМИЧЕСКОЕ НЕСООТВЕТСТВИЕ И СОПРОТИВЛЕНИЕ ТКАНЕЙ (ЗАПРЕЩЕНА «РЕЗИНОВАЯ» ФИЗИКА): крупный/экстремальный размер при узком/неглубоком/девственном канале или нетронутом анале вызывает острую, режущую, распирающую боль и физическое сопротивление тканей — не «мгновенное наслаждение». Без долгой подготовки, обильной смазки или ${worldOverride} такой размер не входит быстро и целиком: описывай упор в глубине, спазм мышц, трение, микронадрывы/кровь, сбитое дыхание, дрожь, попытки отстраниться или болевой шок.`);
    } else if (maxTier === 'large') {
        rules.push('2) ФИЗИКА КРУПНОГО РАЗМЕРА И КОНТАКТА: тугое, постепенное вхождение с ощутимым растяжением и упором в глубине; при сухости, низком возбуждении или спешке — жжение, спазм, микротрещины и боль. В оральном контакте учитывай предел глубины, напряжение челюсти, слюноотделение и рвотный рефлекс; в анальном без подготовки — резкий спазм и сильную боль.');
    } else {
        rules.push('2) ФИЗИОЛОГИЯ ВОЗБУЖДЕНИЯ И КОНТАКТА: смазка, набухание тканей, эрекция и расслабление мышц зависят от реального возбуждения, стимуляции и состояния персонажа (страх, стресс, холод, боль или сухость мешают расслаблению и дают трение, спазм и болезненность, а не мгновенную готовность).');
    }
    rules.push(`3) ТЕЛЕСНЫЕ РЕАКЦИИ И ПОСЛЕДСТВИЯ: передавай непроизвольные отклики тела (пульс, пот, покраснение, дрожь бёдер, спазмы, тяжесть дыхания, позу и опору, уязвимость травм/беременности). Надрывы, отёк, жжение, слабость, сбитая походка и следы контакта сохраняются после сцены до естественного восстановления или лечения (приоритет: ${worldOverride} всегда работают поверх базовой физиологии).`);

    return '[СТРОЕНИЕ ТЕЛА, ПОЛОВЫХ ОРГАНОВ И ФИЗИОЛОГИЯ В ИНТИМНОЙ СЦЕНЕ — РЕАЛИЗМ, ОБЯЗАТЕЛЬНО ОТРАЖАТЬ]\n'
        + (lines.length ? lines.join('\n') + '\n' : '')
        + rules.join('\n');
}

export function combatPhysicsPrompt(st, fullEnts, sceneText = '', readerOf = null, opts = {}) {
    const mode = String(opts.mode || 'universal');
    if (mode === 'off') return '';
    const text = String(sceneText || '');
    if (!text || !COMBAT_PHYSICS_RE.test(text)) return '';

    const actors = (fullEnts || []).filter(e => e && (e.p || ['Characters', 'Спутники и творения'].includes(e.g)));
    const buildHints = [];
    for (const e of actors.slice(0, 6)) {
        const m = extractBodyMetrics(e, readerOf ? readerOf(e) : null);
        if (!m) continue;
        const bits = [];
        if (m.heightCm) bits.push(`${m.heightCm} см`);
        if (m.weightKg) bits.push(`${m.weightKg} кг`);
        if (m.muscular) bits.push('крепкое/крупное сложение');
        else if (m.petite) bits.push('хрупкое/миниатюрное сложение');
        if (m.injured) bits.push('уже ранен(а)');
        if (m.hasSuperBody) bits.push('есть сверхсилы/защита/импланты в карточке');
        if (bits.length) buildHints.push(`• ${m.name}: ${bits.join(', ')}.`);
    }

    const overrideNote = opts.isPravoVladyki
        ? 'если у цели нет активного щита, регенерации, [Временного бессмертия] или исцеления Аспектом Жизни и Плоти'
        : 'если в карточке/лоре не указаны броня, щит, импланты, сверхпрочность, регенерация или особые правила этого мира';

    if (mode === 'cinematic') {
        return '[ФИЗИКА БОЯ И ТРАВМ (жанровый режим)]\n'
            + (buildHints.length ? buildHints.join('\n') + '\n' : '')
            + `• Учитывай габариты, силу, отдачу оружия и реальные раны — без полной неуязвимости, но с соблюдением способностей и правил выбранного сеттинга (${overrideNote}).`;
    }

    return '[ФИЗИКА БОЯ, ВОЗДЕЙСТВИЙ НА ТЕЛО И ТРАВМ — ЖЁСТКИЙ РЕАЛИЗМ]\n'
        + (buildHints.length ? buildHints.join('\n') + '\n' : '')
        + '1) Мгновенная телесная отдача: удары в пах, живот, солнечное сплетение, печень, челюсть, висок или по коленям сбивают дыхание, оглушают, вызывают спазм, тошноту и потерю равновесия; удушение мгновенно перекрывает голос, даёт хрип, панику и потемнение в глазах. Огнестрел и клинок дают резкий шок, кровопотерю и оглушающий шум выстрела в помещении.\n'
        + '2) Разница массы, силы и функциональные ограничения: крупный и подготовленный боец физически подавляет более лёгкую цель в захвате; сломанные пальцы/рука не держат оружие, сломанные рёбра не дают глубоко вдохнуть, ранение в ногу лишает опоры, потеря крови вызывает холодную испарину, слабость и спутанность. Персонаж НЕ игнорирует тяжёлую боль как в боевике.\n'
        + `3) Длительность последствий: кровь, гематомы, отёк, сотрясение, хромота и болевой шок сохраняются до реальной помощи или лечения (${overrideNote} — активные механики сеттинга всегда в приоритете).`;
}

export function crueltyReactionsPrompt(st, fullEnts, sceneText = '', readerOf = null, opts = {}) {
    const mode = String(opts.mode || 'universal');
    if (mode === 'off') return '';
    const text = String(sceneText || '');
    if (!text || !CRUELTY_VIOLENCE_RE.test(text)) return '';

    const actors = (fullEnts || []).filter(e => e && !e.p && ['Characters', 'Спутники и творения'].includes(e.g));
    const stanceHints = [];
    const psyFields = ['Характер и мировоззрение', 'Характер', 'Границы и табу', 'Лояльность и скрытые мотивы', 'Знания и слепые зоны', 'Отношение к герою'];
    for (const e of actors.slice(0, 6)) {
        const read = readerOf ? readerOf(e) : null;
        const bits = [];
        for (const fk of psyFields) {
            if (read && !read(fk)) continue;
            const v = fieldText(e, fk, true);
            if (typeof v === 'string' && v.trim()) {
                bits.push(v.replace(/\s+/g, ' ').trim().slice(0, 110));
                if (bits.length >= 2) break;
            }
        }
        const fear = readNumericScale(e, ['страх', 'паника', 'стресс']);
        const pain = readNumericScale(e, ['боль']);
        const scales = [
            fear && fear.val > 0 ? `страх/стресс ${fear.val}/${fear.max}` : '',
            pain && pain.val > 0 ? `боль ${pain.val}/${pain.max}` : '',
        ].filter(Boolean).join(', ');
        if (bits.length || scales) {
            stanceHints.push(`• ${e.n}: ${[scales, ...bits].filter(Boolean).join(' | ').slice(0, 210)}`);
        }
    }

    if (mode === 'cinematic') {
        return '[РЕАКЦИИ НА ЖЕСТОКОСТЬ И УГРОЗУ (жанровый режим)]\n'
            + (stanceHints.length ? stanceHints.join('\n') + '\n' : '')
            + '• Реакции каждого NPC соответствуют строго его карточке и тону мира: без внезапных нравоучений и без «картонного» равнодушия.';
    }

    const grittyExtra = mode === 'gritty'
        ? '\n3) Цена жестокости и долгое эхо: свидетели и жертвы не «отходят» через минуту — остаются недоверие, страх, травма, ненависть, оцепенение или расчётливая месть; жестокость меняет репутацию и динамику группы по реальным уликам.'
        : '';

    return '[РЕАКЦИИ НА ЖЕСТОКОСТЬ, УГРОЗЫ И НАСИЛИЕ — БЕЗ МОРАЛИЗАТОРСТВА И БЕЗ КАРТОНА]\n'
        + (stanceHints.length ? stanceHints.join('\n') + '\n' : '')
        + '1) Верность характеру и мировоззрению из карточки (КРИТИЧНО): каждый персонаж реагирует на жестокость, пытку, казнь, угрозу или чужую беспомощность СТРОГО по своей карточке. Хладнокровные, циничные, расчётливые или жестокие персонажи НЕ впадают внезапно в муки совести, жалость и проповеди о «правильности/человечности». Обычные, мирные или запуганные NPC, напротив, НЕ держатся как бесстрашные киногерои — при угрозе или насилии они впадают в ступор, дрожат, заикаются, плачут, умоляют, врут, торгуются, пытаются бежать или в отчаянии бросаются в ответ.\n'
        + '2) Телесная и нервная реакция на террор/жестокость: передавай живую физиологию стресса — выброс адреналина, перехваченное дыхание, спазм в животе, тошноту, подкашивающиеся ноги, расширенные зрачки, срывающийся голос, холодную испарину, оцепенение или диссоциацию. Запрещены шаблонные «психотерапевтические» речи и авторское морализаторство — описывай происходящее трезво и нейтрально, уважая законы и активные эффекты текущего сеттинга.'
        + grittyExtra;
}

export function physicalRealismPrompt(st, fullEnts, sceneText = '', readerOf = null, opts = {}) {
    const mode = String(opts.mode || 'universal');
    if (mode === 'off') return '';
    const physOn = opts.physRealism !== false;
    const crueltyOn = opts.crueltyRealism !== false;
    const parts = [];
    if (physOn) {
        parts.push(
            intimacyPhysicsPrompt(st, fullEnts, sceneText, readerOf, opts),
            combatPhysicsPrompt(st, fullEnts, sceneText, readerOf, opts),
        );
    }
    if (crueltyOn) {
        parts.push(crueltyReactionsPrompt(st, fullEnts, sceneText, readerOf, opts));
    }
    return parts.filter(Boolean).join('\n\n');
}
