// A read-only view. The host resolves current-scene membership and save receipts.
// This module never reads chat history, mutates world data, or calls a model.
import { esc } from './utils.js';

const phaseText = new Map([
    ['idle', 'Ожидание хода'], ['prose', 'Рассказчик пишет…'],
    ['accounting', 'Обновление карточек…'], ['image', 'Создание изображения…'],
    ['saving', 'Сохранение хода…'], ['unsaved', 'Сохранение не подтверждено'],
    ['partial', 'Учёт частичный: проверьте пропуски'], ['error', 'Ошибка обработки хода'],
    ['verified', 'Ход сохранён'],
]);
const clean = value => typeof value === 'string' ? value.trim() : '';

function rosterOf(people) {
    const roster = [], seen = new Set();
    for (const entity of Array.isArray(people) ? people : []) {
        const name = clean(entity?.n);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        const hero = entity.p === true, companion = entity.g === 'Спутники и творения';
        roster.push({name, role: hero ? 'Герой' : clean(entity.role) || (companion ? 'Спутник' : 'Персонаж'),
            symbol: hero ? '◆' : (companion ? '◇' : '●')});
    }
    return roster;
}

/** people: [{n, p?, g?, role?}]. Pass phase='verified' only for a confirmed current turn. */
export function renderCurrentHud(input = {}) {
    const roster = rosterOf(input.people), phase = phaseText.has(input.phase) ? input.phase : 'idle';
    const date = clean(input.date), clock = clean(input.clock), weather = clean(input.weather), place = clean(input.place);
    const day = Number.isSafeInteger(input.day) && input.day > 0 ? `День ${input.day}` : '';
    const dateText = [day, date].filter(Boolean).join(' · ') || 'Дата не указана';
    const names = roster.map(({name,role,symbol}) => `<li><button type="button" class="hw-now-person" data-hw-now-key="person" data-act="goto" data-ent="${esc(name)}" aria-label="Открыть карточку: ${esc(name)} (${esc(role)})"><span class="hw-now-mark" aria-hidden="true">${symbol}</span><span class="hw-now-name">${esc(name)}</span><span class="hw-now-role">${esc(role)}</span></button></li>`).join('');
    return `<section class="hw-now" aria-label="Сейчас"><h3>Сейчас</h3>`
        + `<button type="button" class="hw-now-time" data-act="time" data-hw-now-key="time" title="Изменить игровое время"><strong>${esc(clock || '—')}</strong><span>${esc(dateText)}</span></button>`
        + `<div class="hw-now-location"><span class="hw-now-k">Место</span><span>${esc(place || 'Не указано')}</span>`
        + (place && input.canCreatePlace === true ? `<button type="button" data-act="make-cur-loc" data-hw-now-key="new-place">Создать карточку места</button>` : '') + `</div>`
        + (weather ? `<button type="button" class="hw-now-weather" data-act="weather" data-hw-now-key="weather" title="Изменить погоду"><span class="hw-now-k">Погода</span> ${esc(weather)}</button>` : '')
        + (names ? `<details data-hw-now-roster><summary data-hw-now-key="roster">В сцене: ${roster.length}</summary><ul>${names}</ul></details>` : `<p class="hw-now-empty">Участники сцены не указаны</p>`)
        + `<p class="hw-now-status" data-phase="${phase}" role="status" aria-atomic="true"><span class="hw-now-k">Ход</span> ${phaseText.get(phase)}</p></section>`;
}

/** Save disclosure/focus immediately before the host replaces its panel children.
 * Restores by fixed key + exact entity name, never a selector made from game text. */
export function rememberCurrentHud(root) {
    const hud = root?.querySelector('.hw-now');
    if (!hud) return () => {};
    const active = root.ownerDocument?.activeElement;
    const button = active && hud.contains(active) ? active.closest('[data-hw-now-key]') : null;
    const key = button?.dataset.hwNowKey, ent = button?.dataset.ent;
    const previous = hud.querySelector('[data-hw-now-roster]');
    const open = previous?.open === true;
    const scrollTop = open ? previous.querySelector('ul')?.scrollTop || 0 : 0;
    return () => {
        const next = root.querySelector('.hw-now');
        if (!next) return;
        const roster = next.querySelector('[data-hw-now-roster]');
        if (roster && open) {
            roster.open = true;
            const list = roster.querySelector('ul');
            if (list && scrollTop) list.scrollTop = scrollTop;
        }
        if (!key) return; // A background update must never steal focus from the chat.
        const elements = Array.from(next.querySelectorAll('[data-hw-now-key]'));
        const match = elements.find(el => el.dataset.hwNowKey === key && el.dataset.ent === ent);
        const fallback = elements.find(el => el.dataset.hwNowKey === 'roster') || elements.find(el => el.dataset.hwNowKey === 'time');
        (match || fallback)?.focus({preventScroll:true});
    };
}
