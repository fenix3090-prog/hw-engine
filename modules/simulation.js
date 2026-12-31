// HW Engine v19.2 — Симуляция мира: погода, казна и ресурсы, распорядок NPC, фракции, броски кубиков, Доктор карточек, экспорт книги
import { esc, firstWord, parseEntityNameParts } from './utils.js';

export const WEATHER_TYPES = [
    { id: 'clear', label: 'Ясно', icon: 'fa-sun', tempDelta: 0, desc: 'Ясное небо, ровный ветер и хорошая видимость.' },
    { id: 'cloudy', label: 'Облачно', icon: 'fa-cloud', tempDelta: -1, desc: 'Плотная облачность, мягкий рассеянный свет.' },
    { id: 'rain', label: 'Дождь', icon: 'fa-cloud-rain', tempDelta: -3, desc: 'Моросящий или затяжной дождь, мокрая земля и стук капель по крыше.' },
    { id: 'storm', label: 'Гроза / ливень', icon: 'fa-cloud-bolt', tempDelta: -5, desc: 'Сильный ливень, порывы ветра и раскаты грома.' },
    { id: 'fog', label: 'Густой туман', icon: 'fa-smog', tempDelta: -2, desc: 'Плотный туман, скрывающий силуэты уже в десяти шагах.' },
    { id: 'snow', label: 'Снегопад / мороз', icon: 'fa-snowflake', tempDelta: -8, desc: 'Морозный воздух, хруст снега и ледяной ветер.' },
    { id: 'heat', label: 'Зной и духота', icon: 'fa-temperature-high', tempDelta: 6, desc: 'Тяжёлый жаркий воздух и палящее солнце.' },
];

export function ensureWeather(st) {
    if (!st.weather || typeof st.weather !== 'object') {
        st.weather = { id: 'clear', label: 'Ясно', note: '', auto: true, updatedAt: st.time || '' };
    }
    if (!WEATHER_TYPES.some(w => w.id === st.weather.id)) st.weather.id = 'clear';
    const wObj = WEATHER_TYPES.find(w => w.id === st.weather.id) || WEATHER_TYPES[0];
    if (!st.weather.label) st.weather.label = wObj.label;
    return st.weather;
}

export function weatherObjOf(st) {
    const w = ensureWeather(st);
    return WEATHER_TYPES.find(x => x.id === w.id) || WEATHER_TYPES[0];
}

export function weatherPromptForNarrator(st) {
    const w = ensureWeather(st);
    const obj = weatherObjOf(st);
    return `[ПОГОДА И АТМОСФЕРА: ${obj.label}${w.note ? ` (${w.note})` : ''} — ${obj.desc}]`;
}

export function ensureEconomy(st) {
    if (!st.eco || typeof st.eco !== 'object') {
        st.eco = { gold: 0, silver: 0, copper: 0, unit:'', balance:0, supplies: '', projects: [] };
    }
    st.eco.gold = Number(st.eco.gold) || 0;
    st.eco.silver = Number(st.eco.silver) || 0;
    st.eco.copper = Number(st.eco.copper) || 0;
    st.eco.projects = Array.isArray(st.eco.projects) ? st.eco.projects : [];
    return st.eco;
}

export function economySummaryLine(st) {
    const e = ensureEconomy(st);
    const coins = [];
    if(e.unit||e.balance)coins.push(String(Number(e.balance)||0)+' '+(e.unit||'ед.'));
    if (e.gold) coins.push(`${e.gold} зол.`);
    if (e.silver) coins.push(`${e.silver} сер.`);
    if (e.copper) coins.push(`${e.copper} мед.`);
    return coins.length ? coins.join(' · ') : '0 монет';
}

export function economyPromptForNarrator(st) {
    const e = ensureEconomy(st);
    const hasCoins = e.unit || e.balance || e.gold || e.silver || e.copper;
    const activeProj = (e.projects || []).filter(p => !p.done);
    if (!hasCoins && !e.supplies && !activeProj.length) return '';
    const lines = ['[КАЗНА, ЗАПАСЫ И ПРОЕКТЫ БАЗЫ]'];
    if (hasCoins) lines.push(`• Казна героя: ${economySummaryLine(st)}`);
    if (e.supplies) lines.push(`• Запасы и ресурсы: ${e.supplies}`);
    for (const p of activeProj) {
        lines.push(`• Проект «${p.name}»: готовность ${p.progress || 0}%${p.due ? `, срок: ${p.due}` : ''}${p.note ? ` (${p.note})` : ''}`);
    }
    return lines.join('\n');
}

