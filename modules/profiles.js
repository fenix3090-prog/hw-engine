// HW Engine v27.1 — Профили настроек, 9 жанровых пресетов и привязка к чатам
import { esc, clone } from './utils.js';

export const PROFILE_FIELDS = [
    'directiveMode', 'heroAct', 'autoUpdate', 'fallbackOpts', 'confirmAutoCreate', 'autoGrimoire', 'strictPowers', 'powerTriggers',
    'asideTech', 'maxTokens', 'techContext', 'techOutputCap', 'depth', 'pov', 'tense', 'len', 'style',
    'antiSlop', 'antiParanoia', 'canonGuard', 'mindRead', 'mindReadBarrier',
    'ruleSycophancy', 'ruleMagic', 'ruleRealism', 'realismDirective', 'physRealism', 'crueltyRealism', 'customRules',
    'memory', 'autoRecap', 'keepMsgs', 'recall', 'recallMax', 'embEnabled', 'embMinSim', 'embTopK', 'embAiTags', 'historyBudget', 'tokenBudget',
    'ecoMode', 'ecoStripDetails', 'cacheFriendly', 'modSim', 'modBase', 'modTactical', 'modSecrets', 'modCells', 'modLore',
    'autoPortrait', 'autoThing', 'autoBg', 'bgCache', 'imgLLM', 'imgAsk',
    'imgProfileId', 'imgCleanNonChar', 'imgTypes', 'imgStyle', 'imgPortrait', 'imgScene', 'imgBg', 'imgWish', 'imgNeg',
    'profileId', 'imgSizeP', 'imgSizeS', 'imgSizeB', 'nanoModel', 'nameExtra', 'activeGamePreset',
    'ambientRules', 'ambient', 'ambientUrl', 'ambientVol', 'customMusic', 'codex', 'macros', 'roadEncounters', 'grimSorts', 'grimCustomSubs',
    'grimState', '_grimV12', 'removedCardEffects', 'logMax', 'logPack', 'sumMax', 'sumPack',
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
            directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'low', ruleRealism: 'strict', realismDirective: 'gritty', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: true, modTactical: true, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'gritty realistic post-apocalyptic cinema still, 35mm film grain, overcast natural lighting, worn survival gear, muddy textures, 2010s TV drama aesthetic',
            imgNeg: 'anime, cartoon, bright neon, clean studio skin, fantasy armor, magic glow, watermark, text, extra fingers',
        },
    },
    {
        id: 'fantasy_sandbox',
        icon: 'fa-dragon',
        title: 'Фэнтези-песочница / RPG',
        tag: 'Открытый мир',
        desc: 'Ранги, навыки, инвентарь, гильдии, квесты, фракции, база и скрытые поля до Оценки. Для World of Aedros и классических RPG.',
        patch: {
            directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'medium', ruleMagic: 'high', ruleRealism: 'balanced', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: true, modTactical: true, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'high-detail painterly dark fantasy illustration, dramatic lighting, rich medieval fabrics and armor, atmospheric depth, semi-realistic digital oil painting',
            imgNeg: 'modern clothes, smartphone, cars, cartoon, flat shading, watermark, text, extra fingers, deformed anatomy',
        },
    },
    {
        id: 'modern_lifesim',
        icon: 'fa-city',
        title: 'Современный симулятор жизни',
        tag: 'Карьера · Быт',
        desc: 'Наличные/банк, жильё, карьера, слава, контакты, расписание и реалистичная повседневность (Life Narrator и аналоги).',
        patch: {
            directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'medium', ruleMagic: 'low', ruleRealism: 'balanced', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: false, modTactical: false, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'candid modern photorealistic lifestyle photography, 50mm lens, natural daylight, authentic urban interiors and modern clothing, crisp skin texture',
            imgNeg: 'anime, painting, medieval, fantasy, sci-fi, plastic skin, watermark, text, extra fingers',
        },
    },
    {
        id: 'detective_intrigue',
        icon: 'fa-user-secret',
        title: 'Детектив / Интриги / Стелс',
        tag: 'Улики · Тайны',
        desc: 'Улики, журнал тайн, алиби, строгий информационный барьер (анти-метагейминг), репутация и жёсткие последствия ошибок.',
        patch: {
            directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'low', ruleRealism: 'strict', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: false, modTactical: true, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'moody neo-noir cinematic photography, rain-slick streets, warm tungsten interior shadows, high contrast, realistic film still',
            imgNeg: 'bright cartoon, anime, oversaturated, fantasy magic, watermark, text, extra fingers',
        },
    },
    {
        id: 'cyberpunk_scifi',
        icon: 'fa-microchip',
        title: 'Киберпанк / Sci-Fi',
        tag: 'Импланты · Космос',
        desc: 'Импланты, кредиты, снаряжение, корабль или убежище, корпорации, хакерство и тактика в неоновом или космическом сеттинге.',
        patch: {
            directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'low', ruleRealism: 'strict', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: true, modTactical: true, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'cinematic cyberpunk sci-fi concept art, photorealistic lighting, rain reflections, subtle cybernetic implants, sleek futuristic architecture, dark atmospheric palette',
            imgNeg: 'medieval, wooden hut, fantasy robes, cartoon, blurry, watermark, text, extra fingers',
        },
    },
    {
        id: 'dark_fantasy_18',
        icon: 'fa-crown',
        title: 'Тёмное фэнтези 18+ (универсальное)',
        tag: 'Эффекты · 18+',
        desc: 'Без привязки к Усадьбе, но с полным набором шкал состояний, физиологии, эффектов, таймеров, базы и строгих границ NPC.',
        patch: {
            directiveMode: 'full', strictPowers: true, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'high', ruleRealism: 'balanced', realismDirective: 'gritty', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: true, modBase: true, modTactical: false, modSecrets: true, modCells: false, modLore: true,
            imgStyle: 'dark gothic fantasy oil and digital painting blend, dramatic chiaroscuro candlelight, detailed fabrics and anatomy, rich cinematic realism',
            imgNeg: 'modern clothes, anime, flat cartoon, censored, blurry, watermark, text, extra fingers',
        },
    },
    {
        id: 'intimate_chamber',
        icon: 'fa-fire',
        title: 'Камерный / Романтический / NSFW RP',
        tag: '1 на 1 · Медленный темп',
        desc: 'Минимум лишних вкладок (без базы, фракций и тактики), фокус на одежде по слоям, облике, эмоциях, телесной физике и подробных сценах.',
        patch: {
            directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: false,
            ruleSycophancy: 'medium', ruleMagic: 'low', ruleRealism: 'cinematic', realismDirective: 'universal', physRealism: true, crueltyRealism: false, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: false, modBase: false, modTactical: false, modSecrets: false, modCells: false, modLore: false,
            imgStyle: 'intimate cinematic photorealistic portrait photography, soft warm ambient light, natural skin texture, expressive eyes, shallow depth of field, 85mm lens',
            imgNeg: 'cartoon, anime, harsh flash, plastic skin, distorted hands, extra fingers, watermark, text',
        },
    },
    {
        id: 'comedy_alt',
        icon: 'fa-masks-theater',
        title: 'Комедия / Альтернативные правила',
        tag: 'World of the Truth',
        desc: 'Лёгкий трекер фактов, одежды и событий без жёсткого недоверия NPC, сурового выживания и перегруженных RPG-систем.',
        patch: {
            directiveMode: 'data_only', strictPowers: false, antiParanoia: false, antiSlop: true, canonGuard: false,
            ruleSycophancy: 'soft', ruleMagic: 'low', ruleRealism: 'cinematic', realismDirective: 'cinematic', physRealism: true, crueltyRealism: false, len: 'auto',
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, mindRead: 'off',
            modMap: false, modSim: false, modBase: false, modTactical: false, modSecrets: false, modCells: false, modLore: true,
            imgStyle: 'bright vibrant cinematic photography, expressive natural faces, crisp modern lighting, clean detailed environments',
            imgNeg: 'dark horror, gore, muddy colors, blurry, watermark, text, extra fingers',
        },
    },
    {
        id: 'ultra_eco_mb',
        icon: 'fa-leaf',
        title: 'Ультра-эконом (под Memory Books)',
        tag: 'Минимум токенов',
        desc: 'Минимальный вес трекера (~400–900 токенов): только текущая сцена, одежда, раны и таймеры. Вся долгая память отдаётся Memory Books.',
        patch: {
            directiveMode: 'data_only', strictPowers: false, antiParanoia: true, antiSlop: false, canonGuard: false,
            ruleSycophancy: 'medium', ruleMagic: 'low', ruleRealism: 'balanced', realismDirective: 'universal', physRealism: true, crueltyRealism: true, len: 'auto',
            ecoMode: true, ecoStripDetails: true, cacheFriendly: true, mindRead: 'off',
            memory: false, recall: true,
            modMap: false, modSim: false, modBase: false, modTactical: false, modSecrets: false, modCells: false, modLore: false,
        },
    },
];

