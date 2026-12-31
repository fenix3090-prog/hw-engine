import {unpackState} from './chat-storage.js';
import {calendarDay,requestedDay} from './chronology.js';
// HW Engine v22.0 — Архив v3: гибридная семантическая память (Qwen3-Embedding-8B + BM25 + концепт-теги + живые цитаты + анти-метагейминг свидетелей)
// Все плотные векторы хранятся локально в IndexedDB браузера (0 байт в .jsonl и 0 нагрузки на сервер SillyTavern).
import { firstWord, shortEntityLabel, entityKey, parseEntityNameParts, sameEntityName, stem, ruStem, clamp } from './utils.js';

import { memoryKey, memoryEventKey } from './memory-context.js';

// Не включаем служебное меню и автоматически вставленную картинку в идентичность ответа.
const sourceCache = new WeakMap();
export function messageHash(m) {
    if (!m || typeof m!=='object') return '';
    const raw = String(m.mes || '');
    const cached = sourceCache.get(m);
    if (cached?.raw === raw) return cached.hash;
    const hash = hashArchiveText(raw.replace(/<options>[\s\S]*?(?:<\/options>|$)/gi,'').replace(/\n*!\[сцена\]\([^)\n]*\)/g,'').trim());
    sourceCache.set(m,{raw,hash});
    return hash;
}

const skipped=(st,i)=>st?.hwSkippedTurns?.some(([lo,hi])=>i>=lo&&i<=hi);
const narrSource=m=>!!m&&!m.is_user&&isStoryMessageForArchive(m);
const turnIdOf=m=>String(m?.extra?.hw_turn_id||'');

// Один резолвер на синхронный проход: индекс строится лениво. Не правит архив и не
// выбирает ближайшее совпадение при неоднозначной привязке старой ветки.
export function createArchiveSourceResolver(chat,st) {
    const rows=Array.isArray(chat)?chat:[];
    let byHash;
    const findHashes=()=>{
        if(byHash)return byHash;
        byHash=new Map();
        for(let i=0;i<rows.length;i++){
            if(!narrSource(rows[i]))continue;
            const key=messageHash(rows[i]);
            if(!byHash.has(key))byHash.set(key,[]);
            byHash.get(key).push(i);
        }
        return byHash;
    };
    return entry=>{
        const i=entry?.chatIdx, hash=entry?.sourceHash, user=entry?.userHash, id=entry?.turnId;
        if(!Number.isInteger(i)||i<0||skipped(st,i))return null;
        const matches=k=>{
            const msg=rows[k];
            if(skipped(st,k)||!narrSource(msg)||(hash&&messageHash(msg)!==hash)||(id&&turnIdOf(msg)!==id))return false;
            if(!user)return true;
            // Именно связанный ход игрока, не совпавшая фраза из другого места.
            for(let u=k-1;u>=0;u--){
                const m=rows[u];
                if(!m)continue;
                // /hide может скрыть исходную реплику игрока или добавить между
                // нею и ответом служебную строку. Ищем подпись, а не только флаг.
                if(m.is_system){
                    if(m.is_user&&messageHash(m)===user&&!skipped(st,u))return true;
                    continue;
                }
                return !!m.is_user&&messageHash(m)===user&&!skipped(st,u);
            }
            return false;
        };
        if(id&&hash&&matches(i))return i;
        if(!hash)return null;
        if(!user&&!id)return matches(i)&&(findHashes().get(hash)||[]).length===1?i:null; // без подписи пары перенос запрещён
        const options=(findHashes().get(hash)||[]).filter(matches);
        return options.length===1?options[0]:null;
    };
}

export function activeArchiveEntry(e,chat,st,resolve) {
    if(!e?.s||e.inactive)return false;
    if(e.src==='prev_vol'||e.src==='mb')return true;
    if(!Number.isInteger(e.chatIdx))return !e.sourceHash&&!e.userHash&&!e.turnId;
    return (resolve||createArchiveSourceResolver(chat,st))(e)!==null;
}

export const DEFAULT_EMB_URL = 'https://api.nano-gpt.com/api/v1/embeddings';
export const DEFAULT_EMB_MODEL = 'Qwen/Qwen3-Embedding-8B';
export const EMBEDDING_MODELS = [
    'Qwen/Qwen3-Embedding-8B',
    'Qwen/Qwen3-Embedding-4B',
    'Qwen/Qwen3-Embedding-0.6B',
    'BAAI/bge-m3',
    'text-embedding-3-large',
    'text-embedding-3-small',
    'gemini-embedding-001',
];

const IDB_NAME = 'hw_engine_vec_v3';
const IDB_STORE = 'vecs';
const IDB_VER = 1;

let _dbPromise = null;
const _vecMem = new Map(); // key -> Int16Array (L2-normalized * 32767)
const _queryVecCache = new Map(); // qKey -> { vec: Int16Array, at: number }
const _bm25Cache = new WeakMap(); // arc array ref -> { len, docs, df, avgLen }

const RU_STOP_V3 = new Set(
    'чтобы когда потом после перед будет было были была быть этот этого этой этом свою свой своей своего себя тоже только очень если него ними более также через который которая которые которого сейчас теперь снова пока затем здесь туда сюда просто даже лишь почти вдруг словно будто между около возле них неё нему меня тебя тебе мной нами вами они она оно его ему ими'.split(' ')
);

// ---------- Content hashing & vector quantization ----------
export function hashArchiveText(str) {
    const s = String(str || '');
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < s.length; i++) {
        const ch = s.charCodeAt(i);
        h1 ^= ch;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= (ch + (i & 255));
        h2 = Math.imul(h2, 0x85ebca6b);
    }
    return ((h1 >>> 0).toString(36) + '_' + (h2 >>> 0).toString(36));
}

const GENERIC_ROLE_WORDS = new Set((
    'голем страж стражник гвардеец служанка слуга горничная кухарка конюх маг волшебник чародей ведьма лекарь целитель алхимик торговец купец кузнец трактирщик барон баронесса лорд леди герцог герцогиня граф графиня маркиз рыцарь паладин капитан командир мастер господин госпожа наставник учитель ученик мать мама отец папа сестра брат дочь сын жена муж невеста девушка женщина мужчина старик старуха мальчик девочка ребёнок ребенок волк кот пёс пес конь лошадь птица ворон фамильяр конструкт прислужник охранник разведчик шпион наёмник наемник бандит разбойник вор убийца жрец жрица монах принц принцесса король королева император императрица крестьянин горожанин житель солдат воин лучник дворянин знать'
).split(' '));

const HERO_PLACEHOLDER_TAGS = new Set([
    '{{user}}', 'user', 'игрок', 'герой', 'гг', 'главный герой', 'хозяин', 'персонаж', 'npc', 'нпс',
]);

const NAME_PARTICLES = new Set(['фон', 'де', 'ван', 'ди', 'ла', 'ле', 'эль', 'аль', 'бен', 'ибн', 'о', 'мак', 'и']);

export function buildCharacterNameMatcher(st = null, extraNames = []) {
    const exactFull = new Set();
    const properStems = new Set();
    const properWords = new Set();
    const numberedBases = new Set();

    const addName = (raw) => {
        const s = String(raw || '').trim();
        if (!s || s.length < 2) return;
        const parts = parseEntityNameParts(s);
        if (parts.full.length >= 2) exactFull.add(parts.full);
        if (parts.index && parts.base) {
            numberedBases.add(stem(parts.base));
            numberedBases.add(ruStem(parts.base));
        }
        if (parts.base && parts.base.length >= 3 && !GENERIC_ROLE_WORDS.has(parts.base)) {
            exactFull.add(parts.base);
        }
        for (const wRaw of parts.words) {
            const w = wRaw.replace(/[^a-zа-яё0-9-]/gi, '').toLowerCase();
            if (w.length < 3 || /^\d+$/.test(w)) continue;
            if (GENERIC_ROLE_WORDS.has(w) || NAME_PARTICLES.has(w)) continue;
            properWords.add(w);
            const st1 = stem(w);
            if (st1.length >= 3) properStems.add(st1);
            const st2 = ruStem(w);
            if (st2.length >= 3) properStems.add(st2);
        }
    };

    if (Array.isArray(st?.ents)) {
        for (const e of st.ents) {
            if (!e?.n) continue;
            if (e.p || e.g === 'Characters' || e.g === 'Спутники и творения') {
                addName(e.n);
            }
        }
    }
    for (const nm of extraNames || []) addName(nm);

    return { exactFull, properStems, properWords, numberedBases };
}

