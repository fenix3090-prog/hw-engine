import {recordLabel,calendarDay,requestedDay,shortWhen} from './chronology.js';
// HW Engine v20.5 — Многослойная память для длинных кампаний (1000+ ходов):
// личная память NPC со свидетелями, несгораемые якоря, дневные дайджесты без двойного сжатия, Канон мира, Recall v2 и gzip-архив.
import { esc, firstWord, shortEntityLabel, stem, clamp, estimateTokens } from './utils.js';
import { memoryKey, memoryEventKey, relevantRows, sceneScorer } from './memory-context.js';
import { compressJsonObj, decompressJsonObj } from './compression.js';
import { sceneMemoryQuery, sameSceneLocation } from './entity-memory.js';

export function ensureMemoryV2(st) {
    if (!st || typeof st !== 'object') return st;
    st.log = Array.isArray(st.log) ? st.log : [];
    st.sum = Array.isArray(st.sum) ? st.sum : [];
    st.days = Array.isArray(st.days) ? st.days : [];
    st.anchors = Array.isArray(st.anchors) ? st.anchors : [];
    st.lore = Array.isArray(st.lore) ? st.lore : [];
    return st;
}

export function addNpcFact(ent, factText) {
    if (!ent) return false;
    const txt = String(factText || '').trim();
    if (!txt) return false;
    ent.knows = Array.isArray(ent.knows) ? ent.knows : [];
    const key = memoryKey(txt);
    if (ent.knows.some(f => memoryKey(f) === key)) return false;
    ent.knows.push(txt);
    // Подтверждённые знания храним до явной правки. Лимит применяем только к промпту.
    return true;
}

const sourceProps=e=>Number.isInteger(e?.chatIdx)&&e.chatIdx>=0 ? {
    chatIdx:e.chatIdx,
    ...(e.sourceHash?{sourceHash:String(e.sourceHash)}:{}),
    ...(e.userHash?{userHash:String(e.userHash)}:{}),
    ...(e.userHash&&Number.isInteger(e.userIdx)&&e.userIdx>=0?{userIdx:e.userIdx}:{}),
    ...(e.turnId?{turnId:String(e.turnId)}:{})
} : {};
const audience=e=>Array.isArray(e?.who)?[...new Set(e.who.filter(n=>typeof n==='string'&&n.trim()))]:[];
export function addNpcMemory(ent, entry) {
    if (!ent || !entry?.s) return;
    ent.mem = Array.isArray(ent.mem) ? ent.mem : [];
    const txt = String(entry.s).trim();
    if (!txt) return;
    const row={...sourceProps(entry),t:String(entry.t||''),s:txt,loc:String(entry.loc||''),who:audience(entry),
        imp:clamp(Number(entry.imp)||3,1,5),pin:!!entry.pin};
    const key=memoryEventKey(row),same=ent.mem.find(m=>memoryEventKey(m)===key);
    if(same){
        same.pin ||= row.pin;
        same.imp=Math.max(Number(same.imp)||1,row.imp);
        Object.assign(same,sourceProps(row));
        return;
    }
    ent.mem.push(row);
    if (ent.mem.length > 80) {
        const pinned = ent.mem.filter(m => m.pin || m.imp >= 5);
        const rest = ent.mem.filter(m => !m.pin && m.imp < 5).sort((a, b) => (b.imp - a.imp) || (a.t < b.t ? 1 : -1)).slice(0, Math.max(12, 80 - pinned.length));
        ent.mem = [...pinned, ...rest].sort((a, b) => (a.t < b.t ? -1 : 1));
    }
}

export function addAnchor(st, entry) {
    ensureMemoryV2(st);
    const txt = String(entry?.s || '').trim();
    if (!txt) return;
    const row={...sourceProps(entry),t:String(entry.t||st.time||''),s:txt,who:audience(entry),loc:String(entry.loc||''),
        ...(entry.id?{sourceId:entry.id}:{})};
    const key=memoryEventKey(row),same=st.anchors.find(a=>memoryEventKey(a)===key);
    if(same){Object.assign(same,sourceProps(row));return;}
    st.anchors.push(row);
}

