import {esc, shortEntityLabel} from './utils.js';
import {memoryKey} from './memory-context.js';
import {fieldLabels,selectedQuotes} from './chronicle.js';
import {historyBatch,pickedNumbers} from './chronicle-history.js';
import {SECRET_STATUSES,renderSecretsHtml} from './secrets.js';

const copy={
    anchors:['Якоря','fa-star','Добавить якорь','Клятвы, переломные события и ходы важности 4–5. Рассказчику передаётся только подходящая часть списка.','Событие, участник, дата или место'],
    lore:['Канон мира','fa-book','Добавить факт','Законы, география и обычаи. Ключевые слова помогают вспомнить факт в нужной сцене.','Факт или ключевое слово'],
    secrets:['Журнал тайн и дедукции','fa-mask','Новая тайна','Тайны, подозрения и улики. Персонаж может найти улику и ещё не знать разгадки.','Тайна, улика или имя']
};
const origin=row=>({auto:'Авто',history:'Из истории',manual:'Вручную'})[row.originType]||'';
const small=(act,icon,i,title,label='')=>`<button type="button" class="hw-cmd-fill" data-chron="${act}" data-i="${i}" title="${esc(title)}" aria-label="${esc(title)}"><i class="fa-solid fa-${icon}"></i>${label?` ${esc(label)}`:''}</button>`;
const pills=(pairs,selected)=>`<div class="hw-mx-bar hw-chron-filters">${pairs.map(([id,label])=>
    `<button type="button" data-chron="filter" data-filter="${id}" aria-pressed="${selected===id}" class="${selected===id?'on':''}">${esc(label)}</button>`).join('')}</div>`;
const searchKey=s=>memoryKey(s).replace(/ё/gu,'е');
function rowHtml(k,row,i,active,sub){
    const isAnchor=k==='anchors',inactive=isAnchor&&!active(row);
    const by=origin(row),date=row.t?esc(row.t):'';
    const title=isAnchor?`★ ${date||'Без даты'}${row.loc?' · '+esc(row.loc):''}`:esc(row.title);
    const action=isAnchor?(inactive?small('confirm','check',i,'Подтвердить как самостоятельную запись','Подтвердить'):'')
        :small('always','thumbtack',i,'Переключить способ отбора',row.always?'Всегда':'По ключам');
    const names=isAnchor?(row.who||[]).map(shortEntityLabel):row.keys||[];
    return `<article class="hw-diff-card">
        <div class="hw-diff-hd"><b>${title}</b><span class="hw-sv-btns">${action}
        ${small('edit','pen',i,'Изменить запись')}${small('del','trash-can',i,'Удалить запись')}</span></div>
        ${inactive?'<div class="hw-chron-caution">Источник изменён или недоступен. Запись исключена из контекста.</div>':''}
        ${isAnchor||row.title!==row.text?`<div class="hw-diff-row">${esc(sub(isAnchor?row.s:row.text))}</div>`:''}
        ${names.length?`<div class="hw-mx-tags">${names.map(n=>`<span class="hw-mx-tag">${esc(n)}</span>`).join('')}</div>`:''}
        <small class="hw-chron-origin">${[esc(by),isAnchor?'':date].filter(Boolean).join(' · ')}</small>
    </article>`;
}
export function renderChronicle({st,tab,query,filter,limit,s,sub,active}){
    const [title,icon,add,description,placeholder]=copy[tab];
    const enabled=tab==='secrets'?s.modSecrets!==false:s.modLore!==false;
    const blurb=enabled?description:`Автозапись и подсказки отключены. Включите «${tab==='secrets'?'Журнал тайн':'Канон мира и якоря'}» в настройках этой игры.`;
    const search=searchKey(query);
    const rows=st[tab]||[];
    const header=`<div class="hw-chron-intro"><div class="hw-diff-hd"><b>${title}</b>
        <span class="hw-chron-badge${enabled?'':' off'}">${enabled?'Автозапись при учёте':'Вручную'}</span></div>
        <div>${blurb}</div></div>
        <div class="hw-ed-scnbar"><button type="button" class="menu_button hw-text-action hw-mb-primary" data-chron="add"><i class="fa-solid ${icon}"></i> ${add}</button>
        <button type="button" class="menu_button hw-text-action" data-chron="history" title="По ответам рассказчика, ходам и архиву. Подбор без запроса к модели"><i class="fa-solid fa-clock-rotate-left"></i> Дополнить из истории</button></div>
        <input type="text" data-mq="1" class="text_pole hw-ws-inp" value="${esc(query)}" placeholder="${placeholder}" aria-label="${placeholder}">`;
    let body;
    if(tab==='secrets'){
        const filters=[['all','Все'],...SECRET_STATUSES.map(x=>[x.id,x.label])];
        body=pills(filters,filter)+renderSecretsHtml(rows,filter,query,limit);
    }else{
        const anchor=tab==='anchors';
        const list=rows.map((row,i)=>({row,i})).reverse().filter(({row:r})=>{
            if(filter==='inactive'&&active(r)||filter==='always'&&!r.always)return false;
            if(filter==='auto'&&r.originType!=='auto')return false;
            if(filter==='manual'&&r.originType!=='manual')return false;
            return !search||searchKey([r.title,r.s,r.text,r.t,r.loc,...(r.who||r.keys||[])].join(' ')).includes(search);
        });
        const extra=anchor?['inactive','Без источника']:['always','Всегда'];
        body=pills([['all','Все'],['auto','Авто'],['manual','Вручную'],extra],filter)
            +`<div class="hw-diff-list">${list.slice(0,limit).map(({row,i})=>rowHtml(tab,row,i,active,sub)).join('')||
                `<p class="hw-ed-note">${search||filter!=='all'?'Нет подходящих записей.':'Здесь пока нет записей. Можно проверить прошлые ходы.'}</p>`}</div>`
            +(list.length>limit?`<button type="button" class="menu_button hw-text-action" data-mact2="more">Показать ещё (${list.length-limit})</button>`:'');
    }
    return `<section class="hw-chron">${header}${body}</section>`;
}
const hints={lore:'Для канона ищи постоянные свойства мира, законы и географию.',anchors:'Для якорей ищи важные решения, клятвы и последствия.',secrets:'Отмечай только сведения, которые должны остаться тайной. Знающие не назначаются автоматически.'};
const titleFor=(item)=>[item.source.t,item.source.loc,Number.isInteger(item.source.chatIdx)?'Сообщение №'+(item.source.chatIdx+1):
    item.source.src==='prev_vol'?'Прошлый том':'Запись истории',item.source.hidden?'Скрыт через /hide':''].filter(Boolean).join(' · ');
