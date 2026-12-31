// HW Engine v27.0 — Привязка настроек промптов SillyTavern к профилю игры (Вариант А + Вариант Б + Fallback)
import { esc, clone } from './utils.js';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

let bindingEpoch = 0;
let _hadBoundProfileActive = false;

export function listStConnectionProfiles(ctx) {
    const arr = ctx?.extensionSettings?.connectionManager?.profiles;
    return Array.isArray(arr) ? arr.filter(p => p && (p.name || p.id)) : [];
}

export function listStChatPresets(ctx) {
    const out = [];
    const seen = new Set();
    const push = (nm) => {
        const clean = String(nm || '').trim();
        if (clean && !seen.has(clean)) { seen.add(clean); out.push(clean); }
    };
    try {
        const pm = ctx?.getPresetManager?.('openai');
        if (pm && typeof pm.getAllPresets === 'function') {
            const all = pm.getAllPresets();
            if (Array.isArray(all)) all.forEach(push);
            else if (all && typeof all === 'object') Object.keys(all).forEach(push);
        }
    } catch (_) {}
    try {
        document.querySelectorAll('#settings_preset_openai option').forEach(opt => {
            push(opt.textContent || opt.value);
        });
    } catch (_) {}
    const cur = ctx?.chatCompletionSettings?.preset_settings_openai;
    if (cur) push(cur);
    return out;
}

export function listStPersonas(ctx) {
    const map = ctx?.powerUserSettings?.personas;
    if (!map || typeof map !== 'object') return [];
    return Object.entries(map).map(([avatar, name]) => ({ avatar, name: String(name || avatar) }));
}

function activeOrder(ctx) {
    const list = ctx?.chatCompletionSettings?.prompt_order;
    if (!Array.isArray(list)) return null;
    const find = id => id == null ? null : list.find(x =>
        x?.character_id != null && String(x.character_id) === String(id) && Array.isArray(x.order));
    return find(ctx.characterId) || find(100001) || find(100000) || null;
}

export function listStPromptBlocks(ctx) {
    const oai = ctx?.chatCompletionSettings;
    if (!oai || !Array.isArray(oai.prompts)) return [];
    const activeEntry = activeOrder(ctx);
    const enabledMap = new Map();
    if (Array.isArray(activeEntry?.order)) {
        for (const item of activeEntry.order) {
            if (item?.identifier) enabledMap.set(item.identifier, !!item.enabled);
        }
    }
    return oai.prompts
        .filter(p => p && p.identifier && !p.marker)
        .map(p => ({
            identifier: String(p.identifier),
            name: String(p.name || p.identifier),
            enabled: enabledMap.has(p.identifier) ? enabledMap.get(p.identifier) : (p.enabled !== false),
            role: p.role || 'system',
            depth: p.injection_depth,
        }));
}

export function detectStclConflict(ctx) {
    const disabled = ctx?.extensionSettings?.disabledExtensions;
    const isDisabled = Array.isArray(disabled) && disabled.some(x => /characterlocks|stcl/i.test(String(x)));
    return !!(ctx?.extensionSettings?.STCL && !isDisabled);
}

export function extractBindingFromCfg(s) {
    return {
        stBindMode: String(s?.stBindMode || 'off'),
        stConnProfile: String(s?.stConnProfile || ''),
        stPreset: String(s?.stPreset || ''),
        stPersona: String(s?.stPersona || ''),
        stBlockRules: (s?.stBlockRules && typeof s.stBlockRules === 'object') ? clone(s.stBlockRules) : {},
        stTemp: s?.stTemp === undefined || s?.stTemp === null ? '' : String(s.stTemp),
        stReasoning: String(s?.stReasoning || ''),
    };
}