export function addLoreFact(st, factObj) {
    ensureMemoryV2(st);
    const title = String(factObj?.title || factObj?.k || '').trim().slice(0, 80);
    const text = String(factObj?.text || factObj?.v || (typeof factObj === 'string' ? factObj : '')).trim();
    if (!text) return;
    const keys = Array.isArray(factObj?.keys)
        ? factObj.keys.map(x => String(x || '').trim()).filter(Boolean).slice(0, 8)
        : (title ? [title, firstWord(title)] : []);
    const exist = st.lore.find(x => title ? memoryKey(x.title) === memoryKey(title) : memoryKey(x.text) === memoryKey(text));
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

}

export function ingestLogEntryV2(st, p, opt, { findEnt, cardForPatch = null }) {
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
    if (Array.isArray(p?.log_who)) whoRaw = p.log_who;
    if (Number.isFinite(Number(p?.log_imp))) imp = clamp(Number(p.log_imp), 1, 5);
    if (p?.log_pin) pin = true;

    const witnesses = [];
    const live=!!opt?.sourceHash&&Number.isInteger(opt?.chatIdx)&&opt.chatIdx>=0;
    const present=new Set([...(Array.isArray(st.here)?st.here:[]),...(Array.isArray(opt?.previousHere)?opt.previousHere:[])].map(memoryKey));
    const npc = e => e && !e.p && ['Characters', 'Спутники и творения'].includes(e.g);
    const isUnconsciousNpc = (e) => {
        if (!e?.a) return false;
        const stBlob = `${e.a['Состояние и место'] || ''} ${e.a['Здоровье и раны'] || ''} ${e.a['Здоровье'] || ''}`.toLowerCase();
        return /(?:без\s+сознан|в\s+отключк|м[её]ртв|погиб|убит|глубоко\s+спит|крепко\s+спит|в\s+коме)/i.test(stBlob);
    };
    const resolve = name => {
        if (typeof name !== 'string' || !name.trim()) return null;
        const e = (typeof cardForPatch === 'function' ? cardForPatch(st, name, 'Characters') : null) || findEnt(st, name);
        if (!npc(e)) return null;
        const key = memoryKey(name);
        if (memoryKey(e.n) === key) return e;
        const matches = (st.ents || []).filter(x => npc(x) && memoryKey(firstWord(x.n)) === memoryKey(firstWord(name)));
        return matches.length > 1 ? null : e;
    };
    for (const rawNm of whoRaw) {
        const e = resolve(rawNm);
        if (e && !isUnconsciousNpc(e) && !witnesses.includes(e.n)) witnesses.push(e.n);
    }
    // Все физически присутствующие в сцене (st.here) NPC в сознании автоматически считаются свидетелями хода,
    // если в тексте итога нет явной пометки о тайном действии/мыслях наедине.
    const isPrivateOnly = /(?:про\s+себя|в\s+тайне\s+от|тайком\s+от|наедине\s+с\s+собой|мысленно|пока\s+никто\s+не\s+видит)/i.test(lgText);
    if (lgText && !isPrivateOnly && Array.isArray(st.here)) {
        for (const hName of st.here) {
            const e = (st.ents || []).find(x => npc(x) && x.n === hName);
            if (e && !isUnconsciousNpc(e) && !witnesses.includes(e.n)) {
                witnesses.push(e.n);
            }
        }
    }

    const rawTags = Array.isArray(p?.log_tags) ? p.log_tags : (Array.isArray(p?.log?.tags) ? p.log.tags : []);
    const tags = [...new Set(rawTags.map(x => String(x || '').trim().toLowerCase()).filter(x => x.length >= 2))].slice(0, 8);
    let createdEntry = null;
    if (lgText && opt?.logIdx !== undefined) {
        const entry = {
            id: Number.isInteger(opt.chatIdx) ? `arc_c${opt.chatIdx}` : `arc_m${opt.logIdx}`,
            chatIdx: Number.isInteger(opt.chatIdx) ? opt.chatIdx : null,
            ...sourceProps(opt),

            t: st.time,
            s: lgText,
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
            const ent = resolve(who);
            if(ent&&!ent.p&&(!live||witnesses.includes(ent.n)))addNpcFact(ent,fact);
        }
    }
    if (Array.isArray(p?.lore_add)) {
        for (const lf of p.lore_add) addLoreFact(st, lf);
    }
    return createdEntry;
}

