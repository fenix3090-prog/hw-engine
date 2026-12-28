// HW Engine v20.5 — Межчатовый Кодекс (перенос NPC/предметов/локаций между чатами) и экспорт досье персонажа в HTML
import { esc, clone } from './utils.js';

export function ensureCodex(s) {
    if (!Array.isArray(s.codex)) s.codex = [];
    return s.codex;
}

export function saveEntToCodex(s, ent, imgUrl = '') {
    const list = ensureCodex(s);
    const copy = clone(ent);
    delete copy.p;
    const entry = {
        id: 'cx_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
        name: copy.n,
        group: copy.g || 'Characters',
        img: imgUrl || copy.img || '',
        savedAt: new Date().toISOString().slice(0, 10),
        ent: copy,
    };
    const idx = list.findIndex(x => x.name.toLowerCase() === entry.name.toLowerCase() && x.group === entry.group);
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    if (list.length > 200) s.codex = list.slice(0, 200);
    return entry;
}

export function renderCodexHtml(list, filter = 'all', query = '') {
    const q = String(query || '').trim().toLowerCase();
    const flt = (list || []).filter(x => {
        if (filter !== 'all' && x.group !== filter) return false;
        if (q && !`${x.name} ${x.group} ${Object.values(x.ent?.a || {}).join(' ')}`.toLowerCase().includes(q)) return false;
        return true;
    });
    if (!flt.length) {
        return `<p class='hw-ed-note'>В Межчатовом Кодексе пока нет записей под этот фильтр. Нажмите «В Кодекс» внутри любой карточки персонажа, предмета или локации.</p>`;
    }
    return `<div class='hw-diff-list'>` + flt.map((x) => {
        const realIdx = list.indexOf(x);
        const av = x.img ? `<span class='hw-mini-av'><img src='${esc(x.img)}' referrerpolicy='no-referrer' alt=''></span>` : `<span class='hw-mini-av'><b>${esc((x.name[0] || '?').toUpperCase())}</b></span>`;
        const preview = Object.values(x.ent?.a || {}).find(v => String(v || '').trim()) || '';
        return `<div class='hw-diff-card'>`
            + `<div class='hw-diff-hd'><span style='display:inline-flex;align-items:center;gap:7px'>${av}<b>${esc(x.name)}</b> <span class='hw-ws-bdg'>${esc(x.group)}</span></span>`
            + `<span class='hw-sv-btns'>`
            + `<button type='button' class='hw-cmd-btn' data-cxact='import' data-cxi='${realIdx}'>В этот чат</button>`
            + `<button type='button' class='hw-cmd-fill' data-cxact='del' data-cxi='${realIdx}' title='Удалить из Кодекса'><i class='fa-solid fa-trash-can'></i></button>`
            + `</span></div>`
            + (preview ? `<div class='hw-diff-row'><small>${esc(String(preview).slice(0, 180))}</small></div>` : '')
            + `</div>`;
    }).join('') + `</div>`;
}

export function exportDossierHtml(ent, st, { imgUrl, sub, stamp, carriedItems = [], activeFx = [] }) {
    const title = `Досье — ${ent.n}`;
    const attrsHtml = Object.entries(ent.a || {})
        .filter(([, v]) => String(v ?? '').trim())
        .map(([k, v]) => `<div class="field"><h3>${esc(k)}</h3><p>${esc(sub(String(v))).replace(/\n+/g, '<br>')}</p></div>`)
        .join('\n');
    const stHtml = (ent.statuses || []).length
        ? `<div class="chips">${ent.statuses.map(s => `<span class="chip">${esc(s.name)}${s.mod ? ` (${s.mod > 0 ? `+${s.mod}` : s.mod})` : ''}</span>`).join('')}</div>`
        : '';
    const fxHtml = activeFx.length
        ? `<section><h2>Активные эффекты (${activeFx.length})</h2><ul>${activeFx.map(f => `<li><b>[${esc(f.tag)}] ${esc(f.name)}</b> — ${esc(f.phaseStr || '')}</li>`).join('')}</ul></section>`
        : '';
    const itemsHtml = carriedItems.length
        ? `<section><h2>Вещи при себе (${carriedItems.length})</h2><ul>${carriedItems.map(it => `<li><b>${esc(it.n)}</b></li>`).join('')}</ul></section>`
        : '';
    const memHtml = (ent.mem || []).length
        ? `<section><h2>Личные воспоминания (${ent.mem.length})</h2><ul>${ent.mem.map(m => `<li><b>${esc(stamp(m.t))}</b>${m.pin ? ' ★' : ''}: ${esc(sub(m.s))}</li>`).join('')}</ul></section>`
        : '';

    const html = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{max-width:820px;margin:32px auto;padding:0 20px;font:15px/1.58 system-ui,-apple-system,sans-serif;background:#151418;color:#eae4da}
.head{display:flex;gap:18px;align-items:center;border-bottom:1px solid #333;padding-bottom:16px;margin-bottom:18px}
.head img{width:118px;height:138px;object-fit:cover;object-position:top;border-radius:12px;border:2px solid #e6b95c}
h1{margin:0 0 6px;color:#f6dc96;font-size:24px}h2{color:#e6b95c;font-size:16px;margin:20px 0 8px;border-bottom:1px solid #2a2730;padding-bottom:4px}
h3{margin:0 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#b8b0a2}
.field{background:#1f1d24;border:1px solid #2e2b36;border-radius:10px;padding:10px 13px;margin-bottom:10px}.field p{margin:0;white-space:pre-wrap}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.chip{padding:2px 9px;border-radius:999px;background:rgba(230,185,92,.16);border:1px solid rgba(230,185,92,.45);font-size:12px;color:#fae1a2}
@media print{body{background:#fff;color:#111}.field{background:#f7f7f7;border-color:#ccc}h1,h2{color:#222}}
</style></head><body>
<div class="head">${imgUrl ? `<img src="${esc(imgUrl)}" alt="">` : ''}<div><h1>${esc(ent.n)}</h1><div>Группа: ${esc(ent.g)} · Снимок на ${esc(stamp(st.time))}</div>${stHtml}</div></div>
${attrsHtml}${fxHtml}${itemsHtml}${memHtml}
</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dossier-${ent.n.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]+/g, '_').slice(0, 36)}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}
