import {nameKey,turnNames} from './turn-names.js';
// Независимый повтор учёта. Повреждённый ответ не пересылается модели и не сливается с повтором.
import {parseTurnResponse} from './turn-response.js';

export function retryPrompt({cards,templates,rules,allowPowers,action,narrative,ledger=false}){
    const system=[
        'Ты ведёшь учёт совершившихся событий. Ответь без JSON. Каждая запись на отдельной строке без нумерации. Не цитируй эти инструкции. Первая строка HW-TURN, последняя END.',
        'Обязательны TIME|ГГГГ-ММ-ДД ЧЧ:ММ (время конца действия по часам мира. Если минута та же, повтори исходное время. Не переводи часы назад) и LOG|итог одним предложением.',
        'Между ними по необходимости используй следующие строки. Не подставляй заглушки и не удаляй данные. Имена и поля переписывай точно. Перепиши полное имя вместе с фамилией, номером и уточнением после тире. В HERE и WHO только NPC, разделитель точка с запятой. Не включай игрока. Неизвестного персонажа сначала опиши в NEW.',
        'LOC|новый адрес героя',
        'HERE|имена находящихся рядом NPC через ; (либо -, если герой один)',
        'NEW|группа|имя новой карточки',
        'SET|имя карточки|поле|полное новое значение с накопленными фактами, числами и метками ||',
        'KNOW|имя NPC|новый известный ему факт',
        ledger?'LEDGER|полное имя|одна запись реестра без who в компактном JSON, например {"kind":"skill","name":"Навигация","level":1,"quote":"Имя освоил навигацию"}. Только по точной цитате ответа. Не дублируй в SET.':'',
        'WHO|имена очевидцев через ;',
        'TIMER|ГГГГ-ММ-ДД ЧЧ:ММ|название срока|описание',
        allowPowers?'GRIM|подтип|название нового магического эффекта|его описание':'Не добавляй силы и магические эффекты.',
        'Для новых карточек укажи NEW перед SET. Руны, установки и печати являются эффектами. В Предметы заноси только физические вещи. Сохрани характер персонажей, не повышай доверие за вежливость.',
        'Доступные группы и поля',
        ...templates.map(t=>t.target_group+' → '+(t.attributes||[]).map(a=>a.name).join(', ')),
        rules||''
    ].filter(Boolean).join('\n');
    const user=[cards,'ХОД ИГРОКА',action||'(нет)','ОТВЕТ РАССКАЗЧИКА',narrative,
        'Верни только строки от HW-TURN до END без Markdown. Не пропусти TIME и LOG.'].join('\n');
    return {system,user};
}
function fail(reason){
    throw Object.assign(new Error(reason),{turnIssue:reason});
}

// Одна минута может включать несколько реплик. Сверяемся со снимком до хода.
export function checkTurnTime(p,st,parseT){
    if(p.time==null)return p;
    const candidate=String(p.time).trim();
    if(!/^\d{1,4}-\d{1,2}-\d{1,2}[ T]\d{1,2}:\d{2}(?::00)?$/.test(candidate)||!parseT(candidate))
        fail('неверная дата или время хода');
    const before=parseT(st.time);
    if(before&&parseT(candidate)<before)
        fail('модель вернула '+candidate+', раньше начала хода '+st.time+'. Часы не переведены назад');
    return p;
}