export function npcMemoryPromptForNarrator(st,fullEnts,{stamp,sub,query='',level=0,recent=[],active=()=>true,acceptFact=()=>true,learnedAt,focusDate}) {
    const score=sceneScorer(query),localScore=sceneScorer(sceneMemoryQuery(st,query));
    const blocks=[],present=new Set((Array.isArray(st?.here)?st.here:[]).map(memoryKey));
    const target=focusDate===undefined?requestedDay(query,st.time):focusDate;
    const today=calendarDay(st.time);
    for(const e of fullEnts||[]){
        const actor=memoryKey(e.n);
        if(e.p||!['Characters','Спутники и творения'].includes(e.g)||!present.has(actor))continue;
        const represented=new Set(recent.filter(a=>a.who?.some(n=>memoryKey(n)===actor)).map(a=>memoryEventKey(a)));
        const pool=(Array.isArray(e.mem)?e.mem:[]).filter(m=>m?.s&&active(m)
            &&(today==null||calendarDay(m.t)==null||calendarDay(m.t)<=today)
            &&(!m.who?.length||m.who.some(n=>memoryKey(n)===actor))&&!represented.has(memoryEventKey(m)));
        const known=(Array.isArray(e.knows)?e.knows:[]).filter(x=>x&&acceptFact(e,x));
        const factLimit=[12,9,6,4][level]??4,memLimit=[6,5,4,3][level]??3;
        const weight=(m,rank)=>((target!=null&&calendarDay(m.t)===target)?20:0)+(m.pin?10:0)+(Number(m.imp)||2)
            +rank(m.s+' '+(m.loc||''))*2;
        const renderFact=f=>{
            const t=learnedAt?.(e,f);
            return '✓ '+(calendarDay(t)!=null?'[узнал(а) '+shortWhen(st.time,t,f)+'] ':'')+f;
        };
        const renderMem=m=>'['+recordLabel(st.time,m.t,stamp,m.s)+'] '+m.s;
        const old=[...relevantRows(known,factLimit,score,3).map(renderFact),
            ...relevantRows(pool,memLimit,m=>weight(m,score),1).map(renderMem)];
        const next=[...relevantRows(known,factLimit,localScore,3).map(renderFact),
            ...relevantRows(pool,memLimit,m=>weight(m,localScore)+(sameSceneLocation(m.loc,st.loc)?8:0),1).map(renderMem)];
        // Не увеличиваем бюджет личной памяти даже если подходящие строки длиннее.
        const cap=estimateTokens(sub(old.join(' | ')));
        let lines=next;
        if(estimateTokens(sub(next.join(' | ')))>cap){
            const chosen=[];
            for(const line of [...next.filter(x=>!old.includes(x)),...next,...old]){
                if(chosen.includes(line)||estimateTokens(sub([...chosen,line].join(' | ')))>cap)continue;
                chosen.push(line);
            }
            lines=[...new Set([...next,...old])].filter(x=>chosen.includes(x));
        }
        if(lines.length)blocks.push('• '+e.n+' — '+lines.join(' | '));
    }
    return blocks.length?sub('[ЛИЧНАЯ ПАМЯТЬ NPC. Каждый помнит свои эпизоды и подтверждённые факты ✓. Не разыгрывай их заново и не передавай другим.]\n'+blocks.join('\n')):'';
}

export function lorePromptForNarrator(st, sceneText, { sub, limit = 12 }) {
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
        + matched.sort((a,b) => Number(!!b.always)-Number(!!a.always)).slice(0, limit).map(f => `• ${f.title}: ${f.text}`).join('\n'));
}

export function anchorsPromptForNarrator(st, { stamp, sub, query='', limit=15, active = ()=>true, focusDate=requestedDay(query,st.time) }) {
    const anc = Array.isArray(st?.anchors) ? st.anchors.filter(active) : [];
    if (!anc.length) return '';
    const score = sceneScorer(query);
    const here = new Set((st.here || []).map(memoryKey));
    const rows = relevantRows(anc, limit, a=>(focusDate!=null&&calendarDay(a.t)===focusDate?20:0)+score(a.s)*2+(a.who?.some(n=>here.has(memoryKey(n)))?3:0));
    return sub('[НЕСГОРАЕМЫЕ ЯКОРЯ ИСТОРИИ — ключевые клятвы, переломы и факты, которые помнят их участники]\n'
        + rows.map(a => `★ ${recordLabel(st.time,a.t,stamp,a.s)}${a.who?.length ? ` (${a.who.map(shortEntityLabel).join(', ')})` : ''}: ${a.s}`).join('\n'));
}

