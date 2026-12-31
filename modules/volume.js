import {verifySheets} from './person-ledger.js';
import {bookMetaKey,mainBook} from './book-progress.js';
import {capturePlaces,verifyPlaces,keepPlaceTags,mergePlaceCatalog} from './place-effects.js';
import {calendarDay,sceneIndex,sceneTime} from './chronology.js';
// HW Engine v20.6 — Перенос мира в «Том 2» (с метаданными SillyTavern/расширений) и Оптимизатор веса чата
import {detachStory,validateStory,viewStory} from './story.js';
import { hashArchiveText, activeArchiveEntry, createArchiveSourceResolver, messageHash } from './archive-v3.js';
import { esc, clone } from './utils.js';
import { memoryKey } from './memory-context.js';
import { SAVE_RECEIPT } from './save-queue.js';
import { compressJsonObj, decompressJsonObj } from './compression.js';

const SKIP_EXT_META_KEYS = new Set([
    'hw_start_time','hw_time_calibrated',
    'hw_manual_archive','hw_retired_templates','hw_story','hw_play','hw_volume','main_chat','stmembooks','stmemorybooks','memory_books','chat_id', 'integrity', 'tainted', 'timedWorldInfo',
    'hw_init', 'hw_img', 'hw_img_hist', 'hw_bg', 'hw_bg_loc', 'hw_bg_cache','hw_fresh_format','hw_history_ack',SAVE_RECEIPT,'__proto__','prototype','constructor',
    'hw_bgs', 'hw_arc', 'hw_arc_gz', 'hw_saves', 'hw_chapters', 'hw_notes', 'hw_names', 'hw_force', 'hw_profile_id',
    'note_prompt', 'note_interval', 'note_position', 'note_depth', 'note_role',
    'world_info', 'memory', 'summary', 'vectors',
]);

export function collectExternalMetaKeys(chatMetadata) {
    if (!chatMetadata || typeof chatMetadata !== 'object') return [];
    return Object.keys(chatMetadata).filter(k => !SKIP_EXT_META_KEYS.has(k)&&!bookMetaKey(k) && chatMetadata[k] !== undefined && chatMetadata[k] !== null);
}

export function detachArchiveForTransfer(entries, volTag = '') {
    return detachedRecords(entries,null,volTag);
}
const transferable=entries=>Array.isArray(entries)?entries.filter(x=>x&&String(x.s||'').trim()):[];
function detachedRecords(entries,links,scope=''){
    return transferable(entries).map((x,idx)=>{

        const { _rawTurn, sourceHash, userHash, userIdx, turnId, ...rec } = clone(x);
        const origId=String(rec.id||'');
        const alreadyDetached=rec.i==null&&rec.chatIdx==null&&origId.startsWith('arc_pv_');
        if(!origId||!alreadyDetached&&rec.src!=='prev_vol'&&rec.src!=='mb'){
            rec.id='arc_pv_'+hashArchiveText(JSON.stringify([scope,origId||idx,rec.t,memoryKey(rec.s)]));
        }
        if(links&&origId)links.set(JSON.stringify([origId,memoryKey(rec.s)]),rec.id);
        rec.i = null;
        rec.chatIdx = null;
        if (!rec.src || rec.src === 'turn' || rec.src === 'chat' || rec.src === 'chat_hid') rec.src = 'prev_vol';
        return rec;
    });
}