export function isCharacterNameTag(tag, matcher) {
    const clean = String(tag || '').replace(/^#+/, '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!clean || clean.length < 2) return true;
    if (HERO_PLACEHOLDER_TAGS.has(clean)) return true;
    if (!matcher) return false;
    if (matcher.exactFull.has(clean)) return true;
    // Нумерованный тег существа/голема («Титан №1», «Голем 2», «Страж III») — это имя конкретного персонажа, не концепт-тег
    const tp = parseEntityNameParts(clean);
    if (tp.index && tp.base && (matcher.numberedBases?.has(stem(tp.base)) || matcher.numberedBases?.has(ruStem(tp.base)))) {
        return true;
    }

    const words = clean.split(/[\s—–\-\/№#]+/).map(w => w.replace(/[^a-zа-яё0-9]/gi, '')).filter(Boolean);
    if (!words.length) return true;

    const isWordProper = (w) => {
        if (w.length < 2) return false;
        if (NAME_PARTICLES.has(w) || /^\d+$/.test(w)) return true;
        if (HERO_PLACEHOLDER_TAGS.has(w)) return true;
        if (matcher.properWords.has(w)) return true;
        const st1 = stem(w);
        if (st1.length >= 3 && matcher.properStems.has(st1)) return true;
        const st2 = ruStem(w);
        if (st2.length >= 3 && matcher.properStems.has(st2)) return true;
        return false;
    };

    if (words.length === 1) return isWordProper(words[0]);
    // Многословный тег считаем именем, только если КАЖДОЕ значимое слово — имя/частица/номер (напр. «Роза Иванов», «Альберт фон ...»)
    const sigWords = words.filter(w => !NAME_PARTICLES.has(w) && !/^\d+$/.test(w));
    if (!sigWords.length) return true;
    return sigWords.every(isWordProper);
}

export function sanitizeArchiveTags(tags, { who = [], st = null, extraNames = [], matcher = null } = {}) {
    if (!Array.isArray(tags) || !tags.length) return [];
    const m = matcher || buildCharacterNameMatcher(st, [...(who || []), ...(extraNames || [])]);
    const out = [];
    const seen = new Set();
    for (const raw of tags) {
        const clean = String(raw || '').replace(/^#+/, '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (!clean || clean.length < 2 || seen.has(clean)) continue;
        if (isCharacterNameTag(clean, m)) continue;
        seen.add(clean);
        out.push(clean);
        if (out.length >= 8) break;
    }
    return out;
}

export function archiveEntryEmbedText(entry) {
    if (!entry) return '';
    const parts = [];
    if (entry.t) parts.push(`[${String(entry.t).slice(0, 16)}]`);
    if (entry.loc) parts.push(`Локация: ${entry.loc}.`);
    if (Array.isArray(entry.who) && entry.who.length) parts.push(`Участники: ${[...new Set(entry.who.map(shortEntityLabel))].join(', ')}.`);
    if (entry.s) parts.push(String(entry.s).trim());
    if (entry.q) parts.push(`Цитата: ${String(entry.q).trim()}`);
    const cleanTags = sanitizeArchiveTags(entry.tags, { who: entry.who || [] });
    if (cleanTags.length) parts.push(`Теги: ${cleanTags.join(', ')}.`);
    return parts.join(' ').trim().slice(0, 1400);
}

export function vectorKeyForEntry(entry, model) {
    const m = String(model || DEFAULT_EMB_MODEL).trim();
    const txt = archiveEntryEmbedText(entry);
    if (!txt) return '';
    return `${m}::${hashArchiveText(txt)}`;
}

function quantizeL2(arr) {
    if (!arr || !arr.length) return null;
    const n = arr.length;
    let sumSq = 0;
    for (let i = 0; i < n; i++) {
        const v = Number(arr[i]) || 0;
        sumSq += v * v;
    }
    const norm = Math.sqrt(sumSq);
    if (!Number.isFinite(norm) || norm <= 1e-12) return null;
    const out = new Int16Array(n);
    const inv = 32767 / norm;
    for (let i = 0; i < n; i++) {
        const q = Math.round((Number(arr[i]) || 0) * inv);
        out[i] = q > 32767 ? 32767 : (q < -32767 ? -32767 : q);
    }
    return out;
}

export function cosineInt16(a, b) {
    if (!a || !b || a.length !== b.length || !a.length) return 0;
    let dot = 0;
    for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
    return dot / (32767 * 32767);
}

// ---------- IndexedDB vector store ----------
function openVecDb() {
    if (_dbPromise) return _dbPromise;
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    _dbPromise = new Promise((resolve) => {
        try {
            const req = indexedDB.open(IDB_NAME, IDB_VER);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE, { keyPath: 'key' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch (_) {
            resolve(null);
        }
    });
    return _dbPromise;
}

async function idbGetMany(keys) {
    const uniq = [...new Set((keys || []).filter(k => k && !_vecMem.has(k)))];
    if (!uniq.length) return 0;
    const db = await openVecDb();
    if (!db) return 0;
    return new Promise((resolve) => {
        let loaded = 0;
        try {
            const tx = db.transaction(IDB_STORE, 'readonly');
            const st = tx.objectStore(IDB_STORE);
            for (const key of uniq) {
                const req = st.get(key);
                req.onsuccess = () => {
                    const rec = req.result;
                    if (rec?.q) {
                        const arr = rec.q instanceof Int16Array ? rec.q : new Int16Array(rec.q);
                        if (arr.length) { _vecMem.set(key, arr); loaded++; }
                    }
                };
            }
            tx.oncomplete = () => resolve(loaded);
            tx.onerror = () => resolve(loaded);
            tx.onabort = () => resolve(loaded);
        } catch (_) {
            resolve(loaded);
        }
    });
}

async function idbPutMany(records) {
    if (!records || !records.length) return;
    for (const r of records) {
        if (r?.key && r?.q) _vecMem.set(r.key, r.q);
    }
    const db = await openVecDb();
    if (!db) return;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            const st = tx.objectStore(IDB_STORE);
            for (const r of records) {
                if (r?.key && r?.q) st.put({ key: r.key, model: r.model, dim: r.q.length, q: r.q, at: Date.now() });
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
        } catch (_) {
            resolve();
        }
    });
}

export async function clearVectorDb() {
    _vecMem.clear();
    _queryVecCache.clear();
    const db = await openVecDb();
    if (!db) return;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        } catch (_) {
            resolve();
        }
    });
}

export async function hydrateVectorsForEntries(entries, model) {
    if (!Array.isArray(entries) || !entries.length) return 0;
    const keys = entries.map(e => vectorKeyForEntry(e, model)).filter(Boolean);
    return await idbGetMany(keys);
}

export function countVectorsInMem(entries, model) {
    if (!Array.isArray(entries) || !entries.length) return 0;
    let n = 0;
    for (const e of entries) {
        const k = vectorKeyForEntry(e, model);
        if (k && _vecMem.has(k)) n++;
    }
    return n;
}

// ---------- OpenAI-compatible / NanoGPT Embeddings API ----------
export function renameWitnessesInArchive(entries, renames, model = '') {
    if (!Array.isArray(entries) || !entries.length || !Array.isArray(renames) || !renames.length) {
        return { changed: false, entries: Array.isArray(entries) ? entries : [], vecCopies: [] };
    }
    const pairs = renames
        .map(p => Array.isArray(p) ? [String(p[0] || '').trim(), String(p[1] || '').trim()] : null)
        .filter(p => p && p[0] && p[1] && p[0].toLowerCase() !== p[1].toLowerCase())
        .map(([from, to]) => ({
            from,
            to,
            fromLow: from.toLowerCase().replace(/ё/g, 'е'),
            fromKey: entityKey(from),
        }));
    if (!pairs.length) return { changed: false, entries, vecCopies: [] };

    let changed = false;
    const vecCopies = [];
    const nextEntries = entries.map(entry => {
        if (!entry || !Array.isArray(entry.who) || !entry.who.length) return entry;
        let rowChanged = false;
        const mappedWho = entry.who.map(w => {
            const ws = String(w ?? '').trim();
            if (!ws) return ws;
            const wLow = ws.toLowerCase().replace(/ё/g, 'е');
            const wKey = entityKey(ws);
            for (const p of pairs) {
                if (wLow === p.fromLow || (p.fromKey && wKey === p.fromKey) || sameEntityName(ws, p.from)) {
                    rowChanged = true;
                    return p.to;
                }
            }
            return ws;
        }).filter(Boolean);
        if (!rowChanged) return entry;
        const deduped = [];
        const seenLow = new Set();
        for (const w of mappedWho) {
            const k = w.toLowerCase().replace(/ё/g, 'е');
            if (!seenLow.has(k)) { seenLow.add(k); deduped.push(w); }
        }
        changed = true;
        const oldVecKey = model ? vectorKeyForEntry(entry, model) : '';
        const updated = { ...entry, who: deduped };
        const newVecKey = model ? vectorKeyForEntry(updated, model) : '';
        if (oldVecKey && newVecKey && oldVecKey !== newVecKey) {
            vecCopies.push([oldVecKey, newVecKey]);
        }
        return updated;
    });
    return { changed, entries: changed ? nextEntries : entries, vecCopies };
}

export async function copyVectorsForRenamedKeys(vecCopies, model) {
    if (!Array.isArray(vecCopies) || !vecCopies.length) return 0;
    const m = String(model || DEFAULT_EMB_MODEL).trim();
    await idbGetMany(vecCopies.map(([oldK]) => oldK));
    const toPut = [];
    for (const [oldK, newK] of vecCopies) {
        if (!oldK || !newK || oldK === newK || _vecMem.has(newK)) continue;
        const q = _vecMem.get(oldK);
        if (q && q.length) {
            toPut.push({ key: newK, model: m, q });
        }
    }
    if (toPut.length) await idbPutMany(toPut);
    return toPut.length;
}

export function resolveEmbConfig(cfgObj) {
    const enabled = cfgObj?.embEnabled !== false;
    const url = String(cfgObj?.embUrl || DEFAULT_EMB_URL).trim() || DEFAULT_EMB_URL;
    const model = String(cfgObj?.embModel || DEFAULT_EMB_MODEL).trim() || DEFAULT_EMB_MODEL;
    const apiKey = String(cfgObj?.embKey || cfgObj?.nanoKey || '').trim();
    const minSim = clamp(Number(cfgObj?.embMinSim) || 0.28, 0.12, 0.85);
    const topK = clamp(Math.round(Number(cfgObj?.embTopK) || 12), 2, 24);
    return { enabled, url, model, apiKey, minSim, topK, ready: !!(enabled && apiKey && url && model) };
}

export async function fetchEmbeddingModelsList(embUrl, apiKey) {
    const base = String(embUrl || DEFAULT_EMB_URL).trim().replace(/\/embeddings\/?$/i, '');
    const listUrl = `${base}/embedding-models`;
    const headers = apiKey ? { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey } : {};
    const res = await fetch(listUrl, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const arr = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
    const ids = arr.map(x => (typeof x === 'string' ? x : (x?.id || x?.model || ''))).filter(Boolean);
    return [...new Set([...EMBEDDING_MODELS, ...ids])];
}

export async function fetchEmbeddingsBatch(texts, { url, model, apiKey, isQuery = false, timeoutMs = 25000 }) {
    if (!Array.isArray(texts) || !texts.length) return [];
    if (!apiKey) throw new Error('Не задан API-ключ для эмбеддингов');
    const cleanUrl = String(url || DEFAULT_EMB_URL).trim();
    const cleanModel = String(model || DEFAULT_EMB_MODEL).trim();
    const isQwen3 = /qwen3-embedding/i.test(cleanModel);
    const inputs = texts.map(t => {
        const s = String(t || '').trim().slice(0, 2400) || '.';
        if (isQuery && isQwen3) {
            return `Instruct: Given a roleplay scene, retrieve relevant past story events, dialogue quotes, promises, secrets, items, and character memories\nQuery: ${s}`;
        }
        return s;
    });

    const body = JSON.stringify({ model: cleanModel, input: inputs.length === 1 ? inputs[0] : inputs });
    const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
    };

    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const res = await fetch(cleanUrl, { method: 'POST', headers, body, signal: ctrl.signal });
            if (!res.ok) {
                const errTxt = await res.text().catch(() => '');
                const err = new Error(`Embeddings API HTTP ${res.status}${errTxt ? `: ${errTxt.slice(0, 140)}` : ''}`);
                err.status=res.status;
                if (attempt === 0 && (res.status === 429 || res.status >= 500)) {
                    lastErr = err;
                    await new Promise(r => setTimeout(r, 900));
                    continue;
                }
                throw err;
            }
            const json = await res.json();
            const rows = Array.isArray(json?.data) ? json.data : [];
            if (!rows.length) throw new Error('Пустой ответ от Embeddings API');
            rows.sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0));
            if (rows.length !== inputs.length || rows.some((r,i) => r.index != null && Number(r.index)!==i)) {
                throw new Error('В ответе нет вектора для каждой записи');
            }
            const result = rows.map(r => quantizeL2(r.embedding));
            if (result.some(v => !v || v.length!==result[0].length)) throw new Error('Получены несовместимые векторы');
            return result;
        } catch (e) {
            clearTimeout(timer);
            lastErr = e;
            if (attempt === 0 && !e?.status && !String(e?.name || '').includes('Abort')) {
                await new Promise(r => setTimeout(r, 700));
                continue;
            }
            throw lastErr;
        } finally { clearTimeout(timer); }
    }
    throw lastErr || new Error('Не удалось получить эмбеддинги');
}

