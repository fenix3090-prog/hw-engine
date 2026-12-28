import {normalizeCells} from './atlas.js';
// HW Engine v19.0 — детерминированный генератор top-down планов и кеш карт (не сохраняется в chat.jsonl)
export const MAP_VB_W = 640;
export const MAP_VB_H = 420;

export const MAP_DIR_VEC = {
    N: [0, -1], NE: [0.75, -0.75], E: [1, 0], SE: [0.75, 0.75],
    S: [0, 1], SW: [-0.75, 0.75], W: [-1, 0], NW: [-0.75, -0.75],
};
export const MAP_DIR_RU = {
    N: 'Север', NE: 'Северо-восток', E: 'Восток', SE: 'Юго-восток',
    S: 'Юг', SW: 'Юго-запад', W: 'Запад', NW: 'Северо-запад',
};
export const MAP_GLYPHS = {
    manor: { sym: '⌂', label: 'Усадьба / Поместье', col: '#e6b95c' },
    settlement: { sym: '🏘', label: 'Деревня / Поселение', col: '#e6b95c' },
    city: { sym: '🏰', label: 'Город / Крепость', col: '#f2c94c' },
    anomaly: { sym: '🌀', label: 'Аномальная зона / Разлом', col: '#d480ff' },
    tower: { sym: '🗼', label: 'Башня мага / Шпиль', col: '#7cc8ff' },
    dungeon: { sym: '☠', label: 'Руины / Подземелье', col: '#ff7b7b' },
    camp: { sym: '⛺', label: 'Лагерь / Стоянка', col: '#f2a65a' },
    temple: { sym: '✦', label: 'Храм / Святилище', col: '#c69cff' },
    wild: { sym: '🌲', label: 'Лес / Дикие земли', col: '#62d989' },
    mountain: { sym: '▲', label: 'Горы / Пещера', col: '#a8b0bd' },
    district: { sym: '🏛', label: 'Квартал / Площадь', col: '#e6b95c' },
    hazard: { sym: '⚡', label: 'Очаг / Искажение / Ловушка', col: '#ff6ec7' },
    building: { sym: '🏠', label: 'Дом / Постройка', col: '#d8cfc0' },
    shop: { sym: '⚖', label: 'Лавка / Рынок / Гильдия', col: '#62d989' },
    tavern: { sym: '🍺', label: 'Таверна / Трактир', col: '#f2a65a' },
    guard: { sym: '🛡', label: 'Пост стражи / Казарма', col: '#7cc8ff' },
    road: { sym: '❖', label: 'Тракт / Развилка', col: '#c8b48e' },
    entry: { sym: '⚑', label: 'Вход / Околица / Периметр', col: '#5cc8ff' },
    place: { sym: '●', label: 'Особое место', col: '#d8cfc0' },
};

export const MAP_LOC_PROFILES = {
    city: {
        theme: 'city',
        label: 'Город / Крепость',
        entryName: 'Городские ворота',
        entryDesc: (nm) => `Главные ворота и пропускной пост города «${nm}». Кварталы и постройки под туманом войны проявятся при исследовании или через ИИ.`,
        edgeRoad: 'road',
        defaultTravel: '5 мин',
        aiPromptHint: 'Создай 3–5 характерных районов/объектов крупного города или крепости (торговая площадь, ремесленный квартал, трактир, гильдия магов/наёмников, казармы стражи, цитадель, храм, трущобы).',
        aiSubKinds: 'district|shop|tavern|guard|temple|building|tower|road',
        fog: [
            { id: 'cfog_n', label: 'Верхний город / Знать', dir: 'N', x: 325, y: 68, rx: 98, ry: 36 },
            { id: 'cfog_e', label: 'Торговый и ремесленный квартал', dir: 'E', x: 525, y: 210, rx: 86, ry: 52 },
            { id: 'cfog_s', label: 'Нижние улицы и трущобы', dir: 'S', x: 325, y: 356, rx: 102, ry: 36 },
            { id: 'cfog_nw', label: 'Крепостная стена и башни', dir: 'NW', x: 118, y: 96, rx: 76, ry: 40 },
        ],
    },
    settlement: {
        theme: 'settlement',
        label: 'Деревня / Поселение',
        entryName: 'Въезд / Околица',
        entryDesc: (nm) => `Точка прибытия в «${nm}». Постройки вдоль улиц и дальние окраины проявятся при исследовании или через ИИ.`,
        edgeRoad: 'road',
        defaultTravel: '3 мин',
        aiPromptHint: 'Создай 3–4 характерных места деревни или посёлка (площадь, трактир, лавка, кузница, дом старосты, мельница, пост стражи).',
        aiSubKinds: 'building|shop|tavern|guard|temple|road',
        fog: [
            { id: 'vfog_n', label: 'Северный край', dir: 'N', x: 325, y: 68, rx: 92, ry: 36 },
            { id: 'vfog_e', label: 'Дальняя окраина', dir: 'E', x: 538, y: 215, rx: 74, ry: 52 },
            { id: 'vfog_s', label: 'Южные переулки', dir: 'S', x: 325, y: 356, rx: 96, ry: 36 },
            { id: 'vfog_nw', label: 'Задворки и огороды', dir: 'NW', x: 115, y: 98, rx: 74, ry: 40 },
        ],
    },
    anomaly: {
        theme: 'anomaly',
        label: 'Аномальная зона / Разлом',
        entryName: 'Кромка аномалии / Периметр',
        entryDesc: (nm) => `Безопасный рубеж на границе аномальной зоны «${nm}». В глубине под туманом скрываются очаги искажений, разломы, редкие артефакты и опасные сектора.`,
        edgeRoad: 'secret',
        defaultTravel: '10 мин',
        aiPromptHint: 'Создай 3–5 характерных секторов аномальной зоны (эфирный очаг, пространственный разлом, кристальная прогалина, искажённые руины, мёртвая лощина, аномальное гнездо, эпицентр/сердце зоны). НЕ создавай обычные трактиры и лавки!',
        aiSubKinds: 'hazard|anomaly|dungeon|wild|place',
        fog: [
            { id: 'afog_n', label: 'Поле эфирных искажений', dir: 'N', x: 325, y: 70, rx: 98, ry: 38 },
            { id: 'afog_e', label: 'Эпицентр / Сердце зоны', dir: 'E', x: 522, y: 210, rx: 86, ry: 54 },
            { id: 'afog_s', label: 'Мёртвый сектор', dir: 'S', x: 325, y: 354, rx: 98, ry: 38 },
            { id: 'afog_nw', label: 'Трещина разлома', dir: 'NW', x: 122, y: 98, rx: 78, ry: 42 },
        ],
    },
    dungeon: {
        theme: 'dungeon',
        label: 'Подземелье / Руины',
        entryName: 'Вход / Спуск',
        entryDesc: (nm) => `Вход в руины или подземелье «${nm}». Дальние залы, ловушки, тайники и нижние ярусы скрыты во мраке тумана войны.`,
        edgeRoad: 'path',
        defaultTravel: '5 мин',
        aiPromptHint: 'Создай 3–5 характерных помещений подземелья или руин (обрушенный зал, коридор с ловушками, крипта, ритуальная камера, тайник/сокровищница, логово твари, спуск на нижний ярус).',
        aiSubKinds: 'dungeon|hazard|temple|place',
        fog: [
            { id: 'dfog_n', label: 'Забытый зал', dir: 'N', x: 325, y: 70, rx: 92, ry: 36 },
            { id: 'dfog_e', label: 'Глубинный ярус', dir: 'E', x: 530, y: 212, rx: 82, ry: 52 },
            { id: 'dfog_s', label: 'Обвал и боковые ходы', dir: 'S', x: 325, y: 354, rx: 96, ry: 36 },
            { id: 'dfog_nw', label: 'Тайная камера', dir: 'NW', x: 118, y: 98, rx: 74, ry: 40 },
        ],
    },
    tower: {
        theme: 'tower',
        label: 'Башня мага / Шпиль',
        entryName: 'Подножие и врата башни',
        entryDesc: (nm) => `Входной ярус башни «${nm}». Верхние этажи, лаборатории, архивы и обсерватория откроются по мере подъёма.`,
        edgeRoad: 'secret',
        defaultTravel: '2 мин',
        aiPromptHint: 'Создай 3–5 характерных ярусов/залов башни мага (приёмный зал, библиотека-архив, алхимическая лаборатория, руническая мастерская, покои архимага, обсерватория на вершине, тайный подвал).',
        aiSubKinds: 'tower|building|hazard|temple|place',
        fog: [
            { id: 'tfog_n', label: 'Вершина / Обсерватория', dir: 'N', x: 325, y: 68, rx: 94, ry: 36 },
            { id: 'tfog_e', label: 'Лаборатория и архив', dir: 'E', x: 530, y: 212, rx: 82, ry: 50 },
            { id: 'tfog_s', label: 'Подземные хранилища', dir: 'S', x: 325, y: 356, rx: 96, ry: 36 },
            { id: 'tfog_nw', label: 'Охранный контур', dir: 'NW', x: 118, y: 98, rx: 74, ry: 40 },
        ],
    },
    camp: {
        theme: 'camp',
        label: 'Лагерь / Стоянка',
        entryName: 'Караул / Вход в лагерь',
        entryDesc: (nm) => `Внешний караул на подступах к лагерю «${nm}». Внутреннее расположение шатров, складов и пленников скрыто туманом войны.`,
        edgeRoad: 'path',
        defaultTravel: '2 мин',
        aiPromptHint: 'Создай 3–4 характерных зоны лагеря (кострище и палатки, шатёр главаря/командира, склад добычи и обоз, загон/клетки, дозорная вышка, запасная тропа).',
        aiSubKinds: 'camp|guard|building|road|place',
        fog: [
            { id: 'kfog_n', label: 'Шатёр главаря', dir: 'N', x: 325, y: 70, rx: 90, ry: 36 },
            { id: 'kfog_e', label: 'Обоз и склады', dir: 'E', x: 530, y: 212, rx: 80, ry: 50 },
            { id: 'kfog_s', label: 'Дальние костры', dir: 'S', x: 325, y: 354, rx: 94, ry: 36 },
            { id: 'kfog_nw', label: 'Тайная тропа', dir: 'NW', x: 118, y: 98, rx: 74, ry: 40 },
        ],
    },
    temple: {
        theme: 'temple',
        label: 'Храм / Святилище',
        entryName: 'Паперть / Главные врата',
        entryDesc: (nm) => `Вход в святилище «${nm}». Внутренние нефы, кельи, ризница и древняя крипта проявятся при исследовании.`,
        edgeRoad: 'road',
        defaultTravel: '2 мин',
        aiPromptHint: 'Создай 3–4 характерных зоны храма или святилища (главный алтарь, кельи служителей, библиотека свитков, ризница, сад уединения, подземная крипта).',
        aiSubKinds: 'temple|building|dungeon|place',
        fog: [
            { id: 'sfog_n', label: 'Святая святых / Алтарь', dir: 'N', x: 325, y: 70, rx: 94, ry: 36 },
            { id: 'sfog_e', label: 'Кельи и ризница', dir: 'E', x: 530, y: 212, rx: 80, ry: 50 },
            { id: 'sfog_s', label: 'Подземная крипта', dir: 'S', x: 325, y: 354, rx: 94, ry: 36 },
            { id: 'sfog_nw', label: 'Внутренний сад', dir: 'NW', x: 118, y: 98, rx: 74, ry: 40 },
        ],
    },
    wild: {
        theme: 'wild',
        label: 'Дикие земли / Лес / Горы',
        entryName: 'Опушка / Начало тропы',
        entryDesc: (nm) => `Входная тропа в дикую область «${nm}». В глубине под туманом могут скрываться поляны, логова зверей, древние алтари, пещеры или аномальные прогалины.`,
        edgeRoad: 'path',
        defaultTravel: '15 мин',
        aiPromptHint: 'Создай 3–4 характерных места дикой местности — леса, болот или гор (укромная поляна, ручей/брод, логово хищника, старая охотничья сторожка, пещера, заброшенный алтарь, аномальный очаг).',
        aiSubKinds: 'wild|mountain|dungeon|anomaly|camp|hazard|place',
        fog: [
            { id: 'wfog_n', label: 'Глухая чаща', dir: 'N', x: 325, y: 70, rx: 96, ry: 38 },
            { id: 'wfog_e', label: 'Дальние тропы', dir: 'E', x: 530, y: 212, rx: 82, ry: 52 },
            { id: 'wfog_s', label: 'Овраги и ручей', dir: 'S', x: 325, y: 354, rx: 96, ry: 38 },
            { id: 'wfog_nw', label: 'Заброшенная прогалина', dir: 'NW', x: 118, y: 98, rx: 78, ry: 42 },
        ],
    },
};

