// HW Engine v20.5 — Многослойная память для длинных кампаний (1000+ ходов):
// личная память NPC со свидетелями, несгораемые якоря, дневные дайджесты без двойного сжатия, Канон мира, Recall v2 и gzip-архив.
import { esc, firstWord, shortEntityLabel, stem, clamp } from './utils.js';
import { compressJsonObj, decompressJsonObj } from './compression.js';

export function ensureMemoryV2(st) {
    if (!st || typeof st !== 'object') return st;
    st.days = Array.isArray(st.days) ? st.days : [];
    st.anchors = Array.isArray(st.anchors) ? st.anchors : [];
    st.lore = Array.isArray(st.lore) ? st.lore : [];
    return st;
}

export function addNpcFact(ent, factText) {
    if (!ent) return false;
    const txt = String(factText || '').trim().slice(0, 220);
    if (!txt) return false;
    ent.knows = Array.isArray(ent.knows) ? ent.knows : [];
    const key = txt.slice(0, 38).toLowerCase();
    if (ent.knows.some(f => String(f || '').slice(0, 38).toLowerCase() === key)) return false;
    ent.knows.push(txt);
    if (ent.knows.length > 18) ent.knows = ent.knows.slice(-18);
    return true;
}

export function addNpcMemory(ent, entry) {
    if (!ent || !entry?.s) return;
    ent.mem = Array.isArray(ent.mem) ? ent.mem : [];
    const txt = String(entry.s).trim().slice(0, 320);
    if (!txt) return;
    const key = txt.slice(0, 42).toLowerCase();
    if (ent.mem.some(m => String(m?.s || '').slice(0, 42).toLowerCase() === key)) return;
    ent.mem.push({
        t: String(entry.t || ''),
        s: txt,
        imp: clamp(Number(entry.imp) || 3, 1, 5),
        pin: !!entry.pin,
    });
    if (ent.mem.length > 35) {
        const pinned = ent.mem.filter(m => m.pin || m.imp >= 5);
        const rest = ent.mem.filter(m => !m.pin && m.imp < 5).sort((a, b) => (b.imp - a.imp) || (a.t < b.t ? 1 : -1)).slice(0, Math.max(10, 35 - pinned.length));
        ent.mem = [...pinned, ...rest].sort((a, b) => (a.t < b.t ? -1 : 1));
    }
}

export function addAnchor(st, entry) {
    ensureMemoryV2(st);
    const txt = String(entry?.s || '').trim().slice(0, 360);
    if (!txt) return;
    const key = txt.slice(0, 48).toLowerCase();
    if (st.anchors.some(a => String(a?.s || '').slice(0, 48).toLowerCase() === key)) return;
    st.anchors.push({
        t: String(entry.t || st.time || ''),
        s: txt,
        who: Array.isArray(entry.who) ? entry.who.slice(0, 8) : [],
    });
    if (st.anchors.length > 40) st.anchors = st.anchors.slice(-40);
}

export function addLoreFact(st, factObj) {
    ensureMemoryV2(st);
    const title = String(factObj?.title || factObj?.k || '').trim().slice(0, 80);
    const text = String(factObj?.text || factObj?.v || (typeof factObj === 'string' ? factObj : '')).trim().slice(0, 420);
    if (!text) return;
    const keys = Array.isArray(factObj?.keys)
        ? factObj.keys.map(x => String(x || '').trim()).filter(Boolean).slice(0, 8)
        : (title ? [title, firstWord(title)] : []);
    const low = (title || text.slice(0, 40)).toLowerCase();
    const exist = st.lore.find(x => String(x.title || x.text.slice(0, 40)).toLowerCase() === low);
    if (exist) {
        exist.text = text;
        if (keys.length) exist.keys = [...new Set([...(exist.keys || []), ...keys])];
        if (factObj?.always !== undefined) exist.always = !!factObj.always;
    } else {
        st.lore.push({
            id: 'lr_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
            title: title || text.slice(0, 44),
            text,
            keys,
            always: !!factObj?.always,
        });
    }
    if (st.lore.length > 120) st.lore = st.lore.slice(-120);
}

