import {verifySheets} from './person-ledger.js';
import {bookMetaKey,mainBook} from './book-progress.js';
import {capturePlaces,verifyPlaces,keepPlaceTags,mergePlaceCatalog} from './place-effects.js';
import {calendarDay,sceneIndex,sceneTime} from './chronology.js';
// HW Engine v20.6 — Перенос мира в «Том 2» (с метаданными SillyTavern/расширений) и Оптимизатор веса чата
import {detachStory,validateStory,viewStory} from './story.js';
import { hashArchiveText, activeArchiveEntry, messageHash } from './archive-v3.js';
import { esc, clone } from './utils.js';
import { compressJsonObj, decompressJsonObj } from './compression.js';

const SKIP_EXT_META_KEYS = new Set([
    'hw_manual_archive','hw_retired_templates','hw_story','hw_play','hw_volume','main_chat','stmembooks','stmemorybooks','memory_books','chat_id', 'integrity', 'tainted', 'timedWorldInfo',
    'hw_init', 'hw_img', 'hw_img_hist', 'hw_bg', 'hw_bg_loc', 'hw_bg_cache',
    'hw_bgs', 'hw_arc', 'hw_arc_gz', 'hw_saves', 'hw_chapters', 'hw_notes', 'hw_names', 'hw_force',
    'note_prompt', 'note_interval', 'note_position', 'note_depth', 'note_role',
    'world_info', 'memory', 'summary', 'vectors',
]);

export function collectExternalMetaKeys(chatMetadata) {
    if (!chatMetadata || typeof chatMetadata !== 'object') return [];
    return Object.keys(chatMetadata).filter(k => !SKIP_EXT_META_KEYS.has(k)&&!bookMetaKey(k) && chatMetadata[k] !== undefined && chatMetadata[k] !== null);
}

export function detachArchiveForTransfer(entries, volTag = '') {
    if (!Array.isArray(entries)) return [];
    return entries.filter(x => x && String(x.s || '').trim()).map((x, idx) => {
        const { _rawTurn, sourceHash, userHash, userIdx, ...rec } = clone(x);
        const origId=String(rec.id||'');
        if (!origId || (rec.src!=='prev_vol' && rec.src!=='mb')) {
            rec.id='arc_pv_'+hashArchiveText(JSON.stringify([origId||idx,rec.t,rec.s,rec.q,rec.loc]));
        }
        rec.i = null;
        rec.chatIdx = null;
        if (!rec.src || rec.src === 'turn' || rec.src === 'chat' || rec.src === 'chat_hid') rec.src = 'prev_vol';
        return rec;
    });
}

