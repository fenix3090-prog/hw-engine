// Локальные ключи поиска. Не отправляются модели и не становятся знаниями NPC.
const norm=v=>String(v??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
const hidden=(e,k)=>e?.m?.[k]?.hidden===true;
export function sceneMemoryQuery(st,query=''){
    const here=new Set((Array.isArray(st?.here)?st.here:[]).map(norm));
    const visible=(st?.ents||[]).filter(e=>e?.g==='Предметы'&&e.holder&&here.has(norm(e.holder))
        && e.a?.Ношение==='Надето'&&!hidden(e,'Ношение')&&!hidden(e,'Владелец и место'));
    return [String(query||''),String(st?.loc||'').replace(/\|\||\//g,' ').slice(0,200),
        ...visible.slice(0,4).map(e=>String(e.n||'').slice(0,70))].filter(Boolean).join(' ');
}
export function sameSceneLocation(a,b){
    const first=norm(a).replace(/\s*(?:\|\||\s+\/\s+)\s*/g,' / ');
    const second=norm(b).replace(/\s*(?:\|\||\s+\/\s+)\s*/g,' / ');
    return !!first&&first===second;
}
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(id);
function fingerprint(text){
    let h=2166136261,g=0x9e3779b9;
    for(let i=0;i<text.length;i++){
        const c=text.charCodeAt(i);
        h=Math.imul(h^c,16777619);
        g=Math.imul(g^c,0x85ebca6b)^g>>>13;
    }
    return (h>>>0).toString(36)+'_'+(g>>>0).toString(36);
}
const legacyBase=e=>'ent_l_'+fingerprint(JSON.stringify([norm(e?.g),norm(e?.n)]));
const entityList=st=>Array.isArray(st?.ents)?st.ents.filter(e=>e&&typeof e==='object'):[];
export function ensureEntityIds(st){
    const cards=entityList(st),claimed=new Set(cards.map(e=>e.hwId).filter(validId)),seen=new Set();
    for(const card of cards){
        if(validId(card.hwId)&&!seen.has(card.hwId)){
            seen.add(card.hwId);continue;
        }
        const base=legacyBase(card);
        let id=base;
        for(let i=2;claimed.has(id);i++)id=base+'_'+i.toString(36);
        card.hwId=id;claimed.add(id);seen.add(id);
    }
    return st;
}
export function ensureNewEntityId(st,entity){
    if(!entity||typeof entity!=='object')return '';
    const claimed=new Set(entityList(st).filter(e=>e!==entity).map(e=>e.hwId).filter(validId));
    if(validId(entity.hwId)&&!claimed.has(entity.hwId))return entity.hwId;
    const random=globalThis.crypto?.randomUUID?.()||
        Date.now().toString(36)+'_'+Math.random().toString(36).slice(2);
    const base='ent_n_'+random;
    let id=base;
    for(let i=2;claimed.has(id);i++)id=base+'_'+i.toString(36);
    return entity.hwId=id;
}
// Используем существующую историю изменений, без копий состояния или запросов.
export function entityJournal(view,subject,{limit=50,legacyName=''}={}){
    const rows=Array.isArray(view?.rows)?view.rows:[];
    const entities=Array.isArray(view?.entities)?view.entities:[];
    const byName=n=>entities.filter(e=>norm(e?.n)===norm(n));
    const input=typeof subject==='string'?subject.trim():'';
    const explicitId=typeof subject==='object'&&subject?.hwId||entities.find(e=>e?.hwId===input)?.hwId
        ||(rows.some(r=>r.whoId===input||r.targetId===input)||input.startsWith('ent_')?input:'');
    const object=typeof subject==='object'&&subject?subject:
        explicitId?entities.find(e=>e?.hwId===explicitId):
        byName(input).length===1?byName(input)[0]:null;
    const id=validId(explicitId||object?.hwId)?(explicitId||object.hwId):'';
    const name=norm(object?.n||(explicitId?legacyName:input));
    const conflicts=!!name&&rows.some(r=>
        (r.whoId&&r.whoId!==id&&norm(r.who)===name)||(r.targetId&&r.targetId!==id&&norm(r.target)===name));
    // Новый ID с повторно использованным именем никогда не получает чужие
    // записи без ID. Для старого ID fallback допустим лишь при точном имени,
    // которому этот ID был выдан, и отсутствии второго носителя.
    const safeLegacy=!!name&&byName(name).length<=1&&!conflicts
        &&(!id||(object&&id===legacyBase(object)));
    const ref=(value,refId)=>refId?!!id&&id===refId:safeLegacy&&norm(value)===name;
    return rows.filter(r=>ref(r.who,r.whoId)||ref(r.target,r.targetId))
        .slice(0,Math.max(1,Math.min(200,Number(limit)||50)));
}