export function profileForMapKind(kind) {
    const k = String(kind || '').toLowerCase();
    if (MAP_LOC_PROFILES[k]) return MAP_LOC_PROFILES[k];
    if (k === 'mountain') return MAP_LOC_PROFILES.wild;
    if (k === 'hazard') return MAP_LOC_PROFILES.anomaly;
    if (k === 'guard') return MAP_LOC_PROFILES.camp;
    return MAP_LOC_PROFILES.settlement;
}

export function inferMapKind(kind, name) {
    const raw = String(kind || '').trim().toLowerCase();
    if (raw && MAP_GLYPHS[raw]) return raw;
    const h = `${raw} ${String(name || '')}`.toLowerCase();
    if (/аномал|разлом|проклят|искажен|скверн|мёртв\w*\s+земл|мертв\w*\s+земл|магическ\w*\s+очаг|эфирн\w*\s+бур|бездна|гиблы/.test(h)) return 'anomaly';
    if (/эпицентр|очаг|ловушк|вихр|прорыв|кристалл\w*\s+пол/.test(h)) return 'hazard';
    if (/усадьб|поместь/.test(h)) return 'manor';
    if (/башн|шпил|обсерватор|маяк/.test(h)) return 'tower';
    if (/город|столиц|крепост|замок|цитадел/.test(h)) return 'city';
    if (/квартал|район|трущоб|рыночн\w*\s+площад/.test(h)) return 'district';
    if (/лагер|стоянк|бивуак|привал|табор/.test(h)) return 'camp';
    if (/деревн|село|пос[её]л|хутор|слобод/.test(h)) return 'settlement';
    if (/таверн|трактир|постоял|харчевн/.test(h)) return 'tavern';
    if (/лавк|базар|рынок|магазин|скупщик|шве[яиею]|ателье|портн|кузн|торгов|алхим|мастерск|гильди/.test(h)) return 'shop';
    if (/страж|пост|казарм|застав|гарнизон/.test(h)) return 'guard';
    if (/храм|церков|святилищ|часовн|алтар/.test(h)) return 'temple';
    if (/руин|подземел|склеп|логово|пещер|грот|катакомб|крипт/.test(h)) return 'dungeon';
    if (/лес|рощ|чащ|болот|пущ|полян|опушк/.test(h)) return 'wild';
    if (/гор|холм|скал|перевал|ущел/.test(h)) return 'mountain';
    if (/дорог|тракт|пустыр|мост|перекрёст|перекрест|троп/.test(h)) return 'road';
    if (/въезд|околиц|ворот|периметр|кромк/.test(h)) return 'entry';
    if (/дом|изб|сарай|амбар|конюшн|баня|склад/.test(h)) return 'building';
    return 'place';
}

export function isDrillableKind(kind, name) {
    if (['manor', 'settlement', 'city', 'anomaly', 'tower', 'dungeon', 'camp', 'temple', 'wild', 'mountain'].includes(kind)) return true;
    return /деревн|город|столиц|крепост|посел|лагер|стоянк|замок|усадьб|руин|храм|святилищ|подземел|слобод|хутор|аномал|разлом|проклят|башн|шпил|лес|чащ|болот|пещер|грот|катакомб|горы/i.test(String(name || ''));
}

