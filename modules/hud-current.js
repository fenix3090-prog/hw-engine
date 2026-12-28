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
            icon: hero ? 'fa-crown' : (companion ? 'fa-paw' : 'fa-user')});
    }
    return roster;
}

// Use the original v26.5 clock, location, weather and scene-chip styles.
// Markup from game data never becomes an action or an arbitrary icon class.
const glyph = (icon, family = 'solid') => `<i class="fa-${family} ${icon}" aria-hidden="true"></i>`;
const statusIcons = {idle:'fa-hourglass',prose:'fa-feather',accounting:'fa-book-open',image:'fa-image',
    saving:'fa-floppy-disk',unsaved:'fa-triangle-exclamation',partial:'fa-circle-exclamation',error:'fa-triangle-exclamation',verified:'fa-circle-check'};

/** people: [{n, p?, g?, role?}]. Pass phase='verified' only for a confirmed current turn. */
export function renderCurrentHud(input = {}, minimized = false) {
    const date = clean(input.date), clock = clean(input.clock), weather = clean(input.weather), place = clean(input.place);
    const day = Number.isSafeInteger(input.day) && input.day > 0 ? `День ${input.day}` : '';
    const dateText = [date, day].filter(Boolean).join(' · ') || 'Дата не указана';
    const token = clean(input.weatherIcon), weatherIcon = /^fa-[a-z]+(?:-[a-z]+)*$/u.test(token) ? token : 'fa-cloud';
    const time = `<div class="hw-time hw-now-clock"><button type="button" class="hw-now-time" data-act="time" data-hw-now-key="time" title="Изменить игровое время">${glyph('fa-clock','regular')} <b class="hw-now-hour">${esc(clock || '—')}</b> <span>${esc(dateText)}</span></button>`
        + (weather ? `<button type="button" class="hw-w-chip" data-act="weather" data-hw-now-key="weather" title="Изменить погоду" aria-label="Погода: ${esc(weather)}">${glyph(weatherIcon)} ${esc(weather)}</button>` : '') + '</div>';
    if (minimized) return time;
    const roster = rosterOf(input.people), phase = phaseText.has(input.phase) ? input.phase : 'idle';
    const names = roster.map(({name,role,icon}) => `<li><button type="button" class="hw-now-person" data-hw-now-key="person" data-act="goto" data-ent="${esc(name)}" aria-label="Открыть карточку: ${esc(name)} (${esc(role)})">${glyph(icon)}<span class="hw-now-name">${esc(name)}</span><small>${esc(role)}</small></button></li>`).join('');
    const preview = roster.slice(0,2).map(p=>p.name).join(', ') + (roster.length > 2 ? ` +${roster.length - 2}` : '');
    return `<section class="hw-now" aria-label="Сейчас">${time}`
        + `<div class="hw-hud-loc"><i class="fa-solid fa-location-dot" aria-hidden="true"></i><span title="${esc(place)}">${esc(place || 'Не указано')}</span>`
        + (place && input.canCreatePlace === true ? `<button type="button" class="hw-loc-mkbtn" data-act="make-cur-loc" data-hw-now-key="new-place" title="Создать карточку текущей локации">${glyph('fa-plus')} Карточка</button>` : '') + '</div>'
        + (names ? `<details data-hw-now-roster><summary data-hw-now-key="roster">${glyph('fa-users')} <b class="hw-now-count">В сцене: ${roster.length}</b> <span class="hw-now-preview" aria-hidden="true">${esc(preview)}</span>${glyph('fa-chevron-down')}</summary><ul>${names}</ul></details>` : `<p class="hw-now-empty">${glyph('fa-users')} Участники сцены не указаны</p>`)
        + `<p class="hw-now-status" data-phase="${phase}" role="status" aria-atomic="true">${glyph(statusIcons[phase])} <span class="hw-now-k">Ход</span> ${phaseText.get(phase)}</p></section>`;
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
