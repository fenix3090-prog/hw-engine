// HW Engine v20.0 — Детектор повторов и штампов (Anti-Slop) по последним ответам рассказчика

const SLOP_STOP = new Set(
    'и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее кажется сейчас были куда зачем сказать всех никогда сегодня можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между его её его'.split(' ')
);

export function detectRecentCliches(chatList, stripNarrFn) {
    const aiMsgs = (chatList || []).filter(m => m && !m.is_user && !m.is_system).slice(-6);
    if (aiMsgs.length < 2) return [];
    const ngramMsgs = new Map();

    aiMsgs.forEach((m) => {
        const clean = String(stripNarrFn ? stripNarrFn(m.mes || '') : (m.mes || ''))
            .toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/[^а-яa-z\s-]/g, ' ');
        const words = clean.split(/\s+/).filter(w => w.length >= 3);
        const seenHere = new Set();
        for (let i = 0; i < words.length - 1; i++) {
            const w1 = words[i], w2 = words[i + 1];
            if (SLOP_STOP.has(w1) && SLOP_STOP.has(w2)) continue;
            if (w1.length < 4 && w2.length < 4) continue;
            const bi = `${w1} ${w2}`;
            if (!seenHere.has(bi)) {
                seenHere.add(bi);
                ngramMsgs.set(bi, (ngramMsgs.get(bi) || 0) + 1);
            }
            if (i < words.length - 2) {
                const w3 = words[i + 2];
                if (!SLOP_STOP.has(w3) && w3.length >= 4) {
                    const tri = `${w1} ${w2} ${w3}`;
                    if (!seenHere.has(tri)) {
                        seenHere.add(tri);
                        ngramMsgs.set(tri, (ngramMsgs.get(tri) || 0) + 1);
                    }
                }
            }
        }
    });

    const minHits = aiMsgs.length >= 4 ? 3 : 2;
    const picked = [...ngramMsgs.entries()]
        .filter(([, cnt]) => cnt >= minHits)
        .sort((a, b) => (b[1] - a[1]) || (b[0].length - a[0].length))
        .map(([phrase]) => phrase);

    const finalList = [];
    for (const ph of picked) {
        if (finalList.some(existing => existing.includes(ph))) continue;
        finalList.push(ph);
        if (finalList.length >= 12) break;
    }
    return finalList;
}

export function buildAntiSlopPrompt(chatList, stripNarrFn) {
    const cliches = detectRecentCliches(chatList, stripNarrFn);
    if (!cliches.length) return '';
    return `[АНТИ-ПОВТОРЫ (Anti-Slop): в последних ответах слишком часто повторялись следующие обороты — ИЗБЕГАЙ их в этом ходе, заменяй свежими синонимами и новыми действиями: «${cliches.join('», «')}».]`;
}
