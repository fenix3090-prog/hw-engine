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
async function flush(batch) {
    for (let attempt=0;attempt<2;attempt++) {
        const ctx=current(batch);
        if (!ctx||!requested(batch)) return false;
        const fn=batch.full ? ctx.saveChat : (ctx.saveMetadata || ctx.saveChat);
        try {
            if (typeof fn!=='function') throw new Error('В текущем контексте нет функции сохранения');
            const reply=await fn.call(ctx);
            if(reply===false||reply?.ok===false||reply?.success===false||reply?.error||Number(reply?.status)>=400)
                throw new Error('SillyTavern отклонил сохранение');
            return !!current(batch);
        } catch (e) {
            console.warn('[HW] Ошибка сохранения',e);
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
                const message='HW Engine не подтвердил сохранение. Проверьте открытый чат и соединение.';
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
