// HW Engine v21.0 — Раздельные промпты для 8 типов генерации изображений + автоочистка портретных тегов и пресеты
import { esc } from './utils.js';

export const IMG_TYPES = [
    { id: 'portrait', label: 'Портреты', icon: 'fa-user', isChar: true, hint: 'Карточки персонажей (Characters)' },
    { id: 'scene', label: 'Сцены', icon: 'fa-image', isChar: false, hint: 'Иллюстрации текущего хода (/фото)' },
    { id: 'place', label: 'Фоны мест', icon: 'fa-mountain-sun', isChar: false, hint: 'Фон чата: текущая комната или место без людей (/фон)' },
    { id: 'location', label: 'Локации', icon: 'fa-landmark', isChar: false, hint: 'Карточки локаций (общий внешний вид места)' },
    { id: 'thing', label: 'Предметы', icon: 'fa-gem', isChar: false, hint: 'Карточки предметов, снаряжения и артефактов' },
    { id: 'creature', label: 'Существа', icon: 'fa-dragon', isChar: false, hint: 'Животные, существа и техника' },
    { id: 'outfit', label: 'Образы', icon: 'fa-shirt', isChar: true, hint: 'Одежда персонажа в полный рост' },
    { id: 'room', label: 'Помещения', icon: 'fa-door-open', isChar: false, hint: 'Интерьеры и отдельные комнаты' },
];

export const IMG_SIZE_PRESETS = [
    '832x1216', '1024x1024', '1216x832', '1344x768', '768x1344',
    '1152x896', '896x1152', '1024x1536', '1536x1024', '1K', '2K',
];

export const NANOGPT_MODELS = [
    'chroma', 'hidream', 'flux-pro/v1.1', 'flux-2-pro', 'wai-illustrious-sdxl',
    'juggernaut-xl', 'pony-v6', 'qwen-image-3', 'gpt-image-1', 'ideogram-v3',
];

export const DEFAULT_IMG_TYPES = {
    portrait: {
        style: '',
        extra: 'bust portrait, detailed face, looking at viewer, soft rim lighting',
        wish: '',
        neg: 'extra fingers, deformed hands, blurry, watermark, text',
        size: '832x1216',
    },
    scene: {
        style: '',
        extra: 'cinematic wide shot, atmospheric depth, detailed background',
        wish: '',
        neg: 'watermark, text, speech bubble, split screen, deformed anatomy',
        size: '1344x768',
    },
    place: {
        style: '',
        extra: 'wide shot, detailed empty environment, atmospheric lighting, no people, no text',
        wish: 'Описывай только текущее помещение или место, свет, материалы, мебель и погоду. Никаких людей, фигур или частей тела.',
        neg: 'people, person, human, character, man, woman, girl, figure, silhouette, face, portrait, crowd, 1girl, 1boy, text',
        size: '1344x768',
    },
    location: {
        style: '',
        extra: 'wide establishing view, accurate scale, layered depth, detailed surfaces, no people, no text',
        wish: 'Общий вид места снаружи, характерные ориентиры, рельеф, материалы и масштаб. Без людей и разрезов помещений.',
        neg: 'people, person, human, character, portrait, interior bathroom, bathtub, nudity, nsfw, skin texture, text, watermark',
        size: '1344x768',
    },
    thing: {
        style: '',
        extra: 'detailed still life, centered composition, accurate material textures, no humans, no hands',
        wish: 'Покажи весь предмет, его форму, масштаб, материал, фактуру и отличительные знаки. Без рук и людей.',
        neg: 'people, person, human, face, portrait, hands holding, nudity, text, watermark',
        size: '1024x1024',
    },
    creature: {
        style: '',
        extra: 'full subject in frame, faithful proportions and surface details, simple background',
        wish: 'Покажи объект целиком. Сохрани конструкцию или анатомию, масштаб, окрас и отличительные детали.',
        neg: 'cropped head, blurry, text, watermark',
        size: '832x1216',
    },
    outfit: { style:'', extra:'full length outfit view, head to toe, natural proportions, detailed fabric and seams', wish:'', neg:'cropped feet, cropped head, text, watermark', size:'832x1216' },
    room: { style:'', extra:'interior view, coherent perspective, detailed surfaces, no people', wish:'Покажи планировку, обстановку и освещение выбранного помещения.', neg:'people, figures, portrait, exterior, text, watermark', size:'1344x768' },
};

