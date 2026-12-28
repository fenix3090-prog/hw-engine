import {lifeField,formerLife,emptyLegacy} from './personal-data.js';
import {adult} from './person-ledger.js';
import {clone,esc} from './utils.js';
import {ownRows,summaryLine,eq} from './person-ledger.js';
import {isPerson,memoryGroup} from './character-memory.js';
import {extraField,items} from './entity-profiles.js';
import {readArchive,stale} from './transfer-draft.js';
import {compressJsonObj} from './compression.js';
import {fields,eligible,clean,safeKey} from './transfer-fields.js';

export const retired=(e,k)=>!!e?.hwRetired?.some?.(r=>clean(r.k)===clean(k));
export const templateKey=t=>JSON.stringify(['tpl',t.target_group,t.title]);
export const starterKey=b=>JSON.stringify(['start',b.is_player?'player':b.group,b.is_player?'':b.name]);
const validRule=r=>!!r&&typeof r.key==='string'&&safeKey(r.k);
export const overrides=md=>Array.isArray(md?.hw_retired_templates)?md.hw_retired_templates.filter(validRule):[];
export const omitted=(rules,key,k)=>rules.some(x=>x.key===key&&clean(x.k)===clean(k));
export function filterScenario(scenario,rules){
    const removed=[];
    if(!rules.length)return removed;
    for(const [list,keyOf] of [[scenario.creation_templates,templateKey],[scenario.entities,starterKey]]){
        for(const x of list||[]){
            if(!Array.isArray(x.attributes))continue;
            const key=keyOf(x);
            x.attributes=x.attributes.filter((a,pos)=>{
                if(!omitted(rules,key,a.name))return true;
                removed.push({key,attr:a,pos});
                return false;
            });
        }
    }
    return removed;
}
// Changes made in the general editor must not propagate this campaign's exclusions to unrelated games.
export function globalScenario(scn,removed){
    if(!removed?.length)return scn;
    const out=clone(scn);
    for(const [list,keyOf] of [[out.templates,templateKey],[out.entities,starterKey]]){
        for(const x of list||[])for(const {key,attr,pos} of removed){
            if(keyOf(x)===key&&Array.isArray(x.attributes)&&!x.attributes.some(a=>eq(a.name,attr.name)))x.attributes.splice(pos,0,clone(attr));
        }
    }
    return out;
}
export function purgeRetired(st){
    for(const e of st?.ents||[]){
        if(!Array.isArray(e.hwRetired)||!e.a)continue;
        for(const k of Object.keys(e.a))if(retired(e,k)){
            delete e.a[k];if(e.m)delete e.m[k];if(st.chg?.[e.n])delete st.chg[e.n][k];
        }
    }
}
const essential=/^(?:характер и мировоззрение|ориентация и фетиши|характер|описание и возраст|описание и семья|возраст|имя|название|состояние и место|местоположение|владелец и место|экипировка|внешность и параметры|установки и внушения|деньги|вид, происхождение и облик|описание и свойства|здоровье)$/i;
function canRemove(e,k){
    if(!safeKey(k)||lifeField(k)||memoryGroup(k)||essential.test(k)||/\[|\]|\|\||\{\{/.test(e.a[k]))return false;
    return !extraField(e,k)||e.g!==items&&/^(?:ранг|тип силы|школа|талант|навыки|способности)$/i.test(k);
}
export function cleanupList(st,api,archive,only='',compact=false,restoreOnly=false){
    const rows=[];
    if(!only&&api.templates){
        for(const t of api.templates()){
            if(!['Characters',items,'Спутники и творения'].includes(t.target_group))continue;
            const key=templateKey(t),who='Только шаблон · '+t.title;
            for(const a of t.attributes||[]){
                const k=a.name,value=String(a.value??'');
                if(a.hidden||a.type==='number'||!canRemove({g:t.target_group,a:{[k]:value}},k)&&!t.removed?.includes(k))continue;
                const restore=!!t.removed?.includes(k);
                if(restoreOnly&&!restore)continue;
                rows.push({templateOnly:true,i:-1,k,value,who,restore,refs:[{key,label:'Общий шаблон «'+t.title+'»'}],
                    evidence:['Изменится создание новых карточек. Существующие значения останутся у их владельцев.']});
            }
        }
    }
    const counts=new Map();
    for(const e of st.ents)counts.set(clean(e.n),(counts.get(clean(e.n))||0)+1);
    for(const [i,e] of st.ents.entries()){
        if(!eligible(e)||only&&only!==e.n||counts.get(clean(e.n))!==1)continue;
        const visible=restoreOnly?[]:fields(e,api);
        const facts=compact||restoreOnly?[]:visible.filter(x=>memoryGroup(x.name)||extraField(e,x.name)).filter(x=>e.a[x.name]?.trim()).map(x=>x.name+' · '+e.a[x.name]);
        const sheet=compact||restoreOnly?[]:ownRows(e).map(x=>summaryLine(x,st.time,true));
        const evidence=[...facts,...sheet];
        for(const {name:k} of visible){
            if(!Object.hasOwn(e.a,k)||typeof e.a[k]!=='string'||retired(e,k)||!canRemove(e,k))continue;
            const refs=api.refs(e,k);
            rows.push({i,who:e.n,k,value:e.a[k],refs,evidence});
        }
        if(compact)continue;
        for(const ref of e.hwRetired||[]){
            const old=archive.find(a=>a.id===ref.id&&a.k===ref.k);
            if(!old||!safeKey(old.k))continue;
            rows.push({i,who:e.n,k:old.k,value:old.inactive?'Без разбора. Вернётся только исходное поле.':old.value,refs:old.refs||[],restore:old});
        }
    }
    return rows;
}
const sig=st=>JSON.stringify([st.time,st.ents.map(e=>[e.n,e.g,e.p,e.tpl,e.a,e.m,e.hwSheet,e.hwRetired])]);
// Проверка на уже заполненной копии карточки, независимо от ответа модели.
function literalCoverage(e,x){
    if(!Array.isArray(x.proof)||!safeKey(x.k)||lifeField(x.k)||memoryGroup(x.k)||e.m?.[x.k]?.hidden||e.m?.[x.k]?.type==='number'||e.m?.[x.k]?.rule)return false;
    const priv=formerLife.test(x.k);
    if(!priv&&essential.test(x.k))return false;
    if(!x.proof.length)return !x.value.trim()||emptyLegacy(x.k,x.value);
    if(priv&&!adult(e))return false;
    if(x.proof.map(f=>f.raw).join('')!==x.value)return false;
    return x.proof.every(({field,raw,text})=>{
        if(!safeKey(field)||eq(field,x.k)||e.m?.[field]?.hidden||e.m?.[field]?.rule||retired(e,field))return false;
        if(priv!==!!lifeField(field)||!raw.trim()||text!==raw.trim().replace(/(?<!\|)\|$/,'').trim())return false;
        const value=String(e.a?.[field]??'');
        return !!text&&(value===text||('\n'+value+'\n').includes('\n'+text+'\n'));
    });
}
// Отдельный тип записи. Не служит доказательством переноса в активные поля.
function inactiveOnly(e,x){
    const m=e.m?.[x.k];
    return x.archiveOnly===true&&!x.proof&&isPerson(e)&&!adult(e)&&formerLife.test(x.k)&&
        typeof x.value==='string'&&!emptyLegacy(x.k,x.value)&&!m?.hidden&&!m?.rule&&m?.type!=='number'&&
        x.refs.every(r=>r.key.startsWith('["start",'));
}
export function planCleanup(st,rows,archive,rules){
    const before=sig(st),nextArchive=[...archive],nextRules=clone(rules),changes=[];
    const restoring=rows.some(x=>x.restore),touched=new Set();
    if(!rows.length||rows.some(x=>!!x.restore!==restoring))throw Error('Выбери одно действие за раз.');
    for(const x of rows){
        if(x.templateOnly){
            const key=x.refs[0]?.key;
            if(!key||!safeKey(x.k))throw Error(stale);
            const p=nextRules.findIndex(r=>r.key===key&&eq(r.k,x.k));
            if(restoring&&p>=0)nextRules.splice(p,1);
            if(!restoring&&p<0)nextRules.push({key,k:x.k});
            continue;
        }
        const e=st.ents[x.i];
        if(!e||e.n!==x.who||!safeKey(x.k)||touched.has(JSON.stringify([x.i,x.k])))throw Error(stale);
        touched.add(JSON.stringify([x.i,x.k]));
        const entry=x.restore;
        if(entry){
            if(!e.hwRetired?.some(r=>r.id===entry.id&&r.k===x.k)||Object.keys(e.a).some(k=>eq(k,x.k)))throw Error(stale);
            for(const ref of x.refs){
                const p=nextRules.findIndex(r=>r.key===ref.key&&eq(r.k,x.k));
                if(p>=0)nextRules.splice(p,1);
            }
            changes.push({...x,entry});
        }else{
            const allowed=x.archiveOnly?inactiveOnly(e,x):x.proof?literalCoverage(e,x):canRemove(e,x.k);
            if(!allowed||e.a[x.k]!==x.value||retired(e,x.k))throw Error(stale);
            const id=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
            const entry={id,who:e.n,k:x.k,value:x.value,at:st.time,meta:clone(e.m?.[x.k]),refs:x.refs};
            if(x.archiveOnly)entry.inactive=true;
            nextArchive.push(entry);
            for(const ref of x.refs)if(!omitted(nextRules,ref.key,x.k))nextRules.push({key:ref.key,k:x.k});
            changes.push({...x,entry});
        }
    }
    const apply=next=>{
        if(sig(next)!==before)throw Error(stale);
        for(const {i,k,entry} of changes){
            const e=next.ents[i];
            if(restoring){
                e.hwRetired=e.hwRetired.filter(x=>x.id!==entry.id);
                if(!e.hwRetired.length)delete e.hwRetired;
                e.a[k]=entry.value;
                if(entry.meta)(e.m??={})[k]=clone(entry.meta);
            }else{
                (e.hwRetired??=[]).push({k,id:entry.id});
                delete e.a[k];
                if(e.m)delete e.m[k];
                if(next.chg?.[e.n])delete next.chg[e.n][k];
            }
        }
        return [...new Set(changes.map(x=>x.who))];
    };
    return {apply,archive:nextArchive,rules:nextRules,templateOnly:!changes.length};
}
const root=()=>{const el=document.createElement('div');el.className='hw-ledger hw-manual';return el;};
const accept=v=>v===true||v===1;
const show=(c,el,primary,cancel='Отмена')=>c.callGenericPopup(el,c.POPUP_TYPE.CONFIRM,'',{wide:true,large:true,allowVerticalScrolling:true,okButton:primary,cancelButton:cancel});
const scope=x=>x.refs.map(r=>r.label).join(' · ')||'Только карточка, совпадений в шаблонах нет';
export function cleanupMarkup(rows,restoring,restoreOnly=false){
    const groups=new Map();
    for(const [id,x] of rows.entries()){
        if(!!x.restore!==restoring)continue;
        if(!groups.has(x.who))groups.set(x.who,[]);
        groups.get(x.who).push({...x,id});
    }
    let html='<header><strong>'+(restoring?'Вернуть из архива':'Удалить старые поля')+'</strong><small>Карточки и шаблоны текущей игры · без запросов к ИИ</small></header>'+
        (restoring?'<p>Вернётся значение на момент удаления и строка связанного шаблона. Другие удалённые поля восстанавливаются по отдельности.</p>':
        '<p>Заверши перенос и сверь все факты. Раздел «Только шаблон» подходит, если карточки уже очищены. Совпадение названий не гарантирует полноту переноса. Отметь только ненужные строки. Поля текущего наряда, возраста и адреса, служебные шкалы, новые поля памяти и записи с ярлыками защищены.</p>')+
        '<div class="hl-bar"><button type="button" class="hl-btn" data-clean="backup">Скачать копию JSONL</button>'+
        (restoreOnly?'':'<button type="button" class="hl-btn" data-clean="switch">'+(restoring?'К удалению':'Вернуть из архива')+'</button>')+'</div>';
    if(!groups.size)html+='<p>Нет доступных полей для этого действия.</p>';
    for(const [name,list] of groups){
        html+='<details class="hl-box"'+(groups.size===1?' open':'')+'><summary>'+esc(name)+' · '+list.length+'</summary>';
        if(!restoring)html+='<details><summary>Сверить с новыми записями</summary><p>'+esc(list[0].evidence.join('\n')||'Записи памяти и реестра не найдены. Проверь другие поля вручную.')+'</p></details>';
        for(const x of list){
            html+='<label class="hl-proposal"><input type="checkbox" data-clean-id="'+x.id+'"'+(x.blocked?' disabled':'')+'><span><b>'+esc(x.k)+'</b><small>'+esc(scope(x))+(x.blocked?' · Перенесено не всё. Сначала выполни автопереход.':'')+'</small></span></label>'+
                (x.restore?.inactive?'<small>'+esc(x.value)+'</small>':'<details><summary>Посмотреть текст · '+x.value.length+' симв.</summary><p>'+esc(x.value||'Пустое поле')+'</p></details>');
        }
        html+='</details>';
    }
    return html+'<div class="hm-msg" role="status"></div>';
}
export async function cleanupDialog(api,only='',{restoreOnly=false}={}){
    const {st,c,valid}=api.context(),md=c.chatMetadata;
    const oldArchive=md.hw_manual_archive,oldRules=md.hw_retired_templates;
    const archive=await readArchive(md),rows=cleanupList(st,api,archive,only,false,restoreOnly);
    if(!restoreOnly)api.audit?.(st,api,rows,archive,overrides(md),only);
    const current=()=>valid()&&oldArchive===md.hw_manual_archive&&oldRules===md.hw_retired_templates;
    const el=root();
    let restoring=restoreOnly;
    const picked=()=>Array.from(el.querySelectorAll('[data-clean-id]')).filter(n=>n.checked).map(n=>rows[+n.dataset.cleanId]).filter(x=>x&&!x.blocked&&!!x.restore===restoring);
    const render=()=>{el.innerHTML=cleanupMarkup(rows,restoring,restoreOnly);};
    el.addEventListener('change',()=>{el.querySelector('.hm-msg').textContent='Отмечено · '+picked().length;});
    el.addEventListener('click',ev=>{
        const act=ev.target.closest('[data-clean]')?.dataset.clean;
        if(act==='backup')api.backup(c);
        if(act==='switch'&&!restoreOnly){restoring=!restoring;render();}
    });
    render();
    while(current()){
        if(!accept(await show(c,el,'Проверить выбранное')))return;
        if(!current())throw Error(stale);
        const chosen=picked();
        if(!chosen.length){const out=el.querySelector('.hm-msg');if(out)out.textContent='Сначала отметь нужные поля.';continue;}
        const plan=planCleanup(st,chosen,archive,overrides(md));
        const verify=root();
        verify.innerHTML='<header><strong>'+(restoring?'Восстановление':'Удаление после переноса')+' · '+chosen.length+'</strong></header>'+
            '<p>Изменятся выбранные карточки и перечисленные шаблоны текущего тома. При экспорте настройки перейдут в следующий том. Остальные чаты и уже заполненные поля других карточек сохранятся.</p>'+
            chosen.map(x=>'<article class="hl-box"><b>'+esc(x.who+' · '+x.k)+'</b><small>'+esc(scope(x))+(x.blocked?' · Перенесено не всё. Сначала выполни автопереход.':'')+'</small><p>'+esc(x.value||'Пусто')+'</p></article>').join('')+
            (restoring?'':'<p>Проверь, что перенесены все нужные факты. Исходники сохранятся в «Вернуть из архива». Для возврата используй это окно.</p>');
        if(!accept(await show(c,verify,restoring?'Вернуть выбранное':'Сверил, удалить','Назад')))continue;
        const packed=restoring||plan.templateOnly?oldArchive:(await compressJsonObj(plan.archive)||plan.archive);
        if(!current())throw Error(stale);
        let started=false;
        try{
            await api.commit(current,restoring?'Восстановление полей':'Очистка после переноса',next=>{
                const names=plan.apply(next);
                started=true;
                if(packed!==undefined)md.hw_manual_archive=packed;
                md.hw_retired_templates=plan.rules;
                api.reload();
                return names;
            },plan.templateOnly);
        }catch(error){
            if(started&&md.hw_retired_templates===plan.rules&&api.context().st===st){
                for(const [key,val] of [['hw_manual_archive',oldArchive],['hw_retired_templates',oldRules]]){
                    if(val===undefined)delete md[key];else md[key]=val;
                }
                api.reload();
            }
            throw error;
        }
        return api.done(chosen.length);
    }
    throw Error(stale);
}