export function ensureFactions(st) {
    st.factions = Array.isArray(st.factions) ? st.factions : [];
    st.rumors = Array.isArray(st.rumors) ? st.rumors : [];
    return st.factions;
}

export function factionsPromptForNarrator(st) {
    ensureFactions(st);
    if (!st.factions.length && !st.rumors.length) return '';
    const lines = ['[ФРАКЦИИ, РЕПУТАЦИЯ И СЛУХИ ОКРУГИ]'];
    for (const f of st.factions) {
        lines.push(`• ${f.name}: репутация ${Number(f.rep) || 0} (${f.status || 'нейтрально'})${f.note ? ` — ${f.note}` : ''}`);
    }
    if (st.rumors.length) {
        lines.push(`• Актуальные слухи: ${st.rumors.join('; ')}`);
    }
    return lines.join('\n');
}

export function timeSlotOf(timeStr) {
    const m = /[ T](\d{1,2}):(\d{2})/.exec(String(timeStr || ''));
    const h = m ? Number(m[1]) : 12;
    if (h >= 5 && h < 10) return { id: 'morning', label: 'Утро (05:00–10:00)' };
    if (h >= 10 && h < 17) return { id: 'day', label: 'День (10:00–17:00)' };
    if (h >= 17 && h < 22) return { id: 'evening', label: 'Вечер (17:00–22:00)' };
    return { id: 'night', label: 'Ночь (22:00–05:00)' };
}

export function ensureSchedules(st) {
    st.schedules = (st.schedules && typeof st.schedules === 'object') ? st.schedules : {};
    return st.schedules;
}

export function schedulesPromptForNarrator(st) {
    const sched = ensureSchedules(st);
    const keys = Object.keys(sched);
    if (!keys.length) return '';
    const slot = timeSlotOf(st.time);
    const lines = [];
    for (const nm of keys) {
        const entry = sched[nm];
        const where = entry?.[slot.id];
        if (where) lines.push(`• ${nm} (${slot.label}): ${where}`);
    }
    if (!lines.length) return '';
    return `[ОБЫЧНЫЙ РАСПОРЯДОК ДНЯ NPC НА ЭТОТ ЧАС (если персонаж не переведён в другое место сюжетно)]\n` + lines.join('\n');
}

export function rollFateCheck(statName = 'Общая проверка', bonus = 0, dc = 12, die = 20) {
    const sides = die === 100 ? 100 : 20;
    const raw = Math.floor(Math.random() * sides) + 1;
    const total = raw + (Number(bonus) || 0);
    let outcome = 'Успех';
    let code = 'success';
    if (sides === 20) {
        if (raw === 1) { outcome = 'Критический провал'; code = 'crit_fail'; }
        else if (raw === 20) { outcome = 'Критический успех'; code = 'crit_ok'; }
        else if (total < dc - 4) { outcome = 'Провал'; code = 'fail'; }
        else if (total < dc) { outcome = 'Частичный успех (с ценой или осложнением)'; code = 'partial'; }
        else { outcome = 'Успех'; code = 'success'; }
    } else {
        if (raw >= 96) { outcome = 'Критический провал'; code = 'crit_fail'; }
        else if (raw <= 5) { outcome = 'Критический успех'; code = 'crit_ok'; }
        else if (total <= dc) { outcome = 'Успех'; code = 'success'; }
        else { outcome = 'Провал'; code = 'fail'; }
    }
    return {
        stat: statName,
        die: sides,
        raw,
        bonus: Number(bonus) || 0,
        dc: Number(dc) || 12,
        total,
        outcome,
        code,
        promptText: `[БРОСОК СУДЬБЫ (${statName}): d${sides}=${raw}${bonus ? (bonus > 0 ? `+${bonus}` : `${bonus}`) : ''} → ${total} против сложности ${dc} ⇒ ${outcome.toUpperCase()}. Отыграй последствия этого исхода честно, без подыгрывания.]`,
    };
}

