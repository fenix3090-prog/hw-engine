// HW Engine v20.6 — Фоновая симуляция «Пока герой был занят» (Off-Screen World Tick)

export function computeHoursBetween(oldTime, newTime, parseT) {
    const a = parseT(oldTime), b = parseT(newTime);
    if (!a || !b || b <= a) return 0;
    return Math.round(((b.getTime() - a.getTime()) / 3600000) * 10) / 10;
}

export function buildWorldTickPrompt(st, hoursPassed, { weatherObjOf, basePrompt, ecoPrompt, facPrompt, schedPrompt }) {
    const sys = 'Ты — симулятор живого мира текстовой RPG. Пока герой был занят или спал, за кадром прошло время. '
        + 'Сгенерируй 1–3 реалистичных, компактных фоновых события, опираясь на распорядок NPC, проекты базы, персонал, слухи, фракции и погоду. '
        + 'НЕ убивай ключевых NPC и НЕ ломай планы героя — создавай живые зацепки, бытовые сдвиги, новости, визиты или прогресс дел. '
        + 'Верни строго ОДИН JSON-объект: {"events":[{"title":"Короткий заголовок","desc":"1–2 предложения сути","rumor":"опционально новый слух","forNarrator":"короткая зацепка для вплетения в ближайший ход"}]}. Никакого текста кроме JSON.';
    const usr = `Прошло времени: ${hoursPassed} ч. Текущее время: ${st.time}. Локация героя: ${st.loc || 'не задана'}. Погода: ${weatherObjOf(st).label}.\n`
        + [basePrompt, ecoPrompt, facPrompt, schedPrompt].filter(Boolean).join('\n\n')
        + (st.log?.length ? `\n\nПоследние события:\n${st.log.slice(-4).map(x => `• ${x.s}`).join('\n')}` : '');
    return { sys, usr };
}