// Only exact 27.2 stock values are replaced. User edits and optional genre presets stay in the profile.
const priorDefaults={
    portrait: {neg: 'extra fingers, deformed hands, blurry, watermark, text, modern clothes'},
    location: {wish: 'ВСЕГДА показывай общий внешний вид всей локации/усадьбы/поселения целиком снаружи (главное здание, ограда, двор, постройки, окрестности), а НЕ отдельную внутреннюю комнату или баню.', extra: 'wide establishing architectural shot, full exterior view, weathered stone and timber textures, atmospheric haze, empty location, no people, no text'},
    thing: {wish: 'Сфокусируйся строго на самом предмете/артефакте, его форме, материале, гравировке и рунах. Не рисуй персонажей и руки.', extra: 'detailed still life object illustration, centered composition, dramatic studio lighting, rich metal and material textures, no humans, no hands'},
    creature: {extra: 'full body creature concept art, dynamic grounded pose, detailed material and anatomy textures, simple atmospheric background', wish: 'Показывай существо/голема/творения целиком в полный рост, точно передавая материал, размер и руны.', neg: 'cropped head, blurry, text, watermark, modern items'},
};
const parentType={outfit:'portrait',room:'place'};

export const IMG_STYLE_PRESETS = [
    {id:'anime',label:'Аниме',signature:'anime',globalStyle:'anime illustration, crisp linework, layered cel shading, harmonious colour design'},
    {id:'manga',label:'Манга · чёрно-белая',signature:'black and white manga',globalStyle:'black and white manga illustration, expressive inking, clean contours, fine screentones, grayscale'},
    {id:'realism',label:'Кинематографический реализм',signature:'cinematic photography',globalStyle:'cinematic photography, lifelike materials, plausible light, subtle film grain, balanced exposure'},
    {id:'watercolor',label:'Акварель',signature:'watercolor',globalStyle:'watercolor illustration, textured paper, translucent layered washes, delicate edge control'},
    {id:'comic',label:'Графический роман',signature:'graphic novel',globalStyle:'graphic novel illustration, bold ink contours, textured spot colours, strong value structure, single frame'},
    {id:'pixel',label:'Пиксельная графика',signature:'pixel art',globalStyle:'pixel art, hand-placed square pixels, limited coordinated palette, detailed clusters, clean silhouette'},
    {id:'paint',label:'Цифровая живопись',signature:'digital painting',globalStyle:'digital painting, painterly brushwork, subtle surface textures, atmospheric colour harmony'},
    {
        id: 'dark_medieval_oil',
        label: 'Тёмное средневековье XVI в. (масло + реализм)',
        globalStyle: 'cinematic dark medieval fantasy illustration, semi-realistic oil and digital painting blend, 16th century European atmosphere, rich natural fabrics and stone, dramatic warm candlelight and deep shadows',
        overrides: {
            portrait: { style: 'cinematic dark medieval fantasy illustration, semi-realistic oil and digital painting blend, 16th century European atmosphere, lifelike skin texture, rich natural fabrics, dramatic warm candlelight and deep shadows, raw intimate realism' },
            scene: { style: 'cinematic dark medieval fantasy illustration, semi-realistic oil and digital painting blend, 16th century European atmosphere, lifelike skin texture, rich natural fabrics and stone, dramatic warm candlelight and deep shadows, raw intimate realism' },
            place: { style: 'cinematic dark medieval fantasy environment art, semi-realistic oil and digital painting blend, 16th century European architecture, weathered stone and aged oak textures, dramatic warm lantern light and deep shadows' },
            location: { style: 'cinematic dark medieval fantasy architectural illustration, semi-realistic oil and digital painting blend, 16th century European countryside, weathered stone, dark timber and slate roofs, dramatic clouds and amber window glow' },
            thing: { style: 'cinematic dark medieval fantasy item illustration, semi-realistic oil painting, 16th century craftsmanship, aged metal, leather and carved runes, dramatic warm candlelight on dark wood surface' },
            creature: { style: 'cinematic dark medieval fantasy creature concept art, semi-realistic oil and digital painting blend, 16th century dark fantasy, intricate weathered materials, dramatic rim lighting and shadows' },
        },
    },
    {
        id: 'dark_anime',
        label: 'Тёмное фэнтези (аниме-иллюстрация)',
        globalStyle: 'high quality anime illustration, dark fantasy, painterly shading, detailed lighting, rich colors',
        overrides: {
            place: { style: 'high quality anime background art, dark fantasy, painterly architecture, Makoto Shinkai inspired lighting, empty environment' },
            location: { style: 'high quality anime landscape and architecture art, dark fantasy estate, dramatic sky, detailed exterior' },
            thing: { style: 'high quality anime game item icon illustration, dark fantasy artifact, glowing runes, dark velvet background' },
        },
    },
    {
        id: 'classic_fantasy',
        label: 'Классическая RPG-живопись (концепт-арт)',
        globalStyle: 'epic fantasy concept art, painterly realism, detailed textures, dramatic volumetric lighting, masterpiece',
        overrides: {},
    },
    {
        id: 'scifi_noir',
        label: 'Киберпанк / Sci-Fi нуар',
        globalStyle: 'cinematic sci-fi noir illustration, semi-realistic digital painting, moody neon reflections, rain-slicked surfaces, dramatic shadows',
        overrides: {},
    },
];