// ---------- Детерминированный генератор top-down планов (улицы, реки/мосты, деревья, поля, геометрические постройки) ----------
export function mapHashStr(s) {
    let h = 2166136261;
    const str = String(s || 'hw');
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
}
export function mapMakeRng(seed) {
    let a = (seed >>> 0) || 123456789;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export function ptSegDistAndAngle(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (!l2) return { d: Math.hypot(px - x1, py - y1), ang: 0 };
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    const jx = x1 + t * dx, jy = y1 + t * dy;
    return { d: Math.hypot(px - jx, py - jy), ang: Math.atan2(dy, dx) * 180 / Math.PI };
}
export function segIntersectPt(ax, ay, bx, by, cx, cy, dx, dy) {
    const denom = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
    if (Math.abs(denom) < 1e-6) return null;
    const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / denom;
    const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / denom;
    if (t >= 0.05 && t <= 0.95 && u >= 0.05 && u <= 0.95) {
        return { x: Math.round(ax + t * (bx - ax)), y: Math.round(ay + t * (by - ay)), ang: Math.round(Math.atan2(by - ay, bx - ax) * 180 / Math.PI) };
    }
    return null;
}

export function populatePlanSlots(plan, rng, isCity, isSettlement, isDungeon, isCamp) {
    plan.slots = Array.isArray(plan.slots) ? plan.slots : [];
    const shapes = isDungeon ? ['rect', 'square', 'oct'] : (isCamp ? ['square', 'oct', 'rect'] : ['rect', 'rect', 'square', 'lshape', 'oct']);
    const targetSlots = isCity ? 44 : (isSettlement ? 34 : (isDungeon ? 18 : 16));
    if (plan.slots.length >= targetSlots) return;

    const minDistPoly = (x, y, polyList) => {
        let best = { d: 1e9, ang: 0 };
        for (const poly of polyList || []) {
            for (let i = 0; i < poly.length - 1; i++) {
                const res = ptSegDistAndAngle(x, y, poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1]);
                if (res.d < best.d) best = res;
            }
        }
        return best;
    };

    const plaza = plan.plaza || null;
    const roads = plan.roads || [];
    const river = plan.river || [];
    const fields = plan.fields || [];
    let nextNum = plan.slots.length + 1;

    for (let attempt = 0; attempt < 1900 && plan.slots.length < targetSlots; attempt++) {
        const x = Math.round(46 + rng() * (MAP_VB_W - 92));
        const y = Math.round(44 + rng() * (MAP_VB_H - 88));
        const sh = shapes[Math.floor(rng() * shapes.length)];
        let w = 30, h = 20;
        if (sh === 'square') { w = h = Math.round((isDungeon ? 32 : 20) + rng() * 9); }
        else if (sh === 'oct') { w = h = Math.round((isDungeon ? 32 : 22) + rng() * 7); }
        else if (sh === 'lshape') { w = Math.round(30 + rng() * 11); h = Math.round(24 + rng() * 9); }
        else { w = Math.round((isDungeon ? 38 : 26) + rng() * 14); h = Math.round((isDungeon ? 26 : 16) + rng() * 7); }
        const rad = Math.hypot(w, h) * 0.5;

        if (plaza && Math.hypot(x - plaza.x, y - plaza.y) < plaza.r + rad + 5) continue;
        if (Math.hypot(x - 165, y - 222) < 32 + rad) continue;
        const rd = minDistPoly(x, y, roads);
        if (isDungeon) {
            if (rd.d > 42 + rad) continue;
        } else {
            if (rd.d < 10 + rad || rd.d > 38 + rad) continue;
        }
        if (river.length && minDistPoly(x, y, [river]).d < 15 + rad) continue;
        if (fields.some(f => Math.abs(x - f.x) < f.w * 0.54 + rad && Math.abs(y - f.y) < f.h * 0.54 + rad)) continue;
        if (plan.slots.some(s => Math.hypot(x - s.x, y - s.y) < (rad + s.rad + 3))) continue;

        let rot = isDungeon ? 0 : Math.round(rd.ang);
        if (!isDungeon && rng() > 0.5) rot += 90;
        const id = `slot_${nextNum++}`;
        if (plan.slots.some(s => s.id === id)) continue;
        plan.slots.push({
            id,
            x, y, w, h, rad: Math.round(rad),
            shape: sh,
            rot,
            large: (w * h) >= 760,
        });
    }
}

export function buildTopDownPlan(locName, locKind) {
    const k = inferMapKind(locKind, locName);
    const rng = mapMakeRng(mapHashStr(`${k}:${locName}`));
    const isCity = k === 'city';
    const isSettlement = k === 'settlement' || isCity;
    const isDungeon = k === 'dungeon' || k === 'tower' || k === 'temple';
    const isAnomaly = k === 'anomaly' || k === 'hazard';
    const isCamp = k === 'camp' || k === 'guard';

    const roads = [];
    const river = [];
    const bridges = [];
    const fields = [];
    const trees = [];
    const slots = [];
    let plaza = null;
    let wallPoly = '';

    if (isSettlement) {
        const hasRiver = (rng() > 0.36) && !isCity;
        const cx = Math.round(310 + (rng() - 0.5) * 38);
        const cy = Math.round(210 + (rng() - 0.5) * 26);
        const plazaR = isCity ? 44 : 36;
        plaza = { x: cx, y: cy, r: plazaR, kind: hasRiver ? 'well' : (isCity ? 'fountain' : 'grove') };

        const yL = Math.round(196 + (rng() - 0.5) * 34);
        const yR = Math.round(206 + (rng() - 0.5) * 34);
        roads.push([[18, yL], [165, Math.round(216 + (rng() - 0.5) * 22)], [cx, cy], [475, Math.round(202 + (rng() - 0.5) * 22)], [622, yR]]);
        const xT = Math.round(300 + (rng() - 0.5) * 56);
        const xB = Math.round(330 + (rng() - 0.5) * 56);
        roads.push([[xT, 14], [cx - 10, 114], [cx, cy], [cx + 12, 306], [xB, 406]]);
        roads.push([[165, 216], [176, 104], [316, 94], [464, 108], [475, 202]]);
        roads.push([[165, 216], [180, 322], [326, 332], [470, 316], [475, 202]]);
        // Боковые переулки для плотной жилой застройки
        roads.push([[176, 104], [92, 92], [76, 175]]);
        roads.push([[470, 316], [552, 324], [568, 250]]);
        if (isCity) {
            roads.push([[94, 78], [546, 78], [566, 210], [546, 342], [94, 342], [74, 210], [94, 78]]);
            wallPoly = '72,42 568,42 608,210 568,378 72,378 32,210';
        }
        if (hasRiver) {
            const ry1 = Math.round(92 + rng() * 46);
            const ry2 = Math.round(252 + rng() * 56);
            river.push([10, ry1], [190, ry1 + 36], [352, ry2 - 22], [512, ry2 + 16], [630, ry2 - 8]);
            for (const poly of roads) {
                for (let i = 0; i < poly.length - 1; i++) {
                    for (let j = 0; j < river.length - 1; j++) {
                        const hit = segIntersectPt(poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1], river[j][0], river[j][1], river[j + 1][0], river[j + 1][1]);
                        if (hit && !bridges.some(b => Math.hypot(b.x - hit.x, b.y - hit.y) < 34)) {
                            bridges.push(hit);
                        }
                    }
                }
            }
        }
    } else if (isDungeon) {
        roads.push([[85, 215], [220, 215], [320, 215], [455, 215], [555, 215]]);
        roads.push([[220, 215], [220, 105], [430, 105]]);
        roads.push([[320, 215], [320, 320], [500, 320]]);
        roads.push([[455, 215], [455, 115]]);
    } else if (isCamp) {
        const cx = 320, cy = 210;
        plaza = { x: cx, y: cy, r: 34, kind: 'fire' };
        roads.push([[45, 220], [165, 222], [cx, cy], [475, 200], [595, 195]]);
        roads.push([[cx, cy], [260, 110], [410, 110], [cx, cy]]);
        roads.push([[cx, cy], [255, 315], [420, 315], [cx, cy]]);
    } else {
        roads.push([[40, 230], [165, 225], [305, 195], [455, 215], [595, 190]]);
        roads.push([[305, 195], [270, 95], [385, 70]]);
        roads.push([[305, 195], [345, 315], [475, 345]]);
        if (isAnomaly) {
            river.push([265, 75], [340, 165], [325, 210], [415, 265], [470, 355]);
        } else if (rng() > 0.45) {
            river.push([120, 20], [175, 155], [210, 290], [185, 405]);
        }
    }

    const minDistPoly = (x, y, polyList) => {
        let best = { d: 1e9, ang: 0 };
        for (const poly of polyList) {
            for (let i = 0; i < poly.length - 1; i++) {
                const res = ptSegDistAndAngle(x, y, poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1]);
                if (res.d < best.d) best = res;
            }
        }
        return best;
    };

    const plan = { k, isCity, isDungeon, isAnomaly, roads, river, bridges, plaza, wallPoly, fields, trees, slots };
    populatePlanSlots(plan, rng, isCity, isSettlement, isDungeon, isCamp);

    // Участки полей/огородов на окраинах
    if (!isDungeon && !isCity) {
        for (let attempt = 0; attempt < 180 && fields.length < 4; attempt++) {
            const fx = Math.round(62 + rng() * (MAP_VB_W - 124));
            const fy = Math.round(56 + rng() * (MAP_VB_H - 112));
            const fw = Math.round(46 + rng() * 24);
            const fh = Math.round(30 + rng() * 16);
            const fr = Math.hypot(fw, fh) * 0.5;
            if (plaza && Math.hypot(fx - plaza.x, fy - plaza.y) < plaza.r + fr + 14) continue;
            if (minDistPoly(fx, fy, roads).d < 15 + fr) continue;
            if (river.length && minDistPoly(fx, fy, [river]).d < 15 + fr) continue;
            if (slots.some(s => Math.hypot(fx - s.x, fy - s.y) < (fr + s.rad + 8))) continue;
            if (fields.some(f => Math.hypot(fx - f.x, fy - f.y) < (fr + 42))) continue;
            fields.push({ x: fx, y: fy, w: fw, h: fh, rot: Math.round((rng() - 0.5) * 16) });
        }
    }

    // Деревья / кусты
    if (!isDungeon) {
        const treeTarget = isSettlement ? 18 : 26;
        for (let attempt = 0; attempt < 320 && trees.length < treeTarget; attempt++) {
            const tx = Math.round(34 + rng() * (MAP_VB_W - 68));
            const ty = Math.round(32 + rng() * (MAP_VB_H - 64));
            const tr = Math.round(6 + rng() * 5);
            if (plaza && Math.hypot(tx - plaza.x, ty - plaza.y) < plaza.r + tr + 4) continue;
            if (minDistPoly(tx, ty, roads).d < 12 + tr) continue;
            if (river.length && minDistPoly(tx, ty, [river]).d < 14 + tr) continue;
            if (slots.some(s => Math.hypot(tx - s.x, ty - s.y) < (tr + s.rad + 4))) continue;
            if (fields.some(f => Math.abs(tx - f.x) < f.w * 0.55 + tr && Math.abs(ty - f.y) < f.h * 0.55 + tr)) continue;
            if (trees.some(t => Math.hypot(tx - t.x, ty - t.y) < (tr + t.r + 3))) continue;
            trees.push({ x: tx, y: ty, r: tr });
        }
    }

    return plan;
}

