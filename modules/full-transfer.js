import {referenceFor,personalReference,referenceText,intactText} from './general-memory.js';
import {clone} from './utils.js';
import {isPerson,memoryFields} from './character-memory.js';
import {ownRows,types,verifySheets} from './person-ledger.js';
import {overlay,profile,items} from './entity-profiles.js';
import {formerLife,personalChoices,emptyLegacy,privateAttribute} from './personal-data.js';
import {clean,eligible,fields,safeKey} from './transfer-fields.js';
import {stale} from './transfer-draft.js';
import {buildPlan,legacy} from './auto-transfer.js';
import {powers} from './auto-ledger.js';
import {planCleanup,omitted,retired,templateKey} from './retire-fields.js';
import {fragments} from './full-analysis.js';
import {collectFacts,installFacts} from './full-records.js';

const resource=/^(?:Прочность|Количество|Прочитано страниц|Страницы|До какого дня|Дозы|Заряд|Здоровье|Запас сил|Целостность)$/;
const singular=/^(?:Ориентация|Текущая задача|При себе|Текущий приказ|Хозяин|Создатель|Ношение|Вид|Материал|Слот|Слой|Размер|Сведения о цикле|Сведения о беременности|Сведения о фертильности|Сведения о лактации)$/;
const plain=k=>!resource.test(k)&&!powers.test(k);
const fingerprint=e=>JSON.stringify([e.a,e.m,e.hwSheet,e.hwRetired,e.hwProfile]);
const contains=(v,t)=>('\n'+String(v??'').trim()+'\n').includes('\n'+t+'\n');
const why=(e,k,reason)=>({who:e.n,k,why:reason});
const id=(i,k)=>JSON.stringify([i,k]);
const tempRef=ref=>ref.key.startsWith('["tpl",');
const opaque=/https?:\/\/|data:\w+\/|<\/?[a-z]|\{\{(?!user\}\}|char\}\})|[\x00-\x08]/i;
function targets(e,k,api){
    if(!isPerson(e))return overlay(profile(e,api.category)).map(x=>x.name);
    if(powers.test(k))return ['Свойства и ограничения сил','Освоенные навыки','Скопированные навыки','Значимые события'];
    if(/инвентарь/i.test(k))return ['При себе','Оставлено','Изученная материя','Значимые события'];
    if(/родство/i.test(k))return ['Связи с другими','Отношение к герою','Причины доверия','Причины недоверия','Значимые события','Обязательства'];
    if(/сознание|планы|мысли/i.test(k))return ['Мысли и мотивы','Текущая задача','Личные цели','Обязательства','Подозрения','Опасения','Границы','Отношение к герою','Значимые события'];
    if(/здоровье/i.test(k))return ['Самочувствие и лечение','Травмы','Хронические состояния','Зависимости','Особые приметы'];
    if(/информированность|знания|память/i.test(k))return ['Знания и источники','Со слов','Личные наблюдения','Подозрения','Значимые события'];
    return memoryFields;
}
function available(e,k,names){
    return safeKey(k)&&names.has(k)&&!retired(e,k)&&!e.m?.[k]?.rule&&!e.m?.[k]?.hidden&&e.m?.[k]?.type!=='number'&&
        (e.a[k]==null||typeof e.a[k]==='string')&&!Object.keys(e.a).some(n=>n!==k&&clean(k)===clean(n));
}
function templateChanges(api,rules,only,unresolved){
    if(only||api.generalOnly)return [];
    const rows=[];
    for(const t of api.templates?.()||[]){
        if(t.target_group!=='Characters')continue;
        const key=templateKey(t);
        for(const a of t.attributes||[]){
            const k=a.name;
            if(!formerLife.test(k)||a.hidden||a.type==='number'||String(a.value??'').trim()||omitted(rules,key,k)||unresolved.has(clean(k)))continue;
            if(!api.standard?.(key,k))continue;
            rows.push({templateOnly:true,i:-1,k,value:'',refs:[{key,label:'Общий шаблон «'+t.title+'»'}]});
        }
    }
    return rows;
}
// Вначале мигрируем проверяемые числа и подписанные записи на черновике.
// Личные поля целиком идут на разбор, включая текст вокруг старых ярлыков.
function unprotectedLegacy(e,k,value,api){
    if(typeof value!=='string'||!formerLife.test(k)||!isPerson(e)||opaque.test(value))return false;
    if(!available(e,k,new Set([k]))||api.locked(e)(k))return false;
    return !api.schema(e).some(a=>clean(a.name)===clean(k)&&(a.type==='number'||a.hidden));
}
function unsplit(value){
    const text=value.trim().replace(/(?<!\|)\|$/,'').trim();
    if(!text||/[\[\]{}]|\|\|/.test(value))return [];
    return [{raw:value,text,verbatim:true}];
}
export function prepareFull(st,api,archive=[],rules=[],only='',options={}){
    const local=buildPlan(st,api,archive,rules,only,{full:true});
    const draft={time:st.time,ents:st.ents.map(e=>({...e,a:clone(e.a),m:clone(e.m),hwSheet:clone(e.hwSheet),hwRetired:clone(e.hwRetired)}))};
    local.apply(draft);
    const sources=[],units=[],skip=[],inactive=[],seen=new Map();
    const conflicts=new Map(local.skipped.filter(r=>r.conflict).map(r=>[id(r.who,r.k),r]));
    for(const e of draft.ents)seen.set(clean(e.n),(seen.get(clean(e.n))||0)+1);
    for(const [i,e] of draft.ents.entries()){
        if(!eligible(e)||only&&only!==e.n)continue;
        if(seen.get(clean(e.n))!==1){skip.push(why(e,'','Имена карточек совпадают'));continue;}
        const names=new Set(fields(e,api).map(x=>x.name));
        for(const [k,value] of Object.entries(e.a)){
            // Не включать личный раздел ни в запрос, ни в очистку и отчёт.
            if(api.generalOnly&&privateAttribute(k))continue;
            const priv=isPerson(e)&&formerLife.test(k);
            if(!priv&&!legacy(e,k))continue;
            // Используем только доступные для этой карточки поля. Исходная
            // запись вне схемы не создаёт ошибку и не участвует в разборе.
            const blank=priv&&emptyLegacy(k,value)&&unprotectedLegacy(e,k,value,api);
            if(priv&&!blank&&!names.has(k)){
                if(options.remainder&&options.archiveInactive&&unprotectedLegacy(e,k,value,api)){
                    inactive.push({i,k,who:e.n,value,archiveOnly:true,refs:api.refs(e,k).filter(r=>!tempRef(r))});
                }
                continue;
            }
            const conflict=conflicts.get(id(e.n,k));
            const reference=(api.generalOnly||api.keepNotes)&&(priv?personalReference(k):referenceFor(e,k));
            if(conflict&&!reference){skip.push(conflict);continue;}
            if(!blank&&(!available(e,k,names)||typeof value!=='string'||opaque.test(value))){
                skip.push(why(e,k,'Поле скрыто, защищено, имеет своё правило или содержит служебные данные'));continue;
            }
            let pieces=!blank&&value.trim()?fragments(value):[];
            if(reference&&value.trim()&&!pieces.length)pieces=intactText(value);
            else if(!blank&&options.remainder&&value.trim()&&!pieces.length&&!priv)pieces=unsplit(value);
            if(!blank&&(pieces.map(x=>x.raw).join('')!==value||pieces.some(x=>!x.text))){
                if(value.trim()){skip.push({...why(e,k,'Незакрытые скобки или повреждённый ярлык'),kind:'syntax'});continue;}
            }
            const allowed=priv?[]:targets(e,k,api).filter(t=>t!==k&&available(e,t,names));
            const backup=reference&&(priv?available(e,reference,names):allowed.includes(reference))?reference:'';
            if(conflict&&!backup){skip.push(conflict);continue;}
            const src={who:e.n,group:e.g||'Игрок',i,k,value,priv,generalOnly:!!api.generalOnly,backup,time:st.time,resources:allowed.filter(x=>resource.test(x)),units:[]};
            for(const p of pieces){
                const choices=p.verbatim&&backup?[backup]:(priv?personalChoices(k,p.text):allowed.filter(plain)).filter(t=>available(e,t,names));
                // Непарные скобки и кавычки не имеют надёжной границы фрагмента.
                // Копируем такие заметки целиком без расхода контекста.
                src.units.push({...p,choices,src,fixed:!!(p.verbatim&&backup)});
            }
            if(src.units.some(x=>!x.choices.length)){skip.push(why(e,k,'Нет доступного поля назначения'));continue;}
            sources.push(src);units.push(...src.units.filter(x=>!x.fixed));
        }
    }
    const valid=local.valid;
    return {units,sources,checked:local.checked,valid,local,finish(results){
        if(!valid(st))throw Error(stale);
        const work={time:draft.time,ents:draft.ents.map(e=>({...e,a:clone(e.a),m:clone(e.m),hwSheet:clone(e.hwSheet),hwRetired:clone(e.hwRetired)}))};
        const skipped=[...skip],warnings=[],reports=[...local.reports],packets=[],remove=[...inactive],candidates=[],claims=new Map();
        for(const src of sources){
            const e=work.ents[src.i];
            const proof=[],issues=[];
            for(const u of src.units){
                const move=u.fixed?{field:src.backup,facts:[]}:results.get(u);
                if(!move||!Object.hasOwn(move,'field')||move.field!==null&&!u.choices.includes(move.field))throw Error('Проверка результата не пройдена. Источники сохранены.');
                const field=move.field||src.backup;
                if(!field){if(move.issue)issues.push(move.issue);continue;}
                proof.push({field,raw:u.raw,text:u.text,verbatim:u.verbatim,note:!move.field||u.fixed});
            }
            if(proof.length!==src.units.length){
                const reason=issues.length?issues[0]+(issues.length>1?' · ещё '+(issues.length-1):''):'ИИ не подтвердил назначение каждого фрагмента';
                skipped.push(why(e,src.k,reason+'. Поле сохранено целиком'));continue;
            }
            for(const x of proof)if(singular.test(x.field)){
                const key=id(src.i,x.field);
                if(!claims.has(key))claims.set(key,new Set());
                claims.get(key).add(x.text);
            }
            candidates.push({src,e,proof});
        }
        let notes=0;
        for(const {src,e,proof} of candidates){
            const {i,k,who,value}=src;
            // Заполненная скалярная характеристика не должна перезаписываться.
            const conflicts=proof.filter(x=>singular.test(x.field)&&
                (claims.get(id(i,x.field)).size>1||e.a[x.field]?.trim()&&!contains(e.a[x.field],x.text)));
            if(conflicts.length&&!src.backup){skipped.push(why(e,k,'Противоречие с текущим или другим значением'));continue;}
            // Старый приказ или неоднозначную задачу не выдаём за действующую.
            // Сохраняем проблемные строки отдельно, остальные идут по назначению.
            for(const x of conflicts){x.field=src.backup;x.note=true;}
            const dest=new Set(),lastNote=new Set();
            for(const [j,x] of proof.entries()){
                if(!contains(e.a[x.field],x.text)){
                    const content=x.note&&!lastNote.has(x.field)?referenceText(src.k,x.text):x.text;
                    e.a[x.field]=[e.a[x.field],content].filter(Boolean).join('\n');
                    if(x.note){notes++;lastNote.add(x.field);}
                    else lastNote.delete(x.field);
                }
                dest.add(x.field);
                const u=src.units[j];
                if(u.verbatim||x.note)continue;
                const facts=collectFacts(work,src,u,results.get(u));
                packets.push({src,...facts});
            }
            reports.push({who,k,targets:[...dest],removed:true,added:dest.size});
            remove.push({i,k,who,value,proof,refs:api.refs(e,k).filter(r=>!tempRef(r))});
        }
        installFacts(work,packets,warnings);
        const unresolved=new Set(skipped.map(x=>clean(x.k)));
        const templates=templateChanges(api,local.rules,only,unresolved);
        for(const x of remove){
            const e=work.ents[x.i];
            if(!only&&!x.archiveOnly)for(const r of api.refs(e,x.k).filter(tempRef)){
                if(templates.some(t=>t.refs[0].key===r.key&&t.k===x.k))x.refs.push(r);
            }
        }
        const all=[...remove,...templates];
        const plan=all.length?planCleanup(work,all,local.archive,local.rules):{archive:local.archive,rules:local.rules,apply:()=>[]};
        plan.apply(work);verifySheets(work);
        const changes=[],details=[];
        let writes=0,rows=0;
        for(const [i,e] of work.ents.entries()){
            const prev=st.ents[i];
            if(fingerprint(prev)===fingerprint(e))continue;
            if(e.g===items&&!e.hwProfile&&profile(e,api.category)!==profile(prev,api.category))e.hwProfile=profile(prev,api.category);
            const add=Object.keys(e.a).filter(k=>e.a[k]!==prev.a[k]);
            const oldRows=new Map(ownRows(prev).map(r=>[r.id,JSON.stringify(r)]));
            const delta=ownRows(e).filter(x=>oldRows.get(x.id)!==JSON.stringify(x));
            rows+=delta.length;writes+=add.length;
            changes.push(i);
            details.push({who:e.n,fields:add.map(k=>[k,e.a[k]]),rows:delta.map(r=>[types[r.kind],r])});
        }
        const empty=remove.filter(x=>x.proof?.length===0).length;
        const intact=remove.filter(x=>x.proof?.some(p=>p.verbatim)).length;
        const excluded=plan.rules.filter(r=>!omitted(rules,r.key,r.k));
        return {empty,intact,notes,inactive:inactive.map(({who,k})=>({who,k})),checked:local.checked,changed:changes.length,removed:remove.length+local.removed,templates:excluded,
            writes,rows,skipped,warnings,reports,details,archive:plan.archive,rules:plan.rules,valid,hasChanges:!!(changes.length||excluded.length),
            apply(next){
                if(!valid(next))throw Error(stale);
                for(const i of changes){
                    const e=next.ents[i],after=work.ents[i];
                    for(const k of Object.keys(e.a))if(!Object.hasOwn(after.a,k)&&next.chg?.[e.n])delete next.chg[e.n][k];
                    for(const key of ['a','m','hwRetired','hwSheet','hwProfile'])if(after[key]!==undefined)e[key]=clone(after[key]);
                }
                return changes.map(i=>next.ents[i].n);
            }};
    }};
}
