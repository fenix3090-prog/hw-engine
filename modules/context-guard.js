// Это оценки, а не токенизатор конкретной модели. В журнале только числа.
import {esc} from './utils.js';
export function cost(value){
    const s=String(value??'');
    let t=0;
    for(let i=0;i<s.length;i++){
        const c=s.charCodeAt(i);
        t+=c<=127 ? (c>=48&&c<=57 ? .45 : c>32&&c<65 ? .57 : .32) : c>=1024&&c<=1327 ? .62 : 1.55;
    }
    return Math.ceil(t);
}
const int=x=>Number.isSafeInteger(+x)&&+x>0&&+x<=10000000?+x:0;
const smallest=(...values)=>Math.min(...values.map(int).filter(Boolean));
function windowOf(...candidates){
    const valid=candidates.map(int).filter(n=>n>=512);
    return valid.length?Math.min(...valid):0;
}
function report(context,output,source,options={}){
    const safety=Math.min(4096,Math.max(192,Math.ceil(context*.075)));
    return {context,output,source,safety,inputLimit:Math.max(0,context-output-safety),...options};
}
export function storyLimits(c,available=0){
    const s=c?.chatCompletionSettings||{};
    const output=int(s.openai_max_tokens)||int(c?.maxResponseLength)||4096;
    // Некоторые сборки ST дают в maxContext только остаток после резерва ответа.
    const net=int(c?.maxContext),preset=int(s.openai_max_context);
    const context=windowOf(preset,net+output===preset?0:net);
    const cap=context||windowOf(available)||32768;
    const r=report(cap,output,context?'SillyTavern':available?'перехватчик':'оценка HW');
    if(windowOf(available))r.inputLimit=Math.min(r.inputLimit,Math.max(0,+available-r.safety));
    return r;
}
export function techLimits(c,settings,id,requested){
    const cm=c?.extensionSettings?.connectionManager;
    const pr=Array.isArray(cm?.profiles)?cm.profiles.find(p=>String(p.id)===String(id)):null;
    const own=!id||String(cm?.selectedProfile)===String(id);
    const shared=own?storyLimits(c):null;
    const configured=windowOf(settings.techContext);
    const direct=windowOf(pr?.openai_max_context,pr?.max_context,pr?.context_length,pr?.maxContext,pr?.contextWindow,pr?.settings?.openai_max_context);
    const known=windowOf(direct,own&&shared?.source!=='оценка HW'?shared.context:0);
    const context=windowOf(configured,known)||32768;
    const maxOut=smallest(settings.techOutputCap,pr?.max_output_tokens,pr?.maxOutputTokens,Math.floor(context*.5));
    const wanted=int(requested)||int(settings.maxTokens)||4800;
    return report(context,Math.min(wanted,maxOut),known&&known<=context?(direct===context?'профиль':'SillyTavern'):configured?'настройка HW':'оценка HW',{wanted});
}
export function inspect(messages,limits){
    const input=messages.reduce((n,m)=>n+cost(m.content)+10,8);
    return {...limits,input,room:limits.inputLimit-input,bytes:new TextEncoder().encode(JSON.stringify(messages)).length};
}
export function fitTech({messages,limit,limits,compact,fallback,track,minOutput}){
    let route='обычный';
    const analyze=()=>{
        let stats=inspect(messages,limits(limit));
        // Только для явно разрешённых задач. Сначала пробуем сохранить весь
        // ввод вместе с запасом контекста и достаточно большим полным ответом.
        const floor=int(minOutput), requested=stats.output, available=requested+stats.room;
        if(stats.room<0&&floor&&available>=Math.max(1024,floor)){
            const smaller=inspect(messages,limits(available));
            if(smaller.room>=0&&smaller.output>=Math.max(1024,floor)&&smaller.output<requested){
                stats={...smaller,wanted:stats.wanted??requested,reserveBefore:requested};
            }
        }
        track?.({...stats,route});return stats;
    };
    let stats=analyze();
    if(stats.room<0&&compact){
        messages=compact();route='сжатый';stats=analyze();
    }
    if(stats.room<0&&fallback){
        messages=fallback();route='краткие строки';stats=analyze();
    }
    if(stats.room<0){
        throw Object.assign(Error('До отправки · вход ≈ '+stats.input+', доступно '+stats.inputLimit+
            '. Сократи текущий текст или проверь размер контекста в HW и профиле. Данные не отправлены.'),{kind:'preflight',techFailure:true});
    }
    return {messages,limit:stats.output,route};
}
// Отбор целых строк только в копии промпта. Не разрезаем теги и значения полей.
export function wholeLines(text,max,query=''){
    if(max<=0)return '';
    if(cost(text)<=max)return text;
    const words=String(query).toLowerCase().match(/[а-яёa-z]{4,}/g)?.slice(-20)||[];
    const requested=new Set((String(query).toLowerCase().replaceAll('ё','е').match(/[\p{L}\d]{3,}/gu)||[]).slice(-80));
    const lines=String(text).split('\n'),groups=[];
    let group;
    for(let i=0;i<lines.length;i++){
        const s=lines[i].trim();if(!s){group=null;continue;}
        // wholeLines may run twice. Even if the first pass removed blank lines,
        // never give one card's fields to the preceding character.
        if(s.startsWith('### '))group=null;
        const low=s.toLowerCase(),hit=words.some(w=>low.includes(w));
        const field=low.match(/^- ([^:\n]{2,100}):/u)?.[1];
        const explicit=field&&field.replaceAll('ё','е').split(/[^\p{L}\d]/u).some(w=>requested.has(w));
        const fxHot=/(?:активные механики|текущий этап|текущая фаза|базовое состояние|актуальная особенность|нерушимые правила|установки и внушения|полные инструкции эффектов|активные якоря поведения|активные влияния|\[(?:внушение|установка|закладка|приказ|запрет|триггер|эффект|руна|печать|чары|метка|био-свойство|проклятие)\s*:)/i.test(s);
        const memHot=/(?:личная память npc|недавние события сцены|несгораемые якоря истории|ручные исправления|знания и источники|значимые события|связи с другими|отношение к герою|мысли и мотивы|личные наблюдения|со слов:|подозрения:|история близости|причины доверия|причины недоверия|границы:|✓\s*\[?узнал)/i.test(s);
        const identity=/^- (?:описание и (?:возраст|роль|семья|прошлое)|внешность(?: и параметры| и приметы)?|возраст|телосложение):/iu.test(s);
        const score=(explicit?12:0)+(identity?5:0)+(hit?6:0)+(fxHot?10:0)+(memHot?8:0)+(/(?:текущий адрес|время:|локация|состояние и место|экипировка:|одежда:|внешность и параметры:|описание и возраст:|описание и семья:|возраст:|личные цели|обязательств|реестр hw|характер и мировоззрение|место героя)/i.test(s)?5:0);
        if(!group){group={index:i,title:s,n:cost(s)+1,score:i===0?100:score,rows:[]};groups.push(group);}
        else {group.score=Math.max(group.score,score);group.rows.push({index:i,n:cost(s)+1,score});}
    }
    const keep=new Set();
    let left=max;
    // Choose rows across cards. One long card must not displace a requested
    // field in a different one. Every selected row pays for its own header once.
    const candidates=[];
    for(const g of groups){
        if(!g.rows.length)candidates.push({group:g,index:g.index,n:g.n,score:g.score});
        else for(const row of g.rows)candidates.push({...row,group:g});
    }
    for(const {group:g,index,n} of candidates.sort((a,b)=>b.score-a.score||b.group.score-a.group.score||a.index-b.index)){
        const price=n+(index!==g.index&&!keep.has(g.index)?g.n+1:0);
        if(price>left)continue;
        keep.add(g.index);
        keep.add(index);
        left-=price;
    }
    if(lines[0].startsWith('[ПАМЯТЬ РАССКАЗЧИКА')&&keep.size<2)return '';
    return lines.filter((_,i)=>keep.has(i)).join('\n');
}
export function narrativeCapacity(limits,other,tail){
    const fixed=other.reduce((n,s)=>n+cost(s)+(s?10:0),0);
    const history=tail.reduce((n,m)=>n+cost(m.mes)+10,0);
    const newest=tail.slice(-2).reduce((n,m)=>n+cost(m.mes)+10,0);
    const external=Math.min(8192,Math.ceil(limits.inputLimit*.17));
    const room=Math.max(0,limits.inputLimit-external-fixed-Math.max(newest,Math.min(history,Math.ceil(limits.inputLimit*.4)))-32);
    const cap=Math.min(room,Math.floor(limits.inputLimit*.48));
    return {fixed,history,external,cap};
}
export function trimNarrative(limits,state,mem,other,tail,scene){
    const {fixed,history,external,cap}=narrativeCapacity(limits,other,tail);
    const stateCap=Math.max(0,cap-Math.min(cost(mem),Math.floor(cap*.30)));
    const trimmed=wholeLines(state,stateCap,scene);
    const spare=cap-cost(trimmed);
    const memory=wholeLines(mem,spare,scene);
    const input=fixed+cost(trimmed)+cost(memory)+history+32;
    return {state:trimmed,memory,stats:{...limits,external,history,input,room:limits.inputLimit-input-external,
        reduced:state!==trimmed||memory!==mem,fixed,hw:input-history}};
}
// Размер последнего пакета Chat Completion до серверных преобразований. Не читаем ключи, не пишем текст.
export function packet(raw,observe){
    if(typeof raw!=='string'||!raw.includes('"messages"'))return;
    const data=JSON.parse(raw);
    if(!Array.isArray(data.messages))return;
    let media=false;
    const messages=data.messages.map(m=>{
        const text=Array.isArray(m?.content)?m.content.map(x=>{
            if(typeof x==='string')return x;
            if(typeof x?.text==='string')return x.text;
            media=true;return '';
        }).join(' '):typeof m?.content==='string'?m.content:'';
        return {content:text+(m?.tool_calls?JSON.stringify(m.tool_calls):'')};
    });
    observe?.(messages);
    const output=int(data.max_completion_tokens)||int(data.max_tokens);
    const input=messages.reduce((n,m)=>n+10+cost(m.content),8)+cost(JSON.stringify([data.tools,data.response_format,data.json_schema]));
    return {input,output,media,bytes:new TextEncoder().encode(raw).length,count:messages.length};
}
export function summary(story,tech,latest){
    const item=(name,x)=>'<section class="hw-ctx-row"><b>'+name+' · '+x.context+'</b> ('+esc(x.source)+')'+
        '<br>Ответ '+x.output+(x.wanted>x.output?' из '+x.wanted:'')+(x.reserveBefore?' (резерв уменьшен для сохранения входа)':'')+' · запас '+x.safety+(x.external?' · другие вставки '+x.external:'')+
        (x.input!=null?'<br>Вход ≈ '+x.input+' · '+(x.room<0?'<b>не хватает ≈ '+(-x.room)+'</b>':'свободно ≈ '+x.room)+
        (x.route?' · '+esc(x.route):'')+(x.reduced?' · HW сократил вставки':'')+(x.bytes?' · сообщения '+Math.ceil(x.bytes/1024)+' КиБ':''):'<br>Оценка входа появится при запросе')+'</section>';
    return '<details class="hw-ctx" open><summary>Контекст API · оценка перед отправкой</summary>'+
        item('Рассказчик',story)+item('Технический запрос',tech)+
        (latest?'<p>Последний пакет Chat Completion в этой вкладке, включая другие расширения · '+latest.count+
        ' сообщений · ≈ '+latest.input+' входных · лимит ответа '+(latest.output||'не указан')+' · '+Math.ceil(latest.bytes/1024)+' КиБ'+(latest.media?' · без цены изображений':'')+'</p>':'')+
        '<small>У рассказчика показана история до отбора SillyTavern. При нехватке места часть истории может выпасть. Последний пакет может относиться к другой задаче. Оценка HW не подтверждает лимит провайдера. Для отдельного профиля проверь окно в настройках HW. Историю и книги это не меняет.</small></details>';
}

// Пока нет подтверждённой сводки, выбор глубины остаётся за SillyTavern.
export function historyCut(list,start,stats){
    if(stats.room>=0)return start;
    let used=0,keep=list.length,limit=Math.max(0,stats.inputLimit-stats.external-stats.hw-1);
    for(let i=list.length-1;i>=start;i--){
        const n=cost(list[i].mes)+10;
        if(used+n>limit&&keep<=list.length-2)break;
        used+=n;keep=i;
    }
    if(keep>start&&!list[keep]?.is_user&&list[keep-1]?.is_user){
        if(used+cost(list[keep-1].mes)+10<=limit)keep--;
        else if(keep<list.length-2)keep++;
    }
    return keep;
}