export function runStateDoctor(st, { parseT, getItemHolders, isFxMissingTimer, reviewFields }) {
    const issues = [];
    const ents = Array.isArray(st?.ents) ? st.ents : [];
    const seenNames = new Map();

    for (const e of ents) {
        if (e.g === 'Локации' || e.g === 'Предметы') continue;
        const parts = parseEntityNameParts(e.n);
        const key = parts.index ? `${parts.base}#${parts.index}` : parts.first;
        if (key.length >= 2) {
            if (seenNames.has(key)) {
                issues.push({
                    id: `dup_${e.n}`,
                    sev: 'warn',
                    fixable: false,
                    title: `Возможный дубликат персонажа: «${seenNames.get(key)}» и «${e.n}»`,
                    desc: 'Две карточки с одинаковым именем могут путать рассказчика. Лишнюю можно удалить вручную.',
                });
            } else {
                seenNames.set(key, e.n);
            }
        }
    }

    const now = parseT(st.time);
    const expiredTimers = (st.tm || []).filter(t => {
        const u = parseT(t.u);
        return now && u && now >= u;
    });
    if (expiredTimers.length) {
        issues.push({
            id: 'expired_timers',
            sev: 'warn',
            fixable: true,
            title: `Просроченные таймеры в списке: ${expiredTimers.length}`,
            desc: expiredTimers.map(t => t.n).join(', '),
        });
    }

    const orphanItems = ents.filter(e => e.g === 'Предметы').filter(e => {
        const h = getItemHolders(st, e);
        return !h.chars.length && !h.loc;
    });
    if (orphanItems.length) {
        issues.push({
            id: 'orphan_items',
            sev: 'info',
            fixable: false,
            title: `Предметы без привязки к носителю/комнате: ${orphanItems.length}`,
            desc: orphanItems.map(x => x.n).join(', ') + ' — задайте положение в выпадающем списке «Где / у кого» внутри карточки.',
        });
    }

    let brokenBrackets = 0;
    for (const e of ents) {
        for (const v of (reviewFields?reviewFields(e).map(x=>x.raw):Object.values(e.a||{}))) {
            const s = String(v ?? '');
            const op = (s.match(/\[/g) || []).length;
            const cl = (s.match(/\]/g) || []).length;
            if (op !== cl) brokenBrackets++;
        }
    }
    if (brokenBrackets) {
        issues.push({
            id: 'broken_brackets',
            sev: 'warn',
            fixable: true,
            title: `Незакрытые скобки в ярлыках: ${brokenBrackets} полей`,
            desc: 'Обрезанные теги [ТИП: ... могут ломать подсветку. Автоисправление аккуратно закроет скобки.',
        });
    }

    const invalidHere = (Array.isArray(st.here) ? st.here : []).filter(nm => !ents.some(e => e.n === nm));
    if (invalidHere.length) {
        issues.push({
            id: 'invalid_here',
            sev: 'warn',
            fixable: true,
            title: `Устаревшие имена в «В сцене»: ${invalidHere.join(', ')}`,
            desc: 'Эти персонажи отсутствуют в списке карточек.',
        });
    }

    // 6. Тяжёлые / раздувшиеся карточки — учитываем и длинные поля, и суммарный вес всей карточки, и длинные «|| Подробности» в ярлыках
    const stripTagsForLen = (val) => String(val ?? '').replace(/\[[А-ЯЁA-Z][А-ЯЁA-Z0-9 _-]{1,24}:[^\]]*\]/gi, '').replace(/\s+/g, ' ').trim();
    const bloatedEnts = [];
    for (const e of ents) {
        if (!e || e.g === 'Механики' || e.g === 'Таймеры') continue;
        const fieldStats = (reviewFields?reviewFields(e).map(x=>[x.k,x.raw]):Object.entries(e.a||{})).map(([k, v]) => {
            const raw = String(v ?? '');
            const proseLen = stripTagsForLen(raw).length;
            const tagLen = Math.max(0, raw.length - proseLen);
            const hasDetails = /\|\|[^\]\n]+(?=\])/.test(raw);
            return { name: k, len: raw.length, proseLen, tagLen, hasDetails };
        });
        const cardTotalChars = fieldStats.reduce((s, x) => s + x.len, 0);
        const cardProseChars = fieldStats.reduce((s, x) => s + x.proseLen, 0);
        const cardTagChars = fieldStats.reduce((s, x) => s + x.tagLen, 0);
        const hasTagDetails = fieldStats.some(x => x.hasDetails);
        const longFields = fieldStats
            .filter(x => x.proseLen > 650 || x.len > 900 || (cardTotalChars > 2200 && x.len > 360))
            .sort((a, b) => b.len - a.len);
        if (longFields.length || cardTotalChars > 2200) {
            const shown = (longFields.length ? longFields : fieldStats.filter(x => x.len > 220).sort((a, b) => b.len - a.len)).slice(0, 6);
            bloatedEnts.push({
                name: e.n,
                group: e.g,
                fields: shown.map(x => x.tagLen > 40 ? `${x.name} (${x.proseLen} текст + ${x.tagLen} ярл.)` : `${x.name} (${x.len})`),
                totalChars: cardTotalChars,
                proseChars: cardProseChars,
                tagChars: cardTagChars,
                hasTagDetails,
            });
        }
    }
    bloatedEnts.sort((a, b) => b.totalChars - a.totalChars);
    if (bloatedEnts.length) {
        issues.push({
            id: 'bloated_fields',
            sev: 'info',
            fixable: false,
            title: `Тяжёлые карточки для сжатия: ${bloatedEnts.length} шт.`,
            desc: 'Выберите режим сжатия (обычное / глубокое) и нажмите «💎 Сжать».',
            bloatedEnts,
        });
    }

    // 7. Активные многоступенчатые эффекты, у которых в Гримуаре ЗАДАНА длительность ступени, но пропал таймер stageUntil
    const fxNoTimer = (st.fx || []).filter(fx => {
        if (!fx || fx.active === false || fx.inPhase0 || (Number(fx.stage) || 0) <= 0 || fx.stageUntil) return false;
        return typeof isFxMissingTimer === 'function' ? !!isFxMissingTimer(fx) : false;
    });
    if (fxNoTimer.length) {
        issues.push({
            id: 'fx_no_timer',
            sev: 'warn',
            fixable: true,
            title: `Эффекты на временной ступени без таймера: ${fxNoTimer.length}`,
            desc: fxNoTimer.map(f => `${f.name} (${f.target})`).join(', ') + ' — восстановит срок ступени из Гримуара (бессрочные и условные ступени не затрагиваются).',
        });
    }

    return issues;
}