export function dayDigestsPrompt(st, { sub }) {
    const days = Array.isArray(st?.days) ? st.days : [];
    if (!days.length) return '';
    return sub('\nИтоги прожитых дней:\n' + days.map(d => `📅 День ${d.day} (${d.date || ''}): ${d.s}`).join('\n'));
}

const _arcMemCache = new WeakMap();
const _arcIdxCache = new WeakMap();
const _writes = new WeakMap();
const source = md => md.hw_arc_gz || md.hw_arc;
const valid = a => Array.isArray(a) && a.every(e => e && typeof e === 'object' && typeof e.s === 'string');

function serialized(md, job) {
    const next = (_writes.get(md) || Promise.resolve()).then(job,job);
    _writes.set(md, next);
    const clear = () => { if (_writes.get(md) === next) _writes.delete(md); };
    next.then(clear,clear);
    return next;
}

export async function hydrateArchiveAsync(md) {
    if (!md) return [];
    const key = source(md);
    const hit = _arcMemCache.get(md);
    if (hit && hit.key === key) return hit.arc;
    const arc = md.hw_arc_gz ? await decompressJsonObj(md.hw_arc_gz) : (md.hw_arc ?? []);
    if (source(md) !== key) return hydrateArchiveAsync(md);
    if (!valid(arc)) throw new Error('Архив не прочитан. Исходные данные сохранены. Проверьте копию чата и поддержку gzip.');
    const ready = _arcMemCache.get(md);
    if (ready && ready.key === key) return ready.arc;
    _arcMemCache.set(md, {key, arc});
    return arc;
}

export function getArchiveSync(md) {
    if (!md) return [];
    const hit = _arcMemCache.get(md);
    if (hit && hit.key === source(md)) return hit.arc;
    return !md.hw_arc_gz && Array.isArray(md.hw_arc) ? md.hw_arc : [];
}

async function commit(md, next, key, guard) {
    if (!valid(next)) throw new Error('Некорректная запись архива');
    const gz = await compressJsonObj(next);
    if (guard && !guard()) return false;
    if (source(md) !== key) throw new Error('Архив изменился во время записи. Повторите операцию.');
    if (gz) { md.hw_arc_gz = gz; delete md.hw_arc; }
    else { md.hw_arc = next; delete md.hw_arc_gz; }
    _arcMemCache.set(md, {key:source(md), arc:next});
    return true;
}