function rosterDigest(st){
    return hashArchiveText(JSON.stringify(st.ents.filter(e=>e.hwSheet).map(e=>[e.n,e.hwSheet])));
}
function compareRoster(st,expected){
    if(expected&&expected!==rosterDigest(st))throw Error('При переносе изменились реестры персонажей. Том не загружен.');
}
async function verifyTransferFields(md,st){
    const archived=md.hw_manual_archive;
    const rows=typeof archived==='string'?await decompressJsonObj(archived):archived;
    const error=()=>{throw Error('Не удалось проверить архив удалённых характеристик. Проверь исходный том.');};
    if(archived!=null&&(!Array.isArray(rows)||!rows.every(x=>x&&typeof x.who==='string'&&typeof x.k==='string'&&typeof x.value==='string')))error();
    if(md.hw_retired_templates!=null&&(!Array.isArray(md.hw_retired_templates)||!md.hw_retired_templates.every(x=>x&&typeof x.key==='string'&&typeof x.k==='string')))error();
    const removed=new Map((rows||[]).filter(x=>x.id).map(x=>[x.id,x.k]));
    for(const e of st.ents||[])for(const field of e.hwRetired||[])if(removed.get(field.id)!==field.k)error();
}
export async function buildVolumePackage(ctx, st, opts = {}, { hydrateArchiveAsync, stripNarr, sub }) {
    const md = ctx?.chatMetadata || {};
    await verifyTransferFields(md,st);
    const arcRaw = await hydrateArchiveAsync(md);
    const arc = detachArchiveForTransfer(arcRaw.filter(x=>activeArchiveEntry(x,ctx.chat,st)));
    const arcGz = arc.length ? await compressJsonObj(arc) : null;
    const cleanSt = clone(st);
    // В другом томе номера и подписи локальных сообщений больше не действуют.
    const detachPersonal = items => (items||[]).filter(e=>activeArchiveEntry(e,ctx.chat,st)).map(e=>{
        delete e.sourceHash; delete e.chatIdx; delete e.userHash;delete e.userIdx; return e;
    });
    if (Array.isArray(cleanSt.anchors)) cleanSt.anchors=detachPersonal(cleanSt.anchors);
    for(const ent of cleanSt.ents||[]) if (Array.isArray(ent.mem)) ent.mem=detachPersonal(ent.mem);
    delete cleanSt.hwSkippedTurns;
    delete cleanSt.hwSheetTurn;
    delete cleanSt.hwSheetCheck;
    delete cleanSt.hwTurnEdits;
    verifySheets(cleanSt);
    cleanSt.log = detachArchiveForTransfer((cleanSt.log||[]).filter(x=>activeArchiveEntry(x,ctx.chat,st)));
    const vol=Number(md.hw_volume)||((ctx.chat||[]).slice(0,3).some(m=>/\[ТОМ 2/i.test(m?.mes))||arcRaw.some(x=>x.src==='prev_vol')?2:1);
    const view=viewStory(md,st,ctx.chat);
    if(view.invalid.length)for(const e of cleanSt.ents)if(Array.isArray(e.knows))e.knows=e.knows.filter(x=>view.accepted(e,x));
    const history=detachStory(md,cleanSt,ctx.chat,vol);
    const historyGz=await compressJsonObj(history);
    const places=capturePlaces(cleanSt,opts.grimoireSettings||ctx.extensionSettings?.['hw-engine']);
    const stGz = await compressJsonObj(cleanSt);
    const decoded=stGz?await decompressJsonObj(stGz):cleanSt;
    const sheetsHash=rosterDigest(cleanSt);
    compareRoster(decoded,sheetsHash);
    verifyPlaces(decoded,places);

    const prologueCount = Math.max(0, Math.min(20, Number.isFinite(Number(opts.prologueCount)) ? Math.floor(Number(opts.prologueCount)) : 6));
    const index=sceneIndex(view);
    const prologue=[];
    for(let i=(ctx.chat?.length||0)-1;i>=0&&prologue.length<prologueCount;i--){
        const m=ctx.chat[i];
        if(!m||m.is_system||st.hwSkippedTurns?.some(([lo,hi])=>i>=lo&&i<=hi))continue;
        const text=sub(stripNarr(m.mes||'')).trim().slice(0,2400);
        if(!text)continue;
        const time=sceneTime(m,i,(x,h)=>h==='v2:'+messageHash(x),index);
        prologue.unshift({is_user:!!m.is_user,name:String(m.name||''),text,...(calendarDay(time)!=null?{time}:{})});
    }

    const stMeta = {};
    if (opts.keepAuthorNote !== false) {
        for (const k of ['note_prompt', 'note_interval', 'note_position', 'note_depth', 'note_role']) {
            if (md[k] !== undefined) stMeta[k] = clone(md[k]);
        }
    }
    const previousBook=Object.keys(md).some(bookMetaKey)?mainBook(md):'';
    const play=clone(md.hw_play||{});
    if(previousBook)play.earlier=[...new Set([...(Array.isArray(play.earlier)?play.earlier:[]),previousBook])];
    if (opts.keepWorldInfo !== false && md.world_info !== undefined && md.world_info!==previousBook) {
        stMeta.world_info = clone(md.world_info);
    }
    if (opts.keepSummarize !== false) {
        if (md.memory !== undefined) stMeta.memory = clone(md.memory);
        if (md.summary !== undefined) stMeta.summary = clone(md.summary);
    }
    const extraExt = {};
    if (opts.keepOtherExt !== false) {
        for (const k of collectExternalMetaKeys(md)) {
            try { extraExt[k] = clone(md[k]); } catch (_) {}
        }
    }

    return {
        format: 'hw-engine-volume',
        version: '23.0',
        exportedAt: new Date().toISOString(),
        sourceChat: String(ctx?.getCurrentChatId?.() || ''),
        charName: String(ctx?.characters?.[ctx?.characterId]?.name || ''),
        gameTime: String(st?.time || ''),
        loc: String(st?.loc || ''),
        hw: {
            hw_volume:vol+1,
            hw_manual_archive:clone(md.hw_manual_archive),
            hw_retired_templates:clone(md.hw_retired_templates),
            placeEffects:places,sheetsHash,
            hw_play:play,
            hw_story_gz:historyGz||undefined,hw_story:historyGz?undefined:history,
            gzState: stGz || undefined,
            state: stGz ? undefined : cleanSt,
            hw_img: clone(md.hw_img || {}),
            hw_img_hist: clone(md.hw_img_hist || {}),
            hw_bg: md.hw_bg || '',
            hw_bg_loc: md.hw_bg_loc || '',
            hw_bg_cache: clone(md.hw_bg_cache || {}),
            hw_bgs: clone(md.hw_bgs || {}),
            hw_chapters: clone(md.hw_chapters || {}),
            hw_notes: clone(md.hw_notes || null),
            hw_names: clone(md.hw_names || null),
            hw_force: md.hw_force,
            hw_arc_gz: arcGz || undefined,
            hw_arc: arcGz ? undefined : arc,
        },
        stMeta,
        extraExt,
        prologue,
    };
}

export function downloadVolumePackage(pkg, titleHint = 'volume-2') {
    const safeName = String(titleHint || 'volume-2').replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]+/g, '_').slice(0, 40) || 'hw_volume';
    const blob = new Blob([JSON.stringify(pkg)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.hwvol.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function applyVolumePackage(ctx, pkg, opts = {}, { hydrateArchiveAsync, scheduleSaveMetadata, scheduleSaveChat }) {
    if (!pkg || pkg.format !== 'hw-engine-volume' || !pkg.hw) {
        throw new Error('Неверный формат файла тома (.hwvol.json)');
    }
    const st = pkg.hw.gzState ? await decompressJsonObj(pkg.hw.gzState) : clone(pkg.hw.state);
    if (!st || !Array.isArray(st.ents)) throw new Error('В файле тома повреждено состояние мира');

    await verifyTransferFields(pkg.hw,st);
    const places=pkg.hw.placeEffects;
    verifyPlaces(st,places);
    verifySheets(st);compareRoster(st,pkg.hw.sheetsHash);
    const story = pkg.hw.hw_story_gz ? await decompressJsonObj(pkg.hw.hw_story_gz) : clone(pkg.hw.hw_story);
    if(pkg.hw.hw_story_gz&&!story)throw Error('Повреждена история тома');
    validateStory(story,st.hwHead);
    const volume=Number.isInteger(pkg.hw.hw_volume)&&pkg.hw.hw_volume>1?pkg.hw.hw_volume:2;
    let importedArc = pkg.hw.hw_arc ?? [];
    if (pkg.hw.hw_arc_gz) importedArc = await decompressJsonObj(pkg.hw.hw_arc_gz);
    if (!Array.isArray(importedArc) || importedArc.some(e=>typeof e?.s!=='string')) {
        throw new Error('В файле тома повреждён архив. Состояние чата не изменено.');
    }
    const detached=detachArchiveForTransfer(importedArc);
    const gz=detached.length ? await compressJsonObj(detached) : null;
    delete st.hwSkippedTurns;
    st.log=detachArchiveForTransfer(st.log||[]);
    const current=()=>globalThis.SillyTavern?.getContext?.() || ctx;
    if (current().chatMetadata!==ctx.chatMetadata || current().chat!==ctx.chat)
        throw new Error('Чат сменился. Перенос отменён.');
    if(opts.prepareWorld){
        const before=places||capturePlaces(st);
        opts.prepareWorld(st);
        keepPlaceTags(st,before);
        compareRoster(st,pkg.hw.sheetsHash);
    }
    const md = ctx.chatMetadata = ctx.chatMetadata || {};
    md.hw_story=story||{version:1,nodes:{}};
    md.hw_volume=volume;
    for(const k of ['hw_manual_archive','hw_retired_templates']){
        if(pkg.hw[k]!==undefined)md[k]=clone(pkg.hw[k]);
        else delete md[k];
    }
    if(pkg.hw.hw_play)md.hw_play=clone(pkg.hw.hw_play);
    md.hw_init = st;
    if (pkg.hw.hw_img) md.hw_img = clone(pkg.hw.hw_img);
    if (pkg.hw.hw_img_hist) md.hw_img_hist = clone(pkg.hw.hw_img_hist);
    if (pkg.hw.hw_bg) md.hw_bg = pkg.hw.hw_bg;
    if (pkg.hw.hw_bg_loc) md.hw_bg_loc = pkg.hw.hw_bg_loc;
    if (pkg.hw.hw_bg_cache) md.hw_bg_cache = clone(pkg.hw.hw_bg_cache);
    if (pkg.hw.hw_bgs) md.hw_bgs = clone(pkg.hw.hw_bgs);
    if (pkg.hw.hw_chapters) md.hw_chapters = clone(pkg.hw.hw_chapters);
    if (pkg.hw.hw_notes) md.hw_notes = clone(pkg.hw.hw_notes);
    if (pkg.hw.hw_names) md.hw_names = clone(pkg.hw.hw_names);
    if (pkg.hw.hw_force !== undefined) md.hw_force = pkg.hw.hw_force;
    if (gz) { md.hw_arc_gz = gz; delete md.hw_arc; }
    else { md.hw_arc = detached; delete md.hw_arc_gz; }

    // В ранних экспортах попадал STMemoryBooks, включая привязку и счётчик старого чата.
    const oldKeys=Object.keys(pkg.extraExt||{}).filter(bookMetaKey);
    const oldBook=oldKeys.length?mainBook({...pkg.extraExt,world_info:pkg.stMeta?.world_info}):'';
    if(oldBook&&oldBook!==mainBook(md)){
        const play=md.hw_play??={};
        play.earlier=[...new Set([...(Array.isArray(play.earlier)?play.earlier:[]),oldBook])];
    }
    let restoredExtCount = 0;
    if (opts.applyStMeta !== false && pkg.stMeta && typeof pkg.stMeta === 'object') {
        for (const [k, v] of Object.entries(pkg.stMeta)) {
            if(!['world_info','memory','summary','note_prompt','note_interval','note_position','note_depth','note_role'].includes(k))continue;
            if(k==='world_info' && (oldBook===v||mainBook(md)&&mainBook(md)!==v||md.hw_play?.earlier?.includes?.(v)))continue;
            md[k] = clone(v);
            restoredExtCount++;
        }
    }
    if (opts.applyOtherExt !== false && pkg.extraExt && typeof pkg.extraExt === 'object') {
        for (const [k, v] of Object.entries(pkg.extraExt)) {
            if (!SKIP_EXT_META_KEYS.has(k)&&!bookMetaKey(k)) {
                md[k] = clone(v);
                restoredExtCount++;
            }
        }
    }

    // Если в текущем чате уже есть последнее сообщение ИИ (например стартовое), привязываем состояние и туда
    const chat = ctx.chat || [];
    let lastAiIdx = -1;
    for (let i = chat.length - 1; i >= 0; i--) {
        if (chat[i] && !chat[i].is_user && !chat[i].is_system) { lastAiIdx = i; break; }
    }
    const prologueUsed=!!(opts.insertPrologue !== false && Array.isArray(pkg.prologue) && pkg.prologue.length && chat.length <= 2 && lastAiIdx >= 0);
    if (lastAiIdx>=0 && chat[lastAiIdx].extra) {
        delete chat[lastAiIdx].extra.hw_swipes;
        delete chat[lastAiIdx].extra.hw_src;
        delete chat[lastAiIdx].extra.hw_sugs;
    }
    if (prologueUsed) {
        const when=st.time||pkg.gameTime;
        const label=typeof opts.dayNo==='function' && when ? `День ${opts.dayNo(when)}, ` : '';
        const recapText = `[ТОМ ${volume} — ПРОДОЛЖЕНИЕ ИСТОРИИ (на момент переноса — ${label}${when}${pkg.loc ? ` · ${pkg.loc}` : ''})]\n\n`
            + pkg.prologue.map(p => (p.is_user ? `> **${p.name || 'Герой'}:** ${p.text}` : (calendarDay(p.time)!=null?'[Дата сцены '+p.time+']\n':'')+p.text)).join('\n\n---\n\n');
        chat[lastAiIdx].mes = recapText;
        chat[lastAiIdx].extra = chat[lastAiIdx].extra || {};
        chat[lastAiIdx].extra.hw_state = clone(st);
    } else if (lastAiIdx >= 0) {
        chat[lastAiIdx].extra = chat[lastAiIdx].extra || {};
        chat[lastAiIdx].extra.hw_state = clone(st);
    }

    await hydrateArchiveAsync(md);
    if (current().chatMetadata!==md || await scheduleSaveChat(current,true)===false) throw new Error('Не удалось подтвердить сохранение тома.');
    const effects=mergePlaceCatalog(places,opts.grimoireSettings||ctx.extensionSettings?.['hw-engine']);
    if(effects.added||effects.types)ctx.saveSettingsDebounced?.();
    return {st,restoredExtCount,prologueUsed,effects};
}

export async function optimizeChatStorage(ctx, { hydrateArchiveAsync, uploadDataUrl = null, keepStates = 5, milestoneEvery = 40 } = {}) {
    const chat = ctx?.chat || [];
    const md = ctx?.chatMetadata || {};
    await hydrateArchiveAsync(md);
    // Считаем UTF-8 по сообщениям. Для большого чата не нужна вторая полная копия.
    const sizeOf = o => { try { return new Blob([JSON.stringify(o)]).size; } catch (_) { return 0; } };
    const chatSize=()=>chat.reduce((n,m)=>n+sizeOf(m??null),2+Math.max(0,chat.length-1));
    const beforeBytes = chatSize() + sizeOf(md);

    let prunedStates = 0, prunedSwipes = 0, compressedItems = 0;

    // 1. Очистка старых hw_state и hw_swipes
    const stateIdxs = [];
    chat.forEach((m, i) => { if (m?.extra?.hw_state) stateIdxs.push(i); });
    const keepSet = new Set(stateIdxs.slice(-Math.max(3, keepStates)));
    const keepSwipeSet = new Set(stateIdxs.slice(-2));
    const milestones = new Set();
    for (const i of stateIdxs) {
        const bucket = Math.floor(i/milestoneEvery);
        const milestone = milestoneEvery>0 && (!milestones.has(bucket) || i%milestoneEvery===0);
        milestones.add(bucket);
        if (!keepSet.has(i) && !milestone) {
            delete chat[i].extra.hw_state;
            delete chat[i].extra.hw_src;
            prunedStates++;
        }
        if (!keepSwipeSet.has(i) && chat[i]?.extra?.hw_swipes) {
            delete chat[i].extra.hw_swipes;
            prunedSwipes++;
        }
    }

    // 2. Сжатие несжатого архива hw_arc -> hw_arc_gz
    if (!md.hw_arc_gz && Array.isArray(md.hw_arc) && md.hw_arc.length) {
        const original=md.hw_arc;
        const gz = await compressJsonObj(original);
        if (gz && original===md.hw_arc && !md.hw_arc_gz) { md.hw_arc_gz = gz; delete md.hw_arc; compressedItems++; }
    }

    // 3. Сжатие старых несжатых сейвов в hw_saves
    if (Array.isArray(md.hw_saves)) {
        for (const sv of md.hw_saves) {
            if (sv && sv.state && !sv.gzState) {
                const gz = await compressJsonObj(sv.state);
                if (gz) { sv.gzState = gz; delete sv.state; compressedItems++; }
            }
        }
    }

    // 4. Ограничение кэша фонов и истории портретов (убираем раздутие метаданных)
    if (md.hw_bg_cache && typeof md.hw_bg_cache === 'object') {
        const keys = Object.keys(md.hw_bg_cache);
        if (keys.length > 10) {
            for (const k of keys.slice(0, keys.length - 10)) delete md.hw_bg_cache[k];
        }
    }
    if (md.hw_img_hist && typeof md.hw_img_hist === 'object') {
        for (const [k, arr] of Object.entries(md.hw_img_hist)) {
            if (Array.isArray(arr) && arr.length > 4) md.hw_img_hist[k] = arr.slice(0, 4);
        }
    }

    // 5. Выгрузка встроенных base64-картинок (data:image/...) на сервер, чтобы .jsonl не раздувался до десятков МБ
    let offloadedImgs = 0;
    if (typeof uploadDataUrl === 'function') {
        const offloadOne = async (val) => {
            if (typeof val !== 'string' || !val.startsWith('data:image/')) return val;
            try {
                const path = await uploadDataUrl(val);
                if (path && !path.startsWith('data:image/')) { offloadedImgs++; return path; }
            } catch (_) {}
            return val;
        };
        if (md.hw_img && typeof md.hw_img === 'object') {
            for (const k of Object.keys(md.hw_img)) md.hw_img[k] = await offloadOne(md.hw_img[k]);
        }
        if (md.hw_img_hist && typeof md.hw_img_hist === 'object') {
            for (const k of Object.keys(md.hw_img_hist)) {
                if (Array.isArray(md.hw_img_hist[k])) {
                    for (let j = 0; j < md.hw_img_hist[k].length; j++) {
                        md.hw_img_hist[k][j] = await offloadOne(md.hw_img_hist[k][j]);
                    }
                }
            }
        }
        if (typeof md.hw_bg === 'string') md.hw_bg = await offloadOne(md.hw_bg);
        if (md.hw_bg_cache && typeof md.hw_bg_cache === 'object') {
            for (const k of Object.keys(md.hw_bg_cache)) md.hw_bg_cache[k] = await offloadOne(md.hw_bg_cache[k]);
        }
        if (md.hw_bgs && typeof md.hw_bgs === 'object') {
            for (const k of Object.keys(md.hw_bgs)) md.hw_bgs[k] = await offloadOne(md.hw_bgs[k]);
        }
        for (const m of chat) {
            const ents = m?.extra?.hw_state?.ents;
            if (!Array.isArray(ents)) continue;
            for (const e of ents) {
                if (typeof e?.img === 'string' && e.img.startsWith('data:image/')) {
                    e.img = await offloadOne(e.img);
                }
            }
        }
    }

    await hydrateArchiveAsync(md);
    const afterBytes = chatSize() + sizeOf(md);
    return {
        beforeKb: Math.round(beforeBytes / 1024),
        afterKb: Math.round(afterBytes / 1024),
        savedKb: Math.max(0, Math.round((beforeBytes - afterBytes) / 1024)),
        prunedStates,
        prunedSwipes,
        compressedItems,
        offloadedImgs,
    };
}