const PORTRAIT_FRAME_STRIP_RE = [
    /\b(?:(?:bust|headshot|close[- ]?up|upper[- ]?body|half[- ]?body|waist[- ]?up)\s+portrait|portrait|headshot|detailed\s+face|upper\s+body|looking\s+at\s+viewer)\b/gi,
];

const NON_CHAR_EXTRA_STRIP_RE = [
    /\b(?:lifelike|realistic|detailed|smooth|pale|soft|flawless|glowing|warm)?\s*skin\s*texture\b/gi,
    /\braw\s+intimate\s+realism\b/gi,
    /\buncensored\s+adult\s+artwork\b/gi,
    /\b(?:nsfw|explicit|erotic|erotica|sensual|seductive|lewd|ecchi|hentai|porn|nude|naked|nudity|topless|lingerie|underwear|cleavage|breasts?|boobs?|nipples?|pussy|penis|genitals?|intimate(?:\s+realism)?|adult\s+artwork|sexy|pin[- ]?up)\b/gi,
    /\b(?:\d+girls?|\d+boys?|solo\s+girl|solo\s+boy|beautiful\s+(?:woman|girl|man)|young\s+(?:woman|girl|man)|sexy\s+(?:woman|girl)|characters?|people|humans?)\b/gi,
    /(?:^|[^\p{L}])(?:эротик\p{L}*|обнаж\p{L}*|гол(?:ая|ый|ые|ое|ую)|интим\p{L}*|откровенн\p{L}*|соблазн\p{L}*|чувственн\p{L}*|груд[ьи]|соск\p{L}*|бель[её]|текстур\p{L}*\s+кожи|живая\s+кожа|18\+|без\s+цензур\p{L}*)(?!\p{L})/giu,
];

const RU_PORTRAIT_CHUNK_RE = /^(?:(?:крупный |поясной |погрудный )?портрет(?: персонажа| по плечи| по пояс| до груди| до плеч)?|анфас|по плечи|по пояс|смотрит в камеру|лицом к зрителю|детализированное лицо|крупный план лица)$/i;

export function stripCharTagsFromStyle(rawStyle, { fullNonChar = false } = {}) {
    let s = String(rawStyle || '');
    for (const rx of PORTRAIT_FRAME_STRIP_RE) s = s.replace(rx, '');
    if (fullNonChar) {
        for (const rx of NON_CHAR_EXTRA_STRIP_RE) s = s.replace(rx, '');
    }
    return s
        .split(',')
        .map(p => p.replace(/\s+/g, ' ').trim())
        .filter(p => p && !RU_PORTRAIT_CHUNK_RE.test(p))
        .join(', ');
}

export function stripNonCharTags(rawText) {
    return stripCharTagsFromStyle(rawText, { fullNonChar: true });
}

const NON_CHAR_CLEAN_NEG = 'nsfw, nudity, nude, naked, erotic, portrait, face, people, person, human, character, skin texture';