export function ingestLogEntryV2(st, p, opt, { findEnt }) {
    ensureMemoryV2(st);
    let lgText = '', whoRaw = [], imp = 2, pin = false;
    if (typeof p?.log === 'string') {
        lgText = p.log.trim();
    } else if (p?.log && typeof p.log === 'object') {
        lgText = String(p.log.text || p.log.s || '').trim();
        if (Array.isArray(p.log.who)) whoRaw = p.log.who;
        if (Number.isFinite(Number(p.log.imp))) imp = clamp(Number(p.log.imp), 1, 5);
        pin = !!p.log.pin;
    }
    if (Array.isArray(p?.log_who) && p.log_who.length) whoRaw = p.log_who;
    if (Number.isFinite(Number(p?.log_imp))) imp = clamp(Number(p.log_imp), 1, 5);
    if (p?.log_pin) pin = true;

    const witnesses = [];
    const srcWho = whoRaw.length ? whoRaw : (Array.isArray(st.here) ? st.here : []);
    for (const rawNm of srcWho) {
        const e = findEnt(st, rawNm);
        if (e && !e.p && !witnesses.includes(e.n)) witnesses.push(e.n);
    }

    const rawTags = Array.isArray(p?.log_tags) ? p.log_tags : (Array.isArray(p?.log?.tags) ? p.log.tags : []);
    const tags = [...new Set(rawTags.map(x => String(x || '').trim().toLowerCase()).filter(x => x.length >= 2))].slice(0, 8);
    let createdEntry = null;
    if (lgText && opt?.logIdx !== undefined) {
        const entry = {
            id: `arc_m${opt.logIdx}`,
            t: st.time,
            s: lgText.slice(0, 700),
            i: opt.logIdx,
            who: witnesses,
            tags,
            imp,
            pin,
            loc: st.loc || '',
            src: 'turn',
        };
        createdEntry = entry;
        st.log.push(entry);
        if (imp >= 2 || pin) {
            for (const nm of witnesses) {
                const ent = st.ents.find(e => e.n === nm);
                if (ent) addNpcMemory(ent, entry);
            }
        }
        if (imp >= 5 || pin) addAnchor(st, entry);
    }

    if (Array.isArray(p?.npc_knows)) {
        for (const item of p.npc_knows) {
            const who = String(item?.who || item?.name || '').trim();
            const fact = String(item?.fact || item?.text || '').trim();
            if (!who || !fact) continue;
            const ent = findEnt(st, who);
            if (ent && !ent.p) addNpcFact(ent, fact);
        }
    }
    if (Array.isArray(p?.lore_add)) {
        for (const lf of p.lore_add) addLoreFact(st, lf);
    }
    return createdEntry;
}

export function npcMemoryPromptForNarrator(st, fullEnts, { stamp, sub }) {
    const factBlocks = [];
    const memBlocks = [];
    for (const e of fullEnts || []) {
        if (e.p || e.g !== 'Characters') continue;
        if (Array.isArray(e.knows) && e.knows.length) {
            factBlocks.push(`• ${e.n}: ` + e.knows.slice(-10).join('; '));
        }
        if (Array.isArray(e.mem) && e.mem.length) {
            const recentMems = e.mem.slice(-4);
            const seenMem = new Set(recentMems);
            const topImportant = [...e.mem]
                .filter(m => !seenMem.has(m))
                .sort((a, b) => (Number(!!b.pin) - Number(!!a.pin)) || (b.imp - a.imp) || (a.t < b.t ? 1 : -1))
                .slice(0, 4);
            const picked = [...recentMems, ...topImportant].sort((a, b) => (a.t < b.t ? -1 : 1));
            memBlocks.push(`• ${e.n}: ` + picked.map(m => `[${stamp(m.t)}] ${m.s}`).join(' | '));
        }
    }
    const out = [];
    if (factBlocks.length) {
        out.push('[ПОДТВЕРЖДЁННЫЕ ЗНАНИЯ ПРИСУТСТВУЮЩИХ NPC — им это УЖЕ говорили и уточняли; НЕ заставляй их повторно удивляться, переспрашивать или «открывать» это заново!]\n' + factBlocks.join('\n'));
    }
    if (memBlocks.length) {
        out.push('[ЛИЧНАЯ ПАМЯТЬ ПРИСУТСТВУЮЩИХ NPC — каждый помнит ТОЛЬКО эти свои эпизоды и НЕ знает чужих тайн]\n' + memBlocks.join('\n'));
    }
    return out.length ? sub(out.join('\n\n')) : '';
}

