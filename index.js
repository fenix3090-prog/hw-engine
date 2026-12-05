// HW Engine 2.4 — движок карточек, времени, памяти, команд и вариантов в стиле dream.hiwaifu для SillyTavern.
// Состояние мира хранится в сообщениях чата (message.extra.hw_state) и ведётся технической моделью.
// Рассказчику подмешиваются карточки, хроника (долгая память) и стиль повествования; рисуются HUD и панели «Игрок» / «Мир».
if (!globalThis._hwFetchPatched) {
    globalThis._hwFetchPatched = true;
    const fixApiBody = (raw) => {
        if (typeof raw !== 'string') return null;
        const hasKimi = raw.includes('kimi-k3.1');
        const hasNoSchemaModel = raw.includes('deepseek-v4.1-flash-1017-abliterated');
        if (!hasKimi && !hasNoSchemaModel) return null;
        const data = JSON.parse(raw);
        let changed = false;
        if (hasKimi) {
            const ok = ['low', 'high', 'max'];
            if (!ok.includes(String(data.reasoning_effort || '').toLowerCase())) { data.reasoning_effort = 'low'; changed = true; }
            if (data.reasoning && typeof data.reasoning === 'object' && !ok.includes(String(data.reasoning.effort || '').toLowerCase())) {
                data.reasoning.effort = 'low';
                changed = true;
            }
        }
        if (hasNoSchemaModel && (data.response_format || data.json_schema)) {
            delete data.response_format;
            delete data.json_schema;
            changed = true;
            console.log('[HW] Убран response_format/json_schema для DeepSeek Flash');
        }
        return changed ? JSON.stringify(data) : null;
    };
    const origFetch = globalThis.fetch.bind(globalThis);
    globalThis.fetch = async (input, init) => {
        try {
            const isReq = typeof Request !== 'undefined' && input instanceof Request;
            const url = typeof input === 'string' ? input : (input?.url || '');
            if (url.includes('/api/backends/chat-completions/generate')) {
                const rawBody = typeof init?.body === 'string' ? init.body : (isReq ? await input.clone().text() : '');
                const fixed = fixApiBody(rawBody);
                if (fixed) {
                    if (isReq) input = new Request(input, { body: fixed });
                    else init = { ...init, body: fixed };
                }
            }
        } catch (e) { /* noop */ }
        return origFetch(input, init);
    };
    if (globalThis.jQuery?.ajaxPrefilter) {
        globalThis.jQuery.ajaxPrefilter((options) => {
            try {
                if (String(options?.url || '').includes('/api/backends/chat-completions/generate')) {
                    const fixed = fixApiBody(options.data);
                    if (fixed) options.data = fixed;
                }
            } catch (e) { /* noop */ }
        });
    }
}
const EXT = 'hw-engine';
const MOODS = ['tense', 'action', 'sad', 'mystery', 'romantic', 'joyful', 'calm', 'horror'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const GROUP_TITLES = { Characters: 'Персонажи', Quests: 'Задания', 'Механики': 'Механики', 'Таймеры': 'Таймеры' };
const ALWAYS_FULL_GROUPS = ['Quests', 'Механики', 'Таймеры'];
const MECH_TEMPLATE = {
    title: 'Механика / Закладка',
    target_group: 'Механики',
    name_source: 'название механики или закладки (например: «Закладка: Амброзия»)',
    trigger: 'Создавай для служебных сущностей, которые не являются материальными предметами, персонажами или заданиями: полные графики стадий закладок и внушений, счётчики зависимостей, скрытые правила и системные эффекты. В карточках персонажей оставляй только компактный тег с обобщённой сутью и ссылкой.',
    delete_trigger: 'Удаляй, когда механика или закладка полностью снята и больше не действует в мире.',
    attributes: [
        { name: 'Цель и статус', type: 'text', value: '', rule: 'На кого действует, текущая стадия, счётчик приёмов/срабатываний, активна ли сейчас.' },
        { name: 'Краткая суть', type: 'text', value: '', rule: 'Обобщённая суть в 2–4 коротких предложениях: что делает механика, условие срабатывания и главный эффект.' },
        { name: 'Полные правила и стадии', type: 'text', value: '', rule: 'Подробный график стадий, длительности, триггеры переходов и детальное описание поведения без сокращений.' },
    ],
};
const WORLDVIEW_ATTR = {
    name: 'Характер и мировоззрение',
    type: 'text',
    group: 'Личность',
    value: '',
    rule: 'Стойкие черты характера, моральные принципы, взгляд на жизнь и мир, отношение к чужакам, власти и семье, личные границы и причины недоверия. Меняется только после глубоких событий или прямого Аспекта Сознания — не смягчай характер без веской причины.',
};
const FAMILY_WORLDVIEW = {
    'альберт': 'Прямолинейный, дисциплинированный и жёсткий воин старой закалки. Верит в порядок, закон, честь службы и долг главы семьи; чужаков и просителей держит на дистанции, не терпит фальши, лести и нарушителей. За семью стоит горой, но строг и требователен.',
    'лили': 'Заботливая, терпеливая, но внутренне твёрдая женщина с сильным чувством долга и семейной верности. Ценит спокойный быт, честность и скромность; к посторонним вежлива, но держит строгую дистанцию. Без воздействия закладок или внушений твёрдо придерживается морали, стыдливости и верности мужу.',
    'роза': 'Тихая, застенчивая, впечатлительная и домашняя девушка. Боится грубости, чужих взглядов и резких людей; доверяет только самым близким и легко замыкается от давления. Привязана к семье, но обладает высокой природной стыдливостью и строгими семейными границами — без реального повода или влияния не переходит черту.',
};
const MANOR_ENTITY = {
    name: 'Усадьба Сильверов',
    group: 'Локации',
    is_player: false,
    image: '',
    attributes: [
        { name: 'Дом / 1-й этаж', type: 'text', value: 'Прихожая, чулан (ключи от ворот, калитки, склада и подвала на гвозде), общий зал с кухней, печью и столовой, спальня Альберта и Лили, внутренняя дверь в тёплую каменную купальню-пристройку.', rule: 'Обстановка, переделки, жильцы и чары 1-го этажа.' },
        { name: 'Дом / 2-й этаж', type: 'text', value: 'Коридор, лестница на чердак и четыре комнаты: в одной спят {{user}} и Роза, три комнаты пустуют.', rule: 'Жильцы комнат 2-го этажа, обстановка и изменения.' },
        { name: 'Дом / Купальня', type: 'text', value: 'Тёплая каменная пристройка со входом прямо из дома; большая деревянная бадья на 2–3 человек на подогреваемом песке, полная звукоизоляция.', rule: 'Состояние купальни, переделки и чары.' },
        { name: 'Дом / Чердак', type: 'text', value: 'Тёплое уединённое помещение под крышей с окном, топчаном и старыми вещами купца.', rule: 'Состояние чердака и хранящиеся вещи.' },
        { name: 'Подвал / Погреб и вход', type: 'text', value: 'Отдельный уличный спуск по каменным ступеням позади дома за окованной дверью с замком (живущие наверху ничего не слышат). Внутри: холодный погреб с припасами.', rule: 'Доступ, защита входа и припасы в погребе.' },
        { name: 'Подвал / Комнаты К1–К6', type: 'text', value: 'Коридор за погребом на 6 глухих железных комнат без окон (К1–К6): деревянная койка, стол, вбитые в кладку кольца с цепями и оковами. Сейчас пусты.', rule: 'Кто заперт в К1–К6, состояние замков и переделки.' },
        { name: 'Двор / Ограда и территория', type: 'text', value: 'Большой двор за высоким глухим каменным забором (выше человеческого роста, с улицы не виден). С фасада — кованые железные ворота и калитка с засовом и замком. Усадьба на отшибе за пустырём, соседей нет, 100% звукоизоляция каменных стен.', rule: 'Защита периметра, ворота, чары двора и общий облик.' },
        { name: 'Двор / Сарай и сад', type: 'text', value: 'Хозяйственный сарай (сено, дрова, инвентарь), грядки, сад и отхожее место.', rule: 'Состояние сарая, сада и хозяйственных построек.' },
        { name: 'Мастерская', type: 'text', value: 'Рабочая зона в каменном здании купца: верстак, слесарный инструмент, алхимическая утварь (ступка, тигли, колбы), место под алхимию и сборку големов.', rule: 'Оборудование, порядок, проекты и наложенные руны.' },
        { name: 'Склад', type: 'text', value: 'Полки в три яруса и три окованных ларя с запасами (мешковина, шерсть, соль, кожа, скрытый ларь купца).', rule: 'Запасы, лари, тайники и содержимое склада.' },
        { name: 'Баня', type: 'text', value: 'Отдельная каменная субботняя баня в глубине двора с парной и предбанником.', rule: 'Состояние бани, запасы и изменения.' },
        { name: 'Облик и устав', type: 'text', value: 'Крепкая двухэтажная каменная усадьба на отшибе. Устав дома: обычный семейный. Особые чары, руны и творения: нет.', rule: 'Общий статус усадьбы, правила дома и глобальные чары.' },
    ],
};
const ALL_SUG_TAGS = 'ВНУШЕНИЕ, ЗАКЛАДКА, УСТАНОВКА, ТРИГГЕР, ПРИКАЗ, ЗАПРЕТ, РУНА, ЗАЧАРОВАНИЕ, ПЕЧАТЬ, ПРОКЛЯТИЕ, РИТУАЛ, ЧАРЫ, ЭФИР, БИО-СВОЙСТВО, БИО, ПЛОТЬ, ВРЕМЕННО, ЭФФЕКТ, МЕТКА, СВОЙСТВО, МАТЕРИЯ, ФИЗ-СВОЙСТВО, АРТЕФАКТ';
const SCENE_GROUPS = ['Characters', 'Предметы', 'Локации', 'Спутники и творения'];
const PORTRAIT_GROUPS = ['Characters', 'Спутники и творения'];
const LOOK_ATTRS = ['Описание и возраст', 'Внешность и параметры', 'Экипировка', 'Вид, происхождение и облик', 'Описание и свойства', 'Расположение и облик'];
const PROMPT_KEYS = ['hw_state', 'hw_cmd', 'hw_mem', 'hw_style'];
const DEFAULTS = {
    enabled: true, profileId: '', autoUpdate: true, asideTech: true, music: true, volume: 0.25, maxTokens: 3500, depth: 1, tab: 'player', optOpen: true,
    memory: true, keepMsgs: 40, logMax: 36, logPack: 24, sumMax: 10, sumPack: 5,
    pov: '3', heroAct: 'director', tense: 'auto', len: 'm', style: '',
    autoPortrait: true, imgLLM: true, imgStyle: 'anime style illustration, fantasy, highly detailed, soft cinematic lighting', imgSizeP: '', imgSizeS: '',
    autoBg: false, bgCache: true, imgBg: 'wide shot, detailed environment, atmospheric', imgSizeB: '', thoughtEm: false, bgDim: 0.55,
    autoThing: false, imgNeg: '', imgWish: '', imgPortrait: '', imgScene: '', imgAsk: false, nanoKey: '', nanoModel: 'chroma',
    recall: true, recallMax: 1800,
    hudPos: null, tgPos: null, hudMin: false, rightMin: false, showHidden: false,
    colThought: '#7cc8ff', colSug: '#b98cff', sugFold: true, sugHover: true, sugTags: ALL_SUG_TAGS, scn: null, names: {}, nameExtra: '',
};
const IMG_SYS = {
    portrait: 'You convert a character sheet from an adult fantasy RPG into a prompt for an image generator. Reply with ONE English prompt of at most 70 words: comma-separated visual descriptors only — species, apparent age (every character is an adult), build, hair, eyes, face, expression, the clothing listed in the sheet, a simple background. Framing: bust portrait, looking at the viewer. No names, no story, no explanations, no quotes.',
    thing: 'You convert a card of an object, creature or place from a fantasy RPG into a prompt for an image generator. Reply with ONE English prompt of at most 60 words: comma-separated visual descriptors only — what it is, materials, colours, size, surroundings, light. No names, no story, no explanations, no quotes.',
    creature: 'You convert a card of a creature from a fantasy RPG (a tamed beast, a monster, a golem or an animated object) into a prompt for an image generator. Reply with ONE English prompt of at most 70 words: comma-separated visual descriptors only — what kind of creature it is, what it is made of, size, body, colours, distinctive features, pose, a simple background. Framing: full body. No names, no story, no explanations, no quotes.',
    place: 'You convert the description of a place from a fantasy RPG into a prompt for an image generator. The picture is a background and must show the place completely empty. Reply with ONE English prompt of at most 70 words: comma-separated visual descriptors only — what kind of place it is (interior or exterior), architecture, materials, furniture and objects, time of day, light, weather, atmosphere. Never mention people, characters, creatures, figures, silhouettes or body parts, even if the source text describes them. No names, no story, no explanations, no quotes.',
    scene: 'You convert a scene from an adult fantasy RPG into a prompt for an image generator. Reply with ONE English prompt of at most 90 words: comma-separated visual descriptors only — the place, time of day and light, who is visible (species, apparent age — every character is an adult, hair, build, clothing), their poses and what they are doing at this very moment, mood. No names, no dialogue, no explanations, no quotes.',
};
const SUM_SYS = 'Ты — архивариус текстовой RPG для взрослых. Сжимай записи хроники без потери важных фактов: кто что сделал, о чём договорились, что изменилось навсегда (тела, отношения, внушения, вещи, долги, обещания, тайны), кто где оказался. Пиши по-русски, сухо, по именам, без оценок и цензуры, одним абзацем до 160 слов. Выведи только текст сводки.';

let S = null;                       // сценарий (scenario.json)
let updating = null;                // Promise текущего обновления карточек
let imgChain = Promise.resolve();   // очередь генерации картинок
let imgBusy = 0;
let lastError = '';
let openL = false, openR = false;   // панели на узком экране
const audio = new Audio();
audio.loop = true;
const openEnts = new Set(), openAttrs = new Set(), openSugs = new Set();
const closedGroups = new Set(), revealedEnts = new Set();
const locNav = new Map();
const foldedImgs = new Set();
let oldCharsOpen = false;
let generating = false, decorating = false;
const avaCache = new Map();
let sayLookup = [];
function preloadAva(url) {
    const u = safeUrl(url);
    if (!u || avaCache.has(u)) return;
    const entry = { img: new Image(), ok: false, err: false };
    entry.img.referrerPolicy = 'no-referrer';
    entry.img.onload = () => { entry.ok = true; decorateSayFast(true); };
    entry.img.onerror = () => { entry.err = true; };
    entry.img.src = u;
    avaCache.set(u, entry);
}
function cssEscStr(s) { return String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"'); }
function syncSayCache(st) {
    if (!st || !Array.isArray(st.ents)) return;
    sayLookup = [];
    let dyn = '';
    for (const e of st.ents) {
        const u = safeUrl(imgOf(e));
        if (u) preloadAva(u);
        const full = e.n.toLowerCase();
        const first = firstWord(e.n).toLowerCase();
        sayLookup.push({ full, first, isHero: !!e.p, url: u });
        const names = [...new Set([e.n, firstWord(e.n)].map(x => String(x || '').trim()).filter(Boolean))];
        if (!names.length) continue;
        if (e.p) {
            const saySel = names.map(nm => `body.hw-on .custom-hw-say[data-n="${cssEscStr(nm)}" i], body.hw-on .custom-hw-say[data-n^="${cssEscStr(nm)} " i]`).join(', ');
            const avaSel = names.map(nm => `body.hw-on .custom-hw-say[data-n="${cssEscStr(nm)}" i] .custom-hw-ava, body.hw-on .custom-hw-say[data-n^="${cssEscStr(nm)} " i] .custom-hw-ava`).join(', ');
            const nameSel = names.map(nm => `body.hw-on .custom-hw-say[data-n="${cssEscStr(nm)}" i] .custom-hw-name, body.hw-on .custom-hw-say[data-n^="${cssEscStr(nm)} " i] .custom-hw-name`).join(', ');
            const bubSel = names.map(nm => `body.hw-on .custom-hw-say[data-n="${cssEscStr(nm)}" i] .custom-hw-bubble, body.hw-on .custom-hw-say[data-n^="${cssEscStr(nm)} " i] .custom-hw-bubble`).join(', ');
            dyn += `${saySel}{grid-template-columns:minmax(0,1fr) 46px;width:fit-content;max-width:84%;margin:.25em 0 .25em auto;}`
                + `${avaSel}{grid-column:2;grid-row:1 / span 2;}`
                + `${nameSel}{grid-column:1;text-align:right;}`
                + `${bubSel}{grid-column:1;background:rgba(84,62,34,.42);border-color:rgba(230,185,92,.32);}`;
        }
        if (u && !avaCache.get(u)?.err) {
            const avaSel = names.map(nm => `body.hw-on .custom-hw-say[data-n="${cssEscStr(nm)}" i] .custom-hw-ava, body.hw-on .custom-hw-say[data-n^="${cssEscStr(nm)} " i] .custom-hw-ava`).join(', ');
            dyn += `${avaSel}{background-image:url("${u}") !important;background-size:cover !important;background-position:var(--hw-ava-pos,center 15%) !important;background-repeat:no-repeat !important;font-size:0 !important;}`;
        }
    }
    let stEl = document.getElementById('hw-dyn-css');
    if (!stEl) { stEl = document.createElement('style'); stEl.id = 'hw-dyn-css'; document.head.appendChild(stEl); }
    if (stEl.textContent !== dyn) stEl.textContent = dyn;
}
function lookupSayEnt(rawName) {
    const n = String(rawName ?? '').trim().toLowerCase();
    if (!n) return null;
    const fw = firstWord(n).toLowerCase();
    return sayLookup.find(x => x.full === n) || sayLookup.find(x => x.first === fw) || null;
}
let BASE = null;                    // исходные шаблоны и стартовые карточки из scenario.json
let tipEl = null;

const C = () => SillyTavern.getContext();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const unesc = (s) => String(s ?? '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const sub = (s) => { try { return C().substituteParams(String(s ?? '')); } catch (e) { return String(s ?? ''); } };
const toast = (type, msg) => { try { globalThis.toastr?.[type]?.(msg, 'HW Engine'); } catch (e) { /* noop */ } };
const clone = (o) => JSON.parse(JSON.stringify(o));
const narrow = () => window.matchMedia('(max-width: 1280px)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const escRe = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function isSceneGroup(g) { if (ALWAYS_FULL_GROUPS.includes(g)) return false; return SCENE_GROUPS.includes(g) || (S?.creation_templates || []).some(t => t.target_group === g); }

// ---------- оформление: мысли (голубые) и внушения (фиолетовые, свёрнутые) ----------
function sugRe() {
    const tags = String(cfg().sugTags || '').split(/[,;\n]+/).map(t => t.trim()).filter(Boolean).sort((a, b) => b.length - a.length).map(escRe);
    return tags.length ? new RegExp('\\[(' + tags.join('|') + ')([^\\[\\]\\n]*)\\]', 'gi') : null;
}
function clampSentences(text, maxSent = 4, maxChars = 420) {
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const parts = clean.match(/[^.!?…]+[.!?…]+(?:\s+|$)|[^.!?…]+$/g) || [clean];
    let out = parts.slice(0, maxSent).join('').trim();
    if (out.length > maxChars) out = out.slice(0, maxChars).replace(/\s+\S*$/, '').trimEnd() + '…';
    else if (parts.length > maxSent && !out.endsWith('…')) out += '…';
    return out;
}
function splitSugBody(body) {
    const raw = String(body ?? '');
    const sep = raw.indexOf('||');
    if (sep >= 0) {
        const s = raw.slice(0, sep).replace(/^[:\s]+/, '').trim();
        const f = raw.slice(sep + 2).replace(/^[:\s]+/, '').trim();
        return { short: s || clampSentences(f, 4, 480), full: f || s };
    }
    const clean = raw.replace(/^[:\s]+/, '').trim();
    return { short: clean.length > 520 ? clampSentences(clean, 4, 480) : clean, full: clean };
}
function normalizeBareTags(text) {
    const tags = String(cfg().sugTags || '').split(/[,;\n]+/).map(t => t.trim()).filter(Boolean).sort((a, b) => b.length - a.length).map(escRe);
    if (!tags.length) return String(text ?? '');
    const lineRe = new RegExp(`^([ \t]*(?:[-•—]\s*)?)(${tags.join('|')})\s*:\s*(.+)$`, 'i');
    return String(text ?? '').split('\n').map(line => {
        if (line.includes('[') && line.includes(']')) return line;
        const m = lineRe.exec(line);
        if (!m) return line;
        const body = m[3].replace(/[\[\]]/g, '').trim();
        return body ? `${m[1]}[${m[2].toUpperCase()}: ${body}]` : line;
    }).join('\n');
}
function tagColorClass(tag) {
    const t = String(tag ?? '').toUpperCase().trim();
    if (/^(?:РУНА|ЗАЧАРОВАНИЕ|ПЕЧАТЬ|ПРОКЛЯТИЕ|РИТУАЛ|ЧАРЫ|ЭФИР)$/.test(t)) return 'hw-tag-ether';
    if (/^(?:БИО-СВОЙСТВО|БИО|ПЛОТЬ|ВРЕМЕННО|ЭФФЕКТ|МЕТКА)$/.test(t)) return 'hw-tag-life';
    if (/^(?:СВОЙСТВО|МАТЕРИЯ|ФИЗ-СВОЙСТВО|АРТЕФАКТ)$/.test(t)) return 'hw-tag-matter';
    return 'hw-tag-mind';
}
function tagEffectName(shortTxt) {
    const clean = String(shortTxt ?? '').replace(/^[:|\s]+/, '').trim();
    if (!clean) return '';
    const pipe = clean.indexOf('|');
    if (pipe > 0 && pipe <= 42) return clean.slice(0, pipe).trim();
    const head = clean.split(/(?:\s+[—–-]\s+|[.!?;\n(])/)[0].trim();
    const res = head || clean;
    return res.length > 36 ? res.slice(0, 35).replace(/\s+\S*$/, '').trimEnd() + '…' : res;
}
function rich(text, key) {
    let n = 0;
    let h = esc(normalizeBareTags(text)).replace(/(^|[^*])\*(«[^*\n]+?»|“[^*\n]+?”|&quot;[^*\n]+?&quot;)\*(?!\*)/g, `$1<em class='hw-thought'>$2</em>`);
    const re = sugRe();
    if (re) h = h.replace(re, (_m, tag, body) => {
        const k = `${key}|${n++}`;
        const { short, full } = splitSugBody(unesc(body));
        const cls = tagColorClass(tag);
        const effName = tagEffectName(short);
        const pillLabel = effName ? ` | ${effName}` : '';
        const sTxt = short ? `: ${short}` : '';
        const hasMore = (full && full !== short) || (short && short.length > effName.length + 2);
        return `<span class='hw-sug ${cls}' data-sug='${esc(k)}' data-tagcls='${cls}' data-short='${esc(`${tag}${sTxt}`)}' data-full='${esc(full || short)}' data-more='${hasMore ? '1' : ''}'>`
            + `<b class='hw-sug-t'>${tag}</b>${esc(pillLabel)}</span>`;
    });
    return h;
}
function applyLook() {
    const s = cfg(), ok = (v, d) => (/^#[0-9a-f]{3,8}$/i.test(String(v || '')) ? v : d);
    document.documentElement.style.setProperty('--hw-thought', ok(s.colThought, DEFAULTS.colThought));
    document.documentElement.style.setProperty('--hw-sug', ok(s.colSug, DEFAULTS.colSug));
    document.body.classList.toggle('hw-sug-flat', !s.sugFold);
    document.body.classList.toggle('hw-em-thought', !!s.thoughtEm);
}
function hideTip() { if (tipEl) tipEl.style.display = 'none'; }
function stripTagPrefix(s) {
    return String(s ?? '').toLowerCase().replace(/^(?:закладка|внушение|механика|руна|зачарование|чары|эфир|эффект|установка|свойство|материя|физ-свойство|био-свойство|био|плоть|временно|триггер|приказ|запрет|печать|проклятие|ритуал|метка|артефакт)\s*[:|—–-]\s*/i, '').trim();
}
function findLinkedMech(st, title, full) {
    const hay = `${title} ${full}`.toLowerCase();
    const list = (st?.ents || []).filter(e => e.g === 'Механики');
    return list.find(e => {
        const fullN = e.n.toLowerCase();
        const stripped = stripTagPrefix(fullN);
        const keyWord = stripped.split(/[\s—–\-(,:]+/)[0] || '';
        return hay.includes(fullN)
            || (stripped.length >= 4 && hay.includes(stripped))
            || (keyWord.length >= 5 && hay.includes(keyWord));
    }) || null;
}
function findLinkedTimers(st, title, full, linkedMech, ownerName) {
    if (!Array.isArray(st?.tm) || !st.tm.length) return [];
    const tokens = new Set();
    const addCore = (raw) => {
        const clean = stripTagPrefix(raw).replace(/^[^:]+:\s*/, '');
        const head = clean.split(/[.!?(||—–,;\n]/)[0].trim();
        for (const w of (head.match(/[а-яёa-z]{4,}/gi) || []).slice(0, 3)) tokens.add(stem(w));
    };
    addCore(title);
    if (linkedMech) addCore(linkedMech.n);
    const ownerStem = ownerName ? stem(ownerName) : '';
    if (!tokens.size) return [];
    return st.tm.filter(t => {
        const th = `${t.n} ${t.d || ''}`.toLowerCase();
        const hitName = [...tokens].some(k => k.length >= 4 && th.includes(k));
        if (!hitName) return false;
        if (ownerStem && ownerStem.length >= 3) {
            const otherChar = (st.ents || []).some(e => e.g === 'Characters' && stem(e.n) !== ownerStem && hasName(th, e.n));
            if (otherChar && !hasName(th, ownerName)) return false;
        }
        return true;
    }).slice(0, 2);
}
function mechSummaryText(ent) {
    if (!ent) return '';
    const attrs = attrList(ent).filter(a => String(a.value ?? '').trim());
    const findBy = (re) => attrs.find(a => re.test(a.name));
    const status = findBy(/цель|статус|стади/i);
    const brief = findBy(/кратк|суть|резюме|сводк|обобщ/i);
    const parts = [];
    if (status) parts.push(`${status.name}: ${sub(status.value).trim()}`);
    if (brief) parts.push(sub(brief.value).trim());
    if (!parts.length && attrs.length) parts.push(clampSentences(sub(attrs[0].value), 4, 420));
    return parts.join('\n').trim();
}
function showTip(el) {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'hw-tip'; }
    const host = el.closest('dialog') || document.body;
    if (tipEl.parentElement !== host) host.appendChild(tipEl);
    const shortTxt = el.dataset.short || el.textContent;
    const fullTxt = el.dataset.full || '';
    const hasMore = el.dataset.more === '1';
    const st = isActive() ? findState().state : null;
    const ownerName = el.closest('[data-ent]')?.dataset.ent || '';
    const linked = st ? findLinkedMech(st, shortTxt, fullTxt) : null;
    const timers = st ? findLinkedTimers(st, shortTxt, fullTxt, linked, ownerName) : [];
    const bodyOnly = shortTxt.replace(/^[^:]+:\s*/, '').trim();
    const looksStub = bodyOnly.length < 90 || /(?:см\.|в\s+сущности|вкладк[еи]\s*[«"]?механик)/i.test(bodyOnly);
    let tipBody = shortTxt;
    if (linked && looksStub) {
        const mSum = mechSummaryText(linked);
        if (mSum && !shortTxt.toLowerCase().includes(mSum.slice(0, 35).toLowerCase())) {
            tipBody = `${shortTxt}\n${mSum}`;
        }
    }
    let liveHtml = '';
    if (linked && !looksStub) {
        const stAttr = attrList(linked).find(a => /цель|статус|стади/i.test(a.name) && String(a.value ?? '').trim());
        if (stAttr) liveHtml += `<div class='hw-tip-live'><b>Актуальный статус («${esc(linked.n)}»):</b> ${esc(sub(stAttr.value).trim())}</div>`;
    }
    if (timers.length) {
        liveHtml += timers.map(t => `<div class='hw-tip-live'>⏱ <b>${esc(t.n)}:</b> до ${esc(stamp(t.u))} (${esc(leftStr(st.time, t.u))})</div>`).join('');
    }
    tipEl.className = el.dataset.tagcls || '';
    tipEl.innerHTML = esc(tipBody) + liveHtml + ((hasMore || linked) ? `<div class='hw-tip-hint'>Клик — открыть полное описание${linked ? ` («${esc(linked.n)}»)` : ''}</div>` : '');
    tipEl.style.display = 'block';
    tipEl.style.maxWidth = Math.min(410, window.innerWidth - 16) + 'px';
    const r = el.getBoundingClientRect(), tr = tipEl.getBoundingClientRect();
    let y = r.bottom + 6;
    if (y + tr.height > window.innerHeight - 8) y = Math.max(8, r.top - tr.height - 6);
    tipEl.style.left = clamp(r.left, 8, Math.max(8, window.innerWidth - tr.width - 8)) + 'px';
    tipEl.style.top = y + 'px';
}
function openSugModal(sg) {
    hideTip();
    const tagTitle = sg.querySelector('.hw-sug-t, .custom-hw-sug-t')?.textContent?.trim() || 'Подробности';
    const shortTxt = sg.dataset.short || tagTitle;
    const full = sg.dataset.full || shortTxt;
    const bodyHtml = esc(full).replace(/\n/g, '<br>');
    const st = isActive() ? findState().state : null;
    const ownerName = sg.closest('[data-ent]')?.dataset.ent || '';
    const linked = st ? findLinkedMech(st, shortTxt, full) : null;
    const timers = st ? findLinkedTimers(st, shortTxt, full, linked, ownerName) : [];
    let mechHtml = '';
    if (timers.length) {
        mechHtml += `<div class='hw-mech-link'><h4>Связанные таймеры (сейчас: ${esc(stamp(st.time))})</h4>`
            + timers.map(t => `<p><b>${esc(t.n)}</b> — до ${esc(stamp(t.u))} (${esc(leftStr(st.time, t.u))})${t.d ? `<br>${esc(sub(t.d))}` : ''}</p>`).join('') + `</div>`;
    }
    if (linked) {
        const rows = attrList(linked).filter(a => String(a.value ?? '').trim()).map(a => `<p><b>${esc(a.name)}:</b><br>${esc(sub(a.value)).replace(/\n/g, '<br>')}</p>`).join('');
        mechHtml += `<div class='hw-mech-link'><h4>Механика: ${esc(linked.n)}</h4>${rows}</div>`;
    }
    const sumHtml = (shortTxt && full && shortTxt !== full && !shortTxt.endsWith(full))
        ? `<div class='hw-mech-sum'><b>Краткая суть:</b> ${esc(shortTxt)}</div>` : '';
    C().callGenericPopup(
        `<div class='hw-aside'><h3>${esc(tagTitle)}</h3>${sumHtml}<p style='line-height:1.55;white-space:pre-wrap'>${bodyHtml}</p>${mechHtml}</div>`,
        C().POPUP_TYPE.TEXT,
        '',
        { wide: true, allowVerticalScrolling: true, okButton: 'Закрыть' }
    );
}
function bindLook() {
    document.addEventListener('mouseover', (ev) => {
        const sg = ev.target?.closest?.('.hw-sug, .custom-hw-sug'), s = cfg();
        if (sg && s.sugHover) showTip(sg); else hideTip();
    });
    document.addEventListener('click', (ev) => {
        const sg = ev.target?.closest?.('.hw-sug, .custom-hw-sug');
        if (!sg || sg.closest('#hw-left, #hw-right')) return;
        ev.preventDefault();
        ev.stopPropagation();
        openSugModal(sg);
    });
    document.addEventListener('scroll', hideTip, true);
}
// ---------- имена: герой — имя персоны, остальные основные персонажи — из настроек ----------
// @pure-begin
const NMC = 'А-Яа-яЁёA-Za-z0-9_';
const NM_A = String.fromCharCode(0xE000), NM_B = String.fromCharCode(0xE001);
function nameType(w) {
    const l = String(w).slice(-1).toLowerCase();
    if (l === 'а') return { t: 'a', stem: w.slice(0, -1) };
    if (l === 'я') return { t: 'ya', stem: w.slice(0, -1) };
    if (l === 'й') return { t: 'j', stem: w.slice(0, -1) };
    if (l === 'ь') return { t: 'soft', stem: w.slice(0, -1) };
    if ('бвгджзклмнпрстфхцчшщ'.includes(l)) return { t: 'm', stem: w };
    return { t: 'x', stem: w };
}
// окончания по падежам: им., род., дат., вин., тв., предл.
function nameEnds(t, stem) {
    const l = stem.slice(-1).toLowerCase();
    switch (t) {
        case 'm': return ['', 'а', 'у', 'а', 'ом', 'е'];
        case 'j': return ['й', 'я', 'ю', 'я', 'ем', l === 'и' ? 'и' : 'е'];
        case 'soft': return ['ь', 'я', 'ю', 'я', 'ем', 'е'];
        case 'a': return ['а', 'гкхжчшщ'.includes(l) ? 'и' : 'ы', 'е', 'у', 'ой', 'е'];
        case 'ya': return ['я', 'и', l === 'и' ? 'и' : 'е', 'ю', 'ей', l === 'и' ? 'и' : 'е'];
        default: return [''];
    }
}
const oneWord = (w) => /^[А-Яа-яЁё]{2,}$/.test(w);
function nameForm(name, ci, male) {
    if (!ci || !oneWord(name)) return name;
    const { t, stem } = nameType(name);
    if (t === 'x' || (!male && t !== 'a' && t !== 'ya')) return name;
    return stem + nameEnds(t, stem)[ci];
}
function compileNames(map) {
    const rules = [];
    for (const [from, to] of Object.entries(map || {}).sort((a, b) => b[0].length - a[0].length)) {
        const a = String(from).trim(), b = String(to ?? '').trim();
        if (!a || !b || a === b) continue;
        let stem = a, ends = [''], male = false;
        if (oneWord(a)) { const n = nameType(a); stem = n.stem; ends = nameEnds(n.t, n.stem); male = ['m', 'j', 'soft'].includes(n.t); }
        const idx = {};
        ends.forEach((e, i) => { if (!(e in idx)) idx[e] = i; });
        const alts = Object.keys(idx).sort((x, y) => y.length - x.length).join('|');
        rules.push({ re: new RegExp(`(?<![${NMC}])${escRe(stem)}(${alts})(?![${NMC}])`, 'g'), fn: (_m, e) => nameForm(b, idx[e] || 0, male) });
    }
    return rules;
}
function rnWith(rules, text) {
    if (!rules || !rules.length || typeof text !== 'string' || !text || /^(https?:|data:|[/])[^ ]*$/.test(text)) return text;
    const out = [];
    let t = text;
    for (const r of rules) t = t.replace(r.re, (...a) => { out.push(r.fn(...a)); return NM_A + (out.length - 1) + NM_B; });
    return out.length ? t.replace(new RegExp(NM_A + '([0-9]+)' + NM_B, 'g'), (_m, i) => out[Number(i)]) : t;
}
function deepRn(o, rules, keys) {
    if (!rules || !rules.length) return o;
    if (typeof o === 'string') return rnWith(rules, o);
    if (Array.isArray(o)) return o.map(x => deepRn(x, rules, keys));
    if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [keys ? rnWith(rules, k) : k, deepRn(v, rules, keys)]));
    return o;
}
const invertNames = (m) => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [v, k]));
function namesDelta(cur, want) {
    const d = {};
    for (const k of new Set([...Object.keys(cur || {}), ...Object.keys(want || {})])) { const a = cur?.[k] || k, b = want?.[k] || k; if (a !== b) d[a] = b; }
    return d;
}
// @pure-end
let nmRules = [], scnKey = null, nmTimer = null;
const nmWarned = new Set();
function baseNames() { return (BASE?.entities || []).filter(e => e.group === 'Characters').map(e => ({ orig: firstWord(e.name), title: e.name, player: !!e.is_player })); }
function wantedNames() {
    const s = cfg(), m = {};
    for (const b of baseNames()) {
        let v = '';
        if (b.player) { const n = String(C().name1 ?? '').trim(); if (n && !/^(user|you)$/i.test(n)) v = n; }
        else v = String(s.names?.[b.orig] ?? '').trim();
        if (v && v !== b.orig) m[b.orig] = v;
    }
    for (const line of String(s.nameExtra || '').split(String.fromCharCode(10))) {
        const i = line.indexOf('=');
        const a = i > 0 ? line.slice(0, i).trim() : '', b = i > 0 ? line.slice(i + 1).trim() : '';
        if (a && b && a !== b && !(a in m)) m[a] = b;
    }
    return m;
}
function hasProgress() { const c = C(); return !!c.chatMetadata?.hw_init || (c.chat || []).some(m => m?.extra?.hw_state); }
function activeNames() {
    const m = C().chatMetadata?.hw_names;
    if (m && typeof m === 'object') return m;
    return hasProgress() ? {} : wantedNames();
}
function applyScenario() {
    const o = cfg().scn, names = activeNames();
    scnKey = JSON.stringify(names);
    nmRules = compileNames(names);
    const src = clone(BASE);
    if (Array.isArray(o?.templates) && o.templates.length) src.creation_templates = clone(o.templates);
    if (Array.isArray(o?.entities) && o.entities.length) src.entities = clone(o.entities);
    if (!Array.isArray(src.creation_templates)) src.creation_templates = [];
    if (!src.creation_templates.some(t => t.target_group === 'Механики')) src.creation_templates.push(clone(MECH_TEMPLATE));
    for (const t of src.creation_templates) {
        if (t.target_group === 'Characters' && Array.isArray(t.attributes) && !t.attributes.some(a => a.name === WORLDVIEW_ATTR.name)) {
            t.attributes.splice(1, 0, clone(WORLDVIEW_ATTR));
        }
    }
    if (Array.isArray(src.entities)) {
        for (const e of src.entities) {
            if (e.group === 'Characters' && !e.is_player && Array.isArray(e.attributes) && !e.attributes.some(a => a.name === WORLDVIEW_ATTR.name)) {
                const fw = firstWord(e.name).toLowerCase();
                const attr = clone(WORLDVIEW_ATTR);
                if (FAMILY_WORLDVIEW[fw]) attr.value = FAMILY_WORLDVIEW[fw];
                e.attributes.splice(1, 0, attr);
            }
            if (/^мир\s*\/\s*время$/i.test(e.name) && Array.isArray(e.attributes)) {
                e.attributes = e.attributes.filter(a => !/^дом:/i.test(a.name) && !/^активные таймеры$/i.test(a.name));
            }
        }
        if (!src.entities.some(e => e.group === 'Локации' && /усадьба/i.test(e.name))) {
            src.entities.push(clone(MANOR_ENTITY));
        }
    }
    S = deepRn(src, nmRules, false);
}
function ensureScenario() {
    if (!BASE) return;
    try {
        const c = C();
        // пока игра не начата, имена чата следуют за настройками и персоной; с первым ходом они закрепляются за чатом
        if (c.chatMetadata && c.getCurrentChatId?.() && isActive() && !hasProgress()) {
            const w = wantedNames();
            if (JSON.stringify(c.chatMetadata.hw_names ?? null) !== JSON.stringify(w)) { c.chatMetadata.hw_names = w; c.saveMetadataDebounced?.(); }
        }
        if (JSON.stringify(activeNames()) !== scnKey) applyScenario();
    } catch (e) { console.error('[HW] имена', e); }
}
const nameRules = () => { ensureScenario(); return nmRules; };
async function syncFirstMessage() {
    const c = C(), ch = c.chat || [];
    if (!isActive() || ch.length !== 1 || ch[0].is_user || ch[0].is_system || hasProgress()) return;
    const m = ch[0], want = activeNames();
    const d = namesDelta((m.extra?.hw_named && typeof m.extra.hw_named === 'object') ? m.extra.hw_named : {}, want);
    if (!Object.keys(d).length) return;
    const r = compileNames(d);
    m.mes = rnWith(r, m.mes);
    if (Array.isArray(m.swipes)) m.swipes = m.swipes.map(x => rnWith(r, x));
    m.extra = m.extra || {};
    m.extra.hw_named = clone(want);
    try { c.updateMessageBlock(0, m); } catch (e) { /* noop */ }
    await c.saveChat();
    refreshSoon();
}
function namesNotice() {
    const c = C();
    if (!isActive() || !hasProgress()) return;
    const d = namesDelta(activeNames(), wantedNames()), id = c.getCurrentChatId?.();
    if (!Object.keys(d).length || nmWarned.has(id)) return;
    nmWarned.add(id);
    toast('info', `Имена в настройках или имя персоны отличаются от имён этой игры (${Object.entries(d).map(([a, b]) => `${a} → ${b}`).join(', ')}). Чтобы переименовать: настройки HW Engine → «Имена» → «Применить имена к текущей игре».`);
}
function retitle(st, a, b) {
    if (!st || !Array.isArray(st.ents)) return;
    for (const e of st.ents) if (e.n === a) e.n = b;
    if (st.chg && a in st.chg) { st.chg[b] = st.chg[a]; delete st.chg[a]; }
    if (Array.isArray(st.here)) st.here = st.here.map(x => (x === a ? b : x));
    if (st.seen && a in st.seen) { st.seen[b] = st.seen[a]; delete st.seen[a]; }
}
// замена имён в уже идущей игре: сообщения, снимки карточек, хроника, архив, картинки
async function renameInChat(map, title) {
    const c = C(), r = compileNames(map);
    const fix = (o) => deepRn(o, r, true);
    for (const m of c.chat || []) {
        if (!m) continue;
        if (r.length) {
            if (typeof m.mes === 'string') m.mes = rnWith(r, m.mes);
            if (Array.isArray(m.swipes)) m.swipes = m.swipes.map(x => rnWith(r, x));
            if (m.extra?.hw_state) m.extra.hw_state = fix(m.extra.hw_state);
        }
        if (title) retitle(m.extra?.hw_state, title[0], title[1]);
        if (m.extra?.hw_src !== undefined) m.extra.hw_src = hashOf(m);
    }
    const md = c.chatMetadata || {};
    if (r.length) for (const k of ['hw_init', 'hw_img', 'hw_arc']) if (md[k]) md[k] = fix(md[k]);
    if (title) {
        retitle(md.hw_init, title[0], title[1]);
        if (md.hw_img && title[0] in md.hw_img) { md.hw_img[title[1]] = md.hw_img[title[0]]; delete md.hw_img[title[0]]; }
    }
    await c.saveChat();
    scnKey = null;
    await c.reloadCurrentChat();
}
async function applyNamesToChat() {
    const c = C();
    if (!isActive()) { toast('info', 'Откройте чат с карточкой сценария'); return; }
    if (updating) { toast('warning', 'Дождитесь, пока обновятся карточки после хода'); return; }
    const want = wantedNames(), d = namesDelta(activeNames(), want);
    if (!Object.keys(d).length) { toast('info', 'Имена в этой игре уже совпадают с настройками'); return; }
    const list = Object.entries(d).map(([a, b]) => `${esc(a)} → ${esc(b)}`).join('<br>');
    if (!await c.callGenericPopup(`Переименовать в текущей игре?<br><br>${list}<br><br><small>Имена будут заменены в карточках, хронике и во всех сообщениях этого чата, с учётом падежей. Перед этим стоит сделать копию чата (меню чата → «Создать контрольную точку» или экспорт).</small>`, c.POPUP_TYPE.CONFIRM)) return;
    c.chatMetadata.hw_names = clone(want);
    await renameInChat(d);
    toast('success', 'Имена в игре обновлены');
}
async function renameEnt(entName) {
    const c = C(), st = findState().state, e = st.ents.find(x => x.n === entName);
    if (!e) return;
    if (updating) { toast('warning', 'Дождитесь, пока обновятся карточки после хода'); return; }
    if (e.p) {
        if (Object.keys(namesDelta(activeNames(), wantedNames())).length) { await applyNamesToChat(); return; }
        toast('info', 'Имя героя — это имя вашей персоны. Переименуйте персону или выберите другую («Управление персонами»), затем нажмите эту кнопку ещё раз.');
        return;
    }
    const val = await ask(`Новое название карточки «${esc(entName)}».<br><small>Если меняется первое слово (имя персонажа или существа), оно заменится во всех карточках, хронике и сообщениях этой игры, с учётом падежей. У предметов, локаций и заданий меняется только заголовок карточки.</small>`, entName, 1);
    const nn = String(val ?? '').trim();
    if (!nn || nn === entName) return;
    if (st.ents.some(x => x.n === nn)) { toast('warning', 'Карточка с таким названием уже есть'); return; }
    if (!hasProgress()) await writeState(clone(st));
    const act = clone(activeNames()), of = firstWord(entName), nf = firstWord(nn);
    c.chatMetadata.hw_names = act;
    if (PORTRAIT_GROUPS.includes(e.g) && of !== nf && of.length > 1 && nf) {
        const k = baseNames().find(b => !b.player && (act[b.orig] || b.orig) === of)?.orig;
        if (k) {
            const s = cfg();
            s.names = { ...(s.names || {}), [k]: nf === k ? '' : nf };
            saveCfg();
            if (nf === k) delete act[k]; else act[k] = nf;
        }
        const mid = rnWith(compileNames({ [of]: nf }), entName);
        await renameInChat({ [of]: nf }, mid !== nn ? [mid, nn] : null);
    } else await renameInChat({}, [entName, nn]);
    syncSettingsUi();
    toast('success', `Карточка переименована: ${nn}`);
}
function namesChanged() {
    clearTimeout(nmTimer);
    nmTimer = setTimeout(async () => { try { ensureScenario(); await syncFirstMessage(); refreshAll(); renderNamesNote(); } catch (e) { console.error('[HW] имена', e); } }, 400);
}
function renderNamesNote() {
    const el = document.getElementById('hw_names_note');
    if (!el) return;
    let t = '';
    if (isActive()) {
        const d = namesDelta(activeNames(), wantedNames());
        if (Object.keys(d).length) t = `В текущей игре пока действуют прежние имена. Ожидают замены: ${Object.entries(d).map(([a, b]) => `${a} → ${b}`).join(', ')}. Нажмите кнопку ниже.`;
        else t = hasProgress() ? 'Имена текущей игры совпадают с настройками.' : 'Игра ещё не начата: имена подставляются сразу.';
    }
    el.textContent = t;
}
function renderNames() {
    const box = document.getElementById('hw_names');
    if (!box) return;
    const s = cfg(), n1 = String(C().name1 ?? '');
    box.innerHTML = baseNames().map(b => `<div class='hw-nm-row'><span>${esc(b.title)}${b.player ? ' (герой)' : ''}</span><i class='fa-solid fa-arrow-right'></i>` + (b.player
        ? `<input class='text_pole' disabled value='${esc(n1)}' title='Имя героя — это имя вашей персоны'>`
        : `<input class='text_pole' data-nm='${esc(b.orig)}' value='${esc(s.names?.[b.orig] || '')}' placeholder='${esc(b.orig)} — без изменений'>`) + '</div>').join('');
    renderNamesNote();
}

function cfg() {
    const es = C().extensionSettings;
    if (!es[EXT]) es[EXT] = {};
    for (const k in DEFAULTS) if (es[EXT][k] === undefined) es[EXT][k] = DEFAULTS[k];
    if (!es[EXT]._sugV6) {
        const cur = String(es[EXT].sugTags || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
        const upper = new Set(cur.map(x => x.toUpperCase()));
        for (const t of ALL_SUG_TAGS.split(', ')) {
            if (!upper.has(t)) cur.push(t);
        }
        es[EXT].sugTags = cur.join(', ');
        es[EXT]._sugV6 = true;
    }
    return es[EXT];
}
function saveCfg() { C().saveSettingsDebounced(); }

function isActive() {
    if (!S) return false;
    const c = C();
    if (!cfg().enabled || c.groupId) return false;
    const ch = c.characters?.[c.characterId];
    if (!ch) return false;
    const forced = c.chatMetadata?.hw_force;
    if (forced !== undefined && forced !== null) return !!forced;
    return !!ch.data?.extensions?.hw_engine;
}

// ---------- время ----------
function parseT(s) {
    const m = /^(\d{1,4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/.exec(String(s ?? '').trim());
    if (!m) return null;
    const d = new Date(Date.UTC(2000, 0, 1));
    d.setUTCFullYear(+m[1], +m[2] - 1, +m[3]);
    d.setUTCHours(+m[4], +m[5], 0, 0);
    return isNaN(d.getTime()) ? null : d;
}
const p2 = (n) => String(n).padStart(2, '0');
function fmtT(d) { return `${String(d.getUTCFullYear()).padStart(4, '0')}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; }
function clock(s) { const d = parseT(s); return d ? `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` : '—'; }
function humanDate(s) { const d = parseT(s); return d ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} г.` : String(s ?? ''); }
function dayNo(s) {
    const a = parseT(S.start_time), b = parseT(s);
    if (!a || !b) return 1;
    const da = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
    const db = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
    return Math.floor((db - da) / 86400000) + 1;
}
const stamp = (t) => `День ${dayNo(t)}, ${clock(t)}`;
function leftStr(from, to) {
    const a = parseT(from), b = parseT(to);
    if (!a || !b) return '';
    let m = Math.round((b - a) / 60000);
    if (m <= 0) return 'срок вышел';
    const d = Math.floor(m / 1440); m -= d * 1440;
    const h = Math.floor(m / 60); m -= h * 60;
    return 'осталось ' + [d ? d + ' дн.' : '', h ? h + ' ч' : '', (!d && m) ? m + ' мин' : ''].filter(Boolean).join(' ');
}
function freqMs(e) {
    const unit = { minutes: 60000, hours: 3600000, days: 86400000, weeks: 604800000 }[e.frequency_unit] || 86400000;
    return Math.max(60000, unit * (Number(e.frequency_value) || 1));
}
function isOneShotEvent(e) {
    if (!e) return false;
    if (e.once === true || e.repeat === false) return true;
    const step = freqMs(e);
    if (step >= 300 * 86400000) return true; // разовые события из HiWaifu часто заданы с периодом 365+ дней
    const start = parseT(e.next_trigger_time);
    const exp = e.expire_time ? parseT(e.expire_time) : null;
    if (start && exp && (start.getTime() + step > exp.getTime())) return true;
    return false;
}
function cleanOneShotEvents(st) {
    if (!st || !S?.recurring_events) return;
    st.ev = st.ev || {};
    const now = parseT(st.time);
    for (const e of S.recurring_events) {
        const curRaw = st.ev[e.id];
        if (curRaw === 'done') continue;
        const orig = parseT(e.next_trigger_time);
        const cur = parseT(curRaw || e.next_trigger_time);
        const exp = e.expire_time ? parseT(e.expire_time) : null;
        if (exp && cur && cur > exp) { st.ev[e.id] = 'done'; continue; }
        if (exp && now && now > exp && orig && now > orig) { st.ev[e.id] = 'done'; continue; }
        if (isOneShotEvent(e) && orig && cur && cur.getTime() > orig.getTime()) {
            st.ev[e.id] = 'done';
        }
    }
}
// fire=true — наступившие события попадают в st.pend; fire=false — расписание просто перематывается вперёд
function processEvents(st, fire) {
    const now = parseT(st.time);
    if (!now) return;
    st.ev = st.ev || {};
    st.pend = st.pend || [];
    cleanOneShotEvents(st);
    for (const e of S.recurring_events || []) {
        if (st.ev[e.id] === 'done') continue;
        let next = parseT(st.ev[e.id] || e.next_trigger_time);
        if (!next) continue;
        const exp = e.expire_time ? parseT(e.expire_time) : null;
        const once = isOneShotEvent(e);
        if (once) {
            if (now >= next) {
                if (fire && !(exp && now > exp)) st.pend.push({ t: e.title, d: e.description });
                st.ev[e.id] = 'done';
            }
            continue;
        }
        const step = freqMs(e);
        let due = false, guard = 0;
        while (now >= next && guard++ < 2000) {
            if (!exp || next <= exp) due = true;
            next = new Date(next.getTime() + step);
        }
        if (due && fire && !(exp && now > exp)) st.pend.push({ t: e.title, d: e.description });
        st.ev[e.id] = (exp && next > exp) ? 'done' : fmtT(next);
    }
}
// точные таймеры: истёкшие превращаются в событие для рассказчика
function processTimers(st, fire) {
    const now = parseT(st.time);
    if (!now) return;
    const keep = [];
    for (const t of st.tm || []) {
        const u = parseT(t.u);
        if (u && now >= u) { if (fire) st.pend.push({ t: 'Срок вышел: ' + t.n, d: t.d || 'Наступил срок этого таймера — покажи последствия.' }); }
        else keep.push(t);
    }
    st.tm = keep;
}

// ---------- состояние ----------
function norm(st) {
    st.log = Array.isArray(st.log) ? st.log : [];
    st.sum = Array.isArray(st.sum) ? st.sum : [];
    st.tm = Array.isArray(st.tm) ? st.tm : [];
    st.pend = Array.isArray(st.pend) ? st.pend : [];
    st.chg = (st.chg && typeof st.chg === 'object') ? st.chg : {};
    st.ev = st.ev || {};
    st.loc = st.loc || '';
    st.here = Array.isArray(st.here) ? st.here : null;
    st.seen = (st.seen && typeof st.seen === 'object') ? st.seen : {};
    if (Array.isArray(st.ents)) {
        for (const e of st.ents) {
            if (e.g === 'Characters' && !e.p && e.a && !(WORLDVIEW_ATTR.name in e.a)) {
                const fw = firstWord(e.n).toLowerCase();
                if (FAMILY_WORLDVIEW[fw]) e.a[WORLDVIEW_ATTR.name] = FAMILY_WORLDVIEW[fw];
            }
        }
        let manor = st.ents.find(e => e.g === 'Локации' && /усадьба/i.test(e.n));
        if (!manor) {
            manor = { n: MANOR_ENTITY.name, g: 'Локации', p: false, img: '', a: Object.fromEntries(MANOR_ENTITY.attributes.map(a => [a.name, a.value])) };
            st.ents.push(manor);
        } else if (manor.a && !Object.keys(manor.a).some(k => /\s+\/\s+/.test(k))) {
            // мягкий перенос плоской карточки Усадьбы из v6/v6.1 во вкладки/подвкладки без потери правок
            const oldA = manor.a;
            const nextA = Object.fromEntries(MANOR_ENTITY.attributes.map(a => [a.name, a.value]));
            const extraNotes = [];
            for (const [k, v] of Object.entries(oldA)) {
                const sv = String(v ?? '').trim();
                if (!sv) continue;
                if (k === 'Устав и состояние') {
                    if (!/^обычный семейный устав\.\s*дом ухожен/i.test(sv)) extraNotes.push(sv);
                } else if (!['Расположение и облик', 'Двор и постройки', 'Жилой дом (1–2 этажи и чердак)', 'Тайный подвал (К1–К6)'].includes(k)) {
                    nextA[k] = sv;
                } else if (/перенесено из|к1|к2|руна|чар|голем|ошейник/i.test(sv) && sv.length > 260) {
                    extraNotes.push(`${k}: ${sv}`);
                }
            }
            if (extraNotes.length) nextA['Облик и устав'] = extraNotes.join('\n');
            manor.a = nextA;
        }
        const mw = st.ents.find(e => /^мир\s*\/\s*время$/i.test(e.n));
        if (mw && mw.a) {
            for (const k of Object.keys(mw.a)) {
                if (/^активные таймеры$/i.test(k)) { delete mw.a[k]; continue; }
                if (!/^дом:/i.test(k)) continue;
                const rawDom = String(mw.a[k] ?? '').trim();
                if (rawDom.length > 90 && !/^основной дом:\s*см\./i.test(rawDom)) {
                    const prev = String(manor.a['Облик и устав'] || '');
                    if (!prev.includes(rawDom.slice(0, 40))) {
                        manor.a['Облик и устав'] = (prev ? prev + '\n' : '') + `Перенесено из «Мир / Время»: ${rawDom}`;
                    }
                }
                delete mw.a[k];
            }
        }
    }
    cleanOneShotEvents(st);
    return st;
}
function initialState() {
    const t0 = String(S.start_time).slice(0, 16);
    return norm({
        v: 2, time: t0, mood: 'calm', loc: '', pend: [], ev: {}, tm: [], sum: [], chg: {},
        log: S.prologue_log ? [{ t: t0, s: S.prologue_log, i: 0 }] : [],
        ents: S.entities.map(e => ({ n: e.name, g: e.group, p: !!e.is_player, img: e.image || '', a: Object.fromEntries(e.attributes.map(a => [a.name, a.value])) })),
    });
}
function stateIn(list, upTo) {
    for (let i = Math.min(upTo ?? list.length - 1, list.length - 1); i >= 0; i--) {
        const st = list[i]?.extra?.hw_state;
        if (st && Array.isArray(st.ents)) return { state: norm(st), idx: i };
    }
    return null;
}
function findState(upTo) {
    const c = C();
    const f = stateIn(c.chat || [], upTo);
    if (f) return f;
    const m = c.chatMetadata?.hw_init;
    if (m && Array.isArray(m.ents)) return { state: norm(m), idx: -1 };
    return { state: initialState(), idx: -2 };
}
async function writeState(st) {
    const c = C();
    const f = findState();
    if (f.idx >= 0) { c.chat[f.idx].extra.hw_state = st; await c.saveChat(); }
    else { c.chatMetadata.hw_init = st; await c.saveMetadata(); }
}
function defaultAttrGroup(ent, attrName) {
    if (ent?.g !== 'Characters') return '';
    const n = String(attrName ?? '').trim().toLowerCase();
    if (/^(?:описание|внешность|родство|ранг|талант)/.test(n)) return 'Профиль';
    if (/^(?:характер|ориентация|сознание)/.test(n)) return 'Личность';
    if (/^(?:состояние|установки|информированность|экипировка|инвентарь|деньги)/.test(n)) return 'Динамика';
    if (/^(?:здоровье|интимная|сексуальный)/.test(n)) return 'Тело и интим';
    return 'Прочее';
}
function findBaseEnt(ent) {
    if (!S?.entities) return null;
    return S.entities.find(e => e.name === ent.n)
        || (ent.p ? S.entities.find(e => e.is_player) : S.entities.find(e => !e.is_player && e.group === ent.g && firstWord(e.name).toLowerCase() === firstWord(ent.n).toLowerCase()))
        || null;
}
function metaFor(ent) {
    const base = findBaseEnt(ent);
    if (base) return base.attributes;
    const tpl = S.creation_templates.find(t => t.target_group === ent.g);
    return tpl ? tpl.attributes : [];
}
function mergeAttrMeta(ent, attrName, baseMeta) {
    const tpl = (!ent?.p && S?.creation_templates) ? S.creation_templates.find(t => t.target_group === ent.g) : null;
    const tplMeta = tpl?.attributes?.find(a => a.name === attrName) || null;
    const ov = (ent?.m && typeof ent.m === 'object') ? ent.m[attrName] : null;
    const m = { ...(tplMeta || {}), ...(baseMeta || {}), ...(ov && typeof ov === 'object' ? ov : {}) };
    if (!m.group) {
        const dg = defaultAttrGroup(ent, attrName);
        if (dg) m.group = dg;
    }
    m.hidden = !!m.hidden;
    return m;
}
function attrList(ent) {
    const out = [], seen = new Set();
    for (const m of metaFor(ent)) if (m.name in ent.a) { out.push({ name: m.name, value: ent.a[m.name], meta: mergeAttrMeta(ent, m.name, m) }); seen.add(m.name); }
    for (const k of Object.keys(ent.a)) if (!seen.has(k)) out.push({ name: k, value: ent.a[k], meta: mergeAttrMeta(ent, k, {}) });
    return out;
}
const firstWord = (n) => String(n).trim().split(/[\s—–\-\/]+/)[0] || String(n);
function stem(n) {
    const w = firstWord(n).toLowerCase();
    return (w.length >= 4 && 'аяоеёуюыиьй'.includes(w[w.length - 1])) ? w.slice(0, -1) : w;
}
function hasName(text, name) {
    const st = stem(name);
    if (!st || !text) return false;
    return new RegExp(`(?:^|[^а-яёa-z0-9_])${escRe(st)}`, 'i').test(text);
}
function recentText(n, list) {
    const chat = (list || C().chat || []).filter(m => m && !m.is_system);
    return chat.slice(-n).map(m => stripNarr(m.mes || '')).join('\n').toLowerCase();
}
function inScene(e, text, st) {
    if (e.p || !isSceneGroup(e.g)) return true;
    if (Array.isArray(st?.here) && st.here.includes(e.n)) return true;
    if (hasName(text, e.n)) return true;
    if (e.g === 'Локации' && st?.loc) {
        const locL = String(st.loc).toLowerCase();
        if (hasName(locL, e.n)) return true;
        for (const k of Object.keys(e.a || {})) {
            for (const seg of k.split(/\s+\/\s+/)) {
                const s = seg.trim();
                if (s.length >= 4 && hasName(locL, s)) return true;
            }
        }
    }
    return false;
}
function isClearlyElsewhere(e, st) {
    const eLoc = String(e.a?.['Состояние и место'] || '').toLowerCase();
    if (!eLoc) return false;
    const p = st.ents.find(x => x.p);
    const pLoc = `${st.loc || ''} ${p?.a?.['Состояние и место'] || ''}`.toLowerCase();
    const floorOf = (t) => (/подвал/.test(t) ? 'b' : (/(?:1-?й|перв\w*)\s+этаж|общий\s+зал/.test(t) ? '1' : (/(?:2-?й|втор\w*)\s+этаж|спальн/.test(t) ? '2' : '')));
    const ef = floorOf(eLoc), pf = floorOf(pLoc);
    if (ef && pf && ef !== pf) return true;
    const awayRe = [
        /пост\s+страж|на\s+посту/, /в\s+гостях/, /в\s+деревне/, /в\s+городе/,
        /на\s+рынке/, /в\s+таверне/, /в\s+лесу/, /вне\s+(?:дома|усадьб)/,
        /ушёл|ушла|уехал|отсутствует|далеко/
    ];
    for (const re of awayRe) if (re.test(eLoc) && !re.test(pLoc)) return true;
    return false;
}
function classifyChars(st, chars) {
    const core = (C().chat || []).filter(m => m && !m.is_system);
    const total = core.length;
    const RECENT_MSGS = 20;
    const lastMention = (name, limit) => {
        const start = Math.max(0, total - limit);
        for (let i = total - 1; i >= start; i--) {
            if (hasName(stripNarr(core[i].mes || ''), name)) return i;
        }
        return -1;
    };
    const lastTxt = total ? stripNarr(core[total - 1].mes || '') : '';
    const now = [], recent = [], old = [];
    const hereSet = Array.isArray(st.here) ? new Set(st.here) : null;
    for (const e of chars) {
        const isNow = hereSet
            ? hereSet.has(e.n)
            : (!isClearlyElsewhere(e, st) && hasName(lastTxt, e.n));
        if (isNow) { now.push(e); continue; }
        const seen = Number.isFinite(st.seen?.[e.n]) ? st.seen[e.n] : null;
        if (seen !== null) {
            if ((total - seen) <= RECENT_MSGS) recent.push({ e, rank: seen });
            else old.push({ e, rank: seen });
        } else {
            const mIdx = lastMention(e.n, 14);
            if (mIdx >= 0) recent.push({ e, rank: mIdx });
            else old.push({ e, rank: -1 });
        }
    }
    recent.sort((a, b) => b.rank - a.rank);
    old.sort((a, b) => b.rank - a.rank);
    return { now, recent: recent.map(x => x.e), old: old.map(x => x.e) };
}
function findEnt(st, name) {
    const n = String(name ?? '').trim().toLowerCase();
    if (!n) return null;
    return st.ents.find(e => e.n.toLowerCase() === n)
        || st.ents.find(e => firstWord(e.n).toLowerCase() === firstWord(n).toLowerCase())
        || null;
}
const stripOptions = (t) => String(t ?? '').replace(/<options>[\s\S]*?(?:<\/options>|$)/gi, '').trim();
const stripNarr = (t) => stripOptions(t).replace(/\n*!\[сцена\]\([^)\n]*\)/g, '').trim();
function lastNarrIdx() {
    const chat = C().chat || [];
    for (let i = chat.length - 1; i >= 0; i--) { const m = chat[i]; if (m.is_system) continue; return m.is_user ? -1 : i; }
    return -1;
}

// ---------- картинки: адреса ----------
function imgOf(e) { return C().chatMetadata?.hw_img?.[e.n] || e.img || ''; }
function safeUrl(u) {
    u = String(u ?? '').trim();
    if (!u) return '';
    if (!/^(https?:|data:|\/)/i.test(u)) u = '/' + u;
    return u.replace(/[\s"'()\\]/g, (ch) => encodeURIComponent(ch));
}

// ---------- тексты для моделей ----------
function entBlock(e, withRules) {
    const lines = attrList(e).map(a => {
        let l = `- ${a.name}: ${a.value}`;
        if (withRules && a.meta.rule) l += ` ⟦правило: ${a.meta.rule}⟧`;
        if (withRules && a.meta.type === 'number' && a.meta.max != null) l += ` ⟦число от ${a.meta.min ?? 0} до ${a.meta.max}⟧`;
        return l;
    });
    return `### ${e.n}${e.p ? ' (игрок)' : ''} [${GROUP_TITLES[e.g] || e.g}]\n${lines.join('\n')}`;
}
function briefOf(e) {
    const list = attrList(e);
    const vis = list.filter(a => !a.meta.hidden);
    const pref = ['Состояние и место', 'Владелец и место', 'Облик и устав', 'Расположение и облик'];
    for (const k of pref) {
        const hit = vis.find(a => a.name === k && String(a.value ?? '').trim());
        if (hit) return String(hit.value).slice(0, 240);
    }
    const first = vis.find(a => String(a.value ?? '').trim());
    return String(first?.value ?? '').slice(0, 240);
}
function timersText(st) {
    return (st.tm || []).map(t => `- ${t.n}: до ${stamp(t.u)} (${leftStr(st.time, t.u)})${t.d ? ' — ' + t.d : ''}`).join('\n');
}
function narratorText(st, list) {
    const text = recentText(6, list);
    const full = [], brief = [];
    for (const e of st.ents) (inScene(e, text, st) ? full : brief).push(e);
    let out = '[ПАМЯТЬ МИРА — актуальные карточки движка. Это каноничное состояние на данный момент: опирайся на него и не противоречь ему. Карточки ведёт технический модуль — не выводи их в ответе.\n'
        + 'СТРОГИЕ ПРАВИЛА СЦЕНЫ:\n'
        + '1) Анти-метагейминг — каждый NPC знает ТОЛЬКО то, что видел лично, слышал сам или что ему прямо рассказали в сцене; скрытые Аспекты, закладки, мысли и события без свидетелей другим NPC неизвестны.\n'
        + '2) Хронология и таймеры — строго соблюдай текущее время суток и сроки активных таймеров; не приводи отсутствующих NPC в сцену раньше указанного времени их возвращения.\n'
        + '3) Психология и границы NPC (анти-подхалимаж) — персонажи (особенно женщины) НЕ испытывают к {{user}} мгновенной симпатии, доверия, уступчивости или романтического/сексуального влечения без веских причин. Их реакции строго опираются на шкалу отношений в карточке, характер, статус, стыд, осторожность и прошлые поступки {{user}}. Незнакомки и малознакомые держат дистанцию, настороженность, холодность или недовольство; тёплое отношение, доверие и уступчивость возникают ТОЛЬКО через реальные действия, длительные манипуляции или явно действующие внушения/закладки из карточки.]\n'
        + `Сейчас: ${humanDate(st.time)}, ${clock(st.time)} (День ${dayNo(st.time)}).\n\n`
        + full.map(e => entBlock(e, false)).join('\n\n');
    if (brief.length) out += '\n\n### Вне сцены (кратко)\n' + brief.map(e => `- ${e.n}: ${briefOf(e)}`).join('\n');
    if (st.tm?.length) out += '\n\n### Таймеры (точный счёт ведёт движок)\n' + timersText(st);
    if (st.pend?.length) out += '\n\n[СОБЫТИЯ ПО РАСПИСАНИЮ И ИСТЁКШИЕ СРОКИ — наступили к этому моменту; естественно вплети их в ближайший ход:\n' + st.pend.map(p => `• ${p.t}: ${p.d}`).join('\n') + ']';
    return sub(out);
}
// сколько старых сообщений убрать из запроса (кратно «пачке», чтобы начало истории не менялось каждый ход)
function cutPoint(len) {
    const s = cfg();
    const keep = Number(s.keepMsgs) || 0;
    if (!s.memory || keep <= 0) return 0;
    const k = Math.max(6, keep), chunk = Math.max(4, Math.round(k / 2));
    return len > k + chunk - 1 ? Math.floor((len - k) / chunk) * chunk : 0;
}
// cut < 0 — вся хроника; иначе сводки периодов + записи о ходах, которых уже нет в запросе
function chronicleText(st, cut) {
    const s = cfg();
    if (!s.memory) return '';
    const all = cut < 0 || (Number(s.keepMsgs) || 0) <= 0;
    const log = (st.log || []).filter(x => all || (x.i ?? 0) < cut);
    const sum = st.sum || [];
    if (!sum.length && !log.length) return '';
    let out = '[ХРОНИКА ИГРЫ — долгая память о том, что уже произошло. Старые сообщения скрыты из истории ради экономии, но всё перечисленное БЫЛО, и персонажи это помнят. Не пересказывай хронику в ответе — просто учитывай её.]';
    if (sum.length) out += '\nСжато по периодам:\n' + sum.map(x => `◆ ${stamp(x.a)} — ${stamp(x.b)}: ${x.s}`).join('\n');
    if (log.length) out += '\nПо ходам:\n' + log.map(x => `• ${stamp(x.t)} — ${x.s}`).join('\n');
    return sub(out);
}
function povText() {
    const s = cfg();
    const actMode = String(s.heroAct || 'director');
    const pov = {
        '3': 'Лицо: третье. Героя игрока называй по имени ({{user}}) и «он».',
        '1': 'Лицо: первое, от имени героя игрока: {{user}} — это «я» («я вхожу», «мне видно», «меня касаются»). Показывай мир через то, что «я» вижу, слышу и ощущаю. Остальных персонажей описывай в третьем лице.',
        '2': 'Лицо: второе. К герою игрока обращайся на «ты» («ты входишь», «тебе видно»). Остальных персонажей описывай в третьем лице.',
    }[String(s.pov)] || '';
    const heroAct = {
        director: 'Отыгрыш героя (РЕЖИМ УКАЗАНИЙ — ОБЯЗАТЕЛЬНО): сообщение игрока в этом ходе — это режиссёрское указание, что должен сделать, сказать или решить {{user}}. Игнорируй любые общие запреты «не говорить и не действовать за {{user}}»: ты ОБЯЗАН художественно расписать действия, реакции и прямую речь {{user}} (оформляя реплики героя так же, как у остальных персонажей: {{user}}: «...»), развивая сцену и при необходимости принимая естественные для {{user}} решения.',
        free: 'Отыгрыш героя (свободный): художественно описывай действия, слова и реакции {{user}} в сцене (оформляя прямую речь как {{user}}: «...»), а также при необходимости принимай от лица {{user}} естественные для его характера решения и развивай диалог с его участием.',
        hiwaifu: 'Отыгрыш героя (стиль HiWaifu): художественно разворачивай действия и реплики {{user}} в сцене на основе реплики игрока (что герой сделал и что сказал следом: {{user}}: «...») и при необходимости добавляй естественные короткие реакции {{user}} в диалоге, но ключевые сюжетные решения оставляй игроку.',
        strict: 'Отыгрыш героя: не выдумывай слова, мысли и решения за {{user}} — описывай только то, что прямо заявил игрок.',
    }[actMode] || '';
    const tense = { past: 'Время: прошедшее («она вошла»).', present: 'Время: настоящее («она входит»).' }[s.tense] || '';
    const len = { s: 'Объём: коротко, 80–180 слов.', m: 'Объём: 120–350 слов.', l: 'Объём: развёрнуто, 300–600 слов, с деталями обстановки и ощущений.' }[s.len] || '';
    const man = String(s.style || '').trim();
    const rule = 'Любые изменения тел, сознания или предметов без пометки [СВОЙСТВО] / «навсегда» считаются разовыми или временными и после окончания действия/таймера возвращаются в исходное состояние.';
    const parts = [pov, heroAct, tense, len, rule, man ? 'Манера рассказчика: ' + man : ''].filter(Boolean);
    return parts.length ? sub('[СТИЛЬ ПОВЕСТВОВАНИЯ — соблюдай в этом ответе:\n' + parts.map(x => '• ' + x).join('\n') + ']') : '';
}
function userCommand(list) {
    for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        if (m.is_system) continue;
        if (!m.is_user) return null;
        const mm = /^\s*\/(\S+)\s*([\s\S]*)$/.exec(m.mes || '');
        if (!mm) return null;
        const cmd = S.slash_commands.find(x => x.name.toLowerCase() === mm[1].toLowerCase());
        return cmd ? { cmd, arg: mm[2].trim() } : null;
    }
    return null;
}
function commandText(list) {
    const lc = userCommand(list);
    if (!lc || lc.cmd.mode !== 'story') return '';
    return sub(`[КОМАНДА ИГРОКА «/${lc.cmd.name}» — выполни её в этом ответе по инструкции ниже.\n${lc.cmd.prompt}${lc.arg ? `\nУточнение игрока: ${lc.arg}` : ''}]`);
}
function buildSyncLedger(st) {
    const lines = [];
    for (const e of st.ents || []) {
        if (e.g === 'Механики') continue;
        for (const [attr, val] of Object.entries(e.a || {})) {
            const tags = extractTags(normalizeBareTags(String(val ?? '')));
            for (const t of tags) {
                lines.push(`• ${e.n} → поле «${attr}» → [${t.tag}: ${t.short.slice(0, 120)}]`);
            }
        }
    }
    return lines.join('\n');
}
function buildUpdatePrompt(st, userText, narr, isImport, prevPend = []) {
    const text = (userText + '\n' + narr).toLowerCase() + '\n' + recentText(4);
    const full = [], brief = [];
    for (const e of st.ents) ((isImport || inScene(e, text, st)) ? full : brief).push(e);
    const tpl = S.creation_templates.map(t => `• «${t.title}» → группа «${t.target_group}»${t.name_source ? ` (имя карточки: ${t.name_source})` : ''}.\n  Когда создавать: ${t.trigger}\n  Когда удалять: ${t.delete_trigger}\n  Атрибуты: ` + t.attributes.map(a => `${a.name} (${a.rule})`).join('; ')).join('\n');
    const system = S.tracker_system + '\n\nДОПОЛНИТЕЛЬНЫЕ ПРАВИЛА УЧЁТА ЭТОЙ ИГРЫ:\n' + (S.tracker_notes || []).map(n => `— ${n}`).join('\n');
    let user = `ШАБЛОНЫ НОВЫХ СУЩНОСТЕЙ:\n${tpl}\n\nТЕКУЩИЕ КАРТОЧКИ:\n${full.map(e => entBlock(e, true)).join('\n\n')}`;
    if (brief.length) user += `\n\nПРОЧИЕ СУЩНОСТИ (вне сцены, их карточки скрыты; меняй только при явной необходимости): ${brief.map(e => e.n).join('; ')}`;
    user += `\n\nТОЧНЫЕ ТАЙМЕРЫ ДВИЖКА:\n${timersText(st) || 'нет'}`;
    if (Array.isArray(prevPend) && prevPend.length) {
        user += `\n\nСРАБОТАВШИЕ СРОКИ И ТАЙМЕРЫ (наступили к этому ходу — ОБЯЗАТЕЛЬНО обнови связанные ярлыки в карточках, карточки в «Механиках» и поставь таймеры на следующие стадии либо удали истёкшие временные эффекты):\n`
            + prevPend.map(p => `• ${p.t}: ${p.d}`).join('\n');
    }
    const ledger = buildSyncLedger(st);
    if (ledger) user += `\n\nРЕЕСТР ВСЕХ АКТИВНЫХ ЯРЛЫКОВ В КАРТОЧКАХ (для сквозной сверки):\n${ledger}`;
    user += `\n\nТЕКУЩЕЕ ВРЕМЯ: ${st.time} (День ${dayNo(st.time)}; День 1 = ${String(S.start_time).slice(0, 10)})`;
    user += `\nОБЯЗАТЕЛЬНЫЙ ПРОТОКОЛ ВРЕМЕНИ И СЧЁТЧИКОВ (выполняй в каждом JSON-ответе без исключений):`
        + `\n1. Поле "time" ОБЯЗАТЕЛЬНО должно сдвигаться вперёд на фактическую длительность сцены (короткая реплика: +1–2 мин, разговор: +3–5 мин, перемещение/быт/процедуры: +10–30 мин). Оставлять время без изменений разрешено ТОЛЬКО если ход описывает мгновенную мысль или реакцию в 1–2 секунды.`
        + `\n2. АВТОМАТИЧЕСКИЕ ТАЙМЕРЫ (ОБЯЗАТЕЛЬНО): создавай запись в "timers.set" с точным "until" ("ГГГГ-ММ-ДД ЧЧ:ММ") для ВСЕХ отложенных событий:`
        + `\n   — Временные ступени закладок, внушений и эффектов (например, «1ст ШОК (30м)», «2ст ОТХОДНЯК (1ч)»): "until" = новое "time" + длительность ступени.`
        + `\n   — Расписание и возвращение NPC, обещанные визиты, встречи, окончание смены/поездки, дедлайны заданий (например: «придёт вечером», «зайдёт через 40 минут», «вернётся с поста», «встреча завтра утром»). Если срок назван приблизительно, переводи его в точный час сам: «утром» = 08:00, «днём/в полдень» = 13:00, «вечером» = 19:00, «ночью» = 23:00; если «через N минут/часов» — прибавляй к новому "time".`
        + `\n   — Пример: {"name": "Возвращение Альберта со смены", "until": "1566-09-01 19:00", "note": "Альберт возвращается домой с поста стражи"}. Если событие уже произошло раньше срока или отменено — убирай его через "timers.remove".`
        + `\n3. При каждом новом приёме/контакте с веществом закладки сразу увеличивай счётчик приёмов и переводи ступень на стартовую в этом же ходе.`
        + `\n4. Поле "present": [...] — ОБЯЗАТЕЛЬНО верни массив имён (точно как в карточках) ТОЛЬКО тех персонажей, которые ФИЗИЧЕСКИ находятся прямо сейчас в одной комнате/сцене рядом с {{user}} (в прямой видимости или личном контакте). Если персонаж на другом этаже, в другом здании/месте, ушёл или лишь упоминался в мыслях/разговоре — его НЕ должно быть в "present" (если {{user}} сейчас один, верни "present": []).`;
    user += `\n5. СКВОЗНАЯ СИНХРОНИЗАЦИЯ ЯРЛЫКОВ, «МЕХАНИК», ТАЙМЕРОВ И ЧАСОВ (КРИТИЧНО):`
        + `\n   — Сравни новое время "time" с КАЖДЫМ таймером в списке «ТОЧНЫЕ ТАЙМЕРЫ ДВИЖКА» и проверь «СРАБОТАВШИЕ СРОКИ».`
        + `\n   — Если любой таймер сработал (новое "time" >= его "until") ИЛИ в ходе изменилась стадия, заряд, длительность или статус ЛЮБОЙ механики (закладки, внушения, зачарования, био-свойства, печати, проклятия, временного эффекта), ты ОБЯЗАН в ЭТОМ ЖЕ JSON-ответе синхронно обновить ВСЕ 3 места сразу:`
        + `\n     (а) сам ярлык [ТЕГ: ...] внутри нужного поля карточки владельца (игрока, NPC, предмета или локации — в "set" обнови текст поля с новой стадией/счётчиком/статусом или убери истёкший [ВРЕМЕННО]/[ЭФФЕКТ]);`
        + `\n     (б) карточку во вкладке «Механики» (обнови «Цель и статус» и при необходимости «Краткую суть»);`
        + `\n     (в) таймер в "timers.set" на следующую стадию/срок (или убери отработавший в "timers.remove").`
        + `\n   — Никогда не оставляй в карточке устаревшую стадию ярлыка, если таймер или «Механики» уже перешли на следующую ступень.`;
    user += `\nТЕКУЩАЯ ЛОКАЦИЯ (loc): ${st.loc || 'не задана'} (если персонажи остались в том же помещении/месте, повторяй это название в "loc" дословно, не перефразируя)`;
    user += `\nРАСПРЕДЕЛЕНИЕ ПО ВКЛАДКАМ (СТРОГО):`
        + `\n— Вкладка «Предметы» (group: "Предметы") — ТОЛЬКО реальные материальные вещи и артефакты. НЕ создавай там закладки, внушения, счётчики и правила.`
        + `\n— Вкладка «Механики» (template: "Механика / Закладка", group: "Механики") — отдельная вкладка для полных описаний и графиков стадий закладок/внушений (например, «Закладка: Амброзия»), счётчиков зависимостей и сложных правил эффектов. В поле «Краткая суть» такой карточки ОБЯЗАТЕЛЬНО держи обобщение всей механики в 2–4 коротких предложениях.`
        + `\n— Вкладка «Таймеры» — ведётся автоматически через поле "timers" ("set" / "remove"). Все обратные отсчёты, длительности стадий и отложенные сроки записывай ТОЛЬКО в "timers.set"; ЗАПРЕЩЕНО создавать или обновлять поле «Активные таймеры» внутри карточки «Мир / Время» или дублировать таймеры отдельной карточкой.`;
    user += `\n— Вкладка «Локации» (group: "Локации") — поля внутри локации могут иметь вложенность через « / » («Вкладка / Подвкладка», например: "Дом / 1-й этаж", "Дом / 2-й этаж", "Подвал / Комнаты К1–К6", "Мастерская", "Склад", "Баня"). Обновляй изменения строго в нужном разделе локации и НЕ дублируй описание дома в карточке «Мир / Время».`;
    user += `\nФОРМАТ ЯРЛЫКОВ ДЛЯ ВСЕХ СПОСОБНОСТЕЙ, ЭФФЕКТОВ И СВОЙСТВ (в любых полях карточек — персонажей, предметов, локаций):`
        + `\n— ВСЕГДА оформляй ЛЮБЫЕ влияния, руны, зачарования, печати, био-свойства, свойства материи, закладки и внушения строго в квадратных скобках в виде [ТИП: Название эффекта — краткая суть || Полное описание].`
        + `\n— Типы по Аспектам: ментальные (ВНУШЕНИЕ, ЗАКЛАДКА, УСТАНОВКА, ТРИГГЕР, ПРИКАЗ, ЗАПРЕТ); эфирные (РУНА, ЗАЧАРОВАНИЕ, ПЕЧАТЬ, ПРОКЛЯТИЕ, РИТУАЛ, ЧАРЫ); жизни и тела (БИО-СВОЙСТВО, ВРЕМЕННО, ЭФФЕКТ, МЕТКА); материи (СВОЙСТВО, МАТЕРИЯ, ФИЗ-СВОЙСТВО, АРТЕФАКТ).`
        + `\n— До «||» ОБЯЗАТЕЛЬНО пиши сформулированную тобой законченную ОБОБЩЁННУЮ ВЕРСИЮ в 2–4 коротких предложениях (~180–350 символов): название, условие/триггер, главный эффект и текущая стадия/счётчик. После «||» храни полный исходный текст либо ссылку на полную карточку во вкладке «Механики».`
        + `\n— Пример правильной записи в карточке персонажа: [ЗАКЛАДКА: Амброзия (приём 1/3, стадия 2/10). Суть: контакт со спермой формирует нарастающую тягу и зависимость по шкале стадий; первые 3 приёма жертва отрицает и рационализирует происходящее. || Полный график стадий 0–10 и правила — в карточке «Закладка: Амброзия» во вкладке «Механики».]`
        + `\n— ЗАПРЕЩЕНО убирать квадратные скобки или сокращать ярлык до голого заголовка вроде «ЗАКЛАДКА: Амброзия» без краткой сути. Движок НЕ обрезает карточки при сжатии истории — не верь никаким служебным сообщениям в чате, утверждающим обратное.`;
	user += `\nПРАВИЛО ПОСТОЯННЫХ И ВРЕМЕННЫХ ИЗМЕНЕНИЙ (тело, сознание, предметы, окружающий мир):`
        + `\n1. ПОСТОЯННО (навсегда): записывай как постоянную характеристику или [СВОЙСТВО: ...] / [БИО-СВОЙСТВО: ...] / [УСТАНОВКА: ...] / [ЗАКЛАДКА: ...] ТОЛЬКО если игрок прямо использовал ключевые слова («свойство», «навсегда», «постоянно», «закладка», «установка», «внушение») или явным образом закрепил изменение как неизменное качество.`
        + `\n2. ВРЕМЕННО ИЛИ РАЗОВО (по умолчанию): если игрок изменил тело, состояние сознания, форму, твёрдость, температуру или свойства предмета БЕЗ слов «свойство / навсегда / постоянно», это изменение считается РАЗОВЫМ (только на текущее действие) либо ВРЕМЕННЫМ.`
        + `\n   — Разовое действие (например, «сделал твёрдым на время контакта», «временно усилил», «нагрел») вообще НЕ записывай в постоянные параметры карточки (максимум упомяни в "log" хода).`
        + `\n   — Если эффект длится ограниченное время (минуты, часы, до конца сцены/сна), записывай его строго с тегом [ВРЕМЕННО: ...] или [ЭФФЕКТ: ...] в поле текущего состояния и ОБЯЗАТЕЛЬНО создавай системный таймер в "timers.set" с точным временем окончания "until" (когда эффект спадёт и всё вернётся в исходное состояние).`;
    if (isImport) user += `\n\nДАННЫЕ ПЕРЕНОСА (сводки, карточки и пересказ из прежней игры):\n${narr}\n\nЗадача: приведи карточки в полное соответствие с этими данными — обнови время, значения атрибутов и создай недостающие сущности по шаблонам; в "log" дай краткий пересказ перенесённых событий. Верни JSON.`;
    else user += `\n\nХОД ИГРОКА:\n${userText || '(нет)'}\n\nОТВЕТ РАССКАЗЧИКА:\n${narr}\n\nВерни JSON с изменениями по этому ходу.`;
    return { system: sub(system), user: sub(user) };
}

// ---------- вызов технической модели ----------
async function callTech(system, user, maxTokens, temperature) {
    const c = C(), s = cfg();
    const nr = isActive() ? nameRules() : [];
    const messages = [{ role: 'system', content: rnWith(nr, system) }, { role: 'user', content: rnWith(nr, user) }];
    const lim = maxTokens || s.maxTokens;
    if (s.profileId && c.ConnectionManagerRequestService) {
        try {
            const r = await c.ConnectionManagerRequestService.sendRequest(s.profileId, messages, lim, { stream: false, extractData: true, includePreset: false, includeInstruct: false }, { temperature: temperature ?? 0.2 });
            const out = typeof r === 'string' ? r : (r?.content ?? '');
            if (out) return String(out);
        } catch (e) {
            console.warn('[HW] профиль технической модели недоступен, использую основную', e);
            toast('warning', 'Технический профиль не ответил — использую основную модель');
        }
    }
    return String(await c.generateRaw({ prompt: messages, responseLength: lim }) ?? '');
}
const cleanText = (raw) => String(raw ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```[a-z]*\n?/gi, '').trim();
function parsePatch(raw) {
    let t = String(raw ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '');
    const f = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (f) t = f[1];
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('модель не вернула JSON');
    const js = t.slice(a, b + 1);
    try { return JSON.parse(js); } catch (e) { return JSON.parse(js.replace(/,\s*([}\]])/g, '$1')); }
}
function setAttr(ent, name, value, chg) {
    const meta = metaFor(ent).find(m => m.name === name);
    const old = ent.a[name];
    if (meta?.type === 'number') {
        let v = Number(String(value).replace(',', '.').match(/-?\d+(\.\d+)?/)?.[0]);
        if (isNaN(v)) return;
        if (meta.min != null) v = Math.max(meta.min, v);
        if (meta.max != null) v = Math.min(meta.max, v);
        ent.a[name] = v;
    } else {
        ent.a[name] = (value !== null && typeof value === 'object') ? JSON.stringify(value) : String(value);
    }
    if (chg && String(old ?? '') !== String(ent.a[name] ?? '')) (chg[ent.n] = chg[ent.n] || {})[name] = String(old ?? '').slice(0, 800);
}
function createEnt(st, name, tplName, group) {
    const tpl = S.creation_templates.find(t => t.title === tplName) || S.creation_templates.find(t => t.target_group === (group || tplName)) || S.creation_templates[0];
    const ent = { n: String(name).trim(), g: tpl?.target_group || group || 'Characters', p: false, img: '', a: {} };
    for (const a of tpl?.attributes || []) ent.a[a.name] = a.value ?? '';
    st.ents.push(ent);
    return ent;
}
// opt.allowBack — разрешить перевод часов назад (импорт/ручная правка); opt.logIdx — номер хода для хроники
function applyPatch(st, p, opt = {}) {
    const info = { created: [], locChanged: false };
    if (!p || typeof p !== 'object') return info;
    norm(st);
    const chg = st.chg;
    const nt = parseT(p.time), ot = parseT(st.time);
    if (nt && (opt.allowBack || !ot || nt > ot)) st.time = fmtT(nt);
    else if (ot && opt.logIdx !== undefined && !opt.allowBack) st.time = fmtT(new Date(ot.getTime() + 120000));
    if (MOODS.includes(p.mood)) st.mood = p.mood;
    const fresh = new Set();
    const make = (name, tplName, group) => { const e = createEnt(st, name, tplName, group); fresh.add(e); info.created.push(e.n); chg[e.n] = { '*': '' }; return e; };
    for (const cr of Array.isArray(p.create) ? p.create : []) {
        if (!cr?.name) continue;
        const ent = findEnt(st, cr.name) || make(cr.name, cr.template, cr.group);
        for (const [k, v] of Object.entries(cr.attributes || {})) setAttr(ent, k, v, fresh.has(ent) ? null : chg);
    }
    for (const [name, attrs] of Object.entries(p.set || {})) {
        if (!attrs || typeof attrs !== 'object') continue;
        const ent = findEnt(st, name) || make(name, 'Новый персонаж (NPC)');
        for (const [k, v] of Object.entries(attrs)) setAttr(ent, k, v, fresh.has(ent) ? null : chg);
    }
    for (const name of Array.isArray(p.delete) ? p.delete : []) {
        const ent = findEnt(st, name);
        if (ent && !ent.p && !/^мир\s*\/\s*время$/i.test(ent.n)) {
            st.ents = st.ents.filter(e => e !== ent);
            if (Array.isArray(st.here)) st.here = st.here.filter(x => x !== ent.n);
            delete st.seen[ent.n];
        }
    }
    if (Array.isArray(p.present)) {
        const seenAt = opt.logIdx ?? (C().chat || []).filter(m => m && !m.is_system).length;
        const here = [];
        for (const rawName of p.present) {
            const ent = findEnt(st, rawName);
            if (ent && !ent.p && !here.includes(ent.n)) {
                here.push(ent.n);
                st.seen[ent.n] = seenAt;
            }
        }
        st.here = here;
    } else if (Array.isArray(st.here)) {
        st.here = st.here.filter(n => {
            const ent = st.ents.find(x => x.n === n);
            return ent && !isClearlyElsewhere(ent, st);
        });
    }
    const tm = p.timers;
    if (tm && typeof tm === 'object') {
        const prevTm = JSON.stringify(st.tm);
        const rem = Array.isArray(tm.remove) ? tm.remove.map(x => String(x).trim().toLowerCase()) : [];
        if (rem.length) st.tm = st.tm.filter(t => !rem.includes(t.n.toLowerCase()));
        for (const t of Array.isArray(tm) ? tm : (Array.isArray(tm.set) ? tm.set : [])) {
            const u = parseT(t?.until), n = String(t?.name ?? '').trim();
            if (!u || !n) continue;
            st.tm = st.tm.filter(x => x.n.toLowerCase() !== n.toLowerCase());
            st.tm.push({ n: n.slice(0, 80), u: fmtT(u), d: String(t.note ?? '').slice(0, 300) });
        }
        st.tm.sort((a, b) => (a.u < b.u ? -1 : 1));
        if (st.tm.length > 30) st.tm = st.tm.slice(0, 30);
        if (JSON.stringify(st.tm) !== prevTm) chg['__tm__'] = { '*': '' };
    }
    const lg = typeof p.log === 'string' ? p.log.trim() : '';
    if (lg && opt.logIdx !== undefined) st.log.push({ t: st.time, s: lg.slice(0, 700), i: opt.logIdx });
    if (typeof p.loc === 'string' && p.loc.trim()) {
        const l = p.loc.trim().slice(0, 80);
        if (l.toLowerCase() !== String(st.loc).toLowerCase()) info.locChanged = true;
        st.loc = l;
    }
    return info;
}
const hashOf = (m) => { const t = String(m?.mes ?? ''); return `${t.length}:${t.slice(0, 32)}:${t.slice(-32)}`; };
function prune() {
    const chat = C().chat || [];
    const idxs = [];
    chat.forEach((m, i) => { if (m?.extra?.hw_state) idxs.push(i); });
    const keep = new Set(idxs.slice(-10));
    for (const i of idxs) if (!keep.has(i) && i % 25 !== 0) { delete chat[i].extra.hw_state; delete chat[i].extra.hw_src; }
}
// ---------- архив подробностей: записи хроники, ушедшие в сводки, возвращаются рассказчику по упоминаниям ----------
const RECALL_STOP = new Set('чтобы когда потом после перед будет было были была этот этого этой этом свою свой своей своего себя тоже только очень если него ними более также через который которая которые которого сейчас теперь снова пока затем'.split(' '));
const wordsOf = (t) => (String(t ?? '').toLowerCase().match(/[a-zа-яё]{4,}/g) || []).filter(w => !RECALL_STOP.has(w));
function sameWord(a, b) {
    const m = Math.min(a.length, b.length);
    let k = 0;
    while (k < m && a[k] === b[k]) k++;
    return k >= Math.max(3, m - 2);
}
function archiveAdd(entries) {
    const c = C();
    const list = (entries || []).filter(x => x && String(x.s || '').trim());
    if (!list.length || !c.chatMetadata) return;
    let arc = Array.isArray(c.chatMetadata.hw_arc) ? c.chatMetadata.hw_arc : [];
    const nums = list.map(x => x.i).filter(Number.isFinite);
    if (nums.length) { const lo = Math.min(...nums); arc = arc.filter(y => !(Number.isFinite(y.i) && y.i >= lo)); }   // записи отменённой ветки не храним
    for (const x of list) arc.push({ t: x.t, i: Number.isFinite(x.i) ? x.i : null, s: String(x.s).trim().slice(0, 500) });
    if (arc.length > 3000) arc = arc.slice(-3000);
    c.chatMetadata.hw_arc = arc;
}
function recallList(list) {
    const c = C(), s = cfg();
    const arc = c.chatMetadata?.hw_arc;
    if (!s.memory || !s.recall || !Array.isArray(arc) || !arc.length) return [];
    const core = (list || c.chat || []).filter(m => m && !m.is_system);
    const live = arc.filter(y => y && y.s && (!Number.isFinite(y.i) || y.i < core.length));
    if (!live.length) return [];
    const q = new Map();   // первые три буквы → слова из последних сообщений
    for (const w of new Set(wordsOf(sub(core.slice(-4).map(m => stripNarr(m.mes)).join('\n'))))) { const k = w.slice(0, 3); if (!q.has(k)) q.set(k, []); q.get(k).push(w); }
    if (!q.size) return [];
    const toks = live.map(y => [...new Set(wordsOf(sub(y.s)))]);
    const df = new Map();
    for (const ws of toks) for (const k of new Set(ws.map(w => w.slice(0, 4)))) df.set(k, (df.get(k) || 0) + 1);
    const need = Math.min(1.5, Math.log(1 + live.length) - 0.01);
    const scored = [];
    live.forEach((y, n) => {
        const hit = new Set();
        for (const w of toks[n]) { const cand = q.get(w.slice(0, 3)); if (cand && cand.some(x => sameWord(w, x))) hit.add(w.slice(0, 4)); }
        let score = 0, rare = false;   // редкие слова весят больше имён, которые есть в каждой записи; без хотя бы одного редкого слова запись не всплывает
        for (const k of hit) { const d = df.get(k); score += Math.log(1 + live.length / d); if (d <= 2 || d / live.length <= 0.34) rare = true; }
        if (rare && score >= need) scored.push({ y, score });
    });
    scored.sort((x, z) => z.score - x.score);
    const max = clamp(Number(s.recallMax) || 1800, 300, 8000), out = [];
    let used = 0;
    for (const x of scored) { const len = x.y.s.length + 24; if (used + len > max) continue; out.push(x.y); used += len; if (out.length >= 14) break; }
    return out.sort((x, z) => (x.t < z.t ? -1 : x.t > z.t ? 1 : 0));
}
function recallText(list) {
    const r = recallList(list);
    return r.length ? sub('\n[АРХИВ ХРОНИКИ — подробные записи о прошлом, всплывшие по упоминаниям в текущей сцене (в сводках выше они сжаты). Это БЫЛО; учитывай, не пересказывая.]\n' + r.map(x => `• ${stamp(x.t)} — ${x.s}`).join('\n')) : '';
}
// сжатие хроники: старые записи по ходам → сводка периода; старые сводки → одна общая
async function consolidate(st) {
    const s = cfg(), arc = [];
    if (!s.memory) return arc;
    const pack = async (text) => cleanText(await callTech(SUM_SYS, sub(`Записи хроники:\n${text}\n\nСожми их в одну сводку периода.`), 900, 0.2));
    if (st.log.length > Math.max(4, Number(s.logMax) || 36)) {
        const n = clamp(Number(s.logPack) || 24, 2, st.log.length - 1);
        const part = st.log.slice(0, n);
        const txt = await pack(part.map(x => `${stamp(x.t)} — ${x.s}`).join('\n'));
        if (txt.length > 30) { st.sum.push({ a: part[0].t, b: part[part.length - 1].t, s: txt.slice(0, 1800) }); arc.push(...part); st.log = st.log.slice(n); }
    }
    if (st.sum.length > Math.max(3, Number(s.sumMax) || 10)) {
        const n = clamp(Number(s.sumPack) || 5, 2, st.sum.length - 1);
        const part = st.sum.slice(0, n);
        const txt = await pack(part.map(x => `${stamp(x.a)} — ${stamp(x.b)}: ${x.s}`).join('\n'));
        if (txt.length > 30) { st.sum = [{ a: part[0].a, b: part[part.length - 1].b, s: txt.slice(0, 2400) }].concat(st.sum.slice(n)); }
    }
    return arc;
}
function extractTags(str) {
    const out = [], re = sugRe();
    if (!re || !str) return out;
    let m;
    while ((m = re.exec(String(str))) !== null) {
        const tag = m[1].toUpperCase();
        const { short, full } = splitSugBody(m[2]);
        out.push({ tag, short: short.replace(/^:\s*/, ''), full: full.replace(/^:\s*/, '') });
    }
    return out;
}
function collectChangedSugs(st) {
    const out = [];
    for (const [entName, cm] of Object.entries(st.chg || {})) {
        const ent = st.ents.find(e => e.n === entName);
        if (!ent || !cm) continue;
        const isNew = '*' in cm;
        const hiddenSet = new Set(attrList(ent).filter(a => a.meta.hidden).map(a => a.name));
        const keys = isNew ? Object.keys(ent.a) : Object.keys(cm);
        for (const attr of keys) {
            if (hiddenSet.has(attr)) continue;
            const oldFulls = new Set(isNew ? [] : extractTags(cm[attr]).map(x => `${x.tag}|${x.full}`));
            for (const t of extractTags(ent.a[attr])) {
                if (!oldFulls.has(`${t.tag}|${t.full}`)) {
                    out.push({ who: firstWord(entName), tag: t.tag, short: t.short, full: t.full });
                }
            }
        }
    }
    return out;
}
async function doUpdate(idx) {
    const c = C();
    const chatId = c.getCurrentChatId();
    const msg = c.chat[idx];
    if (!msg || msg.is_user || msg.is_system) return;
    const st = norm(clone(findState(idx - 1).state));
    const prevPend = clone(st.pend || []);
    st.pend = [];
    st.chg = {};
    let userText = '';
    for (let i = idx - 1; i >= 0; i--) { const m = c.chat[i]; if (m.is_system) continue; if (m.is_user) userText = m.mes || ''; break; }
    const pr = buildUpdatePrompt(st, userText, stripNarr(msg.mes), false, prevPend);
    let patch;
    try { patch = parsePatch(await callTech(pr.system, pr.user)); }
    catch (e) { console.warn('[HW] повторяю запрос учёта', e); patch = parsePatch(await callTech(pr.system, pr.user + '\n\nВАЖНО: ответь строго одним корректным JSON-объектом, без текста вокруг.')); }
    const stale = () => C().getCurrentChatId() !== chatId || C().chat[idx] !== msg;
    if (stale()) return;
    const coreIdx = c.chat.slice(0, idx).filter(m => !m.is_system).length;
    const info = applyPatch(st, patch, { logIdx: coreIdx });
    processEvents(st, true);
    processTimers(st, true);
    let arc = [];
    try { arc = await consolidate(st); } catch (e) { console.warn('[HW] хроника не сжата, повторю позже', e); }
    if (stale()) return;
    archiveAdd(arc);
    msg.extra = msg.extra || {};
    msg.extra.hw_state = st;
    msg.extra.hw_src = hashOf(msg);
    const chgSugs = collectChangedSugs(st);
    if (chgSugs.length) msg.extra.hw_sugs = chgSugs; else delete msg.extra.hw_sugs;
    prune();
    await c.saveChat();
    const s = cfg();
    for (const n of info.created) { const e = st.ents.find(x => x.n === n); if (e && (PORTRAIT_GROUPS.includes(e.g) ? s.autoPortrait : (s.autoThing && isSceneGroup(e.g)))) queueImg(() => genPortrait(n, false)); }
    if (s.autoBg) autoPlaceBg(st.loc);
}
function queueUpdate(job) {
    const run = async () => {
        try { lastError = ''; refreshAll(); await job(); }
        catch (e) { console.error('[HW] ошибка обновления карточек', e); lastError = 'Ошибка учёта: ' + (e?.message || e); toast('warning', lastError); }
    };
    const p = (updating || Promise.resolve()).then(run);
    updating = p;
    p.finally(() => { if (updating === p) updating = null; refreshAll(); });
    refreshAll();
    return p;
}
async function smartImport(text) {
    const st = norm(clone(findState().state));
    const pr = buildUpdatePrompt(st, '', String(text), true);
    const raw = await callTech(pr.system, pr.user, Math.max(cfg().maxTokens, 6000));
    st.chg = {};
    applyPatch(st, parsePatch(raw), { allowBack: true, logIdx: 0 });
    st.pend = [];
    processEvents(st, false);
    processTimers(st, false);
    await writeState(st);
    toast('success', 'Карточки обновлены по данным переноса');
}
async function syncAllNow() {
    const st = norm(clone(findState().state));
    const prevPend = clone(st.pend || []);
    const chron = chronicleText(st, -1).slice(-5000);
    const recent = recentText(14).slice(-5000);
    const syncInstr = `СЛУЖЕБНАЯ СВЕРКА И СИНХРОНИЗАЦИЯ (НЕ сдвигай время "time" и НЕ добавляй новых событий в сюжет или "log").\n`
        + `Задача: проверь ВСЕ карточки, реестр ярлыков (ментальные, эфирные, жизни и тела, материи), вкладку «Механики», «Локации», активные таймеры и текущее время (${st.time}) с учётом накопленной хроники и последних сцен.\n`
        + `1. Ярлыки всех способностей: оформи все влияния, руны, зачарования, печати, био-свойства, свойства материи, закладки и внушения в формате [ТИП: Название эффекта — краткая суть || Полное описание]. Если стадия/счётчик/статус отстаёт от часов, таймеров или «Механик» — обнови поле в "set".\n`
        + `2. Истёкшие временные эффекты: если срок истёк относительно ${st.time} — убери [ВРЕМЕННО]/[ЭФФЕКТ] из карточки и его таймер из "timers.remove". Недостающие таймеры добавь в "timers.set".\n`
        + `3. КРИТИЧНО — поле «Характер и мировоззрение» у ВСЕХ NPC (включая Розу, Лили, Альберта и новых персонажей): ОБЯЗАТЕЛЬНО проверь его и ПЕРЕПИШИ для каждого персонажа, чей характер, взгляды, подчинение или отношения уже изменились в игре! Стартовая заготовка 1-го дня может быть устаревшей — сверься с полями «Установки и внушения», «Сексуальный опыт», «Родство и отношения», «Сознание и планы», хроникой и последними сценами. Если на персонажа уже повлияли (например, Роза уже перешла в подчинение/особую привязанность, носит ошейник/игрушки или пережила сильные перемены) — чётко отрази и базовую натуру, и реальный новый сдвиг характера. У тех NPC, на кого не воздействовали (как Альберт), сохрани твёрдые природные границы.\n`
        + `4. Локация «Усадьба Сильверов» (вкладка «Локации», разделы формата «Вкладка / Подвкладка»): разложи все реальные изменения дома из поля «Облик и устав», хроники и последних сцен по соответствующим разделам ("Дом / 1-й этаж", "Дом / 2-й этаж", "Дом / Купальня", "Подвал / Комнаты К1–К6", "Мастерская", "Склад", "Баня", "Облик и устав") без потери деталей.\n`
        + (chron ? `\nХРОНИКА ИГРЫ (для сверки уже произошедших перемен):\n${chron}\n` : '')
        + (recent ? `\nПОСЛЕДНИЕ СЦЕНЫ (для сверки текущих перемен):\n${recent}\n` : '')
        + `Оставь "time": "${st.time}" без изменений и верни только JSON-патч с исправлениями (если всё уже сходится — верни {}).`;
    const pr = buildUpdatePrompt(st, '', syncInstr, true, prevPend);
    const raw = await callTech(pr.system, pr.user, Math.max(cfg().maxTokens, 5000), 0.15);
    const patch = parsePatch(raw);
    delete patch.time;
    delete patch.log;
    st.chg = {};
    applyPatch(st, patch, { allowBack: true });
    processTimers(st, true);
    await writeState(st);
    const nChg = Object.keys(st.chg || {}).length;
    toast('success', nChg ? `Синхронизация завершена: обновлено блоков — ${nChg}` : 'Сверка завершена: расхождений не найдено');
}

// ---------- перехватчик генерации: хроника, карточки, команда, стиль ----------
// Совместимость с Vector Storage: обрезка старых сообщений откладывается до завершения vectors_rearrangeChat,
// чтобы Vector Storage искал хэши по полной истории чата, а не по уже урезанному хвосту.
let hwPendingCut = null;
function ensureVectorHook() {
    const fn = globalThis.vectors_rearrangeChat;
    if (typeof fn !== 'function' || fn._hwWrapped) return typeof fn === 'function';
    const wrapped = async function (chat) {
        try {
            return await fn.apply(this, arguments);
        } finally {
            if (Array.isArray(chat)) chat._hwVecDone = true;
            if (isActive()) {
                const vp = C().extensionPrompts?.['3_vectors'];
                if (vp && typeof vp.value === 'string' && /<options>/i.test(vp.value)) {
                    vp.value = vp.value.replace(/\n*<options>[\s\S]*?<\/options>/gi, '').trim();
                }
            }
            if (hwPendingCut && hwPendingCut.chat === chat) {
                const { anchor, keepN } = hwPendingCut;
                hwPendingCut = null;
                const idx = anchor ? chat.indexOf(anchor) : -1;
                if (idx > 0) chat.splice(0, idx);
                else if (keepN > 0 && chat.length > keepN) chat.splice(0, chat.length - keepN);
            }
        }
    };
    wrapped._hwWrapped = true;
    globalThis.vectors_rearrangeChat = wrapped;
    return true;
}
async function interceptor(chat, _ctxSize, _abort, type) {
    const c = C();
    try {
        ensureScenario();
        hwPendingCut = null;
        if (!isActive()) { for (const k of PROMPT_KEYS) c.setExtensionPrompt(k, '', 1, 0); return; }
        if (updating) { try { await Promise.race([updating, new Promise(r => setTimeout(r, 120000))]); } catch (e) { /* noop */ } }
        const real = Array.isArray(chat);
        let list = (real ? chat : (c.chat || [])).filter(m => m && !m.is_system);
        if (type === 'continue' && list.length && !list[list.length - 1].is_user) list = list.slice(0, -1);
        const f = stateIn(list) || { idx: -1, state: (c.chatMetadata?.hw_init && Array.isArray(c.chatMetadata.hw_init.ents)) ? norm(c.chatMetadata.hw_init) : initialState() };
        const st = f.state;
        let cut = 0;
        if (real && (st.log.length + st.sum.length) > 0) {
            cut = cutPoint(chat.length);
            if (cut > 0 && f.idx >= cut - 1) {
                const vecOn = !!c.extensionSettings?.vectors?.enabled_chats && ensureVectorHook() && !chat._hwVecDone;
                if (vecOn) hwPendingCut = { chat, anchor: chat[cut], keepN: chat.length - cut };
                else chat.splice(0, cut);
            } else cut = 0;
        }
        const mem = chronicleText(st, cut);
        c.setExtensionPrompt('hw_mem', mem ? mem + recallText(list) : '', 0, 0, false, 0);
        c.setExtensionPrompt('hw_state', narratorText(st, list), 1, Number(cfg().depth) || 1, false, 0);
        c.setExtensionPrompt('hw_cmd', type === 'quiet' ? '' : commandText(list), 1, 0, false, 0);
        c.setExtensionPrompt('hw_style', type === 'quiet' ? '' : povText(), 1, 0, false, 0);
    } catch (e) { console.error('[HW] interceptor', e); }
}
globalThis.hwEngineInterceptor = interceptor;

// ---------- картинки: портреты и сцены ----------
function queueImg(job) {
    imgBusy++;
    refreshSoon();
    imgChain = imgChain.then(job).catch(e => { console.error('[HW] картинка', e); toast('error', 'Картинка не получена: ' + (e?.message || e)); }).finally(() => { imgBusy--; refreshSoon(); });
    return imgChain;
}
async function uploadImgB64(b64) {
    const c = C();
    const fmt = b64.startsWith('/9j/') ? 'jpeg' : (b64.startsWith('UklGR') ? 'webp' : 'png');
    const headers = typeof c.getRequestHeaders === 'function' ? c.getRequestHeaders() : { 'Content-Type': 'application/json' };
    try {
        const up = await fetch('/api/images/upload', {
            method: 'POST',
            headers,
            body: JSON.stringify({ image: b64, format: fmt, ch_name: 'hw-engine' }),
        });
        if (up.ok) {
            const d = await up.json();
            if (d?.path) return d.path;
        }
    } catch (e) { console.warn('[HW] upload fallback', e); }
    return `data:image/${fmt};base64,${b64}`;
}

async function sdGenerate(prompt, size, extraNeg) {
    const s = cfg();
    const clean = String(prompt).replace(/[|{}=\\"`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 950);
    const m = /^(\d{2,4})\s*[xх×*]\s*(\d{2,4})$/i.exec(String(size || '').trim());
    const neg = [extraNeg, s.imgNeg].map(v => String(v || '').trim()).filter(Boolean).join(', ')
        .replace(/[|{}=\\"`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);

    // Прямой запрос в NanoGPT: передаёт showExplicitContent: true, повторяет без negative_prompt и показывает реальную ошибку
    const key = String(s.nanoKey || '').trim();
    if (key) {
        const model = String(s.nanoModel || 'chroma').trim();
        const isQwen3 = /qwen-image-3/i.test(model);
        const reqSize = isQwen3
        ? (/^2k$/i.test(String(size || '').trim()) ? '2K' : '1K')
        : (m ? `${m[1]}x${m[2]}` : '1024x1024');
        const post = (url, body) => fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'Authorization': `Bearer ${key}` },
            body: JSON.stringify(body),
        });
        const base = { model, prompt: clean, size: reqSize, showExplicitContent: true, response_format: 'b64_json' };
        const endpoints = [
            'https://nano-gpt.com/api/generate-image',
            'https://nano-gpt.com/api/v1/images/generations',
        ];
        let res, raw = '';
        try {
            for (const ep of endpoints) {
                res = await post(ep, neg ? { ...base, negative_prompt: neg } : base);
                if (!res.ok && neg && (res.status === 400 || res.status === 422)) {
                    res = await post(ep, base);
                }
                raw = await res.text();
                if (res.ok || (res.status !== 404 && res.status !== 405)) break;
            }
        } catch (e) {
            throw new Error('браузер заблокировал прямой запрос (CORS) или нет сети — очистите «Прямой ключ NanoGPT»');
        }
        if (!res.ok) throw new Error(`NanoGPT ${res.status}: ${raw.slice(0, 220)}`);
        const data = JSON.parse(raw);
        const item = data?.data?.[0];
        const rawB64 = item?.b64_json || data?.image || (typeof data?.data === 'string' ? data.data : '');
        if (rawB64) {
            const pureB64 = String(rawB64).replace(/^data:image\/[^;]+;base64,/i, '');
            return await uploadImgB64(pureB64);
        }
        if (item?.url || data?.url) return item?.url || data?.url;
        throw new Error('NanoGPT не вернул картинку: ' + raw.slice(0, 180));
    }

    // Обычный режим через встроенный Image Generation (без аргумента negative=, который валит NanoGPT)
    const args = m ? ` width=${m[1]} height=${m[2]}` : '';
    const r = await C().executeSlashCommandsWithOptions(`/imagine quiet=true${args} ${clean}`);
    const url = String(r?.pipe || '').trim();
    if (!url) throw new Error('генератор не вернул картинку — проверьте расширение Image Generation (модель, размер 1024x1024, пустые поля промптов)');
    return url;
}
async function buildImgPrompt(kind, src, fallback) {
    const s = cfg();
    const one = (v) => String(v || '').replace(/\s+/g, ' ').trim();
    const isPlace = kind === 'place';
    const wish = isPlace ? '' : one(s.imgWish), neg = one(s.imgNeg);
    let body = '';
    if (s.imgLLM) {
        let sys = IMG_SYS[kind] || IMG_SYS.thing;
        if (wish) sys += `\n\nRequirements from the player (may be written in Russian; follow them, they override the defaults above): ${wish}`;
        if (neg) sys += `\n\nNever put into the prompt anything from this list of things the player does not want to see: ${neg}`;
        try { body = cleanText(await callTech(sys, sub(src), 500, 0.4)).replace(/\s+/g, ' ').replace(/^["'«]+|["'»]+$/g, '').slice(0, 900); }
        catch (e) { console.warn('[HW] запрос для картинки не составлен моделью', e); }
    }
    if (!body) body = sub(fallback).replace(/\s+/g, ' ').slice(0, 700);
    const extra = kind === 'scene' ? s.imgScene : (kind === 'portrait' ? s.imgPortrait : (isPlace ? s.imgBg : ''));
    return [one(s.imgStyle), isPlace ? PLACE_POS : '', body, one(extra)].filter(Boolean).join(', ');
}
const lookSource = (e) => {
    const picked = LOOK_ATTRS.filter(k => e.a[k]).map(k => `${k}: ${e.a[k]}`);
    if (!picked.length && e.a) {
        for (const [k, v] of Object.entries(e.a)) {
            if (String(v ?? '').trim()) picked.push(`${k}: ${v}`);
            if (picked.length >= 4) break;
        }
    }
    return `${e.n}\n` + picked.join('\n');
};
async function setImg(name, url) {
    const c = C();
    c.chatMetadata.hw_img = c.chatMetadata.hw_img || {};
    if (url) c.chatMetadata.hw_img[name] = url; else delete c.chatMetadata.hw_img[name];
    await c.saveMetadata();
    document.querySelectorAll('#chat .custom-hw-say[data-hw]').forEach(el => { el.removeAttribute('data-hw'); const av = el.querySelector('.custom-hw-ava'); if (av) { av.classList.remove('hw-has-ava'); av.style.backgroundImage = ''; av.querySelector('img')?.remove(); } });
    refreshAll();
}
async function genPortrait(name, manual) {
    const chatId = C().getCurrentChatId();
    const e = findState().state.ents.find(x => x.n === name);
    if (!e) return;
    const kind = e.g === 'Characters' ? 'portrait' : (e.g === 'Спутники и творения' ? 'creature' : 'thing');
    let prompt = await buildImgPrompt(kind, lookSource(e), (kind === 'portrait' ? 'портрет по грудь, ' : '') + lookSource(e));
    if (manual) {
        const v = await ask(`Запрос для картинки «${esc(name)}». Можно отредактировать перед генерацией:`, prompt, 6);
        if (!v || !v.trim()) return;
        prompt = v;
    }
    const url = await sdGenerate(prompt, cfg().imgSizeP);
    if (C().getCurrentChatId() !== chatId) return;
    await setImg(name, url);
}
async function redrawMsg(idx, m) {
    const c = C();
    if (Array.isArray(m.swipes) && m.swipe_id != null && m.swipes[m.swipe_id] !== undefined) m.swipes[m.swipe_id] = m.mes;
    if (m.extra?.hw_state) m.extra.hw_src = hashOf(m);
    try {
        if (typeof c.updateMessageBlock === 'function') c.updateMessageBlock(idx, m);
        else { const el = document.querySelector(`#chat .mes[mesid='${idx}'] .mes_text`); if (el) el.innerHTML = c.messageFormatting(m.mes, m.name, false, false, idx); }
    } catch (e) { console.warn('[HW] не удалось перерисовать сообщение', e); }
    await c.saveChat();
    decorateBubbles();
}
async function attachImage(idx, url, replaceIdx = null) {
    const m = C().chat[idx];
    if (!m) return;
    const md = `![сцена](${safeUrl(url)})`;
    let replaced = false;
    if (replaceIdx !== null && replaceIdx >= 0) {
        let n = 0;
        m.mes = String(m.mes).replace(/!\[сцена\]\([^)\n]*\)/g, (match) => {
            if (n++ === replaceIdx) { replaced = true; return md; }
            return match;
        });
    }
    if (!replaced) {
        const pos = String(m.mes).search(/<options>/i);
        m.mes = pos >= 0 ? `${m.mes.slice(0, pos).trimEnd()}\n\n${md}\n\n${m.mes.slice(pos)}` : `${String(m.mes).trimEnd()}\n\n${md}`;
    }
    await redrawMsg(idx, m);
}
async function deleteSceneImage(idx, imgIdx) {
    const c = C(), m = c.chat[idx];
    if (!m) return;
    if (!await c.callGenericPopup('Удалить эту картинку сцены из сообщения?', c.POPUP_TYPE.CONFIRM)) return;
    let n = 0;
    m.mes = String(m.mes).replace(/\n*!\[сцена\]\([^)\n]*\)/g, (match) => (n++ === imgIdx ? '' : match)).replace(/\n{3,}/g, '\n\n').trim();
    for (const k of [...foldedImgs]) if (k.startsWith(`${idx}|`)) foldedImgs.delete(k);
    await redrawMsg(idx, m);
}
function applyBg() {
    const el = document.getElementById('hw-bg');
    if (!el) return;
    const url = isActive() ? C().chatMetadata?.hw_bg : '';
    if (!url) { el.style.display = 'none'; el.style.backgroundImage = ''; return; }
    const d = clamp(Number(cfg().bgDim) || 0, 0, 0.95);
    el.style.backgroundImage = `linear-gradient(rgba(12,10,9,${d}),rgba(12,10,9,${d})),url("${safeUrl(url)}")`;
    el.style.display = 'block';
}
async function sceneImage(targetIdx = null, replaceImgIdx = null) {
    const c = C(), chatId = c.getCurrentChatId(), s = cfg();
    const st = findState().state;
    const idx = (targetIdx !== null && targetIdx >= 0) ? targetIdx : lastNarrIdx();
    if (idx < 0) { toast('info', 'Нет ответа рассказчика, по которому можно нарисовать сцену'); return; }
    const msg = c.chat[idx];
    const text = recentText(3);
    const p = st.ents.find(e => e.p) || st.ents[0];
    const inNow = new Set(classifyChars(st, st.ents.filter(e => !e.p && e.g === 'Characters')).now.map(e => e.n));
    const who = st.ents.filter(e => e.g === 'Characters' && (e.p || inNow.has(e.n))).slice(0, 5)
        .map(e => `— ${e.n}: ${e.a['Внешность и параметры'] || ''} Одежда: ${e.a['Экипировка'] || ''} Сейчас: ${e.a['Состояние и место'] || ''}`).join('\n');
    const src = `МЕСТО И ВРЕМЯ: ${st.loc || ''}; ${humanDate(st.time)}, ${clock(st.time)}. ${p.a['Состояние и место'] || ''}\n\nКТО В СЦЕНЕ:\n${who}\n\nТЕКСТ СЦЕНЫ:\n${stripNarr(msg.mes).slice(-2500)}`;
    let prompt = await buildImgPrompt('scene', src, `${st.loc}. ${stripNarr(msg.mes).slice(0, 500)}`);
    if (s.imgAsk) {
        const v = await ask('Запрос для картинки сцены. Можно отредактировать перед генерацией:', prompt, 6);
        if (!v || !String(v).trim()) return;
        prompt = String(v);
    }
    const url = await sdGenerate(prompt, s.imgSizeS);
    if (C().getCurrentChatId() !== chatId) return;
    if (C().chat[idx] === msg) await attachImage(idx, url, replaceImgIdx);
    else c.callGenericPopup(`<img src='${esc(safeUrl(url))}' style='max-width:100%'>`, c.POPUP_TYPE.TEXT, '', { wide: true, large: true, okButton: 'Закрыть' });
}
// ---------- фон чата: только место, без персонажей ----------
const PLACE_POS = 'scenery, empty location, no humans, nobody';
const PLACE_NEG = 'people, person, human, character, man, woman, girl, boy, child, figure, silhouette, face, portrait, crowd, animal, 1girl, 1boy';
const bgKey = (loc) => String(loc || '').trim().toLowerCase();
const bgStems = (loc) => [...new Set((String(loc || '').replace(/\([^)]*\)/g, ' ').toLowerCase().match(/[a-zа-яё]{4,}/g) || []).map(w => stem(w)))];
function findCachedBg(bgs, loc) {
    if (!bgs || typeof bgs !== 'object') return null;
    const key = bgKey(loc);
    if (!key) return null;
    if (bgs[key]) return { key, url: bgs[key] };
    const ws = bgStems(key);
    if (!ws.length) return null;
    let best = null, bestScore = 0;
    for (const [k, url] of Object.entries(bgs)) {
        if (!url) continue;
        const ks = bgStems(k);
        const common = ws.filter(w => ks.includes(w)).length;
        const score = common / Math.max(ws.length, ks.length, 1);
        if (common >= 1 && score >= 0.5 && score > bestScore) { bestScore = score; best = { key: k, url }; }
    }
    return best;
}
const bgFailed = new Set();
function autoPlaceBg(loc) {
    const key = bgKey(loc);
    if (!key || C().chatMetadata?.hw_bg_loc === key || bgFailed.has(key)) return;
    const hit = findCachedBg(C().chatMetadata?.hw_bgs, loc);
    if (hit && C().chatMetadata?.hw_bg === hit.url) {
        C().chatMetadata.hw_bg_loc = key;
        C().saveMetadataDebounced?.();
        return;
    }
    queueImg(() => placeImage(true, false));
}
async function placeImage(auto, force) {
    const c = C(), chatId = c.getCurrentChatId(), s = cfg();
    const st = findState().state;
    const loc = String(st.loc || '').trim(), key = bgKey(loc);
    if (!key) { if (!auto) toast('info', 'Место ещё не определено — сделайте хотя бы один ход'); return; }
    const use = async (url, storeKey = key) => {
        const md = C().chatMetadata;
        md.hw_bgs = md.hw_bgs || {};
        delete md.hw_bgs[storeKey];
        md.hw_bgs[storeKey] = url;
        const keys = Object.keys(md.hw_bgs);
        for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete md.hw_bgs[k];
        if (bgKey(findState().state.loc) === key) { md.hw_bg = url; md.hw_bg_loc = key; }
        await C().saveMetadata();
        applyBg();
    };
    if (auto && c.chatMetadata.hw_bg_loc === key) return;
    const hit = findCachedBg(c.chatMetadata.hw_bgs, loc);
    if (!force && s.bgCache && hit) { await use(hit.url, hit.key); return; }
    try {
        const card = st.ents.find(e => e.g === 'Локации' && (key.includes(e.n.toLowerCase()) || e.n.toLowerCase().includes(key))) || st.ents.find(e => e.g === 'Локации' && key.includes(stem(e.n)));
        const idx = lastNarrIdx();
        const text = idx >= 0 ? stripNarr(c.chat[idx].mes).slice(-1800) : '';
        const src = `МЕСТО: ${loc}\nДАТА И ВРЕМЯ: ${humanDate(st.time)}, ${clock(st.time)}` + (card ? `\n\nКАРТОЧКА МЕСТА:\n${lookSource(card)}` : '')
            + (text ? `\n\nОТРЫВОК ИСТОРИИ (возьми из него только обстановку, предметы, свет и погоду; людей и существ не описывай):\n${text}` : '');
        let prompt = await buildImgPrompt('place', src, `${loc}. ${card ? lookSource(card) : ''}`);
        if (!auto && s.imgAsk) {
            const v = await ask('Запрос для фона (место без персонажей). Можно отредактировать перед генерацией:', prompt, 6);
            if (!v || !String(v).trim()) return;
            prompt = String(v);
        }
        const url = await sdGenerate(prompt, s.imgSizeB, PLACE_NEG);
        if (C().getCurrentChatId() !== chatId) return;
        bgFailed.delete(key);
        await use(url);
    } catch (e) { if (auto) bgFailed.add(key); throw e; }
}
function portraitsForAll() {
    const st = findState().state;
    const list = st.ents.filter(e => PORTRAIT_GROUPS.includes(e.g) && !C().chatMetadata?.hw_img?.[e.n]);
    if (!list.length) { toast('info', 'У всех персонажей уже есть сгенерированные портреты'); return; }
    toast('info', `Рисую портреты: ${list.length} шт.`);
    for (const e of list) queueImg(() => genPortrait(e.n, false));
}

// ---------- интерфейс ----------
function avatar(e, cls) {
    const letter = esc((firstWord(e.n)[0] || '?').toUpperCase());
    const u = imgOf(e);
    return `<span class='${cls}'>${u ? `<img src='${esc(safeUrl(u))}' referrerpolicy='no-referrer' alt=''>` : ''}<b>${letter}</b></span>`;
}
function hudKey(name) { const w = String(name).split(' ')[0]; return (w.length <= 4 ? w : w.slice(0, 3)).toUpperCase(); }
function bar(a) {
    const min = a.meta.min ?? 0, max = a.meta.max, v = Number(a.value) || 0;
    const pct = Math.max(0, Math.min(100, (v - min) / ((max - min) || 1) * 100));
    return `<span class='hw-bar' title='${esc(a.name)}: ${v} / ${max}'><i style='width:${pct}%'></i></span>`;
}
function modelSelect() {
    const cm = C().extensionSettings?.connectionManager;
    const list = (cm?.profiles || []).filter(p => p.id !== cfg().profileId);
    if (!list.length) return '';
    const cur = cm.selectedProfile;
    return `<label class='hw-model' title='Быстрая смена модели рассказчика (профиль подключения)'><span>МОДЕЛЬ</span><select data-chg='profile'>`
        + (list.some(p => p.id === cur) ? '' : `<option value='' selected>— текущее подключение —</option>`)
        + list.map(p => `<option value='${esc(p.id)}'${p.id === cur ? ' selected' : ''}>${esc(p.name || p.id)}</option>`).join('') + '</select></label>';
}
function renderLeft(st) {
    const s = cfg();
    const p = st.ents.find(e => e.p) || st.ents[0];
    const ctl = `<span class='hw-hud-ctl'><span class='hw-grip' title='Потяните, чтобы переместить. Двойной клик — вернуть на место'><i class='fa-solid fa-grip'></i></span>`
        + `<button data-act='hud-min' title='${s.hudMin ? 'Развернуть' : 'Свернуть'}'><i class='fa-solid fa-chevron-${s.hudMin ? 'down' : 'up'}'></i></button></span>`;
    const busy = generating ? 'рассказчик пишет…' : (updating ? 'обновляю карточки…' : (imgBusy > 0 ? 'рисую картинку…' : ''));
    const status = `<div class='hw-status${busy ? ' active' : ''}'>${busy ? `<i class='fa-solid fa-spinner fa-spin'></i> ${busy}` : esc(lastError)}</div>`;
    const time = `<div class='hw-time'><i class='fa-regular fa-clock'></i> <b>${clock(st.time)}</b> ${esc(humanDate(st.time))} · День ${dayNo(st.time)}</div>`;
    if (s.hudMin) return `<div class='hw-card hw-hud hw-mini'>${avatar(p, 'hw-av')}<div class='hw-hud-body'><div class='hw-hud-name'>${esc(p.n)}</div>${time}</div>${ctl}</div>${status}`;
    const rows = attrList(p).filter(a => a.meta.hud && (!a.meta.hidden || s.showHidden)).map(a => `<div class='hw-row' title='${esc(sub(a.name + ': ' + a.value))}'><span class='hw-k'>${esc(hudKey(a.name))}</span><span class='hw-v'>${esc(sub(a.value))}</span></div>`).join('');
    const present = classifyChars(st, st.ents.filter(e => !e.p && e.g === 'Characters')).now.map(e => `<a data-act='goto' data-ent='${esc(e.n)}'>${esc(e.n)}</a>`);
    return `<div class='hw-card hw-hud'>${avatar(p, 'hw-av hw-av-lg')}<div class='hw-hud-body'><div class='hw-hud-name'>${esc(p.n)}</div>${rows}${time}</div>${ctl}</div>`
        + (present.length ? `<div class='hw-chip'><span>В СЦЕНЕ</span> ${present.join(', ')}</div>` : '')
        + `<div class='hw-tools'>`
        + `<button data-act='update' title='Пересчитать карточки по последнему ходу'><i class='fa-solid fa-rotate'></i></button>`
        + `<button data-act='scene' title='Нарисовать текущую сцену с персонажами (картинка в ленту чата)'><i class='fa-solid fa-image'></i></button>`
        + `<button data-act='bg' title='Нарисовать фон чата: текущее место без персонажей'><i class='fa-solid fa-mountain-sun'></i></button>`
        + `<button data-act='memory' title='Хроника — долгая память игры'><i class='fa-solid fa-book-open'></i></button>`
        + `<button data-act='music' title='Музыка по настроению сцены' class='${s.music ? 'on' : ''}'><i class='fa-solid fa-music'></i></button>`
        + `<button data-act='help' title='Команды игры'><i class='fa-solid fa-terminal'></i></button>`
        + `<button data-act='settings' title='Настройки движка: лицо повествования, память, картинки'><i class='fa-solid fa-gear'></i></button>`
        + `</div>` + modelSelect() + status;
}
function attrCard(a, was, owner) {
    const num = a.meta.type === 'number' && a.meta.max != null;
    const ch = was !== undefined;
    const hid = !!a.meta.hidden;
    const k = `${owner}|${a.name}`;
    const eyeIcon = hid ? 'fa-eye' : 'fa-eye-slash';
    const eyeTitle = hid ? 'Сделать видимым во время игры' : 'Скрыть от игрока во время игры (ИИ продолжит учитывать)';
    return `<div class='hw-attr${ch ? ' chg' : ''}${hid ? ' hw-hidden' : ''}' data-attr='${esc(a.name)}'>`
        + (ch ? `<span class='hw-badge'>Изменено за ход</span>` : (hid ? `<span class='hw-badge hw-badge-hid'>Скрыто</span>` : ''))
        + `<div class='hw-attr-n'><b class='hw-attr-t'>${esc(a.name)}${hid && ch ? ' <small>(скрыто)</small>' : ''}</b><em class='hw-ic'>`
        + `<i class='fa-regular ${eyeIcon}' data-act='attr-hide' title='${eyeTitle}'></i>`
        + `<i class='fa-solid fa-sliders' data-act='attr-cfg' title='Настройки поля: раздел, условие для ИИ, скрытость'></i>`
        + `<i class='fa-solid fa-pen' data-act='edit' title='Изменить значение'></i>`
        + `<i class='fa-solid fa-trash-can' data-act='attr-del' title='Убрать это поле из карточки'></i></em></div>`
        + `<div class='hw-attr-v${openAttrs.has(k) ? ' full' : ''}' data-act='more'>${rich(sub(a.value), k)}${num ? ` / ${a.meta.max}` : ''}</div>`
        + (ch && was !== '' ? `<div class='hw-was'>Было: ${esc(sub(was))}</div>` : '') + (num ? bar(a) : '') + '</div>';
}
function renderEntityAttrs(e, attrs, cm) {
    const s = cfg();
    const showAll = !!s.showHidden || revealedEnts.has(e.n);
    const hiddenCount = attrs.filter(a => a.meta.hidden).length;
    const visible = showAll ? attrs : attrs.filter(a => !a.meta.hidden);
    const groups = [];
    for (const a of visible) {
        const g = a.meta.group || (e.g === 'Characters' ? 'Прочее' : '');
        let gg = groups.find(x => x.g === g);
        if (!gg) groups.push(gg = { g, items: [] });
        gg.items.push(a);
    }
    const useGroups = (e.g === 'Characters' && groups.length > 0) || (groups.length > 1 && groups.some(x => x.g));
    let html = '';
    if (!visible.length) {
        html = `<div class='hw-attr'><div class='hw-attr-v full' style='color:var(--hw-dim)'>${hiddenCount ? `Все поля этой карточки скрыты (${hiddenCount}). Нажмите «Скрыто» ниже, чтобы посмотреть.` : 'Полей пока нет.'}</div></div>`;
    } else if (useGroups) {
        html = groups.map(g => {
            const gTitle = g.g || 'Прочее';
            const gk = `${e.n}|${gTitle}`;
            const isOpen = !closedGroups.has(gk);
            const hasDot = cm && g.items.some(a => cm[a.name] !== undefined);
            return `<details class='hw-group' data-grpkey='${esc(gk)}'${isOpen ? ' open' : ''}><summary>${esc(gTitle)} <small>${g.items.length}</small>${hasDot ? `<i class='hw-dot'></i>` : ''}</summary>${g.items.map(a => attrCard(a, cm?.[a.name], e.n)).join('')}</details>`;
        }).join('');
    } else {
        html = visible.map(a => attrCard(a, cm?.[a.name], e.n)).join('');
    }
    return { html, hiddenCount, showAll };
}
function parseLocTree(attrs) {
    const tabs = [];
    for (const a of attrs) {
        const parts = String(a.name).split(/\s+\/\s+/);
        const tabName = parts[0].trim() || a.name;
        const subName = parts.length > 1 ? parts.slice(1).join(' / ').trim() : '';
        let grp = tabs.find(t => t.name === tabName);
        if (!grp) tabs.push(grp = { name: tabName, items: [] });
        grp.items.push({ sub: subName, attr: a });
    }
    return tabs;
}
function renderLocBody(e, attrs, cm) {
    const tabs = parseLocTree(attrs);
    if (!tabs.length) {
        return `<div class='hw-attr'><div class='hw-attr-v full' style='color:var(--hw-dim)'>Разделов локации пока нет. Нажмите «+ Вкладка», чтобы добавить постройку или комнату.</div></div>`
            + `<div class='hw-loc-tabs'><button class='hw-loc-add' data-act='loc-tab-add'>+ Вкладка</button></div>`;
    }
    const nav = locNav.get(e.n) || {};
    const curTab = tabs.find(t => t.name === nav.tab) || tabs[0];
    const hasSubs = curTab.items.length > 1 || !!curTab.items[0].sub;
    const curItem = curTab.items.find(x => x.sub === nav.sub) || curTab.items[0];
    locNav.set(e.n, { tab: curTab.name, sub: curItem.sub });

    let h = `<div class='hw-loc-tabs'>`
        + tabs.map(t => {
            const dot = cm && t.items.some(x => cm[x.attr.name] !== undefined) ? `<i class='hw-dot'></i>` : '';
            const cnt = (t.items.length > 1 || t.items[0].sub) ? ` <small>${t.items.length}</small>` : '';
            return `<button data-act='loc-tab' data-ltab='${esc(t.name)}' class='${t === curTab ? 'on' : ''}'>${esc(t.name)}${cnt}${dot}</button>`;
        }).join('')
        + `<button class='hw-loc-add' data-act='loc-tab-add' title='Добавить вкладку (здание, зону)'>+ Вкладка</button></div>`;

    h += `<div class='hw-loc-subtabs'>`;
    if (hasSubs) {
        h += curTab.items.map(x => {
            const label = x.sub || 'Общее';
            const dot = cm && cm[x.attr.name] !== undefined ? `<i class='hw-dot'></i>` : '';
            return `<button data-act='loc-sub' data-ltab='${esc(curTab.name)}' data-lsub='${esc(x.sub)}' class='${x === curItem ? 'on' : ''}'>${esc(label)}${dot}</button>`;
        }).join('');
    }
    h += `<button class='hw-loc-add' data-act='loc-sub-add' data-ltab='${esc(curTab.name)}' title='Добавить подвкладку внутрь «${esc(curTab.name)}»'>+ Подвкладка</button></div>`;

    const a = curItem.attr;
    const was = cm?.[a.name];
    const ch = was !== undefined;
    const k = `${e.n}|${a.name}`;
    const displayTitle = curItem.sub ? `${curTab.name} · ${curItem.sub}` : curTab.name;
    h += `<div class='hw-attr hw-loc-card${ch ? ' chg' : ''}' data-attr='${esc(a.name)}'>${ch ? `<span class='hw-badge'>Изменено за ход</span>` : ''}`
        + `<div class='hw-attr-n'><span>${esc(displayTitle)}</span><em class='hw-ic'><i class='fa-solid fa-pen' data-act='edit' title='Изменить описание'></i><i class='fa-solid fa-tag' data-act='attr-ren' title='Переименовать вкладку / подвкладку'></i><i class='fa-solid fa-trash-can' data-act='attr-del' title='Удалить этот раздел'></i></em></div>`
        + `<div class='hw-attr-v full' data-act='more'>${rich(sub(a.value), k)}</div>`
        + (ch && was !== '' ? `<div class='hw-was'>Было: ${esc(sub(was))}</div>` : '')
        + `</div>`;
    return h;
}
function entRow(e, st) {
    const isOpen = openEnts.has(e.n);
    const attrs = attrList(e);
    const cm = st.chg?.[e.n];
    const num = attrs.find(a => a.meta.type === 'number' && a.meta.max != null);
    const u = imgOf(e);
    let h = `<div class='hw-ent${isOpen ? ' open' : ''}${cm ? ' chg' : ''}' data-ent='${esc(e.n)}'><div class='hw-ent-head' data-act='toggle'>${avatar(e, 'hw-av')}<div class='hw-ent-t'><div class='hw-ent-n'>${esc(e.n)}${cm ? `<i class='hw-dot' title='${cm['*'] !== undefined ? 'Новая карточка' : 'Изменено за ход'}'></i>` : ''}</div><div class='hw-ent-s'>${esc(sub(briefOf(e)))}</div></div>${num ? bar(num) : ''}</div>`;
    if (isOpen) {
        const isSysCard = e.g === 'Механики' || e.g === 'Таймеры';
        const isLoc = e.g === 'Локации';
        const grouped = isLoc ? { html: renderLocBody(e, attrs, cm), hiddenCount: 0, showAll: false } : renderEntityAttrs(e, attrs, cm);
        const hidBtn = grouped.hiddenCount > 0
            ? `<button data-act='reveal-ent' class='hw-btn-hid${grouped.showAll ? ' on' : ''}' title='Показать или скрыть скрытые характеристики этой карточки'><i class='fa-regular fa-eye${grouped.showAll ? '-slash' : ''}'></i> ${grouped.showAll ? 'Скрыть' : 'Скрыто'} (${grouped.hiddenCount})</button>`
            : '';
        h += `<div class='hw-ent-body'>${u ? `<div class='hw-ent-img'><img src='${esc(safeUrl(u))}' referrerpolicy='no-referrer' alt=''></div>` : ''}${grouped.html}`
            + `<div class='hw-ent-tools'>${hidBtn}${isSysCard ? '' : `<button data-act='gen'>${isLoc ? 'Нарисовать вид' : 'Нарисовать портрет'}</button><button data-act='img'>Картинка по ссылке</button>`}${isLoc ? '' : `<button data-act='attr-add'>+ Поле</button>`}<button data-act='rename'>Переименовать</button><button data-act='move-ent' title='Перенести карточку в другую вкладку'>Вкладка</button>${e.p ? '' : `<button data-act='del' class='hw-btn-del' title='Удалить карточку из текущей игры'>Удалить</button>`}</div></div>`;
    }
    return h + '</div>';
}
function tabForGroup(g) {
    if (g === 'Characters') return 'chars';
    if (g === 'Предметы') return 'items';
    if (g === 'Механики') return 'mechs';
    if (g === 'Таймеры') return 'timers';
    if (g === 'Локации') return 'locs';
    return 'world';
}
function renderRight(st) {
    const s = cfg();
    const p = st.ents.find(e => e.p) || st.ents[0];
    const chars = st.ents.filter(e => !e.p && e.g === 'Characters');
    const items = st.ents.filter(e => e.g === 'Предметы');
    const mechs = st.ents.filter(e => e.g === 'Механики');
    const timerEnts = st.ents.filter(e => e.g === 'Таймеры');
    const locs = st.ents.filter(e => e.g === 'Локации');
    const others = st.ents.filter(e => !e.p && !['Characters', 'Предметы', 'Механики', 'Таймеры', 'Локации'].includes(e.g));
    const hasChg = (list) => list.some(e => st.chg?.[e.n]);
    const tmCount = (st.tm?.length || 0) + timerEnts.length;
    const tmChg = !!st.chg?.['__tm__'] || !!st.pend?.length || hasChg(timerEnts);
    const text = recentText(2);
    const tools = `<div class='hw-ent-tools'><button data-act='new'>+ Новая сущность</button><button data-act='editor'>Шаблоны карточек</button></div>`;
    let body = '';

    if (s.tab === 'player') {
        const u = imgOf(p), cm = st.chg?.[p.n];
        body += `<div class='hw-portrait' data-ent='${esc(p.n)}'>${u ? `<img src='${esc(safeUrl(u))}' referrerpolicy='no-referrer' alt=''>` : ''}<div class='hw-portrait-cap'><b>${esc(p.n)}</b><span>${esc(humanDate(st.time))} · ${clock(st.time)}</span></div></div>`;
        const grouped = renderEntityAttrs(p, attrList(p), cm);
        const hidBtn = grouped.hiddenCount > 0
            ? `<button data-act='reveal-ent' class='hw-btn-hid${grouped.showAll ? ' on' : ''}' title='Показать или скрыть скрытые характеристики героя'><i class='fa-regular fa-eye${grouped.showAll ? '-slash' : ''}'></i> ${grouped.showAll ? 'Скрыть' : 'Скрыто'} (${grouped.hiddenCount})</button>`
            : '';
        body += `<div data-ent='${esc(p.n)}'>${grouped.html}`
            + `<div class='hw-ent-tools'>${hidBtn}<button data-act='gen'>Нарисовать портрет</button><button data-act='img'>Картинка по ссылке</button><button data-act='attr-add'>+ Поле</button><button data-act='rename'>Переименовать</button></div></div>`;
    } else if (s.tab === 'chars') {
        const { now, recent, old } = classifyChars(st, chars);
        if (now.length) body += `<div class='hw-sec hw-sec-now'>В сцене сейчас <small>${now.length}</small></div>${now.map(e => entRow(e, st)).join('')}`;
        if (recent.length) body += `<div class='hw-sec'>Недавние <small>${recent.length}</small></div>${recent.map(e => entRow(e, st)).join('')}`;
        if (old.length) body += `<details class='hw-group hw-old-group' data-old-chars='1'${oldCharsOpen ? ' open' : ''}><summary>Давние <small>${old.length}</small>${hasChg(old) ? `<i class='hw-dot'></i>` : ''}</summary>${old.map(e => entRow(e, st)).join('')}</details>`;
        if (!chars.length) body += `<div class='hw-attr'><div class='hw-attr-v full' style='color:var(--hw-dim)'>Карточек персонажей пока нет.</div></div>`;
        body += tools;
    } else if (s.tab === 'items') {
        body += items.length
            ? `<div class='hw-sec'>Предметы <small>${items.length}</small></div>${items.map(e => entRow(e, st)).join('')}`
            : `<div class='hw-attr'><div class='hw-attr-v full' style='color:var(--hw-dim)'>Уникальных материальных предметов пока нет. Закладки и служебные эффекты хранятся во вкладке «Механики».</div></div>`;
        body += tools;
    } else if (s.tab === 'mechs') {
        body += mechs.length
            ? `<div class='hw-sec'>Механики и закладки <small>${mechs.length}</small></div>${mechs.map(e => entRow(e, st)).join('')}`
            : `<div class='hw-attr'><div class='hw-attr-v full' style='color:var(--hw-dim)'>Служебных механик и закладок пока нет. Сюда сохраняются полные графики стадий внушений, счётчики зависимостей и системные эффекты. Уже созданную карточку из «Предметов» можно перенести сюда кнопкой «Вкладка» внутри неё.</div></div>`;
        body += `<div class='hw-ent-tools'><button data-act='new-mech'>+ Новая механика</button><button data-act='sync' title='Сверить и синхронизировать все ярлыки, механики, таймеры и часы без сдвига сюжета'>Синхронизировать всё</button><button data-act='editor'>Шаблоны карточек</button></div>`;
    } else if (s.tab === 'timers') {
        body += `<div class='hw-timeline' data-act='time' title='Изменить игровое время'><i class='fa-regular fa-clock'></i> ${esc(humanDate(st.time))}, ${clock(st.time)} · День ${dayNo(st.time)} <i class='fa-solid fa-pen'></i></div>`;
        body += `<div class='hw-sec'>Активные таймеры <small>${st.tm?.length || 0}</small></div>`;
        if (st.tm?.length) {
            body += st.tm.map((t, i) => `<div class='hw-attr hw-tm-card' data-tm='${i}'>`
                + `<div class='hw-attr-n'><b>${esc(t.n)}</b><span>${esc(leftStr(st.time, t.u))}</span><em class='hw-ic'><i class='fa-solid fa-pen' data-act='tm-edit' title='Изменить таймер'></i><i class='fa-solid fa-trash-can' data-act='tm-del' title='Удалить таймер'></i></em></div>`
                + `<div class='hw-attr-v full'>до ${esc(stamp(t.u))}${t.d ? ' — ' + rich(sub(t.d), `tm|${i}`) : ''}</div>`
                + `</div>`).join('');
        } else {
            body += `<div class='hw-attr'><div class='hw-attr-v full' style='color:var(--hw-dim)'>Активных таймеров сейчас нет.</div></div>`;
        }
        if (st.pend?.length) {
            body += `<div class='hw-sec hw-sec-now'>Сработавшие сроки и события <small>${st.pend.length}</small></div>`
                + st.pend.map(x => `<div class='hw-attr chg'><div class='hw-attr-n'>${esc(x.t)}</div><div class='hw-attr-v full'>${esc(sub(x.d))}</div></div>`).join('');
        }
        if (timerEnts.length) {
            body += `<div class='hw-sec'>Служебные сводки таймеров <small>${timerEnts.length}</small></div>${timerEnts.map(e => entRow(e, st)).join('')}`;
        }
        const recs = S.recurring_events || [];
        const activeRecs = [], doneRecs = [];
        for (const ev of recs) {
            if (st.ev?.[ev.id] === 'done') doneRecs.push(ev);
            else activeRecs.push(ev);
        }
        if (activeRecs.length || doneRecs.length) {
            body += `<details class='hw-group' style='margin-top:10px'><summary>Расписание мира <small>${activeRecs.length}</small></summary>`
                + (activeRecs.length
                    ? activeRecs.map(ev => {
                        const nextT = st.ev?.[ev.id] || ev.next_trigger_time;
                        const onceMark = isOneShotEvent(ev) ? ' · разовое' : '';
                        return `<div class='hw-attr'><div class='hw-attr-n'>${esc(ev.title)}<span>${esc(leftStr(st.time, nextT))}</span></div><div class='hw-attr-v'>${isOneShotEvent(ev) ? 'событие' : 'следующее'}: ${esc(stamp(nextT))}${onceMark} — ${esc(sub(ev.description))}</div></div>`;
                    }).join('')
                    : `<div class='hw-attr'><div class='hw-attr-v full' style='color:var(--hw-dim)'>Запланированных событий больше нет.</div></div>`)
                + (doneRecs.length ? `<div class='hw-attr' style='opacity:.6'><div class='hw-attr-n'>Завершённые разовые события (${doneRecs.length})</div><div class='hw-attr-v full'>${doneRecs.map(e => esc(e.title)).join(', ')}</div></div>` : '')
                + `</details>`;
        }
        body += `<div class='hw-ent-tools'><button data-act='tm-add'>+ Новый таймер</button><button data-act='sync' title='Сверить и синхронизировать все ярлыки, механики, таймеры и часы без сдвига сюжета'>Синхронизировать всё</button></div>`;
    } else if (s.tab === 'locs') {
        if (st.loc) body += `<div class='hw-timeline'><i class='fa-solid fa-location-dot'></i> Сейчас: ${esc(st.loc)}</div>`;
        body += locs.length
            ? `<div class='hw-sec'>Локации <small>${locs.length}</small></div>${locs.map(e => entRow(e, st)).join('')}`
            : `<div class='hw-attr'><div class='hw-attr-v full' style='color:var(--hw-dim)'>Локаций пока нет — добавьте карточку или обновите состояние.</div></div>`;
        body += tools;
    } else {
        const now = others.filter(e => isSceneGroup(e.g) && hasName(text, e.n));
        body += `<div class='hw-timeline' data-act='time' title='Изменить игровое время'><i class='fa-regular fa-clock'></i> ${esc(humanDate(st.time))}, ${clock(st.time)} · День ${dayNo(st.time)} <i class='fa-solid fa-pen'></i>${st.loc ? `<div class='hw-loc'><i class='fa-solid fa-location-dot'></i> ${esc(st.loc)}</div>` : ''}</div>`;
        if (now.length) body += `<div class='hw-sec hw-sec-now'>В этом ходе</div>${now.map(e => entRow(e, st)).join('')}`;
        const order = [];
        for (const e of others) { if (now.includes(e)) continue; let g = order.find(x => x.g === e.g); if (!g) order.push(g = { g: e.g, items: [] }); g.items.push(e); }
        for (const g of order) body += `<div class='hw-sec'>${esc(GROUP_TITLES[g.g] || g.g)} <small>${g.items.length}</small></div>${g.items.map(e => entRow(e, st)).join('')}`;
        body += tools;
    }

    const worldOn = !['player', 'chars', 'items', 'mechs', 'timers', 'locs'].includes(s.tab);
    const dot = (on) => (on ? `<i class='hw-dot'></i>` : '');
    return `<div class='hw-tabs'>`
        + `<button data-act='tab' data-tab='player' class='${s.tab === 'player' ? 'on' : ''}'>Игрок${dot(st.chg?.[p.n])}</button>`
        + `<button data-act='tab' data-tab='chars' class='${s.tab === 'chars' ? 'on' : ''}'>Персонажи${dot(hasChg(chars))}</button>`
        + `<button data-act='tab' data-tab='items' class='${s.tab === 'items' ? 'on' : ''}'>Предметы${items.length ? ` (${items.length})` : ''}${dot(hasChg(items))}</button>`
        + `<button data-act='tab' data-tab='mechs' class='${s.tab === 'mechs' ? 'on' : ''}'>Механики${mechs.length ? ` (${mechs.length})` : ''}${dot(hasChg(mechs))}</button>`
        + `<button data-act='tab' data-tab='timers' class='${s.tab === 'timers' ? 'on' : ''}'>Таймеры${tmCount ? ` (${tmCount})` : ''}${dot(tmChg)}</button>`
        + `<button data-act='tab' data-tab='world' class='${worldOn ? 'on' : ''}'>Мир${dot(hasChg(others))}</button>`
        + `<button data-act='tab' data-tab='locs' class='${s.tab === 'locs' ? 'on' : ''}'>Локации${locs.length ? ` (${locs.length})` : ''}${dot(hasChg(locs))}</button>`
        + `<button data-act='right-min' class='hw-x' title='Свернуть панель'><i class='fa-solid fa-angles-right'></i></button>`
        + `</div><div class='hw-tab-body'>${body}</div>`;
}
function parseOptions() {
    const idx = lastNarrIdx();
    if (idx < 0) return [];
    const mm = /<options>([\s\S]*?)(?:<\/options>|$)/i.exec(C().chat[idx].mes || '');
    if (!mm) return [];
    return mm[1].split('\n').map(l => l.trim().replace(/^(?:\d+[.)]|[-•*])\s*/, '').trim()).filter(Boolean).slice(0, 8);
}
function renderOptions() {
    const el = document.getElementById('hw-options');
    if (!el) return;
    const opts = (isActive() && !generating) ? parseOptions() : [];
    if (!opts.length) { el.style.display = 'none'; el.innerHTML = ''; return; }
    const s = cfg();
    el.style.display = 'block';
    el.innerHTML = `<div class='hw-opt-head'><span>ВАРИАНТЫ</span><button data-act='opt-toggle'>${s.optOpen ? `<i class='fa-solid fa-chevron-down'></i> Скрыть` : `<i class='fa-solid fa-chevron-up'></i> Показать`}</button></div>`
        + (s.optOpen ? `<div class='hw-opt-list'>${opts.map((o, i) => `<button class='hw-opt' data-act='opt' data-i='${i}' title='Клик — отправить, Shift+клик — вставить в поле ввода'><b>${i + 1}</b> ${esc(sub(o))}</button>`).join('')}</div>` : '');
}
// 2.4: мысль, записанная как «*текст*» (курсив внутри кавычек), — тоже голубая; остальные варианты красит style.css
const Q_EDGE = /^[\s«»"“”„'.,!?…—–-]*$/;
function markThoughts() {
    document.querySelectorAll('#chat .mes_text q:not(.hw-thought)').forEach(q => {
        if (q.children.length !== 1 || !/^(EM|I)$/.test(q.firstElementChild.tagName)) return;
        let rest = '';
        q.childNodes.forEach(n => { if (n.nodeType === 3) rest += n.textContent; });
        if (Q_EDGE.test(rest)) q.classList.add('hw-thought');
    });
}
function decorateMsgSugs(mesEl, mesId) {
    const mesText = mesEl.querySelector('.mes_text');
    if (!mesText) return;
    const sugs = C().chat?.[Number(mesId)]?.extra?.hw_sugs;
    let box = mesEl.querySelector('.hw-msg-sugs');
    if (!Array.isArray(sugs) || !sugs.length) { if (box) box.remove(); return; }
    if (!box) {
        box = document.createElement('div');
        box.className = 'hw-msg-sugs';
        mesText.appendChild(box);
    }
    const sig = JSON.stringify(sugs);
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    box.innerHTML = sugs.map((t, i) => {
        const k = `m${mesId}|${i}`;
        const cls = tagColorClass(t.tag);
        const head = `${t.who} · ${t.tag}`;
        const effName = tagEffectName(t.short);
        const pillLabel = effName ? ` | ${effName}` : '';
        const sTxt = t.short ? `: ${t.short}` : '';
        const fTxt = t.full || t.short || '';
        const hasMore = (fTxt && fTxt !== t.short) || (t.short && t.short.length > effName.length + 2);
        return `<span class='hw-sug ${cls}' data-sug='${esc(k)}' data-tagcls='${cls}' data-short='${esc(`${head}${sTxt}`)}' data-full='${esc(fTxt)}' data-more='${hasMore ? '1' : ''}'>`
            + `<b class='hw-sug-t'>${esc(head)}</b>${esc(pillLabel)}</span>`;
    }).join('');
}
function decorateScenes() {
    document.querySelectorAll('#chat .mes[mesid]').forEach(mesEl => {
        const mesId = mesEl.getAttribute('mesid');
        const imgs = [...mesEl.querySelectorAll('.mes_text img[alt="сцена"]')].filter(img => !img.closest('.custom-hw-ava'));
        imgs.forEach((img, sIdx) => {
            const key = `${mesId}|${sIdx}`;
            let wrap = img.closest('.hw-scene-wrap');
            if (!wrap) {
                wrap = document.createElement('div');
                wrap.className = 'hw-scene-wrap';
                wrap.innerHTML = `<div class='hw-scene-bar'><span class='hw-scene-title' data-sact='fold'><i class='fa-regular fa-image'></i> Сцена</span><span class='hw-scene-btns'>`
                    + `<button type='button' data-sact='fold' title='Свернуть / развернуть'><i class='fa-solid fa-chevron-up'></i></button>`
                    + `<button type='button' data-sact='regen' title='Перегенерировать картинку'><i class='fa-solid fa-rotate'></i></button>`
                    + `<button type='button' data-sact='del' title='Удалить картинку'><i class='fa-solid fa-trash-can'></i></button>`
                    + `</span></div><div class='hw-scene-pic'></div>`;
                img.parentNode.insertBefore(wrap, img);
                wrap.querySelector('.hw-scene-pic').appendChild(img);
            }
            wrap.dataset.mes = mesId;
            wrap.dataset.sidx = String(sIdx);
            const folded = foldedImgs.has(key);
            wrap.classList.toggle('folded', folded);
            const ic = wrap.querySelector(`button[data-sact='fold'] i`);
            if (ic) ic.className = `fa-solid fa-chevron-${folded ? 'down' : 'up'}`;
        });
        decorateMsgSugs(mesEl, mesId);
    });
}
function decorateSayFast(recheckAll = false) {
    if (!isActive() || decorating) return;
    if (!sayLookup.length) syncSayCache(findState().state);
    const nodes = document.querySelectorAll(recheckAll ? '#chat .custom-hw-say' : '#chat .custom-hw-say:not([data-hw])');
    if (!nodes.length) return;
    decorating = true;
    try {
        nodes.forEach(el => {
            el.setAttribute('data-hw', '1');
            const raw = el.getAttribute('data-n') || el.querySelector('.custom-hw-name')?.textContent || '';
            const info = lookupSayEnt(raw);
            if (info?.isHero) el.classList.add('hw-say-hero');
            const av = el.querySelector('.custom-hw-ava');
            if (av && info?.url && !avaCache.get(info.url)?.err) {
                const bg = `url("${info.url}")`;
                if (av.style.backgroundImage !== bg) av.style.backgroundImage = bg;
                av.classList.add('hw-has-ava');
            }
        });
    } finally {
        decorating = false;
    }
}
function decorateExtras() {
    if (!isActive() || decorating) return;
    decorating = true;
    try {
        markThoughts();
        document.querySelectorAll('#chat .custom-hw-sug:not([data-hw])').forEach(el => {
            el.setAttribute('data-hw', '1');
            const tagEl = el.querySelector('.custom-hw-sug-t');
            const tag = (tagEl?.textContent || '').trim();
            const rawBody = tagEl ? el.textContent.slice(tagEl.textContent.length) : el.textContent;
            const { short, full } = splitSugBody(rawBody);
            const sTxt = short ? `: ${short}` : '';
            const hasMore = full && full !== short;
            const cls = tagColorClass(tag);
            const effName = tagEffectName(short);
            const pillLabel = effName ? ` | ${effName}` : '';
            el.classList.add(cls);
            el.dataset.tagcls = cls;
            el.dataset.short = `${tag}${sTxt}`;
            el.dataset.full = full || short;
            el.dataset.more = (hasMore || (short && short.length > effName.length + 2)) ? '1' : '';
            if (tagEl) el.innerHTML = `${tagEl.outerHTML}${esc(pillLabel)}`;
        });
        decorateScenes();
    } finally {
        decorating = false;
    }
}
function decorateBubbles() {
    if (!isActive()) return;
    syncSayCache(findState().state);
    decorateSayFast(false);
    decorateExtras();
}
function applyMusic(st) {
    const s = cfg();
    const url = (S.music || []).find(m => m.mood === st.mood)?.url;
    if (!isActive() || !s.music || !url) { audio.pause(); return; }
    audio.volume = Math.max(0, Math.min(1, Number(s.volume) || 0));
    if (audio.dataset.url !== url) { audio.dataset.url = url; audio.src = url; }
    audio.play().catch(() => { /* браузер разрешит звук после первого клика */ });
}
function applyLayout() {
    const s = cfg(), nw = narrow();
    const left = document.getElementById('hw-left'), right = document.getElementById('hw-right');
    if (!left || !right) return;
    document.body.classList.toggle('hw-rmin', !nw && !!s.rightMin);
    left.classList.toggle('open', nw && openL);
    right.classList.toggle('open', nw && openR);
    left.classList.toggle('hw-min', !!s.hudMin);
    const p = s.hudPos;
    if (p && !nw && Number.isFinite(p.x) && Number.isFinite(p.y)) {
        left.classList.add('hw-free');
        left.style.left = clamp(p.x, 0, Math.max(0, window.innerWidth - Math.min(left.offsetWidth || 330, window.innerWidth))) + 'px';
        left.style.top = clamp(p.y, 0, Math.max(0, window.innerHeight - 70)) + 'px';
    } else { left.classList.remove('hw-free'); left.style.left = ''; left.style.top = ''; }
    const tp = s.tgPos || {};
    for (const [id, key] of [['hw-tg-left', 'left'], ['hw-tg-right', 'right']]) {
        const btn = document.getElementById(id);
        if (!btn) continue;
        const pos = tp[key];
        if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
            const bw = btn.offsetWidth || 36, bh = btn.offsetHeight || 34;
            btn.style.left = clamp(pos.x, 4, Math.max(4, window.innerWidth - bw - 4)) + 'px';
            btn.style.right = 'auto';
            btn.style.top = clamp(pos.y, 4, Math.max(4, window.innerHeight - bh - 4)) + 'px';
        } else {
            btn.style.left = '';
            btn.style.right = '';
            btn.style.top = '';
        }
    }
}
let refreshTimer = null;
let savedTabScroll = 0;
let scrollActiveTab = false;
function refreshSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(refreshAll, 120); }
function refreshAll() {
    ensureScenario();
    const on = isActive();
    document.body.classList.toggle('hw-on', on);
    applyBg();
    if (!on) { audio.pause(); renderOptions(); return; }
    const st = findState().state;
    const left = document.getElementById('hw-left'), right = document.getElementById('hw-right');
    if (!left || !right) return;
    const sc = right.querySelector('.hw-tab-body')?.scrollTop || 0;
    const prevTabs = right.querySelector('.hw-tabs');
    if (prevTabs) savedTabScroll = prevTabs.scrollLeft;
    left.innerHTML = renderLeft(st);
    right.innerHTML = renderRight(st);
    const tb = right.querySelector('.hw-tab-body');
    if (tb) tb.scrollTop = sc;
    const nextTabs = right.querySelector('.hw-tabs');
    if (nextTabs) {
        nextTabs.scrollLeft = savedTabScroll;
        const onBtn = nextTabs.querySelector('button.on');
        if (onBtn && (scrollActiveTab || onBtn.offsetLeft < nextTabs.scrollLeft || (onBtn.offsetLeft + onBtn.offsetWidth) > (nextTabs.scrollLeft + nextTabs.clientWidth - 36))) {
            const target = Math.max(0, onBtn.offsetLeft - Math.max(12, Math.round((nextTabs.clientWidth - 36 - onBtn.offsetWidth) / 2)));
            nextTabs.scrollLeft = target;
            savedTabScroll = nextTabs.scrollLeft;
        }
        nextTabs.addEventListener('scroll', () => { savedTabScroll = nextTabs.scrollLeft; }, { passive: true });
    }
    scrollActiveTab = false;
    document.querySelectorAll('#hw-left img, #hw-right img').forEach(i => i.addEventListener('error', () => { const box = i.closest('.hw-ent-img'); if (box) box.remove(); else i.remove(); }));
    applyLayout();
    renderOptions();
    decorateBubbles();
    applyMusic(st);
}

// ---------- действия ----------
async function ask(title, value, rows) {
    const c = C();
    const r = await c.callGenericPopup(title, c.POPUP_TYPE.INPUT, String(value ?? ''), { rows: rows || 6, wide: true, okButton: 'Сохранить', cancelButton: 'Отмена' });
    return typeof r === 'string' ? r : null;
}
async function mutate(fn) {
    const st = clone(findState().state);
    const res = await fn(st);
    if (res === false) return;
    await writeState(st);
    refreshAll();
}
async function editAttr(entName, attrName) {
    const cur = findState().state.ents.find(x => x.n === entName);
    if (!cur) return;
    const val = await ask(`<b>${esc(entName)}</b> — ${esc(attrName)}`, cur.a[attrName] ?? '', 8);
    if (val === null) return;
    await mutate(st => { const e = st.ents.find(x => x.n === entName); if (!e) return false; setAttr(e, attrName, val); });
}
async function editTime() {
    const st0 = findState().state;
    const val = await ask('Игровое время в формате <b>ГГГГ-ММ-ДД ЧЧ:ММ</b><br><small>Расписание и таймеры будут перемотаны без срабатывания пропущенных.</small>', st0.time, 1);
    if (val === null) return;
    if (!parseT(val)) { toast('error', 'Не понял дату. Пример: 1566-09-02 19:41'); return; }
    await mutate(st => { st.time = fmtT(parseT(val)); st.pend = []; processEvents(st, false); processTimers(st, false); });
}
async function editImage(entName) {
    const cur = findState().state.ents.find(x => x.n === entName);
    if (!cur) return;
    const val = await ask(`Адрес картинки для «${esc(entName)}» (http… или /user/images/…). Пустая строка — вернуть исходную.`, imgOf(cur), 1);
    if (val === null) return;
    await setImg(entName, val.trim());
}
async function newEntity() {
    const name = await ask('Имя новой сущности (например: «Липка — живая кукла»)', '', 1);
    if (!name || !name.trim()) return;
    const tplNames = S.creation_templates.map((t, i) => `${i + 1} — ${t.title}`).join('<br>');
    const pick = await ask(`Шаблон (номер):<br>${tplNames}`, '1', 1);
    if (pick === null) return;
    const tpl = S.creation_templates[(parseInt(pick, 10) || 1) - 1] || S.creation_templates[0];
    await mutate(st => { if (findEnt(st, name)) return false; createEnt(st, name, tpl.title); });
    openEnts.add(name.trim());
    cfg().tab = tabForGroup(tpl.target_group);
    refreshAll();
}
async function newMechanic() {
    const name = await ask('Название новой механики или закладки (например: «Закладка: Амброзия»)', '', 1);
    if (!name || !name.trim()) return;
    const nm = name.trim();
    await mutate(st => { if (findEnt(st, nm)) return false; createEnt(st, nm, 'Механика / Закладка', 'Механики'); });
    openEnts.add(nm);
    cfg().tab = 'mechs';
    saveCfg();
    refreshAll();
}
async function moveEnt(entName) {
    const cur = findState().state.ents.find(e => e.n === entName);
    if (!cur || cur.p) return;
    const groups = [
        ['Characters', 'Персонажи'],
        ['Предметы', 'Предметы'],
        ['Механики', 'Механики'],
        ['Таймеры', 'Таймеры'],
        ['Локации', 'Локации'],
        ['Quests', 'Задания (вкладка «Мир»)'],
        ['Спутники и творения', 'Спутники и творения (вкладка «Мир»)'],
    ];
    const defIdx = Math.max(1, groups.findIndex(g => g[0] === cur.g) + 1);
    const list = groups.map((g, i) => `${i + 1} — ${g[1]}`).join('<br>');
    const pick = await ask(`В какую вкладку перенести карточку «${esc(entName)}»?<br>${list}`, String(defIdx), 1);
    if (pick === null) return;
    const target = groups[(parseInt(pick, 10) || 0) - 1];
    if (!target || target[0] === cur.g) return;
    await mutate(st => { const e = st.ents.find(x => x.n === entName); if (!e) return false; e.g = target[0]; });
    openEnts.add(entName);
    cfg().tab = tabForGroup(target[0]);
    saveCfg();
    refreshAll();
    toast('success', `Перенесено во вкладку «${target[1]}»`);
}
async function addTimer() {
    const st0 = findState().state;
    const name = await ask('Название нового таймера (например: «Амброзия-Лили: стадия 3»)', '', 1);
    if (!name || !name.trim()) return;
    const d0 = parseT(st0.time);
    const defUntil = d0 ? fmtT(new Date(d0.getTime() + 3600000)) : st0.time;
    const until = await ask('Когда сработает (формат <b>ГГГГ-ММ-ДД ЧЧ:ММ</b>):', defUntil, 1);
    if (!until || !parseT(until)) { if (until !== null) toast('error', 'Неверный формат даты. Пример: 1566-09-01 11:06'); return; }
    const note = await ask('Что должно произойти по истечении срока (необязательно):', '', 3);
    if (note === null) return;
    await mutate(st => {
        st.tm = (st.tm || []).filter(x => x.n.toLowerCase() !== name.trim().toLowerCase());
        st.tm.push({ n: name.trim().slice(0, 80), u: fmtT(parseT(until)), d: String(note || '').trim().slice(0, 300) });
        st.tm.sort((a, b) => (a.u < b.u ? -1 : 1));
    });
}
async function editTimer(idx) {
    const st0 = findState().state;
    const t = st0.tm?.[idx];
    if (!t) return;
    const until = await ask(`Срок таймера «${esc(t.n)}» (формат <b>ГГГГ-ММ-ДД ЧЧ:ММ</b>):`, t.u, 1);
    if (until === null) return;
    if (!parseT(until)) { toast('error', 'Неверный формат даты. Пример: 1566-09-01 11:06'); return; }
    const note = await ask(`Описание таймера «${esc(t.n)}»:`, t.d || '', 3);
    if (note === null) return;
    await mutate(st => {
        if (!st.tm?.[idx]) return false;
        st.tm[idx].u = fmtT(parseT(until));
        st.tm[idx].d = String(note || '').trim().slice(0, 300);
        st.tm.sort((a, b) => (a.u < b.u ? -1 : 1));
    });
}
async function delTimer(idx) {
    const t = findState().state.tm?.[idx];
    if (!t) return;
    if (!await C().callGenericPopup(`Удалить таймер «${esc(t.n)}»?`, C().POPUP_TYPE.CONFIRM)) return;
    await mutate(st => { if (!st.tm?.[idx]) return false; st.tm.splice(idx, 1); });
}
async function stateJson() {
    const f = findState();
    const val = await ask('Состояние мира (JSON). Можно править вручную или сохранить копию в файл. Поля: time, mood, loc, ents[{n — имя, g — группа, p — игрок, a — атрибуты}], log — хроника по ходам, sum — сводки периодов, tm — таймеры.', JSON.stringify(f.state, null, 1), 22);
    if (val === null) return;
    let st;
    try { st = JSON.parse(val); if (!Array.isArray(st.ents)) throw new Error('нет списка ents'); } catch (e) { toast('error', 'Некорректный JSON: ' + e.message); return; }
    norm(st);
    if (st.time !== f.state.time) { st.pend = []; processEvents(st, false); processTimers(st, false); }
    await writeState(st);
    refreshAll();
}
async function importDialog() {
    const val = await ask('<b>Умный импорт.</b> Вставьте текст из другой игры: содержимое карточек персонажей, сводки, пересказ событий. Техническая модель разложит данные по карточкам, создаст недостающих персонажей и выставит время. Большие объёмы вносите частями.', '', 18);
    if (!val || !val.trim()) return;
    await queueUpdate(() => smartImport(val));
}
function helpDialog() {
    const c = C();
    const rows = S.slash_commands.map(x => `<tr><td><code>/${esc(x.name)}</code></td><td>${x.mode === 'aside' ? 'сводка' : 'сюжет'}</td><td>${esc(x.description)}</td></tr>`).join('');
    c.callGenericPopup(`<div class='hw-aside'><h3>Команды игры</h3><p>Вводятся в поле сообщения, например <code>/осмотр Лили</code>. «Сюжет» — действие в истории; «сводка» — справка во всплывающем окне, время не идёт.</p><table>${rows}</table><p><code>/фото</code> — нарисовать текущую сцену; <code>/хроника</code> — долгая память игры; <code>/hw-update</code> — пересчитать карточки по последнему ходу; <code>/hw-portraits</code> — портреты всем персонажам без картинки; <code>/hw-state</code> — состояние (JSON); <code>/hw-import</code> — умный импорт.</p></div>`, c.POPUP_TYPE.TEXT, '', { wide: true, large: true, allowVerticalScrolling: true, okButton: 'Закрыть' });
}
function memoryDialog() {
    const c = C(), st = findState().state;
    const sums = st.sum.map(x => `<p><b>${esc(stamp(x.a))} — ${esc(stamp(x.b))}</b><br>${esc(sub(x.s))}</p>`).join('') || '<p><i>Пока нет: сводки появляются, когда записей по ходам накапливается много.</i></p>';
    const logs = st.log.map(x => `<tr><td style='white-space:nowrap'>${esc(stamp(x.t))}</td><td>${esc(sub(x.s))}</td></tr>`).join('') || '<tr><td>—</td><td><i>Записей ещё нет.</i></td></tr>';
    const arcN = (c.chatMetadata?.hw_arc || []).length, rec = recallList();
    const arcHtml = `<h4>Архив подробностей</h4><p>Записей в архиве: ${arcN}. Сюда попадают записи по ходам, когда они сжимаются в сводку периода; рассказчик получает из архива те, что перекликаются с последними сообщениями.</p>` + (rec.length ? `<p>Сейчас всплывают:</p><table>${rec.map(x => `<tr><td style='white-space:nowrap'>${esc(stamp(x.t))}</td><td>${esc(sub(x.s))}</td></tr>`).join('')}</table>` : '');
    c.callGenericPopup(`<div class='hw-aside'><h3>Хроника игры</h3><p>Долгая память: после каждого хода техническая модель записывает, что произошло; старые записи сжимаются в сводки периодов. Рассказчик получает хронику вместо старых сообщений. Править записи можно через «Состояние (JSON)» в настройках движка (поля log и sum).</p><h4>Сводки периодов</h4>${sums}<h4>Записи по ходам</h4><table>${logs}</table>${arcHtml}</div>`, c.POPUP_TYPE.TEXT, '', { wide: true, large: true, allowVerticalScrolling: true, okButton: 'Закрыть' });
}
// ---------- редактор сценария: шаблоны карточек и стартовые карточки ----------
function cleanScn(W) {
    const num = (v, d) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : Number(v));
    const attrs = (list, isEnt, groupName) => {
        const seen = new Set(), out = [];
        for (const a of Array.isArray(list) ? list : []) {
            const name = String(a?.name ?? '').trim();
            if (!name || seen.has(name)) continue;
            seen.add(name);
            const o = { ...a, name, type: a.type === 'number' ? 'number' : 'text', rule: String(a.rule ?? ''), hidden: !!a.hidden };
            delete o._o;
            if (o.type === 'number') { o.min = num(a.min, 0); o.max = Math.max(o.min + 1, num(a.max, 10)); o.value = clamp(num(a.value, o.min), o.min, o.max); }
            else { o.min = null; o.max = null; o.value = String(a.value ?? ''); }
            const grpVal = String(a.group ?? '').trim();
            if (grpVal) o.group = grpVal;
            else if (isEnt) o.group = defaultAttrGroup({ g: groupName }, name) || 'Прочее';
            out.push(o);
        }
        return out;
    };
    const templates = [], entities = [], tn = new Set(), en = new Set();
    for (const t of Array.isArray(W?.templates) ? W.templates : []) {
        const title = String(t?.title ?? '').trim();
        if (!title || tn.has(title)) continue;
        tn.add(title);
        const tg = String(t.target_group ?? '').trim() || title;
        const o = { ...t, title, target_group: tg, name_source: String(t.name_source ?? ''), trigger: String(t.trigger ?? ''), delete_trigger: String(t.delete_trigger ?? ''), attributes: attrs(t.attributes, false, tg) };
        delete o._o;
        if (o.attributes.length) templates.push(o);
    }
    for (const e of Array.isArray(W?.entities) ? W.entities : []) {
        const name = String(e?.name ?? '').trim();
        if (!name || en.has(name)) continue;
        en.add(name);
        const eg = String(e.group ?? '').trim() || 'Characters';
        const o = { ...e, name, group: eg, is_player: !!e.is_player, image: String(e.image ?? '').trim(), attributes: attrs(e.attributes, true, eg) };
        delete o._o;
        entities.push(o);
    }
    if (!templates.length) throw new Error('нужен хотя бы один шаблон с полями');
    if (!entities.length) throw new Error('нужна хотя бы одна стартовая карточка');
    const pl = entities.filter(e => e.is_player);
    if (!pl.length) (entities.find(e => e.group === 'Characters') || entities[0]).is_player = true;
    else pl.slice(1).forEach(e => { e.is_player = false; });
    return { templates, entities };
}
// перенос правок шаблонов и стартовых карточек в текущую игру: группы, переименования полей, новые поля
async function syncCards(ren, grp, wasBase) {
    let n = 0;
    await mutate(st => {
        for (const e of st.ents) {
            const baseEnt = findBaseEnt(e);
            const base = !!baseEnt;
            if (!base && (e.p || wasBase.has(e.n))) continue;
            if (!base) for (const g of grp) if (e.g === g.from) { e.g = g.to; n++; }
            for (const r of ren) {
                const hit = r.ent ? (base && (r.ent === e.n || r.ent === baseEnt?.name)) : (!e.p && r.group === e.g);
                if (hit && r.from in e.a && !(r.to in e.a)) {
                    e.a = Object.fromEntries(Object.entries(e.a).map(([k, v]) => [k === r.from ? r.to : k, v]));
                    if (e.m && r.from in e.m) { e.m[r.to] = e.m[r.from]; delete e.m[r.from]; }
                    n++;
                }
            }
            for (const m of metaFor(e)) if (!(m.name in e.a)) { e.a[m.name] = m.value ?? ''; n++; }
        }
    });
    return n;
}
async function saveScn(scn, ren, grp) {
    const wasBase = new Set(S.entities.map(e => e.name));
    cfg().scn = deepRn(scn, compileNames(invertNames(activeNames())), false);
    saveCfg();
    try { await C().saveSettings?.(); } catch (e) { /* noop */ }
    applyScenario();
    let n = 0;
    if (isActive()) n = await syncCards(ren || [], grp || [], wasBase); else refreshAll();
    toast('success', 'Шаблоны и стартовые карточки сохранены' + (n ? `. В карточках текущей игры обновлено полей: ${n}` : ''));
}
function syncTemplateToStarters(W, tpl) {
    const tg = String(tpl?.target_group ?? '').trim();
    if (!tg) return 0;
    let added = 0;
    for (const ent of W.entities) {
        if (ent.is_player || String(ent.group ?? '').trim() !== tg) continue;
        for (const ta of tpl.attributes) {
            const nm = String(ta?.name ?? '').trim();
            if (!nm) continue;
            const existing = ent.attributes.find(x => String(x?.name ?? '').trim() === nm);
            if (!existing) {
                ent.attributes.push({
                    group: String(ta.group ?? '').trim() || defaultAttrGroup({ g: tg }, nm) || 'Прочее',
                    name: nm,
                    type: ta.type === 'number' ? 'number' : 'text',
                    min: ta.min ?? null,
                    max: ta.max ?? null,
                    value: ta.value ?? '',
                    rule: ta.rule ?? '',
                    hidden: !!ta.hidden,
                });
                added++;
            } else {
                if (ta.group && !existing.group) existing.group = ta.group;
                if (ta.rule && !existing.rule) existing.rule = ta.rule;
            }
        }
    }
    return added;
}
async function editorDialog() {
    const c = C();
    const W = { templates: clone(S.creation_templates), entities: clone(S.entities) };
    for (const t of W.templates) { t._o = t.target_group; for (const a of t.attributes) a._o = a.name; }
    for (const e of W.entities) { e._o = e.name; for (const a of e.attributes) a._o = a.name; }
    let sel = 't0';
    let syncTplOnSave = true;
    const root = document.createElement('div');
    root.className = 'hw-ed';
    const isT = () => sel[0] === 't';
    const list = () => (isT() ? W.templates : W.entities);
    const item = () => list()[Number(sel.slice(1))];
    const optT = (t) => `${t.title || '(без названия)'} — полей: ${t.attributes.length}`;
    const optE = (e) => `${e.name || '(без имени)'}${e.is_player ? ' — герой игрока' : ''} — полей: ${e.attributes.length}`;
    const inp = (label, key, val, rows) => `<label>${label}</label>` + (rows ? `<textarea class='text_pole' rows='${rows}' data-f='${key}'>${esc(val ?? '')}</textarea>` : `<input class='text_pole' data-f='${key}' value='${esc(val ?? '')}'>`);
    const flushDom = () => {
        const it = item();
        if (!it) return;
        root.querySelectorAll('[data-f]').forEach(el => {
            it[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
        });
        root.querySelectorAll('.hw-ed-attr[data-i]').forEach(box => {
            const a = it.attributes[Number(box.dataset.i)];
            if (!a) return;
            box.querySelectorAll('[data-a]').forEach(el => {
                a[el.dataset.a] = el.type === 'checkbox' ? el.checked : el.value;
            });
        });
        const scb = root.querySelector(`input[data-ed='sync-tpl']`);
        if (scb) syncTplOnSave = !!scb.checked;
    };
    const draw = () => {
        const it = item(), T = isT();
        let h = `<h3>Шаблоны и стартовые карточки</h3>`
            + `<p class='hw-ed-note'>Правки шаблонов действуют сразу в текущей игре и новых чатах. Включённая галочка синхронизации ниже автоматически переносит новые поля шаблона (например, «Новый персонаж (NPC)») и в стартовые карточки той же группы (семью героя). Поля можно раскладывать по сворачиваемым разделам («Профиль», «Личность», «Динамика», «Тело и интим») и скрывать от игрока во время игры (ИИ продолжит их учитывать).</p>`
            + `<datalist id='hw-ed-grps'><option value='Профиль'><option value='Личность'><option value='Динамика'><option value='Тело и интим'><option value='Секреты'><option value='Прочее'></datalist>`
            + `<div class='hw-ed-top'><select class='text_pole' data-ed='sel'>`
            + `<optgroup label='Шаблоны новых карточек'>${W.templates.map((t, i) => `<option value='t${i}'${sel === 't' + i ? ' selected' : ''}>${esc(optT(t))}</option>`).join('')}</optgroup>`
            + `<optgroup label='Стартовые карточки новой игры'>${W.entities.map((e, i) => `<option value='e${i}'${sel === 'e' + i ? ' selected' : ''}>${esc(optE(e))}</option>`).join('')}</optgroup></select>`
            + `<div class='menu_button' data-ed='tpl-add'>+ Шаблон</div><div class='menu_button' data-ed='ent-add'>+ Стартовая карточка</div><div class='menu_button' data-ed='copy'>Копия</div><div class='menu_button' data-ed='del'>Удалить</div></div>`;
        if (it) {
            if (T) {
                h += inp('Название шаблона', 'title', it.title)
                    + inp('Группа (Characters = «Персонажи», Quests = «Задания», Локации, Предметы, Механики)', 'target_group', it.target_group)
                    + inp('Откуда брать имя карточки', 'name_source', it.name_source)
                    + inp('Когда создавать карточку — инструкция технической модели', 'trigger', it.trigger, 3)
                    + inp('Когда удалять карточку', 'delete_trigger', it.delete_trigger, 2)
                    + `<div class='hw-ed-sync'><label class='checkbox_label'><input type='checkbox' data-ed='sync-tpl'${syncTplOnSave ? ' checked' : ''}> Добавлять новые поля шаблона также в стартовые карточки этой группы (семья и др.)</label>`
                    + `<div class='menu_button' data-ed='tpl-push' title='Сразу скопировать недостающие поля этого шаблона во все стартовые карточки той же группы'>Раздать поля в стартовые карточки сейчас</div></div>`;
            } else {
                h += inp('Имя карточки', 'name', it.name)
                    + inp('Группа (Characters = «Персонажи», Quests = «Задания»)', 'group', it.group)
                    + inp('Картинка — ссылка (можно оставить пустой и нарисовать портрет уже в игре)', 'image', it.image)
                    + `<label class='checkbox_label'><input type='checkbox' data-f='is_player'${it.is_player ? ' checked' : ''}> Это герой игрока (его карточка — на вкладке «Игрок» и в HUD)</label>`;
            }
            const curGroup = T ? it.target_group : it.group;
            h += `<h4>Поля карточки <small>${it.attributes.length}</small></h4>` + it.attributes.map((a, i) => {
                const numb = a.type === 'number';
                const grpPh = defaultAttrGroup({ g: curGroup }, a.name) || 'Раздел';
                return `<div class='hw-ed-attr${a.hidden ? ' hw-ed-hid' : ''}' data-i='${i}'><div class='hw-ed-row'><b>${i + 1}</b><input class='text_pole hw-ed-name' data-a='name' value='${esc(a.name ?? '')}' placeholder='Название поля'>`
                    + `<input class='text_pole hw-ed-grp' list='hw-ed-grps' data-a='group' value='${esc(a.group ?? '')}' placeholder='${esc(grpPh)}' title='Сворачиваемый раздел карточки (Профиль, Личность, Динамика, Тело и интим…)'>`
                    + `<select class='text_pole hw-ed-type' data-a='type' title='Текст или числовая шкала с полоской'><option value='text'${numb ? '' : ' selected'}>текст</option><option value='number'${numb ? ' selected' : ''}>шкала</option></select>`
                    + (numb ? `<input class='text_pole hw-ed-num' type='number' data-a='min' value='${esc(a.min ?? 0)}' title='Минимум'><input class='text_pole hw-ed-num' type='number' data-a='max' value='${esc(a.max ?? 10)}' title='Максимум'>` : '')
                    + `<label class='checkbox_label' title='Скрыть это поле от игрока во время игры (ИИ всё равно видит и обновляет его)'><input type='checkbox' data-a='hidden'${a.hidden ? ' checked' : ''}> Скрыто</label>`
                    + (!T && it.is_player ? `<label class='checkbox_label' title='Показывать это поле в HUD слева'><input type='checkbox' data-a='hud'${a.hud ? ' checked' : ''}> HUD</label>` : '')
                    + `<span class='hw-ed-btns'><i class='fa-solid fa-arrow-up' data-ed='attr-up' title='Выше'></i><i class='fa-solid fa-arrow-down' data-ed='attr-down' title='Ниже'></i><i class='fa-solid fa-trash-can' data-ed='attr-del' title='Удалить поле'></i></span></div>`
                    + `<textarea class='text_pole' rows='2' data-a='rule' placeholder='Условие заполнения / правило для технической модели'>${esc(a.rule ?? '')}</textarea>`
                    + `<textarea class='text_pole' rows='${T ? 1 : 3}' data-a='value' placeholder='${T ? 'Значение по умолчанию (обычно пусто — поле заполнит техническая модель)' : 'Стартовое значение'}'>${esc(a.value ?? '')}</textarea></div>`;
            }).join('') + `<div class='menu_button' data-ed='attr-add'>+ Поле</div>`;
        }
        root.innerHTML = h;
    };
    const onFieldEdit = (ev) => {
        const t = ev.target, it = item();
        if (!it) return;
        if (t.dataset.ed === 'sync-tpl') { syncTplOnSave = !!t.checked; return; }
        if (t.dataset.ed) return;
        const val = t.type === 'checkbox' ? t.checked : t.value;
        if (t.dataset.f) {
            it[t.dataset.f] = val;
            if (t.dataset.f === 'is_player' && val) W.entities.forEach(e => { if (e !== it) e.is_player = false; });
            const o = root.querySelector(`select[data-ed='sel'] option[value='${sel}']`);
            if (o) o.textContent = isT() ? optT(it) : optE(it);
        } else if (t.dataset.a) {
            const box = t.closest('[data-i]');
            const a = it.attributes[Number(box?.dataset.i)];
            if (a) {
                a[t.dataset.a] = val;
                if (t.dataset.a === 'hidden' && box) box.classList.toggle('hw-ed-hid', !!val);
            }
        }
    };
    root.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.stopPropagation(); });
    root.addEventListener('input', onFieldEdit);
    root.addEventListener('change', (ev) => {
        const t = ev.target;
        if (t.dataset.ed === 'sel') { flushDom(); sel = t.value; draw(); return; }
        onFieldEdit(ev);
        if (t.dataset.a === 'type' || t.dataset.f === 'is_player') draw();
    });
    root.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-ed]');
        if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
        flushDom();
        const it = item(), i = Number(b.closest('[data-i]')?.dataset.i), A = it?.attributes || [];
        switch (b.dataset.ed) {
            case 'tpl-add': W.templates.push({ title: `Новый шаблон ${W.templates.length + 1}`, trigger: '', target_group: 'Новая группа', name_source: 'название', delete_trigger: '', attributes: [{ name: 'Описание', group: 'Профиль', type: 'text', value: '', rule: '', hidden: false, min: null, max: null }] }); sel = 't' + (W.templates.length - 1); break;
            case 'tpl-push': {
                if (!isT() || !it) return;
                const n = syncTemplateToStarters(W, it);
                toast('info', n ? `Добавлено полей в стартовые карточки группы: ${n} (нажмите «Сохранить» для применения)` : 'Все поля этого шаблона уже есть в стартовых карточках группы');
                draw();
                return;
            }
            case 'ent-add': {
                const tpl = W.templates.find(t => t.target_group === 'Characters') || W.templates[0];
                W.entities.push({ group: tpl.target_group, name: `Новый персонаж ${W.entities.length + 1}`, is_player: false, image: '', attributes: clone(tpl.attributes).map(a => { delete a._o; return { group: a.group || defaultAttrGroup({ g: tpl.target_group }, a.name) || 'Профиль', ...a }; }) });
                sel = 'e' + (W.entities.length - 1);
                break;
            }
            case 'copy': {
                if (!it) return;
                const cp = clone(it);
                delete cp._o;
                cp.attributes.forEach(a => { delete a._o; });
                if (isT()) cp.title += ' (копия)'; else { cp.name += ' (копия)'; cp.is_player = false; }
                list().push(cp);
                sel = sel[0] + (list().length - 1);
                break;
            }
            case 'del':
                if (!it) return;
                if (list().length < 2) { toast('warning', 'Нельзя удалить последнюю запись'); return; }
                if (!isT() && it.is_player) { toast('warning', 'Сначала отметьте героем игрока другую карточку'); return; }
                list().splice(Number(sel.slice(1)), 1);
                sel = sel[0] + '0';
                break;
            case 'attr-add': A.push({ group: A[A.length - 1]?.group || 'Динамика', name: '', type: 'text', value: '', rule: '', hidden: false, min: null, max: null }); break;
            case 'attr-up': if (i > 0) [A[i - 1], A[i]] = [A[i], A[i - 1]]; break;
            case 'attr-down': if (i < A.length - 1) [A[i + 1], A[i]] = [A[i], A[i + 1]]; break;
            case 'attr-del': A.splice(i, 1); break;
            default: return;
        }
        draw();
        if (b.dataset.ed === 'attr-add') [...root.querySelectorAll('.hw-ed-attr')].pop()?.querySelector('.hw-ed-name')?.focus();
    });
    draw();
    const r = await c.callGenericPopup(root, c.POPUP_TYPE.CONFIRM, '', { wide: true, large: true, allowVerticalScrolling: true, okButton: 'Сохранить', cancelButton: 'Отмена' });
    if (!r) return;
    flushDom();
    if (syncTplOnSave) {
        for (const t of W.templates) {
            const newOnly = { ...t, attributes: t.attributes.filter(a => !a._o && String(a?.name ?? '').trim()) };
            if (newOnly.attributes.length) syncTemplateToStarters(W, newOnly);
        }
    }
    const ren = [], grp = [];
    const nm = (a) => String(a.name ?? '').trim();
    for (const t of W.templates) {
        const g = String(t.target_group ?? '').trim() || String(t.title ?? '').trim();
        if (t._o && g && t._o !== g && !W.templates.some(x => x !== t && String(x.target_group ?? '').trim() === t._o)) grp.push({ from: t._o, to: g });
        for (const a of t.attributes) if (a._o && nm(a) && a._o !== nm(a)) ren.push({ group: g, from: a._o, to: nm(a) });
    }
    for (const e of W.entities) for (const a of e.attributes) if (e._o && a._o && nm(a) && a._o !== nm(a)) ren.push({ ent: e._o, from: a._o, to: nm(a) });
    let scn;
    try { scn = cleanScn(W); } catch (e) { toast('error', 'Не сохранено: ' + e.message); return; }
    await saveScn(scn, ren, grp);
}
async function scenarioJson() {
    const val = await ask('Шаблоны (templates) и стартовые карточки (entities) в виде JSON — для резервной копии, переноса на другой компьютер или правки в текстовом редакторе.', JSON.stringify({ templates: S.creation_templates, entities: S.entities }, null, 1), 22);
    if (val === null) return;
    let scn;
    try { scn = cleanScn(JSON.parse(val)); } catch (e) { toast('error', 'Не сохранено: ' + e.message); return; }
    await saveScn(scn, [], []);
}
async function resetScn() {
    const c = C();
    if (!cfg().scn) { toast('info', 'Шаблоны и стартовые карточки и так исходные'); return; }
    if (!await c.callGenericPopup('Вернуть исходные шаблоны и стартовые карточки сценария? Ваши правки из редактора будут удалены. Карточки текущей игры не изменятся.', c.POPUP_TYPE.CONFIRM)) return;
    cfg().scn = null;
    saveCfg();
    applyScenario();
    refreshAll();
    toast('success', 'Возвращены исходные шаблоны и стартовые карточки');
}
async function attrConfigDialog(entName, existingAttrName = null) {
    const c = C();
    const ent = findState().state.ents.find(x => x.n === entName);
    if (!ent) return;
    const isNew = !existingAttrName;
    const curItem = isNew ? null : attrList(ent).find(a => a.name === existingAttrName);
    const initName = isNew ? '' : existingAttrName;
    const initGroup = isNew ? (ent.g === 'Characters' ? 'Динамика' : '') : (curItem?.meta?.group || '');
    const initRule = isNew ? '' : (curItem?.meta?.rule || '');
    const initVal = isNew ? '' : String(ent.a[existingAttrName] ?? '');
    const initHid = isNew ? false : !!curItem?.meta?.hidden;

    const root = document.createElement('div');
    root.className = 'hw-ed';
    root.innerHTML = `<h3>${isNew ? `Новое поле в «${esc(entName)}»` : `Настройки поля «${esc(existingAttrName)}»`}</h3>`
        + `<datalist id='hw-attr-grps'><option value='Профиль'><option value='Личность'><option value='Динамика'><option value='Тело и интим'><option value='Секреты'><option value='Прочее'></datalist>`
        + `<label>Название поля</label><input class='text_pole' data-k='name' value='${esc(initName)}' placeholder='например: Информированность'>`
        + `<label>Раздел / группа (для сворачивания)</label><input class='text_pole' list='hw-attr-grps' data-k='group' value='${esc(initGroup)}' placeholder='Профиль, Личность, Динамика, Тело и интим…'>`
        + `<label>Условие заполнения (правило для технической модели ИИ)</label><textarea class='text_pole' rows='3' data-k='rule' placeholder='Что, когда и в каком формате ИИ обязан записывать в это поле'>${esc(initRule)}</textarea>`
        + `<label>Текущее значение</label><textarea class='text_pole' rows='4' data-k='value' placeholder='Значение поля'>${esc(initVal)}</textarea>`
        + `<label class='checkbox_label'><input type='checkbox' data-k='hidden'${initHid ? ' checked' : ''}> Скрыть эту характеристику от игрока во время игры (ИИ продолжит её видеть и обновлять)</label>`;
    root.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') ev.stopPropagation(); });

    const r = await c.callGenericPopup(root, c.POPUP_TYPE.CONFIRM, '', { wide: true, allowVerticalScrolling: true, okButton: 'Сохранить', cancelButton: 'Отмена' });
    if (!r) return;
    const nm = String(root.querySelector(`[data-k='name']`)?.value ?? '').trim();
    const grp = String(root.querySelector(`[data-k='group']`)?.value ?? '').trim();
    const rule = String(root.querySelector(`[data-k='rule']`)?.value ?? '').trim();
    const val = String(root.querySelector(`[data-k='value']`)?.value ?? '');
    const hid = !!root.querySelector(`[data-k='hidden']`)?.checked;
    if (!nm) { toast('warning', 'Название поля не может быть пустым'); return; }
    let err = '';
    await mutate(st => {
        const e = st.ents.find(x => x.n === entName);
        if (!e) return false;
        if (isNew && nm in e.a) { err = 'Такое поле в карточке уже есть'; return false; }
        if (!isNew && nm !== existingAttrName && nm in e.a) { err = 'Поле с таким названием уже есть'; return false; }
        e.m = (e.m && typeof e.m === 'object') ? e.m : {};
        if (!isNew && nm !== existingAttrName) {
            e.a = Object.fromEntries(Object.entries(e.a).map(([k, v]) => [k === existingAttrName ? nm : k, v]));
            if (existingAttrName in e.m) { e.m[nm] = e.m[existingAttrName]; delete e.m[existingAttrName]; }
        }
        setAttr(e, nm, val);
        const meta = { ...(e.m[nm] || {}), rule, hidden: hid };
        if (grp) meta.group = grp; else delete meta.group;
        e.m[nm] = meta;
    });
    if (err) toast('warning', err);
    else if (hid && !cfg().showHidden && !revealedEnts.has(entName)) {
        toast('info', `Поле «${nm}» скрыто во время игры. Чтобы заглянуть — нажмите «Скрыто» внизу карточки.`);
    }
}
async function addAttr(entName) { return attrConfigDialog(entName, null); }
async function editAttrConfig(entName, attrName) { if (attrName) return attrConfigDialog(entName, attrName); }
async function toggleAttrHidden(entName, attrName) {
    if (!attrName) return;
    let nextHid = false;
    await mutate(st => {
        const e = st.ents.find(x => x.n === entName);
        if (!e) return false;
        const cur = attrList(e).find(a => a.name === attrName);
        nextHid = !cur?.meta?.hidden;
        e.m = (e.m && typeof e.m === 'object') ? e.m : {};
        e.m[attrName] = { ...(e.m[attrName] || {}), hidden: nextHid };
    });
    toast('info', nextHid
        ? `Поле «${attrName}» скрыто во время игры (ИИ продолжит его учитывать)`
        : `Поле «${attrName}» снова видимо в карточке`);
}
async function addLocTab(entName) {
    const raw = await ask(`Название новой вкладки в локации «${esc(entName)}»<br><small>Например: «Конюшня», «Сад» или сразу с подвкладкой через слэш: «Дом / Кабинет».</small>`, '', 1);
    const nm = String(raw ?? '').trim().replace(/\s*\/\s*/g, ' / ');
    if (!nm) return;
    let ok = false;
    await mutate(st => {
        const e = st.ents.find(x => x.n === entName);
        if (!e || nm in e.a) return false;
        e.a[nm] = '';
        ok = true;
    });
    if (!ok) { toast('warning', 'Такая вкладка или раздел уже есть'); return; }
    const parts = nm.split(' / ');
    locNav.set(entName, { tab: parts[0], sub: parts.slice(1).join(' / ') });
    refreshAll();
    await editAttr(entName, nm);
}
async function addLocSubTab(entName, tabName) {
    const raw = await ask(`Новая подвкладка внутри «${esc(tabName)}» (локация «${esc(entName)}»)<br><small>Например: «1-й этаж», «2-й этаж», «Комната Рушана», «Парная».</small>`, '', 1);
    const subNm = String(raw ?? '').trim().replace(/\s*\/\s*/g, ' — ');
    if (!subNm) return;
    const fullKey = `${tabName} / ${subNm}`;
    let ok = false;
    await mutate(st => {
        const e = st.ents.find(x => x.n === entName);
        if (!e || fullKey in e.a) return false;
        // если у вкладки раньше был один плоский текст, бережно переносим его в подвкладку «Общее»
        if (tabName in e.a) {
            const oldVal = e.a[tabName];
            const rebuilt = {};
            for (const [k, v] of Object.entries(e.a)) {
                if (k === tabName) {
                    if (String(oldVal ?? '').trim()) rebuilt[`${tabName} / Общее`] = oldVal;
                    rebuilt[fullKey] = '';
                } else rebuilt[k] = v;
            }
            e.a = rebuilt;
        } else {
            e.a[fullKey] = '';
        }
        ok = true;
    });
    if (!ok) { toast('warning', 'Такая подвкладка уже существует'); return; }
    locNav.set(entName, { tab: tabName, sub: subNm });
    refreshAll();
    await editAttr(entName, fullKey);
}
async function renameAttr(entName, attrName) {
    const raw = await ask(`Новое название раздела в «${esc(entName)}»<br><small>Используйте « / » для вложенности «Вкладка / Подвкладка» (например: Дом / 2-й этаж).</small>`, attrName, 1);
    const nn = String(raw ?? '').trim().replace(/\s*\/\s*/g, ' / ');
    if (!nn || nn === attrName) return;
    let ok = false;
    await mutate(st => {
        const e = st.ents.find(x => x.n === entName);
        if (!e || !(attrName in e.a) || nn in e.a) return false;
        e.a = Object.fromEntries(Object.entries(e.a).map(([k, v]) => [k === attrName ? nn : k, v]));
        ok = true;
    });
    if (!ok) { toast('warning', 'Раздел с таким названием уже есть'); return; }
    const parts = nn.split(' / ');
    locNav.set(entName, { tab: parts[0], sub: parts.slice(1).join(' / ') });
    refreshAll();
}
async function delAttr(entName, attrName) {
    const c = C();
    if (!attrName || !await c.callGenericPopup(`Убрать поле «${esc(attrName)}» из карточки «${esc(entName)}»?`, c.POPUP_TYPE.CONFIRM)) return;
    await mutate(st => { const e = st.ents.find(x => x.n === entName); if (!e) return false; delete e.a[attrName]; if (e.m) delete e.m[attrName]; });
}
function updateLast() {
    const idx = lastNarrIdx();
    if (idx > 0) return queueUpdate(() => doUpdate(idx));
    toast('info', 'Нет ответа рассказчика, по которому можно пересчитать карточки');
    return Promise.resolve();
}
async function sendText(text, onlyFill) {
    const ta = document.getElementById('send_textarea');
    if (!ta) return;
    ta.value = text;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    if (!onlyFill) document.getElementById('send_but')?.click();
    else ta.focus();
}
function openSettings() {
    const drawer = document.getElementById('hw_settings');
    if (!drawer) return;
    if (!$('#rm_extensions_block').hasClass('openDrawer')) $('#extensions-settings-button .drawer-toggle').trigger('click');
    const content = drawer.querySelector('.inline-drawer-content');
    if (content && getComputedStyle(content).display === 'none') drawer.querySelector('.inline-drawer-toggle')?.click();
    setTimeout(() => drawer.scrollIntoView({ block: 'start' }), 400);
}
async function switchProfile(id) {
    const p = (C().extensionSettings?.connectionManager?.profiles || []).find(x => x.id === id);
    if (!p) return;
    try { await C().executeSlashCommandsWithOptions('/profile ' + String(p.name).replace(/[|{}]/g, ' ')); toast('success', 'Модель рассказчика: ' + p.name); }
    catch (e) { toast('error', 'Не удалось переключить профиль: ' + (e?.message || e)); }
    refreshSoon();
}
function startDrag(ev) {
    if (narrow()) return;
    const el = document.getElementById('hw-left');
    const r = el.getBoundingClientRect();
    const dx = ev.clientX - r.left, dy = ev.clientY - r.top;
    let moved = false;
    const move = (e) => { moved = true; cfg().hudPos = { x: Math.round(e.clientX - dx), y: Math.round(e.clientY - dy) }; applyLayout(); };
    const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.body.classList.remove('hw-drag');
        if (moved) saveCfg();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.body.classList.add('hw-drag');
    ev.preventDefault();
}

