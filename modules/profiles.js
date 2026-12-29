// HW Engine v27.0 — Профили настроек, 9 жанровых пресетов и привязка к чатам
import { esc, clone } from './utils.js';

export const PROFILE_FIELDS = [
    'genericWorld', 'directiveMode', 'heroAct', 'autoUpdate', 'confirmAutoCreate', 'autoGrimoire', 'strictPowers', 'powerTriggers',
    'asideTech', 'maxTokens', 'techContext', 'techOutputCap', 'depth', 'pov', 'tense', 'len', 'style',
    'antiSlop', 'antiParanoia', 'canonGuard', 'mindRead', 'mindReadBarrier',
    'ruleSycophancy', 'ruleMagic', 'ruleRealism', 'realismDirective', 'physRealism', 'crueltyRealism', 'customRules',
    'memory', 'autoRecap', 'keepMsgs', 'recall', 'recallMax', 'embEnabled', 'embUrl', 'embModel', 'embMinSim', 'embTopK', 'embAiTags', 'historyBudget', 'tokenBudget',
    'ecoMode', 'ecoStripDetails', 'cacheFriendly', 'modSim', 'modBase', 'modTactical', 'modSecrets', 'modCells', 'modLore',
    'autoPortrait', 'autoThing', 'autoBg', 'bgCache', 'webpCompress', 'imgLLM', 'imgAsk',
    'imgProfileId', 'imgCleanNonChar', 'imgTypes', 'imgStyle', 'imgPortrait', 'imgScene', 'imgBg', 'imgWish', 'imgNeg',
    'theme', 'colThought', 'colSug', 'thoughtEm', 'sugFold', 'optAutoFold', 'fallbackOpts',
    'backGuard', 'fsFloat', 'hideTopBar', 'sugHover', 'showHidden', 'music', 'volume',
    'sugTags', 'scn', 'grimoire', 'names',
    'stBindMode', 'stConnProfile', 'stPreset', 'stPersona', 'stBlockRules', 'stTemp', 'stReasoning',
];