export function lorePromptForNarrator(st, sceneText, { sub }) {
    const lore = Array.isArray(st?.lore) ? st.lore : [];
    if (!lore.length) return '';
    const low = String(sceneText || '').toLowerCase();
    const matched = [];
    for (const f of lore) {
        if (f.always) { matched.push(f); continue; }
        const keys = [...(f.keys || []), f.title].filter(Boolean);
        if (keys.some(k => {
            const stw = stem(k);
            return stw.length >= 3 && low.includes(stw);
        })) {
            matched.push(f);
        }
    }
    if (!matched.length) return '';
    return sub('[КАНОН МИРА — зафиксированные факты и законы, которым нельзя противоречить]\n'
        + matched.slice(0, 12).map(f => `• ${f.title}: ${f.text}`).join('\n'));
}

export function anchorsPromptForNarrator(st, { stamp, sub }) {
    const anc = Array.isArray(st?.anchors) ? st.anchors : [];
    if (!anc.length) return '';
    return sub('[НЕСГОРАЕМЫЕ ЯКОРЯ ИСТОРИИ — ключевые клятвы, переломы и факты, которые помнят их участники]\n'
        + anc.slice(-15).map(a => `★ ${stamp(a.t)}${a.who?.length ? ` (${a.who.map(firstWord).join(', ')})` : ''}: ${a.s}`).join('\n'));
}

export function dayDigestsPrompt(st, { sub }) {
    const days = Array.isArray(st?.days) ? st.days : [];
    if (!days.length) return '';
    return sub('\nИтоги прожитых дней:\n' + days.map(d => `📅 День ${d.day} (${d.date || ''}): ${d.s}`).join('\n'));
}

const _arcMemCache = new WeakMap();
const _arcIdxCache = new WeakMap();

export async function hydrateArchiveAsync(chatMetadata) {
    if (!chatMetadata) return [];
    if (chatMetadata.hw_arc_gz) {
        const dec = await decompressJsonObj(chatMetadata.hw_arc_gz);
        if (Array.isArray(dec)) {
            _arcMemCache.set(chatMetadata, dec);
            return dec;
        }
    }
    const legacy = Array.isArray(chatMetadata.hw_arc) ? chatMetadata.hw_arc : [];
    _arcMemCache.set(chatMetadata, legacy);
    return legacy;
}

export function getArchiveSync(chatMetadata) {
    if (!chatMetadata) return [];
    const cached = _arcMemCache.get(chatMetadata);
    if (Array.isArray(cached)) return cached;
    return Array.isArray(chatMetadata.hw_arc) ? chatMetadata.hw_arc : [];
}