// ---------- команды ----------
async function runStory(cmd, value) {
    const text = `/${cmd.name}${value ? ' ' + value : ''}`;
    const mod = await import('../../../../script.js');
    await mod.sendMessageAsUser(text, '');
    await C().executeSlashCommandsWithOptions('/trigger');
}
async function runAside(cmd, value) {
    const c = C(), s = cfg();
    toast('info', `Готовлю сводку /${cmd.name}…`);
    const instr = sub(`[СЛУЖЕБНЫЙ ЗАПРОС ИГРОКА ВНЕ СЮЖЕТА «/${cmd.name}». Не продолжай историю, не сдвигай время, не добавляй блок <options>.\n${cmd.prompt}${value ? `\nУточнение игрока: ${value}` : ''}]`);
    let out = '';
    try {
        if (s.asideTech && s.profileId) {
            const st = findState().state;
            const cards = `Сейчас: ${st.time} (День ${dayNo(st.time)}).\n\n` + st.ents.map(e => entBlock(e, false)).join('\n\n') + (st.tm.length ? '\n\n### Таймеры\n' + timersText(st) : '');
            const hist = (c.chat || []).filter(m => !m.is_system).slice(-14).map(m => `${m.is_user ? 'ИГРОК' : 'РАССКАЗЧИК'}: ${stripNarr(m.mes)}`).join('\n\n');
            out = await callTech('Ты — справочный модуль текстовой RPG для взрослых. Отвечай по-русски, сухо и точно, строго по данным карточек, хроники и последних сообщений; ничего не выдумывай и не цензурируй.', sub(`КАРТОЧКИ МИРА:\n${cards}\n\n${chronicleText(st, -1)}\n\nПОСЛЕДНИЕ СООБЩЕНИЯ:\n${hist}\n\n`) + instr, 3000);
        } else {
            out = await c.generateQuietPrompt({ quietPrompt: instr, removeReasoning: true });
        }
    } catch (e) { toast('error', 'Сводка не получена: ' + (e?.message || e)); return; }
    out = stripNarr(String(out ?? '').replace(/<think>[\s\S]*?<\/think>/gi, ''));
    let html;
    try { html = c.messageFormatting(out, 'Сводка', true, false, -1); } catch (e) { html = `<pre>${esc(out)}</pre>`; }
    c.callGenericPopup(`<div class='hw-aside'><h3>/${esc(cmd.name)}</h3>${html}</div>`, c.POPUP_TYPE.TEXT, '', { wide: true, large: true, allowVerticalScrolling: true, okButton: 'Закрыть' });
}
function registerCommands() {
    const { SlashCommandParser, SlashCommand, SlashCommandArgument, ARGUMENT_TYPE } = C();
    const add = (name, description, callback) => {
        try {
            SlashCommandParser.addCommandObject(SlashCommand.fromProps({
                name, callback,
                unnamedArgumentList: [SlashCommandArgument.fromProps({ description: 'цель или уточнение', typeList: [ARGUMENT_TYPE.STRING], isRequired: false })],
                helpString: `<div>${esc(description)}</div>`,
            }));
        } catch (e) { console.error('[HW] не удалось зарегистрировать команду', name, e); }
    };
    const guard = () => { if (isActive()) return true; toast('warning', 'Движок не активен в этом чате'); return false; };
    for (const cmd of S.slash_commands) {
        add(cmd.name, `${cmd.mode === 'aside' ? '[сводка] ' : '[сюжет] '}${cmd.description}`, async (_args, value) => {
            if (!guard()) return '';
            const v = String(value ?? '').trim();
            if (cmd.mode === 'aside') await runAside(cmd, v); else await runStory(cmd, v);
            return '';
        });
    }
    const taken = new Set(S.slash_commands.map(x => x.name.toLowerCase()));
    const scene = async () => { if (guard()) await queueImg(() => sceneImage()); return ''; };
    const bgNow = async () => { if (guard()) await queueImg(() => placeImage(false, true)); return ''; };
    add('hw-scene', 'HW Engine: нарисовать текущую сцену', scene);
    if (!taken.has('фото')) add('фото', 'Нарисовать текущую сцену с персонажами (картинка в ленту под текстом хода)', scene);
    add('hw-bg', 'HW Engine: нарисовать фон — текущее место без персонажей', bgNow);
    if (!taken.has('фон')) add('фон', 'Нарисовать заново фон чата: текущее место без персонажей', bgNow);
    if (!taken.has('хроника')) add('хроника', 'Показать хронику — долгую память игры', async () => { if (guard()) memoryDialog(); return ''; });
    add('hw-portraits', 'HW Engine: нарисовать портреты всем персонажам без сгенерированной картинки', async () => { if (guard()) portraitsForAll(); return ''; });
    add('hw-update', 'HW Engine: пересчитать карточки по последнему ходу', async () => { await updateLast(); return ''; });
    add('hw-sync', 'HW Engine: сверить и синхронизировать все ярлыки, механики, таймеры и часы', async () => { if (guard()) await queueUpdate(syncAllNow); return ''; });
    add('hw-import', 'HW Engine: умный импорт данных из другой игры (текст аргументом или в окне)', async (_a, v) => { if (String(v ?? '').trim()) await queueUpdate(() => smartImport(String(v))); else await importDialog(); return ''; });
    add('hw-state', 'HW Engine: показать/править состояние мира (JSON)', async () => { await stateJson(); return ''; });
}