const gameKeys = new Set(PROFILE_FIELDS);
export const isGameKey = key => gameKeys.has(key);
const record = v => !!v && typeof v === 'object' && !Array.isArray(v);
const newId = () => 'up_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
const today = () => new Date().toISOString().slice(0, 10);

export function ensureUserProfiles(s) {
    if (!Array.isArray(s.userProfiles)) s.userProfiles = [];
    return s.userProfiles;
}
export function gameById(s, id) {
    return id ? ensureUserProfiles(s).find(p => p.id === id) : undefined;
}

// Only the named fields belong to a game. Snapshots never contain the whole settings tree.
export function extractProfileData(s) {
    const data = {};
    for (const k of PROFILE_FIELDS) if (s?.[k] !== undefined) data[k] = clone(s[k]);
    return data;
}
export function gameDefaults(defaults, overrides) {
    const out = { ...extractProfileData(defaults), ...extractProfileData(overrides) };
    for (const key of ['names','grimSorts','grimCustomSubs','stBlockRules']) if (!record(out[key])) out[key] = {};
    for (const key of ['removedCardEffects','codex','ambientRules']) if (!Array.isArray(out[key])) out[key] = [];
    for (const key of ['grimoire','macros']) if (!Array.isArray(out[key])) out[key] = null;
    if (!record(out.scn)) out.scn = null;
    else if (!Array.isArray(out.scn.templates) && Array.isArray(out.scn.creation_templates)) {
        out.scn.templates = out.scn.creation_templates;
        delete out.scn.creation_templates;
    }
    if (!record(out.imgTypes)) out.imgTypes = null;
    return out;
}
export function applyProfileData(s, data, defaults = {}) {
    if (!record(data)) return false;
    const next = gameDefaults(defaults, data);
    for (const k of PROFILE_FIELDS) {
        if (next[k] === undefined) delete s[k];
        else s[k] = next[k];
    }
    s.modMap = false;
    return true;
}
export function uniqueGameName(s, name, except = '') {
    const used = new Set(ensureUserProfiles(s).filter(p => p.id !== except).map(p => p.name.trim().toLowerCase()));
    const base = (String(name || '').trim() || 'Новая игра').slice(0, 72);
    let next = base;
    for (let i=2; used.has(next.toLowerCase()); i++) {
        const suffix = ' (' + i + ')';
        next = base.slice(0, 72 - suffix.length) + suffix;
    }
    return next;
}
export function saveUserProfile(s, name, existingId = '', explicitData = null) {
    const hit = gameById(s, existingId);
    const item = hit || { id: newId() };
    item.name = uniqueGameName(s, name, existingId);
    item.updatedAt = today();
    item.data = extractProfileData(explicitData || s);
    if (!hit) ensureUserProfiles(s).push(item);
    return item;
}
export function deleteUserProfile(s, id) {
    const list = ensureUserProfiles(s);
    const idx = list.findIndex(x => x.id === id);
    if (idx < 0 || s.activeUserProfile === id) return false;
    list.splice(idx, 1);
    return true;
}
export function applyGamePreset(s, presetId) {
    const preset = GAME_PRESETS.find(x => x.id === presetId);
    if (!preset) return null;
    Object.assign(s, extractProfileData(preset.patch));
    s.modMap = false;
    s.activeGamePreset = preset.id;
    return preset;
}

