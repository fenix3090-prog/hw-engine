import {esc} from './utils.js';
import {stale} from './transfer-draft.js';
import {prepareFull} from './full-transfer.js';
import {analyze,batchFull} from './full-analysis.js';

const drafts=new WeakMap();
export async function reviewFull(api,c,st,archive,rules,only,current){
    const prep=prepareFull(st,api,archive,rules,only);
    const profile=prep.units.length?api.profile():null;
    if(prep.units.length&&!profile?.id)throw Error('Для сложных записей выбери технический профиль в «Модели и отыгрыш». Рассказчик не вызывался. Данные не изменены.');
    const check=()=>current()&&(!profile||api.profile()?.stamp===profile.stamp&&api.profile()?.id===profile.id);
    const valid=()=>check()&&prep.valid(st);
    if(!valid())throw Error(stale);
    const jobs=batchFull(prep.units,profile?.limits);
    let entry=drafts.get(st);
    if(!entry||entry.id!==profile?.id||entry.stamp!==profile?.stamp){
        entry={id:profile?.id,stamp:profile?.stamp,cache:new Map()};drafts.set(st,entry);
    }
    const cache=entry.cache,needed=jobs.filter(j=>!cache.has(JSON.stringify([j.system,j.user])));
    const total=k=>needed.reduce((n,j)=>n+j.estimate[k],0);
    if(needed.length){
        const el=document.createElement('div');
        el.className='hw-ledger hw-manual hw-auto';
        el.innerHTML='<header><strong>Полный переход с ИИ</strong><small>Платный разбор · '+esc(profile.name)+'</small></header>'+
            '<p>Проверено карточек · '+prep.checked+'. Нужен разбор ИИ · '+prep.sources.length+' полей, '+prep.units.length+' фрагментов. Личные поля · '+prep.sources.filter(x=>x.priv).length+'.</p>'+
            '<div class="hm-hint">Запросов · '+needed.length+' из '+jobs.length+'<br>Оценка входа · '+total('input').toLocaleString('ru-RU')+' токенов<br>Суммарный предел ответов · '+total('output').toLocaleString('ru-RU')+' токенов за один проход.</div>'+
            '<p>Выбранная модель получит имена и тексты разбираемых полей, в том числе личные сведения взрослых персонажей. История чата и книги не отправляются. При неверном формате возможен один повтор на пакет. Тогда расход на этот пакет может удвоиться.</p>'+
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
    try{
        moves=await analyze(jobs,(job,signal)=>api.ask(job,signal,profile.id,check),valid,ctrl.signal,(i,n,retry)=>{
            const label=box.querySelector('span');
            if(label)label.textContent='Полный переход · '+i+' из '+n+(retry?' · проверка формата, повтор':'');
        },cache);
    }finally{box.remove();}
    const plan=prep.finish(moves);
    return {plan,check,clear:()=>drafts.delete(st)};
}
