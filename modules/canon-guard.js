import {observedWarnings} from './observations.js';
// HW Engine v21.5 — Детектор противоречий и «Проверка канона» последнего ответа рассказчика
import { firstWord, hasName } from './utils.js';
import {fieldValue,isModernSnapshot,replaced} from './current-format.js';
import {truthSensorRe,crueltyTriggerRe,crueltyPassivityRe,therapySpeakRe,quickResetRe,captiveGratitudeRe,hostileTraitRe,activeInfluencesOf} from './agency.js';

export function checkCanonContradictions(st, msgText, { getCharLocationInfo, getItemHolders, strictPowers, antiParanoia, ruleSycophancy = 'strict', hasPowerTrigger, lastUserText,readableCard=e=>e,modern=isModernSnapshot(st) }) {
    modern ||= isModernSnapshot(st);
    const warnings = [];
    const text = String(msgText || '');
    if (!text || !st?.ents) return warnings;
    warnings.push(...observedWarnings(st,text,readableCard));
    if(text.length<30)return warnings;

    const curLocLow = String(st.loc || '').toLowerCase();
    const inBasement = /подвал|к[1-6]|погреб|камер/i.test(curLocLow);
    const hereSet = new Set(Array.isArray(st.here) ? st.here : []);
    const userLow = String(lastUserText || '').toLowerCase();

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
        const locInfo = getCharLocationInfo?.(st, e);
        if (locInfo?.isCaptive && !inBasement && speechReFor(fw).test(text)) {
            warnings.push({
                kind: 'captive',
                title: `${e.n} в заточении (${locInfo.label})`,
                detail: `По карточке ${e.n} находится в заточении (${locInfo.label}), а герой сейчас в «${st.loc || 'другом месте'}», но персонаж действует/говорит в сцене.`,
            });
            continue;
        }
        const card=readableCard(e);
        const placeLow=String(fieldValue(card,'Адрес',{modern})||fieldValue(card,'Локация',{modern})
            ||fieldValue(card,'Состояние и место',{modern})||(!modern&&fieldValue(card,'Местоположение',{modern}))||'').toLowerCase();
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

    // 3. Проверка беспочвенных подозрений / допросов при включённом Anti-Paranoia
    if (antiParanoia && !/(?:признаюсь|я\s+сделал|моих\s+рук|рассказал\s+о\s+силе|показал\s+магию)/i.test(userLow)) {
        if (/[«"„][^»"\n]{0,90}(?:это\s+твоих\s+рук\s+дело|ты\s+тут\s+ни\s+при\s+ч[её]м|не\s+ты\s+ли\s+это\s+подстроил|признавайся[^»"\n]{0,35}(?:маги|сил|сделал)|что\s+ты\s+от\s+нас\s+скрываешь|ты\s+что-то\s+сделал\s+с\s+(?:ним|ней|нами))[^»"\n]{0,60}[»"”]/i.test(text)) {
            warnings.push({
                kind: 'paranoia',
                title: 'Беспочвенное подозрение NPC (Anti-Paranoia)',
                detail: 'Персонаж в реплике обвиняет или допрашивает героя о скрытых действиях/магии без прямых улик. Можно нажать «Анти-мета» для перегенерации.',
            });
        }
    }

    // 4. Проверка нарушения активного [ЗАПРЕТ] на разглашение тайн
    for (const e of st.ents) {
        if (e.p || e.g !== 'Characters' || !hereSet.has(e.n)) continue;
        const card=readableCard(e);
        const blob=Object.keys(card.a||{}).filter(k=>!modern||!replaced(card,k)).map(k=>fieldValue(card,k,{modern})).filter(Boolean).join(' ');
        if (!/\[ЗАПРЕТ\s*:[^\]]*(?:молчан|тайн|разглаш|рассказ|секрет)/i.test(blob)) continue;
        const fw = firstWord(e.n);
        if (fw.length < 3 || !speechReFor(fw).test(text)) continue;
        if (/(?:проговорил[ао]сь|выдал[аи]?\s+тайн|рассказал[аи]?\s+(?:вс[её]\s+)?о\s+(?:силе|магии|подвале|тайне)|намекнул[аи]?\s+на\s+тайн)/i.test(text)) {
            warnings.push({
                kind: 'prohibition',
                title: `Нарушен [ЗАПРЕТ] у ${e.n}`,
                detail: `На ${e.n} действует [ЗАПРЕТ] на разглашение тайны, но в ответе персонаж проговорился или выдал секрет.`,
            });
        }
    }

    // 5. Проверка предметов, которые по карточке лежат в другом месте или у отсутствующего NPC
    const heroName = (st.ents.find(e => e.p)?.n || '').toLowerCase();
    for (const it of st.ents) {
        if (it.g !== 'Предметы') continue;
        if (!hasName(text, it.n)) continue;
        const escItem = firstWord(it.n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const useRe = new RegExp(`(?:достал|вытащил|взял|поднял|вынул|сжал|протянул)[^.\\n]{0,40}${escItem}`, 'i');
        if (!useRe.test(text)) continue;
        if (it.locKey) {
            const lkLow = it.locKey.toLowerCase();
            const samePlace = curLocLow && (curLocLow.includes(lkLow) || lkLow.includes(curLocLow));
            if (!samePlace) {
                warnings.push({
                    kind: 'item',
                    title: `Предмет «${it.n}» в другом месте`,
                    detail: `По карточке «${it.n}» лежит в «${it.locKey}», а герой сейчас в «${st.loc || 'другом месте'}».`,
                });
            }
        } else if (it.holder) {
            const hLow = String(it.holder).toLowerCase();
            const isHeroHolder = heroName && (hLow === heroName || firstWord(hLow) === firstWord(heroName));
            const holderHere = isHeroHolder || [...hereSet].some(hn => hn.toLowerCase() === hLow || firstWord(hn).toLowerCase() === firstWord(hLow));
            if (!holderHere) {
                warnings.push({
                    kind: 'item',
                    title: `Предмет «${it.n}» у отсутствующего NPC`,
                    detail: `По карточке «${it.n}» находится у «${it.holder}», но этого персонажа сейчас нет в сцене.`,
                });
            }
        }
    }

    // 6. Проверка штампа «детектора лжи» / слепой веры словам героя без оснований
    if (ruleSycophancy !== 'soft' && truthSensorRe.test(text)) {
        const hit = text.match(truthSensorRe)?.[0] || '';
        warnings.push({
            kind: 'polygraph',
            title: '«Детектор лжи» / слепая вера у NPC',
            detail: `Персонаж чудесным образом определил правдивость слов героя («${hit.slice(0, 70)}»). У NPC нет телепатии — можно свайпнуть ответ или нажать «Анти-мета».`,
        });
    }

    const presentInfluenced = (st.ents || []).some(e => !e.p && ['Characters', 'Спутники и творения'].includes(e.g) && hereSet.has(e.n) && activeInfluencesOf(st, readableCard(e), modern).length > 0);

    // 7. Проверка пассивного принятия жестокости / насилия
    if (ruleSycophancy !== 'soft' && !presentInfluenced && crueltyTriggerRe.test(`${lastUserText || ''} ${text}`) && crueltyPassivityRe.test(text) && !/\[(?:ВНУШЕНИЕ|УСТАНОВКА|ПРИКАЗ)\s*:/i.test(text)) {
        const hit = text.match(crueltyPassivityRe)?.[0] || '';
        warnings.push({
            kind: 'passive_cruelty',
            title: 'Пассивное принятие жестокости NPC',
            detail: `Персонаж или свидетели слишком безропотно отреагировали на насилие («${hit.slice(0, 70)}»). Можно свайпнуть ответ для более живой реакции.`,
        });
    }

    // 8. Проверка «языка психотерапии» в репликах NPC
    if (ruleSycophancy !== 'soft' && therapySpeakRe.test(text)) {
        const hit = text.match(therapySpeakRe)?.[0] || '';
        warnings.push({
            kind: 'therapy_speak',
            title: '«Язык психотерапии» у NPC',
            detail: `Персонаж проговаривает чувства как на сеансе у психолога («${hit.slice(0, 70)}») вместо живого подтекста и защитных реакций.`,
        });
    }

    // 9. Проверка мгновенного сброса сильных эмоций
    if (ruleSycophancy !== 'soft' && quickResetRe.test(text)) {
        const hit = text.match(quickResetRe)?.[0] || '';
        warnings.push({
            kind: 'quick_reset',
            title: 'Мгновенный сброс эмоций у NPC',
            detail: `Персонаж слишком резко «вытер слёзы» или переключился на спокойный тон без эмоционального отходняка («${hit.slice(0, 70)}»).`,
        });
    }

    // 10. Проверка неуместной благодарности/смягчения у пленников и любых враждебных/холодных NPC в сцене
    const hasCaptiveHere = inBasement || (st.hwCustody?.active || []).some(a => hereSet.has(a.name));
    const hasHostileFreeHere = !hasCaptiveHere && (st.ents || []).some(e => {
        if (e.p || !['Characters', 'Спутники и творения'].includes(e.g) || !hereSet.has(e.n)) return false;
        const card = readableCard(e);
        const traitBlob = ['Опорные черты', 'Характер и мировоззрение', 'Характер', 'Границы', 'Отношение к герою']
            .map(k => fieldValue(card, k, { modern })).filter(Boolean).join(' ');
        if (!hostileTraitRe.test(traitBlob)) return false;
        const rel = String(fieldValue(card, 'Отношение к герою', { modern }) || fieldValue(card, 'Родство и отношения', { modern }) || '');
        if (/любит|близк|дружелюб|тепло\s+относит|доверяет\s+полностью/i.test(rel) && !/не\s+(?:любит|верит|доверяет)|презир|ненавид|враждеб/i.test(rel)) return false;
        return true;
    });
    if (ruleSycophancy !== 'soft' && !presentInfluenced && (hasCaptiveHere || hasHostileFreeHere) && captiveGratitudeRe.test(text) && !/\[(?:ВНУШЕНИЕ|УСТАНОВКА|ПРИКАЗ)\s*:/i.test(text)) {
        const hit = text.match(captiveGratitudeRe)?.[0] || '';
        warnings.push(hasCaptiveHere ? {
            kind: 'captive_gratitude',
            title: 'Благодарность пленника за подачку',
            detail: `Пленный персонаж поблагодарил тюремщика или смягчился за еду/воду («${hit.slice(0, 70)}»). Можно свайпнуть ответ для сохранения жёсткого характера.`,
        } : {
            kind: 'ooc_softening',
            title: 'Смягчение характера NPC вопреки карточке',
            detail: `Холодный/враждебный/гордый персонаж в сцене слишком легко поблагодарил или смягчился («${hit.slice(0, 70)}»). Можно свайпнуть ответ для сохранения характера.`,
        });
    }

    return warnings.slice(0, 6);
}
