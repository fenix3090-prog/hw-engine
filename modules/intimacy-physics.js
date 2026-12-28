// Жёсткий физический и анатомический реализм в интимных сценах и драках/насилии.
// Активируется только по контексту сцены (0 токенов в обычных спокойных диалогах).
import { fieldText } from './runtime-field.js';

export const INTIMACY_SCENE_RE = /(?:^|[^\p{L}])(?:разде[влт]|обнаж|голы[йемх]|голая|наг[оауы]|член|пенис|фаллос|эрекц|влагалищ|киск|пизд|промежност|клитор|лобк|груд[ьи]|соск|анал|поп[ауе]|жоп[ауе]|ягодиц|интим|секс|близост|проник|вош[её]л|войти|входит|ввести|насади|трах|оральн|минет|в\s+рот|горл[оае]|смазк|возбужд|оргазм|кончи|залит|семя|сперм|ласк|поцелу[йя]|раздвин|сжал[аи]?|размер[ауы]?|обхват|глубин|игрушк|вибрат|пробк|бель[её]|трусик|лифчик|корсет)(?!\p{L})/iu;

export const COMBAT_PHYSICS_RE = /(?:^|[^\p{L}])(?:драк[ауеи]|дер[уё]т|бой|схватк|удар(?:ил|а|ом|ы|ить)?|бь[её]т|бить|изби|врезал|вмазал|пнул|пина[елт]|пощ[её]чин|слома[лт]|лома[ею]|вывих|хруст\s+кост|перелом|душ[иау]|придуш|перехватил\s+горло|схватил\s+за\s+горло|швырн|бросил\s+о|ударил\s+о|клинок|меч|кинжал|нож|порез|ранил|ранен|проткнул|вонзил|кров[ьи]|кровотеч|хлестн|кнут|плеть|розг|пытка|пыта[еюл]|ожог|обж[её]г|синяк|гематом|рассек|разбил\s+(?:лицо|нос|губ|бров)|в\s+пах|в\s+живот|в\s+челюст|под\s+дых|рёбр|ребр|боль[юи]?|закричал\s+от\s+боли)(?!\p{L})/iu;

