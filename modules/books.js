import {calendarDay,chapterDate} from './chronology.js';
// Изолированный режим чтения. Текущую книгу подставляет World Info.
// Никаких запросов записи, команд скрытия или изменения метаданных STMB.
import {lookup,buildSearch} from './book-index.js';
import { memoryKey, sceneScorer } from './memory-context.js';
import { hashArchiveText } from './archive-v3.js';

const names = xs => Array.isArray(xs) ? xs.filter(x=>typeof x==='string' && x.trim()).map(x=>x.trim()) : [];
const uniq = xs => [...new Set(names(xs))];
let host;
export async function worldSettings(c) {
    let direct=c.worldInfoSettings?.world_info || c.world_info || c.worldInfo;
    if(!direct?.charLore && typeof c.getWorldInfoSettings==='function'){
        try{const settings=await c.getWorldInfoSettings();direct=settings?.world_info || settings || direct;}catch{}
    }
    if(direct?.charLore)return direct;
    if (import.meta.url.startsWith('http')) {
        try {
            host ??= import('../../../../world-info.js');
            const m=await host;
            const api=await m.getWorldInfoSettings?.();
            const settings=m.world_info || api?.world_info || direct;
            return {...settings, globalSelect:m.selected_world_info || settings?.globalSelect};
        } catch { /* Сборка без экспортов World Info. Остаётся привязка чата и ручной выбор. */ }
    }
    return direct||{};
}
export function otherBooks(c, wi, main) {
    const md=c.chatMetadata||{}, o=md.hw_play||{};
    const char=c.characters?.[c.characterId];
    const file=String(char?.avatar||'').replace(/\.[^.]+$/,'');
    const linked=Array.isArray(wi?.charLore) && file ? wi.charLore.find(x=>x?.name===file||x?.name===char.avatar)?.extraBooks : [];
    const auto=o.booksAuto===false ? [] : [...names(linked),...names(char?.data?.extensions?.extraBooks),
        ...names(md.extraBooks), ...names(md.STMemoryBooks?.extraBooks),...names(md.stmemorybooks?.extraBooks), ...names(md.memory_books?.extraBooks)];
    if (o.globalBooks && o.booksAuto!==false) auto.push(...names(wi?.globalSelect));
    return uniq([...names(o.books),...names(o.earlier), ...auto]).filter(n=>n!==main && !names(o.excludeBooks).includes(n));
}
export function readChapters(data,book,{main=false,chat='',explicit=false}={}) {
    const rows=[];
    for(const [id,e] of Object.entries(data?.entries||{})) {
        if (!e || e.disable || e.disabled || e.enabled===false || e.disabledBySummaryId) continue;
        const text=String(e.content||'').trim();
        const title=String(e.comment||'').trim() || 'Глава #'+(e.uid??id);
        const match=/\(messages?\s*(\d+)\s*[-–]\s*(\d+)\)/i.exec(title);
        const begin=e.STMB_start ?? /STMB_start\s*:\s*(\d+)/i.exec(text)?.[1] ?? match?.[1];
        const end=e.STMB_end ?? /STMB_end\s*:\s*(\d+)/i.exec(text)?.[1] ?? match?.[2];
        const src=String(e.STMB_chatId||'').trim();
        const marked=!!(e.stmemorybooks || e.STMB_start!=null || end!=null || e.STMB_summary);
        if(main && src && src!==chat) continue;
        if(!main && !explicit && !marked) continue;
        if(e.characterFilter?.names?.length && !explicit && !main)continue;
        const body=text.replace(/<!--[\s\S]*?-->/g,'').replace(/^\s*STMB_(?:start|end|branch|id|chatId)\s*:.*$/gim,'').replace(/\s+/g,' ').trim();
        if(body.length<5) continue;
        rows.push({uid:e.uid??id,title,startMsg:begin!=null&&end!=null&&String(begin).trim()!==''&&String(end).trim()!==''?Number(begin):null,endMsg:Number(end)||0,body,keys:names(e.key),book,src,marked,main,explicit,constant:!!e.constant});
    }
    return rows.sort((a,b)=>a.endMsg-b.endMsg);
}
export function createLibraryCache(ctx,fetchBook,mainName,settings=worldSettings,onMain=null) {
    const cache={entries:[],past:[],sources:[],failures:[],at:0,loading:null};
    const identity=c=>{
        const o=c.chatMetadata?.hw_play||{};
        return JSON.stringify([c.getCurrentChatId?.(),mainName(),c.characterId,o.books,o.earlier,o.excludeBooks,o.booksAuto,o.globalBooks]);
    };
    function current() {
        const c=ctx();
        return cache.md===c.chatMetadata && cache.chat===c.chat && cache.sig===identity(c);
    }
    async function refresh(force=false) {
        const c=ctx(), md=c.chatMetadata, book=mainName(), chatId=String(c.getCurrentChatId?.()||'');
        const sig=identity(c);
        if (!current()) Object.assign(cache,{book,chatId,md,chat:c.chat,sig,at:0,loading:null,entries:[],past:[],sources:[],failures:[]});
        if(!force && Date.now()-cache.at<45000) return cache.entries;
        if(cache.loading && !force) return cache.loading;
        const task=Promise.resolve().then(async()=>{
            const wi=await settings(c);
            if(!current() || cache.loading!==task) return [];
            const sources=otherBooks(c,wi,book), work=book?[book,...sources]:sources.slice();
            const groups=new Map(), failures=[];
            let mainData=null;
            async function worker() {
                while(work.length && current() && cache.loading===task) {
                    const name=work.shift();
                    try {
                        const data=await fetchBook(name);
                        if(name===book)mainData=data;
                        groups.set(name,readChapters(data,name,{main:name===book,chat:chatId,explicit:names(md?.hw_play?.books).includes(name)}));
                    } catch { failures.push(name); }
                }
            }
            await Promise.all(Array.from({length:Math.min(4,work.length)},worker));
            if(!current() || cache.loading!==task) return [];
            const entries=groups.get(book)||[], seen=new Set(entries.map(e=>memoryKey(e.body)));
            const past=sources.flatMap(n=>groups.get(n)||[]).filter(e=>{
                const key=memoryKey(e.body);
                if(seen.has(key)) return false;
                seen.add(key); return true;
            });
            Object.assign(cache,{at:Date.now(),entries,past,sources,failures,postings:null,earlier:names(md?.hw_play?.earlier)});
            void buildSearch(past).then(index=>{if(cache.past===past)cache.postings=index;}).catch(()=>{});
            if(mainData&&onMain)onMain(c,book,mainData);
            return entries;
        }).finally(()=>{ if(cache.loading===task)cache.loading=null; });
        cache.loading=task;
        return task;
    }
    return {cache,refresh,current};
}
export function priorChapters(cache,query,mode='auto',already='',{now,start,snapshot,focusDate}={}) {
    if(mode==='st' || !query) return [];
    const score=sceneScorer(query);
    const history=focusDate!=null||/помни|помню|когда|прежн|был[оаи]? |раньше|тогда|обещ|договор|вспом|тот день|в прошл|откуда|почему|снова|перв[а-яё]* том/i.test(query);
    const rows=[];
    const candidates=focusDate==null?lookup(cache.postings,query,cache.past):cache.past;
    for(const e of [...candidates,...(mode==='search'?cache.entries.filter(x=>x.marked):[])]) {
        if(e.constant && !e.explicit && mode!=='search' && !cache.earlier?.includes(e.book))continue;
        const relevant=score(e.title+' '+e.body+' '+e.keys.join(' '));
        if(!relevant&&focusDate==null)continue;
        const t=chapterDate(e,now,start,snapshot);
        const matchDay=focusDate!=null&&calendarDay(t)===focusDate;
        if((!relevant&&!matchDay) || (!history && mode!=='search' && relevant<4 && !/[?？]/.test(query))) continue;
        const bits=e.body.split(/(?<=[.!?…])\s+/u);
        const best=bits.map((s,i)=>({s,i,rank:score(s)})).sort((a,b)=>b.rank-a.rank || a.i-b.i)[0];
        let s=best.s;
        if(!best.rank && s.length<150 && bits[1])s+=' '+bits[1];
        if(s.length>560)s=s.slice(0,557).replace(/\s+\S*$/u,'').trimEnd()+'…';
        if(already.includes(s)&&!t)continue;
        rows.push({src:'mb',t,id:'read_'+hashArchiveText(e.book+'|'+e.uid),s,who:[],imp:3,
            origin:(e.main?'Книга чата':'Прошлый том')+' · '+e.book.slice(0,55)+' · '+e.title.slice(0,70),
            tags:e.keys.slice(0,8),_score:(matchDay ? 0.2 : 0)+Math.min(.18,(relevant+best.rank)*.023)});
    }
    return rows.sort((a,b)=>b._score-a._score).slice(0,mode==='search'?4:2);
}