// The engine reads the live projection in cfg(). Share nested data ONLY while that game
// is active. Switching replaces the projection with a deep copy, including absent keys.
export function syncActiveGame(s) {
    const p = gameById(s, s.activeUserProfile);
    if (!p) return;
    for (const k of PROFILE_FIELDS) {
        if (s[k] === undefined) delete p.data[k];
        else p.data[k] = s[k];
    }
}
export function initializeGames(s, defaults, storedKeys = new Set(Object.keys(s))) {
    const legacy = s.gamesSchema !== 1;
    const ids = new Set();
    const shared = {};
    if (legacy) {
        for (const k of ['profileId','imgSizeP','imgSizeS','imgSizeB','nanoModel']) {
            if (s[k] !== undefined) shared[k] = s[k];
        }
    }
    s.userProfiles = ensureUserProfiles(s).filter(record).map((p,i) => {
        let id = String(p.id || '');
        if (!id || ids.has(id)) id = newId();
        ids.add(id);
        const data = gameDefaults(defaults, {...shared, ...(record(p.data) ? p.data : {})});
        return {id, name:String(p.name || '').trim() || 'Игра ' + (i+1), updatedAt:p.updatedAt || '', data};
    });
    const active = gameById(s, s.activeUserProfile);
    if (active) {
        // Fill missing entries before flattening the active game. cfg() may have just
        // supplied generic defaults for settings that existed only in a saved profile.
        for (const k of PROFILE_FIELDS) {
            if (!storedKeys.has(k) && active.data[k] !== undefined) s[k] = clone(active.data[k]);
        }
        s.freeGame = gameDefaults(defaults, record(s.freeGame) ? s.freeGame : shared);
        syncActiveGame(s);
    } else {
        s.activeUserProfile = '';
        delete s.freeGame;
    }
    s.gamesSchema = 1;
    return legacy;
}
export function activateGame(s, id, defaults) {
    const p = gameById(s, id);
    const next = p?.id || '';
    if (next === (s.activeUserProfile || '')) return false;
    if (!s.activeUserProfile) s.freeGame = extractProfileData(s);
    else syncActiveGame(s);
    applyProfileData(s, p ? p.data : (s.freeGame || {}), defaults);
    s.activeUserProfile = next;
    if (!next) delete s.freeGame;
    syncActiveGame(s);
    return true;
}