export async function ensureEmbeddingsForEntries(entries, cfgObj, onProgress = null) {
    const ec = resolveEmbConfig(cfgObj);
    if (!ec.ready || !Array.isArray(entries) || !entries.length) {
        return { embedded: 0, skipped: entries?.length || 0, total: entries?.length || 0 };
    }
    await hydrateVectorsForEntries(entries, ec.model);
    const missing = [];
    const seenKeys = new Set();
    for (const e of entries) {
        const key = vectorKeyForEntry(e, ec.model);
        const text = archiveEntryEmbedText(e);
        if (!key || !text || _vecMem.has(key) || seenKeys.has(key)) continue;
        seenKeys.add(key);
        missing.push({ key, text });
    }
    if (!missing.length) return { embedded: 0, skipped: entries.length, total: entries.length };

    const BATCH = 24;
    let done = 0;
    for (let i = 0; i < missing.length; i += BATCH) {
        const chunk = missing.slice(i, i + BATCH);
        const vecs = await fetchEmbeddingsBatch(chunk.map(x => x.text), {
            url: ec.url,
            model: ec.model,
            apiKey: ec.apiKey,
            isQuery: false,
            timeoutMs: 35000,
        });
        const toSave = [];
        for (let j = 0; j < chunk.length; j++) {
            if (vecs[j]) {
                toSave.push({ key: chunk[j].key, model: ec.model, q: vecs[j] });
                done++;
            }
        }
        if (toSave.length) await idbPutMany(toSave);
        if (typeof onProgress === 'function') onProgress(done, missing.length);
    }
    return { embedded: done, skipped: entries.length - missing.length, total: entries.length };
}

