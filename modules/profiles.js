// HW Engine v20.9 — Профили настроек и пресеты под разные типы игр
import { esc, clone } from './utils.js';

export const PROFILE_FIELDS = [
    'genericWorld', 'heroAct', 'autoUpdate', 'confirmAutoCreate', 'autoGrimoire', 'strictPowers', 'powerTriggers',
    'asideTech', 'maxTokens', 'techContext', 'techOutputCap', 'depth', 'pov', 'tense', 'len', 'style',
    'antiSlop', 'antiParanoia', 'canonGuard', 'mindRead', 'mindReadBarrier',
    'ruleSycophancy', 'ruleMagic', 'ruleRealism', 'customRules',
    'memory', 'autoRecap', 'keepMsgs', 'recall', 'recallMax', 'embEnabled', 'embUrl', 'embModel', 'embMinSim', 'embTopK', 'embAiTags', 'historyBudget', 'tokenBudget',
    'ecoMode', 'ecoStripDetails', 'cacheFriendly', 'modMap', 'modSim', 'modBase', 'modTactical', 'modSecrets', 'modCells', 'modLore',
    'autoPortrait', 'autoThing', 'autoBg', 'bgCache', 'webpCompress', 'imgLLM', 'imgAsk',
    'imgProfileId', 'imgCleanNonChar', 'imgTypes', 'imgStyle', 'imgPortrait', 'imgScene', 'imgBg', 'imgWish', 'imgNeg',
    'theme', 'colThought', 'colSug', 'thoughtEm', 'sugFold', 'optAutoFold', 'fallbackOpts',
    'backGuard', 'fsFloat', 'hideTopBar', 'sugHover', 'showHidden', 'music', 'volume',
];

