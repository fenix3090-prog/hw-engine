// HW Engine v20.5.2 — устойчивый JSON-парсер и автовосстановление ответов ИИ (с учётом стека массивов/объектов)
function isValidJsonAfterComma(s, commaIdx) {
    let j = commaIdx + 1;
    const n = s.length;
    while (j < n && (s[j] === ' ' || s[j] === '\t' || s[j] === '\r' || s[j] === '\n')) j++;
    if (j >= n) return true;
    const ch = s[j];
    if ('"{}[]-0123456789'.includes(ch)) return true;
    for (const kw of ['true', 'false', 'null']) {
        if (s.startsWith(kw, j) && (j + kw.length >= n || !/[A-Za-z0-9_$]/.test(s[j + kw.length]))) return true;
    }
    return false;
}

export function repairJsonStringsAndStructure(rawSlice) {
    let fixed = '';
    let inStr = false, escNext = false, expectKey = false;
    const containers = []; // стек '{' и '[' чтобы различать ключ объекта и элемент массива
    const n = rawSlice.length;
    for (let i = 0; i < n; i++) {
        const ch = rawSlice[i];
        if (inStr) {
            if (escNext) { fixed += ch; escNext = false; continue; }
            if (ch === '\\') { fixed += ch; escNext = true; continue; }
            if (ch === '"') {
                let j = i + 1;
                while (j < n && (rawSlice[j] === ' ' || rawSlice[j] === '\t' || rawSlice[j] === '\r' || rawSlice[j] === '\n')) j++;
                const nxt = j < n ? rawSlice[j] : '';
                let isValidClose = false;
                if (!nxt) isValidClose = true;
                else if (expectKey) isValidClose = (nxt === ':');
                else if (nxt === '}' || nxt === ']') isValidClose = true;
                else if (nxt === ',') isValidClose = isValidJsonAfterComma(rawSlice, j);
                if (isValidClose) { inStr = false; fixed += '"'; }
                else { fixed += '\\"'; }
                continue;
            }
            if (ch === '\n') { fixed += '\\n'; continue; }
            if (ch === '\r') continue;
            if (ch === '\t') { fixed += '\\t'; continue; }
            fixed += ch;
        } else {
            if (ch === '{' || ch === '[') {
                containers.push(ch);
            } else if ((ch === '}' && containers[containers.length - 1] === '{') || (ch === ']' && containers[containers.length - 1] === '[')) {
                containers.pop();
            } else if (ch === '"') {
                inStr = true;
                let k = fixed.length - 1;
                while (k >= 0 && (fixed[k] === ' ' || fixed[k] === '\t' || fixed[k] === '\r' || fixed[k] === '\n')) k--;
                const prev = k >= 0 ? fixed[k] : '';
                const inObj = containers[containers.length - 1] === '{';
                expectKey = inObj && (prev === '{' || prev === ',');
            }
            fixed += ch;
        }
    }
    if (inStr) fixed += '"';
    fixed = fixed.replace(/,\s*([}\]])/g, '$1');
    fixed = fixed.replace(/(\})\s*(\{)/g, '$1,$2');
    fixed = fixed.replace(/(\])\s*(\[)/g, '$1,$2');
    fixed = fixed.replace(/(\})\s*(")/g, '$1,$2');
    fixed = fixed.replace(/(\])\s*(")/g, '$1,$2');
    fixed = fixed.replace(/("\s*)\n\s*(")/g, '$1,$2');
    return fixed;
}

export function closeTruncatedJson(fixed) {
    const stack = [];
    let inStr = false, escNext = false;
    for (let i = 0; i < fixed.length; i++) {
        const ch = fixed[i];
        if (inStr) {
            if (escNext) escNext = false;
            else if (ch === '\\') escNext = true;
            else if (ch === '"') inStr = false;
        } else {
            if (ch === '"') inStr = true;
            else if (ch === '{') stack.push('}');
            else if (ch === '[') stack.push(']');
            else if ((ch === '}' || ch === ']') && stack.length && stack[stack.length - 1] === ch) stack.pop();
        }
    }
    let trimmed = fixed.replace(/,\s*"[^"]*"\s*:\s*$/, '');
    trimmed = trimmed.replace(/,\s*"[^"]*"\s*$/, '');
    trimmed = trimmed.replace(/,\s*$/, '');
    while (stack.length) trimmed += stack.pop();
    return trimmed;
}

export function parsePatch(raw) {
    let t = String(raw ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '');
    const f = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (f) t = f[1];
    const a = t.indexOf('{');
    if (a < 0) throw new Error('модель не вернула JSON');
    const b = t.lastIndexOf('}');
    const jsFromA = t.slice(a);
    const js = b > a ? t.slice(a, b + 1) : jsFromA;
    try { return JSON.parse(js); } catch (_) { /* try cleanup below */ }
    const candidates = (b > a && jsFromA.length !== js.length) ? [js, jsFromA] : [jsFromA];
    let lastErr = null;
    for (const cand of candidates) {
        const repaired = repairJsonStringsAndStructure(cand);
        try { return JSON.parse(repaired); } catch (e1) { lastErr = e1; }
        try { return JSON.parse(closeTruncatedJson(repaired)); } catch (_) { /* try next */ }
    }
    throw lastErr || new Error('некорректный JSON от модели');
}
