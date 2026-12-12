// Разбор ответа учёта. Нельзя достраивать конец незавершённого хода или извлекать из него отдельное вложенное изменение.
const object=v=>!!v && typeof v==='object' && !Array.isArray(v);
const keys=new Set('time loc present mood set create delete timers fx cells map grimoire_add npc_knows log log_who log_imp log_tags log_pin insights weather eco factions quests rumors lore_add zone room floor simulation'.split(' '));
const wrapper=['patch','hw_patch','changes','update','updates','delta','payload','result','data','output','response','arguments','content','text','json'];
const limit=384000;
function invalid(reason) {
    throw Object.assign(new Error(reason),{turnIssue:reason});
}
function label(v) {
    if(typeof v!=='string'||!v.trim())invalid('пустое имя карточки или поля');
    return v.trim();
}
function mergeFields(out,n,attrs) {
    const name=label(n);
    if(!object(attrs))invalid('в set нужны поля карточки');
    const old=Object.hasOwn(out,name)?out[name]:{};
    for(const k of Object.keys(attrs)){
        if(!k.trim()||Object.hasOwn(old,k)&&JSON.stringify(old[k])!==JSON.stringify(attrs[k]))invalid('в set противоречат друг другу два изменения');
    }
    Object.defineProperty(out,name,{value:{...old,...attrs},enumerable:true,configurable:true,writable:true});
}
function normalizeSet(value) {
    const result={};
    if(object(value)&&typeof (value.name??value.entity)==='string'&&(value.attribute||value.field||value.attributes||value.attrs))value=[value];
    if(Array.isArray(value)){
        for(const row of value){
            if(!object(row))invalid('неверная строка set');
            const name=row.name??row.entity??row.card;
            if(name==null){
                for(const [k,v] of Object.entries(row))mergeFields(result,k,v);
            }else if((row.field||row.attribute)&&Object.hasOwn(row,'value')){
                mergeFields(result,name,{[label(row.field||row.attribute)]:row.value});
            }else mergeFields(result,name,row.attributes??row.attrs??row.fields??row.changes??row.set);
        }
    }else if(object(value)){
        for(const [name,v] of Object.entries(value)){
            const fields=object(v)&&Object.keys(v).length===1?(v.attributes??v.attrs??v.fields??v):v;
            mergeFields(result,name,fields);
        }
    }else invalid('set должен содержать изменения по именам карточек');
    return result;
}
function normalizeCreate(value) {
    if(object(value)){
        if(typeof value.name==='string')value=[value];
        else value=Object.entries(value).map(([name,v])=>{
            if(!object(v)||v.name&&v.name!==name)invalid('неверное имя в create');
            return v.attributes||v.attrs||v.group||v.template||v.fields?{...v,name}:{name,attributes:v};
        });
    }
    if(!Array.isArray(value))invalid('в create нужен список карточек');
    return value.map(row=>{
        if(!object(row))invalid('неверная строка create');
        const name=label(row.name);
        let attrs=row.attributes??row.attrs??row.fields??{};
        if(Array.isArray(attrs)){
            const entries=attrs.map(x=>[label(x?.name??x?.field),x?.value]);
            if(entries.some(([,v])=>v===undefined)||new Set(entries.map(([n])=>n)).size!==entries.length)invalid('неверные поля create');
            attrs=Object.fromEntries(entries);
        }
        if(!object(attrs))invalid('в create нужны поля карточки');
        return {...row,name,attributes:attrs};
    });
}
function normalize(obj,depth=0){
    if(depth>6)invalid('слишком много вложенных ответов');
    if(typeof obj==='string')return parseTurnResponse(obj,depth+1);
    if(Array.isArray(obj)&&obj.length===1)return normalize(obj[0],depth+1);
    if(!object(obj)||obj.error||obj.ok===false||obj.success===false)invalid('вместо изменений пришёл служебный ответ');
    const list=Object.keys(obj);
    if(!list.some(k=>keys.has(k))){
        for(const k of wrapper)if(obj[k]!=null)return normalize(obj[k],depth+1);
        invalid('в ответе нет изменений хода');
    }
    const p={...obj};
    if(p.set!=null)p.set=normalizeSet(p.set);
    if(p.create!=null)p.create=normalizeCreate(p.create);
    if(p.log!=null&&typeof p.log!=='string')invalid('в log ожидается текст');
    for(const k of ['present','delete','log_who','log_tags']){
        if(p[k]!=null&&(!Array.isArray(p[k])||p[k].some(x=>typeof x!=='string')))invalid('неверный список '+k);
    }
    for(const k of ['grimoire_add','npc_knows','insights','fx']){
        if(object(p[k]))p[k]=Object.keys(p[k]).length?[p[k]]:[];
        if(p[k]!=null&&(!Array.isArray(p[k])||p[k].some(x=>!object(x))))invalid('неверный список '+k);
    }
    if(p.time!=null&&typeof p.time!=='string'||p.loc!=null&&typeof p.loc!=='string')invalid('неверный формат времени или места');
    if(!Object.entries(p).some(([k,v])=>keys.has(k)&&v!=null&&(typeof v!=='object'?String(v).trim():Object.keys(v).length||k==='present')))
        invalid('ответ не содержит данных хода');
    return p;
}