// Из готового chat-completion убираем только свою строку при точном повторе World Info.
// Не меняем чужие строки, если модель или другое расширение переформатировало наш блок.
export function dropRepeatedBookLines(messages,plan){
    if(!Array.isArray(messages)||!plan?.chosen?.length)return 0;
    const blocks=[];
    for(const m of messages){
        if(!m || m.role!=='system')continue;
        if(typeof m.content==='string')blocks.push([m,'content']);
        if(Array.isArray(m.content))for(const p of m.content)if(typeof p?.text==='string')blocks.push([p,'text']);
    }
    let count=0;
    for(const r of plan.chosen){
        if(!r.bookText || !r.line || r.bookText.length<12)continue;
        const own=blocks.find(([p,k])=>p[k].includes('[ПАМЯТЬ РАССКАЗЧИКА.') && p[k].includes('\n'+r.line));
        if(!own)continue;
        const [p,k]=own;
        const rest=p[k].replace('\n'+r.line,'');
        if(!rest.includes(r.bookText) && !blocks.some(([o,z])=>o!==p&&o[z].includes(r.bookText)))continue;
        // Глава уже подана SillyTavern. Если у HW есть дата, оставляем только привязку к заголовку.
        p[k]=r.day==null?rest:p[k].replace('\n'+r.line,()=>'\n'+r.prefix.trimEnd());
        count++;
    }
    return count;
}