// i — номер среди видимых сообщений. После /hide он меняется, в отличие от chatIdx.
// У дневной сводки не должно быть возможности перезаписать живую цитату.
export async function archiveAddV2(md, entries, opt = {}) {
    const list = (entries || []).filter(x => x && String(x.s || '').trim());
    if (!list.length || !md) return [];
    return serialized(md, async () => {
        if (opt.guard && !opt.guard()) return [];
        const current = await hydrateArchiveAsync(md);
        const key = source(md);
        let arc = current.slice();
        if (opt.truncateFromMinIdx) {
            const nums = list.map(x=>x.i).filter(Number.isFinite);
            if (nums.length) {
                const lo = Math.min(...nums);
                arc = arc.filter(y => !Number.isFinite(y.i) || y.i < lo);
            }
        }
        const byId=new Map(),bySource=new Map(),byIndex=new Map(),byEvent=new Map();
        const keyOf=e=>JSON.stringify([e.turnId||e.chatIdx,e.sourceHash||'',e.userHash||'']);
        const indexKey=e=>JSON.stringify([e.chatIdx,e.sourceHash||'',e.userHash||'']);
        function index(e,i){
            if(e.id)byId.set(e.id,i);
            if(Number.isInteger(e.chatIdx)){bySource.set(keyOf(e),i);byIndex.set(indexKey(e),i);}
            else byEvent.set(memoryEventKey(e),i);
        }
        arc.forEach(index);
        const added=[];
        for(const x of list){
            const raw=Number.isInteger(x.chatIdx)&&x.chatIdx>=0?x.chatIdx:null;
            const rec={
                id:String(x.id||(raw!==null?'arc_c'+raw:'arc_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10))),
                t:String(x.t||''),i:Number.isFinite(x.i)?x.i:null,chatIdx:raw,s:String(x.s).trim(),
                q:String(x.q||'').trim(),who:audience(x),tags:Array.isArray(x.tags)?[...new Set(x.tags.map(memoryKey).filter(Boolean))].slice(0,8):[],
                imp:clamp(Number(x.imp)||2,1,5),pin:!!x.pin,loc:String(x.loc||''),src:String(x.src||'turn'),
                ...(x.origin?{origin:String(x.origin)}:{}),...sourceProps(x),
            };
            const sameId=byId.get(rec.id);
            let at=raw===null?byEvent.get(memoryEventKey(rec)):bySource.get(keyOf(rec));
            if(at===undefined&&raw!==null&&rec.sourceHash){
                const candidate=byIndex.get(indexKey(rec));
                if(candidate!==undefined&&(!rec.turnId||!arc[candidate].turnId))at=candidate;
            }
            // Если запись пришла из старого формата только с индексом, не даём ей
            // затереть новую подтверждённую запись или добавить знания другой ветки.
            if(at!==undefined&&raw!==null&&!rec.sourceHash&&memoryEventKey(arc[at])!==memoryEventKey(rec))at=undefined;
            if(at===undefined&&sameId!==undefined&&memoryEventKey(arc[sameId])===memoryEventKey(rec))at=sameId;
            if(at===undefined){
                const base=rec.id;
                for(let n=1;byId.has(rec.id);n++)rec.id=base+'_'+n.toString(36);
                at=arc.length;
                arc.push(rec);
            }else{
                const prev=arc[at];
                if(opt.consolidating&&Number.isInteger(prev.chatIdx))continue;
                arc[at]={...prev,...rec,id:prev.id||rec.id,i:rec.i??prev.i??null,
                    q:rec.q||prev.q||'',loc:rec.loc||prev.loc||'',
                    who:Array.isArray(x.who)?rec.who:prev.who||[],
                    tags:[...new Set([...rec.tags,...(prev.tags||[])])].slice(0,8),pin:!!(prev.pin||rec.pin),
                    imp:Math.max(Number(prev.imp)||2,rec.imp)};
                byId.delete(prev.id);
                if(!Number.isInteger(prev.chatIdx))byEvent.delete(memoryEventKey(prev));
                else{if(bySource.get(keyOf(prev))===at)bySource.delete(keyOf(prev));
                    if(byIndex.get(indexKey(prev))===at)byIndex.delete(indexKey(prev));}
            }
            index(arc[at],at);
            added.push(arc[at]);
        }
        if (!added.length && arc.length===current.length) return [];
        return await commit(md,arc,key,opt.guard) ? added : [];
    });
}

// Для длительных операций передаём снимок, на котором основана правка.
export async function archiveSaveAllV2(md, arcArr, expected = undefined, guard = null) {
    if (!md || !Array.isArray(arcArr)) throw new Error('Некорректный архив');
    const before=source(md);
    const next = arcArr.map(({_rawTurn, _score, _sim, _lex, _witnessMatch, ...e})=>e);
    return serialized(md, async () => {
        const original = await hydrateArchiveAsync(md);
        if (expected===undefined ? source(md)!==before : original!==expected) throw new Error('Архив уже изменён. Откройте его заново и повторите правку.');
        return commit(md,next,source(md),guard);
    });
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

export async function consolidateByDaysV2(st, { callTech, cleanText, sub, stamp, dayNo, logMax, logPack, sumMax, sumPack, SUM_SYS, validTime, maxTokens = 3200, minOldLogs = 4 }) {
    const arc = [];
    // Все запросы выполняются на черновике. При ошибке второго дня первый не пропадает.
    const dest = st;
    st = ensureMemoryV2({...dest});
    st.log=st.log.slice();
    st.sum=st.sum.slice();
    st.days=st.days.map(d=>({...d}));
    const curDay = dayNo(st.time);
    const packTok = clamp(Number(maxTokens) || 3200, 2400, 6000);
    const pack = async (text, title) => cleanText(await callTech(SUM_SYS, sub(`${title}\n${text}\n\nСожми строго по фактам: события, сдвиги отношений, полученные вещи/силы, обещания и незакрытые хвосты.`), packTok, 0.2, '', { task: 'Сводка хроники', minOutput: 1200 }));

    const dated=validTime||((t)=>t!=null&&String(t).trim()!=='');
    const oldDayLogs = (st.log || []).filter(x => dated(x.t)&&dayNo(x.t) < curDay);
    if (oldDayLogs.length >= Math.max(1, Number(minOldLogs) || 4)) {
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
                if (exist) exist.s = exist.s + ' ' + txt;
                else st.days.push({ day: dNum, date: dateStr, s: txt });
                arc.push(...entries);
                const dropSet = new Set(entries);
                st.log = st.log.filter(x => !dropSet.has(x));
            }
        }
        st.days.sort((a, b) => a.day - b.day);
    }

    const datedLog=st.log.filter(x=>dated(x.t));
    if (datedLog.length > Math.max(6, Number(logMax) || 36)) {
        const n = clamp(Number(logPack) || 24, 2, datedLog.length - 1);
        const part = datedLog.slice(0, n);
        const meaningful = part.filter(x => (x.imp ?? 2) >= 2 || x.pin);
        const src = meaningful.length ? meaningful : part;
        const txt = await pack(src.map(x => `${stamp(x.t)} — ${x.s}`).join('\n'), 'Записи хроники периода:');
        if (txt.length > 30) {
            st.sum.push({ a: part[0].t, b: part[part.length - 1].t, s: txt.slice(0, 1800) });
            arc.push(...part);
            const packed=new Set(part);
            st.log = st.log.filter(x=>!packed.has(x));
        }
    }
    const datedSum=st.sum.filter(x=>dated(x.a)&&dated(x.b));
    if (datedSum.length > Math.max(4, Number(sumMax) || 12)) {
        const n = clamp(Number(sumPack) || 5, 2, datedSum.length - 1);
        const part = datedSum.slice(0, n);
        const txt = await pack(part.map(x => `${stamp(x.a)} — ${stamp(x.b)}: ${x.s}`).join('\n'), 'Сводки периодов:');
        if (txt.length > 30) {
            const packed=new Set(part);
            st.sum = [{ a: part[0].a, b: part[part.length - 1].b, s: txt.slice(0, 2400) }].concat(st.sum.filter(x=>!packed.has(x)));
        }
    }
    Object.assign(dest, {days:st.days, log:st.log, sum:st.sum});
    return arc;
}

export function renderNpcMemStripHtml(ent, { stamp, sub }) {
    const facts = Array.isArray(ent?.knows) ? ent.knows : [];
    const list = Array.isArray(ent?.mem) ? ent.mem : [];
    const factRows = facts.map((f, idx) =>
        `<div class='hw-nmem-row pin'>`
        + `<span class='hw-nmem-t'>✓ Факт</span>`
        + `<span class='hw-nmem-s'>${esc(sub(f))}</span>`
        + `<button type='button' class='hw-nmem-btn' data-act='nfact-edit' data-fi='${idx}' title='Изменить факт'>✎</button>`
        + `<button type='button' class='hw-nmem-btn' data-act='nfact-del' data-fi='${idx}' title='Удалить факт'>×</button>`
        + `</div>`
    ).join('');
    const rows = list.slice().reverse().map((m, revIdx) => {
        const realIdx = list.length - 1 - revIdx;
        return `<div class='hw-nmem-row${m.pin ? ' pin' : ''}'>`
            + `<span class='hw-nmem-t'>${esc(stamp(m.t))}</span>`
            + `<span class='hw-nmem-s'>${esc(sub(m.s))}</span>`
            + `<button type='button' class='hw-nmem-btn${m.pin ? ' on' : ''}' data-act='nmem-pin' data-mi='${realIdx}' title='Закрепить / открепить воспоминание'>★</button>`
            + `<button type='button' class='hw-nmem-btn' data-act='nmem-edit' data-mi='${realIdx}' title='Изменить воспоминание'>✎</button>`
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