export async function getQueryEmbeddingCached(queryText, cfgObj, timeoutMs = 3200) {
    const ec = resolveEmbConfig(cfgObj);
    const q = String(queryText || '').trim();
    if (!ec.ready || q.length < 4) return null;
    const cacheKey = `${ec.url}::${ec.model}::${hashArchiveText(q)}`;
    const hit = _queryVecCache.get(cacheKey);
    if (hit && (Date.now() - hit.at) < 300000) return hit.vec;
    try {
        const vecs = await fetchEmbeddingsBatch([q], {
            url: ec.url,
            model: ec.model,
            apiKey: ec.apiKey,
            isQuery: true,
            timeoutMs,
        });
        const v = vecs[0] || null;
        if (v) {
            if (_queryVecCache.size > 24) {
                const firstK = _queryVecCache.keys().next().value;
                _queryVecCache.delete(firstK);
            }
            _queryVecCache.set(cacheKey, { vec: v, at: Date.now() });
        }
        return v;
    } catch (e) {
        console.warn('[HW] Archive v3 query embedding fallback to BM25:', e?.message || e);
        return null;
    }
}

export function peekCachedQueryVector(queryText, cfgObj) {
    const ec = resolveEmbConfig(cfgObj);
    const q = String(queryText || '').trim();
    if (!ec.ready || q.length < 4) return null;
    const hit = _queryVecCache.get(`${ec.url}::${ec.model}::${hashArchiveText(q)}`);
    return hit && Date.now()-hit.at<300000 ? hit.vec : null;
}