const _mapPlanCache = new Map();

export function getLevelPlan(lvl, levelId) {
    if (!lvl || levelId === 'kingdom' || levelId === 'manor') return null;
    const title = lvl.title || String(levelId || '').slice(4);
    const k = inferMapKind(lvl.kind, title);
    const cacheKey = `${k}:${title}`;
    let plan = _mapPlanCache.get(cacheKey);
    if (!plan) {
        plan = buildTopDownPlan(title, k);
        if (_mapPlanCache.size > 80) _mapPlanCache.clear();
        _mapPlanCache.set(cacheKey, plan);
    }
    if (lvl.plan) delete lvl.plan;
    return plan;
}

export function stripPersistedMapPlans(st) {
    if (!st?.map?.levels || typeof st.map.levels !== 'object') return;
    for (const lv of Object.values(st.map.levels)) {
        if (lv && typeof lv === 'object' && 'plan' in lv) delete lv.plan;
    }
}

export function compassDirBetween(ax, ay, bx, by) {
    const ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
    if (ang >= -22.5 && ang < 22.5) return 'E';
    if (ang >= 22.5 && ang < 67.5) return 'SE';
    if (ang >= 67.5 && ang < 112.5) return 'S';
    if (ang >= 112.5 && ang < 157.5) return 'SW';
    if (ang >= 157.5 || ang < -157.5) return 'W';
    if (ang >= -157.5 && ang < -112.5) return 'NW';
    if (ang >= -112.5 && ang < -67.5) return 'N';
    return 'NE';
}

// Подбор свободного геометрического здания/зала вдоль улицы под новую точку
export function claimBestSlotForNode(lvl, anchorX, anchorY, dirCode, kind, levelId = '') {
    const plan = lvl?.plan || getLevelPlan(lvl, levelId || `loc:${lvl?.title || ''}`);
    if (!plan || !Array.isArray(plan.slots) || !plan.slots.length) return null;
    const used = new Set((lvl.nodes || []).map(n => n.slotId).filter(Boolean));
    const free = plan.slots.filter(s => !used.has(s.id) && !(lvl.nodes||[]).some(n=>Math.hypot(n.x-s.x,n.y-s.y)<Math.max(31,s.rad+13)));
    if (!free.length) return null;

    const [dx, dy] = MAP_DIR_VEC[String(dirCode || 'E').toUpperCase()] || [1, 0];
    const wantLarge = ['tavern', 'temple', 'guard', 'district', 'city', 'anomaly'].includes(String(kind || ''));
    let best = null, bestScore = -1e9;
    for (const s of free) {
        const vx = s.x - anchorX, vy = s.y - anchorY;
        const dist = Math.hypot(vx, vy) || 1;
        const align = (vx / dist) * dx + (vy / dist) * dy; // -1..+1
        let score = align * 85 - Math.abs(dist - 125) * 0.25;
        if (wantLarge && s.large) score += 18;
        if (!wantLarge && !s.large) score += 8;
        if (score > bestScore) { bestScore = score; best = s; }
    }
    return best;
}


// ---------- v22.1: Расширенный двор Усадьбы (свободные участки под застройку) и динамические архитектурные чертежи построек ----------
export const MANOR_YARD_BOUNDS = { x: -340, y: -220, w: 1320, h: 760 };

export const MANOR_YARD_PLOTS = [
    { id: 'plot_w1', label: 'Западный участок 1', x: -134, y: 18, w: 150, h: 96, pathTo: [46, 66] },
    { id: 'plot_w2', label: 'Западный участок 2', x: -134, y: 152, w: 150, h: 112, pathTo: [46, 208] },
    { id: 'plot_w3', label: 'Юго-западный участок', x: -134, y: 312, w: 158, h: 102, pathTo: [46, 363] },
    { id: 'plot_sw', label: 'Южный двор · запад', x: 52, y: 312, w: 162, h: 102, pathTo: [298, 363] },
    { id: 'plot_se', label: 'Южный двор · восток', x: 426, y: 312, w: 162, h: 102, pathTo: [342, 363] },
    { id: 'plot_e1', label: 'Восточный участок 1', x: 624, y: 18, w: 150, h: 96, pathTo: [594, 66] },
    { id: 'plot_e2', label: 'Восточный участок 2', x: 624, y: 152, w: 150, h: 112, pathTo: [594, 208] },
    { id: 'plot_e3', label: 'Юго-восточный участок', x: 616, y: 312, w: 158, h: 102, pathTo: [594, 363] },
    { id: 'plot_n1', label: 'Северный участок · запад', x: -134, y: -98, w: 184, h: 86, pathTo: [120, -55] },
    { id: 'plot_n2', label: 'Северный участок · восток', x: 590, y: -98, w: 184, h: 86, pathTo: [520, -55] },
    ...Array.from({length:8},(_,i)=>({id:'plot_outer'+i,label:'Участок '+(11+i),x:i<4?-316:800,y:-98+i%4*135,w:155,h:102,pathTo:[i<4?-150:790,-47+i%4*135]})),
    ...Array.from({length:6},(_,i)=>({id:'plot_north'+i,label:'Север '+(i+1),x:-200+176*i,y:-205,w:156,h:84,pathTo:[-122+176*i,-108]})),
];

export const BUILDING_TYPE_PRESETS = [
    { id: 'living', label: 'Жилой флигель / Дом', glyph: '⌂', roof: 'h', mapKind: 'building' },
    { id: 'barracks', label: 'Казарма / Пост охраны', glyph: '⚔', roof: 'h', mapKind: 'guard' },
    { id: 'workshop', label: 'Мастерская / Кузница / Лаборатория', glyph: '⚒', roof: 'v', mapKind: 'building' },
    { id: 'storage', label: 'Склад / Хранилище / Арсенал', glyph: '▣', roof: 'h', mapKind: 'building' },
    { id: 'bath', label: 'Баня / Купальня / Лечебница', glyph: '♨', roof: 'h', mapKind: 'building' },
    { id: 'tower', label: 'Башня / Обсерватория', glyph: '♖', roof: 'v', mapKind: 'tower' },
    { id: 'garden', label: 'Теплица / Сад / Конюшня', glyph: '🌿', roof: 'shed', mapKind: 'building' },
    { id: 'hall', label: 'Зал / Библиотека / Храм', glyph: '✦', roof: 'h', mapKind: 'temple' },
];