export function extractFallbackBinding(s) {
    if (s?.stFallbackEnabled === false) return null;
    const hasA = !!(String(s?.stFallbackConn || '').trim() || String(s?.stFallbackPreset || '').trim());
    const blocks = (s?.stFallbackBlocks && typeof s.stFallbackBlocks === 'object') ? s.stFallbackBlocks : {};
    const hasB = Object.keys(blocks).length > 0 || String(s?.stFallbackTemp ?? '').trim() !== '' || String(s?.stFallbackReasoning || '').trim() !== '';
    if (!hasA && !hasB) return null;
    return {
        stBindMode: (hasA && hasB) ? 'both' : (hasA ? 'preset' : 'blocks'),
        stConnProfile: String(s?.stFallbackConn || ''),
        stPreset: String(s?.stFallbackPreset || ''),
        stPersona: '',
        stBlockRules: clone(blocks),
        stTemp: s?.stFallbackTemp === undefined || s?.stFallbackTemp === null ? '' : String(s.stFallbackTemp),
        stReasoning: String(s?.stFallbackReasoning || ''),
    };
}

function applyPromptBlockRulesToOai(ctx, rules, tempStr, reasoningStr) {
    const oai = ctx?.chatCompletionSettings;
    if (!oai) return { blocksChanged: 0, paramsChanged: 0 };
    let blocksChanged = 0;
    let paramsChanged = 0;

    const entries = Object.entries(rules || {}).filter(([, v]) => v === 'on' || v === 'off');
    if (entries.length && Array.isArray(oai.prompts)) {
        const byNameLow = new Map(oai.prompts.map(p => [String(p?.name || '').trim().toLowerCase(), p?.identifier]));
        const resolved = [];
        for (const [key, state] of entries) {
            const want = state === 'on';
            const exact = oai.prompts.find(p => p?.identifier === key);
            const id = exact ? exact.identifier : byNameLow.get(String(key).trim().toLowerCase());
            if (id) resolved.push([id, want]);
        }

        const po = activeOrder(ctx);
        for (const [id, want] of resolved) {
            const pObj = oai.prompts.find(p => p?.identifier === id);
            if (!pObj || pObj.marker) continue;
            if (po) {
                const hit = po.order.find(x => x?.identifier === id);
                if (!hit) {
                    po.order.push({ identifier: id, enabled: want });
                    blocksChanged++;
                } else if (!!hit.enabled !== want) {
                    hit.enabled = want;
                    blocksChanged++;
                }
            } else {
                if (Array.isArray(oai.prompt_order) && oai.prompt_order.length) continue;
                if (pObj.enabled !== want) {
                    pObj.enabled = want;
                    blocksChanged++;
                }
            }
            try {
                const row = document.querySelector(`#completion_prompt_manager_list [data-pm-identifier="${CSS.escape(id)}"]`);
                const toggle = row?.querySelector('.prompt-manager-toggle-action');
                if (toggle) {
                    const isCurrentlyOn = toggle.classList.contains('fa-toggle-on');
                    if (isCurrentlyOn !== want) {
                        toggle.classList.toggle('fa-toggle-on', want);
                        toggle.classList.toggle('fa-toggle-off', !want);
                        row?.classList.toggle('completion_prompt_manager_prompt_disabled', !want);
                    }
                }
            } catch (_) {}
        }
    }

    const tRaw = String(tempStr ?? '').trim();
    if (tRaw !== '') {
        const tNum = Number(tRaw.replace(',', '.'));
        if (Number.isFinite(tNum) && tNum >= 0 && tNum <= 2 && oai.temp_openai !== tNum) {
            oai.temp_openai = tNum;
            paramsChanged++;
            const el = document.getElementById('temp_openai');
            if (el) { el.value = String(tNum); el.dispatchEvent(new Event('input', { bubbles: true })); }
        }
    }

    const rRaw = String(reasoningStr ?? '').trim();
    if (rRaw && oai.reasoning_effort !== rRaw) {
        oai.reasoning_effort = rRaw;
        paramsChanged++;
        const el = document.getElementById('openai_reasoning_effort');
        if (el) { el.value = rRaw; el.dispatchEvent(new Event('change', { bubbles: true })); }
    }

    if (blocksChanged || paramsChanged) {
        try { ctx.saveSettingsDebounced?.(); } catch (_) {}
    }
    return { blocksChanged, paramsChanged };
}

