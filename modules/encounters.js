// HW Engine v20.6 — События-перекрёстки / Случайные встречи в пути

const FALLBACK_SEEDS = {
    day: [
        'На обочине стоит сломанная телега странствующего торговца — он спорит с возницей и предлагает редкую мелочь за помощь.',
        'Навстречу идёт патруль стражи, проверяющий проезжих из-за недавних слухов в округе.',
        'У перекрёстка путники развели костёр и обсуждают свежую новость из соседнего поселения.',
        'В кустах у дороги поблёскивает оброненный кем-то медальон или запечатанный свёрток.',
    ],
    night: [
        'В темноте вдалеке мелькают приглушённые фонари неизвестного отряда, свернувшего с главного тракта.',
        'Ночной туман приносит приглушённый звук колокольчика и одинокую фигуру в дорожном плаще у развилки.',
        'На дороге слышен шорох — дикий зверь или бродяга притаился у поваленного дерева.',
    ],
    secret: [
        'На тайной тропе заметны свежие следы: кто-то уже проходил здесь совсем недавно.',
        'Магический фон в этом месте слегка сгущается — старая придорожная метка едва заметно мерцает.',
    ],
};

export function evaluateRoadEncounter(st, fromName, toName, roadType = 'road', { timeSlotOf }) {
    const slot = timeSlotOf(st?.time || '');
    const wId = st?.weather?.id || 'clear';
    let chance = roadType === 'secret' ? 0.55 : (roadType === 'path' ? 0.42 : 0.30);
    if (slot.id === 'night') chance += 0.22;
    else if (slot.id === 'evening') chance += 0.10;
    if (['storm', 'fog', 'snow'].includes(wId)) chance += 0.15;
    if ((st?.rumors || []).length) chance += 0.08;
    const hostileFac = (st?.factions || []).some(f => Number(f.rep) <= -15);
    if (hostileFac) chance += 0.12;
    chance = Math.min(0.9, Math.max(0.15, chance));

    const roll = Math.random();
    const triggered = roll <= chance;
    const pool = roadType === 'secret' ? FALLBACK_SEEDS.secret : (slot.id === 'night' ? FALLBACK_SEEDS.night : FALLBACK_SEEDS.day);
    const seed = pool[Math.floor(Math.random() * pool.length)];
    return {
        triggered,
        chancePct: Math.round(chance * 100),
        rollPct: Math.round(roll * 100),
        from: fromName || st?.loc || 'Текущая точка',
        to: toName || 'Пункт назначения',
        roadType,
        slotLabel: slot.label,
        seed,
    };
}
