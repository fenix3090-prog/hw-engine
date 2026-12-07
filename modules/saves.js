// HW Engine v19.4 — Слоты сохранения состояния мира (чекпоинты RPG)
import { esc, clone } from './utils.js';

export function getSavesList(chatMetadata) {
    const list = chatMetadata?.hw_saves;
    return Array.isArray(list) ? list : [];
}

export function createSaveEntry(st, name, msgCount = 0) {
    return {
        id: 'sv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        name: String(name || 'Сохранение').trim().slice(0, 80),
        savedAt: new Date().toISOString(),
        gameTime: String(st?.time || ''),
        loc: String(st?.loc || ''),
        entsCount: Array.isArray(st?.ents) ? st.ents.length : 0,
        msgCount: Number(msgCount) || 0,
        state: clone(st),
    };
}

export function renderSavesHtml(saves, { stamp }) {
    if (!saves.length) {
        return `<p class='hw-ed-note'>Сохранённых точек мира пока нет. Нажмите «Сохранить текущее состояние», чтобы создать чекпоинт перед важным выбором.</p>`;
    }
    return `<div class='hw-diff-list'>` + saves.map((sv, idx) => {
        const dt = sv.savedAt ? sv.savedAt.slice(0, 16).replace('T', ' ') : '';
        return `<div class='hw-diff-card'>`
            + `<div class='hw-diff-hd'><b><i class='fa-solid fa-floppy-disk'></i> ${esc(sv.name)}</b>`
            + `<span class='hw-sv-btns'>`
            + `<button type='button' class='hw-cmd-btn' data-svact='load' data-svi='${idx}' title='Восстановить карточки и мир из этого сохранения'>Загрузить</button>`
            + `<button type='button' class='hw-cmd-fill' data-svact='export' data-svi='${idx}' title='Скачать JSON'><i class='fa-solid fa-download'></i></button>`
            + `<button type='button' class='hw-cmd-fill' data-svact='del' data-svi='${idx}' title='Удалить'><i class='fa-solid fa-trash-can'></i></button>`
            + `</span></div>`
            + `<div class='hw-diff-row'><small>Игровое время: <b>${esc(stamp(sv.gameTime))}</b>${sv.loc ? ` · ${esc(sv.loc)}` : ''} · Карточек: ${sv.entsCount} · Сообщений: ${sv.msgCount} · Создано: ${esc(dt)}</small></div>`
            + `</div>`;
    }).join('') + `</div>`;
}