export function inferRoomDecor(name, desc = '') {
    const h = `${name || ''} ${desc || ''}`.toLowerCase();
    if (/камер|клетк|темниц|пыточ|карцер|узник|оков/.test(h)) return { glyph: '⛓', prop: 'cell' };
    if (/купальн|ванн|душ|уборн|баня|парн|бадь|мыльн|источник/.test(h)) return { glyph: '♨', prop: 'tub' };
    if (/кухн|столов|трапезн|очаг|камин|печ[ьи]|гостин|общ\w*\s+зал/.test(h)) return { glyph: '🔥', prop: 'hearth_table' };
    if (/спальн|жиль|жилая|жилой|покои|койк|кроват|кель|казарм|комнат/.test(h)) {
        const isDouble = /супруж|двуспальн|хозяйск|господ|главн/.test(h);
        return { glyph: '🛏', prop: isDouble ? 'bed2' : 'bed1_desk' };
    }
    if (/мастерск|кузн|лаборатор|алхим|верстак|голем/.test(h)) return { glyph: '⚒', prop: 'desk_crate' };
    if (/библиотек|кабинет|архив|учебн|штаб|канцеляр/.test(h)) return { glyph: '📜', prop: 'desk_table' };
    if (/склад|кладов|хранилищ|погреб|арсенал|оружейн|чулан|припас/.test(h)) return { glyph: '▣', prop: 'crate_barrel' };
    if (/лестниц|чердак|2-?й\s+этаж|спуск|подвал/.test(h)) return { glyph: '▲', prop: 'stairs' };
    if (/коридор|прихож|холл|тамбур|вход/.test(h)) return { glyph: '·', prop: 'none' };
    return { glyph: '🚪', prop: 'table' };
}

export const INTERIOR_LAYOUT_PRESETS = [
    { id: 'auto', label: 'Авто (умный подбор по составу комнат)' },
    { id: 't_corridor', label: 'Т-план: верхний зал + центральный коридор с крыльями' },
    { id: 'v_corridor', label: 'Вертикальный коридор (2 крыла слева и справа)' },
    { id: 'h_corridor', label: 'Горизонтальный коридор (2 ряда сверху и снизу)' },
    { id: 'custom', label: 'Свободный конструктор сетки (ручное / ИИ размещение 12×N)' },
];

const MAIN_HALL_RE = /^(?:общ\w*\s+зал|главн\w*\s+зал|зал\b|гостин|столов|трапезн|кают-?компан|при[её]мн|холл\s+и\s+кухн|кухн\w*\s+и\s+столов|больш\w*\s+зал)/i;
const CORRIDOR_NAME_RE = /^(?:коридор|общий коридор|главный коридор|центральный коридор|прихожая|тамбур|проход)$/i;

export const CUSTOM_GRID_COLS = 12;
const CG_ORIGIN_X = 47;
const CG_ORIGIN_Y = 36;
const CG_CELL_W = 40;
const CG_ROW_H = 40;
const CG_GAP = 6;

function gridToRect(gx, gy, gw, gh) {
    const x = CG_ORIGIN_X + gx * (CG_CELL_W + CG_GAP);
    const y = CG_ORIGIN_Y + gy * (CG_ROW_H + CG_GAP);
    const w = gw * CG_CELL_W + Math.max(0, gw - 1) * CG_GAP;
    const h = gh * CG_ROW_H + Math.max(0, gh - 1) * CG_GAP;
    return { x, y, w, h };
}

function buildPropsForRoomRect(rm, propKind) {
    const out = [];
    const { x, y, w, h } = rm;
    // Оставляем верхние ~38px свободными для заголовка комнаты и подписи, мебель ставим в нижней зоне
    if (w < 84 || h < 66) return out;
    const safeTop = y + 40;
    const availH = (y + h - 6) - safeTop;
    if (availH < 18) return out;

    if (propKind === 'bed2') {
        const bh = Math.min(30, availH);
        out.push({ kind: 'bed2', x: x + 10, y: y + h - bh - 6, w: Math.min(46, Math.round(w * 0.32)), h: bh });
        if (w >= 130) out.push({ kind: 'desk', x: x + w - 46, y: y + h - 24, w: 36, h: 16 });
    } else if (propKind === 'bed1_desk') {
        const bh = Math.min(22, availH);
        out.push({ kind: 'bed1', x: x + 10, y: y + h - bh - 6, w: Math.min(42, Math.round(w * 0.30)), h: bh });
        if (w >= 126) out.push({ kind: 'desk', x: x + w - 42, y: y + h - 22, w: 32, h: 15 });
    } else if (propKind === 'hearth_table') {
        // Очаг слева снизу (никогда не наезжает на заголовок по центру!), стол по центру снизу
        if (w >= 150) {
            out.push({ kind: 'hearth', x: x + 14, y: y + h - 22, w: 42, h: 14 });
            out.push({ kind: 'table', x: x + Math.round(w / 2) - 34, y: y + h - 26, w: 68, h: 18 });
            if (w >= 340) out.push({ kind: 'table', x: x + w - 82, y: y + h - 26, w: 64, h: 18 });
        } else {
            out.push({ kind: 'table', x: x + Math.round(w / 2) - 24, y: y + h - 24, w: 48, h: 16 });
        }
    } else if (propKind === 'tub') {
        const r = Math.min(20, Math.floor(Math.min(w * 0.18, availH * 0.45)));
        if (r >= 9) out.push({ kind: 'tub', x: x + w - r - 12, y: y + h - r - 6, r });
    } else if (propKind === 'desk_crate') {
        out.push({ kind: 'desk', x: x + 10, y: y + h - 23, w: Math.min(46, Math.round(w * 0.34)), h: 16 });
        if (w >= 122) out.push({ kind: 'crate', x: x + w - 36, y: y + h - 23, w: 26, h: 16 });
    } else if (propKind === 'desk_table') {
        out.push({ kind: 'table', x: x + 12, y: y + h - 24, w: Math.min(54, Math.round(w * 0.38)), h: 17 });
    } else if (propKind === 'crate_barrel') {
        out.push({ kind: 'crate', x: x + 10, y: y + h - 23, w: 28, h: 16 });
        if (w >= 112) out.push({ kind: 'barrel', x: x + w - 20, y: y + h - 16, r: 8 });
    } else if (propKind === 'stairs') {
        out.push({ kind: 'stairs', x: x + w - 58, y: y + h - 26, w: 48, h: 19 });
    } else if (propKind === 'cell') {
        out.push({ kind: 'bed1', x: x + 10, y: y + h - 24, w: 36, h: 18 });
        if (w >= 116) out.push({ kind: 'table', x: x + w - 34, y: y + h - 22, w: 24, h: 15 });
    } else if (propKind === 'table') {
        out.push({ kind: 'table', x: x + Math.round(w / 2) - 24, y: y + h - 24, w: 48, h: 16 });
    }
    return out;
}

function resolveDoorLineForRect(rm, side, gap = CG_GAP) {
    const half = Math.round(gap / 2);
    const cx = Math.round(rm.x + rm.w / 2);
    const cy = Math.round(rm.y + rm.h / 2);
    const spanH = Math.min(18, Math.max(10, Math.round(rm.w * 0.16)));
    const spanV = Math.min(18, Math.max(10, Math.round(rm.h * 0.22)));
    if (side === 'left') return { x1: rm.x - half, y1: cy - spanV, x2: rm.x - half, y2: cy + spanV };
    if (side === 'right') return { x1: rm.x + rm.w + half, y1: cy - spanV, x2: rm.x + rm.w + half, y2: cy + spanV };
    if (side === 'top') return { x1: cx - spanH, y1: rm.y - half, x2: cx + spanH, y2: rm.y - half };
    if (side === 'bottom') return { x1: cx - spanH, y1: rm.y + rm.h + half, x2: cx + spanH, y2: rm.y + rm.h + half };
    return null;
}

