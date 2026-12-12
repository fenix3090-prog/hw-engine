// Атлас. Рисунок существует только в интерфейсе. В снимках остаются точки и штрихи редактора.
import {esc} from './utils.js';
const ink='#4c3728',light='#ffebba';
const loop=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const fmt=x=>Math.round(x*10)/10;
const at=(x,y,k,g,a=0)=>`<g transform="translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(a)}) scale(${fmt(k)})">${g}</g>`;
const line=(d,c=ink,w=1,dash='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${dash?'stroke-dasharray="'+dash+'"':''}/>`;
const fill=(d,c,s=ink,w=.8)=>`<path d="${d}" fill="${c}" stroke="${s}" stroke-width="${w}"/>`;
const oval=(x,y,a,b,c,o)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${c}" opacity="${o}"/>`;
const word=(x,y,t,size,c=ink,weight=600,extra='')=>`<text x="${x}" y="${y}" text-anchor="middle" fill="${c}" font-weight="${weight}" font-size="${size}" ${extra}>${esc(t)}</text>`;
const cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
const rnd=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const pts=p=>(Array.isArray(p)?p:[]).filter(q=>Array.isArray(q)&&Number.isFinite(+q[0])&&Number.isFinite(+q[1])).map(q=>[+q[0],+q[1]]);
function curve(p){
    const a=pts(p);
    if(a.length<2)return '';
    let d='M'+a[0];
    for(let i=1;i<a.length-1;i++)d+=' Q'+a[i]+' '+fmt((a[i][0]+a[i+1][0])/2)+','+fmt((a[i][1]+a[i+1][1])/2);
    return d+' L'+a.at(-1);
}
const pine=oval(0,0,6,1.4,'#745830',.25)+line('M0 0v-12',ink,1.5)
    +fill('M0-19l-4 8 2-1-4 6 3-1-4 5 7-1 6 1-3-5 2 1-3-6 2 1Z','#406659','#364933',.65)
    +fill('M0-18l-3 6 2-1-4 6 3-1-4 5 6-1-2-2 2-1-1-3 1-2Z','#96a363','none');
const peak=fill('M-25 0l11-12 3 1L0-33l9 15 3-2L25-1l-9-3-5 4-5-3-6 2-7-2-10 3Z','#c6af82','#715338')
    +fill('M-24-1l11-10 2 1 11-22-3 16 3 3-7 9-4-1Z','#f0d7a4','none')
    +fill('M0-32l8 14-6-4-1 4-4-6-4 5Z','#fff2ce','none')
    +line('M0-26l7 12m-7-9 5 10m-5-7 5 12m-4-8 3 10m1-5 6 8m-3-9 6 8m-3-12 6 9m-4-10 8 12M-14-9l-5 6m14-10-6 7m8-5-6 6m9-7-6 7','#74593d',.7);
const flag=line('M0 0v-11')+fill('M0-10Q5-12 11-9L7-8l3 2Q5-7 0-5Z','#b64028',ink,.65);
function house(roof='#ad5035',shop=false){
    return fill('M-13 0v-14L-5-24l8 11V1Z','#ffde9a')+fill('M3 1v-14l12-1v12Z','#c49459')
      +fill('M-5-24l13-1 9 11L2-12Z',roof)+line('M-16-12l11-12 8 12',ink,1.7)
      +line('M-2-22l11-1M0-20l11-1M2-18l11-1M3-16l12-1','#e6b07f',.7)
      +fill('M-5-19l2 3-2 2-2-2Z','#684637')+line('M-13-12H3M-12-11l4 4m9-4-3 4m7-4v9m8-10v9M-5-22v8',ink,.95)
      +fill('M-8 0v-7q3-4 6 0v7Z','#70513a')+fill('M7-9h3v5H7Z','#54433b')
      +(shop?fill('M-14-11l17 1 4 6-25-1Z','#f7cc85')+fill('M-12-11l3 .2-2 6-4-.2ZM-6-10.5h3v6h-4ZM0-10h3l4 6H2Z','#b43725','none')+line('M-16-5V1M5-4v6')+fill('M-15-2H5v4h-20Z','#a66939'):'');
}
function tower(color){
    return fill('M-6 0v-18H6V0Z','#e7c384')+fill('M1 0v-17H6V0Z','#b28556','none')
        +fill('M-8-17L0-34l8 17Z',color)+line('M0-31l-4 12m3-8-1 7','#efce9a',.6)
        +line('M-1-14v5M-6-5h4M3-7h3M3-3h3',ink,1.3)+at(0,-32,.8,flag);
}
export function vignette(kind){
    const blue='#405e6a',tile='#a9442c';
    const tree=(x,y,k=1)=>at(x,y,k,pine);
    const shadow=oval(0,1,23,4,'#66502d',.21);
    switch(kind){
        case 'city':case 'manor':case 'guard':case 'entry':case 'tower':case 'temple':
            return shadow+(kind==='entry'?'':at(-3,-8,kind==='city'?1:.8,tower(tile))+at(8,-5,.7,house(blue)))+
            fill('M-15-14h3v3h4v-3h4v3h4v-3h4v3h4v-3h5V1h-28Z','#d4b37b')+
            fill('M-5 1v-6q5-7 10 0v6Z','#593c29')+at(-15,1,.8,tower(blue))+at(15,1,.7,tower(blue));
        case 'settlement':case 'district':
            return shadow+tree(20,-3,1.4)+tree(-18,1,1.4)+at(-3,-6,.8,tower(blue))+at(8,-3,.75,house(tile))+at(-9,2,.8,house())+at(11,3,.6,house('#765542'));
        case 'mountain':return at(7,-3,1,peak)+at(-10,1,.7,peak);
        case 'wild':return shadow+tree(14,-4,1.1)+tree(-9,-5,1.5)+tree(-18,1)+tree(4,2,1.8)+tree(-5,3);
        case 'anomaly':case 'dungeon':return shadow+at(0,0,.9,peak)+fill('M-10 1Q-9-20 1-17Q10-13 11 1Z','#493b39')+line('M-5-4Q1-24 6-4','#c89997',1.3);
        case 'road':return line('M-15 1h29M0 1v-26',ink,2.4)+fill('M-2-23h13l5 3-5 3H-2Z','#be7739')+fill('M2-15h-13l-4 3 4 3H2Z','#cc974e');
        case 'camp':return shadow+fill('M-22 0l11-20 16-2L20-1Z','#dfae64')+fill('M-21 0l10-20L1 0Z','#f2d89e')+fill('M-16 0l5-12 5 12Z',ink)+at(-11,-20,1,flag);
        default:return shadow+tree(-16,0,1.3)+at(0,0,1.2,house(kind==='tavern'?blue:tile,kind==='shop'))+(kind==='shop'?at(6,-29,.9,flag):'');
    }
}
const rose=`<circle r="19" stroke="${ink}" stroke-width=".6" fill="#ecd49a"/><circle r="15" stroke="#97532b" fill="none" stroke-dasharray=".8 2.15"/>`+
    loop(8,i=>at(0,0,i%2?.54:1,fill('M0-25L4 0h-8Z',i===0?'#ab4828':ink,ink,.65)+fill('M0-22V0h-3Z',light,'none'),i*45))+
    `<circle r="3" fill="#bf7731" stroke="${ink}"/>`+word(0,-28,'С',10)+word(0,33,'Ю',8)+word(-29,3,'З',8)+word(30,3,'В',8);
export function parchment(pre){
    const r=rnd(521);
    return `<radialGradient id="${pre}wash" r=".74"><stop stop-color="#f8e6bb"/><stop offset=".76" stop-color="#e7c68e"/><stop offset="1" stop-color="#bd8f56"/></radialGradient>
    <pattern id="${pre}paper" width="104" height="98" patternUnits="userSpaceOnUse">${loop(280,i=>oval(fmt(r()*104),fmt(r()*98),fmt(.15+r()*.9),.33,i%2?'#76472d':'#fffad1',.14))}</pattern>`;
}


function river(d){
    return d?line(d,'#ad915d',14)+line(d,'#fff0c8',11)+line(d,'#466e73',8)+line(d,'#7baeb0',6.5)+line(d,'#c8dcd0',1.25,'12 3 2 4'):'';
}
function decor(pre,plan,world){
    const r=rnd(251);
    const ref=k=>`<use xlink:href="#${pre+k}"/>`;
    const wood=(x,y,n,w,h)=>loop(n,i=>at(x+(r()-.5)*w,y+(i/n-.5)*h,.5+r()*.6,ref('pine')));
    const ridge=(x,y,n)=>loop(n,i=>at(x+i*26,y+Math.sin(i*.68)*15+r()*8,.6+r()*.9,ref('peak')));
    let g=loop(42,i=>at(r()*640,r()*420,1,line('M-16 0q16-10 33 0m-26 3q8-5 18 0','#be9559',.5)));
    if(world){
        g+=ridge(-15,49,11)+ridge(365,57,12)+ridge(383,363,6)+ridge(-13,395,9);
        g+=wood(166,125,48,105,73)+wood(50,87,28,77,65)+wood(298,126,30,78,59)+wood(575,151,35,99,66)+wood(455,285,22,82,52)+wood(185,300,30,87,39)+wood(68,379,28,112,53)+wood(625,401,42,229,51);
        g+=river('M-120 60C-45 82 72 60 95 137S180 184 160 219S73 238 72 275S167 257 220 315S260 349 285 456Q312 532 395 650');
        g+=line('M-34 310Q96 285 181 253T255 236M494 196Q434 106 352 77M501 208Q604 216 710 269','#b68b53',1.4,'1 4');
    }else{
        for(const f of plan.fields||[])g+=at(f.x,f.y,1,fill('M-27-15h54v30h-54Z','#dbbe6f','#a77944')+loop(9,i=>line('M-26 '+(i*3-12)+'h52','#ae8548',1.1)),f.angle||0);
        const trees=plan.trees||[];
        g+=trees.slice(0,100).map(t=>at(t.x,t.y,.6,ref('pine'))).join('');
        g+=wood(10,32,28,129,67)+wood(604,398,27,142,58)+wood(597,52,16,92,55)+wood(39,373,16,127,59);
        if(plan.wallPoly)g+=`<polygon points="${esc(plan.wallPoly)}" fill="none" stroke="#765338" stroke-width="5"/>`;
        g+=river(curve(plan.river));
        for(const p of plan.roads||[]){
            const d=curve(p);if(d)g+=line(d,'#c09a64',8)+line(d,'#f3d9a1',6);
        }
    }
    return g;
}
export function terrain(shape,pre){
    const a=pts(shape.points),type=shape.type;
    if(!a.length)return '';
    const d=curve(a),r=rnd(100+a.length);
    let g='';
    if(type==='river')g=river(d);
    if(type==='border')g=line(d,'#fce5b5',4)+line(d,'#a13e37',2,'8 3 1 3');
    if(type==='ward'||type==='forest'){
        const poly='M'+a.join('L')+'Z';
        g=`<path d="${poly}" fill="${type==='forest'?'#71934e':'#c77142'}" fill-opacity=".26" stroke="${type==='forest'?'#627448':'#914e2b'}" stroke-width="1.2" stroke-dasharray="3 2"/>`;
        if(type==='forest'){
            const x=a.map(p=>p[0]),y=a.map(p=>p[1]),left=Math.min(...x),top=Math.min(...y),w=Math.max(...x)-left,h=Math.max(...y)-top;
            for(let i=0;i<Math.min(128,w*h/80);i++){
                const px=left+r()*w,py=top+r()*h;
                let inside=false;
                a.forEach(([u,v],j)=>{
                    const [m,n]=a[(j+1)%a.length];
                    if((v>py)!==(n>py)&&px<(m-u)*(py-v)/(n-v)+u)inside=!inside;
                });
                if(inside)g+=at(px,py,r()*.6+.6,`<use xlink:href="#${pre}pine"/>`);
            }
        }
    }
    if(type==='ridge'){
        let count=0;
        for(let i=1;i<a.length;i++){
            const [x,y]=a[i-1],dx=a[i][0]-x,dy=a[i][1]-y,n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/21));
            for(let j=0;j<n&&count<75;j++,count++)g+=at(x+j*dx/n,y+j*dy/n,.65+r()*.6,`<use xlink:href="#${pre}peak"/>`);
        }
    }
    const average=i=>fmt(a.reduce((s,q)=>s+q[i],0)/a.length);
    if(type==='note')g+=at(...a[0],1,fill('M0 0l-4-7 4-5 4 5Z','#b33e23'));
    if(shape.name)g+=word(average(0),average(1)+(type==='note'?12:3),shape.name,11,ink,600,'font-style="italic" paint-order="stroke" stroke="#f9e9bd" stroke-width="3"');
    return g;
}
export function illuminate({level,id,slots=[],vb={x:0,y:0,w:640,h:420},grid=false,selected,tokens=()=>'',title=x=>x,edit=false,highlight=[],draft=[]}){
    const pre=edit?'hwSketch':'hwMappa',world=id==='kingdom',nodes=level.nodes,byId=new Map(nodes.map(n=>[n.id,n]));
    const ref=k=>'url(#'+pre+k+')',cover=`class="hw-vb-cover" x="${vb.x-180}" y="${vb.y-180}" width="${vb.w+360}" height="${vb.h+360}"`;
    let out=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" class="hw-mp-svg hw-mp-svg-rg hw-sheet hw-atlas" data-lvl="${esc(id)}" font-family="Georgia, DejaVu Serif, serif" stroke-linejoin="round" stroke-linecap="round">
      <defs>${parchment(pre)}<g id="${pre}pine">${pine}</g><g id="${pre}peak">${peak}</g>
      <pattern id="${pre}grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#906130" stroke-width=".65"/></pattern></defs>
      <rect ${cover} fill="${ref('wash')}"/><rect ${cover} fill="${ref('paper')}"/>
      <g pointer-events="none">${level.plain?'':decor(pre,level.plan||{},world)}${(level.terrain||[]).map(t=>terrain(t,pre)).join('')}</g>`;
    if(grid)out+=`<rect ${cover} fill="${ref('grid')}" opacity=".57" pointer-events="none"/>`;
    let times='';
    for(const [i,e] of (level.edges||[]).entries()){
        const a=byId.get(e.from),b=byId.get(e.to);if(!a||!b)continue;
        const x=(+a.x+(+b.x))/2,y=(+a.y+(+b.y))/2;
        const bends=pts(e.bends);
        const d=curve([[a.x,a.y],...bends.length?bends:[[x+9,y+(i%2?-17:16)]],[b.x,b.y]]);
        const hot=highlight.includes(i),dash=e.road==='secret'?'1 5':e.road==='path'?'3 3':'';
        const c=hot?'#136858':e.closed||e.blocked?'#ba4027':'#82502e';
        out+=`<g pointer-events="none">${line(d,c,hot?6:3.5,dash)+line(d,hot?'#d8ffbb':'#ffe6af',hot?2.5:1.75,dash)}</g>`;
        if(e.travel||e.closed||e.blocked){
            const [tx,ty]=bends.length?bends[Math.floor(bends.length/2)]:[x,y];
            const t=e.closed||e.blocked?'Закрыто':cut(String(e.travel),13);
            times+=at(tx,ty-13,1,`<rect x="${-(t.length*2.7+3)}" y="-8" width="${t.length*5.4+6}" height="13" rx="6" stroke="${c}" stroke-width=".65" fill="#faeac1"/>`+word(0,1.3,t,8,c));
        }
    }
    out+='<g pointer-events="none">'+times+'</g>';
    if(!edit){
        for(const s of slots.filter(s=>!nodes.some(n=>n.slotId===s.id||Math.hypot(n.x-s.x,n.y-s.y)<35))){
            out+=`<g class="hw-td-slot" data-mact="pick-slot" data-sid="${esc(s.id)}"><title>Свободный участок</title>${at(s.x,s.y,1,fill('M-10 0L0-8 10 0 0 8Z','#efdbad','#a77f46')+line('M-3 0H3M0-3V3','#905c32'))}</g>`;
        }
        for(const f of level.fog||[]){
            out+=`<g class="hw-rg-fog" data-mact="pick-fog" data-fid="${esc(f.id)}"><title>${esc(f.label)}</title>${at(f.x,f.y,1,`<circle r="10" stroke-dasharray="2 2" stroke="#7f613d" fill="#f3e0b5"/>`+word(0,4,'?',12)+word(0,21,cut(f.label||'',19),8.6,'#674b31',500,'font-style="italic" paint-order="stroke" stroke="#f3dba7" stroke-width="2"'))}</g>`;
        }
    }
    const occupied=nodes.map(n=>[+n.x-21,+n.y-37,42,42]);
    for(const n of nodes){
        const x=+n.x,y=+n.y,t=String(title(n.name)),name=cut(t,23),w=Math.min(170,Math.max(52,name.length*6.6+16));
        const ly=[16,-49,36,55,-68].find(d=>!occupied.some(([l,k,a,b])=>x-w/2<l+a&&x+w/2>l&&y+d+9>k&&y+d-9<k+b))??16;
        occupied.push([x-w/2,y+ly-9,w,18]);
        const label=at(0,ly,1,`<rect class="cart-title" x="${-w/2}" y="-8.5" rx="3" width="${w}" height="17" stroke="${n.status==='rumored'?'#97835c':ink}" stroke-width="1" ${n.status==='rumored'?'stroke-dasharray="3 2"':''} fill="#fff0ca"/>`+word(0,3.55,name,10,ink,700,'class="cart-caption"'));
        const badge=oval(0,2,27,5,'#aa762e',.16)+vignette(n.kind)+(Math.abs(ly)>20?line('M0 4L0 '+ly,ink,.5,'1 2'):'')+label;
        out+=`<g class="hw-rg-node ${selected===n.id?'sel':''}" data-mact="pick-node" data-nid="${esc(n.id)}" data-drill="${esc(n.drillId||'')}" data-drilltitle="${esc(n.name)}" data-drillkind="${esc(n.kind)}"><title>${esc(t+(n.status==='rumored'?' · Слухи':''))}</title>${at(x,y,1,badge)}${tokens(n,x,y-46)}</g>`;
    }
    if(!edit&&!level.plain)out+=`<g pointer-events="none">${at(45,46,.95,oval(0,0,35,35,'#f3d9a8',.9)+rose)}</g>`;
    if(edit&&draft.length)out+=line('M'+draft.join('L'),'#134f68',2,'5 3')+draft.map(([x,y],i)=>`<circle data-vertex="${i}" cx="${x}" cy="${y}" r="5" fill="#fef4d4" stroke="#25434d" stroke-width="2"/>`).join('');
    return out+'</svg>';
}