export const GAME_PRESETS = [
    {
        id: 'survival_postapoc',
        icon: 'fa-biohazard',
        title: 'Выживание / Постапокалипсис',
        tag: 'TWD · Тактика',
        desc: 'Отряд, патроны, топливо, еда/вода, раны, усталость, транспорт и жёсткий реализм без магии. Визуальный стиль: приземлённое кино 2010-х.',
        patch: {
            genericWorld: true, directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'low', ruleRealism: 'strict', realismDirective: 'gritty', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: true, modTactical: true, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'gritty realistic post-apocalyptic cinema still, 35mm film grain, overcast natural lighting, worn survival gear, muddy textures, 2010s TV drama aesthetic',
            imgNeg: 'anime, cartoon, bright neon, clean studio skin, fantasy armor, magic glow, watermark, text, extra fingers',
            theme: 'graphite',
        },
    },
    {
        id: 'fantasy_sandbox',
        icon: 'fa-dragon',
        title: 'Фэнтези-песочница / RPG',
        tag: 'Открытый мир',
        desc: 'Ранги, навыки, инвентарь, гильдии, квесты, фракции, база и скрытые поля до Оценки. Для World of Aedros и классических RPG.',
        patch: {
            genericWorld: true, directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'medium', ruleMagic: 'high', ruleRealism: 'balanced', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: true, modTactical: true, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'high-detail painterly dark fantasy illustration, dramatic lighting, rich medieval fabrics and armor, atmospheric depth, semi-realistic digital oil painting',
            imgNeg: 'modern clothes, smartphone, cars, cartoon, flat shading, watermark, text, extra fingers, deformed anatomy',
            theme: 'gold',
        },
    },
    {
        id: 'modern_lifesim',
        icon: 'fa-city',
        title: 'Современный симулятор жизни',
        tag: 'Карьера · Быт',
        desc: 'Наличные/банк, жильё, карьера, слава, контакты, расписание и реалистичная повседневность (Life Narrator и аналоги).',
        patch: {
            genericWorld: true, directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'medium', ruleMagic: 'low', ruleRealism: 'balanced', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: false, modTactical: false, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'candid modern photorealistic lifestyle photography, 50mm lens, natural daylight, authentic urban interiors and modern clothing, crisp skin texture',
            imgNeg: 'anime, painting, medieval, fantasy, sci-fi, plastic skin, watermark, text, extra fingers',
            theme: 'graphite',
        },
    },
    {
        id: 'detective_intrigue',
        icon: 'fa-user-secret',
        title: 'Детектив / Интриги / Стелс',
        tag: 'Улики · Тайны',
        desc: 'Улики, журнал тайн, алиби, строгий информационный барьер (анти-метагейминг), репутация и жёсткие последствия ошибок.',
        patch: {
            genericWorld: true, directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'low', ruleRealism: 'strict', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: false, modTactical: true, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'moody neo-noir cinematic photography, rain-slick streets, warm tungsten interior shadows, high contrast, realistic film still',
            imgNeg: 'bright cartoon, anime, oversaturated, fantasy magic, watermark, text, extra fingers',
            theme: 'oled',
        },
    },
    {
        id: 'cyberpunk_scifi',
        icon: 'fa-microchip',
        title: 'Киберпанк / Sci-Fi',
        tag: 'Импланты · Космос',
        desc: 'Импланты, кредиты, снаряжение, корабль или убежище, корпорации, хакерство и тактика в неоновом или космическом сеттинге.',
        patch: {
            genericWorld: true, directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'low', ruleRealism: 'strict', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: true, modTactical: true, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'cinematic cyberpunk sci-fi concept art, photorealistic lighting, rain reflections, subtle cybernetic implants, sleek futuristic architecture, dark atmospheric palette',
            imgNeg: 'medieval, wooden hut, fantasy robes, cartoon, blurry, watermark, text, extra fingers',
            theme: 'amethyst',
        },
    },
    {
        id: 'dark_fantasy_18',
        icon: 'fa-crown',
        title: 'Тёмное фэнтези 18+ (универсальное)',
        tag: 'Эффекты · 18+',
        desc: 'Без привязки к Усадьбе, но с полным набором шкал состояний, физиологии, эффектов, таймеров, базы и строгих границ NPC.',
        patch: {
            genericWorld: true, directiveMode: 'full', strictPowers: true, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'high', ruleRealism: 'balanced', realismDirective: 'gritty', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: true, modTactical: false, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'dark gothic fantasy oil and digital painting blend, dramatic chiaroscuro candlelight, detailed fabrics and anatomy, rich cinematic realism',
            imgNeg: 'modern clothes, anime, flat cartoon, censored, blurry, watermark, text, extra fingers',
            theme: 'amethyst',
        },
    },
    {
        id: 'intimate_chamber',
        icon: 'fa-fire',
        title: 'Камерный / Романтический / NSFW RP',
        tag: '1 на 1 · Медленный темп',
        desc: 'Минимум лишних вкладок (без базы, фракций и тактики), фокус на одежде по слоям, облике, эмоциях, телесной физике и подробных сценах.',
        patch: {
            genericWorld: true, directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: false,
            ruleSycophancy: 'medium', ruleMagic: 'low', ruleRealism: 'cinematic', realismDirective: 'universal', physRealism: true, crueltyRealism: false, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: false, modBase: false, modTactical: false, modSecrets: false, modCells: false, modLore: false,
            imgStyle: 'intimate cinematic photorealistic portrait photography, soft warm ambient light, natural skin texture, expressive eyes, shallow depth of field, 85mm lens',
            imgNeg: 'cartoon, anime, harsh flash, plastic skin, distorted hands, extra fingers, watermark, text',
            theme: 'amethyst',
        },
    },
    {
        id: 'comedy_alt',
        icon: 'fa-masks-theater',
        title: 'Комедия / Альтернативные правила',
        tag: 'World of the Truth',
        desc: 'Лёгкий трекер фактов, одежды и событий без жёсткого недоверия NPC, сурового выживания и перегруженных RPG-систем.',
        patch: {
            genericWorld: true, directiveMode: 'data_only', strictPowers: false, antiParanoia: false, antiSlop: true, canonGuard: false,
            ruleSycophancy: 'soft', ruleMagic: 'low', ruleRealism: 'cinematic', realismDirective: 'cinematic', physRealism: true, crueltyRealism: false, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: false, modBase: false, modTactical: false, modSecrets: false, modCells: false, modLore: true,
            imgStyle: 'bright vibrant cinematic photography, expressive natural faces, crisp modern lighting, clean detailed environments',
            imgNeg: 'dark horror, gore, muddy colors, blurry, watermark, text, extra fingers',
            theme: 'gold',
        },
    },
    {
        id: 'ultra_eco_mb',
        icon: 'fa-leaf',
        title: 'Ультра-эконом (под Memory Books)',
        tag: 'Минимум токенов',
        desc: 'Минимальный вес трекера (~400–900 токенов): только текущая сцена, одежда, раны и таймеры. Вся долгая память отдаётся Memory Books.',
        patch: {
            genericWorld: true, directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: false, canonGuard: false,
            ruleSycophancy: 'medium', ruleMagic: 'low', ruleRealism: 'balanced', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: true, cacheFriendly: true, mindRead: 'off',
            memory: false, recall: true,
            modMap: false, modSim: false, modBase: false, modTactical: false, modSecrets: false, modCells: false, modLore: false,
            theme: 'oled',
        },
    },
];

