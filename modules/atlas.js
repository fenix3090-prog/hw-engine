// Общая геометрия для чертежа, редактора, маршрутов и проверки свидетелей.
export const ground = '1-й этаж';
const norm = v=>String(v??'').trim().toLowerCase().replace(/ё/g,'е');
export const same=(a,b)=>norm(a)===norm(b);
export const layoutKey=(loc,b,f=ground)=>[loc,b].map(norm).join('::')+(same(f,ground)?'':'@@'+norm(f));
export const labelOf=a=>[a.locName,a.tab,a.floor,a.room].filter(Boolean).join(' · ');
export const positionOf=e=>String(e?.a?.['Состояние и место']||e?.a?.['Местоположение']||e?.a?.['Локация']||'');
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
    const src=plan.cells.find(c=>same(c.key,a.room)),dst=plan.cells.find(c=>same(c.key,b.room));
    if(!src||!dst)return null;
    const sound=path(plan,src.key,dst.key,'sound');
    const door=links(plan).find(l=>pair(l.a,l.b)===pair(src.key,dst.key));
    const loud=/крик|крикнул|грохот|закрича|громк|прокрича/i.test(proof);
    const quiet=/ш[её]пот|прошеп|шепнул|на ухо|тих[оим]+ голос/i.test(proof);
    return {see:src.light!=='dark' && !/невидим(?:ый|ой|ая|ым)|в полной темноте/i.test(proof) &&
        (src===dst||!!(door&&['open','arch'].includes(door.state)&&door.distance*(plan.scale||1)<=(src.light==='dim'?3:9))),
        hear:!!sound && sound.cost<=(quiet?0:loud?24:8)};
}
export function pin(st,e,addr){
    st.map??={};st.map.pins??={};st.map.placements??={};
    const label=labelOf(addr);
    st.map.pins[e.n]=label;
    st.map.placements[e.n]={...addr,label,base:positionOf(e)};
    if(e.p)st.loc=label;
}
export function unpin(st,name){
    if(st.map?.pins)delete st.map.pins[name];
    if(st.map?.placements)delete st.map.placements[name];
}
export function pinned(st,e){
    const a=st.map?.placements?.[e.n];
    if(!a||st.map.pins?.[e.n]!==a.label||a.base!==positionOf(e)||(e.p&&!same(a.label,st.loc)))return null;
    return a;
}
export function addressMatch(st,text,meta){
    const raw=norm(text).replace(/(?:^|\s)(?:не в|вне|мимо|покину[лв]а?|уш[её]л из|в сторону)\s+[^,.;|]+/g,' ');
    if(!raw)return null;
    const t=' '+raw.replace(/(?:перв[а-яё]*|1-(?:й|м|ом))\s+этаж[а-яё]*/g,'1-й этаж')
        .replace(/(?:втор[а-яё]*|2-(?:й|м|ом))\s+этаж[а-яё]*/g,'2-й этаж')
        .replace(/(?:трет[а-яё]*|3-(?:й|м|ом))\s+этаж[а-яё]*/g,'3-й этаж').replace(/[^\p{L}\d]+/gu,' ').trim()+' ';
    const hit=w=>!!w&&t.includes(' '+norm(w).replace(/[^\p{L}\d]+/gu,' ').trim()+' ');
    const locs=st.ents.filter(e=>e.g==='Локации');
    const explicit=locs.filter(l=>hit(l.n));
    const choices=[];
    for(const l of (explicit.length?explicit:locs)){
        for(const attrKey of Object.keys(l.a||{})){
            const parts=attrKey.split(/\s+\/\s+/);
            if(parts.length<2||meta?.test(parts.at(-1))||meta?.test(parts[0]))continue;
            const tab=parts[0],room=parts.slice(parts.length>2?2:1).join(' / '),floor=parts.length>2?parts[1]:ground;
            if(!hit(tab)||(/усадьб|сильвер/i.test(l.n)&&/^(дом|двор|подвал)$/i.test(tab)))continue;
            const f=hit(floor),r=hit(room);
            choices.push({locName:l.n,attrKey,tab,room,floor,f,r,sub:parts.slice(1).join(' / ')});
        }
    }
    if(!choices.length)return null;
    const longest=choices.reduce((m,x)=>Math.max(m,x.tab.length),0);
    let list=choices.filter(x=>x.tab.length===longest);
    if(list.some(x=>x.f))list=list.filter(x=>x.f);
    else if(/\d+\s+(?:й |м )?этаж|подвал|чердак/.test(t))return null;
    if(list.some(x=>x.r)){
        list=list.filter(x=>x.r);
        const size=Math.max(...list.map(x=>x.room.length));
        list=list.filter(x=>x.room.length===size);
    }
    const a=list[0];
    if(list.some(x=>x.locName!==a.locName||x.tab!==a.tab))return {ambiguous:true,label:text};
    const exact=list.length===1 && a.r;
    const result={locName:a.locName,tab:a.tab,floor:exact||a.f?a.floor:'',attrKey:exact?a.attrKey:a.tab,
        room:exact?a.room:'',sub:exact?a.sub:''};
    return {...result,label:labelOf(result)};
}
