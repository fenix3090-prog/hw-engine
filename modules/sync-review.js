// Сверка текущего состояния не является ещё одним игровым событием.
import {turnNames} from './turn-names.js';
import {parseTurnResponse} from './turn-response.js';
import {isModernSnapshot,writable} from './current-format.js';
import {counterField,extraField} from './entity-profiles.js';

export function syncReview(raw,st,userName,{currentFormat=isModernSnapshot(st)}={}){
    // Пустой результат разрешён только при сверке. Не достраиваем оборванный JSON.
    const empty=typeof raw==='string'&&/^\{\s*\}$/.test(raw.trim()
        .replace(/^(?:<(think|thinking|reasoning)>[\s\S]*?<\/\1>\s*)+/i,'')
        .replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1').trim());
    const p=empty?{}:parseTurnResponse(raw);
    const names=turnNames(st.ents.map(e=>({name:e.n,group:e.g,hero:e.p})),userName);
    const patch={}, set=new Map(),ignored=[],seen=new Set();
    const cards=new Map(st.ents.map(e=>[e.n,e]));
    for(const [name,fields] of Object.entries(p.set||{})){
        const hit=names.find(name);
        if(!hit.name){ignored.push(hit.reason);continue;}
        if(seen.has(hit.name))throw Error('Сверка получила два варианта одной карточки. Изменения не записаны.');
        seen.add(hit.name);
        const card=cards.get(hit.name);
        const accepted=currentFormat?Object.fromEntries(Object.entries(fields).filter(([k])=>{
            if(!writable(card,k)){ignored.push('поле отсутствует в рабочей схеме');return false;}
            if(counterField(extraField(card,k)||k)||card.m?.[k]?.type==='number'||typeof card.a?.[k]==='number'||
                /^(?:возраст|текущее время|holder|lockey)$/i.test(k)){ignored.push('счётчик доступен только для чтения');return false;}
            return true;
        })):fields;
        if(Object.keys(accepted).length)set.set(hit.name,accepted);
    }
    if(set.size)patch.set=Object.fromEntries(set);
    if(p.cells)patch.cells=p.cells;
    if(p.timers)patch.timers=p.timers;
    if(Array.isArray(p.map?.add))patch.map={add:p.map.add};
    if(p.fx?.length){
        patch.fx=[];
        for(const command of p.fx){
            const action=String(command.action||command.act||'apply').trim().toLowerCase();
            if(!['apply','set','remove','delete'].includes(action)){ignored.push('повтор события');continue;}
            const fx={action,triggerNow:false};
            for(const k of ['id','grimId','target','name','effect','tag','note'])
                if(typeof command[k]==='string')fx[k]=command[k];
            if(fx.target){
                const hit=names.find(fx.target);
                if(hit.name)fx.target=hit.name;
                else if(hit.reason!=='имя не найдено'){ignored.push(hit.reason);continue;}
            }
            if(!fx.target&&!fx.id){ignored.push('нет цели эффекта');continue;}
            patch.fx.push(fx);
        }
    }
    return {patch,ignored};
}

// Не режем значения и ярлыки. Если целая карточка не помещается,
// разделяем её по границам полей. Общие механики сверяем один раз.
export function syncBatches({system,context,world,cards,budget,cost}){
    const stages=[];
    const overhead=cost(system)+cost(context)+100;
    const capacity=budget-overhead;
    if(capacity<200||cost(world)>capacity)throw Error('Для правил и общих данных сверки не хватает контекста технического профиля. Запросы не отправлены.');
    let stage;
    function next(first=false){
        const header=first?world:'В этой части разрешён только set по полям ниже.';
        stage={scope:new Map(),system,user:context+'\n'+header+'\nКарточки для сверки',left:capacity-cost(header)};
        stages.push(stage);
    }
    next(true);
    for(const {name,heading,fields} of cards){
        const rows=fields.map(([k,line])=>[k,line,cost(line)+2]);
        const head=cost(heading)+3;
        const total=head+rows.reduce((n,r)=>n+r[2],0);
        if(stage.left<total&&total<=capacity-60)next();
        let opened=false;
        for(const [k,line,size] of rows){
            if(stage.left<size+(opened?0:head)){next();opened=false;}
            if(!opened){
                if(head+size>stage.left)throw Error('Поле «'+k+'» не помещается в контекст сверки. Запросы не отправлены.');
                stage.user+='\n'+heading;stage.left-=head;
                stage.scope.set(name,new Set());opened=true;
            }
            stage.user+='\n'+line;stage.left-=size;
            stage.scope.get(name).add(k);
        }
    }
    return stages;
}
export function combineSync(parts,stages){
    const set=new Map(),ignored=[];
    for(const [i,{patch,ignored:miss}] of parts.entries()){
        ignored.push(...miss);
        for(const [name,attrs] of Object.entries(patch.set||{})){
            const fields=stages[i].scope.get(name);
            for(const [key,value] of Object.entries(attrs)){
                if(!fields?.has(key)||Object.hasOwn(Object.prototype,key)){ignored.push('поле вне пакета');continue;}
                if(!set.has(name))set.set(name,new Map());
                const dest=set.get(name);
                if(dest.has(key))throw Error('Двойное изменение поля при сверке. Изменения не записаны.');
                dest.set(key,value);
            }
        }
    }
    const patch={...parts[0]?.patch,set:Object.fromEntries([...set].map(([n,m])=>[n,Object.fromEntries(m)]))};
    return {patch,ignored};
}
