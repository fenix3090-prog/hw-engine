// HW Engine v19.0 — pure utilities, structuredClone, cached Cyrillic regexes, Russian declension
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const unesc = (s) => String(s ?? '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const escRe = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function clone(o) {
    if (o === null || typeof o !== 'object') return o;
    if (typeof structuredClone === 'function') {
        try { return structuredClone(o); } catch (_) { /* fallback below */ }
    }
    return JSON.parse(JSON.stringify(o));
}

export const firstWord = (n) => String(n).trim().split(/[\s—–\-\/]+/)[0] || String(n);

const ROMAN_IDX_MAP = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
const ORD_IDX_MAP = {
    'первый': '1', 'первая': '1', 'первое': '1',
    'второй': '2', 'вторая': '2', 'второе': '2',
    'третий': '3', 'третья': '3', 'третье': '3',
    'четвертый': '4', 'четвёртый': '4', 'четвертая': '4', 'четвёртая': '4', 'четвертое': '4', 'четвёртое': '4',
    'пятый': '5', 'пятая': '5', 'пятое': '5',
};

export function parseEntityNameParts(raw) {
    const clean = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!clean) return { full: '', first: '', base: '', index: '', words: [] };
    const noParen = clean.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const words = noParen.split(/[\s—–\-\/]+/).filter(Boolean);
    const first = words[0] || clean;
    let index = '';
    let base = noParen;

    // 1. Номер в конце: «Голем №1», «Голем #2», «Голем 3», «№1»
    const mNumEnd = /^(.*?)(?:[\s—–\-\/]*)(?:№|#|no\.?|n°)?\s*0*(\d+)\s*$/i.exec(noParen);
    if (mNumEnd) {
        base = mNumEnd[1].trim();
        index = String(parseInt(mNumEnd[2], 10));
    } else {
        // 2. Римская цифра в конце: «Голем II», «Страж III»
        const mRom = /^(.+?)[\s—–\-]+(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i.exec(noParen);
        if (mRom && ROMAN_IDX_MAP[mRom[2].toLowerCase()]) {
            base = mRom[1].trim();
            index = ROMAN_IDX_MAP[mRom[2].toLowerCase()];
        } else {
            // 3. Порядковое числительное в начале или конце: «Первый голем» / «Голем второй»
            const wFirst = words[0] || '';
            const wLast = words[words.length - 1] || '';
            if (words.length >= 2 && ORD_IDX_MAP[wFirst]) {
                index = ORD_IDX_MAP[wFirst];
                base = words.slice(1).join(' ');
            } else if (words.length >= 2 && ORD_IDX_MAP[wLast]) {
                index = ORD_IDX_MAP[wLast];
                base = words.slice(0, -1).join(' ');
            } else {
                // 4. Буквенный индекс через №/# или дефис: «Голем-А», «Голем №Б», «№А»
                const mLet = /^(.*?)(?:[\s—–\-]+(?:№|#)?|(?:№|#))\s*([а-яa-z])\s*$/i.exec(noParen);
                if (mLet && (!mLet[1].trim() || mLet[1].trim().length >= 2)) {
                    base = mLet[1].trim();
                    index = mLet[2].toLowerCase();
                }
            }
        }
    }
    return { full: clean, first, base, index, words };
}

export function sameEntityName(entName, queryName) {
    const a = parseEntityNameParts(entName);
    const b = parseEntityNameParts(queryName);
    if (!a.full || !b.full) return false;
    if (a.full === b.full) return true;
    // Если у хотя бы одной из карточек есть порядковый номер/индекс (№1, №2, #3, II, Первый и т.д.) —
    // совпадение возможно ТОЛЬКО при одинаковом индексе и совпадающей основе имени!
    if (a.index || b.index) {
        return a.index === b.index && a.base === b.base;
    }
    // Без индексов: сокращение по первому слову («Роза» ↔ «Роза Сильвер») работает только если одно из имён состоит из 1 слова
    if (a.words.length === 1 || b.words.length === 1) {
        return a.first === b.first;
    }
    return false;
}

const INDEX_TO_ROMAN = { '1': 'i', '2': 'ii', '3': 'iii', '4': 'iv', '5': 'v', '6': 'vi', '7': 'vii', '8': 'viii', '9': 'ix', '10': 'x' };
const INDEX_TO_ORD_STEM = { '1': 'перв', '2': 'втор', '3': 'трет', '4': 'четв[её]рт', '5': 'пят' };

export function shortEntityLabel(name) {
    const raw = String(name ?? '').trim();
    if (!raw) return '';
    const p = parseEntityNameParts(raw);
    if (p.index && p.base) {
        const noParen = raw.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
        const mNum = /^(.+?)\s*(№|#|no\.?|n°)?\s*0*\d+\s*$/i.exec(noParen);
        if (mNum) {
            const sign = mNum[2] ? (mNum[2] === '#' ? '#' : '№') : '№';
            return `${firstWord(mNum[1])} ${sign}${p.index}`;
        }
        const mRom = /^(.+?)[\s—–\-]+(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i.exec(noParen);
        if (mRom) return `${firstWord(mRom[1])} ${mRom[2].toUpperCase()}`;
        const mLet = /^(.+?)(?:[\s—–\-]+(?:№|#)?|(?:№|#))\s*([а-яa-z])\s*$/i.exec(noParen);
        if (mLet) return `${firstWord(mLet[1])}-${mLet[2].toUpperCase()}`;
        return `${firstWord(raw)} №${p.index}`;
    }
    return firstWord(raw);
}

export function stem(n) {
    const w = firstWord(n).toLowerCase();
    return (w.length >= 4 && 'аяоеёуюыиьй'.includes(w[w.length - 1])) ? w.slice(0, -1) : w;
}

export function entityKey(name) {
    const p = parseEntityNameParts(name);
    if (!p.full) return '';
    if (p.index) return `${stem(p.base || p.first)}#${p.index}`;
    return stem(p.first);
}

const _hasNameReCache = new Map();
export function hasName(text, name) {
    if (!text || !name) return false;
    const p = parseEntityNameParts(name);
    const st = stem(p.index ? (p.base || p.first) : name);
    if (!st) return false;

    let baseRe = _hasNameReCache.get(st);
    if (!baseRe) {
        if (_hasNameReCache.size > 500) _hasNameReCache.clear();
        baseRe = new RegExp(`(?:^|[^а-яёa-z0-9_])${escRe(st)}`, 'i');
        _hasNameReCache.set(st, baseRe);
    }
    if (!baseRe.test(text)) return false;

    // Для нумерованных сущностей («Титан №1», «Голем #2», «Страж III») различаем конкретный номер и множественное число («Титанам»)
    if (p.index) {
        const idxEsc = escRe(p.index);
        const rom = INDEX_TO_ROMAN[p.index] || '';
        const ord = INDEX_TO_ORD_STEM[p.index] || '';
        const stEsc = escRe(st);
        const idxRe = new RegExp(`(?:^|[^а-яёa-z0-9_])${stEsc}[а-яёa-z]{0,5}\\s*(?:№|#|no\\.?|n°|-)?\\s*0*${idxEsc}(?:[^а-яёa-z0-9]|$)`, 'i');
        if (idxRe.test(text)) return true;
        if (rom) {
            const romRe = new RegExp(`(?:^|[^а-яёa-z0-9_])${stEsc}[а-яёa-z]{0,5}[\\s—–-]+${rom}(?:[^а-яёa-z0-9]|$)`, 'i');
            if (romRe.test(text)) return true;
        }
        if (ord) {
            const ordRe = new RegExp(`(?:(?:^|[^а-яёa-z0-9_])${ord}[а-яё]{1,4}\\s+${stEsc}|${stEsc}[а-яёa-z]{0,5}\\s+${ord}[а-яё]{1,4})`, 'i');
            if (ordRe.test(text)) return true;
        }
        // Перечисление вроде «Титаны №1 и №2» или «Титан №1, №2»
        const nearSignRe = new RegExp(`${stEsc}[а-яёa-z]{0,5}[^.\\n]{0,36}(?:№|#)\\s*0*${idxEsc}(?:[^0-9]|$)`, 'i');
        if (nearSignRe.test(text)) return true;
        // Множественное число («Титаны», «Титанам», «Титанов», «Титанами», «Титанах») без указания конкретных чужих номеров сразу после
        const pluralRe = new RegExp(`(?:^|[^а-яёa-z0-9_])${stEsc}(?:ы|и|ов|ев|ам|ям|ами|ями|ах|ях)(?:[^а-яёa-z0-9]|$)`, 'i');
        if (pluralRe.test(text)) {
            const pluralWithSpecificOther = new RegExp(`${stEsc}(?:ы|и|ов|ев|ам|ям|ами|ями|ах|ях)\\s*(?:№|#|no\\.?|n°)\\s*0*\\d+`, 'i');
            if (!pluralWithSpecificOther.test(text)) return true;
        }
        return false;
    }

    return true;
}

const _negMentionReCache = new Map();
export function isNegatedMention(text, name) {
    const stw = stem(name);
    if (!stw || !text) return false;
    let re = _negMentionReCache.get(stw);
    if (!re) {
        if (_negMentionReCache.size > 500) _negMentionReCache.clear();
        re = new RegExp(`(?:без|нет|кроме|не\\s+присутствует|не\\s+знает|ушёл\\s+от|ушла\\s+от|вышл[а-яё]*\\s+из|освобожд[а-яё]*)\\s+[^.,;\\n]{0,28}${escRe(stw)}`, 'i');
        _negMentionReCache.set(stw, re);
    }
    return re.test(text);
}

export function ruStem(word) {
    const base = String(word || '').toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]/g, '');
    if (base.length <= 3) return base;
    let w = base.replace(/(?:остью|ением|анием|овать|евать|ивать|ывать|аться|яться|иться|ться|ость|ение|ание|ами|ями|ого|его|ому|ему|ыми|ими|тся)$/, '');
    if (w === base) {
        const v2 = base.replace(/(?:ать|ять|ить|еть|ешь|ишь)$/, '');
        if (v2.length >= 4 && v2 !== base) w = v2;
        else w = base.replace(/(?:ый|ий|ой|ая|яя|ое|ее|ые|ие|ов|ев|ей|ом|ем|ам|ям|ах|ях|ую|юю|ет|ит|ут|ют|ат|ят|ал|ял|ил|ла|ло|ли|а|я|о|е|у|ю|ы|и|ь)$/, '');
    }
    return w.length >= 3 ? w : base.slice(0, 3);
}

export function clampSentences(text, maxSent = 4, maxChars = 420) {
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const parts = clean.match(/[^.!?…]+[.!?…]+(?:\s+|$)|[^.!?…]+$/g) || [clean];
    let out = parts.slice(0, maxSent).join('').trim();
    if (out.length > maxChars) out = out.slice(0, maxChars).replace(/\s+\S*$/, '').trimEnd() + '…';
    else if (parts.length > maxSent && !out.endsWith('…')) out += '…';
    return out;
}

export function splitSugBody(body) {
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

export function splitTopLevelCommas(s) {
    const parts = [];
    let cur = '', depth = 0;
    for (const ch of String(s ?? '')) {
        if ('([{«'.includes(ch)) { depth++; cur += ch; }
        else if (')]}»'.includes(ch)) { if (depth > 0) depth--; cur += ch; }
        else if (ch === ',' && depth === 0) {
            if (cur.trim()) parts.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
}

export function extractBalancedParen(s, openIdx) {
    if (openIdx >= s.length || s[openIdx] !== '(') return null;
    let depth = 0;
    for (let i = openIdx; i < s.length; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') {
            depth--;
            if (depth === 0) return { desc: s.slice(openIdx + 1, i).trim(), nextPos: i + 1 };
        }
    }
    return null;
}

export function splitSentencesBalanced(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return [];
    const out = [];
    let cur = '', pDepth = 0, bDepth = 0;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '(') pDepth++;
        else if (ch === ')' && pDepth > 0) pDepth--;
        else if (ch === '[') bDepth++;
        else if (ch === ']' && bDepth > 0) bDepth--;
        cur += ch;
        if (pDepth === 0 && bDepth === 0 && (ch === '.' || ch === '!' || ch === '?' || ch === '\n')) {
            const next = s[i + 1] || '';
            if (!next || /\s/.test(next)) {
                if (cur.trim()) out.push(cur.trim());
                cur = '';
            }
        }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}

export function estimateTokens(text) {
    const s = String(text ?? '');
    if (!s) return 0;
    const cyr = (s.match(/[а-яёА-ЯЁ]/g) || []).length;
    const other = s.length - cyr;
    return Math.ceil(cyr / 3.1 + other / 4.0);
}

const NMC = 'А-Яа-яЁёA-Za-z0-9_';
const NM_A = String.fromCharCode(0xE000), NM_B = String.fromCharCode(0xE001);

export function nameType(w) {
    const l = String(w).slice(-1).toLowerCase();
    if (l === 'а') return { t: 'a', stem: w.slice(0, -1) };
    if (l === 'я') return { t: 'ya', stem: w.slice(0, -1) };
    if (l === 'й') return { t: 'j', stem: w.slice(0, -1) };
    if (l === 'ь') return { t: 'soft', stem: w.slice(0, -1) };
    if ('бвгджзклмнпрстфхцчшщ'.includes(l)) return { t: 'm', stem: w };
    return { t: 'x', stem: w };
}

export function nameEnds(t, st) {
    const l = st.slice(-1).toLowerCase();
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

export function nameForm(name, ci, male) {
    if (!ci || !oneWord(name)) return name;
    const { t, stem: st } = nameType(name);
    if (t === 'x' || (!male && t !== 'a' && t !== 'ya')) return name;
    return st + nameEnds(t, st)[ci];
}

export function compileNames(map) {
    const rules = [];
    for (const [from, to] of Object.entries(map || {}).sort((a, b) => b[0].length - a[0].length)) {
        const a = String(from).trim(), b = String(to ?? '').trim();
        if (!a || !b || a === b) continue;
        let st = a, ends = [''], male = false;
        if (oneWord(a)) { const n = nameType(a); st = n.stem; ends = nameEnds(n.t, n.stem); male = ['m', 'j', 'soft'].includes(n.t); }
        const idx = {};
        ends.forEach((e, i) => { if (!(e in idx)) idx[e] = i; });
        const alts = Object.keys(idx).sort((x, y) => y.length - x.length).join('|');
        rules.push({ re: new RegExp(`(?<![${NMC}])${escRe(st)}(${alts})(?![${NMC}])`, 'g'), fn: (_m, e) => nameForm(b, idx[e] || 0, male) });
    }
    return rules;
}

export function rnWith(rules, text) {
    if (!rules || !rules.length || typeof text !== 'string' || !text || /^(https?:|data:|[/])[^ ]*$/.test(text)) return text;
    const out = [];
    let t = text;
    for (const r of rules) t = t.replace(r.re, (...a) => { out.push(r.fn(...a)); return NM_A + (out.length - 1) + NM_B; });
    return out.length ? t.replace(new RegExp(NM_A + '([0-9]+)' + NM_B, 'g'), (_m, i) => out[Number(i)]) : t;
}

export function deepRn(o, rules, keys) {
    if (!rules || !rules.length) return o;
    if (typeof o === 'string') return rnWith(rules, o);
    if (Array.isArray(o)) return o.map(x => deepRn(x, rules, keys));
    if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [keys ? rnWith(rules, k) : k, deepRn(v, rules, keys)]));
    return o;
}

export const invertNames = (m) => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [v, k]));

export function namesDelta(cur, want) {
    const d = {};
    for (const k of new Set([...Object.keys(cur || {}), ...Object.keys(want || {})])) {
        const a = cur?.[k] || k, b = want?.[k] || k;
        if (a !== b) d[a] = b;
    }
    return d;
}


export function makeLruCache(limit = 500) {
    const map = new Map();
    return {
        get(k) {
            if (!map.has(k)) return undefined;
            const v = map.get(k);
            map.delete(k);
            map.set(k, v);
            return v;
        },
        set(k, v) {
            if (map.has(k)) map.delete(k);
            map.set(k, v);
            if (map.size > limit) map.delete(map.keys().next().value);
            return v;
        },
        clear() { map.clear(); },
        get size() { return map.size; },
    };
}