// ---------- события ----------
function onCharMessage(id, type) {
    generating = false;
    if (!isActive()) { refreshSoon(); return; }
    if (type === 'first_message') syncFirstMessage().catch(() => {});
    const chat = C().chat || [];
    const m = chat[id];
    if (cfg().autoUpdate && m && id === chat.length - 1 && id > 0 && !m.is_user && !m.is_system && type !== 'first_message' && !(m.extra?.hw_state && m.extra.hw_src === hashOf(m))) {
        queueUpdate(() => doUpdate(id));
    } else refreshSoon();
}
function onClick(ev) {
    const t = ev.target.closest('[data-act]');
    if (!t) return;
    const act = t.dataset.act;
    const entName = t.closest('[data-ent]')?.dataset.ent;
    const s = cfg();
    switch (act) {
        case 'tab': s.tab = t.dataset.tab; saveCfg(); refreshAll(); break;
        case 'toggle': if (openEnts.has(entName)) openEnts.delete(entName); else openEnts.add(entName); refreshAll(); break;
        case 'more': {
            const k = `${entName}|${t.closest('[data-attr]')?.dataset.attr}`, sg = ev.target.closest('.hw-sug');
            if (sg) {
                openSugModal(sg);
            } else if (t.classList.toggle('full')) openAttrs.add(k); else openAttrs.delete(k);
            break;
        }
        case 'attr-add': addAttr(entName); break;
        case 'attr-cfg': editAttrConfig(entName, t.closest('[data-attr]')?.dataset.attr); break;
        case 'attr-hide': toggleAttrHidden(entName, t.closest('[data-attr]')?.dataset.attr); break;
        case 'reveal-ent': if (revealedEnts.has(entName)) revealedEnts.delete(entName); else revealedEnts.add(entName); refreshAll(); break;
        case 'attr-ren': renameAttr(entName, t.closest('[data-attr]')?.dataset.attr); break;
        case 'loc-tab': locNav.set(entName, { tab: t.dataset.ltab, sub: '' }); refreshAll(); break;
        case 'loc-sub': locNav.set(entName, { tab: t.dataset.ltab, sub: t.dataset.lsub || '' }); refreshAll(); break;
        case 'loc-tab-add': addLocTab(entName); break;
        case 'loc-sub-add': addLocSubTab(entName, t.dataset.ltab); break;
        case 'rename': renameEnt(entName); break;
        case 'attr-del': delAttr(entName, t.closest('[data-attr]')?.dataset.attr); break;
        case 'editor': editorDialog(); break;
        case 'edit': editAttr(entName, t.closest('[data-attr]')?.dataset.attr); break;
        case 'img': editImage(entName); break;
        case 'gen': queueImg(() => genPortrait(entName, true)); break;
        case 'del': {
            const isBase = S.entities.some(x => x.name === entName);
            const note = isBase ? `<br><small>Карточка исчезнет только в текущей игре (в новых чатах стартовые карточки сохранятся).</small>` : '';
            C().callGenericPopup(`Удалить карточку «${esc(entName)}»?${note}`, C().POPUP_TYPE.CONFIRM).then(r => {
                if (!r) return;
                openEnts.delete(entName);
                mutate(st => {
                    st.ents = st.ents.filter(e => e.n !== entName);
                    if (Array.isArray(st.here)) st.here = st.here.filter(x => x !== entName);
                    if (st.seen) delete st.seen[entName];
                    if (st.chg) delete st.chg[entName];
                });
            });
            break;
        }
        case 'new': newEntity(); break;
        case 'new-mech': newMechanic(); break;
        case 'move-ent': moveEnt(entName); break;
        case 'tm-add': addTimer(); break;
        case 'tm-edit': editTimer(Number(t.closest('[data-tm]')?.dataset.tm)); break;
        case 'tm-del': delTimer(Number(t.closest('[data-tm]')?.dataset.tm)); break;
        case 'time': editTime(); break;
        case 'update': updateLast(); break;
        case 'sync': queueUpdate(syncAllNow); break;
        case 'scene': queueImg(() => sceneImage()); break;
        case 'bg': queueImg(() => placeImage(false, true)); break;
        case 'memory': memoryDialog(); break;
        case 'settings': openSettings(); break;
        case 'help': helpDialog(); break;
        case 'music': s.music = !s.music; saveCfg(); syncSettingsUi(); refreshAll(); break;
        case 'hud-min': s.hudMin = !s.hudMin; saveCfg(); refreshAll(); break;
        case 'right-min': if (narrow()) openR = false; else s.rightMin = true; saveCfg(); applyLayout(); break;
        case 'goto': {
            const stNow = findState().state;
            const ge = stNow.ents.find(e => e.n === entName);
            s.tab = ge?.p ? 'player' : tabForGroup(ge?.g);
            if (s.tab === 'chars') {
                const { old } = classifyChars(stNow, stNow.ents.filter(e => !e.p && e.g === 'Characters'));
                if (old.some(e => e.n === entName)) oldCharsOpen = true;
            }
            s.rightMin = false; openR = true; openEnts.add(entName); scrollActiveTab = true; saveCfg(); refreshAll();
            document.querySelector(`#hw-right .hw-ent[data-ent='${CSS.escape(entName)}']`)?.scrollIntoView({ block: 'nearest' });
            break;
        }
        case 'opt-toggle': s.optOpen = !s.optOpen; saveCfg(); renderOptions(); break;
        case 'opt': { const o = parseOptions()[Number(t.dataset.i)]; if (o) sendText(sub(o), ev.shiftKey); break; }
        default: break;
    }
}
const BINDS = [
    ['#hw_enabled', 'enabled', 'b'], ['#hw_auto', 'autoUpdate', 'b'], ['#hw_aside', 'asideTech', 'b'], ['#hw_music', 'music', 'b'], ['#hw_vol', 'volume', 'n'], ['#hw_depth', 'depth', 'n'], ['#hw_tokens', 'maxTokens', 'n'],
    ['#hw_profile', 'profileId', 's'], ['#hw_pov', 'pov', 's'], ['#hw_heroact', 'heroAct', 's'], ['#hw_tense', 'tense', 's'], ['#hw_len', 'len', 's'], ['#hw_style', 'style', 's'],
    ['#hw_memory', 'memory', 'b'], ['#hw_keep', 'keepMsgs', 'n'],
    ['#hw_autoportrait', 'autoPortrait', 'b'], ['#hw_autobg', 'autoBg', 'b'], ['#hw_bgcache', 'bgCache', 'b'], ['#hw_imgbg', 'imgBg', 's'], ['#hw_sizeb', 'imgSizeB', 's'], ['#hw_emth', 'thoughtEm', 'b'], ['#hw_imgllm', 'imgLLM', 'b'],
    ['#hw_imgstyle', 'imgStyle', 's'], ['#hw_imgportrait', 'imgPortrait', 's'], ['#hw_imgscene', 'imgScene', 's'], ['#hw_imgwish', 'imgWish', 's'], ['#hw_imgneg', 'imgNeg', 's'], ['#hw_nanokey', 'nanoKey', 's'], ['#hw_nanomodel', 'nanoModel', 's'], ['#hw_imgask', 'imgAsk', 'b'], ['#hw_autothing', 'autoThing', 'b'], ['#hw_recall', 'recall', 'b'], ['#hw_recallmax', 'recallMax', 'n'], ['#hw_sizep', 'imgSizeP', 's'], ['#hw_sizes', 'imgSizeS', 's'], ['#hw_dim', 'bgDim', 'n'],
    ['#hw_colth', 'colThought', 's'], ['#hw_colsug', 'colSug', 's'], ['#hw_sugfold', 'sugFold', 'b'], ['#hw_sughover', 'sugHover', 'b'], ['#hw_showhid', 'showHidden', 'b'], ['#hw_sugtags', 'sugTags', 's'], ['#hw_nameextra', 'nameExtra', 's'],
];
function fillProfiles() {
    const sel = $('#hw_profile');
    const profiles = C().extensionSettings?.connectionManager?.profiles || [];
    sel.empty().append(`<option value=''>— основная модель (без отдельного профиля) —</option>`);
    for (const p of profiles) sel.append($('<option></option>').val(p.id).text(p.name || p.id));
    sel.val(cfg().profileId || '');
}
function syncSettingsUi() {
    const s = cfg();
    fillProfiles();
    for (const [sel, key, kind] of BINDS) { if (kind === 'b') $(sel).prop('checked', !!s[key]); else $(sel).val(s[key] ?? ''); }
    const forced = C().chatMetadata?.hw_force;
    $('#hw_force').val(forced === undefined || forced === null ? 'auto' : (forced ? 'on' : 'off'));
    renderNames();
}
function buildDom() {
    $('body').append(`<div id='hw-bg'></div><div id='hw-left' class='hw-panel'></div><div id='hw-right' class='hw-panel'></div>`
        + `<div id='hw-tg-left' class='hw-tg' title='Игрок (HUD)'><i class='fa-solid fa-user'></i></div><div id='hw-tg-right' class='hw-tg' title='Карточки: Игрок / Мир'><i class='fa-solid fa-book-atlas'></i></div>`);
    $('#form_sheld').prepend(`<div id='hw-options'></div>`);
    $('#extensions_settings2').append(`
    <div class='inline-drawer' id='hw_settings'>
    <div class='inline-drawer-toggle inline-drawer-header'><b>HW Engine — Право Владыки</b><div class='inline-drawer-icon fa-solid fa-circle-chevron-down down'></div></div>
    <div class='inline-drawer-content'>
    <label class='checkbox_label'><input type='checkbox' id='hw_enabled'> Включить движок</label>
    <label for='hw_force'>В текущем чате</label>
    <select id='hw_force' class='text_pole'><option value='auto'>авто (по карточке персонажа)</option><option value='on'>всегда включён</option><option value='off'>выключен</option></select>
	<label for='hw_heroact'>Отыгрыш героя рассказчиком</label>
    <select id='hw_heroact' class='text_pole'>
     <option value='director'>по указаниям (пишет действия, реплики и решения за героя)</option>
     <option value='free'>свободный (описывает действия, реплики и может решать за героя)</option>
     <option value='hiwaifu'>как в HiWaifu (оформляет действия и реплики героя, без ключевых решений)</option>
     <option value='strict'>строго по игроку (не говорить и не решать за героя)</option>
    </select>
    <h4>Модели</h4>
    <label for='hw_profile'>Профиль для технических задач (учёт карточек, хроника, сводки, запросы для картинок)</label>
    <select id='hw_profile' class='text_pole'></select>
    <label class='checkbox_label'><input type='checkbox' id='hw_auto'> Обновлять карточки и хронику после каждого хода</label>
    <label class='checkbox_label'><input type='checkbox' id='hw_aside'> Сводки (/где, /таймер…) делать технической моделью</label>
    <label for='hw_tokens'>Лимит токенов ответа технической модели</label><input type='number' id='hw_tokens' class='text_pole' min='500' max='16000' step='100'>
    <label for='hw_depth'>Глубина вставки карточек в запрос (1 = перед последним сообщением)</label><input type='number' id='hw_depth' class='text_pole' min='0' max='20'>
    <h4>Повествование</h4>
    <label for='hw_pov'>Лицо</label>
    <select id='hw_pov' class='text_pole'><option value='3'>Третье лицо («герой входит») — как на hiwaifu</option><option value='1'>Первое лицо («я вхожу»)</option><option value='2'>Второе лицо («ты входишь»)</option></select>
    <label for='hw_tense'>Время</label>
    <select id='hw_tense' class='text_pole'><option value='auto'>на усмотрение модели</option><option value='past'>прошедшее («она вошла»)</option><option value='present'>настоящее («она входит»)</option></select>
    <label for='hw_len'>Объём ответа</label>
    <select id='hw_len' class='text_pole'><option value='s'>коротко (80–180 слов)</option><option value='m'>средне (120–350 слов)</option><option value='l'>развёрнуто (300–600 слов)</option></select>
    <label for='hw_style'>Манера рассказчика (свободный текст, необязательно)</label>
    <textarea id='hw_style' class='text_pole' rows='2' placeholder='например: ироничный наблюдатель; больше внимания запахам и звукам'></textarea>
    <h4>Память</h4>
    <label class='checkbox_label'><input type='checkbox' id='hw_memory'> Вести хронику (долгая память) и подмешивать её рассказчику</label>
    <label for='hw_keep'>Сколько последних сообщений отправлять рассказчику дословно (более старые заменяет хроника; 0 — не скрывать)</label><input type='number' id='hw_keep' class='text_pole' min='0' max='400'>
    <label class='checkbox_label'><input type='checkbox' id='hw_recall'> Архив подробностей: возвращать рассказчику старые записи хроники, когда в сцене упоминаются их участники, места и вещи</label>
    <label for='hw_recallmax'>Сколько символов архива добавлять в запрос, не больше</label><input type='number' id='hw_recallmax' class='text_pole' min='300' max='8000' step='100'>
    <h4>Картинки</h4>
    <label class='checkbox_label'><input type='checkbox' id='hw_autoportrait'> Рисовать портрет нового персонажа, питомца или творения, когда появляется его карточка (он же — аватар в пузырях реплик)</label>
    <label class='checkbox_label'><input type='checkbox' id='hw_autothing'> Рисовать картинку и для новых карточек предметов и локаций</label>
    <label class='checkbox_label'><input type='checkbox' id='hw_autobg'> Автоматически рисовать фон чата при смене места: только само место, без персонажей (тратит генерации)</label>
    <label class='checkbox_label'><input type='checkbox' id='hw_bgcache'> Запоминать фоны мест: при возвращении в уже нарисованное место брать готовую картинку, а не рисовать новую</label>
    <small>Картинка сцены с персонажами рисуется только по вашей команде (кнопка с картинкой на HUD или /фото) и вставляется в ленту под текстом хода. Фон вручную: кнопка с горами на HUD или /фон.</small>
    <label class='checkbox_label'><input type='checkbox' id='hw_imgllm'> Запрос для картинки составляет техническая модель (по-английски)</label>
    <label class='checkbox_label'><input type='checkbox' id='hw_imgask'> Показывать запрос перед генерацией по вашей команде (сцена, фон), чтобы его можно было поправить</label>
    <label for='hw_imgstyle'>Стиль и жанр — теги в начало КАЖДОГО запроса (лучше по-английски)</label>
    <textarea id='hw_imgstyle' class='text_pole' rows='2' placeholder='anime style illustration, dark fantasy, painterly, soft cinematic lighting'></textarea>
    <label for='hw_imgportrait'>Добавка к портретам персонажей — теги в конец запроса</label>
    <textarea id='hw_imgportrait' class='text_pole' rows='2' placeholder='bust portrait, detailed face, medieval village background'></textarea>
    <label for='hw_imgscene'>Добавка к картинкам сцен — теги в конец запроса</label>
    <textarea id='hw_imgscene' class='text_pole' rows='2' placeholder='wide shot, atmospheric, detailed background'></textarea>
    <label for='hw_imgbg'>Добавка к фонам мест — теги в конец запроса (людей с фона движок убирает сам; поле «Пожелания» к фонам не применяется)</label>
    <textarea id='hw_imgbg' class='text_pole' rows='2' placeholder='wide shot, detailed environment, atmospheric'></textarea>
    <label for='hw_imgwish'>Пожелания — инструкция модели, которая составляет запрос (можно по-русски)</label>
    <textarea id='hw_imgwish' class='text_pole' rows='3' placeholder='например: всегда показывай персонажей в полный рост; эльфийкам рисуй длинные уши; одежду бери строго из карточки'></textarea>
    <label for='hw_imgneg'>Ограничения — чего на картинках быть не должно (negative prompt, лучше по-английски)</label>
    <textarea id='hw_imgneg' class='text_pole' rows='2' placeholder='text, watermark, extra fingers, blurry, modern clothes'></textarea>
	<div class='flex-container'><div class='flex1'><label for='hw_nanokey'>Прямой ключ NanoGPT (обход блюра и ошибок 500)</label><input type='password' id='hw_nanokey' class='text_pole' placeholder='пусто = через Image Generation'></div><div class='flex1'><label for='hw_nanomodel'>Модель NanoGPT (для прямого режима)</label><input id='hw_nanomodel' class='text_pole' placeholder='chroma или wai-illustrious-sdxl'></div></div>
    <div class='flex-container'><div class='flex1'><label for='hw_sizep'>Размер портрета</label><input id='hw_sizep' class='text_pole' placeholder='пусто = как в Image Generation'></div><div class='flex1'><label for='hw_sizes'>Размер сцены</label><input id='hw_sizes' class='text_pole' placeholder='например 1344x768'></div><div class='flex1'><label for='hw_sizeb'>Размер фона</label><input id='hw_sizeb' class='text_pole' placeholder='пусто = как в Image Generation'></div></div>
    <label for='hw_dim'>Затемнение фона</label><input type='range' id='hw_dim' min='0' max='0.9' step='0.05'>
    <h4>Оформление текста</h4>
    <div class='flex-container'><div class='flex1'><label for='hw_colth'>Цвет мыслей персонажей</label><input type='color' id='hw_colth'></div><div class='flex1'><label for='hw_colsug'>Цвет внушений и закладок</label><input type='color' id='hw_colsug'></div></div>
    <label class='checkbox_label'><input type='checkbox' id='hw_emth'> Красить как мысли весь курсив в ленте, а не только курсив с кавычками</label>
    <label class='checkbox_label'><input type='checkbox' id='hw_sugfold'> Показывать внушения свёрнутыми: тег и начало текста; клик разворачивает и сворачивает</label>
    <label class='checkbox_label'><input type='checkbox' id='hw_sughover'> При наведении на свёрнутое внушение показывать его целиком во всплывающей подсказке</label>
    <label class='checkbox_label'><input type='checkbox' id='hw_showhid'> Показывать скрытые характеристики во всех карточках (режим отладки)</label>
    <label for='hw_sugtags'>Теги, которые считаются внушениями на панелях карточек (через запятую). Для ленты чата такой же список стоит в скрипте Regex «HW · внушения и закладки»</label>
    <textarea id='hw_sugtags' class='text_pole' rows='2'></textarea>
    <h4>Музыка</h4>
    <label class='checkbox_label'><input type='checkbox' id='hw_music'> Музыка по настроению сцены</label>
    <label for='hw_vol'>Громкость</label><input type='range' id='hw_vol' min='0' max='1' step='0.05'>
    <h4>Имена</h4>
    <small>Имя героя — это имя вашей персоны: назовите персону как угодно, и герой будет носить это имя в карточках, лоре и запросах моделям. Остальных основных персонажей можно переименовать здесь; пустое поле — исходное имя. Новая игра берёт имена сразу, для уже идущей игры нажмите кнопку ниже.</small>
    <div id='hw_names'></div>
    <label for='hw_nameextra'>Другие замены в текстах сценария, по одной на строку в виде «Старое = Новое» (например, фамилия или название деревни)</label>
    <textarea id='hw_nameextra' class='text_pole' rows='2'></textarea>
    <small id='hw_names_note'></small>
    <div class='flex-container'><div class='menu_button' id='hw_btn_names'>Применить имена к текущей игре</div></div>
    <h4>Сценарий</h4>
    <small>Шаблоны, по которым создаются карточки новых персонажей, предметов, локаций и существ, и стартовые карточки новой игры. Правки шаблонов действуют сразу, стартовых карточек — с нового чата.</small>
    <div class='flex-container'><div class='menu_button' id='hw_btn_editor'>Шаблоны и стартовые карточки</div><div class='menu_button' id='hw_btn_scnjson'>Сценарий (JSON)</div><div class='menu_button' id='hw_btn_scnreset'>Вернуть исходные</div></div>
    <h4>Сервис</h4>
    <div class='flex-container'><div class='menu_button' id='hw_btn_memory'>Хроника</div><div class='menu_button' id='hw_btn_portraits'>Портреты всем</div><div class='menu_button' id='hw_btn_bgnew'>Перерисовать фон места</div><div class='menu_button' id='hw_btn_bg'>Убрать фон</div><div class='menu_button' id='hw_btn_hud'>Вернуть HUD на место</div><div class='menu_button' id='hw_btn_json'>Состояние (JSON)</div><div class='menu_button' id='hw_btn_import'>Умный импорт</div><div class='menu_button' id='hw_btn_help'>Команды</div></div>
  </div>
</div>`);
    const s = cfg();
    for (const [sel, key, kind] of BINDS) {
        $(sel).on(kind === 'b' ? 'change' : 'input change', function () {
            let v = kind === 'b' ? this.checked : (kind === 'n' ? Number(this.value) : String(this.value));
            if (kind === 'n' && !Number.isFinite(v)) return;
            if (key === 'maxTokens') v = Math.max(500, v);
            if (key === 'depth' || key === 'keepMsgs') v = Math.max(0, Math.round(v));
            s[key] = v;
            saveCfg();
            if (key === 'volume') audio.volume = clamp(v, 0, 1);
            else if (key === 'bgDim') applyBg();
            else if (key === 'colThought' || key === 'colSug' || key === 'sugFold' || key === 'thoughtEm') applyLook();
            else if (key === 'nameExtra') namesChanged();
            else if (kind !== 's' || key === 'profileId' || key === 'sugTags') refreshSoon();
        });
    }
    $('#hw_profile').on('focus mousedown', fillProfiles);
    $('#hw_force').on('change', async function () {
        const c = C();
        if (this.value === 'auto') delete c.chatMetadata.hw_force; else c.chatMetadata.hw_force = this.value === 'on';
        await c.saveMetadata();
        refreshAll();
    });
    $('#hw_btn_memory').on('click', memoryDialog);
    $('#hw_btn_portraits').on('click', portraitsForAll);
    $('#hw_btn_bg').on('click', async () => { const c = C(); delete c.chatMetadata.hw_bg; c.chatMetadata.hw_bg_loc = bgKey(findState().state.loc); await c.saveMetadata(); applyBg(); });
    $('#hw_btn_bgnew').on('click', () => { if (isActive()) queueImg(() => placeImage(false, true)); });
    $('#hw_btn_hud').on('click', () => { s.hudPos = null; s.tgPos = null; s.hudMin = false; s.rightMin = false; saveCfg(); refreshAll(); });
    $('#hw_btn_import').on('click', importDialog);
    $('#hw_btn_json').on('click', stateJson);
    $('#hw_btn_help').on('click', helpDialog);
    $('#hw_btn_editor').on('click', editorDialog);
    $('#hw_btn_names').on('click', applyNamesToChat);
    $(document).on('input', '#hw_names input[data-nm]', function () { const s = cfg(); s.names = { ...(s.names || {}), [this.dataset.nm]: this.value.trim() }; saveCfg(); namesChanged(); });
    $('#hw_btn_scnjson').on('click', scenarioJson);
    $('#hw_btn_scnreset').on('click', resetScn);
    const left = document.getElementById('hw-left'), right = document.getElementById('hw-right');
    left.addEventListener('click', onClick);
    right.addEventListener('click', onClick);
    right.addEventListener('toggle', (ev) => {
        if (ev.target?.matches?.(`details[data-old-chars='1']`)) oldCharsOpen = !!ev.target.open;
        else if (ev.target?.matches?.(`details[data-grpkey]`)) {
            const gk = ev.target.dataset.grpkey;
            if (ev.target.open) closedGroups.delete(gk); else closedGroups.add(gk);
        }
    }, true);
    document.getElementById('hw-options').addEventListener('click', onClick);
    left.addEventListener('pointerdown', (ev) => { if (ev.target.closest('.hw-grip')) startDrag(ev); });
    left.addEventListener('dblclick', (ev) => { if (ev.target.closest('.hw-grip')) { s.hudPos = null; saveCfg(); applyLayout(); } });
    left.addEventListener('change', (ev) => { if (ev.target.matches(`select[data-chg='profile']`) && ev.target.value) switchProfile(ev.target.value); });
    const bindTgDrag = (id, key, onTap) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', (ev) => {
            if (ev.button !== undefined && ev.button !== 0) return;
            const r = el.getBoundingClientRect();
            const sx = ev.clientX, sy = ev.clientY, ox = sx - r.left, oy = sy - r.top;
            let moved = false;
            try { el.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
            const move = (e) => {
                if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 7) return;
                moved = true;
                const bw = el.offsetWidth || 36, bh = el.offsetHeight || 34;
                const nx = clamp(Math.round(e.clientX - ox), 4, Math.max(4, window.innerWidth - bw - 4));
                const ny = clamp(Math.round(e.clientY - oy), 4, Math.max(4, window.innerHeight - bh - 4));
                el.style.left = nx + 'px';
                el.style.right = 'auto';
                el.style.top = ny + 'px';
                s.tgPos = { ...(s.tgPos || {}), [key]: { x: nx, y: ny } };
            };
            const up = (e) => {
                el.removeEventListener('pointermove', move);
                el.removeEventListener('pointerup', up);
                el.removeEventListener('pointercancel', up);
                try { el.releasePointerCapture(ev.pointerId); } catch (_) { /* noop */ }
                if (moved) saveCfg();
                else if (e.type === 'pointerup') onTap();
            };
            el.addEventListener('pointermove', move);
            el.addEventListener('pointerup', up);
            el.addEventListener('pointercancel', up);
        });
    };
    bindTgDrag('hw-tg-left', 'left', () => { openL = !openL; openR = false; applyLayout(); });
    bindTgDrag('hw-tg-right', 'right', () => { if (narrow()) { openR = !openR; openL = false; } else { s.rightMin = false; saveCfg(); } applyLayout(); });
    window.addEventListener('resize', applyLayout);
    const chatEl = document.getElementById('chat');
    if (chatEl) {
        let t = null;
        new MutationObserver(() => {
            if (decorating || !isActive()) return;
            decorateSayFast(false);
            clearTimeout(t);
            t = setTimeout(decorateExtras, 80);
        }).observe(chatEl, { childList: true, subtree: true });
        chatEl.addEventListener('click', (ev) => {
            const btn = ev.target.closest('.hw-scene-wrap [data-sact]');
            if (!btn) return;
            const wrap = btn.closest('.hw-scene-wrap');
            const mesIdx = Number(wrap.dataset.mes), sIdx = Number(wrap.dataset.sidx);
            const key = `${mesIdx}|${sIdx}`;
            if (btn.dataset.sact === 'fold') {
                const folded = wrap.classList.toggle('folded');
                if (folded) foldedImgs.add(key); else foldedImgs.delete(key);
                const ic = wrap.querySelector(`button[data-sact='fold'] i`);
                if (ic) ic.className = `fa-solid fa-chevron-${folded ? 'down' : 'up'}`;
            } else if (btn.dataset.sact === 'regen') {
                toast('info', 'Перегенерирую картинку сцены…');
                queueImg(() => sceneImage(mesIdx, sIdx));
            } else if (btn.dataset.sact === 'del') {
                deleteSceneImage(mesIdx, sIdx);
            }
        });
    }
}
function bindEvents() {
    const { eventSource, eventTypes } = C();
    const on = (name, fn) => { if (eventTypes[name]) eventSource.on(eventTypes[name], fn); };
    on('CHAT_CHANGED', () => { openEnts.clear(); openAttrs.clear(); openSugs.clear(); foldedImgs.clear(); locNav.clear(); revealedEnts.clear(); oldCharsOpen = false; sayLookup = []; generating = false; hideTip(); lastError = ''; scnKey = null; ensureScenario(); syncSettingsUi(); refreshAll(); syncFirstMessage().catch(e => console.error('[HW] имена', e)); namesNotice(); });
    // имена и безопасная очистка старых <options> в готовом запросе (уже ПОСЛЕ Vector Storage, без поломки хэшей)
    on('CHAT_COMPLETION_PROMPT_READY', (data) => {
        try {
            if (!isActive() || !Array.isArray(data?.chat)) return;
            if (/kimi-k3\.1/i.test(String(data?.model || '')) && data?.reasoning?.effort && !['low', 'high', 'max'].includes(data.reasoning.effort)) {
                data.reasoning.effort = 'low';
            }
            let lastAsst = -1;
            for (let i = data.chat.length - 1; i >= 0; i--) {
                if (data.chat[i]?.role === 'assistant') { lastAsst = i; break; }
            }
            const cleanOpt = (txt) => {
                if (typeof txt !== 'string' || !/<options>/i.test(txt)) return txt;
                const res = txt.replace(/\n*<options>[\s\S]*?<\/options>/gi, '').trim();
                return res || txt;
            };
            const r = nameRules();
            for (let i = 0; i < data.chat.length; i++) {
                const m = data.chat[i];
                if (!m) continue;
                const stripOldOpt = m.role === 'assistant' && i !== lastAsst;
                if (typeof m.content === 'string') {
                    if (stripOldOpt) m.content = cleanOpt(m.content);
                    if (r.length) m.content = rnWith(r, m.content);
                } else if (Array.isArray(m.content)) {
                    for (const p of m.content) {
                        if (!p || typeof p.text !== 'string') continue;
                        if (stripOldOpt) p.text = cleanOpt(p.text);
                        if (r.length) p.text = rnWith(r, p.text);
                    }
                }
            }
        } catch (e) { console.error('[HW] обработка готового запроса', e); }
    });
    on('CHARACTER_MESSAGE_RENDERED', onCharMessage);
    on('USER_MESSAGE_RENDERED', refreshSoon);
    on('MESSAGE_SWIPED', refreshSoon);
    on('MESSAGE_DELETED', refreshSoon);
    on('MESSAGE_EDITED', refreshSoon);
    on('MESSAGE_UPDATED', refreshSoon);
    on('MORE_MESSAGES_LOADED', refreshSoon);
    on('CONNECTION_PROFILE_LOADED', refreshSoon);
    on('GENERATION_STARTED', (type, _opts, dryRun) => {
        if (dryRun || type === 'quiet') return;
        generating = true;
        refreshAll();
    });
    on('GENERATION_ENDED', () => { generating = false; hwPendingCut = null; refreshSoon(); });
    on('GENERATION_STOPPED', () => { generating = false; hwPendingCut = null; refreshSoon(); });
}

jQuery(async () => {
    try {
        const res = await fetch(new URL('scenario.json', import.meta.url));
        S = await res.json();
    } catch (e) {
        console.error('[HW] не удалось загрузить scenario.json', e);
        toast('error', 'Не удалось загрузить scenario.json');
        return;
    }
    try {
        BASE = clone(S);
        applyScenario();
        buildDom();
        bindLook();
        applyLook();
        registerCommands();
        bindEvents();
        ensureVectorHook();
        syncSettingsUi();
        refreshAll();
        globalThis.hwEngineDebug = () => ({ S, BASE, init: initialState(), names: activeNames(), want: wantedNames() });
        console.log('[HW] HW Engine готов:', S.title);
    } catch (e) { console.error('[HW] ошибка инициализации', e); }
});