// ---------- Live Quote Extractor & Lexical Tokenization ----------
export function extractLiveQuoteFromTurn(userText, narrText, maxLen = 260) {
    const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const u = clean(userText);
    const n = clean(narrText);
    const picked = [];

    const quotes = [...n.matchAll(/[«"]([^»"\n]{14,160})[»"]/g)].map(m => m[1].trim());
    if (quotes.length) {
        picked.push(`«${quotes[0]}»`);
        if (quotes.length > 1 && (picked[0].length + quotes[1].length) < maxLen - 14) {
            picked.push(`«${quotes[1]}»`);
        }
    }
    if (!picked.length) {
        if (u.length >= 12) picked.push(u.slice(0, 120));
        const sents = n.split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(x => x.length >= 20);
        if (sents.length) picked.push(sents[0].slice(0, 140));
    } else if (u.length >= 10 && picked.join(' ').length < maxLen - 90) {
        picked.unshift(u.slice(0, 80));
    }

    const joined = picked.join(' / ').trim();
    return joined.length > maxLen ? (joined.slice(0, maxLen - 1).replace(/\s+\S*$/, '') + '…') : joined;
}

function tokenizeRuV3(text) {
    const raw = String(text || '').toLowerCase().match(/[a-zа-яё0-9]{3,}/g) || [];
    const out = [];
    for (const w of raw) {
        if (w.length < 3 || RU_STOP_V3.has(w)) continue;
        const stw = ruStem(w);
        if (stw.length >= 2) out.push(stw);
    }
    return out;
}

function buildBm25Index(arc, sub) {
    let cached = _bm25Cache.get(arc);
    if (cached && cached.len === arc.length) return cached;
    const docs = [];
    const df = new Map();
    let totalLen = 0;

    for (let i = 0; i < arc.length; i++) {
        const y = arc[i];
        if (!y || !y.s) { docs.push({ tf: new Map(), len: 0, tagSet: new Set() }); continue; }
        const tf = new Map();
        const addToks = (txt, weight) => {
            for (const tok of tokenizeRuV3(txt)) {
                tf.set(tok, (tf.get(tok) || 0) + weight);
            }
        };
        addToks(sub(y.s), 1.4);
        if (y.q) addToks(sub(y.q), 1.0);
        const tagSet = new Set();
        const cleanTags = sanitizeArchiveTags(y.tags, { who: y.who || [] });
        if (cleanTags.length) {
            for (const tg of cleanTags) {
                for (const tok of tokenizeRuV3(tg)) {
                    tf.set(tok, (tf.get(tok) || 0) + 2.2);
                    tagSet.add(tok);
                }
            }
        }
        if (y.loc) addToks(y.loc, 0.9);
        if (Array.isArray(y.who)) addToks(y.who.join(' '), 1.0);

        let dLen = 0;
        for (const [tok, cnt] of tf.entries()) {
            dLen += cnt;
            df.set(tok, (df.get(tok) || 0) + 1);
        }
        totalLen += dLen;
        docs.push({ tf, len: dLen, tagSet });
    }
    cached = { len: arc.length, docs, df, avgLen: totalLen / Math.max(1, arc.length) };
    _bm25Cache.set(arc, cached);
    return cached;
}

// ---------- Query Builder & Hybrid RRF Retrieval ----------
export function buildSceneArchiveQuery(list, st, { stripNarr, sub }) {
    const core = (list || []).filter(m => m && !m.is_system);
    const lines = [];
    let lastUser = null, lastNarr = null;
    for (let i = core.length - 1; i >= 0; i--) {
        const m = core[i];
        if (!lastUser && m.is_user) lastUser = m;
        else if (!lastNarr && !m.is_user) lastNarr = m;
        if (lastUser && lastNarr) break;
    }
    if (lastUser) {
        const uTxt = sub(stripNarr(lastUser.mes || '')).replace(/\s+/g, ' ').trim();
        if (uTxt) lines.push(`Запрос игрока: ${uTxt.slice(0, 440)}`);
    }
    if (Array.isArray(st?.here) && st.here.length) {
        lines.push(`В сцене: ${[...new Set(st.here.map(shortEntityLabel))].join(', ')}`);
    }
    if (st?.loc) lines.push(`Локация: ${st.loc}`);
    if (lastNarr) {
        const nTxt = sub(stripNarr(lastNarr.mes || '')).replace(/\s+/g, ' ').trim();
        if (nTxt) lines.push(`Контекст сцены: ${nTxt.slice(-340)}`);
    }
    return lines.join('\n').trim();
}

export function isStoryMessageForArchive(m) {
    if (!m || typeof m !== 'object') return false;
    if (m.is_user) return true;
    if (m.extra?.isSmallSys) return false;
    const tp = String(m.extra?.type || '').toLowerCase();
    if (tp === 'system' || tp === 'narrator' || tp === 'comment') return false;
    if (m.is_system && /^(?:system|sillytavern|система)$/i.test(String(m.name || '').trim())) return false;
    return true;
}

const ARCHIVE_ROLE_STOP = new Set([
    'сын', 'дочь', 'отец', 'папа', 'мать', 'мама', 'брат', 'сестра', 'жена', 'муж',
    'старший', 'младший', 'средний', 'старшая', 'младшая', 'выживший', 'выжившая',
    'боец', 'стрелок', 'снайпер', 'медик', 'разведчик', 'спутник', 'спутница',
    'доктор', 'врач', 'капитан', 'сержант', 'лейтенант', 'фермер', 'старик', 'старуха',
    'мужчина', 'женщина', 'парень', 'девушка', 'незнакомец', 'незнакомка',
]);
function archiveNameTokens(raw) {
    return String(raw ?? '')
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[«»"'“”„()\[\]{},.;:!?/\\—–\-]+/g, ' ')
        .split(/\s+/)
        .filter(w => w.length >= 2 && !/^\d+$/.test(w) && !ARCHIVE_ROLE_STOP.has(w));
}
function escArchiveRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function buildGivenTokenRegex(tok) {
    const t = String(tok || '').trim();
    if (t.length < 3) return null;
    // Снимаем 1 конечную гласную у длинных кириллических имён («Мария» → «Мари», «Анна» → «Анн»), чтобы ловить падежи
    const base = (t.length >= 4 && /[ая]$/.test(t)) ? t.slice(0, -1) : t;
    const endRe = t.length >= 4 ? '(?:а|я|у|ю|е|и|ы|о|ой|ей|ом|ем|ам|ям)?' : '(?:а|у|е|ом|ем)?';
    return new RegExp(`(?:^|[^a-zа-яё0-9])${escArchiveRe(base)}${endRe}(?=$|[^a-zа-яё0-9])`, 'i');
}
function buildHereAliasMatcher(hereList, stEnts = null) {
    const entList = Array.isArray(stEnts) ? stEnts : [];
    const entries = (Array.isArray(hereList) ? hereList : [])
        .map(nm => {
            const key = entityKey(nm);
            if (!key || key.length < 2) return null;
            const entObj = entList.find(x => x && (x.n === nm || entityKey(x.n) === key));
            const aliasNames = Array.isArray(entObj?.aliases) ? entObj.aliases.map(a => String(a || '').trim()).filter(Boolean) : [];
            const aliasKeys = new Set(aliasNames.map(a => entityKey(a)).filter(Boolean));
            const tokens = archiveNameTokens(nm);
            const quotedNicks = [...String(nm).matchAll(/[«"“]([^»"”]{2,28})[»"”]/g)]
                .map(m => m[1].toLowerCase().replace(/ё/g, 'е').trim())
                .filter(w => w.length >= 2 && !ARCHIVE_ROLE_STOP.has(w));
            const baseGiven = tokens.length >= 2 ? tokens.slice(0, -1) : tokens;
            const givenTokens = [...new Set([...baseGiven, ...quotedNicks])];
            const textRegexes = givenTokens.map(buildGivenTokenRegex).filter(Boolean);
            return { name: nm, key, label: shortEntityLabel(nm), tokens, givenTokens, textRegexes, aliasNames, aliasKeys };
        })
        .filter(Boolean);
    const byKey = new Map();
    for (const e of entries) {
        byKey.set(e.key, e);
        for (const ak of e.aliasKeys) {
            if (!byKey.has(ak)) byKey.set(ak, e);
        }
    }
    const tokClose = (x, y) => x === y || (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x)));
    const matchOne = (rawWho) => {
        const w = String(rawWho ?? '').trim();
        if (!w) return null;
        const wk = entityKey(w);
        if (wk && byKey.has(wk)) return byKey.get(wk);
        const exactSame = entries.filter(e => sameEntityName(e.name, w));
        if (exactSame.length === 1) return exactSame[0];
        const wToks = archiveNameTokens(w);
        if (!wToks.length) return null;
        const wGiven = wToks.length >= 2 ? wToks.slice(0, -1) : wToks;
        // Рейтинговое сопоставление: совпадение ТОЛЬКО по общей фамилии запрещено!
        const scored = [];
        for (const e of entries) {
            if (!e.tokens.length) continue;
            let primary = 0;
            if (e.tokens[0] === wToks[0]) primary = 40;
            else if (tokClose(e.tokens[0], wToks[0])) primary = 34;
            else if (wGiven.some(wb => wb.length >= 3 && e.givenTokens.some(wa => wa.length >= 3 && tokClose(wa, wb)))) primary = 32;
            else if (e.tokens.length === 1 && wToks.length >= 2 && wGiven.some(wb => tokClose(e.tokens[0], wb))) primary = 30;
            else if (wToks.length === 1 && e.tokens.length >= 2 && e.givenTokens.some(wa => tokClose(wa, wToks[0]))) primary = 30;
            if (primary === 0) continue;
            let shared = 0;
            for (const wt of wToks) {
                if (wt.length < 3) continue;
                if (e.tokens.includes(wt)) shared += 1;
                else if (wt.length >= 4 && e.tokens.some(et => tokClose(et, wt))) shared += 0.8;
            }
            scored.push({ e, sc: primary + Math.round(shared * 12) });
        }
        scored.sort((a, b) => b.sc - a.sc);
        if (scored.length === 1 || (scored.length > 1 && scored[0].sc > scored[1].sc)) return scored[0].e;
        return null;
    };
    const matchInText = (rawText) => {
        if (!entries.length || !rawText) return [];
        const low = String(rawText).toLowerCase().replace(/ё/g, 'е');
        const hits = [];
        for (const e of entries) {
            if (e.textRegexes.some(rx => rx.test(low))) {
                hits.push(e.key);
            }
        }
        return hits;
    };
    return { size: entries.length, matchOne, matchInText };
}

export function hybridRecallV3(arc, list, st, cfgObj, { stripNarr, sub, fullChat = null, queryText = '', queryVec = null, isManualSearch = false, deferBudget = false, focusDate }) {
    if (!Array.isArray(arc) || !arc.length) return [];
    const ec = resolveEmbConfig(cfgObj);
    const core = (list || []).filter(m => m && !m.is_system);
    const fc = Array.isArray(fullChat) && fullChat.length ? fullChat : (Array.isArray(list) ? list : []);
    const fullLen = fc.length;

    // Исключаем последние 16 НЕ скрытых сообщений из автоподгрузки Архива v3,
    // чтобы движок не дублировал сцены, которые и так уже видны рассказчику в текущем чате
    // (и не провоцировал «зацикливание» сюжета с повторным знакомством при возвращении к NPC).
    // Скрытые через /hide (STMemoryBooks) старые сообщения при этом ВСЕГДА участвуют в поиске!
    const keep = Number(cfgObj?.keepMsgs)||0;
    const RECENT_VISIBLE_SKIP = keep>0 && cfgObj?.memory!==false ? Math.min(16,Math.max(6,keep)) : 16;
    const lastVisibleChatIdxs = new Set();
    if (!isManualSearch && fullLen > 0) {
        let foundVis = 0;
        for (let k = fullLen - 1; k >= 0 && foundVis < RECENT_VISIBLE_SKIP; k--) {
            const m = fc[k];
            if (m && !m.is_system) {
                lastVisibleChatIdxs.add(k);
                foundVis++;
            }
        }
    }
    const recentCutoff = isManualSearch ? Infinity : Math.max(0, core.length - RECENT_VISIBLE_SKIP);

    const qStr = String(queryText || '').trim() || buildSceneArchiveQuery(core, st, { stripNarr, sub });
    if (!qStr) return [];
    const qToks = [...new Set(tokenizeRuV3(qStr))];

    const hereMatcher = buildHereAliasMatcher(st?.here, st?.ents);
    const hereKeys = { size: hereMatcher.size };
    const locStem = stem(st?.loc || '');

    const idx = buildBm25Index(arc, sub);
    const N = Math.max(1, arc.length);
    const k1 = 1.4, b = 0.65;
    const qVec = queryVec || peekCachedQueryVector(qStr, cfgObj);

    const focus = new Set(tokenizeRuV3(isManualSearch ? qStr : String(core.at(-1)?.mes || '')));
    const cands = [];
    const target=focusDate===undefined?requestedDay(isManualSearch?qStr:core.at(-1)?.mes||queryText,st?.time):focusDate;
    const today=calendarDay(st?.time);
    const resolve=createArchiveSourceResolver(fc,st);
    for (let i = 0; i < arc.length; i++) {
        const y = arc[i];
        if (!y || !y.s) continue;
        if (!isManualSearch && !activeArchiveEntry(y,fc,st,resolve)) continue;
        const date=calendarDay(y.t);
        if(!isManualSearch&&today!=null&&date!=null&&date>today)continue;
        const dateMatch=target!=null&&date===target;
        if (!isManualSearch && y.src !== 'prev_vol' && y.src !== 'mb') {
            if (Number.isFinite(y.chatIdx)) {
                const pos=resolve(y);
                if (pos===null||(!dateMatch&&lastVisibleChatIdxs.has(pos)))continue;
            } else if (Number.isFinite(y.i)) {
                if (fullLen > 0 && y.i >= fullLen) continue;
                if (!dateMatch && y.i < core.length && y.i >= recentCutoff) continue;
            }
        }

        const doc = idx.docs[i];
        let lexScore = 0;
        let tagHits = 0, focusHits = 0;
        if (doc && doc.len > 0) {
            for (const qt of qToks) {
                const tf = doc.tf.get(qt) || 0;
                if (tf <= 0) continue;
                if (focus.has(qt)) focusHits++;
                const dfVal = idx.df.get(qt) || 1;
                const idf = Math.log(1 + (N - dfVal + 0.5) / (dfVal + 0.5));
                lexScore += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (doc.len / Math.max(1, idx.avgLen)))));
                if (doc.tagSet.has(qt)) tagHits++;
            }
        }

        let vecSim = 0;
        if (qVec) {
            const vKey = vectorKeyForEntry(y, ec.model);
            const eVec = vKey ? _vecMem.get(vKey) : null;
            if (eVec) vecSim = cosineInt16(qVec, eVec);
        }

        const whoKeys = hereMatcher.size > 0 && Array.isArray(y.who)
            ? y.who.map(w => hereMatcher.matchOne(w)?.key).filter(Boolean)
            : [];
        const textKeys = hereMatcher.size > 0 ? hereMatcher.matchInText(y.s) : [];
        const matchedHere = [...new Set([...whoKeys, ...textKeys])];
        const witnessMatch = matchedHere.length > 0;
        const locMatch = locStem.length >= 3 && y.loc && stem(y.loc) === locStem;
        const imp = clamp(Number(y.imp) || 2, 1, 5);
        const isKeyRelationFact = /(?:знаком|встрет|муж|жен[аыеу]|супруг|сын|доч|брат|сестр|семь|отец|мать|обеща|клятв|договор|спас|погиб|убил|ранил|предал)/i.test(y.s || '');
        const effMinSim = isManualSearch ? Math.max(0.22, ec.minSim - 0.12) : Math.min(ec.minSim, 0.30);

        const passesVec = qVec && vecSim >= effMinSim;
        const passesLex = (focusHits>0 && (isManualSearch || N<=6 || lexScore>=0.6)) || lexScore >= (isManualSearch ? 0.6 : 1.45) || (tagHits >= 1 && lexScore >= 0.85);
        const passesWitnessPin = !isManualSearch && witnessMatch && (y.pin || isKeyRelationFact || (imp >= 4 && (lexScore >= 0.45 || vecSim >= effMinSim - 0.06)));
        // Контур Б (память по присутствующим участникам): даже при нейтральной фразе «Привет, как ты?»
        // подбираем значимые прошлые эпизоды с участием или упоминанием NPC из st.here.
        const passesEntityWitness = !isManualSearch && witnessMatch && (imp >= 2 || isKeyRelationFact);

        if (!passesVec && !passesLex && !passesWitnessPin && !dateMatch && !passesEntityWitness) continue;

        const entityOnly = !passesVec && !passesLex && !passesWitnessPin && !dateMatch;
        cands.push({ dateMatch, y, i, lexScore, vecSim, witnessMatch, matchedHere, entityOnly, locMatch, imp, tagHits, focusHits });
    }

    if (!cands.length) return [];

    const byLex = [...cands].filter(c => c.lexScore > 0).sort((a, b2) => b2.lexScore - a.lexScore);
    const byVec = [...cands].filter(c => c.vecSim > 0).sort((a, b2) => b2.vecSim - a.vecSim);
    const lexRank = new Map(byLex.map((c, r) => [c, r + 1]));
    const vecRank = new Map(byVec.map((c, r) => [c, r + 1]));

    for (const c of cands) {
        const lr = lexRank.get(c);
        const vr = vecRank.get(c);
        let score = 0;
        if (!c.entityOnly) {
            if (lr) score += 1.0 / (28 + lr);
            if (vr && c.vecSim >= (isManualSearch ? Math.max(0.24,ec.minSim-0.1) : ec.minSim)) score += 1.85 / (22 + vr);
            score += Math.min(c.focusHits,4)*0.018 + Math.min(c.tagHits,3)*0.007;
            if (c.vecSim >= ec.minSim) score += (c.vecSim - ec.minSim) * 0.22;
            if (c.witnessMatch) score += 0.016;
            if (c.locMatch && c.imp >= 3) score += 0.008;
            if (c.y.pin) score += 0.025;
            else if (c.imp >= 4) score += 0.01;
            c.finalScore = score+(c.dateMatch?0.12:0);
        } else {
            // Контур Б: ранжируем по важности, ключевым связям (семья/знакомство/обещания), закреплению и векторной близости
            const recency = (c.i + 1) / N;
            const keyRelBonus = /(?:знаком|встрет|муж|жен[аыеу]|супруг|сын|доч|брат|сестр|семь|отец|мать|обеща|клятв|договор|спас|погиб|убил|ранил|предал)/i.test(c.y.s || '') ? 0.009 : 0;
            c.finalScore = 0.006 + (c.y.pin ? 0.014 : 0) + keyRelBonus + (c.imp * 0.0025) + (c.vecSim > 0.18 ? c.vecSim * 0.015 : 0) + (c.locMatch ? 0.003 : 0) + recency * 0.003;
        }
    }

    const topicCands = cands.filter(c => !c.entityOnly).sort((a, b2) => b2.finalScore - a.finalScore);
    const entityCands = cands.filter(c => c.entityOnly).sort((a, b2) => b2.finalScore - a.finalScore);

    const maxChars = clamp(Number(cfgObj?.recallMax) || 2600, 400, 10000);
    const topK = isManualSearch ? Math.max(12, ec.topK) : ec.topK;
    const out = [];
    const seenSig = new Set();
    const perEntityCount = new Map();
    let used = 0;

    const tryPush = (c) => {
        const sig = memoryEventKey(c.y);
        if (seenSig.has(sig)) return false;
        const estLen = (c.y.s?.length || 0) + (c.y.q?.length || 0) + 52;
        if (!deferBudget && !isManualSearch && out.length > 0 && (used + estLen) > maxChars) return false;
        seenSig.add(sig);
        for (const hk of c.matchedHere || []) perEntityCount.set(hk, (perEntityCount.get(hk) || 0) + 1);
        out.push({ ...c.y, _sim: c.vecSim, _lex: c.lexScore, _score: c.finalScore, _witnessMatch: c.witnessMatch, _entityRecall: !!c.entityOnly });
        used += estLen;
        return true;
    };

    // Контур А: сначала берём тематические/векторные/календарные совпадения (оставляя до 2 слотов для памяти участников, если она есть)
    const entityReserve = (!isManualSearch && entityCands.length && topK >= 4) ? Math.min(5, hereKeys.size * 2, Math.floor(topK / 2)) : 0;
    const topicLimit = Math.max(1, topK - entityReserve);
    for (const c of topicCands) {
        tryPush(c);
        if (out.length >= topicLimit) break;
    }
    // Контур Б: гарантируем до 2 значимых прошлых эпизодов на каждого присутствующего NPC
    for (const c of entityCands) {
        if (out.length >= topK) break;
        const needsAny = (c.matchedHere || []).some(hk => (perEntityCount.get(hk) || 0) < 2);
        if (!needsAny) continue;
        tryPush(c);
    }
    // Если остались свободные слоты — добираем оставшиеся тематические совпадения
    for (const c of topicCands) {
        if (out.length >= topK) break;
        tryPush(c);
    }

    return isManualSearch ? out : out.sort((a, b2) => (a.t < b2.t ? -1 : a.t > b2.t ? 1 : 0));
}

