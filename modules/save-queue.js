// Independent, serialized writes per physical SillyTavern file. In particular a
// new chat array or metadata object after a reload is NOT a different file.
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export const SAVE_RECEIPT='hw_save_receipt';

const grouped=ctx=>typeof ctx.groupId==='number'||typeof ctx.groupId==='string'&&ctx.groupId!=='';
function owner(ctx){
    const id=ctx?.getCurrentChatId?.();
    if(!['string','number'].includes(typeof id)||!String(id).trim())return null;
    // The group endpoint addresses its file by chat id alone, not by group id.
    if(grouped(ctx))return {id,key:JSON.stringify(['group',String(id)]),group:true};
    const card=ctx.characters?.[ctx.characterId];
    // Fail closed on a partially switched character. A filename by itself is
    // ambiguous: two characters can each have a file named e.g. 'Volume 2'.
    if(!card?.avatar||card.chat!=null&&card.chat!==''&&String(card.chat)!==String(id))return null;
    return {id,key:JSON.stringify(['char',String(card.avatar),String(id)]),group:false};
}
function current(batch,getCtx){
    try{
        const ctx=getCtx();
        const matches=c=>c&&c.chatMetadata===batch.md&&c.chat===batch.chat&&owner(c)?.key===batch.key;
        if(!matches(ctx))return null;
        const st=globalThis.SillyTavern;
        return typeof st?.getContext!=='function'||matches(st.getContext())?ctx:null;
    }catch{return null;}
}

function isRequested(valid){
    try{return !valid||!!valid();}
    catch{return false;}
}
const live=(batch,r)=>current(batch,r.getCtx)&&isRequested(r.valid);
const requester=batch=>batch.requests.find(r=>r.included&&live(batch,r));

function readTarget(ctx,id){
    if(typeof ctx.getRequestHeaders!=='function'||typeof globalThis.fetch!=='function'||!['string','number'].includes(typeof id)||!String(id).trim())return null;
    if(grouped(ctx)){
        return {url:'/api/chats/group/get',body:{id}};
    }
    const card=ctx.characters?.[ctx.characterId];
    if(!card?.avatar||!card.chat||String(card.chat)!==String(id))return null;
    return {url:'/api/chats/get',body:{ch_name:card.name||'',file_name:card.chat,avatar_url:card.avatar}};
}

// Native ST returns undefined on both success and skipped writes. A successful response for
// another chat on the same endpoint means nothing. Read only the header of this exact chat
// and require the fresh marker that was included with this batch, not an earlier revision.
async function readHeader(response,signal){
    if(!response?.ok)return null;
    if(!response.body?.getReader){
        const body=await response.json();
        return Array.isArray(body)?body[0]:null;
    }
    const reader=response.body.getReader(),decoder=new TextDecoder();
    const parts=[];
    let array=false,started=false,depth=0,quoted=false,escaped=false,bytes=0;
    try{
        while(!signal?.aborted){
            const {done,value}=await reader.read();
            if(done)return null;
            bytes+=value.byteLength;
            if(bytes>32*1024*1024)return null; // absurd/unreadable header, not proof of persistence
            const text=decoder.decode(value,{stream:true});
            let start=0;
            for(let i=0;i<text.length;i++){
                const char=text[i];
                if(!array){
                    if(/\s/.test(char))continue;
                    if(char!=='[')return null;
                    array=true;
                    continue;
                }
                if(!started){
                    if(/\s/.test(char))continue;
                    if(char!=='{')return null;
                    start=i;started=true;depth=1;
                    continue;
                }
                if(quoted){
                    if(escaped){escaped=false;continue;}
                    if(char==='\\'){escaped=true;continue;}
                    if(char==='"')quoted=false;
                    continue;
                }
                if(char==='"'){quoted=true;continue;}
                if(char==='{')depth++;
                if(char==='}'&&--depth===0){
                    parts.push(text.slice(start,i+1));
                    return JSON.parse(parts.join(''));
                }
            }
            if(started)parts.push(text.slice(start));
        }
        return null;
    }finally{
        void reader.cancel().catch(()=>{});
    }
}
const expired=Symbol('expired');
async function withDeadline(operation,ms){
    let timer;
    try{
        return await Promise.race([operation,new Promise(resolve=>{timer=setTimeout(()=>resolve(expired),ms);})]);
    }finally{clearTimeout(timer);}
}
async function persisted(ctx,target,receipt,ms){
    const controller=new AbortController();
    try{
        const read=(async()=>{
            const response=await fetch(target.url,{method:'POST',headers:ctx.getRequestHeaders(),
                body:JSON.stringify(target.body),signal:controller.signal,cache:'no-store',credentials:'same-origin',redirect:'error'});
            const head=await readHeader(response,controller.signal);
            return head?.chat_metadata?.[SAVE_RECEIPT]===receipt;
        })();
        // Abort real network I/O; also bound a noncompliant custom fetch/reader.
        return (await withDeadline(read,ms))===true;
    }catch{return false;}
    finally{controller.abort();}
}
function marker(){
    if(typeof globalThis.crypto?.randomUUID==='function')return crypto.randomUUID();
    if(typeof globalThis.crypto?.getRandomValues==='function')
        return [...crypto.getRandomValues(new Uint32Array(4))].map(x=>x.toString(36)).join('-');
    return '';
}