export function ensureUserProfiles(s) {
    if (!Array.isArray(s.userProfiles)) s.userProfiles = [];
    return s.userProfiles;
}

export function extractProfileData(s) {
    const out = {};
    for (const k of PROFILE_FIELDS) {
        if (k in s) out[k] = clone(s[k]);
    }
    return out;
}

export function applyProfileData(s, data) {
    if (!data || typeof data !== 'object') return false;
    for (const k of PROFILE_FIELDS) {
        if (k in data) s[k] = clone(data[k]);
    }
    s.modMap = false;
    return true;
}

export function saveUserProfile(s, name, existingId = '', explicitData = null) {
    const list = ensureUserProfiles(s);
    const clean = String(name || '').trim().slice(0, 56) || `Профиль ${list.length + 1}`;
    const data = explicitData ? clone(explicitData) : extractProfileData(s);
    const now = new Date().toISOString().slice(0, 10);
    if (existingId) {
        const hit = list.find(x => x.id === existingId);
        if (hit) {
            hit.name = clean;
            hit.updatedAt = now;
            hit.data = data;
            s.activeUserProfile = hit.id;
            return hit;
        }
    }
    const item = {
        id: 'up_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
        name: clean,
        updatedAt: now,
        data,
    };
    list.push(item);
    s.activeUserProfile = item.id;
    return item;
}

export function deleteUserProfile(s, id) {
    const list = ensureUserProfiles(s);
    const idx = list.findIndex(x => x.id === id);
    if (idx < 0) return false;
    list.splice(idx, 1);
    if (s.activeUserProfile === id) s.activeUserProfile = '';
    return true;
}

export function applyGamePreset(s, presetId) {
    const preset = GAME_PRESETS.find(x => x.id === presetId);
    if (!preset) return null;
    Object.assign(s, clone(preset.patch));
    s.modMap = false;
    s.activeGamePreset = preset.id;
    return preset;
}