// ---------- Anti-Metagaming Witness-Aware Prompt Formatter ----------
export function formatArchiveRecallForNarratorV3(items, st, { stamp, sub }) {
    if (!Array.isArray(items) || !items.length) return '';
    const hereList = Array.isArray(st?.here) ? st.here : [];
    const hereMatcher = buildHereAliasMatcher(hereList, st?.ents);

    const sharedLines = [];
    const heroOnlyLines = [];

    for (const x of items) {
        const whoArr = Array.isArray(x.who) ? x.who : [];
        const presentWitnesses = [];
        for (const w of whoArr) {
            const matched = hereMatcher.matchOne(w)?.label;
            if (matched && !presentWitnesses.includes(matched)) presentWitnesses.push(matched);
        }
        const pinMark = x.pin ? ' ★' : '';
        const locPart = x.loc ? ` · ${x.loc}` : '';
        const quotePart = x.q ? ` | Цитата: ${x.q}` : '';
        const dateStr = x.t ? stamp(x.t) : (x.src === 'mb' ? 'Глава' : 'Архив');

        if (presentWitnesses.length > 0) {
            sharedLines.push(`• [${dateStr}${locPart} | Помнят: ${presentWitnesses.join(', ')}]${pinMark} ${x.s}${quotePart}`);
        } else {
            const origWho = whoArr.length ? ` (свидетели тогда: ${[...new Set(whoArr.map(shortEntityLabel))].join(', ')})` : '';
            heroOnlyLines.push(`• [${dateStr}${locPart}]${pinMark} ${x.s}${quotePart}${origWho}`);
        }
    }

    const blocks = [];
    if (sharedLines.length) {
        blocks.push('[АРХИВ ПАМЯТИ v3 — УЖЕ ЗАВЕРШЁННЫЕ события прошлого, которые ПОМНЯТ присутствующие участники сцены. СТРОГИЙ АНТИ-ОТКАТ: это свершившаяся предыстория, а НЕ текущая сцена; запрещено заново разыгрывать знакомство, повторять пройденные переговоры или откатывать сюжет к этим моментам — последние сообщения чата всегда главнее:]\n' + sharedLines.join('\n'));
    }
    if (heroOnlyLines.length) {
        blocks.push('[ЛИЧНЫЕ ВОСПОМИНАНИЯ {{user}} ИЗ АРХИВА v3 — завершённые события прошлого, свидетелями которых присутствующие сейчас NPC НЕ были (строгий анти-метагейминг: помнит только {{user}}, остальные NPC этого НЕ знают; не откатывай к ним сюжет):]\n' + heroOnlyLines.join('\n'));
    }
    return sub('\n' + blocks.join('\n\n'));
}

