// HW Engine v20.0 — Визуальный SVG-граф отношений и влияний NPC
import { esc, firstWord, hasName } from './utils.js';

const EDGE_STYLES = {
    influence: { color: '#c58cff', label: 'Влияние / чары', dash: '5 3' },
    romance: { color: '#ff7eb6', label: 'Близость / влечение', dash: '' },
    family: { color: '#e6b95c', label: 'Семья / союз', dash: '' },
    hostile: { color: '#ff6b6b', label: 'Напряжение / вражда', dash: '3 3' },
    neutral: { color: '#5cc8ff', label: 'Знакомство / связь', dash: '2 4' },
};

function classifyRelationType(text, hasFx) {
    if (hasFx || /\[(?:внушение|установка|закладка|приказ|подчинен|чары|метка)/i.test(text)) return 'influence';
    if (/влюб|любов|страст|влечен|романт|ласк|интим|поцелу/i.test(text)) return 'romance';
    if (/враг|ненави|угроз|боит|страх|недовери|конфликт|обид|злост/i.test(text)) return 'hostile';
    if (/мать|мама|отец|сестр|брат|дочь|сын|жена|муж|семь|родн|союзн|верн|предан/i.test(text)) return 'family';
    return 'neutral';
}

export function buildRelationGraphData(st) {
    const ents = (st?.ents || []).filter(e => e.g === 'Characters');
    const hero = ents.find(e => e.p) || ents[0];
    if (!hero) return { nodes: [], edges: [] };
    const others = ents.filter(e => e !== hero).slice(0, 14);
    const activeFx = (st?.fx || []).filter(x => x && x.active !== false);

    const cx = 320, cy = 225, R = 160;
    const nodes = [{ ent: hero, name: hero.n, short: firstWord(hero.n), x: cx, y: cy, isHero: true }];
    others.forEach((e, i) => {
        const ang = (Math.PI * 2 * i) / Math.max(1, others.length) - Math.PI / 2;
        const r = others.length > 8 && i % 2 === 1 ? R - 26 : R;
        nodes.push({ ent: e, name: e.n, short: firstWord(e.n), x: Math.round(cx + Math.cos(ang) * r), y: Math.round(cy + Math.sin(ang) * r), isHero: false });
    });

    const edges = [];
    for (const nd of nodes.slice(1)) {
        const blob = Object.entries(nd.ent.a || {})
            .filter(([k]) => /отнош|родств|установ|внуш|характер|интим|статус/i.test(k))
            .map(([, v]) => String(v || '')).join(' ');
        const hasFx = activeFx.some(fx => firstWord(fx.target).toLowerCase() === nd.short.toLowerCase());
        const kind = classifyRelationType(blob, hasFx);
        edges.push({ from: nodes[0], to: nd, kind });
    }
    for (let i = 1; i < nodes.length; i++) {
        const relTxt = Object.entries(nodes[i].ent.a || {})
            .filter(([k]) => /родств|отнош/i.test(k))
            .map(([, v]) => String(v || '')).join(' ');
        if (!relTxt) continue;
        for (let j = i + 1; j < nodes.length; j++) {
            if (hasName(relTxt, nodes[j].name)) {
                edges.push({ from: nodes[i], to: nodes[j], kind: classifyRelationType(relTxt, false), npcLink: true });
            }
        }
    }
    return { nodes, edges };
}

export function renderRelationGraphSvg(st, filterKind = 'all') {
    const { nodes, edges } = buildRelationGraphData(st);
    if (!nodes.length) return `<p class='hw-ed-note'>Персонажей для графа пока нет.</p>`;
    const visEdges = edges.filter(ed => filterKind === 'all' || ed.kind === filterKind);

    const edgesSvg = visEdges.map(ed => {
        const stObj = EDGE_STYLES[ed.kind] || EDGE_STYLES.neutral;
        const op = ed.npcLink ? 0.45 : 0.8;
        const sw = ed.npcLink ? 1.4 : 2.1;
        return `<line x1='${ed.from.x}' y1='${ed.from.y}' x2='${ed.to.x}' y2='${ed.to.y}' stroke='${stObj.color}' stroke-width='${sw}' stroke-opacity='${op}'${stObj.dash ? ` stroke-dasharray='${stObj.dash}'` : ''}/>`;
    }).join('');

    const nodesSvg = nodes.map(nd => {
        const r = nd.isHero ? 26 : 20;
        const fill = nd.isHero ? '#3b2e18' : '#232129';
        const stroke = nd.isHero ? '#f0c260' : '#96a6bd';
        return `<g class='hw-rg-node' data-rgent='${esc(nd.name)}' style='cursor:pointer'>`
            + `<circle cx='${nd.x}' cy='${nd.y}' r='${r}' fill='${fill}' stroke='${stroke}' stroke-width='${nd.isHero ? 2.6 : 1.8}'/>`
            + `<text x='${nd.x}' y='${nd.y + 4}' text-anchor='middle' fill='#f6f1e7' font-size='${nd.isHero ? 12 : 11}' font-weight='700'>${esc(nd.short.slice(0, 10))}</text>`
            + `<title>${esc(nd.name)} — клик открывает карточку</title>`
            + `</g>`;
    }).join('');

    const legend = Object.entries(EDGE_STYLES).map(([, v]) =>
        `<span><i style='background:${v.color}'></i> ${esc(v.label)}</span>`
    ).join('');

    return `<svg viewBox='0 0 640 450' class='hw-fp-svg' xmlns='http://www.w3.org/2000/svg'>`
        + `<rect x='0' y='0' width='640' height='450' rx='12' fill='#141318' stroke='rgba(255,255,255,0.08)'/>`
        + edgesSvg + nodesSvg
        + `</svg>`
        + `<div class='hw-rg-leg'>${legend}</div>`;
}