function autoDoorSideBetween(rm, targets) {
    if (!targets || !targets.length) return 'none';
    const gapTol = 14;
    let bestSide = 'none';
    let bestOverlap = 0;
    const overlap1D = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
    for (const t of targets) {
        if (!t || t === rm) continue;
        // Right wall of rm touches left wall of t
        if (Math.abs((rm.x + rm.w) - t.x) <= gapTol) {
            const ov = overlap1D(rm.y, rm.y + rm.h, t.y, t.y + t.h);
            if (ov > bestOverlap) { bestOverlap = ov; bestSide = 'right'; }
        }
        // Left wall of rm touches right wall of t
        if (Math.abs(rm.x - (t.x + t.w)) <= gapTol) {
            const ov = overlap1D(rm.y, rm.y + rm.h, t.y, t.y + t.h);
            if (ov > bestOverlap) { bestOverlap = ov; bestSide = 'left'; }
        }
        // Bottom wall of rm touches top wall of t
        if (Math.abs((rm.y + rm.h) - t.y) <= gapTol) {
            const ov = overlap1D(rm.x, rm.x + rm.w, t.x, t.x + t.w);
            if (ov > bestOverlap) { bestOverlap = ov; bestSide = 'bottom'; }
        }
        // Top wall of rm touches bottom wall of t
        if (Math.abs(rm.y - (t.y + t.h)) <= gapTol) {
            const ov = overlap1D(rm.x, rm.x + rm.w, t.x, t.x + t.w);
            if (ov > bestOverlap) { bestOverlap = ov; bestSide = 'top'; }
        }
    }
    return bestOverlap >= 16 ? bestSide : 'none';
}

export const PORTAL_POS_LABELS = {
    bottom: 'Стена ↓',
    top: 'Стена ↑',
    left: 'Стена ←',
    right: 'Стена →',
    bl: 'Угол ↙',
    br: 'Угол ↘',
    tl: 'Угол ↖',
    tr: 'Угол ↗',
};

export function computeOverlayPortalRect(rm, pos = 'bottom', kind = 'exit', label = '') {
    if (!rm) return null;
    const shortLbl = String(label || (kind === 'exit' ? 'Выход' : (kind === 'stairs_up' ? 'Наверх' : 'Вниз'))).trim();
    const isStairs = kind === 'stairs_up' || kind === 'stairs_down';
    const estW = Math.min(118, Math.max(isStairs ? 78 : 74, shortLbl.length * 6.0 + (isStairs ? 30 : 24)));
    const w = Math.round(Math.min(estW, Math.max(66, rm.w - 8)));
    const h = isStairs ? 24 : 22;

    if (pos === 'bottom') {
        return { x: Math.round(rm.x + (rm.w - w) / 2), y: Math.round(rm.y + rm.h - Math.round(h / 2) + 2), w, h };
    }
    if (pos === 'top') {
        return { x: Math.round(rm.x + (rm.w - w) / 2), y: Math.round(rm.y - Math.round(h / 2) - 2), w, h };
    }
    if (pos === 'left') {
        const lw = Math.min(w, 86);
        return { x: Math.round(rm.x - 10), y: Math.round(rm.y + (rm.h - h) / 2), w: lw, h };
    }
    if (pos === 'right') {
        const rw = Math.min(w, 86);
        return { x: Math.round(rm.x + rm.w - rw + 10), y: Math.round(rm.y + (rm.h - h) / 2), w: rw, h };
    }
    if (pos === 'tl') return { x: Math.round(rm.x + 6), y: Math.round(rm.y + 6), w, h };
    if (pos === 'tr') return { x: Math.round(rm.x + rm.w - w - 6), y: Math.round(rm.y + 6), w, h };
    if (pos === 'bl') return { x: Math.round(rm.x + 6), y: Math.round(rm.y + rm.h - h - 6), w, h };
    // default 'br'
    return { x: Math.round(rm.x + rm.w - w - 6), y: Math.round(rm.y + rm.h - h - 6), w, h };
}

export function generatePresetGridCells(roomsData, mode = 'auto', { topHallName = '', corridorName = 'Коридор', exitLabel = 'Выход во двор', exitJump = 'yard', exitKind = 'exit', exitPos = '' } = {}) {
    const defPortalPos = (fallback) => exitPos || (exitKind === 'exit' ? fallback : 'br');
    const cleanRooms = (Array.isArray(roomsData) ? roomsData : []).filter(r => r && r.name);
    const list = cleanRooms.length
        ? cleanRooms
        : [{ name: 'Общий зал', desc: '' }];

    const explicitHallIdx = list.length >= 2
        ? list.findIndex(r => CORRIDOR_NAME_RE.test(String(r.name || '').trim()) || r.zone === 'corridor')
        : -1;
    const hallItem = explicitHallIdx >= 0 ? list[explicitHallIdx] : null;
    const bodyRooms = explicitHallIdx >= 0 ? list.filter((_, idx) => idx !== explicitHallIdx) : list;
    const total = bodyRooms.length;

    const findMainHallIdx = () => {
        if (topHallName) {
            const byPref = bodyRooms.findIndex(r => r.name.toLowerCase() === topHallName.toLowerCase());
            if (byPref >= 0) return byPref;
        }
        const byZone = bodyRooms.findIndex(r => r.zone === 'top' || r.zone === 'top_wide');
        if (byZone >= 0) return byZone;
        return bodyRooms.findIndex(r => MAIN_HALL_RE.test(String(r.name || '').trim()));
    };

    const mainHallIdx = findMainHallIdx();
    let effMode = mode || 'auto';
    if (effMode === 'auto') {
        if (total <= 3) effMode = 'compact';
        else if (mainHallIdx >= 0 && total >= 3) effMode = 't_corridor';
        else if (total >= 5) effMode = 'v_corridor';
        else effMode = 'h_corridor';
    }

    const cells = [];
    const portals = [];
    const corrKey = hallItem ? hallItem.name : corridorName;

    if ((effMode==='compact' && total>6)||(effMode==='h_corridor'&&total>12))effMode='v_corridor';
    if (effMode === 'compact') {
        const cols = Math.max(1, total);
        const baseW = Math.floor(12 / cols);
        let curX = 0;
        bodyRooms.forEach((r, idx) => {
            const gw = (idx === cols - 1) ? (12 - curX) : baseW;
            cells.push({ key: r.name, kind: 'room', gx: curX, gy: 0, gw, gh: 4, door: 'bottom' });
            curX += gw;
        });
        // Коридор занимает всю ширину снизу — выход ставится компактной накладной дверью на нижнюю стену!
        cells.push({ key: corrKey, kind: 'corridor', gx: 0, gy: 4, gw: 12, gh: 2, door: 'none' });
        portals.push({ id: 'p_exit_main', kind: exitKind, label: exitLabel, anchorRoom: corrKey, pos: defPortalPos('bottom'), jumpSub: exitJump });
        return { resolvedMode: 'compact', cells, portals };
    }

    if (effMode === 't_corridor') {
        // Т-план: верхний зал на всю ширину + вертикальный коридор по центру НА ВСЮ ВЫСОТУ + левое/правое крылья;
        // выход — накладной портал на нижней стене коридора (не съедает клетку!)
        const topIdx = mainHallIdx >= 0 ? mainHallIdx : 0;
        const topRoom = bodyRooms[topIdx];
        const wingRooms = bodyRooms.filter((_, idx) => idx !== topIdx);
        const leftRooms = [];
        const rightRooms = [];
        const unassigned = [];
        for (const r of wingRooms) {
            if (r.zone === 'left') leftRooms.push(r);
            else if (r.zone === 'right') rightRooms.push(r);
            else unassigned.push(r);
        }
        const targetLeft = Math.ceil(wingRooms.length / 2);
        for (const r of unassigned) {
            if (leftRooms.length < targetLeft) leftRooms.push(r);
            else rightRooms.push(r);
        }

        const wingRows = Math.max(1, leftRooms.length, rightRooms.length);
        const topH = 2;
        const rmH = 2;
        const totalWingGridH = wingRows * rmH;

        cells.push({ key: topRoom.name, kind: 'room', gx: 0, gy: 0, gw: 12, gh: topH, door: 'arch_bottom' });
        cells.push({ key: corrKey, kind: 'corridor', gx: 5, gy: topH, gw: 2, gh: totalWingGridH, door: 'none' });
        portals.push({ id: 'p_exit_main', kind: exitKind, label: exitLabel, anchorRoom: corrKey, pos: defPortalPos('bottom'), jumpSub: exitJump });

        leftRooms.forEach((r, idx) => {
            const gy = topH + idx * rmH;
            const gh = (idx === leftRooms.length - 1 && leftRooms.length < wingRows)
                ? (totalWingGridH - idx * rmH)
                : rmH;
            cells.push({ key: r.name, kind: 'room', gx: 0, gy, gw: 5, gh, door: 'right' });
        });
        rightRooms.forEach((r, idx) => {
            const gy = topH + idx * rmH;
            const gh = (idx === rightRooms.length - 1 && rightRooms.length < wingRows)
                ? (totalWingGridH - idx * rmH)
                : rmH;
            cells.push({ key: r.name, kind: 'room', gx: 7, gy, gw: 5, gh, door: 'left' });
        });
        return { resolvedMode: 't_corridor', cells, portals };
    }

    if (effMode === 'v_corridor') {
        const leftRooms = [];
        const rightRooms = [];
        const unassigned = [];
        for (const r of bodyRooms) {
            if (r.zone === 'left') leftRooms.push(r);
            else if (r.zone === 'right') rightRooms.push(r);
            else unassigned.push(r);
        }
        const targetLeft = Math.ceil(bodyRooms.length / 2);
        for (const r of unassigned) {
            if (leftRooms.length < targetLeft) leftRooms.push(r);
            else rightRooms.push(r);
        }
        const wingRows = Math.max(1, leftRooms.length, rightRooms.length);
        const rmH = 2;
        const totalH = wingRows * rmH;

        cells.push({ key: corrKey, kind: 'corridor', gx: 5, gy: 0, gw: 2, gh: totalH, door: 'none' });
        portals.push({ id: 'p_exit_main', kind: exitKind, label: exitLabel, anchorRoom: corrKey, pos: defPortalPos('bottom'), jumpSub: exitJump });
        leftRooms.forEach((r, idx) => {
            const gy = idx * rmH;
            const gh = (idx === leftRooms.length - 1 && leftRooms.length < wingRows) ? (totalH - gy) : rmH;
            cells.push({ key: r.name, kind: 'room', gx: 0, gy, gw: 5, gh, door: 'right' });
        });
        rightRooms.forEach((r, idx) => {
            const gy = idx * rmH;
            const gh = (idx === rightRooms.length - 1 && rightRooms.length < wingRows) ? (totalH - gy) : rmH;
            cells.push({ key: r.name, kind: 'room', gx: 7, gy, gw: 5, gh, door: 'left' });
        });
        return { resolvedMode: 'v_corridor', cells, portals };
    }

    // h_corridor (горизонтальный коридор на всю ширину + накладной выход на левой стене коридора)
    const topCnt = Math.ceil(total / 2);
    const botCnt = Math.max(0, total - topCnt);
    const gridCols = Math.max(12, Math.max(topCnt, botCnt) * 3);
    const placeRow = (arr, gy, doorSide) => {
        if (!arr.length) return;
        const baseW = Math.floor(gridCols / arr.length);
        let cx = 0;
        arr.forEach((r, idx) => {
            const gw = (idx === arr.length - 1) ? (gridCols - cx) : baseW;
            cells.push({ key: r.name, kind: 'room', gx: cx, gy, gw, gh: 3, door: doorSide });
            cx += gw;
        });
    };
    placeRow(bodyRooms.slice(0, topCnt), 0, 'bottom');
    cells.push({ key: corrKey, kind: 'corridor', gx: 0, gy: 3, gw: gridCols, gh: 1, door: 'none' });
    portals.push({ id: 'p_exit_main', kind: exitKind, label: exitLabel, anchorRoom: corrKey, pos: defPortalPos('left'), jumpSub: exitJump });
    placeRow(bodyRooms.slice(topCnt), 4, 'top');
    return { resolvedMode: 'h_corridor', cells, portals };
}

