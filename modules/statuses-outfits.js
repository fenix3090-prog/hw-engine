// HW Engine v20.0 — Временные статусы персонажей (с поправками к броскам) и Образы / Костюмы (Outfits)
import {imageSrc} from './studio.js';
import { esc } from './utils.js';

export const STATUS_PRESETS = [
    { id: 'tired', name: 'Усталость', mod: -2, hours: 8, icon: 'fa-battery-quarter', color: '#f2a65a' },
    { id: 'wounded', name: 'Ранение', mod: -3, hours: 24, icon: 'fa-kit-medical', color: '#ff6b6b' },
    { id: 'drunk', name: 'Опьянение', mod: -1, hours: 5, icon: 'fa-wine-glass', color: '#d09eff' },
    { id: 'stress', name: 'Стресс', mod: -2, hours: 6, icon: 'fa-bolt', color: '#ff9472' },
    { id: 'sick', name: 'Простуда / жар', mod: -2, hours: 36, icon: 'fa-thermometer', color: '#7cc8ff' },
    { id: 'inspired', name: 'Вдохновение', mod: 2, hours: 6, icon: 'fa-sparkles', color: '#62d989' },
    { id: 'focused', name: 'Собранность', mod: 1, hours: 4, icon: 'fa-bullseye', color: '#5cc8ff' },
];

export function pruneExpiredStatuses(st, parseT) {
    const now = parseT(st?.time);
    if (!now || !Array.isArray(st?.ents)) return;
    for (const e of st.ents) {
        if (!Array.isArray(e.statuses) || !e.statuses.length) continue;
        e.statuses = e.statuses.filter(s => {
            if (!s?.until) return true;
            const u = parseT(s.until);
            return !u || now < u;
        });
    }
}

export function statusBonusSum(ent) {
    if (!Array.isArray(ent?.statuses)) return 0;
    return ent.statuses.reduce((acc, s) => acc + (Number(s?.mod) || 0), 0);
}

export function renderStatusChipsHtml(ent, st, { leftStr }) {
    const list = Array.isArray(ent?.statuses) ? ent.statuses : [];
    const chips = list.map((s, idx) => {
        const modStr = Number(s.mod) ? ` (${s.mod > 0 ? `+${s.mod}` : s.mod})` : '';
        const left = s.until ? ` · ${leftStr(st.time, s.until)}` : '';
        return `<span class='hw-st-chip' style='--st-c:${esc(s.color || '#e6b95c')}' title='Клик — снять статус «${esc(s.name)}»' data-act='st-del' data-sti='${idx}'>`
            + `<i class='fa-solid ${esc(s.icon || 'fa-circle-info')}'></i> ${esc(s.name)}${esc(modStr)}${esc(left)} <b>×</b></span>`;
    }).join('');
    return `<div class='hw-st-row'>${chips}<button type='button' class='hw-st-add' data-act='st-add' title='Добавить временный статус (усталость, ранение, вдохновение…)'>+ Статус</button></div>`;
}

export function statusesPromptForNarrator(st) {
    const lines = [];
    for (const e of st?.ents || []) {
        if (!Array.isArray(e.statuses) || !e.statuses.length) continue;
        const txt = e.statuses.map(s => `${s.name}${s.mod ? ` (${s.mod > 0 ? `+${s.mod}` : s.mod})` : ''}${s.until ? ` до ${s.until}` : ''}`).join(', ');
        lines.push(`• ${e.n}: ${txt}`);
    }
    return lines.length ? `[СОСТОЯНИЯ И СТАТУСЫ ПЕРСОНАЖЕЙ (учитывай в самочувствии и действиях)]\n${lines.join('\n')}` : '';
}

export function findClothingAttrKey(ent) {
    const keys=Object.keys(ent?.a||{});
    return keys.find(k=>/^(одежда|экипировка|наряд|одежда и экипировка)$/i.test(k.trim()))||
        keys.find(k=>/одежд|экипиров|наряд|костюм|гардероб/i.test(k)&&!/внешност|параметр|биограф/i.test(k))||'Одежда';
}
const canon=v=>String(v||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
export function legacyLook(row){
    return !!row?.clothKey&&!/одежд|экипиров|костюм|гардероб|наряд/i.test(row.clothKey)||/внешност|параметр/i.test(row?.clothKey||'');
}
export function lookupOutfit(e,index,id){
    if(!Array.isArray(e?.outfits))return null;
    const match=e.outfits[index];
    if(match&&String(match.id??'')===String(id??''))return match;
    return id?e.outfits.find(x=>x?.id===id)||null:null;
}
export function wear(e,row){
    if(!row||legacyLook(row))throw Error('Проверь одежду в старом образе.');
    if(typeof row.cloth==='string'&&row.cloth.trim()){
        e.a??={};
        const k=findClothingAttrKey(e);
        e.a[k]=row.cloth;
        row.clothKey=k;
    }
    e.activeOutfit=row.id;
}
export function putOutfit(e,draft,old=null,apply=false){
    const name=String(draft.name||'').trim().replace(/\s+/g,' ');
    const cloth=String(draft.cloth||'').trim();
    if(!name||name.length>60||(!cloth&&!draft.img))throw Error('Укажи название и добавь одежду или портрет.');
    if(!Array.isArray(e.outfits))e.outfits=[];
    if(old&&!e.outfits.includes(old))throw Error('Список образов изменился.');
    if(e.outfits.some(o=>o&&o!==old&&canon(o.name)===canon(name)))throw Error('Такой образ уже есть. Укажи другое название.');
    const row=old||{};
    row.id||='out_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8);
    Object.assign(row,{name,cloth,clothKey:findClothingAttrKey(e),img:draft.img||''});
    if(!old)e.outfits.push(row);
    if(apply)wear(e,row);
    else if(e.activeOutfit===row.id)delete e.activeOutfit;
    return row;
}
export function dropOutfit(e,row){
    const i=e?.outfits?.indexOf(row)??-1;
    if(!row||i<0)return false;
    e.outfits.splice(i,1);
    if(e.activeOutfit===row.id)delete e.activeOutfit;
    return true;
}
export function renderOutfitsStripHtml(ent) {
    const list=Array.isArray(ent?.outfits)?ent.outfits:[];
    const chips=list.map((o,i)=>{
        if(!o)return '';
        const data=`data-oi="${i}" data-oid="${esc(o.id||'')}"`, name=esc(o.name||'Без названия');
        const preview=imageSrc(o.img);
        return `<span class="hw-look-group${o.id&&ent.activeOutfit===o.id?' on':''}">
            <button type="button" class="hw-out-chip" data-act="outfit-use" ${data} title="${legacyLook(o)?'Проверить старый образ':'Надеть'} · ${name}">${preview?`<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="${esc(preview)}">`:'<i class="fa-solid fa-shirt"></i>'}<span>${name}</span></button>
            <button type="button" data-act="outfit-edit" ${data} title="Изменить образ" aria-label="Изменить · ${name}"><i class="fa-solid fa-pen"></i></button>
            <button type="button" data-act="outfit-delete" ${data} title="Удалить образ" aria-label="Удалить · ${name}"><i class="fa-solid fa-trash-can"></i></button>
        </span>`;
    }).join('');
    return `<div class="hw-out-row"><div class="hw-look-top"><span>Образы</span>
        <button type="button" data-act="outfit-photo" title="Создать образ по референсам"><i class="fa-solid fa-camera"></i> Студия · По фото</button></div>${chips}</div>`;
}