const quoteLabel=(item,checked)=>`<label class="hw-diff-card hw-chron-choice">
    <input type="checkbox" data-h-quote="${item.id}" ${checked?'checked':''}>
    <span><b>${esc(titleFor(item))}</b><span class="hw-diff-row">${esc(item.value)}</span></span></label>`;
const linesHtml=(list,chosen)=>list.map(item=>quoteLabel(item,chosen.has(item.id))).join('');
const action=(key,title)=>`<button type="button" class="menu_button hw-text-action" data-h-action="${key}">${title}</button>`;
export function previewHtml(section,changes,stats,quotes=[]){
    const checked=stats?`<div class="hw-h-summary">Проверено ответов <b>${stats.answers}</b> (из них скрытых <b>${stats.hidden}</b>) · Ходов <b>${stats.log}</b> · Записей архива <b>${stats.archive}</b>
        <details><summary>Как прошёл подбор</summary>Связано с ответами · ${stats.linked}. Объединено повторов · ${stats.duplicates}.
        Пропущено устаревших или неоднозначных источников · ${stats.stale}. Смешанных записей без отдельного ответа · ${stats.mixed}.
        Существующие записи повторно не добавляются. Векторный индекс не требуется.</details></div>`:'';
    const list=changes.length?`<p>Проверь найденное и сними лишние отметки. Запись произойдёт только после подтверждения.</p>
        <div class="hw-diff-list">${changes.map(({row:r,index},i)=>`<label class="hw-diff-card hw-chron-choice">
        <input type="checkbox" data-pick="${i}" checked>
        <span><b>${esc([index>=0?'Дополнение':'',r.t,r.title===(r.text||r.desc)?'':r.title||r.loc].filter(Boolean).join(' · '))}</b>
        <span class="hw-diff-row">${esc([r.s||r.text||r.desc,...(r.clues||[])].join(' · '))}</span></span></label>`).join('')}</div>`:
        `<p>${stats&&!stats.answers&&!stats.log&&!stats.archive?'В этой игре пока нет ответов или сохранённых ходов.':
        'Новых однозначных записей нет. Подходящие факты могли уже попасть в этот раздел.'} ${quotes.length?'Можно выбрать цитату из текста.':'Можно добавить запись вручную в самом разделе.'}</p>`;
    return `<h3>${fieldLabels[section]} · из истории (${changes.length})</h3>${checked}${list}
        ${quotes.length?`<details class="hw-h-extras" ${changes.length?'':'open'}>
        <summary>Другие фрагменты · ${quotes.length}</summary>
        <p>${hints[section]} Цитаты сохраняются дословно. Фильтр не сбрасывает выбор.</p>
        <input class="text_pole hw-ws-inp" data-h-search type="search" aria-label="Поиск по фрагментам" placeholder="Слово, место или дата">
        <div class="hw-h-nav" data-h-nav></div>
        <div data-h-picked></div>
        <details class="hw-h-assist"><summary>Подбор с ИИ по запросу</summary>
            <p>Каждое нажатие отправляет следующую группу цитат из результатов поиска через профиль учёта. Если профиль не задан, используется основная модель. Запрос может стоить денег. ИИ только отмечает цитаты.</p>
            ${quotes.some(q=>q.source.hidden)?`<label class="hw-chron-choice"><input type="checkbox" data-h-hidden><span>Включить в запрос ИИ скрытые ответы (/hide)</span></label>`:''}
            <div class="hw-h-nav"><span data-h-cost></span>${action('ask','Подобрать с ИИ')}</div>
            <div role="status" data-h-state></div>
        </details>
        <div data-h-list class="hw-diff-list"></div>
        <div class="hw-h-nav" data-h-pages></div></details>`:''}`;
}

