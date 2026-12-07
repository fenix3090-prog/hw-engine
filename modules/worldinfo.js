// HW Engine v20.0 — Экспорт карточек HW Engine в формат книги World Info / Lorebook SillyTavern
import { firstWord, stem } from './utils.js';

export function buildWorldInfoBook(st, bookName, { sub }) {
    const entries = {};
    let uid = 0;
    const addEntry = (comment, keys, content, order = 100, constant = false) => {
        const cleanKeys = [...new Set((keys || []).map(k => String(k || '').trim()).filter(k => k.length >= 2))];
        entries[String(uid)] = {
            uid,
            key: cleanKeys,
            keysecondary: [],
            comment: String(comment || '').slice(0, 120),
            content: sub(String(content || '').trim()),
            constant: !!constant,
            vectorized: false,
            selective: true,
            selectiveLogic: 0,
            addMemo: true,
            order,
            position: 0,
            disable: false,
            excludeRecursion: false,
            preventRecursion: false,
            delayUntilRecursion: false,
            probability: 100,
            useProbability: true,
            depth: 4,
            group: '',
            groupOverride: false,
            groupWeight: 100,
            scanDepth: null,
            caseSensitive: false,
            matchWholeWords: false,
            useGroupScoring: false,
            automationId: '',
            role: 0,
            sticky: 0,
            cooldown: 0,
            delay: 0,
        };
        uid++;
    };

    for (const e of st?.ents || []) {
        const fw = firstWord(e.n);
        const stw = stem(e.n);
        const keys = [e.n, fw, stw].filter(Boolean);
        const lines = [`[${e.g}: ${e.n}]`];
        if (e.holder) lines.push(`Носитель: ${e.holder}`);
        if (e.locKey) lines.push(`Место: ${e.locKey}`);
        for (const [k, v] of Object.entries(e.a || {})) {
            if (String(v ?? '').trim()) lines.push(`${k}: ${String(v).trim()}`);
        }
        addEntry(`${e.g} · ${e.n}`, keys, lines.join('\n'), e.p ? 10 : (e.g === 'Characters' ? 30 : 50), !!e.p);
    }

    for (const f of st?.factions || []) {
        addEntry(`Фракция · ${f.name}`, [f.name, firstWord(f.name)], `Фракция ${f.name}. Репутация: ${f.rep || 0} (${f.status || 'нейтрально'}). ${f.note || ''}`, 60, false);
    }

    return {
        name: String(bookName || 'HW Engine World Info').trim(),
        entries,
    };
}

export function downloadWorldInfoBook(st, bookName, helpers) {
    const book = buildWorldInfoBook(st, bookName, helpers);
    const blob = new Blob([JSON.stringify(book, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.name.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]+/g, '_').slice(0, 40) || 'hw_worldinfo'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return Object.keys(book.entries).length;
}