export function applyDoctorFixes(st, { parseT, healFxTimers, allowedIds = null, reviewFields }) {
    const can = (id) => !allowedIds || allowedIds.has(id);
    let fixed = 0;
    const now = parseT(st.time);
    if (can('expired_timers') && now && Array.isArray(st.tm)) {
        const before = st.tm.length;
        st.tm = st.tm.filter(t => { const u = parseT(t.u); return !u || now < u; });
        fixed += (before - st.tm.length);
    }
    if (can('invalid_here') && Array.isArray(st.here)) {
        const before = st.here.length;
        st.here = st.here.filter(nm => (st.ents || []).some(e => e.n === nm));
        fixed += (before - st.here.length);
    }
    if (can('broken_brackets')) {
        for (const e of st.ents || []) {
            for (const [k,v] of (reviewFields?reviewFields(e).map(x=>[x.k,x.raw]):Object.entries(e.a||{}))) {
                const s = String(v ?? '');
                const op = (s.match(/\[/g) || []).length;
                const cl = (s.match(/\]/g) || []).length;
                if (op > cl) {
                    e.a[k] = s + ']'.repeat(op - cl);
                    fixed++;
                }
            }
        }
    }
    if (can('fx_no_timer') && typeof healFxTimers === 'function') fixed += (Number(healFxTimers(st)) || 0);
    return fixed;
}

export function weatherImgHint(st) {
    const w = ensureWeather(st);
    const slot = timeSlotOf(st?.time || '');
    const wMap = {
        clear: 'clear sky',
        cloudy: 'overcast cloudy sky, soft diffused light',
        rain: 'rainy weather, wet surfaces, falling rain',
        storm: 'heavy rainstorm, dark storm clouds, dramatic lighting',
        fog: 'thick atmospheric mist and fog',
        snow: 'falling snow, winter frost, cold lighting',
        heat: 'bright harsh sunlight, warm summer heat haze',
    };
    const tMap = {
        morning: 'early morning light',
        day: 'daylight',
        evening: 'golden hour dusk sunset lighting',
        night: 'nighttime, moonlight and warm lantern glow',
    };
    return [tMap[slot.id] || '', wMap[w.id] || ''].filter(Boolean).join(', ');
}

