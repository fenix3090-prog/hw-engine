// Разбор ответа учёта. Нельзя достраивать конец незавершённого хода или извлекать из него отдельное вложенное изменение.
import {foldField} from './runtime-field.js';
const object=v=>!!v && typeof v==='object' && !Array.isArray(v);
const keys=new Set('time loc present mood ledger rename set create delete timers fx cells map grimoire_add npc_knows log log_who log_imp log_tags log_pin insights weather eco factions quests rumors lore_add anchor_add secrets secret_add zone room floor simulation'.split(' '));
const wrapper=['patch','hw_patch','changes','update','updates','delta','payload','result','data','output','response','arguments','content','text','json'];
const limit=384000;
function invalid(reason) {
    throw Object.assign(new Error(reason),{turnIssue:reason});
}
export const substantiveTurnText=v=>typeof v==='string'&&!!v.trim()&&!/^(?:[-–—]+|null|undefined|нет данных|не указано)[.!]?$/i.test(v.trim());
const nonEmptyPayload=(v,depth=0)=>{
    if(depth>4||v==null)return false;
    if(typeof v==='object')return Object.values(v).some(x=>nonEmptyPayload(x,depth+1));
    return typeof v==='string'?substantiveTurnText(v):typeof v==='number'||v===true;
};
// Данные свидетелей, важности и тегов не являются отдельной записью хода.
export function hasTurnChange(p,{acceptField=()=>true,acceptCreate=()=>true}={}){
    const changedFields=Object.entries(p.set||{}).some(([n,fields])=>Object.entries(fields).some(([k,v])=>v!==null&&(typeof v!=='object'||nonEmptyPayload(v))&&acceptField(n,k,v,fields)));
    if(changedFields||p.create?.some(row=>acceptCreate(row))||substantiveTurnText(p.loc)||Array.isArray(p.present)||
        ['calm','tense','action','sad','mystery','romantic','joyful','horror'].includes(p.mood))return true;
    const timers=p.timers;
    if((Array.isArray(timers)?timers:timers?.set||[]).some?.(row=>substantiveTurnText(row?.name)&&substantiveTurnText(row?.until))||
        ['remove','cancel','done','delete'].some(k=>Array.isArray(timers?.[k])&&timers[k].some(x=>substantiveTurnText(x?.name??x))))return true;
    const ledger=Array.isArray(p.ledger)?p.ledger:[p.ledger];
    if(ledger.some(r=>substantiveTurnText(r?.who)&&substantiveTurnText(r?.kind)&&substantiveTurnText(r?.quote)))return true;
    if(nonEmptyPayload(p.secrets?.set))return true;
    return ['rename','delete','fx','cells','map','grimoire_add','npc_knows','insights','weather','eco','factions','quests','rumors','lore_add','anchor_add','secret_add']
        .some(k=>nonEmptyPayload(p[k]));
}
function label(v) {
    if(typeof v!=='string'||!v.trim())invalid('пустое имя карточки или поля');
    return v.trim();
}
function packed(value){
    if(typeof value!=='string'||!/^\s*[\[{]/.test(value))return value;
    const source=value.trim(),decoded=decodeOne(source,0);
    if(decoded.end!==source.length)invalid('после вложенного JSON остался текст');
    return decoded.value;
}
function asFields(raw){
    const attrs=packed(raw);
    if(!Array.isArray(attrs))return attrs;
    const entries=attrs.map(x=>[label(x?.name??x?.field??x?.attribute??x?.key),x?.value]);
    if(entries.some(([,v])=>v===undefined)||new Set(entries.map(([n])=>n)).size!==entries.length)
        invalid('в списке полей пропущено значение или повторяется имя');
    return Object.fromEntries(entries);
}
function mergeFields(out,n,attrs) {
    attrs=asFields(attrs);
    const name=label(n);
    if(!object(attrs))invalid('в set нужны поля карточки');
    const old=Object.hasOwn(out,name)?out[name]:{};
    const fields=new Map(Object.entries(old).map(([k,v])=>[foldField(k),[k,v]]));
    for(const [k,v] of Object.entries(attrs)){
        const key=foldField(k),prior=fields.get(key);
        if(!key||prior&&JSON.stringify(prior[1])!==JSON.stringify(v))invalid('в set противоречат друг другу два изменения');
        if(!prior)fields.set(key,[k,v]);
    }
    Object.defineProperty(out,name,{value:Object.fromEntries(fields.values()),enumerable:true,configurable:true,writable:true});
}
function normalizeSet(value) {
    const result={};
    if(object(value)&&typeof (value.name??value.entity??value.card)==='string'&&(value.attribute||value.field||value.attributes||value.attrs||value.fields||value.changes||value.set))value=[value];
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
            const fields=object(v)&&Object.keys(v).length===1?(v.attributes??v.attrs??v.fields??v):
                object(v)&&Object.keys(v).length===2&&(v.field||v.attribute)&&Object.hasOwn(v,'value')?[v]:v;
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
            return v.attributes||v.attrs||v.group||v.template||v.fields||v.values||v.type||v.category||v.tpl?{...v,name}:{name,attributes:v};
        });
    }
    if(!Array.isArray(value))invalid('в create нужен список карточек');
    return value.map(row=>{
        if(!object(row))invalid('неверная строка create');
        const name=label(row.name);
        const attrs=asFields(row.attributes??row.attrs??row.fields??row.values??{});
        if(!object(attrs))invalid('в create нужны поля карточки');
        const group=row.group??row.category??row.type, template=row.template??row.tpl;
        return {...row,name,...(typeof group==='string'?{group:group.trim()}:{}),...(typeof template==='string'?{template:template.trim()}:{}),attributes:attrs};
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
    for(const k of ['set','create','present','log_who','log_tags','grimoire_add','npc_knows','insights','fx']){
        if(typeof p[k]==='string'&&(!p[k].trim()||p[k].trim()==='null')){delete p[k];continue;}
        if(p[k]!=null)p[k]=packed(p[k]);
    }
    if(p.set!=null)p.set=normalizeSet(p.set);
    if(p.create!=null)p.create=normalizeCreate(p.create);
    if(object(p.log)&&typeof p.log.text==='string'){
        const fields={who:'log_who',tags:'log_tags',imp:'log_imp',pin:'log_pin'};
        for(const [k,v] of Object.entries(p.log)){
            if(k==='text')continue;
            if(!Object.hasOwn(fields,k)||p[fields[k]]!=null&&JSON.stringify(p[fields[k]])!==JSON.stringify(v))
                invalid('неоднозначные поля записи в журнале');
            p[fields[k]]=v;
        }
        p.log=p.log.text;
    }
    if(Array.isArray(p.log)&&p.log.length===1)p.log=p.log[0];
    for(const k of ['log_tags','log_who','present']){
        if(typeof p[k]==='string'&&p[k].trim()&&!/[,;|\n]/.test(p[k])&&!/^(?:нет|none|[-—])$/i.test(p[k].trim()))p[k]=[p[k].trim()];
    }
    if(p.log!=null&&typeof p.log!=='string')invalid('в log ожидается текст');
    for(const k of ['present','delete','log_who','log_tags']){
        if(p[k]!=null&&(!Array.isArray(p[k])||p[k].some(x=>typeof x!=='string')))invalid('неверный список '+k);
    }
    for(const k of ['grimoire_add','npc_knows','insights','fx']){
        if(object(p[k]))p[k]=Object.keys(p[k]).length?[p[k]]:[];
        if(p[k]!=null&&(!Array.isArray(p[k])||p[k].some(x=>!object(x))))invalid('неверный список '+k);
    }
    if(p.time!=null&&typeof p.time!=='string'||p.loc!=null&&typeof p.loc!=='string')invalid('неверный формат времени или места');
    if(!substantiveTurnText(p.time)&&!substantiveTurnText(p.log)&&!hasTurnChange(p))
        invalid('ответ не содержит данных хода');
    return p;
}

// Синтаксические исправления ограничены разделителями. Внутри строки служебная
// пунктуация, в том числе запятые и квадратные скобки в названиях, остаётся текстом.
function decodeOne(src,start,offset=0) {
    let i=start, steps=0;
    const space=c=>c!==undefined&&/[\s\u200B\u2060]/u.test(c);
    const colon=c=>c===':'||c==='：';
    const separator=c=>c!==undefined&&',;，；、'.includes(c);
    const closing={'"':'"',"'":"'",'“':'”','‘':'’','«':'»','„':'“','＂':'＂'};
    const quote=c=>Object.hasOwn(closing,c);
    const wordChar=c=>c!==undefined&&/[\p{L}\d_.$+-]/u.test(c);
    const position=(reason,at=i)=>{
        const absolute=offset+Math.min(at,src.length);
        const err=Object.assign(new Error(reason),{turnIssue:reason+' на позиции '+(absolute+1),turnIndex:absolute});
        err.message=err.turnIssue;
        throw err;
    };
    function after(pos){
        while(pos<src.length){
            if(space(src[pos])){pos++;continue;}
            if(src.startsWith('//',pos)){const stop=src.indexOf('\n',pos+2);pos=stop<0?src.length:stop+1;continue;}
            if(src.startsWith('/*',pos)){const stop=src.indexOf('*/',pos+2);if(stop<0)position('оборван комментарий',pos);pos=stop+2;continue;}
            break;
        }
        return pos;
    }
    const skip=()=>{i=after(i);};
    function keyAhead(at){
        const open=src[at];
        let k=at;
        if(quote(open)){
            const end=Math.min(src.length,at+512);
            for(k=at+1;k<end;k++){
                if(src[k]==='\\'){k++;continue;}
                if(src[k]===closing[open])return colon(src[after(k+1)]);
                if(src[k]==='\n')return false;
            }
            return false;
        }
        while(k<src.length&&k-at<512&&wordChar(src[k]))k++;
        return k>at&&colon(src[after(k)]);
    }
    function string(key,arr=false) {
        const open=src[i++], close=closing[open];
        let result='',embedded=false;
        while(i<src.length){
            let ch=src[i++];
            if(ch===close){
                const j=after(i),next=src[j];
                if(embedded){
                    embedded=false;
                }else if(key){
                    if(colon(next))return result;
                    if(next==null||separator(next)||next==='}'||next===']'||quote(next))position('пропущено двоеточие',j);
                    embedded=true;
                }else if(next==null||separator(next)||next==='}'||next===']'){
                    return result;
                }else if((!arr&&keyAhead(j)&&(i<j||quote(next))) || (arr&&i<j&&quote(next))){
                    // Пропуск запятой между двумя независимо ограниченными значениями.
                    return result;
                }else if(next==='{'||next==='['||colon(next)){
                    position('неоднозначная граница строки',j);
                }else{
                    // Вторую кавычку в «сказал "да", затем…» нельзя считать концом поля.
                    // Не склеиваем следующее поле с повреждённым окончанием первого.
                    if(!result || /[\s([{:—\-«]/u.test(result.at(-1)) || open==="'"&&/[\p{L}]/u.test(result.at(-1))&&/[\p{L}]/u.test(next)){
                        if(open!=="'" || !/[\p{L}]/u.test(result.at(-1)||'') || !/[\p{L}]/u.test(next))embedded=true;
                    }else position('неоднозначная граница строки',j);
                }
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
        position('ответ оборвался внутри строки');
    }
    function word(){
        const pos=i;
        while(i<src.length&&wordChar(src[i]))i++;
        if(i===pos)position('ошибка JSON');
        return src.slice(pos,i);
    }
    function read(depth,fromArray=false){
        if(depth>60||++steps>50000)invalid('ответ слишком сложный');
        skip();
        const ch=src[i];
        if(quote(ch))return string(false,fromArray);
        if(ch!=='['&&ch!=='{'){
            if(ch==null)position('ответ оборвался до конца JSON');
            const w=word();
            if(/^(?:true|false|null|none)$/i.test(w))return /^true$/i.test(w)?true:/^false$/i.test(w)?false:null;
            if(/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(w)&&Number.isFinite(Number(w)))return Number(w);
            position('ошибка JSON',i-w.length);
        }
        const arr=ch==='[', close=arr?']':'}', out=arr?[]:{};
        i++;skip();
        while(src[i]!==close){
            if(i>=src.length)position('ответ оборвался до конца JSON');
            if(arr)out.push(read(depth+1,true));
            else{
                const key=quote(src[i])?string(true):word();
                if(Object.hasOwn(out,key))position('два одинаковых ключа JSON');
                skip();if(!colon(src[i]))position('пропущено двоеточие');
                i++;
                Object.defineProperty(out,key,{enumerable:true,configurable:true,writable:true,value:read(depth+1)});
            }
            const pos=i;skip();
            if(separator(src[i])){
                i++;skip();
                // Пропущенный элемент массива недопустим. В объекте лишняя запятая не меняет порядок полей.
                if(!arr&&separator(src[i])&&keyAhead(after(i+1))){i++;skip();}
            }else if(src[i]!==close){
                if(i>=src.length)position('ответ оборвался до конца JSON');
                const missing=arr
                    ? src[i]==='{' || (quote(src[i]) && i>pos && quote(src[pos-1]))
                    : keyAhead(i) && (i>pos || /[}\]"'”»’＂]/.test(src[pos-1]));
                if(!missing)position('нарушена структура JSON');
            }
        }
        i++;
        return out;
    }
    const value=read(0);
    return {value,end:i};
}

// Возвращаем только один завершённый ход. Номер ошибки привязан к исходной строке,
// включая заголовок блока кода и удалённые из анализа служебные размышления.
export function parseTurnResponse(raw,depth=0){
    if(depth>6)invalid('слишком много вложенных ответов');
    if(typeof raw!=='string')return normalize(raw,depth);
    if(raw.length>limit)invalid('слишком длинный ответ');
    const start=raw.search(/\S/);
    if(start<0)invalid('в ответе нет JSON с изменениями');
    if(raw[start]==='"'){
        let decoded;
        try{decoded=JSON.parse(raw);}catch{}
        if(typeof decoded==='string')return normalize(decoded,depth);
    }
    // Сначала разбираем весь объект. Это сохраняет теги и Markdown внутри строк.
    if(raw[start]==='{'||raw[start]==='['){
        let direct;
        try{direct=decodeOne(raw,start);}catch(e){
            if(raw[start]==='{'||! /^\[[\p{L} ]+\]\s*\{/u.test(raw.slice(start)))throw e;
        }
        if(direct&&!raw.slice(direct.end).trim())return normalize(direct.value,depth);
    }
    const body=raw.replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi,s=>' '.repeat(s.length));
    if(/^\s*<(?:think|thinking|reasoning)>/i.test(body))invalid('ответ содержит только рассуждение');
    const blocks=[];
    let outside='',previousEnd=0;
    for(const m of body.matchAll(/```[ \t]*(?:jsonc?)?\s*([\s\S]*?)```/gi)){
        outside+=body.slice(previousEnd,m.index);previousEnd=m.index+m[0].length;
        if(!/[{[]/.test(m[1]))continue;
        blocks.push({source:m[1],offset:m.index+m[0].length-3-m[1].length});
        if(blocks.length>8)invalid('слишком много блоков JSON');
    }
    if(blocks.length&&/(?:^|\n)\s*(?:```(?:jsonc?)?\s*)?(?:\{|\[\s*(?=$|[\]{"']))/i.test(outside+body.slice(previousEnd)))
        invalid('за блоком JSON остался ещё один фрагмент изменений');
    const sources=blocks.length?blocks:[{source:body,offset:0}];
    let best=null,last;
    for(const {source,offset} of sources){
        let at=source.search(/[{\[]/), count=0;
        if(at>=0&&source[at]==='['&&/^\[[\p{L} ]+\]\s*\{/u.test(source.slice(at)))at=source.indexOf('{',at);
        while(at>=0){
            if(++count>8)invalid('слишком много фрагментов JSON');
            const val=decodeOne(source,at,offset);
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