// ---------- Chat & Memory_Chat Indexing Helpers ----------
export function buildEntriesFromChatHistory(chat, st, existingArc, { stripNarr, sub, hasName, extraNames = [] }) {
    const nameMatcher = buildCharacterNameMatcher(st, extraNames);
    const rawChat = Array.isArray(chat) ? chat : [];
    if (!rawChat.length) return [];
    const excerpt=(text,max)=>text.length<=max ? text : text.slice(0,Math.floor(max*0.55))+' … '+text.slice(-Math.floor(max*0.45));

    const existingChatIdxs = new Set();
    const existingIds = new Set();
    let coreIdx = -1;
    const resolve=createArchiveSourceResolver(rawChat,st);
    for (const a of existingArc || []) {
        if (!activeArchiveEntry(a,rawChat,st,resolve)) continue;
        if (Number.isFinite(a?.chatIdx)&&a.src!=='prev_vol'&&a.src!=='mb')existingChatIdxs.add(resolve(a));
        if (a?.id&&!Number.isInteger(a.chatIdx))existingIds.add(String(a.id));
    }

    const out = [];
    let lastKnownLoc = '';
    let lastUser=null;

    for (let rawIdx = 0; rawIdx < rawChat.length; rawIdx++) {
        const m = rawChat[rawIdx];
        if (m && !m.is_system) coreIdx++;
        if (st?.hwSkippedTurns?.some(([lo,hi])=>rawIdx>=lo && rawIdx<=hi)) continue;
        if (!isStoryMessageForArchive(m)) continue;
        if (m.extra?.hw_state?.loc) lastKnownLoc = m.extra.hw_state.loc;

        if (m.is_user) {
            lastUser={txt:sub(stripNarr(m.mes||'')).trim(),hash:messageHash(m),idx:rawIdx};
            continue;
        }

        const user=lastUser;
        const userTxt=user?.txt||'';
        lastUser=null;

        const id = `arc_c${rawIdx}`;
        if (existingChatIdxs.has(rawIdx) || existingIds.has(id)) continue;

        const narrTxt = sub(stripNarr(m.mes || '')).trim();
        if (!narrTxt) continue;

        const turnBlob = `${userTxt}\n${narrTxt}`;
        const signed=String(m.extra?.hw_src||'');
        const snap=signed.startsWith('v2:')&&signed!=='v2:'+messageHash(m)?null:unpackState(m.extra?.hw_state);
        const stateLogs = Array.isArray(snap?.log) ? snap.log : [];
        const matchedLog=stateLogs.find(x=>x&&Number.isInteger(x.chatIdx)&&resolve(x)===rawIdx)
            || (!m.is_system&&stateLogs.find(x=>x&&!Number.isInteger(x.chatIdx)&&x.i===coreIdx&&x.t===snap?.time));
        // Одно упоминание имени в тексте не подтверждает личного участия.
        const who = Array.isArray(matchedLog?.who) ? matchedLog.who.slice() : [];
        const summary = (matchedLog && matchedLog.s)
            ? String(matchedLog.s).trim()
            : `${userTxt ? `Игрок: ${userTxt.slice(0, 140)}. ` : ''}${excerpt(narrTxt.replace(/\s+/g, ' '),650)}`;

        const liveQ = extractLiveQuoteFromTurn(userTxt, narrTxt, 260);
        // Отсутствие снимка не даёт оснований присваивать дате события дату предыдущего ответа.
        const t=matchedLog?.t||snap?.time||'';
        const loc=matchedLog?.loc||snap?.loc||lastKnownLoc||'';
        const isHidden = !!m.is_system;
        out.push({
            id,
            t,
            i: null,
            chatIdx: rawIdx,
            sourceHash:messageHash(m),
            ...(turnIdOf(m)?{turnId:turnIdOf(m)}:{}),
            ...(user?.hash?{userHash:user.hash,userIdx:user.idx}:{}),
            s:summary,
            q: liveQ,
            who,
            tags: sanitizeArchiveTags(matchedLog?.tags, { who, matcher: nameMatcher }),
            imp: clamp(Number(matchedLog?.imp) || 2, 1, 5),
            pin: !!matchedLog?.pin,
            loc,
            src: isHidden ? 'chat_hid' : 'chat',
            // Временное полное содержимое хода для качественной обработки техмоделью (не сохраняется в .jsonl)
            _rawTurn: `${userTxt ? `ИГРОК: ${userTxt.slice(0, 350)}\n` : ''}СЦЕНА: ${excerpt(narrTxt,1050)}`,
        });
    }
    return out;
}

export function buildEntriesFromMemoryBook(mbEntries, existingArc, st, { hasName, extraNames = [] }) {
    const nameMatcher = buildCharacterNameMatcher(st, extraNames);
    if (!Array.isArray(mbEntries) || !mbEntries.length) return [];
    const existingIds = new Set((existingArc || []).map(x => String(x?.id || '')).filter(Boolean));
    const existingSigs = new Set((existingArc || []).map(x => memoryKey(x?.s)));
    const out = [];

    for (const en of mbEntries) {
        const body = String(en?.body || '').trim();
        if (body.length < 25) continue;
        const id = `arc_mb_${hashArchiveText((en.book||"")+"|"+en.title+"|"+body)}`;
        const summary = `[${en.title}] ${body}`;
        const sig = memoryKey(summary);
        if (existingIds.has(id) || existingSigs.has(sig)) continue;
        existingIds.add(id);
        existingSigs.add(sig);

        const who = [];
        const tags = sanitizeArchiveTags(en.keys, { who, matcher: nameMatcher });
        out.push({
            id,
            t: '',
            i: null,
            s: summary,
            q: '',
            who,
            tags,
            imp: 4,
            pin: false,
            loc: '',
            src: 'mb', book:en.book||'', bookUid:en.uid,
        });
    }
    return out;
}