export function ensureImgTypes(s) {
    if(s.imgStyle==='anime style illustration, fantasy, highly detailed, soft cinematic lighting')s.imgStyle='coherent visual design, detailed materials, natural lighting';
    if (!s.imgTypes || typeof s.imgTypes !== 'object'||Array.isArray(s.imgTypes)) s.imgTypes = {};
    for (const def of IMG_TYPES) {
        const base = DEFAULT_IMG_TYPES[def.id];
        if (!s.imgTypes[def.id] || typeof s.imgTypes[def.id] !== 'object') {
            const parent=s.imgTypes[parentType[def.id]];
            const legacyExtra = def.id === 'portrait' ? (s.imgPortrait || '') : (def.id === 'scene' ? (s.imgScene || '') : (def.id === 'place' ? (s.imgBg || '') : ''));
            const legacySize = def.id === 'portrait' ? (s.imgSizeP || '') : (def.id === 'scene' ? (s.imgSizeS || '') : (def.id === 'place' ? (s.imgSizeB || '') : ''));
            s.imgTypes[def.id] = {
                style:parent?.style||'',
                ...(parent?.studioModel?{studioModel:parent.studioModel}:{}),
                extra: legacyExtra || base.extra,
                wish: def.id==='portrait' ? (s.imgWish || base.wish) : base.wish,
                neg: base.neg,
                size: parent?.size || legacySize || base.size,
            };
        } else {
            const cur = s.imgTypes[def.id];
            for(const [k,v] of Object.entries(priorDefaults[def.id]||{}))if(cur[k]===v)cur[k]=base[k];
            if (cur.style === undefined) cur.style = '';
            if (cur.extra === undefined) cur.extra = base.extra;
            if (cur.wish === undefined) cur.wish = base.wish;
            if (cur.neg === undefined) cur.neg = base.neg;
            if (cur.size === undefined) cur.size = base.size;
        }
    }
    return s.imgTypes;
}

export function resolveImgTypeConfig(s, kind) {
    const types = ensureImgTypes(s);
    const id = IMG_TYPES.some(t => t.id === kind) ? kind : 'thing';
    const meta = IMG_TYPES.find(t => t.id === id);
    const tc = types[id] || DEFAULT_IMG_TYPES[id];
    const cleanNonChar = s.imgCleanNonChar !== false;

    const isStrictNonChar = ['place', 'location', 'room', 'thing'].includes(id);
    let style = String(tc.style || '').trim() || String(s.imgStyle || '').trim();
    if (cleanNonChar && !meta.isChar) {
        style = stripCharTagsFromStyle(style, { fullNonChar: isStrictNonChar });
    }
    let extra = String(tc.extra || '').trim();
    if (cleanNonChar && isStrictNonChar) {
        extra = stripNonCharTags(extra);
    }
    const storedWish = String(tc.wish || '').trim(), globalWish=String(s.imgWish || '').trim();
    // Old releases copied the portrait wish to scenes automatically. Suppress only a
    // matching portrait-specific copy; retain custom scene text and the stored value.
    const copiedPortrait=id==='scene'&&storedWish===globalWish&&/(?:портрет|анфас|по грудь|по плечи|bust portrait|headshot|looking at viewer)/i.test(storedWish);
    let wish = copiedPortrait?'':storedWish || (id==='portrait' ? globalWish : '');
    if (cleanNonChar && isStrictNonChar && wish) {
        wish = stripNonCharTags(wish);
    }
    const negParts = [String(tc.neg || '').trim(), String(s.imgNeg || '').trim(), (cleanNonChar && isStrictNonChar) ? NON_CHAR_CLEAN_NEG : ''].filter(Boolean);
    // A genre profile may exclude the very medium just chosen. Preserve the stored exclusions,
    // resolving only literal contradictory medium tags in this type's outgoing request.
    const media=/^(?:anime|аниме|manga|манга|watercolor|painting|digital painting|pixel art|photography|photorealistic|photorealism|cartoon|graphic novel)$/iu;
    const positive=style.toLowerCase().replace(/аниме/g,'anime').replace(/манга/g,'manga').replace(/[^\p{L}]+/gu,' ');
    const neg=[...new Set(negParts.join(', ').split(',').map(x=>x.trim()).filter(v=>v&&(!media.test(v)||!(' '+positive+' ').includes(' '+v.toLowerCase().replace('аниме','anime').replace('манга','manga')+' '))))].join(', ');
    const size = String(tc.size || '').trim() || (id === 'scene' ? s.imgSizeS : (id === 'place' || id === 'location' ? s.imgSizeB : s.imgSizeP)) || '';
    // The old studio kept only its *last* model. Reuse it for portraits, never
    // accidentally select it for an environment. nanoModel is the user's global default.
    const globalModel = String(s.nanoModel || '').trim();
    const studioModel = String(tc.studioModel || (id==='portrait'?s.studioModel:'') ||
        (/chroma|hidream|juggernaut|pony-v6|illustrious/i.test(globalModel)?'':globalModel)).trim();
    return { id, meta, style, extra, wish, neg, size, studioModel };
}

