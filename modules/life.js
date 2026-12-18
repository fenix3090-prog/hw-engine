import {parentOf,regionFor} from './geography.js';
// Снимок локальной симуляции. В журнал фактов и кошелёк игрока не пишет.
import {hashArchiveText} from './archive-v3.js';
import {estimateTokens,clamp} from './utils.js';
import {memoryKey} from './memory-context.js';
import {timeSlotOf} from './simulation.js';
import {same,path} from './atlas.js';
import {fieldValue,isModernSnapshot} from './current-format.js';
const hour=3600000,day=24*hour,round=n=>Math.round(n*100)/100;
const clock=s=>Date.parse(String(s).replace(' ','T')+'Z');
const incapacitated=value=>String(value||'').split(/[.;|\n]/).some(s=>!/(?:не |уже не |едва не |чуть не |больше не )(?:погиб|мертв|мёртв|умер|заперт|в плену|без сознания)/i.test(s)
    && /погиб|мертв|мёртв|умер(?:ла)?(?:\s|$)|заперт|в плену|без сознания/i.test(s));
const depleted=value=>/^0(?:\s*\/\s*[1-9]\d*)?$/.test(String(value??'').trim());
export function worldActors(st,{modern=isModernSnapshot(st),readCard}={}){
    modern ||= isModernSnapshot(st);
    const captive=new Set((st.hwCustody?.active||[]).map(x=>memoryKey(x.name)));
    return (st.ents||[]).filter(e=>{
        if(e.p||!['Characters','Спутники и творения'].includes(e.g)||e.dead||captive.has(memoryKey(e.n)))return false;
        const card=readCard?.(e)||e,read=k=>fieldValue(card,k,{modern});
        const pose=read('Состояние и место'); // сохранённое рабочее поле, не источник миграции
        if(incapacitated(pose))return false;
        if(e.g==='Спутники и творения'){
            const health=read('Здоровье'),integrity=read('Целостность');
            return !depleted(health)&&!depleted(integrity)&&!incapacitated(health)&&!incapacitated(integrity)
                &&(modern||!!(health||integrity)||!incapacitated(read('Целостность и здоровье')));
        }
        const health=read('Самочувствие и лечение');
        return !incapacitated(health)&&(modern||!!health||!incapacitated(read('Здоровье и зависимости')));
    });
}
const publicNews=r=>r.public===true && !r.closed && r.source!=='забыл'&&!/тайн|секрет|ш[её]пот|личн|никому|между нами|скрыт/i.test([r.text,r.topic,r.quote].join(' '));
const key=r=>hashArchiveText(JSON.stringify([r.kind,r.whoId||r.who,r.topic,r.targetId||r.target]));
const cap=(n,limit=100)=>clamp(Math.round(n),-limit,limit);
const protectedNews=(r,st)=>(st.secrets||[]).some(s=>s.status!=='revealed'&&[s.title,s.desc,...(s.clues||[])].some(x=>{
    const words=memoryKey(x).split(' ').filter(v=>v.length>3);
    return words.some(w=>memoryKey([r.topic,r.text,r.quote].join(' ')).includes(w));
}));
export function roads(st){
    const map=st.map?.levels?.kingdom,graph=new Map();
    const nodes=new Map((map?.nodes||[]).filter(n=>n.status!=='rumored').map(n=>[n.id,n.locEntity||n.name]));
    for(const e of map?.edges||[]){
        const a=nodes.get(e.from),b=nodes.get(e.to);if(!a||!b||e.road==='secret'||e.closed||e.blocked)continue;
        const t=String(e.travel||'').replace(',','.');
        const part=(re)=>Number(re.exec(t)?.[1])||0;
        const h=part(/(\d+(?:\.\d+)?)\s*(?:дн|сут|ден)/i)*24+part(/(\d+(?:\.\d+)?)\s*ч/i)+part(/(\d+)\s*мин/i)/60;
        const wait=Math.max(.25,h||(e.road==='path'?18:8))*(st.weather?.id==='storm'?1.5:1);
        for(const [x,y] of [[a,b],[b,a]])graph.set(memoryKey(x),[...(graph.get(memoryKey(x))||[]),[memoryKey(y),wait]]);
    }
    const cache=new Map();
    return (from,to)=>{
        const src=memoryKey(parentOf(st,from)||from),dst=memoryKey(parentOf(st,to)||to);
        if(!src||!dst)return Infinity;
        if(src===dst)return 0;
        if(!cache.has(src)){
            const times=new Map([[src,0]]),todo=new Set([src]);
            while(todo.size){
                let x=null;
                for(const n of todo)if(!x||times.get(n)<times.get(x))x=n;
                todo.delete(x);
                for(const [y,t] of graph.get(x)||[]){
                    const d=times.get(x)+t;
                    if(d<(times.get(y)??Infinity)){times.set(y,d);todo.add(y);}
                }
            }
            cache.set(src,times);
        }
        return cache.get(src).get(dst)??Infinity;
    };
}
function profiles(view,time,people){
    const out=new Map(),valid=new Set(people.map(e=>e.n));
    for(const r of view.rows.filter(r=>['emotion','bond'].includes(r.kind)&&valid.has(r.who)).slice(0,320)){
        const d=(time-clock(r.t))/day;if(!Number.isFinite(d)||d<0)continue;
        const p=out.get(r.who)||{who:r.who,caution:0,warmth:0,n:0};
        if(r.kind==='bond'&&['долг','благодарность','уважение'].includes(r.topic))continue;
        const amount=(r.kind==='bond'?r.delta*.4:r.strength*.085)*Math.pow(.5,d/45);
        const topic=r.kind==='bond'?r.topic:r.topic+' '+r.text;
        if(/страх|подозр|тревог|испуг|стыд|опасен|насторож/i.test(topic))p.caution+=amount;
        else if(/обид|ярост|гнев|злост|предат|горе/i.test(topic)){p.warmth-=amount;p.caution+=amount*.4;}
        else if(/счаст|довер|радост|привязан|любов/i.test(topic)){p.warmth+=amount;if(/довер/i.test(topic))p.caution-=amount*.35;}
        else continue;
        p.n++;out.set(r.who,p);
    }
    return [...out.values()].slice(0,32).map(p=>({...p,warmth:cap(p.warmth,40),caution:cap(p.caution,40)}));
}
function economy(w,old,rows,time,from,route,people){
    const ids=new Map(people.map(x=>[x.n,x]));
    const owners=new Map();
    for(const r of rows.filter(r=>r.kind==='trade'&&r.market).slice(0,24)){
        const m=r.market,prev=old?.shops.find(x=>x.id===r.id),t=Math.max(from,clock(r.t));
        const count=Number.isFinite(t)?clamp(Math.floor(time/day)-Math.floor(t/day),0,30):0;
        const stock=prev?.stock??m.stock,demand=m.demand??Math.min(1,m.capacity*.03);
        const next=round(clamp(stock+count*(m.restock-demand),0,m.capacity));
        const inflation=clamp((prev?.inflation||1)*Math.pow(1+(.5-next/m.capacity)*.04,count),.75,1.5);
        // Одна касса на владельца и валюту, анонимная только в пределах одного рынка.
        const owner=ids.has(r.target)?r.target:r.who,k=JSON.stringify([owner,m.unit]);
        if(!owners.has(k)){
            const last=old?.wallets.find(x=>x.k===k);
            const balance=(!prev&&m.cash!=null)?m.cash:last?.balance??m.cash??round(m.price*Math.min(20,m.capacity));
            owners.set(k,{k,owner,unit:m.unit,balance,estimated:m.cash==null&&(last?.estimated??true)});
        }
        w.shops.push({id:r.id,place:r.who,item:r.topic,k,unit:m.unit,stock:next,capacity:m.capacity,
            base:m.price,restock:m.restock,demand,price:m.price,inflation:round(inflation*100)/100,
            last:prev?.last??t});
    }
    w.wallets=[...owners.values()];
    const traded=new Set();
    for(const dst of w.shops){
        if(dst.stock/dst.capacity>=.4||traded.has(dst.id))continue;
        const offers=w.shops.filter(x=>x.k!==dst.k&&x.unit&&same(x.unit,dst.unit)&&same(x.item,dst.item)
            &&x.stock/x.capacity>.65&&!traded.has(x.id)&&route(x.place,dst.place)<Infinity);
        offers.sort((a,b)=>a.base-b.base||route(a.place,dst.place)-route(b.place,dst.place));
        for(const src of offers){
            const hours=route(src.place,dst.place);
            if(time-Math.max(src.last,dst.last)<Math.max(1,hours)*hour)continue;
            const buyer=owners.get(dst.k),seller=owners.get(src.k);
            const price=round(src.base*src.inflation);
            if(!price||price>dst.base*1.5)continue;
            const n=Math.floor(Math.min(src.stock-src.capacity*.5,dst.capacity*.65-dst.stock,buyer.balance/price,12));
            if(n<=0)continue;
            src.stock=round(src.stock-n);dst.stock=round(dst.stock+n);
            seller.balance=round(seller.balance+n*price);buyer.balance=round(buyer.balance-n*price);
            src.last=dst.last=time;traded.add(src.id);traded.add(dst.id);
            w.journal.push(src.place+' → '+dst.place+' · '+src.item+' × '+n+' · '+round(n*price)+' '+src.unit);
            break;
        }
    }
    for(const m of w.shops)m.price=round(m.base*m.inflation*(1+.5*(1-m.stock/m.capacity)));
}
function news(w,old,rows,st,time,route,places,people){
    const names=new Set(people.map(e=>e.n));
    const present=new Set(st.here||[]);
    for(const r of rows.filter(r=>r.kind==='rumor'&&publicNews(r)&&names.has(r.who)&&!protectedNews(r,st)).slice(0,10)){
        const prev=old?.news.find(n=>n.id===r.id);
        const chain=prev?prev.chain.filter(n=>names.has(n.who)):[{who:r.who,at:Math.max(clock(r.t),w.start),value:r.confidence??50}];
        if(!chain.length||chain[0].who!==r.who)continue;
        const last=chain.at(-1),a=places.get(last.who);
        const used=new Set(chain.map(x=>x.who));
        const options=[];
        if(a?.locName&&last.value>=25&&chain.length<6&&!present.has(last.who))for(const e of people){
            if(used.has(e.n)||present.has(e.n)||rows.some(x=>x.kind==='rumor'&&x.who===e.n&&same(x.topic,r.topic)))continue;
            const b=places.get(e.n);if(!b?.locName||b.isCaptive||a.isCaptive)continue;
            const h=route(a.locName,b.locName);
            // Одна область карты ещё не означает разговор в одной комнате.
            if(!h && (!same(a.locName,b.locName)||['tab','floor','room'].some(k=>(a[k]||b[k])&&!same(a[k],b[k]))))continue;
            const wait=(h+(!h&&a.room?3:12))*hour;
            if(time-last.at>=wait)options.push({who:e.n,h,wait});
        }
        const target=options.sort((a,b)=>a.wait-b.wait||a.who.localeCompare(b.who,'ru'))[0];
        if(target){
            const value=clamp(last.value-8-Math.floor(target.h/6),1,100);
            const variant=value>=70?'сохранились подробности':value>=45?'утрачены числа и имена':'только тема';
            chain.push({who:target.who,at:time,value,remote:!!target.h,variant});
            w.journal.push('Слух · '+last.who+' → '+target.who+' · '+value+'%');
        }
        w.news.push({id:r.id,chain});
    }
}
function decide(w,old,rows,st,time,people,places,api){
    const present=new Set(st.here||[]);
    const plans=rows.filter(r=>['goal','promise'].includes(r.kind));
    const slot=timeSlotOf(st.time).id,seen=new Set();
    for(const e of people){
        const prev=old?.actors.find(a=>a.who===e.n);
        const schedule=st.schedules?.[e.n]?.[slot];
        const mine=plans.filter(r=>r.who===e.n&&!r.closed);
        if(!mine.length&&!schedule)continue;
        const urgency=r=>r.due&&clock(r.due)<=time+4*hour?10:0;
        const goal=mine.sort((a,b)=>urgency(b)-urgency(a)||(b.priority||3)-(a.priority||3))[0];
        const here=places.get(e.n),peer=people.find(x=>x.n===goal?.target),other=places.get(peer?.n);
        if(here?.isCaptive)continue;
        const now=present.has(e.n),p=w.traits.find(t=>t.who===e.n);
        const id=goal?.id||'',a={who:e.n,id,task:goal?.topic||String(schedule).slice(0,80),since:prev?.id===id?prev.since:time};
        const passive=String(schedule||'').slice(0,72);
        a.action=now?'В сцене':passive||'Подготовка';
        const enough=time-a.since>=2*hour;
        if(!now&&goal&&enough){
            let reason='';
            const due=goal.due&&clock(goal.due)<=time;
            const distrust=rows.some(x=>x.kind==='bond'&&x.who===e.n&&x.target===peer?.n&&x.topic==='доверие'&&x.total<=-20);
            const market=w.shops.find(m=>memoryKey(goal.text).includes(memoryKey(m.item))&&same(here?.locName,m.place));
            if(distrust||p?.caution>=20)reason='Проверяет сведения самостоятельно';
            else if(market?.stock===0)reason='Ищет другой источник товара';
            else if(peer){
                if(present.has(peer.n))reason='Ожидает собеседника';
                else if(here?.room&&other?.room&&same(here.locName,other.locName)&&same(here.tab,other.tab)&&same(here.floor,other.floor)){
                    const plan=api.plan?.(here);
                    const road=plan&&path(plan,here.room,other.room);
                    if(!road)reason='Ищет обход';
                    else{
                        const advance=Math.min(road.rooms.length-1,Math.floor((time-a.since)/(2*hour)));
                        if(advance>0)a.next=road.rooms[advance];
                        if(advance<road.rooms.length-1)reason='Направляется к '+peer.n+' через '+a.next;
                        else{
                            const pair=[peer.n,e.n].sort().join('|');
                            const last=old?.contacts.find(c=>c.a===e.n&&c.b===peer.n&&c.topic===a.task);
                            const stance=rows.filter(x=>x.kind==='bond'&&x.who===peer.n&&x.target===e.n).reduce((s,x)=>s+(['обида','страх','подозрение'].includes(x.topic)?-1:['доверие','привязанность'].includes(x.topic)?1:0)*x.total,0);
                            const busy=plans.some(x=>x.who===peer.n&&!x.closed&&x.priority>goal.priority&&x.due&&clock(x.due)<=time+4*hour);
                            const result=stance < -15?'отказ':busy?'отсрочка':last&&time-last.since>=2*hour?'согласовано':'переговоры';
                            reason=({'отказ':'Меняет план после отказа','отсрочка':'Ждёт освобождения собеседника','согласовано':'Готовит совместный шаг','переговоры':'Согласует действия'})[result]+' · '+peer.n;
                            if(!seen.has(pair)){
                                w.contacts.push({a:e.n,b:peer.n,topic:a.task,result,since:last?.since??time});
                                seen.add(pair);
                            }
                        }
                    }
                }else reason='Ищет возможность связаться с '+peer.n;
            }else reason=p?.warmth>=15?'Ищет помощника':time-a.since>=6*hour?'Проверяет результат':'Занимается планом';
            a.action=due?'Пересматривает просроченный план · '+reason:reason;
        }
        if(now&&prev?.id===id&&prev.action!=='В сцене'&&id)a.previous=prev.action;
        if(prev&&prev.action!==a.action)w.journal.push(e.n+' · '+a.action);
        w.actors.push(a);if(w.actors.length>=32)break;
    }
    for(const r of plans.slice(0,32)){
        const prior=old?.arcs.find(a=>a.key===key(r));
        const due=r.due&&clock(r.due)<=time;
        const phase=r.closed?'закрыта':due?'срок прошёл':
            w.contacts.find(c=>c.a===r.who&&same(c.topic,r.topic))?.result||(time-clock(r.t)>=2*day?'требует внимания':'активна');
        const last=prior?.last??-100;
        // ID строки меняется даже при повторной записи того же плана. Одна
        // фаза с тем же сроком не должна напоминать о себе каждые N ходов.
        const cueKey=JSON.stringify([phase,r.due||'',r.priority||3]);
        const shown=prior?.shown??(last>=0&&prior?.phase===phase?cueKey:'');
        w.arcs.push({key:key(r),id:r.id,phase,last,cueKey,shown,changed:prior?.phase!==phase?w.turn:prior.changed});
        if(prior&&prior.phase!==phase)w.journal.push(r.who+' · '+r.topic+' · '+phase);
    }
    const gap=api.director==='often'?5:13;
    if(api.director==='off'||api.calm||w.turn-(old?.directed??0)<gap)return;
    const candidate=w.arcs.map(a=>[a,plans.find(r=>r.id===a.id)]).filter(([a,r])=>present.has(r.who)&&people.some(e=>e.n===r.who)&&!r.closed&&a.shown!==a.cueKey&&w.turn-a.last>=gap*2&&
        time-clock(r.t)>=hour)
        .sort(([a,x],[b,y])=>(y.priority||3)-(x.priority||3)+(a.last-b.last)*.1)[0];
    if(candidate){
        candidate[0].last=w.turn;candidate[0].shown=candidate[0].cueKey;w.directed=w.turn;w.cue=candidate[0].id;
    }
}
const signature=view=>hashArchiveText(JSON.stringify([view.invalid.map(x=>x.id),[...view.hidden]]));
export const liveWorld=(st,view)=>st.hwLife?.v===1&&st.hwLife.sig===signature(view)?st.hwLife:null;
export function advanceWorld(prev,st,view,o,api={}){
    const from=clock(prev.time),time=clock(st.time);
    if(!o.auto||o.life===false||!Number.isFinite(time+from)||time<from){delete st.hwLife;return;}
    const old=liveWorld(prev,view);
    const relevant=new Set(['trade','rumor','goal','promise','emotion','bond']);
    const people=worldActors(st,api),byId=new Map(people.filter(e=>e.hwId).map(e=>[e.hwId,e.n]));
    const allIds=new Map((st.ents||[]).filter(e=>e.hwId).map(e=>[e.hwId,e.n]));
    const bind=r=>{
        const actor=r.whoId?byId.get(r.whoId):r.who;
        const target=r.targetId?allIds.get(r.targetId):r.target;
        // Торговая точка может быть локацией, а не живым актором.
        const who=actor||(r.kind==='trade'&&r.whoId?allIds.get(r.whoId):'');
        return who?{...r,who,target}:null;
    };
    const rows=[...view.latest.values()].filter(r=>relevant.has(r.kind)).map(bind).filter(Boolean);

    const w={v:1,sig:signature(view),start:old?.start??from,turn:(old?.turn||0)+1,directed:old?.directed||0,
        actors:[],contacts:[],arcs:[],wallets:[],shops:[],news:[],traits:[],journal:[]};
    const route=roads(st);
    const places=new Map();
    const need=rows.some(r=>['goal','promise','rumor'].includes(r.kind));
    if(need){
        const participants=new Set(rows.flatMap(r=>[r.who,r.target]));
        const spreading=o.news!==false&&rows.some(r=>r.kind==='rumor'&&publicNews(r));
        for(const e of people)if(participants.has(e.n)||spreading)places.set(e.n,api.place?.(e));
    }
    w.traits=profiles({...view,rows:view.rows.map(bind).filter(Boolean)},time,people);
    if(o.economy!==false)economy(w,old,rows,time,from,route,people);
    if(o.news!==false)news(w,old,rows,st,time,route,places,people);
    decide(w,old,rows,st,time,people,places,{...api,director:o.director});
    w.journal=[...new Set([...w.journal,...(old?.journal||[])])].slice(0,12);
    st.hwLife=w;
}
export function localGuide(st,view,o,query){
    const w=liveWorld(st,view),budget=clamp(Number(o.worldBudget??90)||0,0,180);
    if(!o.auto||!w||o.life===false||!budget)return '';
    const here=new Set(st.here||[]),lines=[];
    const names=new Map((st.ents||[]).filter(e=>e.hwId).map(e=>[e.hwId,e.n]));
    const rows=new Map([...view.latest.values()].map(r=>[r.id,{...r,who:r.whoId?names.get(r.whoId):r.who,target:r.targetId?names.get(r.targetId):r.target}]));
    const cue=rows.get(w.cue);
    if(cue&&!cue.closed&&here.has(cue.who)&&o.director!=='off'){
        const arc=w.arcs.find(a=>a.id===cue.id);
        if(arc)lines.push(cue.who+' может сделать один свой шаг по теме «'+cue.topic+'» ('+arc.phase+'). Не объявляй исход и не выбирай за героя.');
    }
    for(const r of o.news===false?[]:w.news){
        const src=rows.get(r.id);if(!src||!publicNews(src)||protectedNews(src,st))continue;
        const recipient=r.chain.slice(1).find(x=>here.has(x.who));
        if(recipient){
            const vague=src.topic.replace(/\d+|[А-ЯЁ][а-яё]+ [А-ЯЁ][а-яё]+/g,'…');
            const detail=recipient.value>=70?src.text.slice(0,100):recipient.value>=45?vague:'какой-то разговор без подробностей';
            lines.push(recipient.who+' мог услышать неподтверждённый слух «'+detail+'» ('+recipient.value+'%).');
        }
    }
    const village=w.shops.length?regionFor(st,st.loc)?.name:'';
    for(const m of o.economy===false?[]:w.shops)if((memoryKey(st.loc).includes(memoryKey(m.place))||village&&same(village,m.place))&&
        (/куп|цен|торг|рын|прода|дефицит/i.test(query)||memoryKey(query).includes(memoryKey(m.item))))
        lines.push(m.item+' · '+m.stock+' шт. по '+m.price+' '+m.unit+'.');
    for(const p of w.traits.filter(p=>p.n>=2&&here.has(p.who))){
        const trait=p.caution>=12?'осторожнее':p.warmth>=12?'теплее':p.warmth<=-12?'сдержаннее':'';
        if(trait&&(o.agency==='off'||trait!=='теплее'))lines.push(p.who+' со временем реагирует '+trait+'.');
    }
    for(const c of w.contacts)if(here.has(c.a)||here.has(c.b))lines.push(c.a+' и '+c.b+' · '+c.topic+' · '+c.result+'.');
    for(const a of w.actors)if(a.previous&&here.has(a.who))lines.push(a.who+' мог заниматься планом «'+a.task+'» · '+a.previous+'.');
    if(!lines.length)return '';
    let result='За кадром, только предположения. ';
    for(const line of lines)if(estimateTokens(result+line+' ')<=budget)result+=line+' ';
    return result.endsWith('предположения. ')?'':result.trim();
}
