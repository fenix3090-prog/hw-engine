// Физика тел, пропорций и размеров в интимных и откровенных сценах.
// Активируется только при наличии интимного/телесного контекста — 0 токенов в обычных диалогах.
import { fieldText } from './runtime-field.js';

export const INTIMACY_SCENE_RE = /(?:^|[^\p{L}])(?:разде[влт]|обнаж|голы[йемх]|голая|наг[оауы]|член|пенис|фаллос|эрекц|влагалищ|киск|промежност|клитор|лобк|груд[ьи]|соск|анал|поп[ауе]|ягодиц|интим|секс|близост|проник|вош[её]л|войти|входит|насади|трах|оральн|минет|в\s+рот|горл[оае]|смазк|возбужд|оргазм|кончи|семя|сперм|ласк|поцелу[йя]|раздвин|сжал[аи]?|размер[ауы]?|обхват|глубин|игрушк|вибрат|пробк|бель[её]|трусик|лифчик|корсет)(?!\p{L})/iu;

const numRu = s => {
    const n = Number(String(s || '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
};

function gatherBodyBlob(e, readField = null) {
    const keys = [
        'Внешность и параметры', 'Внешность', 'Интимная физиология',
        'Особенности физиологии', 'Изменения физиологии', 'Био-свойства',
        'Состояние и место', 'Личные принадлежности', 'Игрушки', 'Интимные предметы',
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
    const mPair = /(?:член|пенис|фаллос|ствол)[^.;|\n]{0,36}?(\d{1,2}(?:[.,]\d)?)\s*[xх×]\s*(\d(?:[.,]\d)?)\s*см/i.exec(blob);
    if (mPair) {
        lengthCm = numRu(mPair[1]);
        widthCm = numRu(mPair[2]);
    } else {
        const mLen = /(?:член|пенис|фаллос|ствол)[^.;|\n]{0,36}?(\d{1,2}(?:[.,]\d)?)\s*см/i.exec(blob);
        if (mLen) lengthCm = numRu(mLen[1]);
    }
    const mGirth = /обхват\s*(?:[:—–-]|\s)\s*(\d{1,2}(?:[.,]\d)?)\s*см/i.exec(blob);
    if (mGirth) girthCm = numRu(mGirth[1]);
    else if (widthCm != null) girthCm = Math.round(widthCm * 3.14 * 10) / 10;

    const mHeight = /рост\s*(?:[:—–-]|\s)\s*(\d{2,3})\s*см/i.exec(blob);
    const heightCm = mHeight ? Number(mHeight[1]) : null;
    const mWeight = /вес\s*(?:[:—–-]|\s)\s*(\d{2,3})\s*кг/i.exec(blob);
    const weightKg = mWeight ? Number(mWeight[1]) : null;
    const mBreast = /груд[ьи]\s*(?:[:—–-]|\s)\s*([0-9]+(?:[.,][0-9])?(?:\s*\([A-ZА-Я]{1,3}\))?)/i.exec(blob);
    const breast = mBreast ? mBreast[1].trim() : '';

    const mArousal = /возбуждени[ея]\s*(?:[:—–-]|\s)*\(?\s*(\d{1,2})\s*\/\s*(7|10)/i.exec(blob);
    const arousal = mArousal ? { val: Number(mArousal[1]), max: Number(mArousal[2]) } : null;

    const virgin = /(?:^|[^а-яё])девственн/i.test(blob) && !/не\s+девственн|лишил[ао]сь\s+девствен/i.test(blob);
    const veryTight = /очень\s+узк|миниатюрн[^.;|\n]{0,20}(?:губ|влагалищ)|тесн[аое]я?/i.test(blob);
    const tight = veryTight || /(?:^|[^а-яё])узк(?:ое|ий|ая)/i.test(blob);
    const shallow = /неглубок|малая\s+глубин/i.test(blob);
    const analUntouched = /анал[^.;|\n]{0,30}(?:нетронут|девствен|очень\s+туг|тугой)/i.test(blob);
    const lowLube = /сух[ао]|слабая\s+смазк|мало\s+смазки/i.test(blob);
    const abundantLube = /обильн[аоя]\w*\s+смазк|сильно\s+мокр/i.test(blob);
    const petite = (heightCm != null && heightCm <= 163) || (weightKg != null && weightKg <= 51) || /миниатюрн|хрупк/i.test(blob);

    const hasPenis = lengthCm != null;
    const hasPartnerAnatomy = virgin || tight || shallow || analUntouched || !!breast || /влагалищ|клитор|смазк/i.test(blob);
    if (!hasPenis && !hasPartnerAnatomy) return null;

    return {
        name: e.n, isHero: !!e.p,
        lengthCm, widthCm, girthCm,
        heightCm, weightKg, breast, arousal,
        virgin, veryTight, tight, shallow, analUntouched, lowLube, abundantLube, petite,
    };
}

function sizeTier(m) {
    if (!m || m.lengthCm == null) return 'none';
    const l = m.lengthCm, g = m.girthCm || 0;
    if (l >= 23 || g >= 18) return 'extreme';
    if (l >= 19 || g >= 15.5) return 'large';
    if (l >= 16 || g >= 13.5) return 'above_avg';
    return 'avg';
}

export function intimacyPhysicsPrompt(st, fullEnts, sceneText = '', readerOf = null) {
    const text = String(sceneText || '');
    if (!text || !INTIMACY_SCENE_RE.test(text)) return '';
    const actors = (fullEnts || []).filter(e => e && (e.p || ['Characters', 'Спутники и творения'].includes(e.g)));
    if (actors.length < 2) return '';

    const metrics = actors.map(e => extractBodyMetrics(e, readerOf ? readerOf(e) : null)).filter(Boolean);
    const males = metrics.filter(m => m.lengthCm != null);
    const partners = metrics.filter(m => !m.lengthCm || m.virgin || m.tight || m.shallow || m.analUntouched || m.breast);
    if (!males.length && !partners.length) return '';

    const lines = [];
    for (const m of males) {
        const dim = `${m.lengthCm}${m.widthCm != null ? '×' + m.widthCm : ''} см${m.girthCm != null ? ` (обхват ${m.girthCm} см)` : ''}`;
        const tier = sizeTier(m);
        const tag = tier === 'extreme' ? 'ОЧЕНЬ КРУПНЫЙ / ЭКСТРЕМАЛЬНЫЙ'
            : tier === 'large' ? 'ОЩУТИМО КРУПНЫЙ'
            : tier === 'above_avg' ? 'ВЫШЕ СРЕДНЕГО / ПЛОТНЫЙ' : 'обычный';
        lines.push(`• ${m.name}: член ${dim} — ${tag}.`);
    }
    for (const p of partners) {
        const flags = [];
        if (p.petite) flags.push(p.heightCm ? `миниатюрная (${p.heightCm} см)` : 'миниатюрное сложение');
        if (p.virgin) flags.push('девственница');
        if (p.veryTight) flags.push('очень узкое влагалище');
        else if (p.tight) flags.push('узкое влагалище');
        if (p.shallow) flags.push('небольшая глубина');
        if (p.analUntouched) flags.push('анал нетронут и тугой');
        if (p.arousal) flags.push(`возбуждение ${p.arousal.val}/${p.arousal.max}`);
        if (p.lowLube) flags.push('слабая смазка');
        else if (p.abundantLube) flags.push('обильная смазка');
        if (flags.length) lines.push(`• ${p.name}: ${flags.join(', ')}.`);
    }
    if (!lines.length) return '';

    const maxTier = males.reduce((best, m) => {
        const order = { none: 0, avg: 1, above_avg: 2, large: 3, extreme: 4 };
        const t = sizeTier(m);
        return order[t] > order[best] ? t : best;
    }, 'none');

    const rules = [
        '1) Реакция на размеры: при виде, обнажении или первом прикосновении NPC обязан естественно отреагировать на реальные параметры (взгляд, сбившееся дыхание, удивление, смущение, тревога или азарт — строго по характеру и опыту). Не игнорируй сантиметры из карточки.',
    ];
    if (maxTier === 'extreme') {
        rules.push('2) Физика экстремального размера (23+ см / обхват 18+ см): такой размер физически НЕ входит легко и НЕ помещается целиком без долгой подготовки, обильной смазки или прямого Аспекта Жизни и Плоти. Описывай сильное сопротивление и натяжение тканей, невозможность сразу принять на всю длину, болезненный упор в глубине, перехваченное дыхание, спазм/боль при спешке, резкие ограничения при оральном контакте (усталость челюсти, неглубокий захват) и резкую боль в тугом анале без подготовки.');
    } else if (maxTier === 'large') {
        rules.push('2) Физика крупного размера (19–22 см / обхват 15.5–17.5 см): тугое вхождение, заметное растяжение и распирание, необходимость смазки и постепенного темпа, ощутимый упор в глубине (особенно у миниатюрных/неглубоких партнёрш) и ограниченная глубина в оральном контакте.');
    } else {
        rules.push('2) Физика контакта: отражай реальное соответствие пропорций, узость, глубину, наличие смазки и уровень возбуждения (при возбуждении 0–3/7, сухости, девственности или нетронутом анале вход тугой, медленный и болезненный/дискомфортный без подготовки).');
    }
    if (partners.some(p => p.virgin || p.veryTight || p.shallow || p.analUntouched || (p.arousal && p.arousal.val <= 3))) {
        rules.push('3) Сопротивление тела и последствия: при спешке, слабом возбуждении, девственности или нетронутом анале — реальная боль, напряжение мышц, судорожный вдох и отстранение; после крупного/жёсткого контакта сохраняются телесные следы (дрожь, слабость в ногах, сбитая походка, саднящее тепло до исцеления).');
    } else {
        rules.push('3) Последствия: при интенсивном или крупном контакте отражай физическую отдачу — усталость, дрожь в коленях, тяжесть внизу живота и сбитую походку до отдыха или исцеления.');
    }

    return '[ФИЗИКА ТЕЛ И РАЗМЕРОВ В СЦЕНЕ — ОБЯЗАТЕЛЬНО ОТРАЖАЙ В ОПИСАНИИ]\n'
        + lines.join('\n') + '\n' + rules.join('\n');
}
