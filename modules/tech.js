// Только выбранный маршрут. Ошибки содержат класс сбоя без содержимого запроса, ответа или конфигурации.
function failure(kind,message,status) {
    return Object.assign(new Error(message+(status?' (HTTP '+status+')':'')),{kind,techFailure:true});
}
function explain(e) {
    if(e?.techFailure)return e;
    const mark=[e?.status,e?.response?.status,e?.code,e?.message,e?.error?.message,typeof e==='string'?e:''].join(' ');
    const code=Number(mark.match(/(?:^|[\s:(])([45]\d\d)(?!\d)/)?.[1])||0;
    if(e?.name==='AbortError')return failure('stop','Запрос отменён');
    if([401,403].includes(code)||/unauthorized|forbidden|invalid.api.key/i.test(mark))return failure('auth','Профиль отклонил запрос. Проверь доступ к модели',code);
    if(/insufficient_quota|quota exhausted|credit balance|billing/i.test(mark)||code===402)return failure('quota','У профиля исчерпана квота',code);
    if(/context.{0,30}(?:limit|length|window|exceed|large|full)|too many tokens|prompt.{0,16}too long|maximum.{0,12}tokens|max_tokens.{0,32}(?:too|less|must|limit)|контекст.{0,20}(?:превыш|длин)|превышен.{0,16}контекст/i.test(mark)||code===413)
        return failure('limit','Запрос не помещается в контекст модели. Проверь лимиты профиля',code);
    if(code===404||/profile.{0,22}(?:missing|not found|does not exist)|unknown (?:model|profile)/i.test(mark))
        return failure('profile','Профиль или модель не найдены. Обнови список и выбери профиль',code);
    if(code===429||/rate.limit|too many requests/i.test(mark))return failure('rate','Слишком много запросов. Повтори учёт позже',code);
    if(code===408||code>=500||/timeout|timed out|network|failed to fetch|fetch failed|overloaded|econnreset|socket hang up|connection reset/i.test(mark))
        return failure('transient','Временный сбой соединения или сервера',code);
    if(/temperature/i.test(mark)&&/unsupported|not support|invalid|only/i.test(mark))
        return failure('temperature','Модель не приняла значение температуры',code);
    return failure('other','Ошибка запроса. Проверь подключение и модель в профиле',code);
}
function contentOf(value,depth=0) {
    if(depth>9 || value==null)return '';
    if(typeof value==='string')return value;
    if(Array.isArray(value))return value.filter(x=>!/reasoning|thinking|redacted/i.test(x?.type||'')&&!x?.thought)
        .map(x=>contentOf(x,depth+1)).join('');
    if(typeof value!=='object')return '';
    if(value.error||Number(value.status)>=400||value.ok===false||value.success===false){
        const err=value.error===true?value.message:value.error;
        throw explain({status:value.status||err?.status||err?.code,message:err?.message||err||value.message});
    }
    const choice=value.choices?.[0];
    if(['length','max_tokens'].includes(value.finish_reason||value.stop_reason||choice?.finish_reason))
        throw failure('truncated','Ответ оборвался на лимите вывода. Увеличь лимит ответа технической модели');
    const calls=choice?.message?.tool_calls??value.tool_calls;
    if(calls?.length>1)throw failure('json','В ответе несколько вызовов функций. Нужен один завершённый ход');
    const args=calls?.[0]?.function?.arguments??choice?.message?.function_call?.arguments??value.function_call?.arguments??
        (value.type==='function_call'?value.arguments:null);
    const structured=choice?.message?.parsed??value.parsed??args;
    if(structured!=null)return typeof structured==='string'?structured:JSON.stringify(structured);
    if(value.type==='reasoning'||value.type==='thinking'||value.thought===true)return '';
    if(Object.hasOwn(value,'set')||Object.hasOwn(value,'create')||Object.hasOwn(value,'patch')||Object.hasOwn(value,'hw_patch')||
        typeof value.log==='string'||typeof value.time==='string' && /^\d{1,4}-\d/.test(value.time)||
        Array.isArray(value.moves)||Array.isArray(value.ledger)||Array.isArray(value.present)||Array.isArray(value.insights)||Array.isArray(value.grimoire_add)||
        ['timers','npc_knows','fx','cells','quests','log_who','log_tags'].some(k=>value[k]&&typeof value[k]==='object')||
        typeof value.loc==='string'||typeof value.log==='object'&&value.log?.text)return JSON.stringify(value);
    for(const v of [value.content,choice?.message,choice?.text,choice?.delta?.content,value.output_text,value.text?.value,value.text,value.message?.content,
        value.data,value.output,value.candidates?.[0]?.content?.parts,value.parts,value.result,value.response,value.patch,value.updates,value.changes,value.payload,value.json]){
        const out=contentOf(v,depth+1);
        if(out.trim())return out;
    }
    return '';
}
export function readTechResponse(response) {
    const out=contentOf(response).trim();
    if(!out || !out.replace(/<think>[\s\S]*?<\/think>/gi,'').trim())
        throw failure('empty','Профиль вернул пустой ответ. Проверь лимит вывода и режим рассуждений');
    if(/^\s*\{/.test(out)){
        let obj;
        try{obj=JSON.parse(out);}catch{}
        if(obj?.error)throw explain(obj.error===true?obj:obj.error);
        if(obj?.choices||obj?.candidates)return readTechResponse(obj);
    }
    return out;
}
function aborted(){return failure('stop','Запрос отменён');}
function guarded(action,signal) {
    return new Promise((resolve,reject)=>{
        const onAbort=()=>reject(aborted());
        if(signal.aborted)return onAbort();
        signal.addEventListener('abort',onAbort,{once:true});
        Promise.resolve().then(()=>{if(signal.aborted)throw aborted();return action();})
            .then(resolve,reject).finally(()=>signal.removeEventListener('abort',onAbort));
    });
}
export async function requestTech(c,{id,messages,limit,temperature,controller,parse,valid,compact,fallback,prepare,measure,probe=false,timeoutMs=120000}) {
    const {signal}=controller;
    const service=c.ConnectionManagerRequestService;
    const profiles=c.extensionSettings?.connectionManager?.profiles;
    const route=id?'Технический профиль':'Основная модель';
    let timedOut=false;
    const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
    let extract=true, alternate=false;
    const check=()=>{if(signal.aborted||!valid())throw aborted();};
    try {
        if(id&&typeof service?.sendRequest!=='function')throw failure('missing','Сервис профилей SillyTavern недоступен. Проверь Connection Manager');
        if(id && Array.isArray(profiles) && !profiles.some(p=>String(p?.id)===String(id)))
            throw failure('missing','Сохранённый профиль отсутствует. Обнови список и выбери профиль');
        for(let attempt=0;attempt<2;attempt++){
            check();
            let note;
            try{
                if(prepare){
                    const fitted=prepare({messages,limit,attempt,alternate});
                    messages=fitted.messages;limit=fitted.limit;
                    if(fitted.route==='краткие строки'){alternate=true;extract=false;}
                }
                const input=messages.map(m=>({...m}));
                const r=await guarded(()=>{check();note=measure?.(input,attempt);return id
                    ?service.sendRequest(id,input,limit,{stream:false,extractData:extract,includePreset:false,includeInstruct:false,signal},temperature==null?{}:{temperature})
                    :c.generateRaw({prompt:input,responseLength:limit,signal});},signal);
                check();
                let response=r;
                if(typeof Response!=='undefined' && r instanceof Response){
                    if(!r.ok){
                        let problem;
                        try{problem=await guarded(()=>r.json(),signal);}catch{}
                        throw explain({status:r.status,message:problem?.error?.message||problem?.message});
                    }
                    response=await guarded(()=>r.text(),signal);
                    try{
                        const obj=JSON.parse(response);
                        if(obj && typeof obj==='object' && ('content' in obj||'choices' in obj||'candidates' in obj||'data' in obj||'output' in obj||'error' in obj))response=obj;
                    }catch{}
                    check();
                }
                note?.('ответ',null,response?.usage||response?.data?.usage||response?.usageMetadata);
                const text=readTechResponse(response);
                note?.('ответ',text);
                if(!parse)return text;
                try{const parsed=parse(text);note?.('готово');return parsed;}
                catch(err){
                    const reason=err?.turnIssue||'не удалось разобрать изменения';
                    throw failure('json',(alternate?'Резервный учёт (строки/JSON) — ':'JSON учёта — ')+reason+' (ответ '+text.length+' симв.). Изменения не применены.');
                }
            }catch(err){
                const e=explain(err);
                note?.(e.kind);
                check();
                if(attempt || probe || alternate && ['limit','json','truncated'].includes(e.kind))throw e;
                if(e.kind==='limit'&&compact){
                    messages=compact();
                    limit=Math.min(limit,2048);
                }else if((e.kind==='json'||e.kind==='truncated')&&fallback){
                    messages=fallback();
                    alternate=true;
                    extract=false;
                    temperature=0.1;
                }else if((e.kind==='json'||e.kind==='truncated')&&compact){
                    messages=compact();
                    extract=false;
                    messages=messages.map(m=>m.role==='user'?{...m,content:m.content+'\nТолько короткий JSON без Markdown, анализа и вступления. Пропускай пустые блоки. set — объект по именам, create — массив. Обязательно дай log и время. Закрой все скобки.'}:m);
                }else if(e.kind==='json'){
                    messages=messages.map(m=>m.role==='user'?{...m,content:m.content+'\nВерни один JSON-объект без Markdown и пояснений.'}:m);
                }else if(e.kind==='temperature'&&id)temperature=null;
                else if(['empty','transient','rate'].includes(e.kind)){
                    if(e.kind==='empty')extract=false;
                    if(compact&&messages.reduce((n,m)=>n+m.content.length,0)>42000)messages=compact();
                    await guarded(()=>new Promise(r=>setTimeout(r,e.kind==='rate'?2300:e.kind==='empty'?350:900)),signal);
                }else throw e;
            }
        }
    }catch(err){
        if(timedOut)throw failure('timeout',route+' — истекло время ожидания. Повтори учёт после проверки соединения');
        const e=explain(err);
        if(e.kind==='stop')throw e;
        throw failure(e.kind,route+' — '+e.message);
    }finally{clearTimeout(timer);}
}
