import {fieldText,isModernSnapshot} from './runtime-field.js';

// Общая геометрия для чертежа, редактора, маршрутов и проверки свидетелей.
export const ground = '1-й этаж';
const norm = v=>String(v??'').trim().toLowerCase().replace(/ё/g,'е');
export const same=(a,b)=>norm(a)===norm(b);
export const layoutKey=(loc,b,f=ground)=>[loc,b].map(norm).join('::')+(same(f,ground)?'':'@@'+norm(f));
export const labelOf=a=>[a.locName,a.tab,same(a.tab,a.floor)?'':a.floor,a.room].filter(Boolean).join(' · ');
export const POSITION_FIELD='Состояние и место';
const addressKeys=['Местоположение','Локация','Адрес','Здание','Этаж','Комната','Помещение'];
const hasPosition=e=>Object.keys(e?.a||{}).some(k=>same(k,POSITION_FIELD));
export function legacyPositionFields(e,modern=false){
    if(modern||hasPosition(e))return {};
    return Object.fromEntries(addressKeys.map(k=>[k,fieldText(e,k,true)]).filter(([,v])=>v!=null));
}
export function positionOf(e,modern=false){
    if(hasPosition(e))return String(fieldText(e,POSITION_FIELD,true)??'');
    const old=legacyPositionFields(e,modern);
    return String(old.Местоположение||old.Локация||old.Адрес||'');
}
const num=(n,a,b)=>Math.max(a,Math.min(b,Math.round(Number(n)||0)));
export const collision=(a,b)=>a.gx<b.gx+b.gw && b.gx<a.gx+a.gw && a.gy<b.gy+b.gh && b.gy<a.gy+a.gh;
export function fit(cells,cell,seek=false){
    const c={...cell,gw:num(cell.gw,1,12),gh:num(cell.gh,1,64)};
    c.gx=num(c.gx,0,12-c.gw);c.gy=num(c.gy,0,4096);
    const ok=()=>!cells.some(r=>collision(r,c));
    if(ok())return c;
    if(!seek)return null;
    const end=Math.max(...cells.map(x=>x.gy+x.gh));
    for(c.gy=0;c.gy<=end;c.gy++)for(c.gx=0;c.gx<=12-c.gw;c.gx++)if(ok())return c;
}
export function normalizeCells(list){
    const out=[],seen=new Set();
    for(const c of list||[]){
        const key=norm(c?.key);
        if(!key||seen.has(key))continue;
        seen.add(key);
        out.push(fit(out,c,true));
    }
    return out;
}
export function contact(a,b){
    const xl=Math.max(a.gx,b.gx),xr=Math.min(a.gx+a.gw,b.gx+b.gw);
    const yt=Math.max(a.gy,b.gy),yb=Math.min(a.gy+a.gh,b.gy+b.gh);
    if(xr===xl && yb>yt)return {x:xl,y:(yt+yb)/2,side:a.gx<b.gx?'right':'left',vert:true};
    if(yb===yt && xr>xl)return {x:(xl+xr)/2,y:yt,side:a.gy<b.gy?'bottom':'top',vert:false};
    return null;
}
export const pair=(a,b)=>JSON.stringify([norm(a),norm(b)].sort());
export const doorNames={open:'Открыта',closed:'Закрыта',locked:'Заперта',wall:'Стена',arch:'Проём'};
export function links({cells=[],doors=[]}){
    const edits=new Map(doors.filter(d=>Object.hasOwn(doorNames,d?.state)).map(d=>[pair(d.a,d.b),d.state]));
    const out=[];
    const auto=new Map();
    for(const a of cells){
        if(!a.door||a.door==='auto'){
            const hasHall=cells.some(b=>b.kind==='corridor'&&contact(a,b));
            auto.set(a,hasHall?'hall':'any');
        }
    }
    const opens=(a,b,s)=>a.door===s||(s==='bottom'&&a.door==='arch_bottom'&&b.kind==='corridor')||
        (auto.has(a)&&(auto.get(a)==='any'||b.kind==='corridor'));
    for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++){
        const a=cells[i],b=cells[j],p=contact(a,b);if(!p)continue;
        const hasDoor=opens(a,b,p.side)||opens(b,a,contact(b,a).side);
        const state=edits.get(pair(a.key,b.key)) || (hasDoor?(a.door==='arch_bottom'&&p.side==='bottom'||b.door==='arch_bottom'&&p.side==='top'?'arch':'open'):'wall');
        const distance=Math.hypot((a.gx-b.gx)+(a.gw-b.gw)/2,(a.gy-b.gy)+(a.gh-b.gh)/2);
        out.push({...p,a:a.key,b:b.key,state,distance});
    }
    return out;
}
export function path(plan,start,end,mode='walk'){
    const nodes=new Map(plan.cells.map(c=>[c.key,c]));
    if(!nodes.has(start)||!nodes.has(end))return null;
    const todo=new Set(nodes.keys()),dist=new Map([[start,0]]),prev=new Map(),edges=links(plan);
    while(todo.size){
        let u,cost=Infinity;
        for(const x of todo)if(dist.get(x)<cost){u=x;cost=dist.get(x);}
        if(!u)break;
        if(u===end){
            const rooms=[u];while(prev.has(u)){u=prev.get(u);rooms.unshift(u);}
            return {rooms,cost};
        }
        todo.delete(u);
        for(const e of edges){
            const v=e.a===u?e.b:e.b===u?e.a:null;
            if(!todo.has(v)||e.state==='wall'||(mode==='walk'&&e.state==='locked'))continue;
            const closed=['locked','closed'].includes(e.state);
            if(mode==='sound'&&(nodes.get(u).silent||nodes.get(v).silent))continue;
            const d=cost+e.distance*(plan.scale||1)+(closed?(mode==='sound'?8:1):0);
            if(d<(dist.get(v)??Infinity)){dist.set(v,d);prev.set(v,u);}
        }
    }
    return null;
}
export function senses(a,b,plan,proof=''){
    if(!a?.locName||!b?.locName)return null;
    const no={see:false,hear:false};
    for(const k of ['locName','tab','floor']){
        if(a[k]&&b[k]&&!same(a[k],b[k]))return no;
        if(!a[k]||!b[k])return null;
    }
    if(!a.room||!b.room||!plan)return null;
    const resolve=address=>plan.cells.find(c=>address.point&&c.ref===address.point)||plan.cells.find(c=>same(c.key,address.room));
    const src=resolve(a),dst=resolve(b);
    if(!src||!dst)return null;
    const sound=path(plan,src.key,dst.key,'sound');
    const door=links(plan).find(l=>pair(l.a,l.b)===pair(src.key,dst.key));
    const loud=/крик|крикнул|грохот|закрича|громк|прокрича/i.test(proof);
    const quiet=/ш[её]пот|прошеп|шепнул|на ухо|тих[оим]+ голос/i.test(proof);
    return {see:src.light!=='dark' && !/невидим(?:ый|ой|ая|ым)|в полной темноте/i.test(proof) &&
        (src===dst||!!(door&&['open','arch'].includes(door.state)&&door.distance*(plan.scale||1)<=(src.light==='dim'?3:9))),
        hear:!!sound && sound.cost<=(quiet?0:loud?24:8)};
}
export function pin(st,e,addr,modern=isModernSnapshot(st)){
    st.map??={};st.map.pins??={};st.map.placements??={};
    const label=labelOf(addr);
    st.map.pins[e.n]=label;
    st.map.placements[e.n]={...addr,label,base:positionOf(e,modern)};
    if(e.p)st.loc=label;
}
export function unpin(st,name){
    if(st.map?.pins)delete st.map.pins[name];
    if(st.map?.placements)delete st.map.placements[name];
}
// При правке состояния после разделителя адрес остаётся тем же.
const placeHead=raw=>String(raw??'').split(/\s+\|\s+/)[0].trim();
export function pinned(st,e,modern=isModernSnapshot(st)){
    const a=st.map?.placements?.[e.n];
    const now=positionOf(e,modern);
    if(!a||st.map.pins?.[e.n]!==a.label||(a.base!==now&&!(a.source==='manual'&&placeHead(a.base)===placeHead(now)))||(e.p&&!same(a.label,st.loc)))return null;
    return a;
}
export {resolveBuilding as addressMatch} from './positions.js';