export async function applyStPromptBinding(ctx, binding, { silent = false, isFallback = false, toast = null } = {}) {
    const epoch = ++bindingEpoch;
    if (!ctx || !binding) return { applied: false };
    const mode = String(binding.stBindMode || 'off');
    if (mode === 'off') return { applied: false };
    const chat = ctx.chat, md = ctx.chatMetadata, chatId = ctx.getCurrentChatId?.();
    const stale = () => {
        if (epoch !== bindingEpoch) return true;
        const live = globalThis.SillyTavern?.getContext?.();
        return !!(live && chat && (chat !== live.chat || md !== live.chatMetadata || chatId !== live.getCurrentChatId?.()));
    };
    if (stale()) return { applied: false, skipped: true };
    if (!isFallback) _hadBoundProfileActive = true;
    const actions = [];
    const wantA = mode === 'preset' || mode === 'both';
    const wantB = mode === 'blocks' || mode === 'both';

    if (wantA && binding.stConnProfile && typeof ctx.executeSlashCommandsWithOptions === 'function') {
        const profiles = listStConnectionProfiles(ctx);
        const target = profiles.find(p => p.id === binding.stConnProfile || p.name === binding.stConnProfile);
        if (target && ctx.extensionSettings?.connectionManager?.selectedProfile !== target.id) {
            try {
                const safeName = String(target.name).replace(/[|{}\r\n]/g, ' ').trim();
                await ctx.executeSlashCommandsWithOptions('/profile ' + safeName);
                actions.push(`профиль «${target.name}»`);
                await sleep(180);
            } catch (e) { console.warn('[HW] prompt-binder /profile:', e); }
        }
    }

    if (stale()) return { applied: false, skipped: true, actions };
    if (wantA && binding.stPreset && typeof ctx.executeSlashCommandsWithOptions === 'function') {
        const curPreset = String(ctx.chatCompletionSettings?.preset_settings_openai || '');
        if (curPreset !== binding.stPreset) {
            try {
                const safePreset = String(binding.stPreset).replace(/[|{}\r\n]/g, ' ').trim();
                await ctx.executeSlashCommandsWithOptions('/preset ' + safePreset);
                actions.push(`пресет «${binding.stPreset}»`);
                await sleep(140);
            } catch (e) { console.warn('[HW] prompt-binder /preset:', e); }
        }
    }

    if (stale()) return { applied: false, skipped: true, actions };
    if (wantA && binding.stPersona && typeof ctx.executeSlashCommandsWithOptions === 'function') {
        const personas = listStPersonas(ctx);
        const targetP = personas.find(p => p.avatar === binding.stPersona || p.name === binding.stPersona);
        if (targetP && ctx.user_avatar !== targetP.avatar) {
            try {
                const safeP = String(targetP.name).replace(/[|{}\r\n]/g, ' ').trim();
                await ctx.executeSlashCommandsWithOptions('/persona ' + safeP);
                actions.push(`персона «${targetP.name}»`);
            } catch (e) { console.warn('[HW] prompt-binder /persona:', e); }
        }
    }

    if (stale()) return { applied: false, skipped: true, actions };
    if (wantB) {
        const res = applyPromptBlockRulesToOai(ctx, binding.stBlockRules, binding.stTemp, binding.stReasoning);
        if (res.blocksChanged) actions.push(`блоков PM: ${res.blocksChanged}`);
        if (res.paramsChanged) actions.push(`параметров: ${res.paramsChanged}`);
    }

    if (!stale()) _hadBoundProfileActive = !isFallback;

    if (!silent && actions.length && typeof toast === 'function') {
        toast('info', `${isFallback ? 'Возврат промптов ST' : 'Промпты ST применены'}: ${actions.join(' · ')}`);
    }
    return { applied: actions.length > 0, actions };
}

export async function applyFallbackIfNeeded(ctx, s, { toast = null } = {}) {
    ++bindingEpoch;
    if (!_hadBoundProfileActive) return false;
    const fb = extractFallbackBinding(s);
    if (!fb) { _hadBoundProfileActive = false; return false; }
    await applyStPromptBinding(ctx, fb, { silent: false, isFallback: true, toast });
    return true;
}