export function applySimulationPatch(st, p, { findEnt, parseT, fmtT }) {
    if (!p || typeof p !== 'object') return;
    // 1. Погода из патча
    if (p.weather) {
        const rawW = typeof p.weather === 'string' ? { id: p.weather } : p.weather;
        if (rawW && typeof rawW === 'object') {
            const low = String(rawW.id || rawW.label || '').toLowerCase();
            let hit = WEATHER_TYPES.find(w => w.id === low || w.label.toLowerCase() === low);
            if (!hit) {
                if (/гроз|ливн|шторм/.test(low)) hit = WEATHER_TYPES.find(w => w.id === 'storm');
                else if (/дожд/.test(low)) hit = WEATHER_TYPES.find(w => w.id === 'rain');
                else if (/туман/.test(low)) hit = WEATHER_TYPES.find(w => w.id === 'fog');
                else if (/снег|метел|мороз/.test(low)) hit = WEATHER_TYPES.find(w => w.id === 'snow');
                else if (/жар|зной|дух/.test(low)) hit = WEATHER_TYPES.find(w => w.id === 'heat');
                else if (/облач|пасмур/.test(low)) hit = WEATHER_TYPES.find(w => w.id === 'cloudy');
                else if (/ясн|солн/.test(low)) hit = WEATHER_TYPES.find(w => w.id === 'clear');
            }
            if (hit) {
                st.weather = { id: hit.id, label: hit.label, note: String(rawW.note || '').trim().slice(0, 120), auto: true, updatedAt: st.time };
            }
        }
    }
    // 2. Казна и проекты из патча
    if (p.eco && typeof p.eco === 'object') {
        const eco = ensureEconomy(st);
        const e = p.eco;
        if(eco.unit&&typeof e.balance==='number'&&Number.isFinite(e.balance)&&e.balance>=0)eco.balance=e.balance;
        if (Number.isFinite(Number(e.gold))) eco.gold = Math.max(0, Number(e.gold));
        if (Number.isFinite(Number(e.silver))) eco.silver = Math.max(0, Number(e.silver));
        if (Number.isFinite(Number(e.copper))) eco.copper = Math.max(0, Number(e.copper));
        if (Number.isFinite(Number(e.goldDelta))) eco.gold = Math.max(0, eco.gold + Number(e.goldDelta));
        if (Number.isFinite(Number(e.silverDelta))) eco.silver = Math.max(0, eco.silver + Number(e.silverDelta));
        if (Number.isFinite(Number(e.copperDelta))) eco.copper = Math.max(0, eco.copper + Number(e.copperDelta));
        if (typeof e.supplies === 'string' && e.supplies.trim()) eco.supplies = e.supplies.trim().slice(0, 500);
        if (Array.isArray(e.projects)) {
            for (const pr of e.projects) {
                const nm = String(pr?.name || '').trim();
                if (!nm) continue;
                const hit = eco.projects.find(x => x.name.toLowerCase() === nm.toLowerCase());
                if (hit) {
                    if (Number.isFinite(Number(pr.progress))) hit.progress = Math.max(0, Math.min(100, Number(pr.progress)));
                    if (pr.note) hit.note = String(pr.note).trim().slice(0, 220);
                    if (pr.done || hit.progress >= 100) hit.done = true;
                } else {
                    eco.projects.push({ name: nm.slice(0, 80), progress: Math.max(0, Math.min(100, Number(pr.progress) || 0)), due: String(pr.due || '').slice(0, 16), note: String(pr.note || '').slice(0, 220), done: !!pr.done });
                }
            }
        }
    }
    // 3. Фракции и слухи из патча
    if (Array.isArray(p.factions)) {
        ensureFactions(st);
        for (const f of p.factions) {
            const nm = String(f?.name || '').trim();
            if (!nm) continue;
            let hit = st.factions.find(x => x.name.toLowerCase() === nm.toLowerCase());
            if (!hit) { hit = { name: nm.slice(0, 80), rep: 0, status: 'нейтрально', note: '' }; st.factions.push(hit); }
            if (Number.isFinite(Number(f.rep))) hit.rep = Number(f.rep);
            else if (Number.isFinite(Number(f.delta))) hit.rep = (Number(hit.rep) || 0) + Number(f.delta);
            hit.status = f.status ? String(f.status).trim().slice(0, 40) : (hit.rep >= 40 ? 'союзники' : (hit.rep >= 15 ? 'дружелюбно' : (hit.rep <= -40 ? 'враги' : (hit.rep <= -15 ? 'неприязнь' : 'нейтрально'))));
            if (f.note) hit.note = String(f.note).trim().slice(0, 240);
        }
    }
    if (p.rumors) {
        ensureFactions(st);
        const addList = Array.isArray(p.rumors) ? p.rumors : (Array.isArray(p.rumors.add) ? p.rumors.add : []);
        const remList = Array.isArray(p.rumors.remove) ? p.rumors.remove.map(x => String(x || '').toLowerCase()) : [];
        if (remList.length) st.rumors = st.rumors.filter(r => !remList.some(rm => r.toLowerCase().includes(rm)));
        for (const r of addList) {
            const clean = String(r || '').trim().slice(0, 220);
            if (clean && !st.rumors.some(x => x.toLowerCase() === clean.toLowerCase())) st.rumors.push(clean);
        }
        if (st.rumors.length > 20) st.rumors = st.rumors.slice(-20);
    }
    // 4. Структурированные задания из патча
    if (Array.isArray(p.quests)) {
        for (const q of p.quests) {
            const nm = String(q?.name || '').trim();
            if (!nm) continue;
            const ent = findEnt(st, nm);
            if (!ent || ent.g!=='Quests') continue;
            if (['active', 'done', 'failed'].includes(q.status)) ent.qStatus = q.status;
            if (q.due==='') ent.qDue='';
            if (q.due) { const dt = parseT(q.due); if (dt) ent.qDue = fmtT(dt); }
            if (q.addStep) {
                ent.qSteps = Array.isArray(ent.qSteps) ? ent.qSteps : [];
                const txt = String(q.addStep).trim();
                if (txt && !ent.qSteps.some(s => s.text.toLowerCase() === txt.toLowerCase())) ent.qSteps.push({ text: txt, done: false });
            }
            if (q.doneStep && Array.isArray(ent.qSteps)) {
                const needle = String(q.doneStep).trim().toLowerCase();
                if (!needle) continue;
                const hits=ent.qSteps.filter(s=>String(s.text||'').toLowerCase().includes(needle));
                const hitStep=hits.find(s=>s.text.toLowerCase()===needle) || (hits.length===1 ? hits[0] : null);
                if (hitStep) hitStep.done = true;
            }
        }
    }
}

