import {clone} from './utils.js';
import {ownRows,saveRow,eq} from './person-ledger.js';
import {compressJsonObj,decompressJsonObj} from './compression.js';
import {fieldOK} from './entity-profiles.js';
import {clean,eligible,fields,safeKey,kinds} from './transfer-fields.js';

function requireThat(test,message){if(!test)throw Error(message);}
const stateOf=e=>({a:clone(e.a),m:clone(e.m),hwSheet:clone(e.hwSheet)});
const fingerprint=e=>JSON.stringify([e.n,e.g,e.p,e.tpl,e.cat,e.hwProfile,e.a,e.m,e.hwSheet,e.hwRetired]);
const trimmed=s=>String(s??'').replace(/\r\n?/g,'\n');
export const stale='Игра или карточка изменилась. Открой перенос заново.';
export async function readArchive(md){
    const data=md?.hw_manual_archive;
    if(data==null)return [];
    const result=typeof data==='string'?await decompressJsonObj(data):data;
    requireThat(Array.isArray(result)&&result.every(x=>x&&typeof x.k==='string'&&typeof x.who==='string'&&typeof x.value==='string'),'Не удалось прочитать архив. Для его сохранности запись остановлена.');
    return result;
}
function checkLabels(old,value){
    for(const tag of String(old||'').match(/\[[^\]]+\]|\{\{[^}]+\}\}/g)||[])
        requireThat(value.includes(tag),'В выделении есть ярлык или макрос. Меняй его отдельно в карточке.');
}
function append(before,value){
    const prev=trimmed(before);
    const lines=new Set(prev.split('\n').map(clean));
    if(prev.includes(value)&&clean(prev)===clean(value))return prev;
    return [prev,...value.split('\n').filter(t=>t.trim()&&!lines.has(clean(t)))].filter(Boolean).join('\n');
}
export function fragment(text,a,b){
    text=trimmed(text);
    requireThat(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b<=text.length&&a<b&&text.slice(a,b).trim(),'Выдели нужный фрагмент слева или нажми «Весь текст».');
    const selected=text.slice(a,b).trim(),left=text.slice(0,a),right=text.slice(b);
    requireThat(!/[\[\]]|\{\{|\}\}|\|\|/.test(selected)&&left.lastIndexOf('[')<=left.lastIndexOf(']')&&left.lastIndexOf('{{')<=left.lastIndexOf('}}'),'Выдели обычный текст вне ярлыков и макросов.');
    let rest=left+right;
    if(!left.trim())rest=right.replace(/^[\s;]+/,'');
    if(!right.trim())rest=left.replace(/[\s;]+$/,'');
    return {selected,rest};
}
export function createDraft(st,api,archive=[]){
    const ids=st.ents.map((e,i)=>eligible(e)&&st.ents.filter(y=>eq(y.n,e.n)).length===1?i:-1).filter(i=>i>=0);
    requireThat(ids.length,'Нет подходящих карточек с уникальными именами.');
    const base=st.ents.map(e=>({...e,...stateOf(e)}));
    const work={time:st.time,ents:base.map(e=>({...e,...stateOf(e)}))};
    const history=[];
    const get=i=>{requireThat(ids.includes(i),stale);return work.ents[i];};
    function step(indices,action){
        const back=[...new Set(indices)].map(i=>[i,stateOf(get(i))]);
        try{
            const r=action();
            for(const [i] of back){
                const a=get(i).a;
                requireThat(!(/^\d+$/.test(a.Страницы)&&/^\d+$/.test(a['Прочитано страниц'])&&+a['Прочитано страниц']>+a.Страницы),'Прочитано больше страниц, чем есть в книге.');
            }
            if(back.some(([i,x])=>JSON.stringify(x)!==JSON.stringify(stateOf(get(i)))))history.push(back);
            return r;
        }catch(error){for(const [i,s] of back)Object.assign(get(i),s);throw error;}
    }
    function write(i,k,value,custom=false){
        const e=get(i),has=fields(e,api).some(x=>x.name===k);
        requireThat(safeKey(k)&&typeof value==='string'&&!/^\s*(?:holder|locKey|__proto__|constructor|prototype)\s*$/i.test(k),'Недопустимое имя характеристики.');
        if(custom){
            requireThat(!has&&k.length<=65&&value.trim()&&![...Object.keys(e.a),...Object.keys(e.m||{}),...api.schema(e).map(x=>x.name),...fields(e,api).map(x=>x.name)].some(t=>clean(t)===clean(k)),'Введи новое уникальное название и значение.');
            (e.m??={})[k]={type:'text',group:'Прочее'};
        }
        requireThat(fields(e,api).some(x=>x.name===k),'Поле закрыто или недоступно.');
        checkLabels(e.a[k],value);
        requireThat(!value.trim()||fieldOK(k,value,e.a[k]),'Проверь формат числа и предел шкалы.');
        if(!value.trim()&&!base[i].a[k]){
            if(Object.hasOwn(base[i].a,k))e.a[k]=base[i].a[k];else delete e.a[k];
            if(!base[i].m?.[k]&&e.m?.[k])delete e.m[k];
        }else e.a[k]=value;
    }
    const edit=(i,k,value,custom)=>step([i],()=>write(i,k,trimmed(value),custom));
    function transfer(src,a,b,target,mode){
        requireThat(['copy','move','keep','archive'].includes(mode),'Неизвестный режим.');
        const {i,k}=src,from=get(i);
        const archived=src.arch!=null;
        const entry=archived?archive[src.arch]:null;
        requireThat(!archived||!entry?.inactive&&entry?.who===from.n&&entry.k===k&&mode==='copy','Архив доступен только для копирования.');
        requireThat(fields(from,api).some(x=>x.name===k),stale);
        const {selected,rest}=fragment(entry?.value??from.a[k],a,b);
        const send=mode==='move'||mode==='copy';
        return step(send?[i,target.i]:[i],()=>{
            if(send){
                requireThat(archived||target.i!==i||target.k!==k,'Источник и назначение совпадают. Для замены используй «Оставить выделенное».');
                const prev=get(target.i).a[target.k]||'';
                const next=append(prev,selected);
                requireThat(next!==prev,'Этот текст уже есть в назначении. Исходник сохранён.');
                write(target.i,target.k,next,target.custom);
            }
            if(mode!=='copy')write(i,k,mode==='keep'?selected:rest);
        });
    }
    function fill(rows){
        const groups=new Map();
        for(const {src,field,value,quote} of rows){
            const e=get(src.index);
            requireThat(e.n===src.who&&e.a[src.k]?.includes(quote)&&!String(e.a[field]??'').trim()&&src.targets.includes(field)&&value.trim(),stale);
            const key=JSON.stringify([src.index,field]);
            groups.set(key,append(groups.get(key),value));
        }
        return step(rows.map(x=>x.src.index),()=>{for(const [key,value] of groups)write(...JSON.parse(key),value);});
    }
    function row(i,input,id=''){
        requireThat(kinds(get(i)).includes(input.kind),'Этот раздел недоступен.');
        return step([i],()=>saveRow(work,get(i),input,id));
    }
    function changes(){
        const result=[];
        for(const i of ids){
            const now=get(i),before=base[i];
            for(const [k,v] of Object.entries(now.a)){
                if(v!==before.a[k])result.push({i,who:now.n,k,before:before.a[k]??'',after:v});
            }
            for(const r of ownRows(now)){
                const old=ownRows(before).find(x=>x.id===r.id);
                if(JSON.stringify(old)!==JSON.stringify(r))result.push({i,who:now.n,k:r.kind,before:old,after:r,sheet:true});
            }
        }
        return result;
    }
    function apply(next){
        const touched=[...new Set(changes().map(x=>x.i))];
        requireThat(next.time===st.time&&next.ents.length===base.length&&base.every((e,i)=>fingerprint(e)===fingerprint(next.ents[i])),stale);
        for(const i of touched){
            const target=next.ents[i],src=get(i);
            target.a=clone(src.a);
            if(src.m)target.m=clone(src.m);
            if(src.hwSheet)target.hwSheet=clone(src.hwSheet);
        }
        return touched.map(i=>get(i).n);
    }
    return {ids,work,base,archive,get,edit,transfer,row,fill,changes,apply,
        undo(){const back=history.pop();if(!back)return false;for(const [i,s] of back)Object.assign(get(i),s);return true;}};
}
export const needsArchive=x=>!x.sheet&&x.before&&!x.after.includes(x.before);
export async function commitDraft(draft,ctx,api){
    const changes=draft.changes(),md=ctx.c.chatMetadata;
    if(!changes.length)return;
    const prev=md.hw_manual_archive,archive=[...draft.archive];
    for(const x of changes.filter(needsArchive)){
        if(!archive.some(y=>y.k===x.k&&y.who===x.who&&y.value===x.before))
            archive.push({who:x.who,k:x.k,value:x.before,at:draft.work.time});
    }
    const packed=archive.length!==draft.archive.length?(await compressJsonObj(archive)||archive):prev;
    requireThat(ctx.valid()&&md.hw_manual_archive===prev,stale);
    let changeStarted=false;
    try{
        await api.commit(ctx.valid,'Редактор характеристик',next=>{
            const names=draft.apply(next);
            if(prev!==packed){md.hw_manual_archive=packed;changeStarted=true;}
            return names;
        });
    }catch(error){
        // Keep the recovery copy if a changed local snapshot is waiting for server retry.
        if(changeStarted&&md.hw_manual_archive===packed&&api.context().st===ctx.st){
            if(prev===undefined)delete md.hw_manual_archive;else md.hw_manual_archive=prev;
        }
        throw error;
    }
    api.done(changes.length);
}