const numRu = s => {
    const n = Number(String(s || '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
};

function gatherBodyBlob(e, readField = null) {
    const keys = [
        'Внешность и параметры', 'Внешность', 'Интимная физиология',
        'Особенности физиологии', 'Изменения физиологии', 'Био-свойства',
        'Состояние и место', 'Самочувствие и лечение', 'Травмы',
        'Установки и внушения', 'Личные принадлежности', 'Игрушки', 'Интимные предметы',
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

export function extractBodyMetrics(e, readField = null) {
    if (!e || (!e.p && !['Characters', 'Спутники и творения'].includes(e.g))) return null;
    const blob = gatherBodyBlob(e, readField);
    if (!blob) return null;

    let lengthCm = null, widthCm = null, girthCm = null;
    const mPair = /(?:член|пенис|фаллос|ствол)[^.;|\n]{0,40}?(\d{1,2}(?:[.,]\d)?)\s*[xх×]\s*(\d(?:[.,]\d)?)\s*см/i.exec(blob);
    if (mPair) {
        lengthCm = numRu(mPair[1]);
        widthCm = numRu(mPair[2]);
    } else {
        const mLen = /(?:член|пенис|фаллос|ствол)[^.;|\n]{0,40}?(\d{1,2}(?:[.,]\d)?)\s*см/i.exec(blob);
        if (mLen) lengthCm = numRu(mLen[1]);
    }
    const mGirth = /обхват\s*(?:[:—–-]|\s)\s*(\d{1,2}(?:[.,]\d)?)\s*см/i.exec(blob);
    if (mGirth) girthCm = numRu(mGirth[1]);
    else if (widthCm != null) girthCm = Math.round(widthCm * 3.14 * 10) / 10;

    const verbalExtreme = /(?:огромн|гигантск|чудовищн|массивн|исполинск|нечеловеческ)[^.;|\n]{0,24}(?:член|пенис|фаллос|ствол)|(?:член|пенис|фаллос|ствол)[^.;|\n]{0,24}(?:огромн|гигантск|чудовищн|массивн)/i.test(blob);
    const verbalLarge = verbalExtreme || /(?:больш|крупн|толст|длинн|внушительн)[^.;|\n]{0,24}(?:член|пенис|фаллос|ствол)|(?:член|пенис|фаллос|ствол)[^.;|\n]{0,24}(?:больш|крупн|толст|внушительн)/i.test(blob);

    const mHeight = /рост\s*(?:[:—–-]|\s)\s*(\d{2,3})\s*см/i.exec(blob);
    const heightCm = mHeight ? Number(mHeight[1]) : null;
    const mWeight = /вес\s*(?:[:—–-]|\s)\s*(\d{2,3})\s*кг/i.exec(blob);
    const weightKg = mWeight ? Number(mWeight[1]) : null;
    const mBreast = /груд[ьи]\s*(?:[:—–-]|\s)\s*([0-9]+(?:[.,][0-9])?(?:\s*\([A-ZА-Я]{1,3}\))?)/i.exec(blob);
    const breast = mBreast ? mBreast[1].trim() : '';

    const mArousal = /возбуждени[ея]\s*(?:[:—–-]|\s)*\(?\s*(\d{1,2})\s*\/\s*(7|10)/i.exec(blob);
    const arousal = mArousal ? { val: Number(mArousal[1]), max: Number(mArousal[2]) } : null;

    const virgin = /(?:^|[^а-яё])девственн/i.test(blob) && !/не\s+девственн|лишил[ао]сь\s+девствен/i.test(blob);
    const veryTight = /(?:очень\s+узк|крайне\s+узк|маленьк\w*\s+(?:влагалищ|киск|проход|отверст|лон)|крошечн\w*\s+(?:влагалищ|киск|проход)|миниатюрн[^.;|\n]{0,24}(?:губ|влагалищ|киск|проход)|тесн(?:ое|ая|ый)|влагалищ\w*[^.;|\n]{0,24}(?:маленьк|крошечн|очень\s+узк|тесн|туг))/i.test(blob);
    const tight = veryTight || /(?:^|[^а-яё])(?:узк(?:ое|ий|ая)|туг(?:ое|ой|ая))(?=\s|$|[,.;|])/i.test(blob);
    const shallow = /неглубок|малая\s+глубин|коротк\w*\s+канал/i.test(blob);
    const analUntouched = /анал[^.;|\n]{0,35}(?:нетронут|девствен|очень\s+туг|тугой|узк|ни\s+разу)/i.test(blob);
    const lowLube = /сух[ао]|слабая\s+смазк|мало\s+смазки|без\s+смазки/i.test(blob);
    const abundantLube = /обильн[аоя]\w*\s+смазк|сильно\s+мокр/i.test(blob);
    const petite = (heightCm != null && heightCm <= 163) || (weightKg != null && weightKg <= 51) || /миниатюрн|хрупк/i.test(blob);
    const hasPainBlock = /\[(?:ЭФФЕКТ:\s*Снятие боли|УСТАНОВКА:\s*Мазохизм|ВРЕМЕННО:\s*Гибкость|ВРЕМЕННО:\s*Временное бессмертие)/i.test(blob);
    const hasBodyMagic = /\[(?:ПЛОТЬ|ВРЕМЕННО:\s*Гибкость|БИО-СВОЙСТВО:\s*(?:Растяжим|Эластич))/i.test(blob);

    const hasPenis = lengthCm != null || verbalLarge;
    const hasPartnerAnatomy = virgin || tight || shallow || analUntouched || !!breast || /влагалищ|клитор|смазк|маленьк|узк|анал/i.test(blob);
    if (!hasPenis && !hasPartnerAnatomy) return null;

    return {
        name: e.n, isHero: !!e.p,
        lengthCm, widthCm, girthCm, verbalExtreme, verbalLarge,
        heightCm, weightKg, breast, arousal,
        virgin, veryTight, tight, shallow, analUntouched, lowLube, abundantLube, petite,
        hasPainBlock, hasBodyMagic,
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

export function intimacyPhysicsPrompt(st, fullEnts, sceneText = '', readerOf = null) {
    const text = String(sceneText || '');
    if (!text || !INTIMACY_SCENE_RE.test(text)) return '';
    const actors = (fullEnts || []).filter(e => e && (e.p || ['Characters', 'Спутники и творения'].includes(e.g)));
    if (actors.length < 2) return '';

    const metrics = actors.map(e => extractBodyMetrics(e, readerOf ? readerOf(e) : null)).filter(Boolean);
    const males = metrics.filter(m => m.lengthCm != null || m.verbalLarge);
    const partners = metrics.filter(m => (!m.lengthCm && !m.verbalLarge) || m.virgin || m.tight || m.shallow || m.analUntouched || m.breast);
    if (!males.length && !partners.length) return '';

    const lines = [];
    for (const m of males) {
        const tier = sizeTier(m);
        const dim = m.lengthCm != null
            ? `${m.lengthCm}${m.widthCm != null ? '×' + m.widthCm : ''} см${m.girthCm != null ? ` (обхват ${m.girthCm} см)` : ''}`
            : (tier === 'extreme' ? 'огромный размер' : 'крупный размер');
        const tag = tier === 'extreme' ? 'ОЧЕНЬ КРУПНЫЙ / ЭКСТРЕМАЛЬНЫЙ'
            : tier === 'large' ? 'ОЩУТИМО КРУПНЫЙ'
            : tier === 'above_avg' ? 'ВЫШЕ СРЕДНЕГО / ПЛОТНЫЙ' : 'обычный';
        lines.push(`• ${m.name}: член ${dim} — ${tag}.`);
    }
    for (const p of partners) {
        const flags = [];
        if (p.petite) flags.push(p.heightCm ? `миниатюрная (${p.heightCm} см)` : 'миниатюрное сложение');
        if (p.virgin) flags.push('девственница');
        if (p.veryTight) flags.push('очень узкое / маленькое влагалище');
        else if (p.tight) flags.push('узкое влагалище');
        if (p.shallow) flags.push('небольшая глубина');
        if (p.analUntouched) flags.push('анал нетронут и тугой');
        if (p.arousal) flags.push(`возбуждение ${p.arousal.val}/${p.arousal.max}`);
        if (p.lowLube) flags.push('слабая смазка / сухо');
        else if (p.abundantLube) flags.push('обильная смазка');
        if (p.hasPainBlock) flags.push('есть активное обезболивание/мазохизм (но механические разрывы и кровь всё равно реальны!)');
        if (flags.length) lines.push(`• ${p.name}: ${flags.join(', ')}.`);
    }
    if (!lines.length) return '';

    const maxTier = males.reduce((best, m) => {
        const order = { none: 0, avg: 1, above_avg: 2, large: 3, extreme: 4 };
        const t = sizeTier(m);
        return order[t] > order[best] ? t : best;
    }, 'none');

    const hasMismatch = (maxTier === 'extreme' || maxTier === 'large')
        && partners.some(p => !p.hasBodyMagic && (p.virgin || p.veryTight || p.tight || p.shallow || p.petite || p.analUntouched || p.lowLube || (p.arousal && p.arousal.val <= 3)));

    const rules = [
        '1) ЖИВАЯ РЕАКЦИЯ НА РАЗМЕРЫ: при виде, обнажении или первом прикосновении NPC ОБЯЗАН прямо и ярко отреагировать на реальные размеры из карточки (расширившиеся зрачки, сбившееся дыхание, шок, страх, паника «это в меня не поместится», отстранение или смущение — по опыту и характеру). Запрещено игнорировать сантиметры и пропорции.',
    ];
    if (hasMismatch || maxTier === 'extreme') {
        rules.push('2) АНАТОМИЧЕСКОЕ НЕСООТВЕТСТВИЕ — НЕСТЕРПИМАЯ БОЛЬ И ТРАВМЫ (ЗАПРЕЩЕНА «РЕЗИНОВАЯ» ФИЗИКА): большой/экстремальный член и маленькое/узкое/неглубокое/девственное влагалище (или нетронутый анал) — это НЕ удовольствие и НЕ «сладкая боль», а МУЧИТЕЛЬНАЯ, РЕЖУЩАЯ, РАЗРЫВАЮЩАЯ БОЛЬ! Такой размер физически НЕ входит легко и НЕ помещается целиком без долгой подготовки или прямого Аспекта Жизни и Плоти ([ПЛОТЬ] / [Гибкость]). При попытке войти быстро, глубоко или силой описывай реальное механическое сопротивление тканей, упор в глубине, НАДРЫВЫ И РАЗРЫВЫ СЛИЗИСТОЙ, КРОВЬ, спазм мышц, крик боли, слёзы, тошноту, болевой шок, попытки вырваться или обмякание от боли. КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНО превращать травматичное проникновение в «волну наслаждения» и «быстрое привыкание» за пару толчков!');
    } else if (maxTier === 'large') {
        rules.push('2) Физика крупного размера (19–22 см / обхват 15.5–17.5 см): тугое, медленное и дискомфортное/болезненное вхождение без обильной смазки и подготовки, ощутимое растяжение и болезненный упор в глубине, микротрещины и кровь при спешке, резкие ограничения при оральном контакте (рвотный рефлекс, усталость челюсти, неглубокий захват) и сильная боль в анале без подготовки.');
    } else {
        rules.push('2) Физика контакта: отражай реальное соответствие пропорций, узость, глубину, наличие смазки и уровень возбуждения (при слабом возбуждении 0–3/7, сухости, девственности или нетронутом анале — острая боль, спазм, ссадины/кровь и невозможность быстрого входа).');
    }
    rules.push('3) РЕАЛЬНЫЕ ПОСЛЕДСТВИЯ И ТРАВМЫ: надрывы, кровотечение, отёк, жгучая боль при движении, дрожь в ногах, сбитая походка и слабость НЕ исчезают сами по себе — они сохраняются после сцены и отражаются в состоянии персонажа вплоть до лечения или прямого исцеления Аспектом Жизни и Плоти. Даже при [Снятии боли] или [Мазохизме] физические разрывы и кровь всё равно происходят, если ткани не изменены магией Плоти.');

    return '[ФИЗИКА ТЕЛ, РАЗМЕРОВ И ТРАВМ В ИНТИМНОЙ СЦЕНЕ — ЖЁСТКИЙ РЕАЛИЗМ, ОБЯЗАТЕЛЬНО ОТРАЖАТЬ]\n'
        + lines.join('\n') + '\n' + rules.join('\n');
}

export function combatPhysicsPrompt(st, sceneText = '') {
    const text = String(sceneText || '');
    if (!text || !COMBAT_PHYSICS_RE.test(text)) return '';
    return '[ФИЗИКА ДРАКИ, УДАРОВ И ТРАВМ — ЖЁСТКИЙ РЕАЛИЗМ, БЕЗ «КИНОШНОЙ» НЕУЯЗВИМОСТИ]\n'
        + '1) Мгновенная телесная реакция на воздействие: каждый сильный удар, захват, удушение, вывих, перелом, порез или ожог вызывает НЕМЕДЛЕННУЮ и жёсткую физиологическую отдачу. Удар в солнечное сплетение, живот, пах, челюсть или висок сбивает дыхание, оглушает, валит с ног и не даёт спокойно разговаривать. Удушение мгновенно перекрывает голос, вызывает хрип, панику, потемнение в глазах и потерю сознания.\n'
        + '2) Травмы реально ограничивают тело: сломанные пальцы или рука не держат оружие и не сжимаются в кулак; сломанные рёбра не дают глубоко вдохнуть и двигаться без вскрика; глубокий порез или прокол даёт обильную кровь, слабость, холодную испарину, дрожь и болевой шок. Персонаж НЕ отмахивается от тяжёлой боли «стиснув зубы и продолжив бой как ни в чём не бывало».\n'
        + '3) Последствия сохраняются: кровь, гематомы, отёк, хромота, тошнота от сотрясения и болевой шок остаются у цели до реального лечения или исцеления Аспектом Жизни и Плоти (если у персонажа нет активного магического щита, регенерации или бессмертия в карточке).';
}

export function physicalRealismPrompt(st, fullEnts, sceneText = '', readerOf = null) {
    const parts = [
        intimacyPhysicsPrompt(st, fullEnts, sceneText, readerOf),
        combatPhysicsPrompt(st, sceneText),
    ].filter(Boolean);
    return parts.join('\n\n');
}