export function renderProfilesTabHtml(s, boundChatProfileId = '') {
    const profiles = ensureUserProfiles(s);
    const activeId = s.activeUserProfile || '';
    const activePreset = s.activeGamePreset || '';

    const bindSummary = (d) => {
        const mode = d?.stBindMode || 'off';
        if (mode === 'off') return '';
        const parts = [];
        if (mode === 'preset' || mode === 'both') {
            if (d.stPreset) parts.push(`Пресет: ${d.stPreset}`);
            else if (d.stConnProfile) parts.push(`API: ${d.stConnProfile}`);
        }
        if (mode === 'blocks' || mode === 'both') {
            const cnt = Object.keys(d.stBlockRules || {}).length;
            if (cnt) parts.push(`Блоков PM: ${cnt}`);
        }
        return parts.length ? ` · <span style='color:#67c6ff'>ST: ${esc(parts.join(', '))}</span>` : '';
    };

    const userRows = profiles.length
        ? profiles.map(p => {
            const isAct = p.id === activeId;
            const isBound = p.id === boundChatProfileId;
            const d = p.data || {};
            const meta = [
                d.directiveMode === 'data_only' ? 'Данные' : 'Полные правила',
                d.ecoMode ? 'Эконом' : 'Полный',
                d.scn?.templates?.length ? `шаблонов: ${d.scn.templates.length}` : '',
                Array.isArray(d.grimoire) && d.grimoire.length ? `Гримуар: ${d.grimoire.length}` : '',
            ].filter(Boolean).join(' · ');
            return `<div class='hw-st-prow${isAct ? ' on' : ''}'>`
                + `<div class='hw-st-pinfo'><b>${esc(p.name)}</b>`
                + `${isAct ? `<span class='hw-ws-bdg'>Активен</span>` : ''}`
                + `${isBound ? `<span class='hw-ws-bdg' style='color:#7ee0b4;border-color:rgba(126,224,180,.5)'>Привязан к чату</span>` : ''}`
                + `<small>${esc(meta)} · ${esc(p.updatedAt || '')}${bindSummary(d)}</small></div>`
                + `<div class='hw-st-pacts'>`
                + `<button type='button' class='hw-cmd-btn' data-stact='prof-load' data-pid='${esc(p.id)}' title='Загрузить профиль + шаблоны + привязку ST'>Включить</button>`
                + `<button type='button' class='hw-cmd-btn' data-stact='prof-upd' data-pid='${esc(p.id)}' title='Перезаписать этот профиль текущими настройками'>Обновить</button>`
                + `<button type='button' class='hw-cmd-btn${isBound ? ' on' : ''}' data-stact='prof-bind' data-pid='${esc(p.id)}' title='Автоматически включать этот профиль и его привязку ST в текущем чате'><i class='fa-solid fa-link'></i> Чат</button>`
                + `<button type='button' class='hw-cmd-btn' data-stact='prof-exp-one' data-pid='${esc(p.id)}' title='Выгрузить этот профиль в отдельный .json файл (без API-ключей)'><i class='fa-solid fa-file-export'></i></button>`
                + `<button type='button' class='hw-cmd-btn' data-stact='prof-del' data-pid='${esc(p.id)}' title='Удалить профиль'><i class='fa-solid fa-trash-can'></i></button>`
                + `</div></div>`;
        }).join('')
        : `<p class='hw-ed-note'>Профилей игр пока нет. Импортируйте готовый файл (например, <b>profile_pravo_vladyki.json</b>) или настройте жанровый пресет ниже и нажмите «Сохранить текущий профиль».</p>`;

    const presetCards = GAME_PRESETS.map(g => {
        const isAct = g.id === activePreset && !activeId;
        return `<div class='hw-st-card${isAct ? ' on' : ''}'>`
            + `<div class='hw-st-card-hd'><b><i class='fa-solid ${g.icon}'></i> ${esc(g.title)}</b><span class='hw-ws-bdg'>${esc(g.tag)}</span></div>`
            + `<p>${esc(g.desc)}</p>`
            + `<div class='hw-st-card-ft'>`
            + `<button type='button' class='menu_button hw-mb-primary' data-stact='apply-preset' data-pid='${esc(g.id)}'>Применить режим</button>`
            + `</div></div>`;
    }).join('');

    return `<div class='hw-st-sec'>`
        + `<div class='hw-st-sechd'><h4>Ваши профили игр (настройки + шаблоны + привязка промптов ST)</h4>`
        + `<div class='hw-ed-scnbar' style='margin:0'>`
        + `<button type='button' class='menu_button hw-mb-primary' data-stact='prof-new'><i class='fa-solid fa-plus'></i> Сохранить текущий профиль</button>`
        + `<button type='button' class='menu_button' data-stact='prof-imp-list' title='Загрузить отдельный .json профиль игры (например, profile_pravo_vladyki.json) в список профилей'><i class='fa-solid fa-file-import'></i> Импорт файла профиля (.json)</button>`
        + `<button type='button' class='menu_button' data-stact='open-constructor' title='Открыть конструктор шаблонов, стандартных характеристик и ИИ-генератор'><i class='fa-solid fa-wand-magic-sparkles'></i> Конструктор игры</button>`
        + `<button type='button' class='menu_button' data-stact='prof-exp' title='Полный бэкап всех настроек HW Engine'><i class='fa-solid fa-download'></i> Полный бэкап</button>`
        + `</div></div>`
        + `<div class='hw-st-plist'>${userRows}</div>`
        + `</div>`
        + `<div class='hw-st-sec'>`
        + `<h4>Встроенные жанровые пресеты (9 универсальных режимов)</h4>`
        + `<p class='hw-ed-note'>Каждый пресет настраивает модули трекера, стиль картинок, уровень реализма и режим директив под выбранный жанр — без привязки к конкретной вселенной.</p>`
        + `<div class='hw-st-grid'>${presetCards}</div>`
        + `</div>`;
}
