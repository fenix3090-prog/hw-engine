// HW Engine v27.0 — единый бэкап и переносимые профили игр (без API-ключей)
import { clone } from './utils.js';

export const BACKUP_FORMAT = 'hw-engine-profile-v1';
export const GAME_PROFILE_FORMAT = 'hw-engine-game-profile-v27';

// Ранее импортированные профили могли включать вложенные копии настроек.
// Работаем только с копией и сохраняем содержимое карточек и шаблонов.
function portableSettings(settings) {
    const copy = clone(settings || {});
    const queue = [copy], seen = new Set();
    while (queue.length) {
        const node = queue.pop();
        if (!node || typeof node !== 'object' || seen.has(node)) continue;
        seen.add(node);
        delete node.nanoKey;
        delete node.embKey;
        delete node.apiKey;
        if (node.freeGame) queue.push(node.freeGame);
        if (Array.isArray(node.userProfiles)) {
            for (const profile of node.userProfiles) queue.push(profile, profile?.data);
        }
    }
    return copy;
}

export function buildProfileBackup(settingsObj, meta = {}) {
    const copy = portableSettings(settingsObj);
    const hasKey = !!settingsObj?.nanoKey;
    return {
        format: meta.singleProfile ? GAME_PROFILE_FORMAT : BACKUP_FORMAT,
        version: '27.3.2',
        profileName: meta.profileName || '',
        description: meta.description || '',
        exportedAt: new Date().toISOString(),
        omittedNanoKey: hasKey,
        settings: copy,
    };
}

export function downloadProfileBackup(settingsObj, meta = {}) {
    const payload = buildProfileBackup(settingsObj, meta);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    const slug = meta.profileName
        ? String(meta.profileName).toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 42)
        : '';
    a.href = url;
    a.download = slug ? `profile_${slug}.json` : `hw-engine-profile-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return payload;
}

export function parseProfileBackup(rawText) {
    const data = JSON.parse(String(rawText || ''));
    if (!data || typeof data !== 'object') throw new Error('Пустой или некорректный файл профиля');
    const isWrapped = (data.format === BACKUP_FORMAT || data.format === GAME_PROFILE_FORMAT)
        && data.settings && typeof data.settings === 'object';
    const settings = isWrapped
        ? data.settings
        : (data.grimoire || data.scn || data.names || data.imgTypes || data.stBindMode ? data : null);
    if (!settings || Array.isArray(settings)) throw new Error('Файл не похож на профиль или бэкап HW Engine');
    return {
        format: data.format || BACKUP_FORMAT,
        version: data.version || 'unknown',
        profileName: String(data.profileName || settings?.scn?.title || '').trim(),
        description: String(data.description || '').trim(),
        exportedAt: data.exportedAt || '',
        settings: portableSettings(settings),
    };
}

export function applyProfileBackup(targetCfg, parsedSettings, options = { keepNanoKey: true, mergeGrimoire: false, validProfileIds: null }) {
    const prevKey = targetCfg.nanoKey || '';
    const prevEmbKey = targetCfg.embKey || '';
    const prevProfileId = targetCfg.profileId || '';
    const prevImgProfileId = targetCfg.imgProfileId || '';
    const prevUserProfiles = Array.isArray(targetCfg.userProfiles) ? clone(targetCfg.userProfiles) : [];
    const prevGrim = Array.isArray(targetCfg.grimoire) ? clone(targetCfg.grimoire) : [];
    const incoming = portableSettings(parsedSettings);
    if (Array.isArray(options.validProfileIds) && options.validProfileIds.length) {
        if (incoming.profileId && !options.validProfileIds.includes(String(incoming.profileId))) {
            incoming.profileId = prevProfileId;
        }
        if (incoming.imgProfileId && !options.validProfileIds.includes(String(incoming.imgProfileId))) {
            incoming.imgProfileId = prevImgProfileId;
        }
    }
    if (options.preserveUserProfiles) {
        incoming.userProfiles = prevUserProfiles;
    }
    Object.assign(targetCfg, incoming);
    if (options.keepNanoKey) {
        if (prevKey) targetCfg.nanoKey = prevKey;
        if (prevEmbKey) targetCfg.embKey = prevEmbKey;
    }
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
    targetCfg.modMap = false;
    return {
        grimoireCount: Array.isArray(targetCfg.grimoire) ? targetCfg.grimoire.length : 0,
        hasScn: !!targetCfg.scn,
        namesCount: Object.keys(targetCfg.names || {}).length,
    };
}
