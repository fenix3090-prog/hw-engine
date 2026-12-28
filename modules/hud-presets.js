// HW Engine v27.0 — Вкладки пресетов иконок в левом окне (HUD) с перестановкой иконок и вкладок
import { esc, clone } from './utils.js';

export const DEFAULT_HUD_TABS = [
    {
        id: 'ht_main',
        name: 'Основное',
        icons: ['update', 'sync', 'undo-diff', 'world-search', 'director', 'mind-read', 'advisor', 'ooc-console', 'matrix', 'rel-graph', 'memory', 'settings'],
    },
    {
        id: 'ht_sim',
        name: 'Мир и RPG',
        icons: ['tactical', 'base', 'secrets', 'world-tick', 'encounter', 'fate', 'calendar', 'eco', 'lore', 'codex', 'timeline', 'saves', 'volume', 'notes', 'macros', 'stats', 'recap', 'doctor', 'wi-export'],
    },
    {
        id: 'ht_media',
        name: 'Медиа и вид',
        icons: ['scene', 'bg', 'nometa', 'music', 'zen', 'fullscreen', 'notop', 'help', 'settings'],
    },
];

export function ensureHudTabs(s, allToolDefs) {
    const validIds = new Set((allToolDefs || []).map(x => x.id).filter(id => id !== 'map'));
    if (!Array.isArray(s.hudTabs) || !s.hudTabs.length) {
        const hidden = new Set(Array.isArray(s.hudHiddenBtns) ? s.hudHiddenBtns : []);
        const tabs = clone(DEFAULT_HUD_TABS);
        if (hidden.size) {
            for (const tab of tabs) {
                tab.icons = tab.icons.filter(id => id === 'settings' || !hidden.has(id));
            }
        }
        s.hudTabs = tabs;
        s._hudMigratedOoc = true;
    } else if (!s._hudMigratedOoc && validIds.has('ooc-console')) {
        const hasOoc = s.hudTabs.some(t => Array.isArray(t?.icons) && t.icons.includes('ooc-console'));
        if (!hasOoc) {
            const mainTab = s.hudTabs.find(t => t.id === 'ht_main') || s.hudTabs[0];
            if (mainTab) {
                mainTab.icons = Array.isArray(mainTab.icons) ? mainTab.icons : [];
                const advIdx = mainTab.icons.indexOf('advisor');
                if (advIdx >= 0) mainTab.icons.splice(advIdx + 1, 0, 'ooc-console');
                else mainTab.icons.push('ooc-console');
            }
        }
        s._hudMigratedOoc = true;
    }
    for (const tab of s.hudTabs) {
        tab.id = String(tab.id || ('ht_' + Math.random().toString(36).slice(2, 7)));
        tab.name = String(tab.name || 'Вкладка').trim().slice(0, 24);
        tab.icons = [...new Set((Array.isArray(tab.icons) ? tab.icons : []).filter(id => validIds.has(id)))];
    }
    if (!s.hudTabs.some(t => t.id === s.hudActiveTab)) {
        s.hudActiveTab = s.hudTabs[0].id;
    }
    return s.hudTabs;
}

export function getActiveHudTab(s, allToolDefs) {
    const tabs = ensureHudTabs(s, allToolDefs);
    return tabs.find(t => t.id === s.hudActiveTab) || tabs[0];
}

export function moveArrayItem(arr, fromIdx, toIdx) {
    if (!Array.isArray(arr) || fromIdx < 0 || toIdx < 0 || fromIdx >= arr.length || toIdx >= arr.length || fromIdx === toIdx) return false;
    const [item] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, item);
    return true;
}

export function renderHudTabBar(tabs, activeId) {
    if (!tabs || tabs.length <= 1) return '';
    return `<div class='hw-hud-tabs'>`
        + tabs.map(t => `<button type='button' class='${t.id === activeId ? 'on' : ''}' data-act='hud-tab' data-htab='${esc(t.id)}' title='Вкладка иконок «${esc(t.name)}»'>${esc(t.name)}</button>`).join('')
        + `</div>`;
}