export function buildCustomBuildingBlueprint({
    title,
    bldPrefix,
    floorName = '1-й этаж',
    locName,
    baseDesc = '',
    roomsData = [],
    layoutConfig = null,
    exitJump = 'yard',
    exitLabel = 'Выход во двор',
    exitKind = 'exit',
}) {
    const cleanRooms = (Array.isArray(roomsData) ? roomsData : []).filter(r => r && r.name);
    const list = cleanRooms.length
        ? cleanRooms
        : [{ attrKey: bldPrefix, name: 'Общий зал', desc: baseDesc || 'Единое внутреннее помещение постройки.' }];

    const makeId = (k, i) => `cb_${mapHashStr(`${bldPrefix}|${k}|${i}`).toString(36)}`;
    const roomByLow = new Map();
    for (const r of list) roomByLow.set(String(r.name || '').trim().toLowerCase(), r);

    const reqMode = String(layoutConfig?.mode || 'auto');
    let useCells = null;
    let portalSpecs = null;
    let resolvedMode = reqMode;

    if (reqMode === 'custom' && Array.isArray(layoutConfig?.cells) && layoutConfig.cells.length) {
        // Автомиграция старых ячеек kind:'exit' из v22.2–v22.3 в накладной портал + расширение смежного коридора!
        const rawCells = layoutConfig.cells.map(c => ({ ...c }));
        const legacyExits = rawCells.filter(c => c.kind === 'exit');
        useCells = rawCells.filter(c => c.kind !== 'exit');
        portalSpecs = Array.isArray(layoutConfig?.portals) ? layoutConfig.portals.map(p => ({ ...p })) : [];

        for (const le of legacyExits) {
            let host = null;
            let pos = le.door || 'bottom';
            // Ищем смежный коридор, чтобы вернуть ему освободившееся место
            const adjCorr = useCells.find(c =>
                c.kind === 'corridor' && (
                    (c.gx === le.gx && c.gw === le.gw && (c.gy + c.gh === le.gy || le.gy + le.gh === c.gy))
                    || (c.gy === le.gy && c.gh === le.gh && (c.gx + c.gw === le.gx || le.gx + le.gw === c.gx))
                )
            );
            if (adjCorr) {
                if (adjCorr.gx === le.gx && adjCorr.gw === le.gw) {
                    if (adjCorr.gy + adjCorr.gh === le.gy) { adjCorr.gh += le.gh; pos = 'bottom'; }
                    else { adjCorr.gy = le.gy; adjCorr.gh += le.gh; pos = 'top'; }
                } else {
                    if (adjCorr.gx + adjCorr.gw === le.gx) { adjCorr.gw += le.gw; pos = 'right'; }
                    else { adjCorr.gx = le.gx; adjCorr.gw += le.gw; pos = 'left'; }
                }
                host = adjCorr;
            } else {
                host = useCells.find(c => c.kind === 'corridor') || useCells[useCells.length - 1] || null;
            }
            if (host && !portalSpecs.some(p => p.kind === 'exit')) {
                portalSpecs.push({
                    id: 'p_exit_main',
                    kind: 'exit',
                    label: le.key || exitLabel,
                    anchorRoom: host.key,
                    pos: ['bottom', 'top', 'left', 'right'].includes(pos) ? pos : 'bottom',
                    jumpSub: exitJump,
                });
            }
        }

        // Убираем из сохранённой сетки комнаты, которые были удалены из карточки локации
        useCells=useCells.filter(c=>c?.key && ((c.kind==='corridor'&&!c.authored)||roomByLow.has(String(c.key).trim().toLowerCase())));
        // Добавляем новые комнаты, которых ещё нет в сохранённой сетке
        const placedKeys = new Set(useCells.map(c => String(c.key || '').trim().toLowerCase()));
        let maxY = useCells.reduce((m, c) => Math.max(m, (Number(c.gy) || 0) + (Number(c.gh) || 1)), 0);
        let curX = 0;
        for (const r of list) {
            const low = r.name.trim().toLowerCase();
            if (placedKeys.has(low)) continue;
            if (curX + 4 > CUSTOM_GRID_COLS) { curX = 0; maxY += 2; }
            useCells.push({ key: r.name, kind: CORRIDOR_NAME_RE.test(r.name) ? 'corridor' : 'room', gx: curX, gy: maxY, gw: 4, gh: 2, door: 'auto' });
            curX += 4;
            placedKeys.add(low);
        }
    } else {
        const gen = generatePresetGridCells(list, reqMode, {
            topHallName: layoutConfig?.topHall || '',
            corridorName: 'Коридор',
            exitLabel,
            exitJump,
            exitKind,
        });
        useCells = gen.cells;
        resolvedMode = gen.resolvedMode;
        portalSpecs = (Array.isArray(layoutConfig?.portals) && layoutConfig.portals.length)
            ? layoutConfig.portals.map(p => ({ ...p }))
            : gen.portals;
    }

    useCells=normalizeCells(useCells);
    const rooms = [];
    const doors = [];
    const archways = [];
    const props = [];

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    useCells.forEach((cell, idx) => {
        const gx = Math.max(0, Math.round(Number(cell.gx) || 0));
        const gy = Math.max(0, Math.round(Number(cell.gy) || 0));
        const gw = Math.max(1, Math.round(Number(cell.gw) || 2));
        const gh = Math.max(1, Math.round(Number(cell.gh) || 2));
        const rect = gridToRect(gx, gy, gw, gh);
        minX = Math.min(minX, rect.x);
        minY = Math.min(minY, rect.y);
        maxX = Math.max(maxX, rect.x + rect.w);
        maxY = Math.max(maxY, rect.y + rect.h);

        const kind = cell.kind || 'room';
        const keyStr = String(cell.key || '').trim();
        const matchRoom = roomByLow.get(keyStr.toLowerCase()) || null;

        if (kind === 'corridor') {
            rooms.push({
                id: makeId(matchRoom?.attrKey || '__hall__', idx),
                name: matchRoom ? matchRoom.name : (keyStr || 'Коридор'),
                ...rect,
                gx, gy, gw, gh, cellKind: 'corridor', doorSide: cell.door || 'none',
                attrKey: matchRoom ? matchRoom.attrKey : bldPrefix,
                locName,
                desc: matchRoom?.desc || baseDesc || `Общий коридор постройки «${bldPrefix}».`,
                glyph: rect.h > rect.w ? '║' : '═',
                isCorridor: true,
            });
        } else {
            const rmName = matchRoom ? matchRoom.name : keyStr;
            const rmDesc = matchRoom ? matchRoom.desc : '';
            const dec = inferRoomDecor(rmName, rmDesc);
            const rm = {
                id: makeId(matchRoom?.attrKey || rmName, idx),
                name: rmName,
                ...rect,
                gx, gy, gw, gh, cellKind: 'room', doorSide: cell.door || 'auto',
                attrKey: matchRoom ? matchRoom.attrKey : `${bldPrefix} / ${rmName}`,
                locName,
                desc: rmDesc,
                glyph: dec.glyph,
            };
            rooms.push(rm);
            props.push(...buildPropsForRoomRect(rm, dec.prop));
        }
    });

    // Гарантируем наличие хотя бы одного накладного выхода (если пользователь не удалял все порталы вручную)
    if (!Array.isArray(portalSpecs) || (!portalSpecs.length && !Array.isArray(layoutConfig?.portals))) {
        const defHost = rooms.find(r => r.isCorridor) || rooms[rooms.length - 1];
        portalSpecs = defHost
            ? [{ id: 'p_exit_main', kind: exitKind, label: exitLabel, anchorRoom: defHost.name, pos: exitKind === 'exit' ? 'bottom' : 'br', jumpSub: exitJump }]
            : [];
    }

    const portals = [];
    portalSpecs.forEach((ps, pIdx) => {
        if (!ps) return;
        const hostLow = String(ps.anchorRoom || '').trim().toLowerCase();
        const host = rooms.find(r => r.name.toLowerCase() === hostLow)
            || rooms.find(r => r.isCorridor)
            || rooms[0];
        if (!host) return;
        const pKind = ['exit', 'stairs_up', 'stairs_down'].includes(ps.kind) ? ps.kind : 'exit';
        const pPos = ps.pos || (pKind === 'exit' ? 'bottom' : 'br');
        const pLabel = String(ps.label || (pKind === 'exit' ? exitLabel : (pKind === 'stairs_up' ? 'Лестница вверх' : 'Лестница вниз'))).trim();
        const rect = computeOverlayPortalRect(host, pPos, pKind, pLabel);
        if (!rect) return;
        const glyph = pKind === 'exit' ? '🚪' : (pKind === 'stairs_up' ? '▲' : '▼');
        portals.push({
            id: ps.id || `pt_${pIdx}_${mapHashStr(`${bldPrefix}|${pLabel}|${host.name}`).toString(36)}`,
            kind: pKind,
            label: pLabel,
            name: pLabel,
            glyph,
            anchorRoom: host.name,
            pos: pPos,
            jumpSub: ps.jumpSub !== undefined ? ps.jumpSub : (pKind === 'exit' ? exitJump : ''),
            desc: String(ps.desc || (pKind === 'exit'
                ? `Выход из постройки «${bldPrefix}» (${host.name}). Двойной клик для перехода.`
                : `Лестница в помещении «${host.name}» (${pLabel}). Двойной клик для перехода.`)).trim(),
            ...rect,
        });
    });

    const corridors = rooms.filter(r => r.isCorridor);
    const allRooms = rooms;

    // Расставляем двери и открытые арки
    for (const rm of rooms) {
        const dSide = rm.doorSide || 'auto';
        if (dSide === 'none') continue;
        if (dSide === 'arch_bottom') {
            const corr = corridors.find(c => Math.abs((rm.y + rm.h) - c.y) <= 14);
            if (corr) {
                const ax1 = Math.max(rm.x + 8, corr.x + 4);
                const ax2 = Math.min(rm.x + rm.w - 8, corr.x + corr.w - 4);
                if (ax2 > ax1 + 12) {
                    archways.push({ x: ax1, y: rm.y + rm.h - 2, w: ax2 - ax1, h: (corr.y - (rm.y + rm.h)) + 4 });
                    continue;
                }
            }
            const dl = resolveDoorLineForRect(rm, 'bottom');
            if (dl) doors.push(dl);
            continue;
        }
        let effSide = dSide;
        if (effSide === 'auto') {
            effSide = autoDoorSideBetween(rm, corridors);
            if (effSide === 'none') effSide = autoDoorSideBetween(rm, allRooms);
        }
        if (effSide && effSide !== 'none') {
            if ((effSide === 'left' || effSide === 'right') && rm.cellKind === 'room') {
                const corr = corridors.find(c => (Math.abs((rm.x + rm.w) - c.x) <= 14 || Math.abs(rm.x - (c.x + c.w)) <= 14));
                if (corr) {
                    const ovTop = Math.max(rm.y + 8, corr.y + 8);
                    const ovBot = Math.min(rm.y + rm.h - 8, corr.y + corr.h - 8);
                    if (ovBot - ovTop >= 14) {
                        const half = Math.round(CG_GAP / 2);
                        const dx = effSide === 'right' ? (rm.x + rm.w + half) : (rm.x - half);
                        const dy = Math.round((ovTop + ovBot) / 2);
                        const spanV = Math.min(16, Math.max(8, Math.round((ovBot - ovTop) * 0.35)));
                        doors.push({ x1: dx, y1: dy - spanV, x2: dx, y2: dy + spanV });
                        continue;
                    }
                }
            }
            const dl = resolveDoorLineForRect(rm, effSide);
            if (dl) doors.push(dl);
        }
    }

    const shellX = Math.round((Number.isFinite(minX) ? minX : CG_ORIGIN_X) - 12);
    const shellY = Math.round((Number.isFinite(minY) ? minY : CG_ORIGIN_Y) - 12);
    const shellW = Math.max(240, Math.round(((Number.isFinite(maxX) ? maxX : 592) - shellX) + 12));
    const shellH = Math.max(200, Math.round(((Number.isFinite(maxY) ? maxY : 380) - shellY) + 12));

    let viewMinX = shellX, viewMinY = shellY, viewMaxX = shellX + shellW, viewMaxY = shellY + shellH;
    for (const pt of portals) {
        viewMinX = Math.min(viewMinX, pt.x - 6);
        viewMinY = Math.min(viewMinY, pt.y - 6);
        viewMaxX = Math.max(viewMaxX, pt.x + pt.w + 6);
        viewMaxY = Math.max(viewMaxY, pt.y + pt.h + 6);
    }

    const fitZoomX = MAP_VB_W / ((viewMaxX - viewMinX) + 52);
    const fitZoomY = MAP_VB_H / ((viewMaxY - viewMinY) + 46);
    const autoZoom = Math.min(1.0, Math.max(0.48, Math.round(Math.min(fitZoomX, fitZoomY) * 100) / 100));
    const defaultView = {
        zoom: autoZoom,
        cx: Math.round((viewMinX + viewMaxX) / 2),
        cy: Math.round((viewMinY + viewMaxY) / 2),
    };

    return {
        title: title || `${bldPrefix} · Планировка`,
        bldPrefix,
        floorName,
        locName,
        isCustomInterior: true,
        resolvedMode,
        defaultView,
        gridCells: useCells,
        portalSpecs: portals.map(p => ({ id: p.id, kind: p.kind, label: p.label, anchorRoom: p.anchorRoom, pos: p.pos, jumpSub: p.jumpSub, desc: p.desc })),
        walls: [{ x: shellX, y: shellY, w: shellW, h: shellH, cls: 'house-shell' }],
        archways,
        doors,
        props,
        rooms,
        portals,
    };
}