export const GAME_PRESETS = [
    {
        id: 'dark_lord',
        icon: 'fa-crown',
        title: 'Тёмное фэнтези / Владыка',
        tag: 'Усадьба · Полный',
        desc: 'Оптимально для основной кампании Усадьбы: строгие силы, Anti-Paranoia, подвал К1–К6, карта, пассивное чтение мыслей, экономный режим и кэш.',
        patch: {
            genericWorld: false, strictPowers: true, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'high', ruleRealism: 'balanced',
            ecoMode: true, cacheFriendly: true, mindRead: 'surface', mindReadBarrier: true,
            modMap: true, modSim: true, modBase: true, modTactical: false, modSecrets: true, modCells: true, modLore: true,
        },
    },
    {
        id: 'classic_rpg',
        icon: 'fa-dragon',
        title: 'Классическая RPG / Песочница',
        tag: 'Мульти-мир',
        desc: 'Для любых фэнтези/сай-фай миров: карта, погода, казна, фракции, база, тактический режим боя, без привязки к Усадьбе и подвалу.',
        patch: {
            genericWorld: true, strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'medium', ruleMagic: 'high', ruleRealism: 'balanced',
            ecoMode: true, cacheFriendly: true, mindRead: 'off',
            modMap: true, modSim: true, modBase: true, modTactical: true, modSecrets: true, modCells: false, modLore: true,
        },
    },
    {
        id: 'stealth_intrigue',
        icon: 'fa-user-secret',
        title: 'Стелс / Интриги / Детектив',
        tag: 'Строгий реализм',
        desc: 'Акцент на тайнах, анти-метагейминге, последствиях и скрытных вылазках: низкая магия, строгий реализм, Журнал тайн и Тактика.',
        patch: {
            genericWorld: true, strictPowers: true, antiParanoia: true, antiSlop: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'low', ruleRealism: 'strict',
            ecoMode: true, cacheFriendly: true, mindRead: 'off',
            modMap: true, modSim: true, modBase: false, modTactical: true, modSecrets: true, modCells: false, modLore: true,
        },
    },
    {
        id: 'social_rp',
        icon: 'fa-comments',
        title: 'Социальный RP / Повседневность',
        tag: 'Минимум токенов',
        desc: 'Фокус на диалогах, отношениях и быте: отключены карта, бой, база, подвал и экономика; только карточки, знания NPC и тайны.',
        patch: {
            genericWorld: true, strictPowers: false, antiParanoia: true, antiSlop: true, canonGuard: false,
            ruleSycophancy: 'medium', ruleMagic: 'low', ruleRealism: 'balanced',
            ecoMode: true, cacheFriendly: true, keepMsgs: 24, maxTokens: 2200, mindRead: 'off',
            modMap: false, modSim: false, modBase: false, modTactical: false, modSecrets: true, modCells: false, modLore: false,
        },
    },
    {
        id: 'high_fidelity_mb',
        icon: 'fa-brain',
        title: 'Максимум памяти и точности (с Memory_Chat)',
        tag: 'Рекомендуем',
        desc: 'Оптимальная связка с STMemoryBooks: отключает дубль хроники, оставляет полные подробности ярлыков, 5000 ток. техмодели, строгий контроль NPC и подтверждение автосоздания.',
        patch: {
            memory: false, recall: true, embEnabled: true, embAiTags: true, keepMsgs: 0, maxTokens: 5000, depth: 1,
            ecoMode: true, ecoStripDetails: false, cacheFriendly: true, confirmAutoCreate: true,
            strictPowers: true, antiSlop: true, antiParanoia: true, canonGuard: true,
            ruleSycophancy: 'strict', ruleMagic: 'high', ruleRealism: 'balanced',
            modMap: true, modSim: true, modBase: true, modSecrets: true, modCells: true, modLore: true,
        },
    },
    {
        id: 'ultra_eco_mb',
        icon: 'fa-bolt',
        title: 'Ультра-экономный (с Memory Books)',
        tag: '-60% токенов',
        desc: 'Отключает встроенную хронику HW Engine (чтобы не дублировать Memory Books), оставляет карточки, знания NPC, таймеры и 95%+ кэш.',
        patch: {
            memory: false, recall: false, keepMsgs: 0, maxTokens: 2200,
            ecoMode: true, ecoStripDetails: true, cacheFriendly: true, autoGrimoire: false,
            antiSlop: true, antiParanoia: true,
            modMap: false, modSim: false, modBase: false, modTactical: false, modSecrets: false, modCells: false, modLore: false,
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
        if (s[k] !== undefined) out[k] = clone(s[k]);
    }
    return out;
}

export function applyProfileData(s, data) {
    if (!data || typeof data !== 'object') return;
    for (const k of PROFILE_FIELDS) {
        if (data[k] !== undefined) s[k] = clone(data[k]);
    }
}

export function saveUserProfile(s, name, existingId = '') {
    const list = ensureUserProfiles(s);
    const cleanName = String(name || '').trim().slice(0, 50) || `Профиль ${list.length + 1}`;
    const data = extractProfileData(s);
    if (existingId) {
        const hit = list.find(p => p.id === existingId);
        if (hit) {
            hit.name = cleanName;
            hit.updatedAt = new Date().toISOString().slice(0, 10);
            hit.data = data;
            s.activeUserProfile = hit.id;
            return hit;
        }
    }
    const item = {
        id: 'prof_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
        name: cleanName,
        updatedAt: new Date().toISOString().slice(0, 10),
        data,
    };
    list.unshift(item);
    if (list.length > 30) s.userProfiles = list.slice(0, 30);
    s.activeUserProfile = item.id;
    return item;
}

export function deleteUserProfile(s, id) {
    const list = ensureUserProfiles(s);
    s.userProfiles = list.filter(p => p.id !== id);
    if (s.activeUserProfile === id) s.activeUserProfile = '';
}

export function applyGamePreset(s, presetId) {
    const pr = GAME_PRESETS.find(x => x.id === presetId);
    if (!pr) return null;
    applyProfileData(s, pr.patch);
    s.activeGamePreset = pr.id;
    return pr;
}

export function renderProfilesTabHtml(s, boundChatProfileId = '') {
    const list = ensureUserProfiles(s);
    const activeId = s.activeUserProfile || '';
    const activePreset = s.activeGamePreset || '';

    const presetsHtml = GAME_PRESETS.map(p =>
        `<div class='hw-st-card${activePreset === p.id ? ' on' : ''}'>`
        + `<div class='hw-st-card-hd'><b><i class='fa-solid ${p.icon}'></i> ${esc(p.title)}</b><span class='hw-ws-bdg'>${esc(p.tag)}</span></div>`
        + `<p>${esc(p.desc)}</p>`
        + `<button type='button' class='menu_button' data-stact='apply-preset' data-pid='${esc(p.id)}'>Применить режим</button>`
        + `</div>`
    ).join('');

    const userRows = list.map(p => {
        const isAct = p.id === activeId;
        const isBound = p.id === boundChatProfileId;
        return `<div class='hw-edge-row${isAct ? ' hw-prof-on' : ''}'>`
            + `<span><b>${esc(p.name)}</b> <small>(${esc(p.updatedAt || '')})</small>${isAct ? ` <span class='hw-mx-tag scene'>Активен</span>` : ''}${isBound ? ` <span class='hw-mx-tag loc'>Привязан к чату</span>` : ''}</span>`
            + `<span class='hw-sv-btns'>`
            + `<button type='button' class='hw-cmd-btn' data-stact='prof-load' data-pid='${esc(p.id)}'>Загрузить</button>`
            + `<button type='button' class='hw-cmd-fill' data-stact='prof-bind' data-pid='${esc(p.id)}' title='${isBound ? 'Отвязать от этого чата' : 'Автоматически включать этот профиль при входе в текущий чат'}'><i class='fa-solid fa-thumbtack'></i></button>`
            + `<button type='button' class='hw-cmd-fill' data-stact='prof-upd' data-pid='${esc(p.id)}' title='Перезаписать текущими настройками'><i class='fa-solid fa-floppy-disk'></i></button>`
            + `<button type='button' class='hw-cmd-fill' data-stact='prof-del' data-pid='${esc(p.id)}' title='Удалить профиль'><i class='fa-solid fa-trash-can'></i></button>`
            + `</span></div>`;
    }).join('') || `<p class='hw-ed-note'>Сохранённых профилей пока нет. Настройте движок под текущую игру и нажмите «Сохранить текущий профиль».</p>`;

    return `<h4><i class='fa-solid fa-gamepad'></i> Готовые профили под разные типы игр</h4>`
        + `<p class='hw-ed-note'>Применение режима настраивает правила, модули и экономию токенов в 1 клик (ваш Гримуар, Кодекс, имена и API-ключи не затрагиваются).</p>`
        + `<div class='hw-st-grid'>${presetsHtml}</div>`
        + `<h4><i class='fa-solid fa-id-card-clip'></i> Ваши профили настроек (${list.length})</h4>`
        + `<div class='hw-ed-scnbar'>`
        + `<button type='button' class='menu_button hw-mb-primary' data-stact='prof-new'><i class='fa-solid fa-plus'></i> Сохранить текущие настройки как профиль</button>`
        + `<button type='button' class='menu_button' data-stact='prof-exp'><i class='fa-solid fa-file-export'></i> Бэкап в файл (.json)</button>`
        + `<button type='button' class='menu_button' data-stact='prof-imp'><i class='fa-solid fa-file-import'></i> Восстановить из файла</button>`
        + `</div>`
        + `<div class='hw-edge-list'>${userRows}</div>`;
}
