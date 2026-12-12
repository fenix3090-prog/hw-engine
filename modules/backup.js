// HW Engine v19.0 — единый бэкап и восстановление профиля расширения (настройки, шаблоны, имена, Гримуар)
import { clone } from './utils.js';

export const BACKUP_FORMAT = 'hw-engine-profile-v1';

export function buildProfileBackup(settingsObj) {
    const copy = clone(settingsObj || {});
    const hasKey = !!copy.nanoKey;
    delete copy.nanoKey;
    delete copy.embKey;
    return {
        format: BACKUP_FORMAT,
        version: '21.0',
        exportedAt: new Date().toISOString(),
        omittedNanoKey: hasKey,
        settings: copy,
    };
}

export function downloadProfileBackup(settingsObj) {
    const payload = buildProfileBackup(settingsObj);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `hw-engine-profile-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return payload;
}

export function parseProfileBackup(rawText) {
    const data = JSON.parse(String(rawText || ''));
    if (!data || typeof data !== 'object') throw new Error('Пустой или некорректный файл бэкапа');
    const settings = (data.format === BACKUP_FORMAT && data.settings && typeof data.settings === 'object')
        ? data.settings
        : (data.grimoire || data.scn || data.names ? data : null);
    if (!settings) throw new Error('Файл не похож на бэкап профиля HW Engine');
    return {
        version: data.version || 'unknown',
        exportedAt: data.exportedAt || '',
        settings,
    };
}

export function applyProfileBackup(targetCfg, parsedSettings, options = { keepNanoKey: true, mergeGrimoire: false }) {
    const prevKey = targetCfg.nanoKey || '';
    const prevGrim = Array.isArray(targetCfg.grimoire) ? clone(targetCfg.grimoire) : [];
    const incoming = clone(parsedSettings || {});
    delete incoming.nanoKey;
    delete incoming.embKey;
    Object.assign(targetCfg, incoming);
    if (options.keepNanoKey && prevKey) targetCfg.nanoKey = prevKey;
    if (options.mergeGrimoire && Array.isArray(incoming.grimoire)) {
        const have = new Set(prevGrim.map(x => String(x?.name || '').trim().toLowerCase()));
        for (const it of incoming.grimoire) {
            const nm = String(it?.name || '').trim().toLowerCase();
            if (nm && !have.has(nm)) {
                prevGrim.push(it);
                have.add(nm);
            }
        }
        targetCfg.grimoire = prevGrim;
    }
    return {
        grimoireCount: Array.isArray(targetCfg.grimoire) ? targetCfg.grimoire.length : 0,
        hasScn: !!targetCfg.scn,
        namesCount: Object.keys(targetCfg.names || {}).length,
    };
}