export function exportStoryBook(chatList, chaptersMap, title, format = 'html', { stripNarr, sub }) {
    const msgs = (chatList || []).filter(m => m && !m.is_system);
    const bookTitle = String(title || 'Хроника приключений').trim();
    const parts = [];
    let curChapter = 'Глава 1. Начало пути';
    let buf = [];

    const extractSceneImgs = (raw) => {
        const urls = [];
        const s = String(raw || '');
        for (const m of s.matchAll(/!\[сцена\]\(([^)\s]+)\)/gi)) urls.push(m[1]);
        for (const m of s.matchAll(/<img[^>]+alt=["']сцена["'][^>]+src=["']([^"']+)["']/gi)) urls.push(m[1]);
        return [...new Set(urls)];
    };

    msgs.forEach((m, idx) => {
        const chName = chaptersMap?.[String(idx)];
        if (chName) {
            if (buf.length) { parts.push({ title: curChapter, items: buf }); buf = []; }
            curChapter = chName;
        }
        const imgs = extractSceneImgs(m.mes || '');
        const clean = sub(stripNarr(m.mes || '')).replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim();
        if (!clean && !imgs.length) return;
        buf.push({ isUser: !!m.is_user, text: clean, imgs });
    });
    if (buf.length) parts.push({ title: curChapter, items: buf });

    let content = '', mime = 'text/html;charset=utf-8', ext = 'html';
    if (format === 'fb2') {
        mime = 'application/x-fictionbook+xml;charset=utf-8';
        ext = 'fb2';
        const sections = parts.map(sec => {
            const paras = sec.items.filter(it => it.text).map(it => {
                const lines = it.text.split(/\n+/).map(l => l.trim()).filter(Boolean);
                return lines.map(l => it.isUser ? `<p><emphasis>${esc(l)}</emphasis></p>` : `<p>${esc(l)}</p>`).join('\n');
            }).join('\n<empty-line/>\n');
            return `<section><title><p>${esc(sec.title)}</p></title>\n${paras}\n</section>`;
        }).join('\n');
        content = `<?xml version="1.0" encoding="utf-8"?>\n<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0">\n<description><title-info><genre>fantasy</genre><book-title>${esc(bookTitle)}</book-title><lang>ru</lang></title-info></description>\n<body>\n${sections}\n</body>\n</FictionBook>`;
    } else if (format === 'md') {
        mime = 'text/markdown;charset=utf-8';
        ext = 'md';
        const sections = parts.map(sec => {
            const paras = sec.items.map(it => {
                const imgMd = (it.imgs || []).map(u => `![Сцена](${u})`).join('\n\n');
                const txtMd = it.text ? (it.isUser ? it.text.split('\n').map(l => `> ${l}`).join('\n') : it.text) : '';
                return [txtMd, imgMd].filter(Boolean).join('\n\n');
            }).join('\n\n');
            return `## ${sec.title}\n\n${paras}`;
        }).join('\n\n---\n\n');
        content = `# ${bookTitle}\n\n${sections}\n`;
    } else {
        const sections = parts.map(sec => {
            const paras = sec.items.map(it => {
                const html = it.text ? esc(it.text).replace(/\n+/g, '<br>') : '';
                const pics = (it.imgs || []).map(u => `<figure class="scene"><img src="${esc(u)}" alt="Сцена"></figure>`).join('\n');
                const body = html ? (it.isUser ? `<blockquote class="hero">${html}</blockquote>` : `<p>${html}</p>`) : '';
                return [body, pics].filter(Boolean).join('\n');
            }).join('\n');
            return `<section><h2>${esc(sec.title)}</h2>\n${paras}\n</section>`;
        }).join('\n<hr>\n');
        content = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>${esc(bookTitle)}</title><style>body{max-width:780px;margin:40px auto;padding:0 20px;font:18px/1.68 Georgia,serif;background:#161514;color:#e8e3da}h1,h2{color:#e6b95c;font-family:sans-serif}blockquote.hero{border-left:3px solid #e6b95c;margin:16px 0;padding:8px 14px;background:rgba(230,185,92,.08);border-radius:6px}figure.scene{margin:18px 0;text-align:center}figure.scene img{max-width:100%;border-radius:10px;border:1px solid #333}hr{border:0;border-top:1px solid #333;margin:32px 0}</style></head><body><h1>${esc(bookTitle)}</h1>\n${sections}\n</body></html>`;
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bookTitle.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]+/g, '_').slice(0, 40) || 'story'}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}


export function seasonOfMonth(month1to12) {
    const m = Number(month1to12) || 1;
    if (m === 12 || m <= 2) return 'winter';
    if (m >= 3 && m <= 5) return 'spring';
    if (m >= 6 && m <= 8) return 'summer';
    return 'autumn';
}

export function advanceWeatherIfNewDay(st) {
    const w = ensureWeather(st);
    if (!w.auto) return false;
    const curDate = String(st.time || '').slice(0, 10);
    const prevDate = String(w.updatedAt || '').slice(0, 10);
    if (!curDate || curDate === prevDate) return false;
    const month = Number(curDate.slice(5, 7)) || 9;
    const season = seasonOfMonth(month);
    const pools = {
        winter: ['snow', 'snow', 'cloudy', 'clear', 'fog'],
        spring: ['clear', 'cloudy', 'rain', 'clear', 'fog'],
        summer: ['clear', 'clear', 'heat', 'cloudy', 'storm'],
        autumn: ['cloudy', 'rain', 'fog', 'clear', 'rain', 'storm'],
    };
    const pool = pools[season] || pools.autumn;
    const pickId = pool[Math.floor(Math.random() * pool.length)];
    const obj = WEATHER_TYPES.find(x => x.id === pickId) || WEATHER_TYPES[0];
    st.weather = { id: obj.id, label: obj.label, note: '', auto: true, updatedAt: st.time };
    return true;
}
