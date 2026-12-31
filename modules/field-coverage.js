// Coverage is scoped to the current chat in RAM. Never serialize the chat or the provider's payload.
import {esc} from './utils.js';
const tidy=v=>String(v??'').replace(/\s+/gu,' ').trim();
const fold=v=>tidy(v).toLowerCase().replaceAll('ё','е');
const norm=v=>v.replaceAll('\r\n','\n').trim();
export function coverage(text,cards,sub=x=>x){
    const headers=new Map();
    for(const block of text.split(/(?=^### )/mu)){
        const end=block.indexOf('\n');
        if(!block.startsWith('### ')||end<0)continue;
        const key=block.slice(0,end).trim();
        headers.set(key,headers.has(key)?null:block.slice(end+1));
    }
    const rows=[];
    for(const {title,head,fields} of cards){
        const body=headers.get(sub(head).trim())||'';
        const lines=body.split('\n');
        const complete=[],short=[],missing=[];
        for(const x of fields){
            const value=tidy(sub(String(x.value??'')));
            if(!value)continue;
            const key=sub(x.name);
            const prefix='- '+key+':';
            const start=lines.findIndex(v=>v===prefix||v.startsWith(prefix+' '));
            if(start<0){missing.push(key);continue;}
            const nLines=String(x.value??'').trim().split('\n').length;
            const shown=tidy(lines.slice(start,start+nLines).join('\n').slice(prefix.length));
            (shown===value?complete:short).push(key);
        }
        if(complete.length+short.length+missing.length)rows.push({title:sub(title),complete,short,missing});
    }
    return {rows,matched:false,directives:[]};
}
// Establish a positive match only. An unrelated later technical call cannot invalidate this result.
export function packetWitness(view,text,directives){
    const expected=norm(text),at=Date.now();
    const parts=Object.entries(directives).filter(([,s])=>s?.trim()).map(([label,s])=>[label,norm(s)]);
    view.directives=parts.map(([label])=>({label,found:false}));
    return messages=>{
        if(!expected||Date.now()-at>120000)return true;
        const content=messages.map(m=>norm(m.content));
        if(!content.some(v=>v.includes(expected)))return false;
        view.matched=true;
        view.directives=parts.map(([label,s])=>({label,found:content.some(v=>v.includes(s))}));
        return true;
    };
}
export function coverageHtml(view){
    if(!view)return '';
    const n=key=>view.rows.reduce((a,r)=>a+r[key].length,0);
    const group=(title,keys)=>keys.length?'<div class="hw-diff-row"><b>'+title+'</b> · '+keys.map(esc).join(', ')+'</div>':'';
    const found=view.directives.filter(r=>r.found).map(r=>r.label);
    return '<div class="hw-diff-card" style="overflow-wrap:anywhere"><b>Характеристики в запросе рассказчика</b>'+
        '<div class="hw-diff-row">Целиком · '+n('complete')+'　Изменено или сокращено · '+n('short')+'　Без отдельной строки · '+n('missing')+'</div>'+
        '<p class="hw-ed-note">'+(view.matched?'Блок карточек найден без изменений в исходящем запросе SillyTavern.':'Показана сборка HW до отправки. Совпадение с исходящим запросом пока не подтверждено.')+
        ' Учитываются видимые непустые поля карточек сцены и упомянутых сущностей. Сведения из краткой справки, истории или другого блока могут быть без отдельной строки.</p>'+
        (view.matched?group('Блоки, подтверждённые в запросе',found)+group('Точного совпадения нет',view.directives.filter(r=>!r.found).map(r=>r.label)):
            group('Подготовленные блоки',view.directives.map(r=>r.label)))+
        view.rows.map(row=>'<details class="hw-group"><summary>'+esc(row.title)+' · '+row.complete.length+' из '+(row.complete.length+row.short.length+row.missing.length)+' целиком</summary>'+
            group('Без отдельной строки',row.missing)+group('Изменено или сокращено',row.short)+group('Целиком',row.complete)+'</details>').join('')+'</div>';
}

function hasFragment(text,fragment){
    if(!fragment)return false;
    const from=text.indexOf(fragment);
    if(from<0)return false;
    const letter=/[\p{L}\d]/u;
    let pos=from;
    while(pos>=0){
        if(!(letter.test(fragment[0])&&letter.test(text[pos-1]||''))&&
            !(letter.test(fragment.at(-1))&&letter.test(text[pos+fragment.length]||'')))return true;
        pos=text.indexOf(fragment,pos+1);
    }
    return false;
}
export function reviewQuoteConflicts(st,p,narrative,modelFields){
    if(!Array.isArray(p?.conflicts))return [];
    const text=tidy(narrative),out=[],seen=new Set();
    for(const item of p.conflicts.slice(0,8)){
        if(!item||!['name','field','was','quote'].every(k=>typeof item[k]==='string'&&item[k].trim()))continue;
        const id=fold(item.name),key=fold(item.field),was=tidy(item.was),quote=tidy(item.quote);
        if(quote.length<5||quote.length>250||was.length>200||!text.includes(quote)||fold(quote)===fold(was))continue;
        const cards=st.ents.filter(e=>fold(e.n)===id);
        if(cards.length!==1)continue;
        const [ent]=cards;
        const fragment=fold(quote);
        const named=e=>!!fold(e.n)&&(hasFragment(fragment,fold(e.n))||hasFragment(fragment,fold(e.n).split(' ')[0]));
        if(!named(ent)&&st.ents.some(e=>e.n&&e!==ent&&named(e)))continue;
        const attrs=modelFields(ent).filter(x=>fold(x.name)===key);
        if(attrs.length!==1)continue;
        const a=attrs[0],value=tidy(a.value);
        if(!hasFragment(value,was)||was.length<3&&was!==value||/^(?:неизвестно|нет данных|не рассмотрено|неизвестен)$/iu.test(was))continue;
        const uid=JSON.stringify([id,key]);
        if(seen.has(uid))continue;
        seen.add(uid);
        out.push({kind:'field',quote,name:ent.n,key:a.name,title:ent.n+' · '+a.name,
            detail:ent.n+' · '+a.name+'. В карточке «'+was+'». В сцене «'+quote+'». Проверь, было ли основание для изменения.'});
        if(out.length>=4)break;
    }
    return out;
}

// A model can both flag a contradiction and copy it to the log. Discard only
// the repeated sentence from this turn's proposed facts. Keep the chat intact.
export function guardNewMemories(p,narrative,conflicts){
    if(!conflicts?.length)return narrative;
    const canonical=v=>fold(v).replace(/[.!?…]+$/u,'');
    const quotes=new Set(conflicts.map(x=>canonical(x.quote)).filter(Boolean));
    const filter=v=>{
        if(typeof v!=='string')return v;
        const lines=v.split(/(?<=[.!?…])\s+|\r?\n/u);
        const kept=lines.filter(line=>!quotes.has(canonical(line)));
        return kept.length===lines.length?v:kept.join(' ').trim();
    };
    const log=filter(p.log);
    if(p.log&&typeof p.log==='string'&&log!==p.log){
        if(log)p.log=log;
        else {
            const c=conflicts[0];
            p.log='Сведения требуют сверки с карточкой «'+c.name+'» по полю «'+c.key+'».';
            p.log_who=[];p.log_tags=[];p.log_pin=false;p.log_imp=1;
        }
    }
    for(const key of ['npc_knows','lore_add','anchor_add']){
        if(!p[key])continue;
        const array=Array.isArray(p[key]);
        const kept=[];
        for(const row of array?p[key]:[p[key]]){
            if(typeof row==='string'){
                const value=filter(row);
                if(value)kept.push(value);
                continue;
            }
            if(!row||typeof row!=='object')continue;
            const entry={...row};
            let valid=true;
            for(const k of ['fact','text','s','v']){
                if(typeof entry[k]!=='string'||!entry[k])continue;
                entry[k]=filter(entry[k]);
                if(!entry[k])valid=false;
            }
            if(valid)kept.push(entry);
        }
        if(!array&&!kept.length)delete p[key];
        else p[key]=array?kept:kept[0];
    }
    return filter(narrative);
}
