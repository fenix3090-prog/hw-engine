// HW Engine v19.2 — Универсальный блок ИИ-заполнения для всех редакторов, шаблонов, сценариев и таймеров
import { esc } from './utils.js';

export function renderAiFillBox({ key, title = 'Поле для ИИ — автозаполнение', placeholder = 'Опишите пожелание…', hint = 'ИИ сам заполнит поля формы по вашему описанию.', btnLabel = 'Заполнить (ИИ)' }) {
    return `<div class='hw-gr-aibox' data-aibox='${esc(key)}'>`
        + `<label><i class='fa-solid fa-wand-magic-sparkles'></i> ${esc(title)}</label>`
        + `<textarea class='text_pole' rows='2' data-aiwish='${esc(key)}' placeholder='${esc(placeholder)}'></textarea>`
        + `<div class='hw-gr-aibar'><small>${esc(hint)}</small>`
        + `<button type='button' class='menu_button hw-text-action hw-gr-aibtn' data-aigo='${esc(key)}'><i class='fa-solid fa-wand-magic-sparkles'></i> ${esc(btnLabel)}</button>`
        + `</div></div>`;
}

export function bindAiFillBox(rootEl, key, handler, toastFn) {
    const btn = rootEl.querySelector(`[data-aigo='${key}']`);
    if (!btn) return;
    btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        const wishEl = rootEl.querySelector(`[data-aiwish='${key}']`);
        const wish = String(wishEl?.value || '').trim();
        const orig = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = `<i class='fa-solid fa-spinner fa-spin'></i> Генерирую…`;
        try {
            await handler(wish);
        } catch (e) {
            toastFn?.('error', 'ИИ не смог заполнить форму: ' + (e?.message || e));
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
        }
    });
}