export function renderPromptBinderTabHtml(ctx, s, scope='all') {
    const mode = String(s.stBindMode || 'off');
    const connProfiles = listStConnectionProfiles(ctx);
    const presets = listStChatPresets(ctx);
    const personas = listStPersonas(ctx);
    const blocks = listStPromptBlocks(ctx);
    const rules = (s.stBlockRules && typeof s.stBlockRules === 'object') ? s.stBlockRules : {};
    const fbBlocks = (s.stFallbackBlocks && typeof s.stFallbackBlocks === 'object') ? s.stFallbackBlocks : {};
    const hasStcl = detectStclConflict(ctx);

    const optList = (arr, cur, emptyLabel, valFn = x => x, txtFn = x => x) =>
        `<option value=''>${esc(emptyLabel)}</option>`
        + arr.map(x => {
            const v = String(valFn(x));
            return `<option value='${esc(v)}'${v === String(cur || '') ? ' selected' : ''}>${esc(txtFn(x))}</option>`;
        }).join('')
        + (cur && !arr.some(x => String(valFn(x)) === String(cur)) ? `<option value='${esc(cur)}' selected>${esc(cur)} (сохранённое)</option>` : '');

    const renderBlockGrid = (blockMap, attrPrefix) => {
        if (!blocks.length) return `<p class='hw-ed-note'>Блоки Prompt Manager не найдены (откройте Chat Completion API в SillyTavern).</p>`;
        return `<div class='hw-pb-blocks'>` + blocks.map(b => {
            const cur = blockMap[b.identifier] || '';
            const stBadge = b.enabled ? 'сейчас ВКЛ' : 'сейчас ВЫКЛ';
            return `<div class='hw-pb-row'>`
                + `<span class='hw-pb-nm'><b>${esc(b.name)}</b> <small>(${esc(stBadge)})</small></span>`
                + `<span class='hw-pb-tri' data-${attrPrefix}='${esc(b.identifier)}'>`
                + `<button type='button' data-val='' class='${!cur ? 'on' : ''}'>Авто</button>`
                + `<button type='button' data-val='on' class='${cur === 'on' ? 'on is-on' : ''}'>Вкл</button>`
                + `<button type='button' data-val='off' class='${cur === 'off' ? 'on is-off' : ''}'>Выкл</button>`
                + `</span></div>`;
        }).join('') + `</div>`;
    };

    const main = `<h4><i class='fa-solid fa-link'></i> Привязка промптов SillyTavern</h4>`
        + (hasStcl ? `<div class='hw-mech-sum' style='border-color:rgba(255,150,90,.55);background:rgba(255,120,60,.12)'><b>Внимание:</b> у вас включено расширение <b>Character Locks (STCL)</b>. Если используете автопереключение промптов внутри HW Engine, отключите STCL, чтобы они не перебивали друг друга при смене чата.</div>` : '')
        + `<p class='hw-ed-note'>Настройки ниже сохраняются внутри каждого пользовательского профиля HW Engine. При входе в чат с привязанным профилем движок сам переключит нужный пресет и/или отдельные блоки Prompt Manager.</p>`
        + `<label for='hw_pb_mode'>Параметры, которые применяются при входе в игру</label>`
        + `<select id='hw_pb_mode' class='text_pole' data-pb='stBindMode'>`
        + `<option value='off'${mode === 'off' ? ' selected' : ''}>Выключено (не менять настройки промптов ST)</option>`
        + `<option value='preset'${mode === 'preset' ? ' selected' : ''}>Вариант А — Переключать Connection Profile / Пресет ST целиком</option>`
        + `<option value='blocks'${mode === 'blocks' ? ' selected' : ''}>Вариант Б — Один базовый пресет + точечные переключатели блоков Prompt Manager</option>`
        + `<option value='both'${mode === 'both' ? ' selected' : ''}>Оба варианта (А + Б) — Сначала переключить профиль/пресет, затем применить тумблеры блоков</option>`
        + `</select>`
        + `<div class='hw-pb-sec' style='${(mode === 'preset' || mode === 'both') ? '' : 'opacity:0.45'}'>`
        + `<h4>Вариант А · Полное переключение профиля и пресета ST</h4>`
        + `<div class='flex-container'>`
        + `<div class='flex1'><label>Connection Profile (API + модель)</label><select class='text_pole' data-pb='stConnProfile'>${optList(connProfiles, s.stConnProfile, '— не менять —', p => p.name, p => p.name)}</select></div>`
        + `<div class='flex1'><label>Пресет Chat Completion (Prompt Manager)</label><select class='text_pole' data-pb='stPreset'>${optList(presets, s.stPreset, '— не менять —')}</select></div>`
        + `</div>`
        + `<label>Персона (опционально)</label><select class='text_pole' data-pb='stPersona'>${optList(personas, s.stPersona, '— не менять —', p => p.avatar, p => `${p.name} (${p.avatar})`)}</select>`
        + `</div>`
        + `<div class='hw-pb-sec' style='${(mode === 'blocks' || mode === 'both') ? '' : 'opacity:0.45'}'>`
        + `<h4>Вариант Б · Точечные переключатели блоков Prompt Manager и параметров</h4>`
        + `<div class='flex-container'>`
        + `<div class='flex1'><label>Температура (пусто = из пресета)</label><input type='text' class='text_pole' data-pb='stTemp' value='${esc(s.stTemp ?? '')}' placeholder='напр. 0.75'></div>`
        + `<div class='flex1'><label>Уровень рассуждений (Reasoning Effort)</label><select class='text_pole' data-pb='stReasoning'>`
        + `<option value=''${!s.stReasoning ? ' selected' : ''}>— не менять —</option>`
        + ['auto', 'min', 'low', 'medium', 'high', 'max'].map(lv => `<option value='${lv}'${s.stReasoning === lv ? ' selected' : ''}>${lv}</option>`).join('')
        + `</select></div></div>`
        + `<div class='hw-ed-scnbar' style='margin-top:6px'>`
        + `<button type='button' class='menu_button hw-text-action' data-pbact='snap-blocks' title='Записать текущее состояние всех блоков ST в этот профиль'><i class='fa-solid fa-camera'></i> Снять текущие блоки ST</button>`
        + `<button type='button' class='menu_button hw-text-action' data-pbact='clear-blocks'><i class='fa-solid fa-eraser'></i> Сбросить в «Авто»</button>`
        + `<button type='button' class='menu_button hw-text-action hw-mb-primary' data-pbact='test-apply'><i class='fa-solid fa-play'></i> Применить сейчас</button>`
        + `</div>`
        + renderBlockGrid(rules, 'pbblk')
        + `</div>`
        ;
    const fallback = `<details class='hw-fold' style='margin-top:12px'><summary><i class='fa-solid fa-rotate-left'></i> Возврат по умолчанию (Fallback) для обычных чатов без профиля</summary>`
        + `<label class='checkbox_label'><input type='checkbox' data-pb-bool='stFallbackEnabled'${s.stFallbackEnabled !== false ? ' checked' : ''}> Автоматически возвращать дефолтные настройки ST при выходе в чат без привязанного профиля</label>`
        + `<div class='flex-container'>`
        + `<div class='flex1'><label>Дефолтный Connection Profile</label><select class='text_pole' data-pb='stFallbackConn'>${optList(connProfiles, s.stFallbackConn, '— не менять —', p => p.name, p => p.name)}</select></div>`
        + `<div class='flex1'><label>Дефолтный Пресет Chat Completion</label><select class='text_pole' data-pb='stFallbackPreset'>${optList(presets, s.stFallbackPreset, '— не менять —')}</select></div>`
        + `</div>`
        + `<div class='flex-container'>`
        + `<div class='flex1'><label>Дефолтная температура</label><input type='text' class='text_pole' data-pb='stFallbackTemp' value='${esc(s.stFallbackTemp ?? '')}' placeholder='пусто'></div>`
        + `<div class='flex1'><label>Дефолтный Reasoning</label><select class='text_pole' data-pb='stFallbackReasoning'>`
        + `<option value=''${!s.stFallbackReasoning ? ' selected' : ''}>— не менять —</option>`
        + ['auto', 'min', 'low', 'medium', 'high', 'max'].map(lv => `<option value='${lv}'${s.stFallbackReasoning === lv ? ' selected' : ''}>${lv}</option>`).join('')
        + `</select></div></div>`
        + `<div class='hw-ed-scnbar'><button type='button' class='menu_button hw-text-action' data-pbact='snap-fb'><i class='fa-solid fa-camera'></i> Снять текущие настройки ST в Fallback</button></div>`
        + renderBlockGrid(fbBlocks, 'fbblk')
        + `</details>`;
    return scope==='game' ? main : (scope==='global' ? fallback : main+fallback);
}

