// Схема принадлежит игре, не установленной версии расширения. Старые снимки только читаем.
import {unpackState} from './chat-storage.js';
import {migrationPlan,importRows} from './ledger-import.js';
import {personFields,memoryGroup,isPerson} from './character-memory.js';
import {privateAttribute} from './personal-data.js';

export const FRESH_FORMAT='hw_fresh_format';
export const MODERN_FORMAT=2;
const explicit=st=>Number(st?.hwFormat)===2?2:Number(st?.hwFormat)===1?1:0;
const oldHistory=md=>Number(md?.hw_volume)>1||!!Object.keys(md?.hw_story?.nodes||{}).length||
    !!md?.hw_arc_gz||!!md?.hw_arc?.length||!!md?.hw_saves?.length||!!md?.hw_manual_archive;
const hasSwipes=m=>!!Object.keys(m?.extra?.hw_swipes||{}).length||
    (Array.isArray(m?.swipe_info)&&m.swipe_info.some(x=>x?.extra?.hw_state));

export function isNewCampaign(ctx) {
    const md=ctx?.chatMetadata,chat=ctx?.chat;
    if(!md||!Array.isArray(chat)||ctx.groupId||md.hw_init||oldHistory(md)||
        Array.isArray(md.hw_retired_templates))return false;
    let visible=0;
    for(const m of chat){
        if(!m)continue;
        if(m.extra?.hw_state||hasSwipes(m)||m.extra?.hw_src||m.extra?.hw_turn_id)return false;
        if(m.is_system)continue;
        if(m.is_user||++visible>1||/^\s*\[ТОМ\s+\d/i.test(String(m.mes||'')))return false;
    }
    return true;
}

const packedFormats=new WeakMap();
function snapshotFormat(snapshot){
    if(!snapshot?.hwPacked)return explicit(snapshot);
    if(!packedFormats.has(snapshot))packedFormats.set(snapshot,explicit(unpackState(snapshot)));
    return packedFormats.get(snapshot);
}
export function campaignFormat(ctx,retirementFormat=false,alreadyNew) {
    const md=ctx?.chatMetadata,chat=ctx?.chat||[];
    let hasLegacySwipes=false;
    for(let i=chat.length-1;i>=0;i--){
        const snap=chat[i]?.extra?.hw_state;
        if(!snap){hasLegacySwipes||=hasSwipes(chat[i]);continue;}
        try{return snapshotFormat(snap)||(retirementFormat?2:1);}
        catch{return retirementFormat?2:1;}
    }
    if(md?.hw_init)return explicit(md.hw_init)||(retirementFormat?2:1);
    if(retirementFormat)return 2;
    if(hasLegacySwipes||oldHistory(md))return 1;
    return Number(md?.[FRESH_FORMAT])===2||(alreadyNew??isNewCampaign(ctx))?2:1;
}

const aliases = [
    ['Родство и отношения','Связи с другими'],['Мысли','Мысли и мотивы'],
    ['Здоровье и зависимости','Самочувствие и лечение']
];
const rankKinds=new Set(['rank','talent','skill','ability']);
const protectedField=a=>a?.hidden||a?.type==='number'||privateAttribute(a?.name);
const hasValue=v=>v!=null&&String(v).trim()!=='';

export function seedModernStarter(state,starterDefinitions){
    const defs=new Map(starterDefinitions.map(x=>[x.name,new Map((x.attributes||[]).map(a=>[a.name,a]))]));
    for(const e of state.ents){
        if(!isPerson(e))continue;
        const meta=defs.get(e.n),skip=k=>protectedField(meta?.get(k)||{name:k});
        // Existing definitions remain untouched; make only deterministic, safe additions
        // to an initial state. Composite/unsupported values remain in source fields.
        const projection=personFields(e,undefined,skip);
        for(const [name,value] of Object.entries(projection)){
            if(!memoryGroup(name)||skip(name)||!hasValue(value)||hasValue(e.a[name]))continue;
            e.a[name]=value;
        }
        for(const [from,to] of aliases){
            if(skip(from)||skip(to)||hasValue(e.a[to])||!hasValue(projection[from]))continue;
            e.a[to]=projection[from];
        }
        // The stock opening uses an explicitly labelled full plan and an inventory
        // line with a parenthetical qualifier. Do not infer unlabeled intentions.
        const plan=e.a['Сознание и планы'];
        if(!skip('Сознание и планы')&&!skip('Личные цели')&&!hasValue(e.a['Личные цели'])&&typeof plan==='string'){
            const m=/^\s*План\s*:\s*([^|\r\n]+)$/i.exec(plan);
            if(m)e.a['Личные цели']=m[1].trim();
        }
        const items=e.a['Инвентарь и изученная материя'];
        if(!skip('Инвентарь и изученная материя')&&typeof items==='string'){
            for(const line of items.split(/\s*\|\s*|\r?\n/)){
                const m=/^\s*(При себе|Изученная материя)(?:\s*\([^()]+\))?\s*:\s*(\S.*)$/i.exec(line);
                if(!m)continue;
                const to=m[1].toLowerCase()==='при себе'?'При себе':'Изученная материя';
                if(!skip(to)&&!hasValue(e.a[to])&&!/^(?:пусто|нет|неизвестно)[.!]?$/i.test(m[2].trim()))e.a[to]=m[2].trim();
            }
        }

    }
    // General-only parses explicit rank/skills and typed belongings, not personal data.
    const normalized=state.ents.map(e=>({...e,m:Object.fromEntries([...(defs.get(e.n)||[])].map(([k,a])=>[k,{hidden:a.hidden,type:a.type}]))}));
    const plan=migrationPlan({...state,ents:normalized},'',true);
    importRows(state,plan,new Set(plan.out.filter(x=>!x.conflict&&(!x.r||rankKinds.has(x.r.kind))).map(x=>x.id)));
    state.hwFormat=MODERN_FORMAT;
    return state;
}