export function applyImgStylePreset(s, presetId, scope='all') {
    const pr = IMG_STYLE_PRESETS.find(p => p.id === presetId);
    if (!pr) return null;
    ensureImgTypes(s);
    if(scope!=='all'){
        if(!IMG_TYPES.some(t=>t.id===scope))return null;
        const ov=pr.overrides?.[scope]||pr.overrides?.[parentType[scope]];
        s.imgTypes[scope].style=ov?.style||pr.globalStyle;
        return pr;
    }
    s.imgStyle = pr.globalStyle;
    for (const def of IMG_TYPES) {
        const ov = pr.overrides?.[def.id]||pr.overrides?.[parentType[def.id]];
        if (ov && ov.style !== undefined) s.imgTypes[def.id].style = ov.style;
        else s.imgTypes[def.id].style = '';
    }
    return pr;
}

export function renderImgTypesEditorHtml(s, activeType = 'portrait') {
    const types = ensureImgTypes(s);
    const curId = IMG_TYPES.some(t => t.id === activeType) ? activeType : 'portrait';
    const curMeta = IMG_TYPES.find(t => t.id === curId);
    const tc = types[curId];
    const eff = resolveImgTypeConfig(s, curId);

    const tabs = IMG_TYPES.map(t =>
        `<button type='button' class='${t.id === curId ? 'on' : ''}' data-itype='${t.id}'><i class='fa-solid ${t.icon}'></i> ${esc(t.label)}</button>`
    ).join('');

    const preview = [eff.style, '<описание от ИИ>', eff.extra].filter(Boolean).join(', ');

    return `<div class='hw-mx-bar' style='margin-top:8px'>${tabs}</div>`
        + `<div class='hw-diff-card' style='margin-top:6px'>`
        + `<div class='hw-diff-hd'><b><i class='fa-solid ${curMeta.icon}'></i> Настройка типа: ${esc(curMeta.label)}</b>`
        + `<button type='button' class='hw-cmd-btn' data-itact='reset' data-itype='${curId}' title='Вернуть рекомендуемые теги для этого типа'>Сбросить тип</button></div>`
        + `<small style='color:var(--hw-dim)'>${esc(curMeta.hint)}</small>`
        + `<label>Свой стиль в начало запроса (пусто = берётся общий стиль${!curMeta.isChar ? ' с автоочисткой портретных тегов' : ''})</label>`
        + `<textarea class='text_pole' rows='2' data-itf='style' data-itype='${curId}' placeholder='${esc(eff.style || 'общий стиль')}'>${esc(tc.style || '')}</textarea>`
        + `<label>Добавка в конец запроса (ракурс, композиция, свет)</label>`
        + `<textarea class='text_pole' rows='2' data-itf='extra' data-itype='${curId}'>${esc(tc.extra || '')}</textarea>`
        + `<label>Пожелания техмодели именно для «${esc(curMeta.label)}» (можно по-русски)</label>`
        + `<textarea class='text_pole' rows='2' data-itf='wish' data-itype='${curId}' placeholder='Например: не рисовать отдельные комнаты, показывать общий вид снаружи'>${esc(tc.wish || '')}</textarea>`
        + `<div class='flex-container'>`
        + `<div class='flex1'><label>Ограничения (negative prompt этого типа)</label><textarea class='text_pole' rows='2' data-itf='neg' data-itype='${curId}'>${esc(tc.neg || '')}</textarea></div>`
        + `<div style='width:165px'><label>Размер (выбор из списка)</label><input class='text_pole' list='hw_img_sizes_dl' data-itf='size' data-itype='${curId}' value='${esc(tc.size || '')}' placeholder='авто'></div>`
        + `</div>`
        + `<div class='hw-ed-note' style='margin-top:6px;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.22)'><b>Итоговая сборка:</b> <code>${esc(preview.slice(0, 320))}${preview.length > 320 ? '…' : ''}</code></div>`
        + `</div>`;
}