export function bindPromptBinderUi(box, getCtx, getCfg, saveCfg, toast, rerender) {
    if (!box || box._hwPbBound) return;
    box._hwPbBound = true;

    box.addEventListener('change', (ev) => {
        const s = getCfg();
        const el = ev.target;
        if (el.dataset.pbBool) {
            s[el.dataset.pbBool] = !!el.checked;
            saveCfg();
            return;
        }
        if (el.dataset.pb) {
            s[el.dataset.pb] = String(el.value ?? '');
            saveCfg();
            if (el.dataset.pb === 'stBindMode') rerender();
        }
    });

    box.addEventListener('input', (ev) => {
        const s = getCfg();
        const el = ev.target;
        if (el.dataset.pb && el.tagName === 'INPUT') {
            s[el.dataset.pb] = String(el.value ?? '');
            saveCfg();
        }
    });

    box.addEventListener('click', async (ev) => {
        const s = getCfg();
        const ctx = getCtx();
        const triBtn = ev.target.closest('.hw-pb-tri button');
        if (triBtn) {
            const wrap = triBtn.closest('.hw-pb-tri');
            const isFb = !!wrap.dataset.fbblk;
            const id = wrap.dataset.pbblk || wrap.dataset.fbblk;
            const val = triBtn.dataset.val || '';
            const key = isFb ? 'stFallbackBlocks' : 'stBlockRules';
            if (!s[key] || typeof s[key] !== 'object') s[key] = {};
            if (!val) delete s[key][id];
            else s[key][id] = val;
            saveCfg();
            wrap.querySelectorAll('button').forEach(b => {
                b.classList.toggle('on', b === triBtn);
                b.classList.toggle('is-on', b === triBtn && val === 'on');
                b.classList.toggle('is-off', b === triBtn && val === 'off');
            });
            return;
        }

        const actBtn = ev.target.closest('[data-pbact]');
        if (!actBtn || actBtn.disabled) return;
        const act = actBtn.dataset.pbact;
        if (act === 'snap-blocks') {
            const blks = listStPromptBlocks(ctx);
            s.stBlockRules = {};
            for (const b of blks) s.stBlockRules[b.identifier] = b.enabled ? 'on' : 'off';
            saveCfg();
            rerender();
            toast?.('success', `Снято состояние блоков Prompt Manager: ${blks.length}`);
        } else if (act === 'clear-blocks') {
            s.stBlockRules = {};
            saveCfg();
            rerender();
            toast?.('info', 'Все блоки профиля сброшены в режим «Авто»');
        } else if (act === 'snap-fb') {
            const cm = ctx?.extensionSettings?.connectionManager;
            const curProf = listStConnectionProfiles(ctx).find(p => p.id === cm?.selectedProfile);
            s.stFallbackConn = curProf?.name || '';
            s.stFallbackPreset = String(ctx?.chatCompletionSettings?.preset_settings_openai || '');
            s.stFallbackBlocks = {};
            for (const b of listStPromptBlocks(ctx)) s.stFallbackBlocks[b.identifier] = b.enabled ? 'on' : 'off';
            saveCfg();
            rerender();
            toast?.('success', 'Текущие настройки ST сохранены как возврат по умолчанию (Fallback)');
        } else if (act === 'test-apply') {
            const res = await applyStPromptBinding(ctx, extractBindingFromCfg(s), { silent: false, toast });
            if (!res.applied) toast?.('info', 'Изменений не потребовалось (режим выключен или настройки уже совпадают)');
            rerender();
        }
    });
}