// Список цитат постраничный. Выбор хранится отдельно от результатов фильтра.
// Закрытие окна отменяет выполняющийся запрос и запрещает позднюю запись.
export function bindHistoryPicker(el,section,quotes,{valid,limit,ask}){
    const chosen=new Set(),processed=new Set();
    const search=el.querySelector('[data-h-search]');
    const controller=new AbortController();
    const closed=()=>controller.signal.aborted;
    const api={close:()=>controller.abort(),selection:()=>selectedQuotes(section,quotes.filter(q=>chosen.has(q.id)))};
    if(!search||!quotes.length)return api;
    const get=key=>el.querySelector(`[data-h-${key}]`);
    const allowHidden=get('hidden');
    const askBtn=el.querySelector('[data-h-action="ask"]');
    let page=0,filtered=quotes,pending=false,batch;
    const size=12;
    const refresh=()=>{
        const items=filtered.slice(page*size,(page+1)*size);
        get('list').innerHTML=linesHtml(items,chosen)||'<p>Совпадений нет. Измени или очисти поиск.</p>';
        get('nav').innerHTML=`<span>Найдено · ${filtered.length}</span><b>Отмечено цитат · ${chosen.size}</b>`+(chosen.size?action('clear','Снять отметки цитат'):'');
        get('picked').innerHTML=chosen.size?`<details><summary>Проверить выбранные цитаты (${chosen.size})</summary><div class="hw-diff-list">${linesHtml(quotes.filter(q=>chosen.has(q.id)),chosen)}</div></details>`:'';
        get('pages').innerHTML=(page?action('back','Назад'):'')+(filtered.length>size?`<span>${page+1} / ${Math.ceil(filtered.length/size)}</span>`:'')+
            ((page+1)*size<filtered.length?action('next','Далее'):'');
        const eligible=filtered.filter(q=>!processed.has(q.id)&&!chosen.has(q.id));
        const pool=eligible.filter(q=>!q.source.hidden||allowHidden?.checked);
        batch=historyBatch(section,pool,limit);
        get('cost').textContent=batch.ids.length?`В запросе · ${batch.ids.length} из ${pool.length} · вход ≈ ${batch.tokens} ток. · ответ до 600 ток.`:
            pool.length?'Для следующего фрагмента недостаточно контекста.':eligible.length?'Остались только скрытые ответы.':'Все подходящие цитаты уже проверены или выбраны.';
        askBtn.disabled=pending||!batch.ids.length;
    };
    search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();}});
    search.addEventListener('input',()=>{
        const key=memoryKey(search.value).replace(/ё/g,'е');
        filtered=quotes.filter(q=>q.search.includes(key));page=0;refresh();
    });
    el.addEventListener('change',e=>{
        if(e.target===allowHidden){refresh();return;}
        const id=Number(e.target?.dataset?.hQuote);
        if(!quotes[id-1])return;
        if(e.target.checked)chosen.add(id);else chosen.delete(id);
        const show=get('picked').querySelector('details')?.open;
        const pos=get('list').scrollTop;
        refresh();
        get('list').scrollTop=pos;
        if(show&&chosen.size)get('picked').querySelector('details').open=true;
    });
    el.addEventListener('click',async e=>{
        const act=e.target.closest('[data-h-action]')?.dataset.hAction;
        if(!act||closed())return;
        e.preventDefault();e.stopPropagation();
        if(act==='next'||act==='back'){
            page=Math.max(0,Math.min(Math.ceil(filtered.length/size)-1,page+(act==='next'?1:-1)));
            refresh();get('list').scrollTop=0;get('nav').scrollIntoView?.({block:'nearest'});return;
        }
        if(act==='clear'){chosen.clear();refresh();return;}
        if(act!=='ask'||pending||!batch.ids.length)return;
        if(!valid()){get('state').textContent='История изменилась. Открой подбор заново.';return;}
        const sent=batch;
        pending=true;askBtn.disabled=true;
        if(allowHidden)allowHidden.disabled=true;
        get('state').textContent='Идёт подбор. Дождись ответа перед сохранением.';
        try{
            const raw=await ask(sent,controller.signal);
            if(closed())return;
            if(!valid())throw Error('История изменилась. Открой подбор заново.');
            const ids=pickedNumbers(raw,sent);
            sent.ids.forEach(id=>processed.add(id));
            ids.forEach(id=>chosen.add(id));
            get('state').textContent=`Проверено фрагментов · ${sent.ids.length}. ИИ отметил · ${ids.length}.${ids.length?' Проверь выбор выше.':''}`;
        }catch(e){
            if(!closed())get('state').textContent=`Подбор не завершён. ${e?.message||'Проверь техническую модель.'}`;
        }finally{
            pending=false;
            if(allowHidden)allowHidden.disabled=false;
            if(!closed()){
                refresh();
                if(chosen.size)get('picked').querySelector('details').open=true;
            }
        }
    });
    refresh();
    return api;
}
