import {esc} from './utils.js';
import {stale} from './transfer-draft.js';
import {prepareFull} from './full-transfer.js';
import {tabProgress} from './full-progress.js';
import {analyze,batchFull,pendingJob} from './full-analysis.js';

const drafts=new WeakMap();
export async function reviewFull(api,c,st,archive,rules,only,current){
    const prep=prepareFull(st,{...api,keepNotes:true},archive,rules,only);
    if(!current())throw Error(stale);
    if(!prep.units.length)return {plan:prep.finish(new Map()),check:current,clear:()=>drafts.delete(st)};
    const profile=api.profile();
    if(!profile?.id)throw Error('Для сложных записей выбери технический профиль в «Модели и отыгрыш». Рассказчик не вызывался. Данные не изменены.');
    const check=()=>current()&&(!profile||api.profile()?.stamp===profile.stamp&&api.profile()?.id===profile.id);
    const valid=()=>check()&&prep.valid(st);
    if(!valid())throw Error(stale);
    const jobs=batchFull(prep.units,profile?.limits);
    const chat=c?.getCurrentChatId?.();
    const scope=profile&&chat!=null&&chat!==''?JSON.stringify([chat,c.groupId,c.characterId,c.chatMetadata?.hw_volume,profile.id,profile.stamp]):'';
    let entry=drafts.get(st);
    if(!entry||entry.scope!==scope||entry.id!==profile?.id||entry.stamp!==profile?.stamp){
        entry={scope,id:profile?.id,stamp:profile?.stamp,cache:new Map()};drafts.set(st,entry);
    }
    const cache=entry.cache,tab=await tabProgress(jobs,cache,scope);
    if(!valid())throw Error(stale);
    const needed=jobs.map(j=>pendingJob(j,cache)).filter(Boolean);
    const reused=prep.units.length-needed.reduce((n,j)=>n+j.rows.length,0);
    const total=k=>needed.reduce((n,j)=>n+j.estimate[k],0);
    if(needed.length){
        const sent=new Set(needed.flatMap(j=>j.rows.map(u=>u.src)));
        const personal=[...sent].filter(s=>s.priv).length;
        const el=document.createElement('div');
        el.className='hw-ledger hw-manual hw-auto';
        el.innerHTML='<header><strong>Полный переход с ИИ</strong><small>Платный разбор · '+esc(profile.name)+'</small></header>'+
            '<p>Проверено карточек · '+prep.checked+'. К отправке · '+sent.size+' полей. '+(personal?'Личные поля · '+personal+'.':'')+'</p>'+
            '<div class="hm-hint">Запросов · '+needed.length+' из '+jobs.length+'<br>Оценка входа · '+total('input').toLocaleString('ru-RU')+' токенов<br>Суммарный предел ответов · '+total('output').toLocaleString('ru-RU')+' токенов за один проход.</div>'+
            (reused?'<p>Уже проверено фрагментов · '+reused+'. Повторно их не отправляем.</p>':'')+
            '<p>'+(tab.available?'Результаты сохраняются в этой вкладке и доступны после обновления страницы при том же чате, профиле и исходных данных.':'Хранилище вкладки недоступно. Для продолжения оставь страницу открытой без перезагрузки.')+'</p>'+
            '<p>Выбранная модель получит имена и тексты разбираемых полей. История чата и книги не отправляются. При ошибках возможен один платный повтор для непроверенных строк. Если результат не читается целиком, возможен повтор всего пакета. Неоднозначный текст останется в карточке или сохранится как справка.</p>'+
            '<p>Сначала появится сводка. Запись и очистка произойдут только после подтверждения. Отмена не возвращает оплату уже выполненных запросов.</p>'+
            '<div class="hl-bar"><button type="button" class="hl-btn" data-copy>Скачать копию чата JSONL</button></div>';
        el.addEventListener('click',ev=>{if(ev.target.closest('[data-copy]')&&valid())api.backup(c);});
        const ok=await c.callGenericPopup(el,c.POPUP_TYPE.CONFIRM,'',{wide:true,allowVerticalScrolling:true,okButton:'Начать платный разбор',cancelButton:'Отмена'});
        if(ok!==true&&ok!==1)return;
    }
    if(!valid())throw Error(stale);
    const ctrl=new AbortController(),box=document.createElement('div');
    box.className='hw-ma-progress';
    box.innerHTML='<span role="status"></span><button type="button" data-halt>Остановить</button>';
    box.addEventListener('click',event=>{if(event.target.closest('[data-halt]'))ctrl.abort();});
    if(needed.length)document.body.appendChild(box);
    let moves;
    const saving=tab.available;
    try{
        moves=await analyze(jobs,(job,signal)=>api.ask(job,signal,profile.id,check),valid,ctrl.signal,(i,n,retry,size)=>{
            const label=box.querySelector('span');
            if(label)label.textContent='Полный переход · '+i+' из '+n+(retry?' · повтор для строк · '+size:'')+(saving&&!tab.available?' · не перезагружай страницу':'');
        },cache,tab.save);
    }catch(e){
        if(saving&&!tab.available)throw Error(e.message+' Не перезагружай страницу. Результаты доступны в памяти вкладки.');
        throw e;
    }finally{box.remove();}
    const plan=prep.finish(moves);
    return {plan,check,clear:()=>{drafts.delete(st);tab.clear();}};
}