export async function enrichArchiveEntriesWithTechAI(entries, { callTech, parsePatch, sub, st = null, extraNames = [], onProgress, onBatchDone }) {
    if (!Array.isArray(entries) || !entries.length) return 0;
    const nameMatcher = buildCharacterNameMatcher(st, extraNames);
    const BATCH = 10;
    let enriched = 0;
    const sys = 'Ты — индексатор семантического архива текстовой RPG. Для каждой записи сожми суть в 1–2 чётких фактических предложения (кто, что сделал, о чём договорились, какие предметы/силы/тайны затронуты), подбери 4–6 смысловых концепт-тегов в начальной форме и оцени важность 1..5.\n'
        + 'КРИТИЧНОЕ ПРАВИЛО ДЛЯ "tags": включай ТОЛЬКО темы, предметы, способности, заклинания, локации, тайны, отношения и действия (например: ["клятва","подвал","кинжал","допрос","закладка","лечение"]). СТРОГО ЗАПРЕЩЕНО писать в "tags" имена персонажей, NPC, спутников и героя (участники уже хранятся отдельно в поле who и размывают векторный поиск!).\n'
        + 'Верни строго ОДИН JSON-объект: {"items":[{"id":"...","s":"чёткий факт","tags":["тег1","тег2","тег3","тег4"],"imp":3}]}. Никакого текста кроме JSON.';

    for (let i = 0; i < entries.length; i += BATCH) {
        const chunk = entries.slice(i, i + BATCH);
        const usr = chunk.map(e => `ID: ${e.id} | Время: ${e.t || '—'} | Локация: ${e.loc || '—'} | Участники: ${(e.who || []).join(', ') || '—'}\n${e._rawTurn ? e._rawTurn : (`Текст: ${e.s}${e.q ? `\nЦитата: ${e.q}` : ''}`)}`).join('\n\n---\n\n');
        try {
            const raw = await callTech(sys, sub(usr), 2600, 0.15);
            const p = parsePatch(raw);
            if (Array.isArray(p?.items)) {
                for (const it of p.items) {
                    const hit = chunk.find(x => x.id === it?.id);
                    if (!hit) continue;
                    if (typeof it.s === 'string' && it.s.trim().length >= 12) hit.s = it.s.trim().slice(0, 500);
                    if (Array.isArray(it.tags)) hit.tags = sanitizeArchiveTags(it.tags, { who: hit.who || [], matcher: nameMatcher });
                    if (Number.isFinite(Number(it.imp))) hit.imp = clamp(Number(it.imp), 1, 5);
                    enriched++;
                }
            }
        } catch (e) {
            console.warn('[HW] Archive v3 AI enrich batch failed:', e?.message || e);
        }
        if (typeof onBatchDone === 'function') await onBatchDone(chunk);
        if (typeof onProgress === 'function') onProgress(Math.min(i + BATCH, entries.length), entries.length);
    }
    return enriched;
}

// ---------- Безопасное обновление старых записей (дедупликация ТОЛЬКО дублей v2 + восстановление свидетелей/цитат и дообогащение уникальных) ----------
export function upgradeLegacyArchiveEntries(arc, chat, st, { stripNarr, sub, hasName, extraNames = [] }) {
    if (!Array.isArray(arc) || !arc.length) {
        return { nextArc: [], removedDups: 0, restoredMeta: 0, needAiEnrich: [], modifiedEntries: [] };
    }
    const nameMatcher = buildCharacterNameMatcher(st, extraNames);
    const npcs = (st?.ents || []).filter(e => e && !e.p && (e.g === 'Characters' || e.g === 'Спутники и творения'));
    arc = arc.map(e => e && ({...e, who: Array.isArray(e.who) ? [...e.who] : []}));
    const chatTurns = new Map();
    const rawChat = Array.isArray(chat) ? chat : [];
    let lastUser = '';
    for (let rawIdx = 0; rawIdx < rawChat.length; rawIdx++) {
        const m = rawChat[rawIdx];
        if (!isStoryMessageForArchive(m)) continue;
        if (m.is_user) { lastUser = sub(stripNarr(m.mes || '')).trim(); continue; }
        const narr = sub(stripNarr(m.mes || '')).trim();
        const uTxt = lastUser;
        lastUser = '';
        if (narr.length < 30) continue;
        chatTurns.set(rawIdx,{
            rawIdx,
            t: m.extra?.hw_state?.time || '',
            loc: m.extra?.hw_state?.loc || '',
            here: Array.isArray(m.extra?.hw_state?.here) ? m.extra.hw_state.here.slice(0, 8) : [],
            uTxt,
            narr,

        });
    }

    const isRichV3 = (e) => !!(e && ((e.q && String(e.q).trim().length >= 10) || (Array.isArray(e.tags) && e.tags.length > 0)));

    const richEntries = arc.filter(isRichV3);
    const richMeta = new Map();
    const eventSig=e=>memoryEventKey(e,{source:false});
    const resolve=createArchiveSourceResolver(rawChat,st);
    for (const e of richEntries) {
        const key=eventSig(e);
        if (!richMeta.has(key)) richMeta.set(key,[]);
        richMeta.get(key).push({e});
    }
    const dropSet = new Set();
    const modifiedSet = new Set();
    let removedDups = 0;

    for (const entry of arc) {
        if (!entry || isRichV3(entry)) continue;

        let dupOf = null;
        for (const rm of richMeta.get(eventSig(entry))||[]) {
            if (entry.src==='mb' || entry.src==='prev_vol' || rm.e.src==='prev_vol' || rm.e.src==='mb') continue;
            if (!(entry.turnId&&entry.turnId===rm.e.turnId) && !(Number.isInteger(entry.chatIdx)&&entry.chatIdx===rm.e.chatIdx) && !(entry.id&&entry.id===rm.e.id))continue;
            if (Number.isInteger(entry.chatIdx) && Number.isInteger(rm.e.chatIdx) && entry.chatIdx!==rm.e.chatIdx) continue;
            if (entry.sourceHash && rm.e.sourceHash && entry.sourceHash!==rm.e.sourceHash) continue;
            if (entry.userHash && rm.e.userHash && entry.userHash!==rm.e.userHash) continue;
            if (entry.turnId && rm.e.turnId && entry.turnId!==rm.e.turnId) continue;
            if (entry.sourceHash&&!activeArchiveEntry(entry,rawChat,st,resolve))continue;
            if (rm.e.sourceHash&&!activeArchiveEntry(rm.e,rawChat,st,resolve))continue;
            dupOf = rm.e;
            break;
        }
        if (dupOf) {
            if (entry.pin && !dupOf.pin) { dupOf.pin = true; modifiedSet.add(dupOf); }
            if ((Number(entry.imp) || 2) > (Number(dupOf.imp) || 2)) { dupOf.imp = Number(entry.imp); modifiedSet.add(dupOf); }
            dropSet.add(entry);
            removedDups++;
        }
    }

    const nextArc = arc.filter(e => e && !dropSet.has(e));
    let restoredMeta = 0;
    const needAiEnrich = [];

    for (const entry of nextArc) {
        let changed = false;

        if (Array.isArray(entry.who) && entry.who.length) {
            const normWho = [];
            const seenK = new Set();
            for (const w of entry.who) {
                const canon = npcs.find(n => sameEntityName(n.n, w))?.n || w;
                const k = entityKey(canon);
                if (k && !seenK.has(k)) { seenK.add(k); normWho.push(canon); }
            }
            if (normWho.length !== entry.who.length || normWho.some((w, wi) => w !== entry.who[wi])) {
                entry.who = normWho;
                changed = true;
            }
        }

        const needsQuote = !String(entry.q || '').trim();
        if (needsQuote && Number.isInteger(entry.chatIdx) && activeArchiveEntry(entry,rawChat,st,resolve)) {
            const turn = chatTurns.get(resolve(entry));
            if (turn) {
                const quote = extractLiveQuoteFromTurn(turn.uTxt,turn.narr,260);
                if (quote) { entry.q=quote; changed=true; }
                if (!entry.loc && turn.loc) { entry.loc=turn.loc; changed=true; }
            }
        }

        if (Array.isArray(entry.tags) && entry.tags.length) {
            const cleanT = sanitizeArchiveTags(entry.tags, { who: entry.who || [], matcher: nameMatcher });
            if (cleanT.length !== entry.tags.length || cleanT.some((t, ti) => t !== entry.tags[ti])) {
                entry.tags = cleanT;
                changed = true;
            }
        }

        if (changed) {
            restoredMeta++;
            modifiedSet.add(entry);
        }
        if (!Array.isArray(entry.tags) || !entry.tags.length) {
            needAiEnrich.push(entry);
        }
    }

    return { nextArc, removedDups, restoredMeta, needAiEnrich, modifiedEntries: [...modifiedSet] };
}
