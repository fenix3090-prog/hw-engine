// Последовательные записи с объединением только для одного и того же открытого чата.
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
let timer=null, running=false, lastWrite=0;
const queue=[];

function current(batch) {
    const ctx=batch.getCtx();
    return ctx && ctx.chatMetadata===batch.md && ctx.chat===batch.chat &&
        ctx.getCurrentChatId?.()===batch.id ? ctx : null;
}

function requested(batch){
    return batch.guards.some(valid=>!valid||valid());
}
// ST может показать предупреждение и завершить saveChat без исключения.
// Смотрим только HTTP-статус собственного сервера в интервале записи. Никакого перехвата fetch.
export function saveStatus(entries,origin,from){
    let code;
    for(const entry of entries){
        if(entry.startTime<from||!entry.responseStatus)continue;
        try{
            const u=new URL(entry.name);
            if(u.origin===origin&&/\/api\/(?:chats\/save|chats\/group\/save|groups\/savechat)\/?$/.test(u.pathname))code=entry.responseStatus;
        }catch{}
    }
    return code;
}
function watchStatus(){
    let observer,code;
    const origin=globalThis.location?.origin;
    if(!origin||typeof PerformanceObserver==='undefined')return ()=>undefined;
    const from=performance.now();
    const read=items=>{code=saveStatus(items,origin,from)??code;};
    try{
        observer=new PerformanceObserver(list=>read(list.getEntries()));
        observer.observe({entryTypes:['resource']});
    }catch{return ()=>undefined;}
    return ()=>{
        read(observer.takeRecords());
        observer.disconnect();
        return code;
    };
}
export function saveHint(status){
    if(status===413)return 'HTTP 413. Запрос слишком большой. Скачай копию JSONL и упакуй снимки в «Докторе карточек».';
    if([409,412].includes(status))return 'HTTP '+status+'. Возможен конфликт версий чата. Скачай копию до перезагрузки. Не перезаписывай чат принудительно.';
    if([401,403].includes(status))return 'HTTP '+status+'. Проверь вход в облачный сервис. Сперва сохрани копию JSONL.';
    return status?'HTTP '+status+'. Проверь сервер. Скачай копию до перезагрузки.':'';
}
const lastFailures=new WeakMap();
export const lastWriteHint=c=>lastFailures.get(c?.chat)||'';
async function flush(batch) {
    for (let attempt=0;attempt<2;attempt++) {
        const ctx=current(batch);
        if (!ctx||!requested(batch)) return false;
        const fn=batch.full ? ctx.saveChat : (ctx.saveMetadata || ctx.saveChat);
        try {
            if (typeof fn!=='function') throw new Error('В текущем контексте нет функции сохранения');
            const finish=watchStatus();
            let reply,status;
            try{reply=await fn.call(ctx);}finally{status=finish();}
            status=Number(reply?.status)||status;
            if(reply===false||reply?.ok===false||reply?.success===false||reply?.error||status>=400)
                throw Object.assign(new Error('SillyTavern отклонил сохранение'),{status});
            if(ctx.chat)lastFailures.delete(ctx.chat);
            return !!current(batch);
        } catch (e) {
            console.warn('[HW] Ошибка сохранения',e);
            const status=Number(e?.status||e?.response?.status);
            if(ctx.chat)lastFailures.set(ctx.chat,saveHint(status));
            if(status>=400&&status<500)return false;
            if (!attempt) await sleep(700);
        }
    }
    return false;
}
async function pump() {
    if (running) return;
    running=true;
    try {
        while (queue.length) {
            const gap=500-(Date.now()-lastWrite);
            if (gap>0) await sleep(gap);
            const batch=queue.shift();
            let ok=false;
            try { ok=await flush(batch); }
            catch (e) { console.error('[HW] Очередь сохранения',e); }
            lastWrite=Date.now();
            for (const resolve of batch.resolvers) resolve(ok);
            if (!ok && current(batch) && requested(batch)) {
                const message='HW Engine не подтвердил сохранение. '+(lastWriteHint(current(batch))||'Проверьте открытый чат и соединение.');
                console.warn(message);
                globalThis.toastr?.warning?.(message);
            }
        }
    } finally { running=false; }
}
function enqueue(getCtx,full,immediate,guard) {
    const ctx=getCtx();
    if (!ctx) return Promise.resolve(false);
    const id=ctx.getCurrentChatId?.();
    let batch=queue.at(-1);
    if (!batch || batch.md!==ctx.chatMetadata || batch.chat!==ctx.chat || batch.id!==id) {
        batch={md:ctx.chatMetadata,chat:ctx.chat,id,getCtx,full,resolvers:[],guards:[]};
        queue.push(batch);
    }
    batch.full ||= full;
    batch.guards.push(guard);
    const promise=new Promise(resolve=>batch.resolvers.push(resolve));
    if (immediate) { clearTimeout(timer); timer=null; void pump(); }
    else if (!running && !timer) timer=setTimeout(()=>{timer=null;void pump();},600);
    return promise;
}
export const scheduleSaveChat=(getCtx,immediate=false,guard)=>enqueue(getCtx,true,immediate,guard);
export const scheduleSaveMetadata=(getCtx,immediate=false)=>enqueue(getCtx,false,immediate);