export function saveHint(status){
    if(status===413)return 'HTTP 413. Запрос слишком большой. Скачай копию JSONL и упакуй снимки в «Докторе карточек».';
    if([409,412].includes(status))return 'HTTP '+status+'. Возможен конфликт версий чата. Скачай копию до перезагрузки. Не перезаписывай чат принудительно.';
    if([401,403].includes(status))return 'HTTP '+status+'. Проверь вход в облачный сервис. Сперва сохрани копию JSONL.';
    return status?'HTTP '+status+'. Проверь сервер. Скачай копию до перезагрузки.':
        'Сервер не подтвердил запись именно этого чата. Сохрани копию JSONL до перезагрузки и повтори сохранение.';
}
const unknownWrite='Предыдущая запись этого чата ещё не завершилась. Новая запись не отправлена. Сохрани копию JSONL; повтори после восстановления соединения.';
const writeTimedOut='Время ожидания SillyTavern истекло. Неизвестно, записал ли сервер изменения. Сохрани копию JSONL; повторная запись этого файла недоступна, пока предыдущая не завершится.';
const unknownOwner='Не удалось однозначно определить файл открытого чата. Запись не отправлена. Сохрани копию JSONL.';

// Exported factory lets the tests exercise the production scheduler with short deadlines.
export function createSaveQueue({nativeMs=45000,readMs=12000,gapMs=500,debounceMs=600}={}){
    const lanes=new Map(),lastFailures=new WeakMap();
    const lastWriteHint=c=>{
        const row=lastFailures.get(c?.chat);
        try{return row&&row.md===c.chatMetadata&&row.key===owner(c)?.key?row.text:'';}catch{return '';}
    };
    const failHint=(ctx,text,key)=>lastFailures.set(ctx.chat,{md:ctx.chatMetadata,key,text});
    const retire=lane=>{
        if(!lane.running&&!lane.native&&!lane.pending&&!lane.timer&&lanes.get(lane.key)===lane)
            lanes.delete(lane.key);
    };
    async function flush(lane,batch){
        // A guard may become valid again while the write is in flight. It
        // cannot claim a receipt for work it did not authorize at dispatch.
        for(const r of batch.requests)r.included=!!live(batch,r);
        const req=requester(batch),ctx=req&&current(batch,req.getCtx);
        if(!ctx)return false;
        if(lane.native){failHint(ctx,unknownWrite,batch.key);return false;}
        const full=batch.requests.some(r=>r.full&&r.included);
        const fn=full?ctx.saveChat:(ctx.saveMetadata||ctx.saveChat);
        const target=readTarget(ctx,batch.id),receipt=target?marker():'';
        const had=Object.hasOwn(batch.md,SAVE_RECEIPT),previous=batch.md[SAVE_RECEIPT];
        let confirmed=false;
        try{
            if(typeof fn!=='function')throw Error('В текущем контексте нет функции сохранения');
            if(receipt)batch.md[SAVE_RECEIPT]=receipt;
            // Do not defer invocation to another task: the host's save function
            // can read its global active chat before returning a native Promise.
            // Keep the fence even when our UI stops waiting for that Promise.
            const ticket={};
            lane.native=ticket;
            let native;
            try{native=Promise.resolve(fn.call(ctx));}
            catch(err){lane.native=null;throw err;}
            const release=()=>{if(lane.native===ticket)lane.native=null;retire(lane);};
            native.then(release,release);
            const reply=await withDeadline(native,nativeMs);
            if(reply===expired){failHint(ctx,writeTimedOut,batch.key);return false;}
            const status=Number(reply?.status)||0;
            if(reply===false||reply?.ok===false||reply?.success===false||reply?.error||status>=400)
                throw Object.assign(Error('SillyTavern отклонил сохранение'),{status});
            if(!requester(batch))return false;
            let proof=reply===true||reply?.ok===true||reply?.success===true||status>=200&&status<300;
            if(!proof&&receipt)proof=await persisted(ctx,target,receipt,readMs);
            if(!requester(batch))return false;
            confirmed=proof;
            if(confirmed)lastFailures.delete(ctx.chat);
            else failHint(ctx,saveHint(0),batch.key);
            return confirmed;
        }catch(e){
            const status=Number(e?.status||e?.response?.status)||0;
            failHint(ctx,saveHint(status),batch.key);
            return false;
        }finally{
            if(!confirmed&&receipt&&batch.md[SAVE_RECEIPT]===receipt){
                if(had)batch.md[SAVE_RECEIPT]=previous;
                else delete batch.md[SAVE_RECEIPT];
            }
        }
    }
    function finish(batch,ok){
        let warn=false,ctx;
        for(const r of batch.requests){
            const mine=current(batch,r.getCtx);
            const valid=r.included&&!!mine&&isRequested(r.valid);
            r.resolve(!!ok&&valid);
            if(valid&&!ok){ctx=mine;warn=true;}
        }
        if(warn){
            const message='HW Engine не подтвердил сохранение. '+lastWriteHint(ctx);
            console.warn(message);
            try{globalThis.toastr?.warning?.(message);}catch{}
        }
    }
    async function pump(lane){
        if(lane.running)return;
        lane.running=true;
        try{
            while(lane.pending){
                const gap=Math.min(gapMs,gapMs-(Date.now()-lane.lastWrite));
                if(gap>0)await sleep(gap);
                const batch=lane.pending;lane.pending=null;
                if(!batch)break;
                let ok=false;
                try{ok=await flush(lane,batch);}catch(e){console.error('[HW] Очередь сохранения',e);}
                lane.lastWrite=Date.now();
                finish(batch,ok);
            }
        }finally{
            lane.running=false;
            // Preserve a small gap between successive calls even when the last
            // batch was empty at the time the native save finished.
            if(!lane.native&&!lane.pending&&gapMs>0){
                lane.cleanup=true;lane.timer=setTimeout(()=>{lane.timer=null;lane.cleanup=false;retire(lane);},gapMs);
            }else retire(lane);
        }
    }
    function enqueue(getCtx,full,immediate,valid){
        let ctx,ref;
        try{ctx=getCtx();ref=owner(ctx);}catch{return Promise.resolve(false);}
        if(!ctx?.chatMetadata||!Array.isArray(ctx.chat))return Promise.resolve(false);
        if(!ref){failHint(ctx,unknownOwner,undefined);return Promise.resolve(false);}
        if(!current({key:ref.key,md:ctx.chatMetadata,chat:ctx.chat},getCtx))return Promise.resolve(false);
        let lane=lanes.get(ref.key);
        if(!lane){lane={key:ref.key,running:false,timer:null,pending:null,lastWrite:0,native:null};lanes.set(ref.key,lane);}
        let batch=lane.pending;
        if(!batch||batch.md!==ctx.chatMetadata||batch.chat!==ctx.chat){
            // Opening a fresh object for this same file cancels any not-yet-started
            // predecessor. The native in-flight predecessor remains fenced.
            if(batch)for(const r of batch.requests)r.resolve(false);
            batch=lane.pending={...ref,chat:ctx.chat,md:ctx.chatMetadata,requests:[]};
        }
        const promise=new Promise(resolve=>batch.requests.push({resolve,valid,getCtx,full}));
        if(!lane.running){
            if(immediate||lane.cleanup){clearTimeout(lane.timer);lane.timer=null;lane.cleanup=false;}
            if(immediate)void pump(lane);
            else if(!lane.timer)lane.timer=setTimeout(()=>{lane.timer=null;void pump(lane);},debounceMs);
        }
        return promise;
    }
    return {scheduleSaveChat:(getCtx,immediate=false,valid)=>enqueue(getCtx,true,immediate,valid),
        scheduleSaveMetadata:(getCtx,immediate=false,valid)=>enqueue(getCtx,false,immediate,valid),lastWriteHint};
}
export const {scheduleSaveChat,scheduleSaveMetadata,lastWriteHint}=createSaveQueue();
