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
    if (/деревн|село|посел|хутор|слобод/.test(h)) return 'settlement';
    if (/таверн|трактир|постоял|харчевн/.test(h)) return 'tavern';
    if (/лавк|рынок|кузн|торгов|алхим|мастерск|гильди/.test(h)) return 'shop';
    if (/страж|пост|казарм|застав|гарнизон/.test(h)) return 'guard';
    if (/храм|церков|святилищ|часовн|алтар/.test(h)) return 'temple';
    if (/руин|подземел|склеп|логово|пещер|катакомб|крипт/.test(h)) return 'dungeon';
    if (/лес|рощ|чащ|болот|пущ|полян|опушк/.test(h)) return 'wild';
    if (/гор|холм|скал|перевал|ущел/.test(h)) return 'mountain';
    if (/дорог|тракт|пустыр|мост|перекрёст|перекрест|троп/.test(h)) return 'road';
    if (/въезд|околиц|ворот|периметр|кромк/.test(h)) return 'entry';
    if (/дом|изб|сарай|амбар|конюшн|баня|склад/.test(h)) return 'building';
    return 'place';
}

export function isDrillableKind(kind, name) {
    if (['manor', 'settlement', 'city', 'anomaly', 'tower', 'dungeon', 'camp', 'temple', 'wild', 'mountain'].includes(kind)) return true;
    return /деревн|город|столиц|крепост|посел|лагер|стоянк|замок|усадьб|руин|храм|святилищ|подземел|слобод|хутор|аномал|разлом|проклят|башн|шпил|лес|чащ|болот|пещер|горы/i.test(String(name || ''));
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
    const free = plan.slots.filter(s => !used.has(s.id));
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
export const MANOR_YARD_BOUNDS = { x: -160, y: -120, w: 960, h: 660 };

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

function buildPropsForRoomRect(rm, propKind) {
    const out = [];
    const { x, y, w, h } = rm;
    if (w < 84 || h < 64) return out;
    if (propKind === 'bed2') {
        out.push({ kind: 'bed2', x: x + 10, y: y + h - 42, w: Math.min(46, Math.round(w * 0.34)), h: 32 });
        if (w >= 120) out.push({ kind: 'desk', x: x + w - 46, y: y + h - 28, w: 36, h: 18 });
    } else if (propKind === 'bed1_desk') {
        out.push({ kind: 'bed1', x: x + 10, y: y + h - 34, w: Math.min(42, Math.round(w * 0.34)), h: 24 });
        if (w >= 118) out.push({ kind: 'desk', x: x + w - 42, y: y + h - 28, w: 32, h: 18 });
    } else if (propKind === 'hearth_table') {
        out.push({ kind: 'hearth', x: x + Math.round(w / 2) - 22, y: y + 6, w: 44, h: 14 });
        out.push({ kind: 'table', x: x + Math.round(w / 2) - 28, y: y + h - 34, w: 56, h: 22 });
    } else if (propKind === 'tub') {
        const r = Math.min(24, Math.floor(Math.min(w, h) * 0.22));
        out.push({ kind: 'tub', x: x + w - r - 12, y: y + h - r - 10, r });
    } else if (propKind === 'desk_crate') {
        out.push({ kind: 'desk', x: x + 10, y: y + h - 28, w: Math.min(48, Math.round(w * 0.36)), h: 18 });
        if (w >= 116) out.push({ kind: 'crate', x: x + w - 36, y: y + h - 28, w: 26, h: 18 });
    } else if (propKind === 'desk_table') {
        out.push({ kind: 'table', x: x + 12, y: y + h - 30, w: Math.min(54, Math.round(w * 0.42)), h: 20 });
    } else if (propKind === 'crate_barrel') {
        out.push({ kind: 'crate', x: x + 10, y: y + h - 28, w: 30, h: 18 });
        if (w >= 110) out.push({ kind: 'barrel', x: x + w - 22, y: y + h - 20, r: 9 });
    } else if (propKind === 'stairs') {
        out.push({ kind: 'stairs', x: x + w - 62, y: y + h - 34, w: 52, h: 24 });
    } else if (propKind === 'cell') {
        out.push({ kind: 'bed1', x: x + 10, y: y + h - 30, w: 36, h: 20 });
        if (w >= 110) out.push({ kind: 'table', x: x + w - 34, y: y + h - 26, w: 24, h: 16 });
    } else if (propKind === 'table') {
        out.push({ kind: 'table', x: x + Math.round(w / 2) - 24, y: y + h - 30, w: 48, h: 18 });
    }
    return out;
}

export function buildCustomBuildingBlueprint({
    title,
    bldPrefix,
    locName,
    baseDesc = '',
    roomsData = [],
    exitJump = 'yard',
    exitLabel = 'Выход во двор',
}) {
    const cleanRooms = (Array.isArray(roomsData) ? roomsData : []).filter(r => r && r.name);
    const list = cleanRooms.length
        ? cleanRooms
        : [{ attrKey: bldPrefix, name: 'Общий зал', desc: baseDesc || 'Единое внутреннее помещение постройки.' }];

    const shellX = 36, shellY = 34, shellW = 568;
    const innerX = 48, innerW = 544;
    const gap = 8;
    const rooms = [];
    const doors = [];
    const props = [];

    const makeId = (k, i) => `cb_${mapHashStr(`${bldPrefix}|${k}|${i}`).toString(36)}`;

    const explicitHallIdx = list.length >= 2
        ? list.findIndex(r => /^(?:коридор|общий коридор|прихожая|холл|тамбур)$/i.test(String(r.name || '').trim()))
        : -1;
    const hallItem = explicitHallIdx >= 0 ? list[explicitHallIdx] : null;
    const bodyRooms = explicitHallIdx >= 0 ? list.filter((_, idx) => idx !== explicitHallIdx) : list;
    const total = bodyRooms.length;

    let shellH = 352;

    if (total <= 3) {
        const cols = Math.max(1, total);
        const rmW = Math.floor((innerW - gap * (cols - 1)) / cols);
        const rmY = 46, rmH = 196;
        bodyRooms.forEach((r, idx) => {
            const rx = innerX + idx * (rmW + gap);
            const dec = inferRoomDecor(r.name, r.desc);
            const rm = {
                id: makeId(r.attrKey || r.name, idx),
                name: r.name,
                x: rx, y: rmY, w: rmW, h: rmH,
                attrKey: r.attrKey,
                locName,
                desc: r.desc,
                glyph: dec.glyph,
            };
            rooms.push(rm);
            props.push(...buildPropsForRoomRect(rm, dec.prop));
            const dx = Math.round(rx + rmW / 2);
            doors.push({ x1: dx - 16, y1: rmY + rmH + 4, x2: dx + 16, y2: rmY + rmH + 4 });
        });

        const botY = rmY + rmH + gap;
        const botH = 124;
        const exitW = 186;
        const hallW = innerW - exitW - gap;
        rooms.push({
            id: makeId('__hall__', 0),
            name: hallItem ? hallItem.name : 'Коридор и входная зона',
            x: innerX, y: botY, w: hallW, h: botH,
            attrKey: hallItem ? hallItem.attrKey : bldPrefix,
            locName,
            desc: (hallItem?.desc || baseDesc || `Внутренний коридор постройки «${bldPrefix}», соединяющий комнаты с выходом.`),
            glyph: '·',
        });
        rooms.push({
            id: makeId('__exit__', 0),
            name: exitLabel,
            x: innerX + hallW + gap, y: botY, w: exitW, h: botH,
            jumpSub: exitJump,
            desc: `Выход из постройки «${bldPrefix}».`,
            glyph: '🚪',
            portal: true,
        });
        doors.push({ x1: innerX + hallW + 4, y1: botY + 42, x2: innerX + hallW + 4, y2: botY + 82 });
        doors.push({ x1: innerX + hallW + gap + Math.round(exitW / 2) - 22, y1: botY + botH + 2, x2: innerX + hallW + gap + Math.round(exitW / 2) + 22, y2: botY + botH + 2 });
    } else if (total <= 8) {
        const topCnt = Math.ceil(total / 2);
        const botCnt = total - topCnt;
        const topW = Math.floor((innerW - gap * (topCnt - 1)) / topCnt);
        const botW = Math.floor((innerW - gap * (Math.max(1, botCnt) - 1)) / Math.max(1, botCnt));
        const topY = 46, topH = 128;
        const corrY = topY + topH + gap, corrH = 56;
        const botY = corrY + corrH + gap, botH = 128;

        for (let idx = 0; idx < topCnt; idx++) {
            const r = bodyRooms[idx];
            const rx = innerX + idx * (topW + gap);
            const dec = inferRoomDecor(r.name, r.desc);
            const rm = {
                id: makeId(r.attrKey || r.name, idx),
                name: r.name,
                x: rx, y: topY, w: topW, h: topH,
                attrKey: r.attrKey,
                locName,
                desc: r.desc,
                glyph: dec.glyph,
            };
            rooms.push(rm);
            props.push(...buildPropsForRoomRect(rm, dec.prop));
            const dx = Math.round(rx + topW / 2);
            doors.push({ x1: dx - 14, y1: topY + topH + 4, x2: dx + 14, y2: topY + topH + 4 });
        }

        const exitW = 148;
        const hallW = innerW - exitW - gap;
        rooms.push({
            id: makeId('__exit__', 0),
            name: exitLabel,
            x: innerX, y: corrY, w: exitW, h: corrH,
            jumpSub: exitJump,
            desc: `Выход из постройки «${bldPrefix}».`,
            glyph: '🚪',
            portal: true,
        });
        rooms.push({
            id: makeId('__hall__', 0),
            name: hallItem ? hallItem.name : 'Общий коридор',
            x: innerX + exitW + gap, y: corrY, w: hallW, h: corrH,
            attrKey: hallItem ? hallItem.attrKey : bldPrefix,
            locName,
            desc: (hallItem?.desc || baseDesc || `Общий коридор постройки «${bldPrefix}» со входами во все комнаты.`),
            glyph: '═',
        });
        doors.push({ x1: innerX + exitW + 4, y1: corrY + 14, x2: innerX + exitW + 4, y2: corrY + corrH - 14 });
        doors.push({ x1: shellX, y1: corrY + 14, x2: shellX, y2: corrY + corrH - 14 });

        for (let idx = 0; idx < botCnt; idx++) {
            const r = bodyRooms[topCnt + idx];
            const rx = innerX + idx * (botW + gap);
            const dec = inferRoomDecor(r.name, r.desc);
            const rm = {
                id: makeId(r.attrKey || r.name, topCnt + idx),
                name: r.name,
                x: rx, y: botY, w: botW, h: botH,
                attrKey: r.attrKey,
                locName,
                desc: r.desc,
                glyph: dec.glyph,
            };
            rooms.push(rm);
            props.push(...buildPropsForRoomRect(rm, dec.prop));
            const dx = Math.round(rx + botW / 2);
            doors.push({ x1: dx - 14, y1: botY - 4, x2: dx + 14, y2: botY - 4 });
        }
    } else {
        const cols = 4;
        const rmW = Math.floor((innerW - gap * (cols - 1)) / cols);
        const rmH = 112;
        const corrY = 46, corrH = 54;
        const exitW = 152, hallW = innerW - exitW - gap;
        rooms.push({
            id: makeId('__exit__', 0),
            name: exitLabel,
            x: innerX, y: corrY, w: exitW, h: corrH,
            jumpSub: exitJump,
            desc: `Выход из постройки «${bldPrefix}».`,
            glyph: '🚪',
            portal: true,
        });
        rooms.push({
            id: makeId('__hall__', 0),
            name: hallItem ? hallItem.name : 'Общий коридор',
            x: innerX + exitW + gap, y: corrY, w: hallW, h: corrH,
            attrKey: hallItem ? hallItem.attrKey : bldPrefix,
            locName,
            desc: (hallItem?.desc || baseDesc || `Общий коридор постройки «${bldPrefix}».`),
            glyph: '═',
        });
        doors.push({ x1: innerX + exitW + 4, y1: corrY + 12, x2: innerX + exitW + 4, y2: corrY + corrH - 12 });

        const rowsCnt = Math.ceil(total / cols);
        bodyRooms.forEach((r, idx) => {
            const row = Math.floor(idx / cols);
            const col = idx % cols;
            const rx = innerX + col * (rmW + gap);
            const ry = corrY + corrH + gap + row * (rmH + gap);
            const dec = inferRoomDecor(r.name, r.desc);
            const rm = {
                id: makeId(r.attrKey || r.name, idx),
                name: r.name,
                x: rx, y: ry, w: rmW, h: rmH,
                attrKey: r.attrKey,
                locName,
                desc: r.desc,
                glyph: dec.glyph,
            };
            rooms.push(rm);
            props.push(...buildPropsForRoomRect(rm, dec.prop));
            const dx = Math.round(rx + rmW / 2);
            doors.push({ x1: dx - 12, y1: ry - 4, x2: dx + 12, y2: ry - 4 });
        });
        shellH = Math.max(352, (corrY + corrH + gap + rowsCnt * (rmH + gap)) - shellY + 16);
    }

    return {
        title: title || `${bldPrefix} · Планировка`,
        bldPrefix,
        locName,
        isCustomInterior: true,
        walls: [{ x: shellX, y: shellY, w: shellW, h: shellH, cls: 'house-shell' }],
        doors,
        props,
        rooms,
    };
}
