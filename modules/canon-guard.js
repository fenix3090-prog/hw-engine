// HW Engine v20.6 — Детектор противоречий и «Проверка канона» последнего ответа рассказчика
import { firstWord, hasName } from './utils.js';

export function checkCanonContradictions(st, msgText, { getCharLocationInfo, getItemHolders, strictPowers, hasPowerTrigger, lastUserText }) {
    const warnings = [];
    const text = String(msgText || '');
    if (!text || text.length < 30 || !st?.ents) return warnings;

    const curLocLow = String(st.loc || '').toLowerCase();
    const inBasement = /подвал|к[1-6]|погреб|камер/i.test(curLocLow);
    const hereSet = new Set(Array.isArray(st.here) ? st.here : []);

    // 1. Проверка заточённых и явно отсутствующих NPC на прямые реплики в сцене
    const speechReFor = (fw) => {
        const escFw = fw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(?:^|\\n)\\s*\\*{0,2}${escFw}[^\\n:]{0,18}:\\s*[«"„]|(?:сказал[аи]?|ответил[аи]?|прошептал[аи]?|крикнул[аи]?|подош(?:ёл|ла)|вош(?:ёл|ла))\\s+${escFw}|${escFw}\\s+(?:сказал[аи]?|ответил[аи]?|прошептал[аи]?|улыбнул[ао]сь|подош(?:ёл|ла))`, 'i');
    };

    for (const e of st.ents) {
        if (e.p || e.g !== 'Characters') continue;
        if (hereSet.has(e.n)) continue;
        const fw = firstWord(e.n);
        if (fw.length < 3) continue;
        const locInfo = getCharLocationInfo(st, e);
        if (locInfo?.isCaptive && !inBasement && speechReFor(fw).test(text)) {
            warnings.push({
                kind: 'captive',
                title: `${e.n} в заточении (${locInfo.label})`,
                detail: `По карточке ${e.n} находится в заточении (${locInfo.label}), а герой сейчас в «${st.loc || 'другом месте'}», но персонаж действует/говорит в сцене.`,
            });
            continue;
        }
        // Если персонаж явно в другой деревне/городе/далеко и не в st.here
        const placeLow = String(e.a?.['Состояние и место'] || e.a?.['Местоположение'] || '').toLowerCase();
        if (/(?:уехал|ушёл\s+в|ушла\s+в|в\s+другом\s+городе|в\s+столиц|далеко|отсутствует|погиб|мёртв)/i.test(placeLow) && speechReFor(fw).test(text)) {
            warnings.push({
                kind: 'absent',
                title: `${e.n} отсутствует в локации`,
                detail: `В карточке ${e.n} указано, что персонаж отсутствует/далеко, но в ответе он говорит или действует рядом.`,
            });
        }
    }

    // 2. Проверка самовольного применения сил при включённой блокировке
    if (strictPowers && !hasPowerTrigger(lastUserText || '')) {
        if (/(?:вложил|вшил|повесил|наложил|активировал)\s+(?:внушени|установк|закладк|рун[уы]|зачаровани|печать|аспект)|применил\s+(?:аспект|силу|магию)\s+(?:сознани|эфир|жизн|матери)/i.test(text)) {
            warnings.push({
                kind: 'power',
                title: 'Возможное самовольное применение сил',
                detail: 'В вашем последнем ходе не было команды на применение Аспектов, но рассказчик описал активацию силы/руны/внушения.',
            });
        }
    }

    // 3. Проверка предметов, которые по карточке лежат в другом месте или у отсутствующего NPC
    for (const it of st.ents) {
        if (it.g !== 'Предметы' || !it.locKey) continue;
        if (!hasName(text, it.n)) continue;
        const lkLow = it.locKey.toLowerCase();
        const samePlace = curLocLow && (curLocLow.includes(lkLow) || lkLow.includes(curLocLow));
        if (!samePlace && new RegExp(`(?:достал|вытащил|взял|поднял|вынул|сжал|протянул)[^.\\n]{0,40}${firstWord(it.n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(text)) {
            warnings.push({
                kind: 'item',
                title: `Предмет «${it.n}» в другом месте`,
                detail: `По карточке «${it.n}» лежит в «${it.locKey}», а герой сейчас в «${st.loc || 'другом месте'}».`,
            });
        }
    }

    return warnings.slice(0, 5);
}
