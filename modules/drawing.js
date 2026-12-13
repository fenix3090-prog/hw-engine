import {parchment} from './cartography.js';
import {esc} from './utils.js';
import {fit,links,pair,doorNames,same,normalizeCells} from './atlas.js';
import {generatePresetGridCells} from './map-plan.js';

const fmt=n=>String(Math.round(n*100)/100).replace('.',',');
export const sizeText=(r,s)=>fmt(r.gw*(s||1))+' × '+fmt(r.gh*(s||1))+(s?' м':' кл.');
export const areaText=(r,s)=>fmt(r.gw*r.gh*(s||1)**2)+(s?' м²':' кл.');
const color={open:'#58ebc6',closed:'#ffbf69',locked:'#ff8079',arch:'#98d5ff'};
const tiny=(s,n)=>esc(s.length>n?s.slice(0,Math.max(1,n-1))+'…':s);
const text=(x,y,t,cls='')=>`<text x="${x}" y="${y}" class="${cls}" pointer-events="none" text-anchor="middle">${t}</text>`;
const edge=(x,y,w,h,cls='')=>`<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
export function drawing(plan,{fantasy=false,selected='',grid=true,edit=false,vb,tokens=()=>'',roomMark,zoom=100}={}){
    const {cells,portals=[],scale}=plan;
    const G=46,X=44,Y=33,H=Math.max(6,...cells.map(c=>c.gy+c.gh))+(edit?4:0);
    const id=edit?'hwEditGrid':'hwSheetGrid',box=vb||{x:0,y:0,w:640,h:Y+H*G+32};
    let out=`<svg xmlns="http://www.w3.org/2000/svg" class="hw-sheet ${fantasy?'hw-scroll ':''}${edit?'hw-draft':'hw-mp-svg hw-mp-svg-bp'}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}" ${edit?'style="width:'+zoom+'%"':''}>
    <defs>${fantasy?parchment('hwFloor'):''}<pattern id="${id}" x="${X}" y="${Y}" width="46" height="46" patternUnits="userSpaceOnUse"><path d="M46 0H0V46" stroke="${fantasy?'#95603b':'#5486a3'}" opacity=".52" fill="none"/></pattern></defs>
    <rect class="hw-vb-cover" x="${box.x-180}" y="${box.y-180}" width="${box.w+360}" height="${box.h+360}" fill="${fantasy?'url(#hwFloorwash)':'#101e2b'}"/>`;
    if(fantasy)out+=`<rect class="hw-vb-cover" x="${box.x-180}" y="${box.y-180}" width="${box.w+360}" height="${box.h+360}" fill="url(#hwFloorpaper)" pointer-events="none"/>`;
    if(grid){
        out+=edge(X,Y,552,H*G,'limits')+`<rect x="${X}" y="${Y}" width="552" height="${H*G}" fill="url(#${id})"/>`;
        for(let i=0;i<12;i++)out+=text(X+G*(i+.5),Y-10,String.fromCharCode(i+65),'scale');
        for(let j=0;j<H;j++)out+=text(X-16,Y+G*(j+.5)+4,j+1,'scale');
    }
    cells.forEach((c,i)=>{
        const x=X+c.gx*G,y=Y+c.gy*G,w=c.gw*G,h=c.gh*G,cx=x+w/2,cy=y+h/2;
        const isSel=edit?i===selected:c.id===selected;
        const vertical=w<=60&&h>80,span=vertical?h:w;
        const title=esc(c.key+' · '+sizeText(c,scale)+' · '+areaText(c,scale));
        out+=`<g class="${edit?'draft-box':'hw-bp-room'}${isSel?' sel':''}" ${edit?'data-i="'+i+'"':'data-mact="pick-room" data-rid="'+esc(c.id)+'"'}><title>${title}</title>`;
        out+=edge(x+1.4,y+1.4,w-2.8,h-2.8,'outline '+(c.kind==='corridor'?'passage':''));
        if(fantasy)out+=`<path d="M${x+6} ${y+14}v-8h8M${x+w-6} ${y+14}v-8h-8M${x+6} ${y+h-14}v8h8M${x+w-6} ${y+h-14}v8h-8" stroke="#986a39" fill="none" pointer-events="none"/>`;
        out+=`<g transform="translate(${cx} ${cy})${vertical?' rotate(-90)':''}">`;
        out+=text(0,-2,tiny(c.key,Math.max(3,Math.floor(span/7)-2)),'room-name');
        if(span>75)out+=text(0,13,esc(sizeText(c,scale)),'measure');
        out+='</g>';
        if(c.silent||c.light==='dark')out+=text(x+12,y+13,c.silent?'И':'Т','scale');
        if(edit){
            const marks=tokens(c,cx,h>=74?y+h-18:y+13);
            if(marks){
                const scale=(w<63||h<74) ? .68 : .86;
                const x0=cx-(w<63&&h>=74?5:0),y0=h>=74?y+h-18:y+13;
                out+=`<g class="hw-draft-people" aria-hidden="true" pointer-events="none" transform="translate(${x0} ${y0}) scale(${scale}) translate(${-cx} ${-y0})">${marks}</g>`;
            }
            out+=edge(x+w-16,y+h-16,13,13,'grip');
        }
        else {
            if(roomMark)out+=roomMark(c,x,y,w,h);
            // Нижний вход и лестница не должны накрывать фишки в узком проходе.
            const bottom=portals.filter(p=>same(p.anchorRoom,c.key)&&['bottom','bl','br'].includes(p.pos||'bottom'));
            let tx=cx,ty=y+h-16;
            if(bottom.length){
                if(w>=138&&bottom.length===1)tx=x+(bottom[0].pos==='bl'?w-32:32);
                else if(h>=92)ty-=27;
                else ty=y+14;
            }
            const group=tokens(c,tx,ty);
            if(group)out+=w<50?`<g transform="translate(${tx} ${ty}) scale(.79) translate(${-tx} ${-ty})">${group}</g>`:group;
        }
        out+='</g>';
    });
    for(const d of links(plan)){
        if(d.state==='wall')continue;
        out+=`<g transform="translate(${X+d.x*G} ${Y+d.y*G}) rotate(${d.vert?90:0})" pointer-events="none"><path d="M-11 0H11" stroke="${fantasy?'#f6dfaa':'#101e2b'}" stroke-width="8"/><path d="${d.state==='open'?'M-10 0V-18 M-10 -18A18 18 0 0 1 8 0':d.state==='arch'?'M-10 -3V3M10 -3V3':'M-11 0H11'+(d.state==='locked'?'M-3 -4L3 4M3 -4L-3 4':'')}" stroke="${fantasy?({open:'#23674e',locked:'#971c19',closed:'#a25c14',arch:'#275977'})[d.state]:color[d.state]}" stroke-width="2" fill="none"/></g>`;
    }
    const used=[];
    portals.forEach((p,i)=>{
        const c=cells.find(c=>same(c.key,p.anchorRoom));if(!c)return;
        const w=c.gw*G,h=c.gh*G;
        const x=X+c.gx*G,y=Y+c.gy*G;
        const pos=p.pos||'bottom';
        let tx=['left','tl','bl'].includes(pos)?14:['right','tr','br'].includes(pos)?w-14:w/2;
        let ty=['top','tl','tr'].includes(pos)?10:['left','right'].includes(pos)?h/2:h-10;
        let tries=0;
        while(used.some(([u,v])=>Math.abs(u-x-tx)<27&&Math.abs(v-y-ty)<19)&&tries<50){
            const k=tries++;tx=14+(k%Math.max(1,Math.floor(w/28)))*28;ty=11+20*Math.floor(k/Math.max(1,Math.floor(w/28)));
        }
        used.push([x+tx,y+ty]);
        if(p.kind==='exit'){
            const left=['left','tl','bl'].includes(pos),right=['right','tr','br'].includes(pos);
            const sx=left?x:right?x+w:x+w/2,sy=y+(['tl','tr'].includes(pos)?14:['bl','br'].includes(pos)?h-14:left||right?h/2:pos==='top'?0:h);
            out+=`<g pointer-events="none" transform="translate(${sx} ${sy}) rotate(${left?-90:right?90:pos==='top'?180:0})"><path d="M-11 0H11" stroke="${fantasy?'#fff1c4':'#122835'}" stroke-width="7"/><path d="M-10 0V-16M-10 -16A16 16 0 0 1 6 0M-12 -4V4M12 -4V4" stroke="${fantasy?'#863d26':'#81e3c9'}" stroke-width="2" fill="none"/></g>`;
        }
        const mark=p.kind==='exit'?'ВХ':p.kind==='stairs_up'?'↑':'↓';
        out+=`<g transform="translate(${x+tx} ${y+ty})" class="hw-bp-portal${p.id===selected?' sel':''}" ${edit?'data-port="'+i+'"':'data-mact="pick-portal" data-prid="'+esc(p.id)+'" data-jump="'+esc(p.jumpSub)+'"'}><title>${esc(p.label)}</title>${edge(-13,-9,26,18,'mark')}${text(0,4,mark,'markText')}</g>`;
    });
    return out+text(X+276,Y+H*G+19,scale?'1 клетка = '+fmt(scale)+' м':'Размеры в клетках','scale')+'</svg>';
}
export function floorPlan(bp,config={}){
    return {scale:config?.scale||0,doors:Array.isArray(config?.doors)?config.doors:[],
        cells:bp.gridCells.map((c,i)=>({...c,key:bp.rooms[i].name,id:bp.rooms[i].id})),portals:bp.portalSpecs};
}
export function serialized(plan){
    const cells=plan.cells.map(({id,attrKey,desc,original,...rest})=>({...rest,authored:!!(original||rest.authored)}));
    return {mode:'custom',cells,scale:plan.scale||0,portals:plan.portals.map(({desc,...p})=>p),
        doors:links(plan).map(({a,b,state})=>({a,b,state}))};
}
const btn=(a,t,off=false)=>`<button type="button" data-action="${a}" ${off?'disabled':''}>${esc(t)}</button>`;
const opts=(obj,v)=>Object.entries(obj).map(([k,t])=>`<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(t)}</option>`).join('');
const sel=(k,t,obj,v)=>`<label>${esc(t)}<select data-field="${k}">${opts(obj,v)}</select></label>`;
const input=(k,t,v,type='text')=>`<label>${esc(t)}<input data-field="${k}" type="${type}" value="${esc(v)}" maxlength="80"></label>`;
export function renameRoom(plan,c,name){
    for(const p of plan.portals)if(p.anchorRoom===c.key)p.anchorRoom=name;
    for(const d of plan.doors){if(d.a===c.key)d.a=name;if(d.b===c.key)d.b=name;}
    c.key=name;
}
export function rearrange(plan,mode){
    const cells=plan.cells;
    const r=generatePresetGridCells(cells.map(c=>({name:c.key,zone:c.kind})),mode);
    plan.cells=normalizeCells(r.cells.map(c=>({...cells.find(x=>same(x.key,c.key)),...c})));
    plan.doors=[];
}
export function disconnected(plan){
    const starts=plan.portals.map(p=>p.anchorRoom),reachable=new Set(starts),edges=links(plan);
    for(let i=0;i<plan.cells.length;i++){
        const count=reachable.size;
        for(const e of edges)if(!['locked','wall'].includes(e.state)&&(reachable.has(e.a)||reachable.has(e.b))){reachable.add(e.a);reachable.add(e.b);}
        if(count===reachable.size)break;
    }
    return plan.cells.filter(c=>!reachable.has(c.key)).map(c=>c.key);
}

// Предпочитаем внешнюю сторону комнаты, свободную от других входов.
const wallNames={bottom:'Юг',top:'Север',left:'Запад',right:'Восток'};
function freeSide(plan,c){
    const others=plan.cells.filter(other=>other!==c);
    const midX=c.gx+c.gw/2,midY=c.gy+c.gh/2;
    const tips={bottom:[midX,c.gy+c.gh+.1],top:[midX,c.gy-.1],left:[c.gx-.1,midY],right:[c.gx+c.gw+.1,midY]};
    for(const [side,[x,y]] of Object.entries(tips)){
        if(plan.portals.some(p=>p.anchorRoom===c.key&&p.pos===side))continue;
        if(!others.some(a=>x>=a.gx&&x<a.gx+a.gw&&y>=a.gy&&y<a.gy+a.gh))return side;
    }
    return '';
}
// Изменения попадают в состояние только при подтверждении всего чертежа.
export async function studio(api){
    const {ctx,title,meta,initial,occupants,exits}=api;
    let plan=structuredClone(initial),selected=0,zoom=100,error='',gesture,armed=false;
    const root=document.createElement('div'),past=[],future=[];
    root.className='hw-studio';
    const current=()=>plan.cells[selected];
    const outside=exits.find(p=>p.kind==='exit');
    const canDrop=p=>!api.fixed||(p?.kind==='exit'&&/^door_\d+$/.test(p.id));
    function entrance(){
        if(!outside)return;
        const c=current(),pos=freeSide(plan,c);
        if(!pos)throw Error('Нет свободной внешней стороны. Выбери комнату у наружной стены или перемести действующий вход.');
        let id='door_1',i=1;
        while(plan.portals.some(p=>p.id===id))id='door_'+(++i);
        plan.portals.push({kind:'exit',jumpSub:outside.jumpSub,anchorRoom:c.key,pos,id,label:outside.label});
        api.portsOpen=true;
    }
    const snap=()=>structuredClone({plan,selected});
    const undo=(from,to)=>{if(!from.length)return;to.push(snap());({plan,selected}=from.pop());error='';render();};
    function edit(fn){
        const prev=snap();error='';armed=false;
        try{fn();}catch(e){error=e.message;({plan,selected}=prev);}
        if(!error){past.push(prev);if(past.length>45)past.shift();future.length=0;}
        render();
    }
    function render(){
        const top=root.querySelector('.hw-paper')?.scrollTop||0,left=root.querySelector('.hw-paper')?.scrollLeft||0;
        const c=current(),names=Object.fromEntries(plan.cells.map(x=>[x.key,x.key]));
        const adj=links(plan).filter(d=>[d.a,d.b].includes(c.key));
        const lost=disconnected(plan);
        const info=occupants(c.original||c.key);
        const entries=plan.portals.filter(p=>p.kind==='exit');
        const panel=(p,i)=>sel('anchor'+i,p.kind==='exit'?'Входная дверь · '+(p.jumpSub==='yard'?'во двор':'на улицу'):p.label||'Переход',names,p.anchorRoom)+
            sel('pos'+i,'Положение',{...wallNames,tl:'СЗ',tr:'СВ',bl:'ЮЗ',br:'ЮВ'},p.pos)+
            (!canDrop(p)?'':btn('drop'+i,p.kind==='exit'?'Убрать дверь':'Убрать переход',plan.portals.length===1));
        const ports=plan.portals.map((p,i)=>p.kind==='exit'?'':panel(p,i)).join('');
        const entryPanel=entries.length||outside?`<section class="hw-entrances"><b>Входные двери · ${entries.length}</b>
            ${plan.portals.map((p,i)=>p.kind==='exit'?panel(p,i):'').join('')}
            ${outside?btn('entry','+ Входная дверь')+'<small>Добавить в «'+esc(c.key)+'». Для переноса существующей двери измени комнату выше.</small>':'<small>Вход дома связан со двором. Можно перенести его в другую комнату.</small>'}
            </section>`:'<small>Вход с улицы находится на первом этаже. Для перехода между этажами выбери лестницу.</small>';
        const stairs=exits.map((p,i)=>['p'+i,p]).filter(([,p])=>p.kind!=='exit');
        const removal=initial.cells.filter(x=>x.original&&!plan.cells.some(y=>y.original===x.original));
        root.innerHTML=`<header><strong>${esc(title)}</strong> ${btn('undo','↶ Отменить',!past.length)}${btn('redo','↷ Вернуть',!future.length)}
        ${btn('add','+ Комната')}${btn('corr','+ Коридор')}${btn('out','−',zoom<=80)}${btn('in','+',zoom>=210)}</header>
        <div class="hw-draw-body"><main><div class="hw-paper">${drawing(plan,{selected,edit:true,zoom,tokens:api.tokens})}</div>
        <small>Тяни комнату за центр, размер меняй за угол. Пустое место на сетке добавляет комнату двойным щелчком.</small>
        <div class="hw-key">Открытая дверь · <span>Закрытая</span> · <b>Запертая</b> · И — изоляция · Т — темнота</div>
        <output role="status">${esc(error||(lost.length?'Нет пути от входа или лестницы · '+lost.join(', '):'Все комнаты доступны'))}</output>
        ${removal.length?'<output>Будут удалены комнаты · '+esc(removal.map(x=>x.key).join(', '))+'</output>':''}</main>
        <aside>${sel('select','Помещение',Object.fromEntries(plan.cells.map((r,i)=>[i,r.key])),selected)}
        ${entryPanel}
        ${input('key','Название',c.key)}
        <div class="hw-coord">${['gx','gy','gw','gh'].map((k,i)=>input(k,['X','Y','Ширина','Длина'][i],c[k],'number')).join('')}</div>
        <strong>${esc(sizeText(c,plan.scale))} · ${esc(areaText(c,plan.scale))}</strong>
        <small>${esc(info.length?info.join(', '):'Нет подтверждённых жильцов')}</small>
        <label>Описание<textarea data-field="desc" rows="2">${esc(c.desc||'')}</textarea></label>
        ${sel('light','Свет',{normal:'Обычный',dim:'Сумерки',dark:'Темнота'},c.light)}
        <label><input type="checkbox" data-field="silent" ${c.silent?'checked':''}> Звукоизоляция</label>
        <h4>Смежные комнаты</h4>${adj.map((d,i)=>sel('door'+i,d.a===c.key?d.b:d.a,doorNames,d.state)).join('')||'<small>Нет общей стены</small>'}
        ${btn('delete',armed?'Подтвердить удаление':'Удалить комнату',plan.cells.length===1||!!info.length)}
        <details ${api.portsOpen?'open':''}><summary>Лестницы и переходы · ${plan.portals.length-entries.length}</summary>${ports}
        ${stairs.length?sel('extra','Добавить переход',{'':'Выбери назначение',...Object.fromEntries(stairs.map(([k,p])=>[k,p.label]))},''):ports?'':'<small>Добавь этаж, чтобы связать его лестницей.</small>'}</details>
        <details><summary>Масштаб и автопланировка</summary>${sel('scale','Одна клетка',{'0':'Без масштаба','0.5':'0,5 м','1':'1 м','1.5':'1,5 м','2':'2 м'},plan.scale)}
        ${btn('auto','Автоматически')}${btn('v_corridor','Два крыла')}${btn('t_corridor','Большой зал')}
        <small>Меняет геометрию и подбирает двери заново. Можно отменить.</small></details></aside></div>`;
        if(api.fixed){
            root.querySelectorAll('[data-action="add"],[data-action="corr"],[data-action="delete"],[data-field="key"],[data-field="desc"],[data-field="extra"],[data-action$="corridor"],[data-action="auto"]').forEach(el=>(el.closest('label')||el).remove());
            const note=root.querySelector('main small');
            if(note)note.textContent='Системные комнаты связаны с карточками сценария. Перетаскивай их и меняй размеры, свет, изоляцию и двери.';
        }
        const paper=root.querySelector('.hw-paper');if(paper){paper.scrollTop=top;paper.scrollLeft=left;}
    }
    function move(c,change){
        const next=fit(plan.cells.filter(x=>x!==c),{...c,...change});
        if(!next)throw Error('Место занято. Положение сохранено.');
        Object.assign(c,next);
    }
    function add(corr,x=0,y=0,seek=true){
        if(api.fixed)return;
        const title=corr?'Коридор':'Комната';let i=1;
        while(plan.cells.some(c=>same(c.key,title+' '+i)))i++;
        const c=fit(plan.cells,{gx:x,gy:y,gw:corr?6:3,gh:2,kind:corr?'corridor':'room',key:title+' '+i,door:'auto'},seek);
        if(!c)throw Error('Свободного места здесь мало. Используй «+ Комната».');
        selected=plan.cells.push(c)-1;
    }
    root.addEventListener('keydown',e=>{
        if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();e.stopPropagation();e.target.blur();}
        if(!e.target.matches('input, textarea, select')&&e.ctrlKey&&e.code==='KeyZ'){e.preventDefault();undo(past,future);}
    });
    root.addEventListener('change',ev=>{
        const el=ev.target,f=el.dataset.field,v=el.value.trim(),c=current();
        if(!f)return;
        if(f==='select'){selected=+v;armed=false;return render();}
        edit(()=>{
            api.portsOpen=!!el.closest('details')&&/anchor|pos|extra/.test(f);
            if(f==='key'){
                if(!v||meta.test(v)||/@@|::|\|\||\s\/\s|\n/.test(v)||plan.cells.some(x=>x!==c&&same(x.key,v)))throw Error('Нужно уникальное название комнаты без разделителей и служебных полей.');
                renameRoom(plan,c,v);
            }else if(['gx','gy','gw','gh'].includes(f))move(c,{[f]:+v});
            else if(f==='desc')c.desc=el.value;
            else if(f==='light')c.light=v;
            else if(f==='silent')c.silent=el.checked;
            else if(f==='scale')plan.scale=+v;
            else if(f.startsWith('door')){
                const {a,b}=links(plan).filter(d=>[d.a,d.b].includes(c.key))[+f.slice(4)];
                plan.doors=plan.doors.filter(d=>pair(d.a,d.b)!==pair(a,b));
                plan.doors.push({a,b,state:v});
            }else if(f.startsWith('anchor'))plan.portals[+f.slice(6)].anchorRoom=v;
            else if(f.startsWith('pos'))plan.portals[+f.slice(3)].pos=v;
            else if(f==='extra'&&v){
                const p=exits[+v.slice(1)];
                if(plan.portals.some(x=>x.jumpSub===p.jumpSub&&x.anchorRoom===c.key))throw Error('Здесь уже есть такой переход.');
                plan.portals.push({...p,id:'pt_'+Date.now().toString(36),anchorRoom:c.key,pos:'bottom'});
            }
        });
    });
    root.addEventListener('click',ev=>{
        const a=ev.target.closest('[data-action]')?.dataset.action;
        if(!a)return;
        if(a==='undo')return undo(past,future);
        if(a==='redo')return undo(future,past);
        if(a==='in'||a==='out'){zoom+=a==='in'?20:-20;return render();}
        if(a==='delete'&&!armed){armed=true;return render();}
        edit(()=>{
            if(a==='entry')return entrance();
            if(a==='add'||a==='corr')add(a==='corr');
            if(['auto','v_corridor','t_corridor'].includes(a))rearrange(plan,a);
            if(a.startsWith('drop')&&canDrop(plan.portals[+a.slice(4)])&&plan.portals.length>1){plan.portals.splice(+a.slice(4),1);api.portsOpen=true;}
            if(a==='delete'){
                const [c]=plan.cells.splice(selected,1);selected=0;
                const host=plan.cells.find(x=>x.kind==='corridor')||current();
                for(const p of plan.portals)if(p.anchorRoom===c.key)p.anchorRoom=host.key;
                plan.doors=plan.doors.filter(d=>d.a!==c.key&&d.b!==c.key);
            }
        });
    });
    const point=(svg,e)=>{const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());};
    root.addEventListener('dblclick',e=>{
        const svg=e.target.closest('svg');if(!svg||e.target.closest('[data-i],[data-port]'))return;
        const p=point(svg,e);if(p.x<44||p.y<33||p.x>=596)return;
        edit(()=>add(false,Math.floor((p.x-44)/46),Math.floor((p.y-33)/46),false));
    });
    root.addEventListener('pointerdown',e=>{
        const box=e.target.closest('[data-i]'),p=e.target.closest('[data-port]');
        if(e.button!==0||gesture||(!box&&!p))return;
        e.preventDefault();
        const svg=e.target.closest('svg');
        const i=box?+box.dataset.i:plan.cells.findIndex(c=>c.key===plan.portals[+p.dataset.port].anchorRoom);
        if(i<0)return;
        gesture={i,box:box||p,svg,port:p?+p.dataset.port:-1,start:point(svg,e),pointer:e.pointerId,resize:e.target.classList.contains('grip')};
        root.setPointerCapture(e.pointerId);
    });
    root.addEventListener('pointermove',e=>{
        const g=gesture;if(!g||e.pointerId!==g.pointer)return;
        const p=point(g.svg,e),c=plan.cells[g.i],dx=Math.round((p.x-g.start.x)/46),dy=Math.round((p.y-g.start.y)/46);
        if(g.port>=0){g.box.style.opacity='.5';return;}
        const others=plan.cells.filter(x=>x!==c);
        g.delta=g.resize?{gw:c.gw+dx,gh:c.gh+dy}:{gx:c.gx+dx,gy:c.gy+dy};
        const d=fit(others,{...c,...g.delta});
        g.box.classList.toggle('bad',!d);
        if(d){
            g.box.setAttribute('transform',`translate(${(d.gx-c.gx)*46} ${(d.gy-c.gy)*46})`);
            const rect=g.box.querySelector('.outline');
            rect.setAttribute('width',d.gw*46-2.8);rect.setAttribute('height',d.gh*46-2.8);
        }
    });
    root.addEventListener('pointercancel',()=>{gesture=null;render();});
    root.addEventListener('lostpointercapture',()=>{if(gesture){gesture=null;render();}});
    root.addEventListener('pointerup',e=>{
        const g=gesture;if(!g||e.pointerId!==g.pointer)return;
        gesture=null;selected=g.i;armed=false;error='';
        if(g.port>=0){
            api.portsOpen=true;
            const p=point(g.svg,e),x=(p.x-44)/46,y=(p.y-33)/46;
            const anchor=plan.cells.find(c=>x>=c.gx&&x<c.gx+c.gw&&y>=c.gy&&y<c.gy+c.gh);
            if(anchor)return edit(()=>{plan.portals[g.port].anchorRoom=anchor.key;selected=plan.cells.indexOf(anchor);});
        }
        if(g.delta)return edit(()=>move(current(),g.delta));
        render();
    });
    render();
    const ok=await ctx.callGenericPopup(root,ctx.POPUP_TYPE.CONFIRM,'',{wide:true,large:true,okButton:'Сохранить чертёж',cancelButton:'Отмена'});
    return ok?plan:null;
}

export function district({level,id,slots=[],vb,grid,selected,tokens,title}){
    const nodes=new Map(level.nodes.map(n=>[n.id,n]));
    const lines=(level.edges||[]).map(e=>{
        const a=nodes.get(e.from),b=nodes.get(e.to);
        if(!a||!b)return '';
        return `<g pointer-events="none"><path d="M${+a.x} ${+a.y}L${+b.x} ${+b.y}" fill="none" stroke="#7194af" stroke-width="1.6" stroke-dasharray="${e.road==='road'?'none':'6 5'}"/>${e.travel?text((+a.x+(+b.x))/2,(+a.y+(+b.y))/2-5,tiny(e.travel,20),'measure'):''}</g>`;
    }).join('');
    const tags=level.nodes.map(n=>{
        const x=+n.x,y=+n.y,w=Math.min(120,Math.max(58,n.name.length*6+14));
        return `<g class="hw-rg-node ${selected===n.id?'sel':''}" data-mact="pick-node" data-nid="${esc(n.id)}" data-drill="${esc(n.drillId||'')}" data-drilltitle="${esc(n.name)}" data-drillkind="${esc(n.kind)}"><title>${esc(n.name)}</title>${edge(x-w/2,y-14,w,28,'outline')}${text(x,y+4,tiny(title(n.name),17),'room-name')}${tokens(n,x,y-24)}</g>`;
    }).join('');
    const fog=(level.fog||[]).map(f=>`<g class="hw-rg-fog" data-mact="pick-fog" data-fid="${esc(f.id)}">${edge(+f.x-30,+f.y-12,60,24,'free')}${text(+f.x,+f.y+4,'? '+tiny(f.label||'',7),'scale')}</g>`).join('');
    const free=slots.filter(s=>!level.nodes.some(n=>n.slotId===s.id)).map(s=>`<g class="hw-td-slot" data-mact="pick-slot" data-sid="${esc(s.id)}">${edge(+s.x-9,+s.y-9,18,18,'free')}${text(+s.x,+s.y+4,'+','scale')}</g>`).join('');
    const cover=`class="hw-vb-cover" x="${vb.x-180}" y="${vb.y-180}" width="${vb.w+360}" height="${vb.h+360}"`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" class="hw-mp-svg hw-mp-svg-rg hw-sheet" data-lvl="${esc(id)}"><defs><pattern id="hwDistrict" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#315675"/></pattern></defs><rect ${cover} fill="#101e2b"/>${grid?'<rect '+cover+' fill="url(#hwDistrict)"/>':''}${lines+free+fog+tags}</svg>`;
}