// Узкий набор исправлений без исполнения текста. Внутри строк запятые, скобки и разметка сохраняются.
function decodeOne(src,start) {
    let i=start, steps=0;
    const skip=()=>{
        while(i<src.length){
            if(/\s/.test(src[i])){i++;continue;}
            if(src.startsWith('//',i)){const end=src.indexOf('\n',i+2);i=end<0?src.length:end+1;continue;}
            if(src.startsWith('/*',i)){const end=src.indexOf('*/',i+2);if(end<0)invalid('оборван комментарий');i=end+2;continue;}
            break;
        }
    };
    const quote=c=>c==='"'||c==="'"||c==='“';
    function string(key){
        const open=src[i++], close=open==='“'?'”':open;
        let result='';
        while(i<src.length){
            let ch=src[i++];
            if(ch===close){
                let j=i;
                while(j<src.length&&/\s/.test(src[j]))j++;
                if(key || j===src.length || ',]}'.includes(src[j])||src.startsWith('//',j)||src.startsWith('/*',j)||
                    (quote(src[j]) && src.slice(i,j).includes('\n'))|| (open==='“' && src[j]===':'))return result;
            }
            if(ch==='\\'){
                const next=src[i++];
                if(next==='u' && /^[a-f0-9]{4}$/i.test(src.slice(i,i+4))){
                    ch=String.fromCharCode(parseInt(src.slice(i,i+4),16));i+=4;
                }else if(next===open||next===close||next==='/'||next==='\\'||next==='"')ch=next;
                else ch=({r:'\r',t:'\t',n:'\n',f:'\f',b:'\b'})[next]??'\\'+next;
            }
            result+=ch;
        }
        invalid('ответ оборвался внутри строки');
    }
    function word(){
        const pos=i;
        while(i<src.length&&/[\p{L}\d_.$+-]/u.test(src[i]))i++;
        if(i===pos)invalid('ошибка JSON на позиции '+(i+1));
        return src.slice(pos,i);
    }
    function read(depth){
        if(depth>60||++steps>50000)invalid('ответ слишком сложный');
        skip();
        const ch=src[i];
        if(quote(ch))return string(false);
        if(ch!=='['&&ch!=='{'){
            if(ch==null)invalid('ответ оборвался до конца JSON');
            const w=word();
            if(/^(?:true|false|null|none)$/i.test(w))return /^true$/i.test(w)?true:/^false$/i.test(w)?false:null;
            if(/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(w)&&Number.isFinite(Number(w)))return Number(w);
            invalid('ошибка JSON на позиции '+i);
        }
        const arr=ch==='[', close=arr?']':'}', out=arr?[]:{};
        i++;skip();
        while(src[i]!==close){
            if(i>=src.length)invalid('ответ оборвался до конца JSON');
            if(arr)out.push(read(depth+1));
            else{
                const key=quote(src[i])?string(true):word();
                if(Object.hasOwn(out,key))invalid('два одинаковых ключа JSON');
                skip();if(src[i++]!==':')invalid('пропущено двоеточие на позиции '+i);
                Object.defineProperty(out,key,{enumerable:true,configurable:true,writable:true,value:read(depth+1)});
            }
            const pos=i;skip();
            if(src[i]===','){i++;skip();}
            else if(src[i]!==close){
                if(i>=src.length)invalid('ответ оборвался до конца JSON');
                if(!(arr&&src[i]==='{'||!arr&&quote(src[i])&&(i>pos||/[}\]]/.test(src[pos-1]))))
                    invalid('нарушена структура JSON на позиции '+(i+1));
            }
        }
        i++;
        return out;
    }
    const value=read(0);
    return {value,end:i};
}
export function parseTurnResponse(raw,depth=0){
    if(depth>6)invalid('слишком много вложенных ответов');
    if(typeof raw!=='string')return normalize(raw,depth);
    if(raw.length>limit)invalid('слишком длинный ответ');
    let body=raw.trim();
    // Корректные JSON-строки пропускаем без правки и без замены текста внутри полей.
    let parsed;
    try{parsed=JSON.parse(body);}catch{}
    if(parsed!==undefined)return normalize(parsed,depth);
    body=body.replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi,'').trim();
    if(/^<(?:think|thinking|reasoning)>/i.test(body))invalid('ответ содержит только рассуждение');
    const blocks=[...body.matchAll(/```[ \t]*(?:json|jsonc)?\s*([\s\S]*?)```/gi)].map(m=>m[1]).filter(x=>/[{[]/.test(x));
    const sources=blocks.length?blocks:[body];
    let best=null,last;
    for(const source of sources.slice(0,8)){
        let at=source.search(/[{\[]/), count=0;
        if(at>=0&&source[at]==='['&&/^\[[\p{L} ]+\]\s*\{/u.test(source.slice(at)))at=source.indexOf('{',at);
        while(at>=0 && count++<8){
            let val;
            try{val=decodeOne(source,at);}catch(e){if(best)throw e;last=e;break;}
            let candidate;
            try{candidate=normalize(val.value,depth);}catch(e){last=e;}
            if(candidate){
                if(best&&JSON.stringify(candidate)!==JSON.stringify(best))invalid('получено несколько разных вариантов хода');
                best=candidate;
            }
            const more=source.slice(val.end).search(/[{\[]/);
            at=more===-1?-1:val.end+more;
        }
    }
    if(best)return best;
    if(last?.turnIssue)throw last;
    invalid('в ответе нет JSON с изменениями');
}
