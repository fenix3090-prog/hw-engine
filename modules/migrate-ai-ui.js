import {sources,makeBatches,readLines,reviewFacts,applyFacts} from './migrate-ai.js';
import {autoSources,incomplete} from './transfer-fields.js';
import {esc} from './utils.js';

const accepted=x=>x===true||x===1;
const btn=(a,t)=>'<button type="button" class="hl-btn" data-ma="'+a+'">'+esc(t)+'</button>';
const main=(heading,note)=>{
    const el=document.createElement('div');
    el.className='hw-ledger hw-migrate-ai';
    el.innerHTML='<header><strong>'+esc(heading)+'</strong><small>'+esc(note)+'</small></header>';
    return el;
};
const popup=(c,root,ok,read=false)=>c.callGenericPopup(root,read?c.POPUP_TYPE.TEXT:c.POPUP_TYPE.CONFIRM,'',{
    wide:true,large:true,allowVerticalScrolling:true,okButton:ok,cancelButton:'Отмена'
});
const all=(root,sel)=>Array.from(root.querySelectorAll(sel));
const picked=(root,attr)=>new Set(all(root,'input[data-'+attr+']').filter(x=>x.checked).map(x=>Number(x.dataset[attr])));
const stopped=()=>Error('Игра или технический профиль изменились. Результаты не записаны.');
function byCard(records){
    const map=new Map();
    for(const row of records){
        if(!map.has(row.who))map.set(row.who,[]);
        map.get(row.who).push(row);
    }
    return map;
}
export async function chooseSources(c,records,profile,limits,backup,only){
    const empty=!!records[0]?.targets;
    const root=main(empty?'Заполнить пустые поля с ИИ':'Перенести с ИИ','Технический профиль · '+profile);
    if(empty)root.innerHTML+='<p>Только пустые поля памяти и профиля. Основание ищем по смыслу во всех выбранных описаниях той же карточки. Силы и личные реестры доступны в обычном переносе.</p>';
    root.innerHTML+='<p>Выбери карточки или отдельные поля. Разбор платный. Модели передаются имена, названия и выбранный текст, а также инструкция. История чата и книги не отправляются. Длинные тексты делятся на части.</p>'+
        '<div class="hl-bar">'+btn('backup','Скачать копию чата JSONL')+btn('all','Выбрать все обычные поля')+btn('clear','Снять всё')+'</div>'+
        '<details class="hl-box"><summary>Инструкция для ИИ и мои уточнения</summary><p>Разобрать каждый фрагмент до конца, выделить все самостоятельные факты, сверить каждое предложение с цитатой. Отделить знания от услышанного и подозрений, видимый ранг от настоящего. Запрещены домыслы и удаление данных.</p>'+
        '<label>Добавить пожелания<textarea class="text_pole" rows="3" maxlength="750" data-custom placeholder="Например, не объединяй обещания разным людям. Сохрани условия и даты."></textarea></label></details>'+
        '<p>Сейчас видны текстовые поля. Служебные шкалы, скрытые разделы и ярлыки исключены. Личные поля с отметкой «18+» выбираются отдельно. Проверь текст перед отправкой.</p>'+
        '<div class="hma-total" data-total aria-live="polite"></div>'+
        [...byCard(records)].map(([name,items])=>'<details class="hl-box" '+(only?'open':'')+'><summary>'+esc(name)+' · '+items.length+'</summary>'+
            (empty?'<small>Куда можно добавить · '+esc(items[0].targets.join(' · '))+'</small>':'')+
            '<div class="hl-bar">'+btn('one','Обычные поля карточки')+btn('none','Снять в карточке')+'</div>'+
            items.map(x=>'<div class="hma-field"><label class="hl-proposal"><input type="checkbox" data-src="'+x.id+'" '+(only&&!x.sensitive?'checked':'')+'><span>'+esc(x.k)+(x.sensitive?' · 18+':'')+'<small>'+x.text.length+' симв.</small></span></label>'+
                '<details><summary>Посмотреть текст</summary><p>'+esc(x.text)+'</p></details></div>').join('')+'</details>').join('');
    const read=()=>{
        const ids=picked(root,'src'),selected=records.filter(x=>ids.has(x.id));
        const jobs=makeBatches(selected,root.querySelector('[data-custom]')?.value?.trim()||'',limits);
        const bad=jobs.some(x=>x.estimate.room<0);
        const estimate='Полей · '+selected.length+'  /  запросов · '+jobs.length+'  /  вход ≈ '+jobs.reduce((a,x)=>a+x.estimate.input,0)+' ток.  /  суммарный предел ответа · '+jobs.length*limits.output+' ток.';
        const n=root.querySelector('[data-total]');
        if(n)n.textContent=estimate+(bad?' Не помещается в контекст профиля.':'');
        return {jobs,selected,estimate,bad};
    };
    root.addEventListener('input',read);
    root.addEventListener('change',read);
    root.addEventListener('click',ev=>{
        const b=ev.target.closest('[data-ma]');if(!b)return;
        const a=b.dataset.ma;
        if(a==='backup'){backup(c);return;}
        const r=a==='one'||a==='none'?b.closest('details'):root;
        for(const x of all(r,'input[data-src]')){
            if(['none','clear'].includes(a))x.checked=false;
            else if(!records[+x.dataset.src]?.sensitive)x.checked=true;
        }
        read();
    });
    read();
    if(!accepted(await popup(c,root,'Проверить объём')))return;
    const selection=read();
    if(!selection.jobs.length)throw Error('Поля не выбраны. Запросов не было.');
    if(selection.bad)throw Error('Не хватает контекста технического профиля. Запросов не было.');
    const check=main('Подтвердить платный разбор',profile);
    check.innerHTML+='<p>'+esc(selection.estimate)+'</p><p>Отправка по очереди, без автоматических повторов. Сначала увидишь предложения, затем сможешь выбрать, что записать.</p>'+
        '<details class="hl-box"><summary>Проверить отправляемые данные</summary>'+
        selection.jobs.map((x,i)=>'<details><summary>Запрос '+(i+1)+'</summary><p>'+esc(x.system)+'\n'+esc(x.user)+'</p></details>').join('')+'</details>';
    if(accepted(await popup(c,check,'Отправить · '+selection.jobs.length)))return selection;
}
export async function runBatches(jobs,ask,valid,signal,progress){
    const responses=[];
    let problem='',invalid=0;
    for(const [i,job] of jobs.entries()){
        if(!valid())throw stopped();
        if(signal.aborted){problem='Остановлено по твоему запросу.';break;}
        progress(i+1,jobs.length);
        try{
            const raw=await ask(job,signal);
            const result=readLines(raw);
            invalid+=result.invalid;
            responses.push({job,data:result.data});
        }catch(e){
            if(!valid())throw stopped();
            problem=signal.aborted?'Остановлено по твоему запросу.':String(e.message||'Ошибка запроса').slice(0,350);
            break;
        }
    }
    if(!valid())throw stopped();
    return {responses,problem,invalid};
}
// Highlight only verified, literal excerpts. A quotation can overlap another one.
// Unmarked text is preserved, not treated as an error or as a new fact.
function quoted(text,facts){
    const ranges=[];
    for(const fact of facts){
        if(!fact.quote)continue;
        const start=text.indexOf(fact.quote);
        if(start>=0)ranges.push([start,start+fact.quote.length]);
    }
    let html='',pos=0;
    for(const [a,b] of ranges.sort((x,y)=>x[0]-y[0])){
        if(b<=pos)continue;
        if(a>pos)html+=esc(text.slice(pos,a));
        html+='<mark>'+esc(text.slice(Math.max(a,pos),b))+'</mark>';
        pos=b;
    }
    return html+esc(text.slice(pos));
}
export function reviewMarkup(plan,selected,result,jobCount){
    const byId=new Map();
    for(const row of plan.out){
        if(!byId.has(row.sourceId))byId.set(row.sourceId,[]);
        byId.get(row.sourceId).push(row);
    }
    const warnings=[...new Set(plan.rejected)];
    return (result.problem?'<p class="hl-alert">'+esc(result.problem)+' Остальные запросы остановлены. Проверь частичный результат.</p>':'')+
        '<p>Обработано запросов · '+result.responses.length+' из '+jobCount+'. Предложений · '+plan.out.length+'. Полей без новых распознанных данных · '+plan.remaining.length+'.</p>'+
        '<p>Проверь каждую цитату. Даже если найден один факт, другие сведения могли остаться в исходном поле. В исходном тексте подсвечены дословные цитаты для предложений ИИ. Остальной текст сохраняется. Пустая отметка ничего не меняет.</p>'+
        (warnings.length||result.invalid?'<details class="hl-box"><summary>Отклонено строк · '+(plan.rejected.length+result.invalid)+'</summary><p>Нет точной цитаты, ответ оборвался или есть конфликт с действующей записью.</p>'+warnings.map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':'')+
        '<div class="hl-bar">'+btn('all','Выбрать все без конфликтов')+btn('clear','Снять всё')+'</div><div class="hma-total" data-total aria-live="polite"></div>'+
        [...byCard(selected)].map(([name,items],i)=>'<details class="hl-box" '+(!i?'open':'')+'><summary>'+esc(name)+' · '+items.reduce((s,x)=>s+(byId.get(x.id)?.length||0),0)+'</summary><div class="hl-bar">'+btn('one','Выбрать в карточке')+btn('none','Снять в карточке')+'</div>'+
            items.map(src=>{
                const facts=byId.get(src.id)||[];
                return '<section><details><summary>'+esc(src.k)+' · '+facts.length+' · исходный текст</summary><p>'+quoted(src.text,facts)+'</p></details>'+
                    (!facts.length?'<small>Нет новых предложений. Поле сохранено.</small>':'')+
                    facts.map(x=>'<label class="hl-proposal"><input type="checkbox" data-fact="'+x.id+'"><span><small>'+(x.conflict?'Проверь варианты · ':'')+(x.local?'Локальный разбор':'ИИ')+'</small><b>'+esc(x.text)+'</b>'+
                        (x.previous?'<small>Уже записано · '+esc(x.previous)+'</small>':'')+
                        (x.quote?'<small>«'+esc(x.quote)+'»</small>':'')+'</span></label>').join('')+'</section>';
            }).join('')+'</details>').join('');
}
async function chooseChanges(c,plan,selected,result,total){
    const root=main('Проверить перенос','Изменения ещё не записаны');
    root.innerHTML+=reviewMarkup(plan,selected,result,total);
    const count=()=>{const el=root.querySelector('[data-total]');if(el)el.textContent='Выбрано · '+picked(root,'fact').size+' из '+plan.out.length;};
    root.addEventListener('change',ev=>{
        const f=plan.out[Number(ev.target.dataset.fact)];
        if(ev.target.checked&&f?.conflict)for(const x of all(root,'input[data-fact]'))if(x!==ev.target&&plan.out[+x.dataset.fact]?.key===f.key)x.checked=false;
        count();
    });
    root.addEventListener('click',ev=>{
        const b=ev.target.closest('[data-ma]');if(!b)return;
        const a=b.dataset.ma;
        const r=a==='one'||a==='none'?b.closest('details'):root;
        for(const x of all(r,'input[data-fact]'))x.checked=(a==='all'||a==='one')&&!plan.out[+x.dataset.fact].conflict;
        count();
    });
    count();
    if(accepted(await popup(c,root,plan.out.length?'Перенести выбранное':'Закрыть',!plan.out.length)))return picked(root,'fact');
}
export async function aiDialog(api,only='',empty=false){
    const {st,c,valid}=api.context();
    const profile=api.profile();
    if(!profile?.id)throw Error('Выбери технический профиль в «Модели и отыгрыш». Рассказчик не вызван.');
    const check=()=>valid()&&api.profile()?.id===profile.id;
    if(!check())throw stopped();
    const read=state=>empty?autoSources(state,api,only):sources(state,only,api.locked);
    const records=read(st);
    if(!records.length)throw Error(empty?'Нет доступных источников или пустых полей этого типа.':'В текущем выборе нет подходящих текстовых полей.');
    const selected=await chooseSources(c,records,profile.name,profile.limits,api.backup,only);
    if(!selected)return;
    const {jobs,selected:fields}=selected;
    const snapshot=JSON.stringify(records);
    const current=()=>check()&&JSON.stringify(read(api.context().st))===snapshot;
    if(!current())throw stopped();
    const stop=new AbortController(),box=document.createElement('div');
    box.className='hw-ma-progress';
    box.innerHTML='<span role="status"></span>'+btn('stop','Остановить');
    box.addEventListener('click',ev=>{if(ev.target.closest('[data-ma="stop"]'))stop.abort();});
    document.body.appendChild(box);
    let result;
    try{
        result=await runBatches(jobs,(job,signal)=>api.ask(job,signal,profile.id,check),current,stop.signal,(i,n)=>{
            const text=box.querySelector('span');if(text)text.textContent='Разбор с ИИ · '+i+' из '+n;
        });
    }finally{box.remove();}
    const plan=reviewFacts(st,fields,result.responses,api.locked,incomplete);
    const selectedIds=await chooseChanges(c,plan,fields,result,jobs.length);
    if(!selectedIds?.size)return;
    if(!current())throw stopped();
    await api.commit(current,'Перенос с ИИ',draft=>applyFacts(draft,plan,selectedIds));
    api.done(selectedIds.size);
}
