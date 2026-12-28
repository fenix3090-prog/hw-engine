export const NON_ROOM_META_RE = /^(?:входит в|где|адрес|установки и внушения|зачарования и печати|родитель|местоположение|локация|расположение и окружение|облик(?:\s+и\s+устав)?|общее(?:\s+описание)?|описание(?:\s+и\s+свойства|\s+и\s+возраст)?|расположение(?:\s+и\s+облик)?|владелец(?:\s+и\s+место)?|состояние(?:\s+и\s+место)?|особенности|статус(?:\s+и\s+прогресс)?|обитатели(?:\s+и\s+опасност(?:и|ь))?|опасности|тайники(?:,\s*вещи\s+и\s+люди)?|вещи\s+и\s+люди|инвентарь|заметки|история|атмосфера|чары(?:\s+и\s+руны)?|руны(?:\s+и\s+защита)?|защита|устав|прогресс|содержимое|секреты|связи|характер|цели|примечания)$/i;
// HW Engine v19.3 — Конструктор поэтажных планов для любой базы / локации игрока
import { esc } from './utils.js';

export function buildFloorsFromLocEnt(locEnt) {
    const floors = new Map();
    for (const [k, v] of Object.entries(locEnt?.a || {})) {
        const cleanK = String(k || '').trim();
        if (!cleanK) continue;
        const parts = cleanK.split(/\s+\/\s+/);
        if (NON_ROOM_META_RE.test(parts[0]) || NON_ROOM_META_RE.test(parts.at(-1))) continue;
        const floor = parts.length > 2 ? parts.slice(0,2).join(' / ') : parts.length > 1 ? parts[0].trim() : 'Основной план';
        const room = parts.length > 1 ? parts.slice(parts.length>2?2:1).join(' / ').trim() : cleanK;
        if (!floors.has(floor)) floors.set(floor, []);
        floors.get(floor).push({ key: cleanK, room, desc: String(v ?? '').trim() });
    }
    if (!floors.size) {
        floors.set('1-й этаж', [{ key: '1-й этаж / Общий зал', room: 'Общий зал', desc: 'Основное помещение локации.' }]);
    }
    return floors;
}

export function renderFloorPlanSvg(locName, floorName, rooms, occupantsByRoomKey = new Map(), tokens=null) {
    const W = 620;
    const cols = rooms.length <= 2 ? Math.max(1, rooms.length) : (rooms.length <= 6 ? 3 : 4);
    const rows = Math.max(1, Math.ceil(rooms.length / cols));
    const pad = 22, gap = 14;
    const cellW = Math.floor((W - pad * 2 - gap * (cols - 1)) / cols);
    const cellH = 112;
    const H = pad * 2 + rows * cellH + (rows - 1) * gap + 28;

    const rects = rooms.map((rm, idx) => {
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        const x = pad + c * (cellW + gap);
        const y = 30 + pad + r * (cellH + gap);
        const tagsCnt = (rm.desc.match(/\[[^\[\]\n]+:[^\[\]\n]+\]/g) || []).length;
        const occ = occupantsByRoomKey.get(rm.ref||rm.key) || [];
        const occStr = tokens?'':occ.slice(0, 3).join(', ') + (occ.length > 3 ? ` +${occ.length - 3}` : '');
        const trim=(v,n)=>v.length>n?v.slice(0,n-1)+'…':v;
        const titleShort=trim(rm.room,Math.floor((cellW-(tagsCnt?48:18))/7.5));
        const subtitle=rm.section||rm.desc.replace(/\s+/g,' ');
        const action=rm.generated?'':`data-fpkey='${esc(rm.key)}' style='cursor:pointer'`;
        return `<g class='hw-fp-room' ${action}><title>${esc([rm.section,rm.room].filter(Boolean).join(' · '))}</title>`
            + `<rect x='${x}' y='${y}' width='${cellW}' height='${cellH}' rx='10' fill='rgba(36,33,38,0.92)' stroke='rgba(230,185,92,0.55)' stroke-width='1.5'/>`
            + `<text x='${x + 10}' y='${y + 22}' fill='#f7e1a5' font-size='13' font-weight='700'>${esc(titleShort)}</text>`
            + (tagsCnt ? `<text x='${x + cellW - 10}' y='${y + 22}' text-anchor='end' fill='#5cc8ff' font-size='11' font-weight='700'>✦ ${tagsCnt}</text>` : '')
            + `<text x='${x + 10}' y='${y + 44}' fill='#bdb6aa' font-size='10.5'>${esc(trim(subtitle,Math.floor((cellW-20)/6)))}</text>`
            + (tokens&&occ.length?tokens(occ,x+Math.round(cellW/2),y+cellH-24):occStr ? `<text x='${x + 10}' y='${y + cellH - 12}' fill='#7ef0a6' font-size='11' font-weight='600'>● ${esc(occStr)}</text>` : `<text x='${x + 10}' y='${y + cellH - 12}' fill='#77726b' font-size='10'>пусто</text>`)
            + `</g>`;
    }).join('');

    return `<svg viewBox='0 0 ${W} ${H}' class='hw-fp-svg' xmlns='http://www.w3.org/2000/svg'>`
        + `<rect x='0' y='0' width='${W}' height='${H}' rx='12' fill='#151418' stroke='rgba(255,255,255,0.08)'/>`
        + `<text x='${pad}' y='24' fill='#e6b95c' font-size='13' font-weight='700'>${esc(locName)} · ${esc(floorName)}</text>`
        + rects
        + `</svg>`;
}