export function parseTurnRetry(raw,{st,templates,parseT,allowPowers,userName,onUnresolved}){
    if(typeof raw!=='string')return checkTurnTime(parseTurnResponse(raw),st,parseT);
    if(raw.length>384000)fail('слишком длинный ответ');
    let body=raw.trim().replace(/^(?:<(think|thinking|reasoning)>[\s\S]*?<\/\1>\s*)+/i,'')
        .replace(/^```(?:txt|text)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i,'$1').trim();
    // Допускаем только целые, явно ограниченные строки, включая обёртки Markdown.
    if(/^```(?:plaintext|markdown|md|json|hw)?[ \t]*\r?\n\s*(?:\*\*)?HW[-‑–]TURN/i.test(body)&&body.endsWith('```'))
        body=body.slice(body.indexOf('\n')+1,-3).trim();
    if(/^(?:\*\*)?HW[-‑–]TURN(?:\*\*)?\s*$/im.test(body)){
        body=body.replace(/^[ \t]*(?:\*\*)?HW[-‑–]TURN(?:\*\*)?[ \t]*$/im,'HW-TURN')
            .replace(/^[ \t]*(?:\*\*)?END(?:\*\*)?[ \t]*$/im,'END');
    }
    // Некоторые профили принудительно возвращают JSON и на второй запрос.
    if(!/^HW-TURN\b/i.test(body)){
        if(/^(?:HW-TURN|END)\s*$|^(?:TIME|LOG|SET|NEW|LOC|KNOW|HERE|GRIM|WHO|TIMER|LEDGER)\s*\|/im.test(body))
            fail('пропущен заголовок повторного ответа');
        return checkTurnTime(parseTurnResponse(raw),st,parseT);
    }
    const lines=body.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(lines.length>512)fail('слишком много строк учёта');
    if(lines.shift()!=='HW-TURN'||lines.pop()!=='END')fail('оборван повторный ответ');
    const p={}, created=new Map(), fields=new Map(), seen=new Set(), timers=new Set();
    const groups=new Set(templates.map(t=>t.target_group));
    const key=nameKey;
    const cards=st.ents.map(e=>({name:e.n,group:e.g,hero:e.p}));
    const index=turnNames(cards,userName),warnings=[];
    function resolve(name,op,row){
        const result=index.find(name,!['SET','LEDGER'].includes(op));
        if(result.name)return result.name;
        if(!onUnresolved)fail('строка '+row+' · '+op+' · '+result.reason);
        warnings.push({row,op,reason:result.reason,name:String(name).replace(/[<>\x00-\x1f]/g,'').slice(0,70)});
        return null;
    }
    const list=(value,op,row)=>{
        if(/^[-—–]$/.test(value))return [];
        const names=value.split(/[;；]/).flatMap(index.split).map(x=>resolve(x.trim(),op,row));
        if(op==='HERE'&&names.includes(null))return;
        const valid=[...new Set(names.filter(Boolean))];
        if(valid.length||op==='WHO')return valid;
    };
    function date(value){
        value=value.replace(/^(\d{1,4}-\d\d-\d\d)T(\d\d:\d\d)(?::00)?$/,'$1 $2');
        if(!/^\d{1,4}-\d\d-\d\d \d\d:\d\d$/.test(value)||!parseT(value))fail('неверная дата или время');
        return value;
    }
    const sizes=new Map(Object.entries({TIME:1,LOG:1,HERE:1,LOC:1,WHO:1,LEDGER:2,NEW:2,SET:3,KNOW:2,GRIM:3,TIMER:3}));
    const records=lines.map((row,i)=>{
        const cleaned=row.replace(/^(\*{2})([A-Za-z]+)\1\s*(?=[|｜])/,'$2');
        const parts=cleaned.split(/^[a-z]+\s*｜/i.test(cleaned)?'｜':'|');
        const op=parts.shift().trim().toUpperCase(), size=sizes.get(op);
        const bad=()=>fail('неверная запись в строке '+(i+2));
        if(!size||parts.length<size)bad();
        // В последнем текстовом поле могут быть ||, кавычки, JSON-подобные метки и запятые.
        if(parts.length>size&&!['LOG','LOC','SET','KNOW','GRIM','TIMER','LEDGER'].includes(op))bad();
        const args=[...parts.slice(0,size-1),parts.slice(size-1).join('|')].map(v=>v.trim());
        if(args.some(v=>!v)||size===1&&seen.has(op))bad();
        seen.add(op);
        return {op,args,bad,row:i+2};
    });
    // В списке очевидцев может встретиться имя, объявленное ниже на том же ходе.
    for(const {op,args:[a,b],bad} of records){
        if(op!=='NEW')continue;
        if(!groups.has(a)||!nameKey(b)||index.known(b)||Object.hasOwn(Object.prototype,b))bad();
        const entry={name:b,group:a,attributes:{}};
        index.add(entry);
        created.set(b,entry);
    }
    for(const {op,args:[a,b,c],bad,row} of records){
        switch(op){
            case 'TIME': p.time=date(a);break;
            case 'LOG': p.log=a;break;
            case 'LOC': p.loc=a;break;
            case 'HERE': case 'WHO':{
                const names=list(a,op,row);
                if(names)p[op==='HERE'?'present':'log_who']=names;
                break;
            }
            case 'NEW': break;
            case 'SET':{
                const name=resolve(a,op,row);
                if(!name)break;
                if(Object.hasOwn(Object.prototype,b))bad();
                if(!fields.has(name))fields.set(name,new Map());
                const attrs=fields.get(name);
                if([...attrs.keys()].some(x=>key(x)===key(b)))bad();
                attrs.set(b,c);
                break;
            }
            case 'LEDGER':{
                let data;
                try{data=JSON.parse(b);}catch{bad();}
                if(!data||typeof data.kind!=='string'||typeof data.quote!=='string'||Object.hasOwn(data,'who')||
                    Object.keys(data).some(k=>Object.hasOwn(Object.prototype,k))||(p.ledger?.length||0)>=24)bad();
                const who=resolve(a,op,row);
                if(who)(p.ledger??=[]).push({...data,who});
                break;
            }
            case 'KNOW':{
                const who=resolve(a,op,row);
                if(who)(p.npc_knows??=[]).push({who,fact:b});
                break;
            }
            case 'GRIM':
                if(!allowPowers)bad();
                (p.grimoire_add??=[]).push({sub:a,name:b,full:c});break;
            case 'TIMER':
                if(timers.has(key(b)))bad();
                timers.add(key(b));
                (p.timers??={set:[]}).set.push({until:date(a),name:b,note:c});break;
        }
    }
    if(!p.time||!p.log)fail('в повторе отсутствует время или итог хода');
    checkTurnTime(p,st,parseT);
    if(p.timers?.set.some(t=>parseT(t.until)<=parseT(p.time)))fail('срок в повторе уже истёк');
    const changes=[];
    for(const [name,attrs] of fields){
        const values=Object.fromEntries(attrs);
        if(created.has(name))created.get(name).attributes=values;
        else changes.push([name,values]);
    }
    if(changes.length)p.set=Object.fromEntries(changes);
    if(created.size)p.create=[...created.values()];
    const checked=parseTurnResponse(p);
    if(warnings.length)onUnresolved(warnings);
    return checked;
}


// Храним только окружение ошибки на текущем ходе. В логи и снимок игры фрагмент не входит.
export function issueSnapshot(raw,error,mode){
    const info={mode,reason:error?.turnIssue||'не удалось прочитать изменения',length:raw.length};
    const pos=error?.turnIndex;
    if(!Number.isInteger(pos)||pos<0||pos>raw.length||raw.length>384000)return info;
    const visible=raw.replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,x=>' '.repeat(x.length));
    const a=visible.slice(Math.max(0,pos-60),pos),b=visible.slice(pos,pos+61);
    const mask=s=>s.replace(/[\p{L}\p{N}\p{M}]+/gu,'•');
    info.masked=mask(a)+'⟶'+mask(b);
    info.snippet=a+'⟶'+b;
    return info;
}
