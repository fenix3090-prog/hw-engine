// Адреса локальных карточек. Уровень хранится в самом снимке, справочники не меняются.
import {minutes} from './survey.js';
import {same} from './atlas.js';
import {MAP_DIR_VEC,ptSegDistAndAngle,inferMapKind,mapHashStr,claimBestSlotForNode,profileForMapKind} from './map-plan.js';

const localTypes=new Set(['building','shop','tavern','district','guard','temple','entry']);
const towns=new Set(['city','settlement','camp']);
const protectedIds=new Set(['node_manor','node_wasteland','node_forest','node_village','entry_point']);
const fold=x=>String(x??'').trim().toLowerCase().replace(/ё/g,'е');
const clean=x=>fold(x).replace(/[^a-zа-я0-9]+/g,' ').trim();
const unique=arr=>arr.length===1?arr[0]:null;
const records=st=>Object.entries(st.map?.levels||{}).filter(([id,l])=>id.startsWith('loc:')&&Array.isArray(l?.nodes));
export const lockedPoint=n=>!n||protectedIds.has(n.id)||n.kind==='entry';
export const localKind=(name,kind='')=>{
    const t=clean(name);
    if(/^(?:город|деревня|село|поселок|крепость|форт|поместье|усадьба|столица|лагерь)(?: |$)/.test(t))return '';
    if(/(?:^| )(?:лавк[аиу]|магазин[а-я]*|скупщик[а-я]*|кузниц[а-я]*|торговый дом|торговые ряды|аптек[а-я]*|рынок|базар|шве[яеию]|портн[а-я]*|ателье|торговая площадь|рыночная площадь|пекарня|мастерская|булочная|оружейная)(?: |$)/.test(t))return 'shop';
    if(/(?:трактир|таверн|постоялый двор|гостиниц|харчевн)/.test(t))return 'tavern';
    if(/(?:переул|улица|площадь|квартал|набережная|район)/.test(t))return 'district';
    const k=kind&&kind!=='place'?kind:inferMapKind('',name);
    return localTypes.has(k)&&k!=='entry'?k:'';
};
const outside=t=>/(?:^|[^а-я])(?:вне |мимо |рядом с |не в |(?:^|\s)у (?:[а-я]+ )?(?:деревн|город|сел)|за пределами|далеко от|по дороге (?:в|из)|за стенами|за воротами|на пути (?:в|из)|за околицей|покинул[аи]?|на тракте|уехал[аи]? из|между (?:город|деревн)|выш(?:ел|ла|ли) из (?:город|деревн|сел)|за (?:городом|деревней|селом))/.test(fold(t));
const placeWords='деревн|посел|город|столиц|хутор|лагер|село|крепост';
const rootWord=w=>w.length<5?w:w.replace(/(?:него|ному|него|ской|ская|ский|ском|ого|ему|ней|ний|няя|его|ему|ым|им|ой|ом|ей|ую|ая|ые|ый|ье|ие|ам|ях|ах|ия|а|и|ы|е|у|ю|я|о)$/,'');
const roots=t=>clean(t).split(' ').filter(Boolean).map(rootWord);
const phrase=(t,name)=>{
    const a=roots(t),b=roots(name);
    return b.length>0&&a.some((x,i)=>x===b[0]&&b.every((v,j)=>v===a[i+j]));
};
export function regionIn(kd,text,loose=false){
    if(!text||outside(text))return null;
    const pool=kd.nodes.filter(n=>towns.has(n.kind));
    const hits=pool.filter(x=>phrase(text,x.name)||x.locEntity&&phrase(text,x.locEntity));
    if(hits.length)return unique(hits);
    if(!loose||/(?:друг(?:ой|ая|ую)|соседн[а-я]+|дальн[а-я]+|чуж[а-я]+) (?:деревн|город|сел)/i.test(text))return null;
    const t=clean(text);
    const category=/(?:^| )(деревн[а-я]*|сел[оеау]|посел[а-я]*)(?: |$)/.test(t)?'settlement':
        /(?:^| )(город[аеу]?|столиц[а-я]*)(?: |$)/.test(t)?'city':/(?:^| )лагер[а-я]*/.test(t)?'camp':'';
    if(!category)return null;
    if(/(?:деревн[а-я]*|город[еау]?|посел[а-я]*)\s+[«"А-ЯЁ]/.test(text))return null;
    return unique(pool.filter(n=>n.kind===category&&n.status!=='rumored'));
}
export function localNodes(st,name){
    const hits=[];
    for(const [id,lvl] of records(st)){
        for(const n of lvl.nodes)if(n.id!=='entry_point'&&(same(n.name,name)||same(n.siteCard,name)))hits.push({id,lvl,n});
    }
    return hits;
}
export function locateSite(st,text){
    if(!text||outside(text))return null;
    const kd=st.map?.levels?.kingdom;
    if(!kd)return null;
    const region=regionIn(kd,text);
    const found=[],alias=[];
    if(/(?:^|\s)(?:не у|вышел от|ушел от|вдали от|мимо|прошел мимо)\s/.test(fold(text)))return null;
    const tailor=/(?:^| )(?:у швеи|к швее)(?: |$)/.test(clean(text));
    const merchant=/(?:^| )(?:у скупщика|к скупщику)(?: |$)/.test(clean(text));
    for(const [id,lvl] of records(st)){
        if(region&&region.drillId!==id&&!same(region.name,id.slice(4)))continue;
        for(const n of lvl.nodes){
            if(lockedPoint(n))continue;
            const exact=phrase(text,n.name)||phrase(text,n.siteCard);
            const short=(merchant&&/скупщик/i.test(n.name)||tailor&&/шве[яеию]/i.test(n.name))&&n.status!=='rumored';
            if(!exact&&!short)continue;
            const results=exact?found:alias;
            if(!n.siteCard){
                if(!localKind(n.name,n.kind)||(!region&&!short&&!same(text,n.name)))continue;
                results.push({locName:id.slice(4),region:id.slice(4),nodeId:n.id,tab:n.name,attrKey:n.attrKey,label:id.slice(4)+' · '+n.name});
                continue;
            }
            results.push({locName:n.siteCard,region:id.slice(4),nodeId:n.id,site:true,label:id.slice(4)+' · '+n.name});
        }
    }
    if(found.length)return unique(found);
    if(!region&&kd.nodes.some(n=>/скупщик/i.test(n.name)))return null;
    return unique(alias);
}
export function regionFor(st,text,loose=false){
    const kd=st.map?.levels?.kingdom;if(!kd||!text||outside(text))return null;
    const byName=regionIn(kd,text,loose);if(byName)return byName;
    const site=locateSite(st,text);
    if(site)return kd.nodes.find(x=>same(x.name,site.region));
    const candidates=localNodes(st,text);
    return candidates.length===1?kd.nodes.find(x=>x.drillId===candidates[0].id):null;
}
export function parentOf(st,name){
    if(!name)return '';
    const hits=localNodes(st,name).filter(x=>x.n.siteCard);
    return unique(hits)?.id.slice(4)||'';
}
function addressText(card){
    return Object.entries(card?.a||{}).filter(([k])=>/^(?:входит в|где|адрес|родитель|местоположение|локация|расположение|общее|описание|расположение и облик|район|окружение)$/i.test(k))
        .map(([,v])=>String(v).slice(0,320)).join(' ');
}
const getCard=(st,name)=>st.ents.find(e=>e.g==='Локации'&&same(e.n,name));
const sceneOf=(text,name)=>{
    const clause=String(text||'').split(/[.!?\n;]/).filter(x=>phrase(x,name)||(/скупщик/.test(name.toLowerCase())&&/скупщик/i.test(x)));
    return clause.filter(x=>!/(?:рассказ|слух|поговор|вспом|планиру|завтра|не пош|хочу|собираюсь)/i.test(x)).join(' ');
};
export function pickParent(st,item,ctx={}){
    const kd=st.map.levels.kingdom,name=String(item.name||'').trim();
    if(!name||!localKind(name,item.kind))return null;
    const old=kd.nodes.find(n=>same(n.name,name));
    const fixed=localNodes(st,name).filter(x=>x.n.manualParent);
    if(fixed.length===1)return {id:fixed[0].id,why:'Вручную'};
    if(old&&(old.manualParent||lockedPoint(old)))return null;
    if(typeof item.level==='string'&&item.level.startsWith('loc:')){
        const town=regionIn(kd,item.level.slice(4),true);
        if(town&&!same(town.name,name))return {id:'loc:'+town.name,why:'Уровень карты'};
    }
    const card=getCard(st,name),address=addressText(card),desc=String(item.desc||''),strong=[item.parent,card?.a?.['Адрес'],card?.a?.['Входит в']].filter(Boolean).join(' ');
    if(outside(address)||outside(desc))return null;
    const choose=(n,why)=>n?{id:'loc:'+n.name,why}:null;
    const anchored=regionIn(kd,strong);
    if(anchored)return choose(anchored,'Адрес в карточке');
    if(strong)return null;
    const owned=kd.nodes.filter(n=>towns.has(n.kind)&&Object.keys(getCard(st,n.name)?.a||{}).some(k=>same(k.split(' / ')[0],name)));
    if(owned.length)return choose(unique(owned),'Раздел поселения');
    const exact=regionIn(kd,[address,desc,name].join(' '));
    if(exact&&(!ctx.legacy||/(?:\b|^|\s)(?:в|на|при|из|окраин[еа]|центр[еа]?|площад[ьи])\s/i.test([address,desc].join(' '))||phrase(name,exact.name)))return choose(exact,'Описание места');
    const existing=localNodes(st,name);
    if(existing.length){
        if(existing.length===1)return {id:existing[0].id,why:'Уже на местном плане'};
        const town=regionIn(kd,st.loc);
        const here=town&&existing.find(x=>same(x.id.slice(4),town.name));
        return !ctx.legacy&&here?{id:here.id,why:'Место сцены'}:null;
    }
    if(ctx.legacy){
        const explicit=String(st.loc||'');
        if(phrase(explicit,name)&&/[·/→,]/.test(explicit)&&regionIn(kd,explicit))return choose(regionIn(kd,explicit),'Полный адрес сцены');
        const history=(st.log||[]).slice(-180).filter(x=>x?.loc&&ctx.active?.(x,st)&&sceneOf(x.s,name)&&/(?:заш|приш|вош|вход|покуп|купил|внутри|посети|торгу|вывеск|свернул|заход)/i.test(x.s)&&!outside(x.loc));
        const owners=new Set(history.map(x=>regionIn(kd,x.loc)?.name).filter(Boolean));
        return owners.size===1?{id:'loc:'+[...owners][0],why:'Хроника этого чата'}:null;
    }
    const current=String(st.loc||''),action=sceneOf(ctx.text,name);
    if(!action&&/(?:по слухам|слышал|планиру|завтра|собираюсь|вспомнил|рассказал)/i.test(ctx.text||'')&&!phrase(current,name))return null;
    if(outside(action)||outside(current)||item.status==='rumored')return null;
    if(/(?:^|\s)(?:за|мимо|из|вне) (?:ближней )?деревн/i.test(current))return null;
    if(item.near){
        const near=regionIn(kd,item.near);
        if(near)return choose(near,'Соседнее поселение');
    }
    const visits=phrase(current,name)||action&&/(?:заш|вош|вход|лавк|магазин|покуп|купил|внутри|посети|торгу|вывеск|свернул|заход)/i.test(action);
    if(!visits&&!ctx.add)return null;
    if(ctx.add&&!visits&&item.near&&kd.nodes.some(n=>same(n.name,item.near)&&!towns.has(n.kind)))return null;
    if(!exact&&new RegExp(placeWords,'i').test(address+' '+desc)&&!regionIn(kd,address+' '+desc,true))return null;
    const scene=regionIn(kd,current,true)||regionIn(kd,action)||regionFor(st,current);
    if(scene)return choose(scene,'Место сцены');
    if(new RegExp(placeWords,'i').test(current))return null;
    if(visits)return choose(regionFor(st,ctx.previous,true),'Переход из поселения');
    return null;
}
export function setSite(st,n,id){
    const card=getCard(st,n.siteCard||n.name);
    if(!card||same(card.n,id.slice(4)))return;
    if(!n.siteCard&&st.map.levels.kingdom.nodes.some(k=>k.manualParent&&same(k.name,n.name)))return;
    if(!n.siteCard&&localNodes(st,n.name).some(x=>x.id!==id&&x.n.siteCard))return;
    if(!n.siteCard&&localNodes(st,n.name).length>1){
        const owner=regionIn(st.map.levels.kingdom,addressText(card));
        if(!owner||!same(owner.name,id.slice(4)))return;
    }
    n.siteCard=card.n;n.locEntity=card.n;
    if(!n.drillId||n.drillId==='loc:'+card.n){
        const withRooms=Object.keys(card.a||{}).some(k=>same(k.split(' / ')[0],card.n)&&k.includes(' / '));
        const indoor=['shop','building','tavern'].includes(localKind(n.name,n.kind))&&!/рынок|базар|торговые ряды|площадь/i.test(n.name);
        n.drillId=withRooms||indoor?'int:'+card.n+'::'+card.n:'loc:'+card.n;
    }
}
export function chooseSlot(lvl,k,api){
    const a=lvl.nodes[0]||{x:320,y:210};
    const slot=claimBestSlotForNode(lvl,a.x,a.y,'E',k);
    const b=slot||api.spot(lvl,a.x,a.y,'E',false);
    return {x:b.x,y:b.y,slotId:slot?.id||''};
}
// Ручное исправление и миграция имеют один путь. Старые дороги остаются у исходной точки для восстановления.
export function relocate(st,src,id,dest,api,reason='Вручную'){
    const levels=st.map.levels,from=levels[src],node=from?.nodes.find(n=>n.id===id);
    if(!node||lockedPoint(node)||src===dest||!['kingdom',...levels.kingdom.nodes.filter(n=>towns.has(n.kind)).map(n=>'loc:'+n.name)].includes(dest))return false;
    if(same(node.name,dest.slice(4))||!localKind(node.name,node.kind))return false;
    if(src!=='kingdom'&&node.attrKey&&!(node.home?.id===dest&&node.home?.merge))return false;
    if(!Array.isArray(from.edges))from.edges=[];
    st.map.pins??={};
    const to=api.ensure(st,dest);
    const match=to.nodes.find(n=>same(n.name,node.name));
    if(match&&(reason==='Вручную'||match.siteCard&&node.locEntity&&!same(match.siteCard,node.locEntity)))return false;
    to.edges??=[];
    const routes=from.edges.filter(e=>e.from===id||e.to===id);
    const copy={...node};delete copy.home;
    const back=node.home?.id===dest?node.home:null;
    const saved={id:src,node:copy,edges:routes.map(e=>({...e}))};
    if(match){saved.merge={...match};delete saved.merge.home;}
    const arrives=back?.node||copy;
    const kind=localKind(node.name,node.kind)||node.kind;
    const spot=back?{x:arrives.x,y:arrives.y,slotId:arrives.slotId||''}:dest==='kingdom'?api.spot(to,to.nodes[0]?.x||320,to.nodes[0]?.y||210,'E',true):chooseSlot(to,kind,api);
    const newId=match?.id||(to.nodes.some(n=>n.id===arrives.id)?'moved_'+mapHashStr(src+'|'+node.id).toString(36):arrives.id);
    const n={...arrives,...node,...spot,kind,id:newId,manualParent:reason==='Вручную',placedBy:reason,home:saved};
    if(dest==='kingdom'){
        delete n.siteCard;
        if(!back)delete n.slotId;
        if(back){n.drillId=back.node.drillId; n.attrKey=back.node.attrKey||''; n.kind=back.node.kind;}
        if(!n.drillId&&getCard(st,n.name))n.drillId='loc:'+n.name;
    }else{
        const parent=levels.kingdom.nodes.find(x=>same(x.name,dest.slice(4)));
        if(parent)parent.drillId=dest;
        setSite(st,n,dest);
    }
    if(back?.merge)from.nodes[from.nodes.indexOf(node)]={...back.merge};
    else{
        from.nodes=from.nodes.filter(x=>x!==node);
        from.edges=from.edges.filter(e=>!routes.includes(e));
    }
    if(match)Object.assign(match,{...n,x:match.x,y:match.y,slotId:match.slotId,id:match.id,attrKey:match.attrKey||n.attrKey,drillId:match.drillId||n.drillId,desc:match.desc||n.desc});
    else to.nodes.push(n);
    if(back?.edges?.length)for(const e of back.edges){
        const old=back.node.id;
        const newEdge={...e,from:e.from===old?newId:e.from,to:e.to===old?newId:e.to};
        if([newEdge.from,newEdge.to].every(k=>to.nodes.some(x=>x.id===k)))to.edges.push(newEdge);
    }
    if(!match&&!to.edges.some(e=>[e.from,e.to].includes(newId))&&to.nodes[0]?.id!==newId){
        const p=profileForMapKind(to.kind);
        api.link(to,to.nodes[0].id,newId,dest==='kingdom'?'path':p.edgeRoad,dest==='kingdom'?'':p.defaultTravel);
    }
    for(const [who,a] of Object.entries(st.map.placements||{})){
        if(a?.point!==id||a.zone!==src)continue;
        const standalone=dest==='kingdom'||n.siteCard;
        Object.assign(a,{zone:dest,point:newId,locName:standalone?n.siteCard||n.name:dest.slice(4),tab:standalone?'':n.name,region:dest==='kingdom'?'':dest.slice(4)});
        a.label=dest==='kingdom'?n.name:dest.slice(4)+' · '+n.name;
        st.map.pins[who]=a.label;
        if(st.ents.find(x=>x.n===who)?.p)st.loc=a.label;
    }
    return true;
}
export function reconcile(st,api,context={}){
    const kd=st.map.levels.kingdom;
    for(const n of [...kd.nodes]){
        if(lockedPoint(n)||n.manualParent||!localKind(n.name,n.kind)||towns.has(n.kind)&&!localKind(n.name))continue;
        const fresh=context.created?.some(x=>same(x,n.name));
        const parent=pickParent(st,n,{active:api.active,...context,legacy:!fresh});
        if(parent)relocate(st,'kingdom',n.id,parent.id,api,parent.why);
    }
    for(const [id,l] of records(st))for(const n of l.nodes)if(n.id!=='entry_point'&&(n.siteCard||localKind(n.name,n.kind)))setSite(st,n,id);
}
export function mapContext(st){
    const a=regionFor(st,st.loc,true);
    if(!a)return '';
    const n=st.map.levels['loc:'+a.name]?.nodes?.filter(x=>x.id!=='entry_point'&&x.status!=='rumored')||[];
    return ('Здания → level="loc:'+a.name+'". '+(n.length?'Здесь есть '+n.slice(0,4).map(x=>x.name).join(', '):'')).slice(0,128);
}


// Поиск воспоминаний по адресу. Совпадения из книг отделены от наблюдений текущей ветки.
export function siteHistory(name,region,events,books,limit=8){
    if(!name)return [];
    const result=[],seen=new Set();
    function add(label,text,book){
        const key=clean(text);
        if(!key||seen.has(key))return;
        seen.add(key);
        result.push({label,text:String(text).slice(0,320),book});
    }
    for(const x of events){
        if(!x.s||!x.loc||!phrase(x.loc,name)||outside(x.loc))continue;
        if(region&&x.region&&!same(x.region,region))continue;
        add([x.volume,x.t].filter(Boolean).join(' · ')||'Журнал',x.s,false);
        if(result.length>=limit)break;
    }
    const count=result.length;
    for(const b of books){
        const text=[b.title,...b.keys||[],b.body].join(' ');
        if(!phrase(text,name))continue;
        const quote=String(b.body).split(/(?<=[.!?])\s+/).find(t=>phrase(t,name));
        add(b.book+' · '+b.title,quote||b.body,true);
        if(result.length-count>=4)break;
    }
    return result;
}

// Обновление стандартной окрестности применимо только к исходному чертежу.
export function bringHome(kd){
    const from=[['node_manor',270,225,249,244],['node_wasteland',375,215,308,188],['node_village',490,205,391,232]];
    if(kd.terrain?.length||kd.plain||kd.edges?.some(e=>e.bends?.length||e.handDrawn))return false;
    const points=from.map(([id])=>kd.nodes.find(n=>n.id===id));
    if(!points.every((n,i)=>n&&!n.manualParent&&n.x===from[i][1]&&n.y===from[i][2]))return false;
    if(kd.nodes.some(n=>!points.includes(n)&&from.some(([,,,x,y])=>Math.hypot(n.x-x,n.y-y)<71)))return false;
    points.forEach((n,i)=>{n.x=from[i][3];n.y=from[i][4];});
    return true;
}
export function departure(st,previous){
    const kd=st.map?.levels?.kingdom;
    if(!kd||!previous)return null;
    return kd.nodes.find(n=>same(n.name,previous))||regionFor(st,previous,true)||
        unique(kd.nodes.filter(n=>!towns.has(n.kind)&&phrase(previous,n.name)));
}
// Длины на листе приблизительны. Время в графе маршрутов не меняется.
export function regionPosition(kd,source,item){
    const dir=String(item.dir||'').toUpperCase();
    const vec=Object.hasOwn(MAP_DIR_VEC,dir)?MAP_DIR_VEC[dir]:null;
    const hash=mapHashStr(item.name||'');
    const target={wild:3.5,mountain:4.7,anomaly:5.48,dungeon:3.95,city:0,settlement:.35,camp:2.52,road:0};
    const bias=Number.isFinite(target[item.kind])?target[item.kind]:hash%360*Math.PI/180;
    const origin=vec?Math.atan2(vec[1],vec[0]):bias+((hash%35)-17)*.011;
    const mins=minutes(item.travel);
    const length=mins?Math.min(8500,67+Math.sqrt(mins)*17):item.kind==='city'?212:item.kind==='road'?87:138;
    const points=kd.nodes.filter(n=>n!==source);
    let best,score=Infinity;
    for(const factor of [1,1.26,.78,1.66,2.2,3.2]){
        for(let index=0;index<(vec?5:21);index++){
            const angle=origin+Math.ceil(index/2)*(index%2?1:-1)*(vec ? .18 : .31);
            const x=Math.round(source.x+length*factor*Math.cos(angle)),y=Math.round(source.y+length*factor*Math.sin(angle));
            const delta=Math.hypot(x-source.x,y-source.y);
            let weight=Math.abs(1-factor)*170+index*5;
            if(!mins&&source.x>=0&&source.x<=640&&source.y>=0&&source.y<=420&&(x<54||x>586||y<55||y>372))weight+=15;
            for(const n of points){
                const d=Math.hypot(x-n.x,y-n.y);
                if(d<87)weight+=(87-d)*18;
                if(d<76)weight+=10000;
                if(Math.abs(x-n.x)<105&&Math.abs(y-n.y)<53)weight+=120;
                if(ptSegDistAndAngle(n.x,n.y,source.x,source.y,x,y).d<33)weight+=82;
            }
            if(weight<score&&delta>=76){best={x,y};score=weight;}
        }
        if(score<12)break;
    }
    return score>9000?null:best;
}
// Только состоявшаяся смена сцены. Не добываем географию из произвольной реплики.
export function discoverLocation(st,previous,p){
    const scene=String(p.loc||'').trim();
    if(!scene||scene.length>80||same(scene,previous)||outside(scene)||/(?:^| )(?:если|не|хочу|завтра|будет|рядом|слышал|якобы|планирую|около|кажется|по слухам|по пути)(?: |$)|[?!\n]/i.test(scene))return [];
    const kd=st.map?.levels?.kingdom;
    if(!kd)return [];
    const parts=scene.split(/\s*(?:·|→|\/|>|,|\s—\s)\s*/).filter(Boolean);
    let main=parts[0],last=parts.at(-1);
    const additions=[],named=(v)=>v&&v.length<61&&!/(?:^| )(?:направляется|направился|предстоит|слух|путь|дорога в|неизвестн[а-я]+|нов[а-я]+ место)(?: |$)/i.test(v);
    const duplicates=v=>[...(Array.isArray(p.map?.add)?p.map.add:[]),...(Array.isArray(p.create)?p.create:[])]
        .some(a=>same(a?.name,v));
    let region=regionIn(kd,main);
    const place=kd.nodes.find(n=>same(n.name,main));
    if(place?.status==='rumored')place.status='known';
    if(!place&&!region&&named(main)&&!duplicates(main)&&!getCard(st,main)&&!localKind(main)&&
        /^(?:(?:деревня|село|пос[её]лок|город|хутор|столица|крепость|лагерь|пещера|грот|катакомбы|лес|роща|болото|аномалия|аномальная зона|разлом|руины|озеро|перевал|ущелье|башня|водопад|источник|курган) [«„"А-ЯЁ0-9]|[а-яё][а-яё-]+ (?:город|деревня|лес|пещера|перевал|роща|разлом|болото|озеро|башня|руины)$)/u.test(main.charAt(0).toLowerCase()+main.slice(1))){
        const kind=inferMapKind('',main);
        additions.push({name:main,kind,status:'known',level:'kingdom'});
        if(towns.has(kind))region={name:main,kind};
    }
    if(!region&&parts.length===1&&!place)region=regionFor(st,previous,true);
    if(!region||!towns.has(region.kind)||same(region.name,last)||!named(last)||(!localKind(last)&&!/^(?:у швеи|к швее|у скупщика|к скупщику)$/i.test(last)))return additions;
    if(/^(?:у швеи|к швее)$/i.test(last))last='Мастерская швеи';
    if(/^(?:у скупщика|к скупщику)$/i.test(last))last='Магазин скупщика';
    const kind=localKind(last);
    if(!['tavern','shop','district','temple','guard','building'].includes(kind)||duplicates(last)||getCard(st,last))return additions;
    if(!/^(?:рынок|лавка|швея|мастерская|кузница|базар|ателье|пекарня|магазин|трактир|таверна|аптека|постоялый двор|площадь|портной|церковь|часовня|храм|улица|дом|амбар|стражница|(?:торговая|рыночная|центральная) площадь|торговые ряды|[А-ЯЁа-яё-]+ (?:площадь|лавка|таверна|кузница|рынок|трактир|мастерская))(?: |$)/i.test(last))return additions;
    const id='loc:'+region.name;
    const existing=localNodes(st,last).find(x=>x.id===id);
    if(existing){existing.n.status='known';return additions;}
    if(kd.nodes.some(n=>same(n.name,last)&&n.manualParent))return additions;
    additions.push({name:last,kind,level:id,status:'known'});
    return additions;
}


// Область навигации вычисляется по фактическим объектам. Сохранять её в чате не требуется.
export function kingdomFrame(kd){
    let x0=0,y0=0,x1=640,y1=420;
    function include(x,y,px,py){
        if(!Number.isFinite(x)||!Number.isFinite(y))return;
        x0=Math.min(x0,x-px);x1=Math.max(x1,x+px);
        y0=Math.min(y0,y-py);y1=Math.max(y1,y+py);
    }
    for(const n of kd?.nodes||[])include(n.x,n.y,100,86);
    for(const f of kd?.fog||[])include(f.x,f.y,83,42);
    for(const t of kd?.terrain||[])for(const p of t.points||[])include(p?.[0],p?.[1],85,45);
    for(const e of kd?.edges||[])for(const p of e.bends||[])include(p?.[0],p?.[1],55,52);
    const zoom=Math.min(640/(x1-x0),420/(y1-y0));
    return {view:{cx:(x0+x1)/2,cy:(y0+y1)/2,zoom},min:Math.min(.45,zoom*.85),
        limX:Math.max(3600,320-x0+860,x1-320+860),limY:Math.max(2800,210-y0+640,y1-210+640)};
}