function restoreAnchorLinks(st,links,archive){
    if(!Array.isArray(st.anchors))return;
    // В старых экспортированных томах ссылка уже могла остаться с исходным ID.
    // Восстанавливаем её лишь при единственном совпадении текста и даты.
    const dated=new Map(),existing=new Set();
    for(const row of [...(st.log||[]),...archive]){
        const text=memoryKey(row.s),day=calendarDay(row.t);
        existing.add(JSON.stringify([row.id,text]));
        if(day==null||!row.id)continue;
        const key=JSON.stringify([day,text]);
        const ids=dated.get(key)||new Set();
        ids.add(row.id);dated.set(key,ids);
    }
    for(const anchor of st.anchors){
        if(!anchor?.sourceId)continue;
        const text=memoryKey(anchor.s),key=JSON.stringify([anchor.sourceId,text]);
        if(links.has(key)){anchor.sourceId=links.get(key);continue;}
        if(existing.has(key))continue;
        const day=calendarDay(anchor.t),ids=dated.get(JSON.stringify([day,text]));
        if(ids?.size===1)anchor.sourceId=[...ids][0];
    }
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
    const links=new Map(),scope=String(ctx?.getCurrentChatId?.()||'');
    const resolveSource=createArchiveSourceResolver(ctx.chat,st);
    // Старые ссылки без подписи нельзя безопасно отличить от отброшенного
    // варианта ответа. Сообщаем число затронутых сообщений без копирования текста.
    const unverified=new Set();
    const active=x=>{
        const ok=activeArchiveEntry(x,ctx.chat,st,resolveSource);
        if(!ok && x?.s && Number.isInteger(x.chatIdx) && x.chatIdx>=0 && !x.sourceHash &&
           !st.hwSkippedTurns?.some(([lo,hi])=>x.chatIdx>=lo&&x.chatIdx<=hi)) unverified.add(x.chatIdx);
        return ok;
    };
    const arc=detachedRecords(arcRaw.filter(active),links,scope);
    const arcGz = arc.length ? await compressJsonObj(arc) : null;
    const cleanSt = clone(st);
    // В другом томе номера и подписи локальных сообщений больше не действуют.
    const detachPersonal = items => (items||[]).filter(active).map(e=>{
        delete e.sourceHash; delete e.chatIdx; delete e.userHash; delete e.userIdx; delete e.turnId; return e;
    });
    if(Array.isArray(cleanSt.anchors))for(const row of cleanSt.anchors){
        if(!active(row))row.inactive=true;
        delete row.sourceHash;delete row.chatIdx;delete row.userHash;delete row.userIdx;delete row.turnId;
    }
    for(const ent of cleanSt.ents||[]) if (Array.isArray(ent.mem)) ent.mem=detachPersonal(ent.mem);
    delete cleanSt.hwSkippedTurns;
    delete cleanSt.hwSheetTurn;
    delete cleanSt.hwSheetCheck;
    delete cleanSt.hwTurnEdits;
    cleanSt.seen = {};
    cleanSt.seenChat = {};
    verifySheets(cleanSt);
    cleanSt.log=detachedRecords((cleanSt.log||[]).filter(active),links,scope);
    restoreAnchorLinks(cleanSt,links,arc);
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

    if(unverified.size)opts.onUnverified?.(unverified.size);
    return {
        format: 'hw-engine-volume',
        version: '23.0',
        exportedAt: new Date().toISOString(),
        sourceChat: String(ctx?.getCurrentChatId?.() || ''),
        sourceGame: md.hw_profile_id ? {id:String(md.hw_profile_id),name:String(opts.gameName || '')} : undefined,
        charName: String(ctx?.characters?.[ctx?.characterId]?.name || ''),
        gameTime: String(st?.time || ''),
        loc: String(st?.loc || ''),
        hw: {
            hw_volume:vol+1,
            hw_start_time:md.hw_start_time || opts.startTime || undefined,
            hw_time_calibrated:md.hw_time_calibrated === true,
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

const importing=new WeakSet();
export async function applyVolumePackage(ctx,pkg,opts={},services){
    const owner=ctx?.chatMetadata,chat=ctx?.chat;
    if(!owner||typeof owner!=='object'||!Array.isArray(chat))throw Error('Сначала открой чат, в который загружается том.');
    if(importing.has(owner))throw Error('Загрузка тома уже выполняется.');
    importing.add(owner);
    try{return await applyVolumeToChat(ctx,owner,chat,pkg,opts,services);}
    finally{importing.delete(owner);}
}
const absent=Symbol('absent');
const field=(obj,key)=>Object.hasOwn(obj,key)?obj[key]:absent;

function replaceFields(target,next,keys){
    const undo=[];
    const rollback=()=>{
        for(const {key,prev,value} of undo.reverse()){
            if(!Object.is(field(target,key),value))continue; // Не затираем более позднее изменение.
            if(prev===absent)delete target[key];
            else target[key]=prev;
        }
    };
    try{
        for(const key of keys){
            const prev=field(target,key),value=field(next,key);
            if(Object.is(prev,value))continue;
            if(value===absent)delete target[key];
            else target[key]=value;
            undo.push({key,prev,value});
        }
    }catch(error){rollback();throw error;}
    return rollback;
}

// A volume is a new root, not a reconstruction of another transcript. Refuse mixed
// history rather than silently dropping the previous game's alternatives and snapshots.
function volumeGreeting(chat){
    let idx=-1;
    const used=()=>{throw Error('Для следующего тома создай новый чат с этим персонажем. В этом уже есть ходы или альтернативы со своими сохранениями. Старый чат не изменён.');};
    for(let i=0;i<chat.length;i++){
        const m=chat[i];
        if(!m||m.is_system)continue;
        if(m.is_user||idx!==-1)used();
        idx=i;
    }
    const msg=chat[idx];
    if(!msg)return {idx,sid:0};
    const sid=msg.swipe_id==null?0:Number(msg.swipe_id);
    if(!Number.isSafeInteger(sid)||sid<0||Array.isArray(msg.swipes)&&msg.swipes.length&&sid>=msg.swipes.length)used();
    const otherSaved=extra=>Object.entries(extra?.hw_swipes||{}).some(([k,r])=>k!==String(sid)&&(r?.state||r?.gzState||r?.archive));
    if(otherSaved(msg.extra)||otherSaved(msg.swipe_info?.[sid]?.extra)||
       (msg.swipe_info||[]).some((v,i)=>i!==sid&&(v?.extra?.hw_state||v?.extra?.hw_turn_id||Object.keys(v?.extra?.hw_swipes||{}).length)))used();
    return {idx,sid};
}
const turnKeys=['hw_state','hw_src','hw_swipes','hw_sugs','hw_saved_draft','hw_turn_id','hw_user_src','hw_turn_proof','hw_named'];
async function applyVolumeToChat(ctx,owner,chat,pkg,opts,{hydrateArchiveAsync,scheduleSaveChat}){
    const id=ctx.getCurrentChatId?.(),chatLength=chat.length;
    const current=()=>globalThis.SillyTavern?.getContext?.()||ctx;
    const sameDestination=()=>{
        const active=current();
        return active.chatMetadata===owner&&active.chat===chat&&active.getCurrentChatId?.()===id;
    };
    const {idx:lastAiIdx,sid}=volumeGreeting(chat);
    const last=chat[lastAiIdx],originalMes=last?.mes,originalExtra=last?.extra,originalSwipe=last?.swipe_id;
    const swipes=last?.swipes,info=last?.swipe_info,oldText=swipes?.[sid],oldInfo=info?.[sid],oldNative=oldInfo?.extra;
    const ready=()=>sameDestination()&&chat.length===chatLength&&chat[lastAiIdx]===last
        &&last?.mes===originalMes&&last?.extra===originalExtra&&last?.swipe_id===originalSwipe&&last?.swipes===swipes
        &&last?.swipe_info===info&&swipes?.[sid]===oldText&&info?.[sid]===oldInfo&&oldInfo?.extra===oldNative;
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
    const links=new Map(),scope=String(pkg.sourceChat||''),detached=detachedRecords(importedArc,links,scope);
    const gz=detached.length?await compressJsonObj(detached):null;
    delete st.hwSkippedTurns;
    st.seen = {};
    st.seenChat = {};
    st.log=detachedRecords(st.log||[],links,scope);
    restoreAnchorLinks(st,links,detached);
    if(!ready())throw Error('Чат изменился. Перенос отменён.');
    const baseline={...owner},md={...baseline};
    md.hw_story=story||{version:1,nodes:{}};
    md.hw_volume=volume;
    // До 27.1.0 календарь попадал в необязательные данные сторонних расширений.
    const origin = pkg.hw.hw_start_time ?? pkg.extraExt?.hw_start_time;
    const calibrated = pkg.hw.hw_time_calibrated ?? pkg.extraExt?.hw_time_calibrated;
    if (typeof origin === 'string' && calendarDay(origin) != null && /[ T]\d{1,2}:\d{2}/.test(origin)) md.hw_start_time = origin.trim();
    else delete md.hw_start_time;
    if (typeof calibrated === 'boolean') md.hw_time_calibrated = calibrated;
    else delete md.hw_time_calibrated;
    delete md.hw_fresh_format; // The source snapshot, not destination greeting metadata, owns the format.
    for(const k of ['hw_manual_archive','hw_retired_templates']){
        if(pkg.hw[k]!==undefined)md[k]=clone(pkg.hw[k]);
        else delete md[k];
    }
    if(pkg.hw.hw_play)md.hw_play=clone(pkg.hw.hw_play);
    md.hw_init = st;
    // Distinguish an old package which did not export a setting from a source
    // deliberately having no background, names or notes.
    for(const k of ['hw_img','hw_img_hist','hw_bg','hw_bg_loc','hw_bg_cache','hw_bgs','hw_chapters','hw_notes','hw_names']){
        if(Object.hasOwn(pkg.hw,k)&&pkg.hw[k]!==undefined)md[k]=clone(pkg.hw[k]);
    }
    if(Object.hasOwn(pkg.hw,'hw_bg')&&!md.hw_bg)md.hw_bg_loc='';
    if (pkg.hw.hw_force !== undefined) md.hw_force = pkg.hw.hw_force;
    if (gz) { md.hw_arc_gz = gz; delete md.hw_arc; }
    else { md.hw_arc = detached; delete md.hw_arc_gz; }

    // В ранних экспортах попадал STMemoryBooks, включая привязку и счётчик старого чата.
    const oldKeys=Object.keys(pkg.extraExt||{}).filter(bookMetaKey);
    const oldBook=oldKeys.length?mainBook({...pkg.extraExt,world_info:pkg.stMeta?.world_info}):'';
    if(oldBook&&oldBook!==mainBook(md)){
        const play=md.hw_play=clone(md.hw_play||{});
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

    const prologueUsed=!!(opts.insertPrologue!==false&&Array.isArray(pkg.prologue)&&pkg.prologue.length&&last);
    const nextMessage=last?{mes:originalMes}:null;
    if(prologueUsed){
        const when=st.time||pkg.gameTime;
        const first=calendarDay(md.hw_start_time || opts.scenarioStart), now=calendarDay(when);
        const day=first!=null && now!=null ? now-first+1 : (!opts.scenarioStart && typeof opts.dayNo==='function' && when ? opts.dayNo(when) : null);
        const label=Number.isInteger(day) && day>0 ? `День ${day}, ` : '';
        nextMessage.mes=`[ТОМ ${volume} — ПРОДОЛЖЕНИЕ ИСТОРИИ (на момент переноса — ${label}${when}${pkg.loc?` · ${pkg.loc}`:''})]\n\n`
            +pkg.prologue.map(p=>(p.is_user?`> **${p.name||'Герой'}:** ${p.text}`:(calendarDay(p.time)!=null?'[Дата сцены '+p.time+']\n':'')+p.text)).join('\n\n---\n\n');
    }else if(last&&!Object.hasOwn(last,'mes'))delete nextMessage.mes;

    const metaKeys=[...new Set([...Object.keys(baseline),...Object.keys(md)])]
        .filter(key=>!Object.is(field(baseline,key),field(md,key)));
    const nextExtra=last?{...originalExtra}:null;
    if(nextExtra){
        for(const k of turnKeys)delete nextExtra[k];
        nextExtra.hw_state=clone(st);
        nextExtra.hw_src='v2:'+messageHash(nextMessage);
    }
    const nativeKeys=turnKeys;
    const snapshot=(o,keys)=>Object.fromEntries(keys.map(k=>[k,field(o||{},k)]));
    const matches=(o,s)=>Object.entries(s).every(([k,v])=>Object.is(field(o||{},k),v));
    const extraBefore=snapshot(originalExtra,turnKeys),nativeBefore=snapshot(oldNative,nativeKeys);
    await hydrateArchiveAsync(md);
    if(!ready()||metaKeys.some(k=>!Object.is(field(owner,k),field(baseline,k)))||
        !matches(originalExtra,extraBefore)||!matches(oldNative,nativeBefore))throw Error('Чат изменился. Перенос отменён.');
    volumeGreeting(chat); // recheck alternate data after asynchronous verification
    const undo=[];
    let init=st,expectedInfo=oldInfo,expectedInfoList=info;
    const expectedState=nextExtra?.hw_state,expectedSrc=nextExtra?.hw_src;
    const activeExtras=()=>last?.extra?.hw_state===expectedState&&last?.extra?.hw_src===expectedSrc;
    const prepared=()=>sameDestination()&&chat.length===chatLength&&owner.hw_init===init&&
        (!last||chat[lastAiIdx]===last&&last.mes===nextMessage.mes&&last.swipe_id===originalSwipe&&activeExtras()&&
         last.swipes===swipes&&(!swipes?.length||swipes[sid]===nextMessage.mes)&&last.swipe_info===expectedInfoList&&
         (!expectedInfo||expectedInfoList?.[sid]===expectedInfo&&expectedInfo.extra?.hw_state===expectedState&&expectedInfo.extra?.hw_src===expectedSrc));
    try{
        undo.push(replaceFields(owner,md,metaKeys));
        if(last){
            undo.push(replaceFields(last,nextMessage,['mes']));
            if(originalExtra&&typeof originalExtra==='object'){
                undo.push(replaceFields(originalExtra,nextExtra,turnKeys));
            }else{
                undo.push(replaceFields(last,{extra:nextExtra},['extra']));
            }
            if(Array.isArray(swipes)&&swipes.length){
                undo.push(replaceFields(swipes,{[sid]:nextMessage.mes},[sid]));
            }
            if(oldInfo?.extra&&typeof oldInfo.extra==='object'){
                // Keep ST timing and third-party fields; update only the current variant.
                undo.push(replaceFields(oldInfo.extra,nextExtra,nativeKeys));
            }else if(oldInfo&&typeof oldInfo==='object'){
                undo.push(replaceFields(oldInfo,{extra:{hw_state:nextExtra.hw_state,hw_src:nextExtra.hw_src}},['extra']));
            }else if(Array.isArray(info)||swipes?.length){
                expectedInfo={extra:{hw_state:nextExtra.hw_state,hw_src:nextExtra.hw_src}};
                expectedInfoList=Array.isArray(info)?info.slice():[];
                // Some ST versions assume that every native variant has an info object
                // as soon as the array exists. Do not copy the current world's extra to siblings.
                for(let i=0;i<(swipes?.length||0);i++)if(!expectedInfoList[i])expectedInfoList[i]={extra:{}};
                expectedInfoList[sid]=expectedInfo;
                undo.push(replaceFields(last,{swipe_info:expectedInfoList},['swipe_info']));
            }
        }
        // Normalize only after the source metadata, format and names have been staged.
        // On refusal this is still the same reversible, unconfirmed transaction.
        if(opts.prepareWorld){
            const working=last?nextExtra.hw_state:st,before=places||capturePlaces(working);
            opts.prepareWorld(working);
            keepPlaceTags(working,before);
            compareRoster(working,pkg.hw.sheetsHash);
            if(last){
                init=clone(working);
                undo.push(replaceFields(owner,{hw_init:init},['hw_init']));
            }
        }
        if(!prepared()||await scheduleSaveChat(current,true,prepared)!==true||!prepared())
            throw Error('Не удалось подтвердить сохранение тома.');
    }catch(error){
        for(const rollback of undo.reverse())rollback();
        throw Error('Перенос отменён в открытом чате: '+(error?.message||'запись не подтверждена')+' Серверную копию не перезаписывали повторно.');
    }
    // Кэш нужен для чтения сохранённого архива, но ошибка кэша не откатывает подтверждённую запись.
    try{await hydrateArchiveAsync(owner);}catch(error){console.warn('[HW] Загружен том, но кэш архива не готов:',error?.message);}
    const effects=mergePlaceCatalog(places,opts.grimoireSettings||ctx.extensionSettings?.['hw-engine']);
    if(effects.added||effects.types)ctx.saveSettingsDebounced?.();
    return {st:init,restoredExtCount,prologueUsed,effects};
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
