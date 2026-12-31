// HW Engine v20.6 — Дерево и журнал базы / организации: роли NPC, постройки, бонусы и суточный баланс
import { esc } from './utils.js';

export const BASE_ROLES = [
    'Управляющий', 'Кузнец', 'Алхимик', 'Разведчик', 'Лекарь',
    'Охрана', 'Хозяйство / Повар', 'Ремесленник', 'Советник', 'Обучение',
];

export function ensureBaseData(st) {
    if (!st.base || typeof st.base !== 'object') {
        st.base = { name: 'Основная база', roster: [], buildings: [], lastTickDate: '' };
    }
    st.base.roster = Array.isArray(st.base.roster) ? st.base.roster : [];
    st.base.buildings = Array.isArray(st.base.buildings) ? st.base.buildings : [];
    return st.base;
}

export function computeBaseDailyNet(st) {
    const b = ensureBaseData(st);
    let income = 0, upkeep = 0;
    for (const r of b.roster) upkeep += Math.max(0, Number(r.dailyCost) || 0);
    for (const bl of b.buildings) {
        income += Math.max(0, Number(bl.dailyIncome) || 0);
        upkeep += Math.max(0, Number(bl.dailyCost) || 0);
    }
    return { income, upkeep, net: income - upkeep };
}

export const baseUnit=st=>String(st?.eco?.unit||'').trim()||'сер.';
export function applyBaseDailyTick(st, ensureEconomy) {
    const b = ensureBaseData(st);
    const curDate = String(st?.time || '').slice(0, 10);
    if (!curDate || b.lastTickDate === curDate) return null;
    if (!b.roster.length && !b.buildings.length) return null;
    const { income, upkeep, net } = computeBaseDailyNet(st);
    b.lastTickDate = curDate;
    if (net !== 0) {
        const eco = ensureEconomy(st);
        if(eco.unit){
            eco.balance=Math.max(0,(Number(eco.balance)||0)+net);
            return {date:curDate,income,upkeep,net};
        }
        // Keep the original coin exchange rate for existing multi-denomination games.
        let totalSilver = eco.gold * 10 + eco.silver + net;
        if (totalSilver < 0) totalSilver = 0;
        eco.gold = Math.floor(totalSilver / 10);
        eco.silver = totalSilver % 10;
    }
    return { date: curDate, income, upkeep, net };
}

export function basePromptForNarrator(st) {
    const b = ensureBaseData(st);
    if (!b.roster.length && !b.buildings.length) return '';
    const lines = [`[БАЗА И ОРГАНИЗАЦИЯ: ${b.name || 'База'}]`];
    if (b.roster.length) {
        lines.push('• Распределение персонала: ' + b.roster.map(r => `${r.name} — ${r.role}${r.task ? ` (${r.task})` : ''}`).join('; '));
    }
    if (b.buildings.length) {
        lines.push('• Постройки и бонусы: ' + b.buildings.map(bl => `${bl.name} ур.${bl.level || 1}${bl.bonus ? ` [${bl.bonus}]` : ''}`).join('; '));
    }
    const { income, upkeep, net } = computeBaseDailyNet(st);
    if (income || upkeep) lines.push(`• Суточный баланс базы: доход ${income} ${baseUnit(st)}, содержание ${upkeep} ${baseUnit(st)} (итог ${net >= 0 ? `+${net}` : net} ${baseUnit(st)}/день)`);
    return lines.join('\n');
}