const action = (act, id, label, icon, primary = false) =>
    `<button type="button" class="menu_button hw-text-action${primary ? ' hw-mb-primary' : ''}" data-game-action="${act}" data-game-id="${esc(id)}"><i class="fa-solid fa-${icon}" aria-hidden="true"></i>${label}</button>`;
export function gameTitle(s, id) {
    return gameById(s, id)?.name || 'Без профиля';
}
export function renderProfilesTabHtml(s, boundId = '', hasChat = true) {
    const current = s.activeUserProfile || '';
    const list = [...ensureUserProfiles(s)].sort((a,b) => Number(b.id === current) - Number(a.id === current) || a.name.localeCompare(b.name, 'ru'));
    const card = ({ id, name, data }) => {
        const active = id === current, bound = id && id === boundId;
        const preset = GAME_PRESETS.find(g => g.id === data.activeGamePreset);
        const title = data.scn?.title || preset?.title || 'Универсальный мир';
        const parts = [title, data.stConnProfile && ['preset','both'].includes(data.stBindMode) ? data.stConnProfile : '', data.scn?.templates?.length ? 'Шаблонов · ' + data.scn.templates.length : ''].filter(x => x && x !== name);
        const role = {director:'По указаниям',free:'Свободный',strict:'Строго по игроку',hiwaifu:'HiWaifu'}[data.heroAct];
        return `<article class="hw-game-card${active ? ' is-active' : ''}" data-game-search="${esc([name,...parts].join(' ').toLowerCase())}">
            <div class="hw-game-meta"><i class="fa-solid ${preset?.icon || (id ? 'fa-gamepad' : 'fa-layer-group')}"></i>
            <strong>${esc(name)}</strong>${active ? '<span class="hw-game-current">'+(bound ? 'В этом чате' : 'Активно')+'</span>' : ''}</div>
            <div class="hw-game-caption">${esc([...parts,role].filter(Boolean).join(' · '))}</div>
            <div class="hw-game-actions">${action('edit',id,'Настроить','sliders',true)}
            ${id && !active && hasChat ? action('link',id,'Для этого чата','link') : ''}
            ${bound && hasChat ? action('link','','Отвязать','link-slash') : ''}
            ${!id ? action('copy','','Сохранить как игру','plus') : ''}</div>
            ${id ? `<details class="hw-game-more"><summary>Управление</summary><div class="hw-game-actions">
            ${action('rename',id,'Переименовать','pen')}${action('copy',id,'Создать копию','copy')}${action('export',id,'Экспорт','download')}
            ${active ? '' : action('delete',id,'Удалить','trash-can')}</div></details>` : ''}</article>`;
    };
    const base = card({id:'',name:'Без профиля',data:current ? (s.freeGame || {}) : s});
    return `<div class="hw-game-intro"><h3>Мои игры <small>${list.length}</small></h3><div class="hw-game-actions">${action('new','','Новая игра','plus',true)}${action('import','','Импорт','file-import')}</div></div>
        <p class="hw-game-caption">${hasChat ? '«Настроить» открывает карточку. «Для этого чата» запоминает выбор и включает игру.' : 'Настрой игру здесь. Чтобы привязать её, открой чат.'} История и прогресс хранятся в каждом чате отдельно.</p>
        ${boundId && !gameById(s,boundId) ? `<div class="hw-game-actions">Игра прежней привязки недоступна. ${action('link','','Отвязать','link-slash')}</div>` : ''}
        <input type="search" class="text_pole" id="hw_game_search" placeholder="Поиск по играм и сценариям" aria-label="Поиск по играм" ${list.length<3 ? 'hidden' : ''}>
        <div class="hw-game-grid">${current ? '' : base}${list.map(card).join('')}${current ? base : ''}</div>
        <p id="hw_game_empty" hidden>Совпадений нет.</p>
        <details class="hw-fold hw-game-templates"><summary>Новая игра по жанру · ${GAME_PRESETS.length}</summary>
        <div class="hw-game-grid">${GAME_PRESETS.map(g => `<article class="hw-game-card"><strong><i class="fa-solid ${g.icon}"></i> ${esc(g.title)}</strong><small>${esc(g.desc)}</small>${action('preset',g.id,'Создать по шаблону','plus')}</article>`).join('')}</div></details>`;
}
