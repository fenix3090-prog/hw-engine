// План с высоты птичьего полёта. Все привязки и координаты совпадают с редактором.
import {esc} from './utils.js';
import {segIntersectPt,mapMakeRng,mapHashStr,ptSegDistAndAngle,buildTopDownPlan} from './map-plan.js';
const loop=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const fmt=x=>Math.round(x*10)/10;
const at=(x,y,g,ang=0,s=1)=>`<g transform="translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(ang)}) scale(${Math.round(s*100)/100})">${g}</g>`;
const use=(pre,k)=>`<use xlink:href="#${pre+k}"/>`;
const path=(d,c='none',s='none',w=1,a='')=>`<path d="${d}" fill="${c}" stroke="${s}" stroke-width="${w}" ${a}/>`;
const rect=(x,y,w,h,c,s='none',b=1,a='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="${s}" stroke-width="${b}" ${a}/>`;
const ring=(x,y,r,c,s='none',w=.8,a='')=>`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${c}" stroke="${s}" stroke-width="${w}" ${a}/>`;
const ref=(p,t)=>'url(#'+p+t+')';
const ink='#392426';
function pattern(p,id,w,h,body){
    return `<pattern id="${p+id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${body}</pattern>`;
}
const poly=(r,n,rand)=>'M'+Array.from({length:n},(_,i)=>{
    const a=2*Math.PI*i/n,s=r*(.76+rand()*.32);return [fmt(s*Math.cos(a)),fmt(s*Math.sin(a))];
}).join('L')+'Z';
function kit(p){
    const r=mapMakeRng(2652);
    let out=pattern(p,'fleck',73,69,loop(145,i=>ring(r()*73,r()*69,.15+.9*r(),i%3?'#1f2519':'#fff3b9','none',0,'opacity=".15"'))+
        loop(12,i=>at(r()*73,r()*69,path('M-1 0l1 1 1-2m.4 2 .8-1','','#40371b',.35,'opacity=".29"').replace('fill=""','fill="none"'),i*57)));
    out+=pattern(p,'tile',4,3.2,path('M0 0h4M0 1.6h4M2 0v1.6M0 1.6v1.6','none','#301f22',.35,'opacity=".8"')+path('M0 .45h4M0 2h4','none','#ffe5a7',.23,'opacity=".7"'));
    out+=pattern(p,'stone',6,4,rect(0,0,6,4,'#a69579')+path('M0 0H6M0 2H6M3 0V2M0 2V4','none','#5a5244',.38));
    out+=pattern(p,'cropland',5,9,rect(0,0,5,9,'#b39950')+path('M1 0V9','none','#796334',1)+path('M2.4 1V8','none','#e1b661',1.8));
    out+=pattern(p,'board',3,5,rect(0,0,3,5,'#aa7543','#62482e',.6));
    for(let i=0;i<5;i++){
        const c=['#748036','#566e38','#8c8b3e','#597142','#976d32'][i];
        let f=at(2.5,3,path(poly(10,23,r),'#281f24','none',0,'opacity=".45"'));
        f+=path(poly(9,24,r),'#364230','#363721',.9);
        f+=loop(15,j=>{
            const x=Math.cos(j*2.35)*(j%6+1),y=Math.sin(j*2.35)*(j%6+1);
            return at(x-1,y-.8,path(poly(3.9,13,r),c,'#394323',.4)+path('M-2 0l1-2 2-.4M1 1l1-1','none','#d5d17a',.6,'opacity=".6"'));
        });
        out+=`<g id="${p}tree${i}">${f}</g>`;
    }
    out+=`<g id="${p}rock">${path('M-5-3L0-6 7-2 6 3 2 6-7 5Z','#635950','#372f29')+path('M-5-3L0-6 5-2 0 1-7 5Z','#bba887')+path('M0 1L4 5 6-2Z','#918071')}</g>`;
    out+=`<g id="${p}crystal">${path('M0-12L6-2 1 10-6 2Z','#58d1d1','#322647')+path('M0-11L1 10 5-2Z','#6e62ac')+path('M0-11L-3 1 0 0Z','#f3ffff')}</g>`;
    const palette=[['#b96433','#753622','#d58746'],['#696071','#413c4e','#95878b'],['#7c4132','#4b2d2b','#9c5233'],['#5d6b69','#38444f','#9da19a'],['#c58e46','#83582a','#dfa35c']];
    for(const [i,[top,side,lit]] of palette.entries()){
        const roof=rect(-14,-9,32,22,'#251824','none',0,'opacity=".46"')+rect(-16,-11,32,22,top,ink,1.3)+
            path('M-16-11L-6 0H6L16-11Z',lit,ink,.65)+path('M-16 11L-6 0H6L16 11Z',side,ink,.65)+
            path('M16-11L6 0 16 11Z','#1d1722','none',0,'opacity=".25"')+rect(-16,-11,32,22,ref(p,'tile'))+
            path('M-16-11L-6 0H6L16-11M-16 11L-6 0M6 0L16 11','none',ink,1.2)+
            path('M-15-11L-5 0H6L16-11M-15 11L-5 0M6 0L16 10','none','#e2b576',.38)+
            rect(-10,-7,4.7,5.3,'#9b8a78',ink,.65)+rect(-9,-6,2.7,3.3,'#251d22');
        out+=`<g id="${p}house${i}">${roof}</g>`;
    }
    out+=`<g id="${p}stall">${rect(-7,-3,15,9,'#593024',ink,.7)+loop(6,i=>rect(-8+i*2.6,-5,2.6,8,i%2?'#f1deb2':'#a5402c'))+path('M-8 0H8','none',ink,.65)}</g>`;
    out+=`<g id="${p}tent">${path('M-13 0L-6-10 6-10 13 0 6 10-6 10Z','#d4b37b',ink)+path('M-6-10L0 0 6-10Z','#f1d8a4')+path('M13 0L0 0-6 10H6Z','#986339')+path('M-13 0H13M-6-10L6 10M6-10L-6 10','none','#613e2c',.8)}</g>`;
    return out;
}
function nearest(lines,x,y){
    let best={d:1e6,x,y,ang:0};
    for(const l of lines)for(let i=1;i<l.length;i++){
        const [u,v]=l[i-1],[a,b]=l[i],m=ptSegDistAndAngle(x,y,u,v,a,b);
        if(m.d>=best.d)continue;
        const t=Math.max(0,Math.min(1,((x-u)*(a-u)+(y-v)*(b-v))/((a-u)**2+(b-v)**2||1)));
        best={...m,x:u+t*(a-u),y:v+t*(b-v)};
    }
    return best;
}
function roadline(pts){
    if(pts.length<2)return '';
    let d='M'+pts[0];
    for(let i=1;i<pts.length-1;i++){
        const corner=pts[i],toward=b=>corner.map((x,j)=>fmt(x*.82+b[j]*.18));
        d+=' L'+toward(pts[i-1])+' Q'+corner+' '+toward(pts[i+1]);
    }
    return d+' L'+pts.at(-1);
}
function townRoad(d,w,city=false){
    return path(d,'none','#5c5030',w+4,'opacity=".4"')+path(d,'none','#b59c64',w+2)+path(d,'none',city?'#b9a886':'#d7c096',w)+
        path(d,'none','#7f6a4c',w-.8,'stroke-dasharray=".1 5" opacity=".13"')+path(d,'none','#887046',.65,'stroke-dasharray="4 7 1 8" opacity=".65"');
}
const terrainKind=k=>['shop','tavern','building'].includes(k)?'inside':['dungeon','tower','temple'].includes(k)?'cave':['wild','mountain'].includes(k)?'forest':['anomaly','hazard'].includes(k)?'rift':k==='city'?'city':['camp','guard'].includes(k)?'camp':'village';
function baseLayer(p,plan,env,r,level){
    const city=env==='city',wild=env==='forest',rift=env==='rift',cave=env==='cave',camp=env==='camp';
    const roads=plan.roads||[],slots=plan.slots||[],water=plan.river||[];
    const field=ref(p,'cropland');
    const paper=cave?'#24202a':rift?'#483b5d':wild?'#53603a':city?'#9a9568':'#94924f';
    let g=rect(-700,-550,2060,1510,paper);
    if(level.plain)return rect(-700,-550,2060,1510,'#dbc89b');
    if(env==='inside'){
        return rect(-700,-550,2060,1510,'#4e392d')+
            rect(18,16,604,388,ref(p,'board'),ink,8)+rect(26,24,588,372,'none','#e3c88f',1.4)+
            rect(35,33,570,354,'#e6cc94',ink,2)+rect(41,39,558,342,'none','#997549',1.3);
    }
    g+=loop(240,i=>ring(r()*750-55,r()*525-48,5+r()*43,i%2?'#fff5b5':'#261724','none',0,'opacity=".055"'));
    const blocked=(x,y,rad)=>slots.some(s=>Math.hypot(s.x-x,s.y-y)<s.rad+rad)||level.nodes.some(n=>Math.hypot(n.x-x,n.y-y)<rad+17);
    if(cave){
        g+=loop(245,i=>at(r()*655-6,r()*430-5,use(p,'rock'),i*123,1+r()*2.2));
        g+=rect(-200,-200,1040,820,'#100d17','none',0,'opacity=".58"');
        const cuts=roads.map(roadline);
        for(const s of [...slots,...level.nodes]){
            const a=nearest(roads,s.x,s.y);
            cuts.push('M'+s.x+','+s.y+'L'+fmt(a.x)+','+fmt(a.y));
        }
        for(const [color,w] of [['#14121a',34],['#675b54',30],['#9c8b73',21]]){
            g+=cuts.map(d=>path(d,'none',color,w)).join('');
            g+=slots.map(s=>ring(s.x,s.y,w*.45+9,color)).join('');
        }
        g+=loop(130,i=>at(r()*640,r()*420,use(p,'rock'),i*23,.35+r()*.4));
        return g;
    }
    if(!city&&!rift&&!wild){
        for(const f of plan.fields||[])g+=at(f.x,f.y,rect(-f.w/2,-f.h/2,f.w,f.h,field,'#665433',1.2),f.rot||0);
        for(const [x,y,a] of [[35,48,-10],[598,355,12],[23,383,-6],[598,53,5]]){
            if(blocked(x,y,40))continue;
            g+=at(x,y,rect(-39,-28,78,56,field,'#6d562f',1.4)+rect(-37,-26,74,52,'none','#ceb47a',1),a);
        }
    }
    if(rift){
        g+=loop(22,i=>at(320,210,path(poly(28+i*10,36,r),'none',i%3?'#96d0cf':'#be96ed',.9,'opacity=".42"')));
        g+=loop(26,i=>at(320,210,path('M14 0L55 7 76-5 106 2 158-15 274 14','none','#271d3c',1+r()*3),i*137.5));
    }
    if(water.length){
        const d=roadline(water);
        g+=path(d,'none',rift?'#403053':'#716943',30)+path(d,'none',rift?'#9171b2':'#a4a76d',26)+path(d,'none',rift?'#392c55':'#32666c',22)+path(d,'none',rift?'#75e4c9':'#45878a',16)+path(d,'none','#c0e0cb',1.1,'stroke-dasharray="16 14 2 4"');
    }
    for(const [i,l] of roads.entries()){
        const d=roadline(l);
        const w=wild||camp?7:rift?4:i<2?17:11;
        g+=rift?path(d,'none','#af9bd1',w,'stroke-dasharray="6 3"'):townRoad(d,w,city);
        if(city)g+=path(d,'none',ref(p,'stone'),w-1);
    }
    const bridges=[...plan.bridges||[]];
    if(wild&&water.length)for(const l of roads)for(let i=1;i<l.length;i++)for(let j=1;j<water.length;j++){
        const b=segIntersectPt(...l[i-1],...l[i],...water[j-1],...water[j]);
        if(b&&bridges.every(a=>Math.hypot(a.x-b.x,a.y-b.y)>28))bridges.push(b);
    }
    for(const b of bridges)g+=at(b.x,b.y,rect(-17,-9,34,18,ref(p,'board'),ink,1)+path('M-17-8H17M-17 8H17','none',ink,1.55),b.ang);
    if(plan.wallPoly){
        const wall=[[28,13],[612,13],[631,103],[631,318],[612,407],[28,407],[9,318],[9,103]];
        const d='M'+wall.join(' L')+'Z';
        g+=path(d,'none',ink,12)+path(d,'none',ref(p,'stone'),9)+path(d,'none','#604838',5,'stroke-dasharray="2 4"');
        const tower=ring(0,0,10,ref(p,'stone'),ink,1.5)+ring(0,0,7,'#6b4c46',ink);
        for(const [x,y] of wall)g+=at(x,y,tower);
        for(const [x,y,a] of [[9,roads[0][0][1],0],[631,roads[0].at(-1)[1],0],[roads[1][0][0],13,90],[roads[1].at(-1)[0],407,90]]){
            g+=at(x,y,rect(-15,-8,30,16,ref(p,'stone'))+at(0,-14,tower,0,.8)+at(0,14,tower,0,.8),a);
        }
    }
    if(plan.plaza){
        const {x,y,r:rad}=plan.plaza;
        g+=at(x,y,ring(0,0,rad+3,city?ref(p,'stone'):'#d9c198','#b29b6e',2)+ring(0,0,rad-4,'none','#94805b',.7,'stroke-dasharray="3 5"')+
            (camp?ring(0,0,11,'#aa622a',ink)+ring(0,0,6,'#efaa5b'):city?ring(0,0,15,'#588c90','#bdb59f',4)+ring(0,0,6,'#e1d5bc',ink):
            at(-9,2,use(p,'tree1'),10,1.75)+at(5,2,use(p,'tree2'),23,1.45)+at(0,-7,use(p,'tree0'),90,1.39)+ring(6,19,5,'#437283','#9a8263',2)));
    }
    const limit=wild?780:city?74:rift?140:265;
    for(let i=0;i<limit;i++){
        const x=Math.round(r()*664-12),y=Math.round(r()*444-12),s=.45+r()*(wild?1.95:1.04);
        if(city&&(x<32||x>609||y<30||y>389)||!city&&!wild&&!rift&&((x<75||x>556)&&(y<82||y>333)||(plan.fields||[]).some(f=>Math.abs(x-f.x)<f.w*.6&&Math.abs(y-f.y)<f.h*.64))||blocked(x,y,s*8)||nearest(roads,x,y).d<9+s*6||nearest([water],x,y).d<12+s*5||plan.plaza&&Math.hypot(x-plan.plaza.x,y-plan.plaza.y)<plan.plaza.r+6)continue;
        if(!wild&&!rift&&x>62&&x<580&&y>65&&y<360&&r()<.59)continue;
        g+=at(x,y,use(p,rift?'rock':'tree'+(i%5)),i*137.51,s);
    }
    return g;
}


let lastPrefix='',parts='';
export function localKit(p){
    if(lastPrefix!==p){parts=kit(p);lastPrefix=p;}
    return parts;
}
function structure(p,env,s,n,seed){
    const name=n?.name||'',k=n?.kind,entry=k==='entry'||n?.id==='entry_point';
    const side=seed%2===0?1:-1;
    let g='';
    if(entry){
        return ring(0,0,10,'#f3d09b',ink,1.5)+path('M-6 0H6L1-5M6 0L1 5','none',ink,2.2);
    }
    if(env==='inside')return rect(-22,-15,44,30,ref(p,'board'),ink,2)+rect(-19,-12,38,24,'#c69f71','#81573d')+
        rect(-15,-8,12,16,'#a64f39',ink)+rect(2,-8,13,5,'#936139',ink)+path('M-4 15H4','none','#f8eab9',3);
    if(!['building','shop','tavern','guard','temple'].includes(k)){
        if(env==='cave')return at(7,6,use(p,'rock'),42)+at(-7,1,use(p,'rock'),32,.76)+at(0,-6,use(p,'crystal'),side*20,.74);
        if(env==='rift')return ring(0,0,15,'#312446','#84d3d4',.9,'stroke-dasharray="4 2"')+at(-6,4,use(p,'crystal'),-30,.75)+at(4,0,use(p,'crystal'),13,1.26);
        if(env==='forest'){
            return ring(0,0,14,'#939255','#746c39')+at(9,-7,use(p,'tree3'),30)+at(-8,-9,use(p,'tree2'),40,.75)+
             (k==='camp'?use(p,'tent'):at(-7,7,use(p,'rock'),40,.7)+at(10,6,use(p,'tree0'),1,.65));
        }
        if(env==='camp')return use(p,'tent')+at(14,-6,use(p,'tent'),40,.6);
    }
    const market=/рынок|базар|торговые ряды|(?:торговая|рыночная) площадь/i.test(name);
    if(market)return rect(-17,-14,34,28,'#d7bb89','#996533')+at(-8,-8,use(p,'stall'),0,.92)+at(8,-8,use(p,'stall'),0,.92)+at(0,7,use(p,'stall'),180)+rect(-15,3,4,5,'#80533a',ink);
    const cloth=/шве[яеию]|портн|ателье/i.test(name);
    const size=s?Math.min(1.25,Math.max(.78,s.rad/19)):1;
    const c=cloth?3:k==='shop'?0:k==='tavern'?4:seed%5;
    g+=rect(-17,-14,34,28,'#a8925e','#775b33',.6)+
        path('M-18 9V-15H18V9M-18 15H-11M18 15H12','none','#513824',1.3,'stroke-dasharray="4 1"');
    g+=use(p,'house'+c);
    if(k==='temple'||k==='tavern'||(!n&&s?.large&&seed%3===0))g+=at(side*8,-7,use(p,'house'+c),90,.7);
    if(cloth)g+=loop(5,i=>rect(-11+i*4.5,8,4.5,8,['#226f6d','#feeed1','#a44854','#e7b355','#493452'][i],ink,.6));
    else if(/кузниц/i.test(name))g+=rect(3,-9,8,7,'#948274',ink,1)+rect(4,-8,6,5,'#4c3730',ink)+ring(7,-6,1.4,'#ed8037');
    else if(k==='shop')g+=at(0,11,use(p,'stall'));
    else g+=rect(-5,11,10,4,ref(p,'board'),ink,.65);
    return at(0,0,g,0,size);
}
const cap=(x,a,b)=>Math.max(a,Math.min(x,b));
export function localScene({level,id,slots=[],edit,selected,title,tokens},p){
    const nodes=level.nodes,plan=level.plan||buildTopDownPlan(level.title||id.slice(4),level.kind);
    const env=terrainKind(level.kind||plan.kind),plots=slots.length?slots:plan.slots||[],roads=plan.roads||[];
    const seed=mapHashStr(level.title||id),r=mapMakeRng(seed);
    let base=baseLayer(p,plan,env,r,level),overlay='',paths='';
    function draw(s,n){
        const {x,y}=n||s,hash=mapHashStr(String(seed)+(s?.id||n.id)),road=nearest(roads,x,y);
        const turn=env==='inside'?0:(s?.rot??0);
        if(!level.plain&&road.d>11&&road.d<90&&!['cave','rift','inside'].includes(env)){
            const d='M'+x+','+y+' Q'+fmt((x+road.x)/2+4)+','+fmt((y+road.y)/2+2)+' '+fmt(road.x)+','+fmt(road.y);
            paths+=path(d,'none','#a58b5d',5.3)+path(d,'none',env==='city'?'#bcaa87':'#d7c096',4.2);
        }
        return at(x,y,structure(p,env,s,n,hash),turn);
    }
    for(const s of plots){
        if(nodes.some(n=>n.slotId===s.id||Math.hypot(n.x-s.x,n.y-s.y)<Math.max(32,s.rad+14)))continue;
        if(env==='inside')continue;
        const body=level.plain?ring(s.x,s.y,6,'#ebdaba','#826546',.8,'stroke-dasharray="3 2"'):draw(s);
        if(edit){base+=body;continue;}
        overlay+=`<g class="hw-td-slot" data-mact="pick-slot" data-sid="${esc(s.id)}"><title>Свободный участок · отметить место</title>${body}${ring(s.x,s.y,17,'transparent','none',1.5,'class="plot-target"')}</g>`;
    }
    if(!edit)for(const f of level.fog||[]){
        if(nodes.some(n=>Math.hypot(n.x-f.x,n.y-f.y)<27))continue;
        overlay+=`<g class="hw-rg-fog" data-mact="pick-fog" data-fid="${esc(f.id)}"><title>${esc(f.label||'Неизведанное место')}</title>${at(f.x,f.y,ring(0,0,9,'#f8e3b0','#564132',1,'stroke-dasharray="3 2"')+'<text y="4" font-size="12" text-anchor="middle" fill="#573624">?</text>')}</g>`;
    }
    const occupied=nodes.map(n=>[n.x,n.y,18,16]);
    for(const n of nodes){
        const x=+n.x,y=+n.y,t=String(title(n.name)),s=plots.find(a=>a.id===n.slotId);
        const name=t.length>23?t.slice(0,22)+'…':t,w=Math.max(50,name.length*6.35+15);
        const rumored=n.status==='rumored',color=selected===n.id?'#a44421':rumored?'#795540':ink;
        let ly=26,lx=0,score=Infinity;
        for(const dy of [27,-27,46,-46,65,-65])for(const dx of [0,-40,40,-80,80]){
            const u=x>=0&&x<=640?cap(x+dx,w/2+3,637-w/2):x+dx,v=y+dy;
            const cost=occupied.filter(([a,b,c,d])=>Math.abs(a-u)<c+w/2+2&&Math.abs(b-v)<d+1+8).length*300+
                (y>=0&&y<=420&&(v<10||v>410)?160:0)+Math.abs(dy)+Math.abs(u-x)*.6;
            if(cost<score){ly=dy;lx=u-x;score=cost;}
        }
        occupied.push([x+lx,y+ly,w/2,8]);
        const label=at(lx,ly,`<rect class="cart-title" x="${-w/2}" y="-8" width="${w}" height="16" rx="3" fill="${rumored?'#ded2b5':'#fff0c7'}" stroke="${color}" stroke-width="1.1" ${rumored?'stroke-dasharray="4 2"':''}/><text class="cart-caption" y="3.3" fill="${ink}" text-anchor="middle" font-size="9.7" font-weight="700">${esc(name)}</text>`);
        const halo=selected===n.id?ring(0,0,22,'none','#ffda7c',2.4):'';
        const lead=ly*ly+lx*lx>800?path('M0 0L'+lx+' '+ly,'none',ink,1.4)+path('M0 0L'+lx+' '+ly,'none','#ffedb9',.8):'';
        overlay+=`<g class="hw-rg-node ${selected===n.id?'sel':''}" data-mact="pick-node" data-nid="${esc(n.id)}" data-drill="${esc(n.drillId||'')}" data-drilltitle="${esc(n.name)}" data-drillkind="${esc(n.kind)}"><title>${esc(t+(rumored?' · Слухи':''))}</title>${at(x,y,lead+halo)}${draw(s,n)}${at(x,y,label)}${tokens(n,x,ly<0?y+22:y-23)}</g>`;
    }
    base+=paths+rect(-700,-550,2060,1510,ref(p,'fleck'));
    return {base,overlay};
}
