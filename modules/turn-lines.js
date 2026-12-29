// Проверка строк внутри одного законченного HW-TURN. Разбираем до изменения
// состояния, чтобы конфликт двух SET не оставлял в карточке первое значение.
import {nameKey,turnNames} from './turn-names.js';
import {isModernSnapshot,writable} from './current-format.js';
import {selectItemTemplate} from './records.js';

const sizes=new Map(Object.entries({TIME:1,LOG:1,HERE:1,LOC:1,WHO:1,LEDGER:2,RENAME:2,NEW:2,SET:3,KNOW:2,GRIM:3,TIMER:3}));
// Одинаковая запись минут мира в JSON и в строках повтора. Секунды
// допускаются только нулевые. Существование даты по-прежнему проверяет parseT.
export function normalizeTurnClock(value){
    const m=/^(\d{1,4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::00)?$/.exec(String(value??'').trim());
    if(!m)return '';
    return m[1].padStart(4,'0')+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0')+' '+m[4].padStart(2,'0')+':'+m[5];
}
const emptyValue=value=>/^(?:[-–—]|null)?$/i.test(value);
const forbidden=k=>Object.hasOwn(Object.prototype,k);
const plainName=k=>nameKey(k).split(' — ')[0];
const CORE_TURN_GROUPS = new Set(['Characters', 'Спутники и творения', 'Предметы', 'Локации', 'Quests']);
function cleanGroupToken(raw){
    return String(raw??'').normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g,'').trim()
        .replace(/^(?:\*\*([^*]+)\*\*|`([^`]+)`|«([^»]+)»|"([^"]+)"|“([^”]+)”|\[([^\[\]]+)\])$/u,'$1$2$3$4$5$6')
        .trim();
}
function aliasGroupName(raw){
    const g=cleanGroupToken(raw).toLowerCase().replace(/ё/g,'е').replace(/\s+/gu,' ');
    if(!g)return '';
    if(/^(?:characters?|персонаж[а-я]*|npc|нпс|геро[йи][а-я]*|люди|человек|выживш[а-я]*|боец|бойцы|союзник[а-я]*|враг[а-я]*)$/i.test(g))return 'Characters';
    if(/^(?:спутники и творения|спутник[а-я]*|творени[а-я]*|существ[а-я]*|питом[а-я]*|фамильяр[а-я]*|голем[а-я]*|монстр[а-я]*|чудовищ[а-я]*|звер[а-я]*|животн[а-я]*|транспорт[а-я]*|техник[а-я]*|автомобил[а-я]*|машин[а-я]*|vehicles?|companions?|creatures?|pets?)$/i.test(g))return 'Спутники и творения';
    if(/^(?:предмет[а-я]*|важн[а-я]* предмет[а-я]*|вещ[а-я]*|артефакт[а-я]*|оружи[а-я]*|инвентар[а-я]*|экипировк[а-я]*|снаряжени[а-я]*|одежд[а-я]*|ценност[а-я]*|книг[а-я]*|запис[а-я]*|документ[а-я]*|свиток|свитки|items?|objects?)$/i.test(g))return 'Предметы';
    if(/^(?:локац[а-я]*|важн[а-я]* локац[а-я]*|мест[а-я]*|здани[а-я]*|баз[а-я]*|убежищ[а-я]*|комнат[а-я]*|поселени[а-я]*|лагер[а-я]*|дом|дома|locations?|places?)$/i.test(g))return 'Локации';
    if(/^(?:quests?|задан[а-я]*|квест[а-я]*|цел[ьи]|мисси[а-я]*)$/i.test(g))return 'Quests';
    return '';
}
function resolveTurnGroup(raw,templates,groups,currentFormat){
    const cleaned=cleanGroupToken(raw);
    if(!cleaned)return null;
    if(groups.has(cleaned))return {group:cleaned,template:''};
    const low=cleaned.toLowerCase().replace(/ё/g,'е');
    for(const g of groups){
        if(String(g).toLowerCase().replace(/ё/g,'е')===low)return {group:g,template:''};
    }
    // Совпадение по названию шаблона (например «Выживший / Боец», «Важный предмет», «Локация / База», «Транспорт / Существо»)
    const byTitle=templates.find(t=>cleanGroupToken(t?.title).toLowerCase().replace(/ё/g,'е')===low);
    if(byTitle&&byTitle.target_group)return {group:byTitle.target_group,template:byTitle.title||''};
    const byPart=templates.filter(t=>String(t?.title||'').split('/').some(p=>cleanGroupToken(p).toLowerCase().replace(/ё/g,'е')===low));
    const partGroups=new Set(byPart.map(t=>t.target_group).filter(Boolean));
    if(partGroups.size===1)return {group:byPart[0].target_group,template:byPart[0].title||''};
    // Русские/английские синонимы групп («Персонажи» → «Characters», «Локация» → «Локации», «Транспорт» → «Спутники и творения» и т.д.)
    const mapped=aliasGroupName(cleaned);
    if(!mapped)return null;
    if(groups.has(mapped))return {group:mapped,template:''};
    if(!currentFormat&&CORE_TURN_GROUPS.has(mapped))return {group:mapped,template:''};
    if(mapped==='Спутники и творения'&&groups.has('Предметы')&&/транспорт|техник|автомобил|машин|vehicle/i.test(low))return {group:'Предметы',template:''};
    if(mapped==='Спутники и творения'&&groups.has('Characters'))return {group:'Characters',template:''};
    return null;
}


function rowError(r,reason){
    const text='Строка '+r.row+(r.op?' · '+r.op:'')+' · '+reason;
    return Object.assign(new Error(text),{turnIssue:text,turnIndex:r.offset});
}

// Меняем лишь оформление команды. После последнего обязательного разделителя
// весь текст, в том числе ||, двоеточия и вертикальные черты, остаётся значением.
function tokenize(text,row,offset){
    let s=text.replace(/^(?:[-*•]|\d{1,3}[.)])\s+/u,'').trim();
    if(s.startsWith('`')&&s.endsWith('`')&&!s.startsWith('``'))s=s.slice(1,-1).trim();
    if(s.startsWith('**')&&s.endsWith('**')&&!/^\*\*[A-Za-z]+\*\*/.test(s))s=s.slice(2,-2).trim();
    if(/^[|｜]\s*[a-z]+\s*[|｜]/i.test(s)&&/[|｜]$/.test(s))s=s.slice(1,-1).trim();
    s=s.replace(/^(\*\*|`)([A-Za-z]+)\1\s*(?=[|｜:：])/,'$2');
    const head=/^([A-Za-z]+)\s*([|｜:：])/.exec(s);
    const token=(head?.[1]||s.match(/^[a-z]+\b/i)?.[0]||'').toUpperCase();
    const size=sizes.get(token);
    const r={row,offset,op:size?token:'',args:[]};
    if(/^(?:\*\*)?(?:HW[-‑–]TURN|END)\b/i.test(s)||/^```/.test(s))
        throw rowError(r,'лишняя граница ответа');
    if(!size||!head){
        if(token==='TIME')throw rowError(r,'не указан разделитель времени');
        r.error=size?'нет разделителя после команды':'неизвестный формат строки';
        r.continuation=!size&&!head&&!/^[\p{L}_-]+\s*[|｜]/u.test(s);
        return r;
    }
    let rest=s.slice(head[0].length);
    if(head[2]===':'||head[2]==='：')rest=rest.replace(/^\s*[|｜]/,'');
    for(let i=1;i<size;i++){
        const end=rest.search(/[|｜]/);
        if(end<0){
            r.args.push(rest.trim());
            r.error='нужно '+size+' значения, получено '+r.args.length;
            return r;
        }
        r.args.push(rest.slice(0,end).trim());
        rest=rest.slice(end+1);
    }
    r.args.push(rest.trim());
    if(token==='TIME'&&/[|｜]/.test(rest))throw rowError(r,'несколько значений времени');
    if(['HERE','WHO','RENAME'].includes(token)&&/[|｜]/.test(rest))r.error='лишний разделитель';
    if(token==='NEW'&&/[|｜]/.test(rest)){
        const extra=rest.split(/[|｜]/).map(x=>x.trim()).filter(Boolean);
        if(extra.length===2){
            r.templateHint=extra[0];
            r.args[1]=extra[1];
        }else{
            r.error='лишний разделитель';
        }
    }
    if(!['TIME','LOG'].includes(token)&&r.args.some(x=>!x)){
        r.error=token==='SET'?['не указана карточка','не указано поле','не указано значение поля'][r.args.indexOf('')]:'пустое значение';
    }
    return r;
}

export function parseTurnLines(body,start,{st,templates,parseT,allowPowers,userName,onUnresolved,onSkippedRows,currentFormat=isModernSnapshot(st)}){
    const rows=[],issues=new Map(),warnings=[];
    const allowSkip=typeof onSkippedRows==='function';
    function reject(r,reason){
        if(!allowSkip)throw rowError(r,reason);
        if(!issues.has(r.row))issues.set(r.row,{row:r.row,op:r.op,reason,offset:r.offset});
        r.invalid=true;
    }
    const lines=body.split('\n');
    if(lines.length>512)throw rowError({row:513},'слишком много строк учёта');
    let offset=start,openRow=null,contCount=0;
    const isClosedLedgerJson=raw=>{
        const probe=String(raw||'').replace(/^[a-z][a-z0-9_-]{1,20}\s*[|｜]\s*/i,'').trim();
        if(!probe.startsWith('{'))return false;
        try{JSON.parse(probe);return true;}catch{return false;}
    };
    for(let i=0;i<lines.length;i++){
        const line=lines[i],s=line.trim();
        if(i&&i<lines.length-1&&s){
            const r=tokenize(s,i+1,offset+line.indexOf(s));
            // Многострочные значения накопительных полей (SET/KNOW/GRIM/TIMER и незакрытый JSON LEDGER)
            // склеиваем обратно через перенос строки вместо сброса всей команды.
            if(r.continuation&&openRow&&contCount<24&&(openRow.op!=='LEDGER'||!isClosedLedgerJson(openRow.args.at(-1)))){
                const lastIdx=openRow.args.length-1;
                const cur=openRow.args[lastIdx]||'';
                openRow.args[lastIdx]=cur?cur+'\n'+s:s;
                if(openRow.invalid&&openRow.emptyLastVal){
                    openRow.invalid=false;
                    openRow.emptyLastVal=false;
                    issues.delete(openRow.row);
                }
                contCount++;
                offset+=line.length+1;
                continue;
            }
            if(r.error){
                if(r.op==='SET'&&r.args.length===3&&r.args[0]&&r.args[1]&&!r.args[2])r.emptyLastVal=true;
                reject(r,r.error);
            }
            rows.push(r);
            if((!r.invalid&&['SET','KNOW','GRIM','TIMER','LEDGER'].includes(r.op))||r.emptyLastVal){
                openRow=r;
                contCount=0;
            }else{
                openRow=null;
                contCount=0;
            }
        }
        offset+=line.length+1;
    }
    const single=new Map(),declared=new Map(),renamed=new Map(),timers=new Map(),edits=new Map();
    function unique(map,k,r,value,critical=false){
        const prev=map.get(k);
        if(!prev){map.set(k,{r,value});return;}
        if(!prev.r.invalid&&!r.invalid&&prev.value===value&&allowSkip){
            r.repeat=true;
            return;
        }
        const why='повтор или конфликт со строкой '+prev.r.row;
        if(critical)throw rowError(r,why);
        reject(prev.r,'конфликт со строкой '+r.row);
        reject(r,why);
    }
    const validDate=v=>v&&parseT(v);
    const groups=new Set(templates.map(t=>t.target_group));
    let index=turnNames(st.ents.map(e=>({name:e.n,group:e.g,hero:e.p,aliases:e.aliases})),userName);
    // Объявления проверяем до связывания имён. Иначе SET после отклонённого
    // NEW может изменить старую карточку с таким же коротким именем.
    const existingByName=new Map(st.ents.map(e=>[e.n,e]));
    const renameMap=new Map();
    const renameTargets=new Map();
    for(const r of rows){
        if(r.invalid||r.op!=='RENAME')continue;
        const [fromRaw,toRaw]=r.args;
        const hit=index.find(fromRaw,false);
        if(!hit.name){reject(r,'карточка для переименования не найдена');continue;}
        const ent=existingByName.get(hit.name);
        if(!ent||ent.p||/^мир\s*\/\s*время$/i.test(ent.n)){reject(r,'эту карточку нельзя переименовать');continue;}
        const toName=String(toRaw||'').trim();
        if(!nameKey(toName)||forbidden(toName)){reject(r,'недопустимое новое имя');continue;}
        if(nameKey(toName)===nameKey(ent.n)){r.repeat=true;continue;}
        const conflict=st.ents.find(x=>x!==ent&&nameKey(x.n)===nameKey(toName));
        if(conflict){reject(r,'карточка с новым именем уже существует');continue;}
        r.oldName=ent.n;
        r.newName=toName;
        unique(renamed,nameKey(ent.n),r,toName);
        if(!r.invalid&&!r.repeat)unique(renameTargets,nameKey(toName),r,ent.n);
    }
    for(const {r} of renamed.values()){
        if(!r.invalid&&r.oldName&&r.newName)renameMap.set(r.oldName,r.newName);
    }
    if(renameMap.size){
        index=turnNames(st.ents.map(e=>{
            const nextN=renameMap.get(e.n);
            return nextN
                ? {name:nextN,group:e.g,hero:e.p,aliases:[...(e.aliases||[]),e.n]}
                : {name:e.n,group:e.g,hero:e.p,aliases:e.aliases};
        }),userName);
    }
    for(const r of rows){
        const {op,args:[a,b,c]}=r;
        if(sizes.get(op)===1)unique(single,op,r,a,op==='TIME'||op==='LOG');
        if(op==='NEW'&&b){
            const resolvedGrp=resolveTurnGroup(a,templates,groups,currentFormat)
                ||(r.templateHint?resolveTurnGroup(r.templateHint,templates,groups,currentFormat):null);
            if(!resolvedGrp)reject(r,'группа отсутствует в шаблонах');
            else {
                r.args[0]=resolvedGrp.group;
                if(resolvedGrp.template||r.templateHint){
                    const tplMatch=r.templateHint&&templates.find(t=>cleanGroupToken(t?.title).toLowerCase().replace(/ё/g,'е')===cleanGroupToken(r.templateHint).toLowerCase().replace(/ё/g,'е'));
                    r.resolvedTemplate=tplMatch?.title||resolvedGrp.template||'';
                }
                if(!nameKey(b)||forbidden(b)||index.known(b))reject(r,'имя недопустимо или занято');
            }
            unique(declared,nameKey(b),r,r.args[0]);
        }
        if(op==='TIMER'&&b)unique(timers,nameKey(b),r,JSON.stringify([a,c]));
    }
    const blocked=new Set(),created=new Map();
    for(const {r} of declared.values()){
        const [group,name]=r.args;
        if(r.invalid){blocked.add(nameKey(name));blocked.add(plainName(name));continue;}
        const entry={name,group,...(r.resolvedTemplate?{template:r.resolvedTemplate}:{}),attributes:{}};
        index.add(entry);
        created.set(name,entry);
    }
    function resolve(name,r){
        if(blocked.has(nameKey(name))){reject(r,'связь с отклонённой новой карточкой');return null;}
        let result=index.find(name,!['SET','LEDGER'].includes(r.op));
        if(!result.name&&renameMap.size){
            const k=nameKey(name);
            for(const [oldN,newN] of renameMap){
                if(nameKey(oldN)===k||nameKey(newN)===k){result={name:newN};break;}
            }
        }
        if(result.name&&renameMap.has(result.name))result={name:renameMap.get(result.name)};
        if(result.name&&blocked.has(nameKey(result.name))){reject(r,'новая карточка не создана');return null;}
        if(result.name)return result.name;
        if(!onUnresolved)throw rowError(r,result.reason);
        warnings.push({row:r.row,op:r.op,reason:result.reason,name:String(name).replace(/[<>\x00-\x1f]/g,'').slice(0,70)});
        return null;
    }
    const editTargets=new Set(),proposed=new Map();
    if(currentFormat)for(const r of rows){
        if(r.invalid||r.op!=='SET')continue;
        const [name,k,v]=r.args,hit=index.find(name,false).name;
        if(!created.has(hit)||!nameKey(k)||forbidden(k))continue;
        if(!proposed.has(hit))proposed.set(hit,new Map());
        proposed.get(hit).set(k,v);
    }
    const existing=new Map(st.ents.map(e=>[e.n,e]));
    for(const [oldN,newN] of renameMap){const orig=existing.get(oldN);if(orig)existing.set(newN,orig);}
    for(const r of rows){
        if(r.op!=='SET'||!r.args[0])continue;
        const [a,b,c]=r.args;
        const name=resolve(a,r);
        if(!name)continue;
        editTargets.add(name);
        if(!nameKey(b)||forbidden(b)){reject(r,'недопустимое имя поля');continue;}
        if(currentFormat){
            const entry=created.get(name);
            const e=entry?{g:entry.group,tpl:entry.template||'',a:{}}:existing.get(name);
            const choices=templates.filter(t=>t.target_group===e?.g);
            const template=choices.find(t=>t.title===e?.tpl)||(e?.g==='Предметы'?
                selectItemTemplate(choices,name,entry?Object.fromEntries(proposed.get(name)||[]):e.a):choices[0]);
            const schema=template?.attributes||[];
            if(!writable(e,b,schema)){reject(r,'поле отсутствует в рабочей схеме');continue;}
        }
        r.name=name;
        unique(edits,JSON.stringify([name,nameKey(b)]),r,c);
    }
    const fields=new Map();
    for(const {r} of edits.values()){
        if(r.invalid)continue;
        if(!fields.has(r.name))fields.set(r.name,new Map());
        fields.get(r.name).set(r.args[1],r.args[2]);
    }
    // Если не удалось проверить ни одно предложенное поле новой карточки,
    // не создаём пустую карточку и не назначаем её очевидцем.
    for(const name of editTargets){
        if(fields.has(name)||!created.delete(name))continue;
        blocked.add(nameKey(name));
        reject(declared.get(nameKey(name)).r,'все предложенные поля этой карточки отклонены');
    }
    const p={};
    const endTime=single.get('TIME')?.value;
    const turnAt=parseT(endTime&&!emptyValue(endTime)?normalizeTurnClock(endTime):st.time);
    for(const r of rows){
        if(r.invalid||r.repeat)continue;
        const {op,args:[a,b,c]}=r;
        switch(op){
            case 'TIME':
                if(emptyValue(a))break;
                if(!validDate(normalizeTurnClock(a)))throw rowError(r,'неверная дата или время');
                p.time=normalizeTurnClock(a);
                break;
            case 'LOG':p.log=a;break;
            case 'LOC':p.loc=a;break;
            case 'HERE':case 'WHO':{
                const names=/^[-—–]$/.test(a)?[]:a.split(/[;；]/).flatMap(index.split).map(x=>resolve(x.trim(),r));
                if(r.invalid||op==='HERE'&&names.includes(null))break;
                p[op==='HERE'?'present':'log_who']=[...new Set(names.filter(Boolean))];
                break;
            }
            case 'LEDGER':{
                let rawJson=b.trim(), explicitKind='';
                const splitKind=/^([a-z][a-z0-9_-]{1,20})\s*[|｜]\s*([\s\S]+)$/i.exec(rawJson);
                if(splitKind&&!rawJson.startsWith('{')){
                    explicitKind=splitKind[1].trim().toLowerCase();
                    rawJson=splitKind[2].trim();
                }
                if(rawJson.startsWith('`')&&rawJson.endsWith('`')&&!rawJson.startsWith('``'))rawJson=rawJson.slice(1,-1).trim();
                if(/\}\s*[|｜]\s*$/.test(rawJson))rawJson=rawJson.replace(/\s*[|｜]\s*$/,'');
                let data;
                try{data=JSON.parse(rawJson);}catch{reject(r,'не удалось прочитать JSON записи реестра');break;}
                if(!data||typeof data!=='object'||Array.isArray(data)){reject(r,'неверные поля записи реестра');break;}
                if(explicitKind){
                    if(data.kind==null||data.kind==='')data.kind=explicitKind;
                    else if(typeof data.kind!=='string'||data.kind.trim().toLowerCase()!==explicitKind){reject(r,'конфликт типа записи реестра');break;}
                }
                if(Object.hasOwn(data,'who')){
                    if(typeof data.who==='string'&&nameKey(data.who)===nameKey(a))delete data.who;
                    else {reject(r,'неверные поля записи реестра');break;}
                }
                if(typeof data.kind!=='string'||!data.kind.trim()||typeof data.quote!=='string'||
                    Object.keys(data).some(forbidden)){reject(r,'неверные поля записи реестра');break;}
                if((p.ledger?.length||0)>=24){reject(r,'превышено 24 записи реестра за ход');break;}
                const who=resolve(a,r);
                if(who)(p.ledger??=[]).push({...data,kind:data.kind.trim().toLowerCase(),who});
                break;
            }
            case 'KNOW':{
                const who=resolve(a,r);
                if(who)(p.npc_knows??=[]).push({who,fact:b});
                break;
            }
            case 'GRIM':
                if(!allowPowers){reject(r,'добавление эффекта не разрешено для этого хода');break;}
                (p.grimoire_add??=[]).push({sub:a,name:b,full:c});break;
            case 'TIMER':{
                const until=normalizeTurnClock(a);
                if(!validDate(until)){reject(r,'неверная дата таймера');break;}
                if(turnAt&&parseT(until)<=turnAt){reject(r,'срок таймера уже истёк');break;}
                (p.timers??={set:[]}).set.push({until,name:b,note:c});break;
            }
        }
    }
    const changes=[];
    for(const [name,attrs] of fields){
        const values=Object.fromEntries(attrs);
        if(created.has(name))created.get(name).attributes=values;
        else changes.push([name,values]);
    }
    if(renameMap.size)p.rename=Object.fromEntries(renameMap);
    if(changes.length)p.set=Object.fromEntries(changes);
    if(created.size)p.create=[...created.values()];
    const skipped=[...issues.values()].sort((a,b)=>a.row-b.row);
    if(skipped.length&&(!p.log||emptyValue(p.log))&&!Object.keys(p).some(k=>!['time','log_who','log'].includes(k)))
        throw rowError(skipped[0],skipped[0].reason+'. Других данных для учёта нет');
    warnings.sort((a,b)=>a.row-b.row);
    return {p,warnings,skipped};
}