export async function archiveAddV2(chatMetadata, entries, opt = {}) {
    const list = (entries || []).filter(x => x && String(x.s || '').trim());
    if (!list.length || !chatMetadata) return [];
    let arc = await hydrateArchiveAsync(chatMetadata);
    if (opt.truncateFromMinIdx) {
        const nums = list.map(x => x.i).filter(Number.isFinite);
        if (nums.length) {
            const lo = Math.min(...nums);
            arc = arc.filter(y => !(Number.isFinite(y.i) && y.i >= lo));
        }
    }
    const added = [];
    for (const x of list) {
        const rec = {
            id: String(x.id || (Number.isFinite(x.i) ? `arc_m${x.i}` : ('arc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)))),
            t: String(x.t || ''),
            i: Number.isFinite(x.i) ? x.i : null,
            chatIdx: Number.isFinite(x.chatIdx) ? x.chatIdx : null,
            s: String(x.s).trim().slice(0, 500),
            q: String(x.q || '').trim().slice(0, 280),
            who: Array.isArray(x.who) ? x.who.slice(0, 8) : [],
            tags: Array.isArray(x.tags) ? [...new Set(x.tags.map(t => String(t || '').trim().toLowerCase()).filter(Boolean))].slice(0, 8) : [],
            imp: clamp(Number(x.imp) || 2, 1, 5),
            pin: !!x.pin,
            loc: String(x.loc || '').slice(0, 60),
            src: String(x.src || 'turn'),
        };
        const exIdx = arc.findIndex(y =>
            (rec.id && y?.id === rec.id)
            || (Number.isFinite(rec.chatIdx) && Number.isFinite(y?.chatIdx) && y.chatIdx === rec.chatIdx)
            || (Number.isFinite(rec.i) && Number.isFinite(y?.i) && y.i === rec.i)
            || (y?.s && String(y.s).slice(0, 48).toLowerCase() === rec.s.slice(0, 48).toLowerCase())
        );
        if (exIdx >= 0) {
            const prev = arc[exIdx];
            arc[exIdx] = {
                ...prev,
                ...rec,
                q: rec.q || prev.q || '',
                tags: [...new Set([...(prev.tags || []), ...(rec.tags || [])])].slice(0, 8),
                pin: !!(prev.pin || rec.pin),
                imp: Math.max(Number(prev.imp) || 2, rec.imp),
            };
            added.push(arc[exIdx]);
        } else {
            arc.push(rec);
            added.push(rec);
        }
    }
    if (arc.length > 15000) arc = arc.slice(-15000);
    arc = [...arc];
    _arcMemCache.set(chatMetadata, arc);
    const gz = await compressJsonObj(arc);
    if (gz) {
        chatMetadata.hw_arc_gz = gz;
        delete chatMetadata.hw_arc;
    } else {
        chatMetadata.hw_arc = arc;
        delete chatMetadata.hw_arc_gz;
    }
    return added;
}

export async function archiveSaveAllV2(chatMetadata, arcArr) {
    if (!chatMetadata || !Array.isArray(arcArr)) return;
    const next = [...arcArr].slice(-15000);
    _arcMemCache.set(chatMetadata, next);
    const gz = await compressJsonObj(next);
    if (gz) {
        chatMetadata.hw_arc_gz = gz;
        delete chatMetadata.hw_arc;
    } else {
        chatMetadata.hw_arc = next;
        delete chatMetadata.hw_arc_gz;
    }
}

export function recallListV2(chatMetadata, list, st, { stripNarr, sub, wordsOf, sameWord, recallMax = 2400 }) {
    const arc = getArchiveSync(chatMetadata);
    if (!arc.length) return [];
    const core = (list || []).filter(m => m && !m.is_system);
    const live = arc.filter(y => y && y.s && (!Number.isFinite(y.i) || y.i < core.length));
    if (!live.length) return [];

    const q = new Map();
    for (const w of new Set(wordsOf(sub(core.slice(-6).map(m => stripNarr(m.mes)).join('\n'))))) {
        const k = w.slice(0, 3);
        if (!q.has(k)) q.set(k, []);
        q.get(k).push(w);
    }

    const hereStems = new Set((Array.isArray(st?.here) ? st.here : []).map(n => stem(n)).filter(x => x.length >= 3));
    const locStem = stem(st?.loc || '');

    // Кешируем токенизацию и DF-индекс по ссылке на массив архива (O(1) повторные вызовы при рендере HUD и промптов)
    let idxCache = _arcIdxCache.get(arc);
    if (!idxCache || idxCache.len !== arc.length) {
        const allToks = arc.map(y => (y && y.s) ? [...new Set(wordsOf(sub(y.s)))] : []);
        const dfAll = new Map();
        for (const ws of allToks) {
            for (const k of new Set(ws.map(w => w.slice(0, 4)))) dfAll.set(k, (dfAll.get(k) || 0) + 1);
        }
        idxCache = { len: arc.length, toks: allToks, df: dfAll };
        _arcIdxCache.set(arc, idxCache);
    }
    const df = idxCache.df;
    const need = Math.min(1.4, Math.log(1 + live.length) - 0.01);

    const scored = [];
    arc.forEach((y, n) => {
        if (!y || !y.s || (Number.isFinite(y.i) && y.i >= core.length)) return;
        const hit = new Set();
        for (const w of idxCache.toks[n]) {
            const cand = q.get(w.slice(0, 3));
            if (cand && cand.some(x => sameWord(w, x))) hit.add(w.slice(0, 4));
        }
        let score = 0, rare = false;
        for (const k of hit) {
            const d = df.get(k) || 1;
            score += Math.log(1 + live.length / d);
            if (d <= 3 || d / live.length <= 0.42) rare = true;
        }
        if (hereStems.size && Array.isArray(y.who) && y.who.some(w => hereStems.has(stem(w)))) {
            score += 1.35;
            if ((y.imp || 2) >= 3 || y.pin) rare = true;
        }
        if (locStem.length >= 3 && y.loc && stem(y.loc) === locStem && (y.imp || 2) >= 3) {
            score += 0.9;
        }
        if (y.pin) { score += 2.5; rare = true; }
        else if ((y.imp || 2) >= 4) score += 1.1;

        if (rare && score >= need) scored.push({ y, score });
    });

    scored.sort((x, z) => z.score - x.score);
    const max = clamp(Number(recallMax) || 2400, 300, 8000);
    const out = [];
    let used = 0;
    for (const x of scored) {
        const len = x.y.s.length + 28;
        if (used + len > max) continue;
        out.push(x.y);
        used += len;
        if (out.length >= 16) break;
    }
    return out.sort((x, z) => (x.t < z.t ? -1 : x.t > z.t ? 1 : 0));
}

export async function consolidateByDaysV2(st, { callTech, cleanText, sub, stamp, dayNo, logMax, logPack, sumMax, sumPack, SUM_SYS }) {
    ensureMemoryV2(st);
    const arc = [];
    const curDay = dayNo(st.time);
    const pack = async (text, title) => cleanText(await callTech(SUM_SYS, sub(`${title}\n${text}\n\nСожми строго по фактам: события, сдвиги отношений, полученные вещи/силы, обещания и незакрытые хвосты.`), 950, 0.2));

    const oldDayLogs = (st.log || []).filter(x => dayNo(x.t) < curDay);
    if (oldDayLogs.length >= 4) {
        const byDay = new Map();
        for (const x of oldDayLogs) {
            const d = dayNo(x.t);
            if (!byDay.has(d)) byDay.set(d, []);
            byDay.get(d).push(x);
        }
        for (const [dNum, entries] of [...byDay.entries()].sort((a, b) => a[0] - b[0])) {
            const meaningful = entries.filter(x => (x.imp ?? 2) >= 2 || x.pin);
            const src = meaningful.length ? meaningful : entries;
            const txt = await pack(src.map(x => `${stamp(x.t)}${x.who?.length ? ` [${[...new Set(x.who.map(shortEntityLabel))].join(', ')}]` : ''} — ${x.s}`).join('\n'), `Записи за День ${dNum}:`);
            if (txt.length > 30) {
                const exist = st.days.find(dd => dd.day === dNum);
                const dateStr = String(entries[0]?.t || '').slice(0, 10);
                if (exist) exist.s = (exist.s + ' ' + txt).slice(0, 2200);
                else st.days.push({ day: dNum, date: dateStr, s: txt.slice(0, 2000) });
                arc.push(...entries);
                const dropSet = new Set(entries);
                st.log = st.log.filter(x => !dropSet.has(x));
            }
        }
        st.days.sort((a, b) => a.day - b.day);
    }

    if (st.log.length > Math.max(6, Number(logMax) || 36)) {
        const n = clamp(Number(logPack) || 24, 2, st.log.length - 1);
        const part = st.log.slice(0, n);
        const meaningful = part.filter(x => (x.imp ?? 2) >= 2 || x.pin);
        const src = meaningful.length ? meaningful : part;
        const txt = await pack(src.map(x => `${stamp(x.t)} — ${x.s}`).join('\n'), 'Записи хроники периода:');
        if (txt.length > 30) {
            st.sum.push({ a: part[0].t, b: part[part.length - 1].t, s: txt.slice(0, 1800) });
            arc.push(...part);
            st.log = st.log.slice(n);
        }
    }
    if (st.sum.length > Math.max(4, Number(sumMax) || 12)) {
        const n = clamp(Number(sumPack) || 5, 2, st.sum.length - 1);
        const part = st.sum.slice(0, n);
        const txt = await pack(part.map(x => `${stamp(x.a)} — ${stamp(x.b)}: ${x.s}`).join('\n'), 'Сводки периодов:');
        if (txt.length > 30) {
            st.sum = [{ a: part[0].a, b: part[part.length - 1].b, s: txt.slice(0, 2400) }].concat(st.sum.slice(n));
        }
    }
    return arc;
}

export function renderNpcMemStripHtml(ent, { stamp, sub }) {
    const facts = Array.isArray(ent?.knows) ? ent.knows : [];
    const list = Array.isArray(ent?.mem) ? ent.mem : [];
    const factRows = facts.map((f, idx) =>
        `<div class='hw-nmem-row pin'>`
        + `<span class='hw-nmem-t'>✓ Факт</span>`
        + `<span class='hw-nmem-s'>${esc(sub(f))}</span>`
        + `<button type='button' class='hw-nmem-btn' data-act='nfact-del' data-fi='${idx}' title='Удалить факт'>×</button>`
        + `</div>`
    ).join('');
    const rows = list.slice().reverse().map((m, revIdx) => {
        const realIdx = list.length - 1 - revIdx;
        return `<div class='hw-nmem-row${m.pin ? ' pin' : ''}'>`
            + `<span class='hw-nmem-t'>${esc(stamp(m.t))}</span>`
            + `<span class='hw-nmem-s'>${esc(sub(m.s))}</span>`
            + `<button type='button' class='hw-nmem-btn${m.pin ? ' on' : ''}' data-act='nmem-pin' data-mi='${realIdx}' title='Закрепить / открепить воспоминание'>★</button>`
            + `<button type='button' class='hw-nmem-btn' data-act='nmem-del' data-mi='${realIdx}' title='Удалить воспоминание'>×</button>`
            + `</div>`;
    }).join('');
    const emptyNote = (!facts.length && !list.length)
        ? `<div class='hw-ed-note' style='padding:4px 0'>Подтверждённых фактов и личных воспоминаний пока нет — они появляются автоматически из диалогов и сцен.</div>`
        : '';
    return `<details class='hw-group hw-nmem-box'><summary>Знания и память NPC <small>${facts.length} ф. · ${list.length} эп.</small></summary>`
        + `<div class='hw-nmem-list'>${factRows}${rows}${emptyNote}</div>`
        + `<div style='margin-top:5px;display:flex;gap:6px;flex-wrap:wrap'>`
        + `<button type='button' class='hw-st-add' data-act='nfact-add'>+ Подтверждённый факт</button>`
        + `<button type='button' class='hw-st-add' data-act='nmem-add'>+ Воспоминание</button>`
        + `</div>`
        + `</details>`;
}
