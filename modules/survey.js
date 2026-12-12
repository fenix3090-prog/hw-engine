// Локальный редактор. Черновик живёт до подтверждения. Изменения касаются лишь текущего уровня.
import {illuminate} from './cartography.js';
import {esc} from './utils.js';
const kinds={road:'Дорога',river:'Река',forest:'Лес',ridge:'Горный хребет',border:'Граница',ward:'Квартал',note:'Метка'};
const roadTypes={road:'Дорога',path:'Тропа',secret:'Тайный ход'};
const copy=x=>JSON.parse(JSON.stringify(x));
const equal=(e,a,b)=>e.from===a&&e.to===b||e.from===b&&e.to===a;
export function minutes(t){
    const text=String(t||'').trim().replace(/,/g,'.');
    if(!/^(\d+(?:\.\d+)?\s*(?:дней|дня|день|дн\.?|д|сут(?:ок|ки)?|час(?:а|ов)?|ч\.?|минут(?:а|ы|у)?|мин\.?|м)\s*)+$/i.test(text))return 0;
    let m=0;
    for(const [,n,u] of text.matchAll(/(\d+(?:\.\d+)?)\s*([а-я]+)/gi))
        m+=Number(n)*(/^[дс]/i.test(u)?1440:/^ч/i.test(u)?60:1);
    return Number.isFinite(m)&&m>0?Math.max(1,Math.round(m)):0;
}
const duration=m=>[Math.floor(m/1440)?Math.floor(m/1440)+' д':'',Math.floor(m/60)%24?Math.floor(m/60)%24+' ч':'',m%60?m%60+' мин':''].filter(Boolean).join(' ');
export function journey(level,from,to,secrets=false){
    const active=new Set(level.nodes.filter(n=>n.status!=='rumored').map(n=>n.id));
    if(!active.has(from)||!active.has(to))return null;
    const graph=new Map();
    (level.edges||[]).forEach((e,i)=>{
        if(e.blocked||e.closed||e.road==='secret'&&!secrets||!active.has(e.from)||!active.has(e.to))return;
        for(const [a,b] of [[e.from,e.to],[e.to,e.from]]){
            if(!graph.has(a))graph.set(a,[]);
            graph.get(a).push({b,i,m:minutes(e.travel)});
        }
    });
    const data=new Map([[from,{unknown:0,min:0,nodes:[from],edges:[]}]]);
    const before=(a,b)=>a.unknown<b.unknown||a.unknown===b.unknown&&a.min<b.min;
    while(active.size){
        let key;
        for(const id of active)if(data.has(id)&&(key===undefined||before(data.get(id),data.get(key))))key=id;
        if(key===undefined)return null;
        const p=data.get(key);
        if(key===to)return {...p,label:p.unknown?(p.min?duration(p.min)+' + ':'')+'без времени на '+p.unknown+' уч.':duration(p.min)||'На месте'};
        active.delete(key);
        for(const {b,i,m} of graph.get(key)||[]){
            if(!active.has(b))continue;
            const candidate={unknown:p.unknown+(m?0:1),min:p.min+m,nodes:[...p.nodes,b],edges:[...p.edges,i]};
            if(!data.has(b)||before(candidate,data.get(b)))data.set(b,candidate);
        }
    }
    return null;
}
export function addFeature(state,form,index=-1){
    const {type,points,from,to,name,road,travel,closed}=form;
    const need=type==='road'?0:type==='note'?1:['forest','ward'].includes(type)?3:2;
    if(!Object.hasOwn(kinds,type)||!Array.isArray(points)||points.length>32||points.some(p=>!Array.isArray(p)||p.length!==2||p.some(x=>!Number.isFinite(x))))return 'Укажи до 32 точек.';
    const a=points.map(p=>p.map(x=>Math.max(-10000,Math.min(10000,Math.round(x)))));
    if(new Set(a.map(String)).size<need)return 'Укажи на карте минимум '+need+' т.';
    const label=String(name||'').trim().slice(0,42);
    if(type==='road'){
        if(!from||!to||from===to||![from,to].every(id=>state.nodes.some(n=>n.id===id)))return 'Выбери два разных места.';
        if(state.edges.some((e,i)=>i!==index&&equal(e,from,to)))return 'Эта дорога уже есть. Выбери её в списке.';
        if(travel&&!minutes(travel)&&travel!==state.edges[index]?.travel)return 'Для времени подойдёт формат «1 ч 15 мин».';
        const e={...state.edges[index],handDrawn:true,from,to,road:Object.hasOwn(roadTypes,road)?road:'road',travel:travel||'',closed:!!closed};
        if(!closed)delete e.blocked;
        if(a.length)e.bends=a;else delete e.bends;
        if(index<0)state.edges.push(e);else state.edges[index]=e;
    }else{
        if(type==='note'&&!label)return 'Подпиши метку.';
        if(state.terrain.length>=48&&index<0)return 'На одном уровне помещается 48 объектов рельефа.';
        const t={type,points:type==='note'?a.slice(-1):a,name:label};
        if(index<0)state.terrain.push(t);else state.terrain[index]=t;
    }
    return '';
}
const btn=(a,t,d=false)=>`<button type="button" data-do="${a}" ${d?'disabled':''}>${esc(t)}</button>`;
const list=(rows,v)=>rows.map(([k,t])=>`<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(t)}</option>`).join('');
const select=(key,tag,rows,v)=>`<label>${tag}<select data-k="${key}">${list(rows,v)}</select></label>`;
const text=(k,tag,val,place)=>`<label>${tag}<input maxlength="42" data-k="${k}" placeholder="${place}" value="${esc(val)}"></label>`;
export function mountSurvey(root,level,id,vb,origin='',destination=''){
    let state=copy({edges:level.edges||[],terrain:level.terrain||[],plain:!!level.plain});
    const options=level.nodes.map(n=>[n.id,n.name]),name=k=>options.find(x=>x[0]===k)?.[1]||'—';
    const allowed=options.filter(([id])=>level.nodes.some(n=>n.id===id&&n.status!=='rumored'));
    let mode='route',error='',index=-1,drag=null,brush='river',pending=false;
    const undo=[],redo=[];
    const blank=type=>({type,name:'',points:[],road:'road',travel:'',closed:false,from:options[0]?.[0],to:options[1]?.[0]});
    let form=blank(brush);
    const start=allowed.some(x=>x[0]===origin)?origin:allowed[0]?.[0];
    const query={from:start,to:destination!==start&&allowed.some(x=>x[0]===destination)?destination:allowed.find(x=>x[0]!==start)?.[0],secrets:false};
    const push=next=>{undo.push(state);if(undo.length>24)undo.shift();redo.length=0;state=next;};
    const reset=()=>{index=-1;pending=false;form=blank(brush);error='';};
    const layer=()=>form.type==='road'?'edges':'terrain';
    const render=()=>{
        const route=mode==='route',road=form.type==='road',t=route?query:form;
        const path=route?journey({...level,...state},t.from,t.to,t.secrets):null;
        const lines=state.edges.map((e,i)=>['e'+i,name(e.from)+' ↔ '+name(e.to)]);
        const shapes=state.terrain.map((s,i)=>['s'+i,kinds[s.type]+' · '+(s.name||i+1)]);
        const places=select('from','Откуда',route?allowed:options,t.from)+select('to','Куда',route?allowed:options,t.to);
        root.innerHTML=`<header>${btn('route','Маршрут')+btn('draw','Местность и дороги')}<strong>${esc(id==='kingdom'?'Королевство':id.slice(4))}</strong>${btn('undo','Назад',!undo.length)+btn('redo','Повторить',!redo.length)}</header>
        <div class="survey-body"><div class="survey-board">${illuminate({id,level:{...level,...state},vb,edit:true,highlight:path?.edges||[],draft:route?[]:form.points,selected:route?t.to:''})}</div><aside>
        ${route?places+`<label><input data-k="secrets" type="checkbox" ${t.secrets?'checked':''}> Тайные ходы</label>
        <output>${path?esc(path.nodes.map(name).join(' → '))+'<br><b>'+esc(path.label)+'</b>':'Известного открытого пути нет.'}</output>
        <small>Нажми на место для выбора цели. Приоритет у дорог с известным временем. Расчёт по подписям дорог, без погоды. Герой остаётся на месте.</small>`:
        select('item','Объект',[['','Добавить новый'],...shapes,...lines],index<0?'':(road?'e':'s')+index)+
        (index<0?select('type','Инструмент',Object.entries(kinds),t.type):'')+
        (road?places+select('road','Тип пути',Object.entries(roadTypes),t.road)+text('travel','В пути',t.travel,'15 мин')+`<label><input data-k="closed" type="checkbox" ${t.closed?'checked':''}> Закрыто</label>`:text('name','Название',t.name,'Подпись на карте'))+
        `<small>${road?'Выбери места в списках и задай изгибы на карте.':'Кликай по карте. Узлы можно перетаскивать.'} Точек ${t.points.length} / 32.</small>
        <div>${btn('back','− точка',!t.points.length)+btn('apply',index>=0?'Применить':'Добавить')+btn('cancel','Сброс')+(index>=0?btn('delete','Удалить'):'')}</div>
        <label><input type="checkbox" data-k="plain" ${state.plain?'checked':''}> Убрать фоновый рисунок</label><small>После «Добавить» сохрани весь план. Отмена закрывает черновик.</small>`}
        <small class="survey-error">${esc(error)}</small></aside></div>`;
    };
    const field=(k,v)=>{
        error='';
        if(k==='plain')push({...state,plain:v});
        else if(k==='item'){
            reset();if(v){
                index=Number(v.slice(1));
                const e=state.edges[index];
                form=v[0]==='s'?copy(state.terrain[index]):{...blank('road'),...e,closed:!!(e.closed||e.blocked),points:copy(e.bends||[])};
            }
        }else if(k==='type'){brush=v;reset();}
        else if(mode==='route')query[k]=v;
        else{form[k]=v;pending=true;}
    };
    const apply=()=>{
        const next=copy(state);
        error=addFeature({...next,nodes:level.nodes},form,index);
        if(!error){push(next);reset();}
        return !error;
    };
    root.className='hw-survey';
    root.addEventListener('input',e=>{
        if(e.target.type==='text'&&e.target.dataset.k)field(e.target.dataset.k,e.target.value);
    });
    root.addEventListener('change',e=>{
        const el=e.target;if(!el.dataset.k||el.type==='text')return;
        field(el.dataset.k,el.type==='checkbox'?el.checked:el.value);render();
    });
    root.addEventListener('click',e=>{
        const a=e.target.closest('[data-do]')?.dataset.do;
        if(!a)return;
        error='';
        if(a==='draw'||a==='route')mode=a;
        if(a==='undo'&&undo.length){redo.push(state);state=undo.pop();reset();}
        if(a==='redo'&&redo.length){undo.push(state);state=redo.pop();reset();}
        if(a==='cancel')reset();
        if(a==='back'){form.points.pop();pending=true;}
        if(a==='apply')apply();
        if(a==='delete'&&index>=0){const next=copy(state);next[layer()].splice(index,1);push(next);reset();}
        render();
    });
    const point=(svg,e)=>{
        const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
        const q=p.matrixTransform(svg.getScreenCTM().inverse());
        return [Math.round(q.x),Math.round(q.y)];
    };
    root.addEventListener('pointerdown',e=>{
        const svg=e.target.closest('svg');if(!svg||e.button!==0||drag)return;
        if(mode==='route'){
            const n=e.target.closest('[data-nid]')?.dataset.nid;
            if(allowed.some(x=>x[0]===n)){query.to=n;render();}
            return;
        }
        const el=e.target.closest('[data-vertex]');
        if(el){drag={el,svg,i:+el.dataset.vertex,pointer:e.pointerId};el.setPointerCapture(e.pointerId);return;}
        if(form.type==='note')form.points=[];
        if(form.points.length<32){form.points.push(point(svg,e));pending=true;error='';}
        render();
    });
    root.addEventListener('pointermove',e=>{
        if(!drag||drag.pointer!==e.pointerId)return;
        const [x,y]=point(drag.svg,e);drag.el.setAttribute('cx',x);drag.el.setAttribute('cy',y);
    });
    root.addEventListener('pointerup',e=>{
        if(!drag||drag.pointer!==e.pointerId)return;
        form.points[drag.i]=point(drag.svg,e);pending=true;drag=null;render();
    });
    const stop=()=>{if(drag){drag=null;render();}};
    root.addEventListener('pointercancel',stop);root.addEventListener('lostpointercapture',stop);
    render();
    return {get changed(){return !!undo.length||pending;},result(){
        if(pending&&!apply()){mode='draw';render();throw Error(error);}
        return copy(state);
    }};
}
