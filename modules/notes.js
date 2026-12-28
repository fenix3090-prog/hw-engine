// HW Engine v19.4 — Блокнот игрока (с опцией передачи рассказчику) и Быстрые макросы действий
import { esc } from './utils.js';

export function ensurePlayerNotes(chatMetadata) {
    if (!chatMetadata) return { text: '', inject: false, updatedAt: '' };
    if (!chatMetadata.hw_notes || typeof chatMetadata.hw_notes !== 'object') {
        chatMetadata.hw_notes = { text: '', inject: false, updatedAt: '' };
    }
    return chatMetadata.hw_notes;
}

export function notesPromptForNarrator(chatMetadata) {
    const n = chatMetadata?.hw_notes;
    if (!n || !n.inject || !String(n.text || '').trim()) return '';
    return `[ЗАМЕТКИ И ПЛАНЫ ИГРОКА (учитывай как фон и намерения {{user}} без прямого цитирования):\n${String(n.text).trim().slice(0, 1200)}]`;
}

export const DEFAULT_MACROS = [
    { id: 'mc_1', title: 'Осмотреть окружение', text: 'Осматриваюсь вокруг, подмечая детали обстановки, выходы, запахи и настроение присутствующих.', autoSend: false },
    { id: 'mc_2', title: 'Проверить ауры / магию', text: 'Сосредотачиваюсь и проверяю пространство, вещи и присутствующих на наличие скрытых чар, рун и магического фона.', autoSend: false },
    { id: 'mc_3', title: 'Скрытно прислушаться', text: 'Замираю в стороне и незаметно прислушиваюсь к разговорам и звукам поблизости.', autoSend: false },
];

export function renderMacrosHtml(macros) {
    if (!macros.length) return `<p class='hw-ed-note'>Макросов пока нет. Добавьте свои частые действия или сгенерируйте идеи через ИИ.</p>`;
    return `<div class='hw-diff-list'>` + macros.map((m, idx) =>
        `<div class='hw-diff-card'>`
        + `<div class='hw-diff-hd'><b>${esc(m.title)}</b>`
        + `<span class='hw-sv-btns'>`
        + `<button type='button' class='hw-cmd-btn' data-mcact='fill' data-mci='${idx}' title='Вставить в поле ввода для правки'>В ввод</button>`
        + `<button type='button' class='hw-cmd-btn util' data-mcact='send' data-mci='${idx}' title='Отправить сразу'>Отправить</button>`
        + `<button type='button' class='hw-cmd-fill' data-mcact='del' data-mci='${idx}' title='Удалить'><i class='fa-solid fa-trash-can'></i></button>`
        + `</span></div>`
        + `<div class='hw-diff-row'><small>${esc(m.text)}</small></div>`
        + `</div>`
    ).join('') + `</div>`;
}
