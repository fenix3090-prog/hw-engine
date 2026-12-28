// Именной учёт состояния. Место и бытовые условия комнаты остаются независимыми.
import {hasName,firstWord,clone} from './utils.js';
const hold=/заточ[её]н|пленни|под стражей|удержива|под замком|заперт[аы]?(?![а-яё])|прикован[аы]?|в\s+оковах|на\s+цепи|заключ[её]н|узни[кц]|в плену|в качестве плен/i;
const free=/(?:^|\s)(?:на свободе|отпущен[аы]?|освобожд[её]н[аы]?|больше не (?:заперт|узни|в плену)|снят[аы]? с уч[её]та|покинул[аи]? подвал|сбежал[аи]? из)/i;
const guest=/навеща|навестил|в\s+гостях|проверил|заш[её]л|зашла|загляну|осматрив|гостит|у\s+двери|перед\s+камерой|в гостях|сопровожда|проверя[ею]т|посети[лт]|приносит|прин[её]с|ухажива|охраня|дежури|сторожит|обход|пришл[аи] (?:к|дать)|вош[её]л (?:к|дать)|спустил[а-яё]* (?:к|дать)/i;
const empty=/пуст[аоы]?([.,! ]|$)|никого|никто|раньше|прежде|бывш|покинул|перевед[её]н[аы]? из|отсюда перевели|был[аи]? заточен|выш(?:ел|ла|ли)|освобожд|отпущен|пустует|больше нет|нет жильц|не находится|не заперт|планирует/i;
const current=(s)=>String(s||'').replace(/\[[^\]]+\]/g,'').trim();
const codes=t=>[...t.matchAll(/(?:^|[^а-яa-z0-9])(?:к|k)\s*[-№]?\s*([1-6])(?![а-яёa-z0-9]|\s*[-–]?\s*(?:му|й|м)?\s*этаж)/gi)].map(m=>'К'+m[1]);
const identity=(s,e,st)=>hasName(s,e.n)&&(s.toLowerCase().includes(e.n.toLowerCase())||st.ents.filter(x=>firstWord(x.n)===firstWord(e.n)).length===1);
const sameResident=(text,e)=>[e.n,firstWord(e.n)].some(n=>n.toLowerCase()===text.trim().replace(/[.,;!]$/,'').toLowerCase());
export function confinement(st,e,manor,clause){
    if(!manor?.a||e.p)return {code:'',free:true};
    const place=current(clause),history=st.hwCustody?.released?.find(a=>a.name===e.n);
    const released=free.test(place)&&!/(?:не |ещё не |если )+(?:освобожд|отпущ|на свободе)/i.test(place);
    const denied=/(?:^|[\s,])(?:не (?:узни|заточ|в плену|под страж|прикован|заключ|в камере|заперт)|не в [кk]\s*[1-6]|бывш|вчера|прежде|завтра|собирается|планирует|если )/i.test(place);
    if(released||guest.test(place)||denied)return {free:true,released};
    const captive=hold.test(place)&&!empty.test(place);
    const direct=codes(place);
    const previous=st.hwCustody?.active?.find(p=>p.name===e.n);
    const assigned=direct.length===1&&st.cells?.[direct[0]]?.occupants?.includes(e.n)&&!history;
    if(assigned&&!empty.test(place)&&Object.hasOwn(manor.a,'Подвал / '+direct[0]))return {code:direct[0],captive:true};
    const transfer=previous&&/(?:перевед[её]н[аы]?|перемещ[её]н[аы]?|перевели|перешл[аи]|переш[её]л|перевод).{0,30}в\s*(?:комнату\s*)?[кk]\s*[1-6]/i.test(place);
    if(previous&&direct.length&&!released&&!guest.test(place)&&!/(?:если|завтра|не перев|планир|собира|хочет|раньше|ранее|прежде)/i.test(place)&&
        (transfer||!empty.test(place)&&previous.code===direct.at(-1))&&Object.hasOwn(manor.a,'Подвал / '+direct.at(-1)))
        return {code:direct.at(-1),captive:true};
    if(captive&&(new Set(direct).size===1||transfer)&&Object.hasOwn(manor.a,'Подвал / '+direct.at(-1)))
        return {code:direct.at(-1),captive:true};
    if(new Set(direct).size>1)return {free:true};
    if(history&&!captive&&current(manor.a['Подвал / '+history.code]).slice(0,480)===history.before)return {free:true,released:true};
    const hits=[];
    for(const [k,v] of Object.entries(manor.a||{})){
        const m=/^Подвал\s*\/\s*[КK]([1-6])$/i.exec(k);
        if(!m||direct.length&&direct[0]!=='К'+m[1]||typeof v!=='string'||!hasName(v,e.n))continue;
        const lines=current(v).split(/(?<=[.!?;])\s+|\n+/);
        let hit=false;
        for(const sentence of lines){
            if(empty.test(sentence)&&(/сейчас|пуст|никого/i.test(sentence)||identity(sentence,e,st))){hit=false;continue;}
            if(identity(sentence,e,st)&&!guest.test(sentence)&&!/(?:имя|портрет|вещи|послание|следы|письмо|для |ожидает|вспоминает)/i.test(sentence)&&
                (hold.test(sentence)||/обитател|жильц|содержится|помещ[её]н|занята|сейчас (?:здесь|внутри)|внутри[: ]/i.test(sentence)||sameResident(sentence,e)))hit=true;
        }
        if(hit)hits.push('К'+m[1]);
    }
    const code=hits.length===1?hits[0]:'';
    return {code,captive:!!code,visitor:!code&&direct.length>0};
}
export function personCare(st,name,room){
    const p=st.hwCustody?.active?.find(x=>x.name===name);
    return p?{...room,food:p.food,water:p.water,since:p.since}:room;
}
export function syncCare(st,manor,groups,fresh){
    const old=st.hwCustody?.active||[];
    let released=(st.hwCustody?.released||[]).filter(x=>st.ents.some(e=>e.n===x.name));
    const active=[];
    for(const {code,names,cell} of groups){
        const legacy=cell.occupants;
        for(const name of names){
            const prev=old.find(x=>x.name===name);
            const reset=Array.isArray(legacy)&&!legacy.includes(name);
            const source=prev||(!reset?cell:fresh(st.time));
            active.push({name,code,since:source.since,food:clone(source.food),water:clone(source.water),
                arrived:prev?.code===code?prev.arrived||prev.since:prev?st.time:source.since});
        }
        cell.occupants=names;
    }
    released=released.filter(x=>!active.some(y=>y.name===x.name));
    for(const p of old){
        if(active.some(a=>a.name===p.name)||released.some(a=>a.name===p.name))continue;
        const e=st.ents.find(x=>x.n===p.name);
        if(!e)continue;
        const place=String(e.a?.['Состояние и место']||e.a?.['Местоположение']||'');
        if(free.test(place)&&!/(не |если )(освобожд|отпущ|на свободе)/i.test(place))
            released.push({name:p.name,code:p.code,since:p.since,t:st.time,before:current(manor.a['Подвал / '+p.code]).slice(0,480)});
    }
    if(!active.length&&!released.length){delete st.hwCustody;return;}
    st.hwCustody={active,released:released.slice(-24)};
    for(const {code,cell} of groups)project(st,code,cell);
}
function project(st,code,cell){
    const all=st.hwCustody?.active?.filter(x=>x.code===code)||[];
    if(!all.length)return;
    cell.since=all.map(x=>x.since).sort()[0];
    for(const field of ['food','water']){
        const oldest=all.map(x=>x[field]).sort((a,b)=>String(a.lastAt||'').localeCompare(String(b.lastAt||'')))[0];
        cell[field]=clone(oldest);
    }
}
export function recordCare(st,code,cell,prev,who=''){
    const all=st.hwCustody?.active?.filter(x=>x.code===code)||[];
    if(!all.length)return;
    const named=all.filter(x=>x.name===who);
    const targets=!who?all:named.length?named:all.filter(x=>firstWord(x.name)===who);
    if(!who||targets.length===1)for(const p of targets){
        if(prev.since!==cell.since)p.since=cell.since;
        for(const field of ['food','water'])if(JSON.stringify(prev[field])!==JSON.stringify(cell[field])){
            const count=(Number(p[field].count)||0)+(cell[field].count>prev[field].count?1:0);
            p[field]={...cell[field],count:cell[field].ever?Math.max(1,count):0};
        }
    }
    project(st,code,cell);
}
export function custodyPrompt(st,query=''){
    const active=st.hwCustody?.active||[];
    if(!active.length)return '';
    const nearby=/подвал|камер[еау]|плен|заточ|узни|[кk][1-6]/i.test(st.loc+' '+query);
    const rows=active.filter(p=>nearby||st.here?.includes(p.name)||hasName(query,p.name));
    if(!rows.length)return '';
    const lines=['Несвобода и насилие не вызывают смирения и благодарности: еда, вода и отсутствие побоев от тюремщика — подачка ради выживания, а не доброта. Пленник НЕ говорит «спасибо» за хлеб/воду и не смягчается за пару бесед; он сохраняет свой характер, злость, гордость, презрение, страх и недоверие (кроме прямого [ВНУШЕНИЕ]/[ПРИКАЗ]).'];
    for(const p of rows){
        const room=st.cells?.[p.code];
        const parts=[p.name,p.code,'с '+p.since,'еда '+(p.food?.ever?p.food.lastAt:'нет записи'),'вода '+(p.water?.ever?p.water.lastAt:'нет записи'),room?.temp?.current,room?.comfort?.score!=null?'быт '+room.comfort.score+'/10':''];
        lines.push(parts.filter(Boolean).join(' · '));
    }
    return lines.join('\n').slice(0,820);
}
