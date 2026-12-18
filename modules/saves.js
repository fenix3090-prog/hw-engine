// HW Engine v20.0 — Слоты сохранения состояния мира (gzip-сжатие + сравнение с текущим состоянием)
import { esc, clone } from './utils.js';
import { compressJsonObj, decompressJsonObj } from './compression.js';

export function getSavesList(chatMetadata) {
    const list = chatMetadata?.hw_saves;
    return Array.isArray(list) ? list : [];
}

export async function createSaveEntry(st, name, msgCount = 0) {
    const cleanSt = clone(st);
    const gz = await compressJsonObj(cleanSt);
    const entry = {
        id: 'sv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        name: String(name || 'Сохранение').trim().slice(0, 80),
        savedAt: new Date().toISOString(),
        gameTime: String(st?.time || ''),
        loc: String(st?.loc || ''),
        entsCount: Array.isArray(st?.ents) ? st.ents.length : 0,
        msgCount: Number(msgCount) || 0,
    };
    if (gz) entry.gzState = gz;
    else entry.state = cleanSt;
    return entry;
}

export async function extractSaveState(entry) {
    if (!entry) return null;
    if (entry.gzState) {
        const dec = await decompressJsonObj(entry.gzState);
        if (dec) return dec;
    }
    return entry.state ? clone(entry.state) : null;
}

export function checkpointProblem(st,modern) {
    if(!Array.isArray(st?.ents)||st.ents.some(e=>!e||typeof e.n!=='string'||!e.a||Array.isArray(e.a)||typeof e.a!=='object'))
        return 'Состояние точки сохранения повреждено. Исходная копия не изменена.';
    const format=st.hwFormat==null||st.hwFormat===''?0:Number(st.hwFormat);
    if(![0,1,2].includes(format))return 'Эта точка создана в неизвестном формате. Открой её в совместимой версии HW Engine.';
    if(modern&&format!==2)return 'У этой точки старый или неподтверждённый формат. В новой игре она не загружается. Используй точку, созданную после перехода, или открой копию исходного чата с этой точкой.';
    if(!modern&&format===2)return 'Эта точка использует новые характеристики. Загрузи её в копии игры, которая уже работает в новом формате.';
    return '';
}
const recordKey=(row,i)=>typeof row?.id==='string'&&row.id?row.id:String(i);
function ledgerDiff(a,b){
    const out=[];
    const rows=x=>new Map((Array.isArray(x?.rows)?x.rows:[]).filter(Boolean).map((r,i)=>[recordKey(r,i),r]));
    const A=rows(a),B=rows(b);
    const labels={rank:'Ранг и путь',talent:'Таланты',skill:'Навыки',ability:'Способности',item:'Предметы и эффекты'};
    // Ни содержимое приватной записи, ни её персональное название не раскрываются в сравнении.
    const add=r=>{const key=Object.hasOwn(labels,r?.kind)?labels[r.kind]:'Прочие записи реестра';if(r&&!out.includes(key))out.push(key);};
    for(const id of new Set([...A.keys(),...B.keys()])){
        const before=A.get(id),after=B.get(id);
        const keys=new Set([...Object.keys(before||{}),...Object.keys(after||{})]);
        if(!before||!after||[...keys].some(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]))){add(before);add(after);}
    }
    if(!out.length&&JSON.stringify(a??null)!==JSON.stringify(b??null))out.push('Параметры реестра');
    return out.map(k=>'Реестр · '+k);
}

export function compareSaveStates(oldSt, curSt) {
    const oldEnts = new Map((oldSt?.ents || []).map(e => [e.n, e]));
    const curEnts = new Map((curSt?.ents || []).map(e => [e.n, e]));
    const added = [], removed = [], changed = [];

    for (const [nm, e] of curEnts) {
        if (!oldEnts.has(nm)) { added.push({ name: nm, group: e.g }); continue; }
        const oe = oldEnts.get(nm);
        const diffs = ledgerDiff(oe.hwSheet,e.hwSheet);
        if ((oe.holder || '') !== (e.holder || '') || (oe.locKey || '') !== (e.locKey || '')) {
            diffs.push(`Положение: ${oe.holder || oe.locKey || 'авто'} → ${e.holder || e.locKey || 'авто'}`);
        }
        const keys = new Set([...Object.keys(oe.a || {}), ...Object.keys(e.a || {})]);
        for (const k of keys) {
            const ov = String(oe.a?.[k] ?? '').trim();
            const nv = String(e.a?.[k] ?? '').trim();
            if (ov !== nv) diffs.push(k);
        }
        if (diffs.length) changed.push({ name: nm, group: e.g, fields: diffs });
    }
    for (const [nm, oe] of oldEnts) {
        if (!curEnts.has(nm)) removed.push({ name: nm, group: oe.g });
    }
    return {
        oldTime: oldSt?.time || '',
        curTime: curSt?.time || '',
        oldLoc: oldSt?.loc || '',
        curLoc: curSt?.loc || '',
        added,
        removed,
        changed,
    };
}

export function renderSavesHtml(saves, { stamp }) {
    if (!saves.length) {
        return `<p class='hw-ed-note'>Сохранённых точек мира пока нет. Нажмите «Сохранить текущее состояние», чтобы создать чекпоинт перед важным выбором.</p>`;
    }
    return `<div class='hw-diff-list'>` + saves.map((sv, idx) => {
        const dt = sv.savedAt ? sv.savedAt.slice(0, 16).replace('T', ' ') : '';
        const gzBadge = sv.gzState ? ` <span class='hw-ws-bdg'>gzip</span>` : '';
        return `<div class='hw-diff-card'>`
            + `<div class='hw-diff-hd'><b><i class='fa-solid fa-floppy-disk'></i> ${esc(sv.name)}${gzBadge}</b>`
            + `<span class='hw-sv-btns'>`
            + `<button type='button' class='hw-cmd-btn util' data-svact='diff' data-svi='${idx}' title='Сравнить это сохранение с текущим миром'>Сравнить</button>`
            + `<button type='button' class='hw-cmd-btn' data-svact='load' data-svi='${idx}' title='Восстановить карточки и мир из этого сохранения'>Загрузить</button>`
            + `<button type='button' class='hw-cmd-fill' data-svact='export' data-svi='${idx}' title='Скачать JSON'><i class='fa-solid fa-download'></i></button>`
            + `<button type='button' class='hw-cmd-fill' data-svact='del' data-svi='${idx}' title='Удалить'><i class='fa-solid fa-trash-can'></i></button>`
            + `</span></div>`
            + `<div class='hw-diff-row'><small>Игровое время: <b>${esc(stamp(sv.gameTime))}</b>${sv.loc ? ` · ${esc(sv.loc)}` : ''} · Карточек: ${sv.entsCount} · Сообщений: ${sv.msgCount} · Создано: ${esc(dt)}</small></div>`
            + `</div>`;
    }).join('') + `</div>`;
}
