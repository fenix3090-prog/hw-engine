import {getArchiveSync} from './memory-v2.js';
import {motives,habits} from './agency.js';
import {liveWorld} from './life.js';
import {journeys,preferences,types,describe,viewStory} from './story.js';
import {paces,audit} from './play.js';
import {activeArchiveEntry} from './archive-v3.js';
import {esc} from './utils.js';

const tabs={play:'Игра',life:'Мир',story:'История',sources:'Книги',check:'Проверка',branches:'Ветки'};
const btn=(a,t,extra='')=>'<button type="button" data-do="'+a+'" '+extra+'>'+esc(t)+'</button>';
const option=(v,t,yes)=>'<option value="'+esc(v)+'"'+(yes?' selected':'')+'>'+esc(t)+'</option>';
const row=(t,d='')=>'<section><b>'+esc(t)+'</b><small>'+esc(d)+'</small></section>';
const stat=(value,label)=>'<div><strong>'+esc(value)+'</strong><span>'+esc(label)+'</span></div>';
export function playStrip(o,ready) {
    return '<div class="hw-play-strip"><button type="button" data-act="play-hub" title="Открыть управление игрой"><i class="fa-solid fa-compass" aria-hidden="true"></i> Игра · '+esc(paces[o.pace]||paces.normal)+'</button>'+
        '<button type="button" data-act="play-story" title="История и источники"><i class="fa-solid fa-book-open" aria-hidden="true"></i> '+(ready?'История · авто':'История')+'</button>'+
        '<button type="button" data-act="play-toggle" aria-expanded="'+(!o.compact)+'" title="Свернуть или вернуть все инструменты"><i class="fa-solid '+(o.compact?'fa-table-cells-large':'fa-chevron-up')+'" aria-hidden="true"></i> '+(o.compact?'Все функции':'Свернуть')+'</button></div>';
}
export async function playDialog(api,tab='play') {
    const {c,cache,read,valid,refresh,save,mute,bookNames,branch,autoReady}=api;
    const root=document.createElement('div');
    root.className='hw-play-dialog';
    let term='',kind='',page=0,busy=false;
    const checked=(o,key,label,help)=>'<label><input type="checkbox" data-option="'+key+'"'+(o[key]?' checked':'')+'><span>'+label+'<small>'+help+'</small></span></label>';
    const select=(o,key,label,opts)=>'<label><span>'+label+'</span><select data-option="'+key+'">'+Object.entries(opts).map(([v,t])=>option(v,t,v===o[key])).join('')+'</select></label>';
    function render() {
        if(!valid()){ root.innerHTML=row('Чат сменился. Открой панель заново.');return; }
        const st=read(),md=c.chatMetadata,o=preferences(md),view=viewStory(md,st,c.chat);
        const issues=audit(st,view,c.chat,activeArchiveEntry);
        const chain=r=>{
            let out='<ol class="hwp-chain">';
            if(r.old)out+='<li>'+esc(r.old)+'</li>';
            if(r.cause && r.cause!==r.text)out+='<li>'+esc(r.cause)+'</li>';
            out+='<li>'+esc(r.text)+'</li>';
            return out+'</ol>';
        };
        const open=[...view.latest.values()].filter(r=>r.kind==='promise'&&!r.closed);
        const stats='<div class="hwp-stats">'+stat(view.valid.length,'ходов в истории')+stat(open.length,'обещаний')+
            stat(cache.past.length,'старых глав')+stat(issues.length,'заметок')+'</div>';
        let content='';
        if(tab==='play'){
            content=stats+(autoReady()?'':row('Автоучёт отключён в настройках HW','Для записи новых ходов включи автообновление карточек.')+btn('enable','Включить учёт ходов'))+
                select(o,'pace','Темп',paces)+
                select(o,'director','Возврат старых тем',{off:'Выключен',low:'Изредка',often:'Чаще'})+
                select(o,'intent','Поиск воспоминаний',{local:'Локально',smart:'ИИ для вопросов о прошлом',max:'ИИ каждый ход'})+
                '<small>Режимы ИИ отправляют реплику технической модели. Возможен дополнительный расход и ожидание.</small>'+
                checked(o,'auto','Автоматическая история','Связи, личные воспоминания и проверка свидетелей в обычном запросе трекера. Без диалогов подтверждения новых карточек.')+
                checked(o,'omissionReview','Проверять пропуски с ИИ','До одного дополнительного платного запроса при учёте хода. Предложения можно проверить в «Хроника → Ходы». Прямые уточнения проверяются локально и без этой опции.')+
                checked(o,'strict','Строгий режим только в этом чате','Герой говорит сам. Чтобы вернуться к общим настройкам, сними флажок. Общий режим — '+esc(api.heroLabel?.()||'из настроек HW')+'.')+
                checked(o,'rules','Сроки и последствия','Учитывать сроки заданий и счётчики оставшихся дней.')+
                checked(o,'repeats','Меньше повторений','Проверять характерные жесты и вопросы в последних ответах.')+
                checked(o,'fastChat','Ускорять длинный чат','От 120 сообщений. Отложенная отрисовка старого текста, без изменения номеров и записей Memory Book.')+
                select(o,'trackerBudget','Учёт · ориентир для карточек',{'3500':'~3 500 · минимум','6500':'~6 500 · обычно','11000':'~11 000 · подробнее'})+
                select(o,'tailBudget','Свежие сообщения для рассказчика',{'normal':'По настройке HW','12000':'До ~12 000 · диалоги','8000':'До ~8 000 · экономия'})+
                '<small>Только для запроса с памятью. Минимум 10 последних сообщений, если основная настройка позволяет. Тексты чата остаются на месте.</small>'+
                checked(o,'smartBudget','Сокращать повторы и фоновые сведения','Краткие записи журнала, экономия на массовых сценах и повторяющихся сведениях. Оригиналы остаются в карточках.')+
                checked(o,'packHistory','Упаковывать старые снимки HW','Уменьшает объём чата после ходов. Сохраняет сообщения и последние три состояния. Для чтения сжатых снимков нужен HW 26.0.14 или новее.')+
                checked(o,'leanContext','Экономить токены контекста','В экономном режиме применяет ориентир к карточкам учёта. Сцена, правила мира и память идут отдельно.')+
                checked(o,'compact','Компактная панель','Скрыть дополнительные инструменты до нажатия «Все функции».')+
                '<h4>Ближайшие обязательства</h4>'+open.sort((a,b)=>(a.due||'я').localeCompare(b.due||'я')).slice(0,5).map(r=>row(r.who+' · '+(r.due||'Без срока'),r.text)).join('')+
                (!open.length?'<small>Новые обещания появятся здесь после учёта хода.</small>':'')+
                btn('life','Планы, слухи и рынки');
        }
        if(tab==='life'){
            const w=liveWorld(st,view),lookup=new Map(view.rows.map(r=>[r.id,r]));
            const group=(title,rows)=>rows?.length?'<details open><summary>'+title+' · '+rows.length+'</summary>'+rows.join('')+'</details>':'';
            const hc=habits(c.chat),scene=motives(st,view),road=journeys(view);
            const diary=road.length?'<details><summary>Журнал дорог · '+road.length+' мест</summary>'+
                '<small>Смены сцены активной ветки. Выбери адрес, чтобы увидеть события.</small>'+
                road.slice(0,40).map(v=>row(v.name,'Посещений · '+v.visits+' · '+(v.visits>1?v.first+' — ':'')+v.last)+btn('visit','Вспомнить','data-key="'+esc(v.name)+'"')).join('')+
                (road.length>40?'<small>Показаны 40 последних мест. Остальные доступны в истории.</small>':'')+'</details>':'';
            content=select(o,'agency','Самостоятельность и отношения',{slow:'Медленное сближение',normal:'Обычное сближение',off:'Прежний режим'})+
                (o.agency!=='off'?'<details><summary>Характеры в сцене · '+scene.length+'</summary>'+
                row('Повторы в последних шести ответах','Похвала за честность и исключительность · '+hc.praise+' / ожидание разрешения · '+hc.permission+'. Оценка по словам в тексте.')+
                scene.map(a=>row(a.name,a.basis+' · '+a.line+(a.task?' · '+a.task:''))).join('')+
                '<small>Считаются только новые изменения. Быстрое согласие, благодарность и доверие различаются. Прежние связи сохраняются. Причины отклонённых изменений есть в «Проверке».</small></details>':'')+
                diary+checked(o,'leanTracker','Короткий учёт обычных сцен','В экономном режиме сокращает справку, когда не меняются навыки и эффекты.')+
                checked(o,'life','Жизнь мира','При автоучёте хода. Расчёты и планы хранятся отдельно от фактов. Казна героя не меняется.')+
                checked(o,'news','Публичные слухи','Только при явной огласке. Сведения о тайнах не передаются.')+
                checked(o,'economy','Торговля','Использует сведения о рынках из сюжета и открытые дороги.')+
                select(o,'worldBudget','Лимит подсказок миру',{0:'Только расчёт',50:'Около 50 токенов',90:'Около 90 токенов',180:'Около 180 токенов'})+
                (!o.auto||!o.life?row('Симуляция приостановлена','Включи автоматическую историю и жизнь мира.'):
                !w?row('Расчёт появится после нового хода','Старые тома повторно не обрабатываются.'):
                row('Прогнозы · '+st.time,'Расчёт по известным планам, расписаниям и сделкам. Пустые разделы скрыты.')+
                group('Действия',w.actors.map(x=>row(x.who+' · '+x.task,x.action)))+
                group('Совместные планы',w.contacts.map(x=>row(x.a+' и '+x.b,x.topic+' · '+x.result)))+
                group('Сюжетные линии',w.arcs.map(x=>row((lookup.get(x.id)?.topic||'Тема')+' · '+x.phase,lookup.get(x.id)?.who||'')))+
                group('Черты',w.traits.map(x=>row(x.who+' · наблюдений '+x.n,'Осторожность '+x.caution+' · открытость '+x.warmth)))+
                (o.news?group('Слухи',w.news.map(x=>row(lookup.get(x.id)?.topic||'Слух',x.chain.map(y=>y.who+' '+y.value+'%'+(y.variant?' ('+y.variant+')':'')).join(' → ')))):'')+
                (o.economy?group('Рынки',w.shops.map(x=>row(x.place+' · '+x.item+' · '+x.price+' '+x.unit,'Остаток '+x.stock+' / '+x.capacity+' · в сутки +'+x.restock+' −'+x.demand+' · индекс цен '+Math.round(x.inflation*100)+'%')))+
                group('Кассы',w.wallets.map(x=>row(x.owner,(x.estimated?'Оценка · ':'')+x.balance+' '+x.unit))):'')+
                group('Последние изменения',w.journal.map(x=>row(x))));
        }
        if(tab==='story'){
            const q=term.trim().toLowerCase();
            const all=view.rows.filter(r=>(!kind||kind===r.kind) && (!q||[describe(r),r.cause,r.quote,r.t,r.loc].join(' ').toLowerCase().includes(q)));
            page=Math.min(page,Math.max(0,Math.ceil(all.length/30)-1));
            content='<form data-query><input name="term" placeholder="Имя, место, событие…" value="'+esc(term)+'"><select name="kind">'+
                option('','Все записи',!kind)+Object.entries(types).map(([v,t])=>option(v,t,kind===v)).join('')+'</select><button type="submit">Найти</button></form>'+
                '<small>Найдено '+all.length+'. История изменений ведётся с версии 23. Старые источники доступны в «Книгах» и «Хронике».</small>'+
                all.slice(page*30,page*30+30).map(r=>'<details><summary><small>'+esc(r.t+' · '+(r.volume?'Предыдущий том '+r.volume:'№'+r.idx)+(r.historic?' · раньше':''))+'</small>'+esc(describe(r))+'</summary>'+
                row(r.loc||'Источник','')+chain(r)+(r.quote?row('Цитата',r.quote):'')+
                btn('mute','Исключить из подсказок','data-key="'+esc(r.id)+'"')+'</details>').join('')+
                (page?btn('prev','Назад'):'')+ (all.length>(page+1)*30?btn('next','Ещё 30'):'');
        }
        if(tab==='sources'){
            const all=[...new Set([...cache.sources,...o.books,...o.excludeBooks,...bookNames()])].filter(x=>x&&x!==cache.book);
            const previous=getArchiveSync(c.chatMetadata).filter(x=>x.src==='prev_vol').length;
            content=row('Архив прошлых томов · '+previous+' записей',previous?'Архив HW уже содержит перенесённые эпизоды. Число не подтверждает полноту истории.':'Архив не загружен или нет помеченных записей. Список глав Memory Books ниже ведётся отдельно.')+
                row('Текущий чат · '+(cache.book||'книга не найдена'),'Текст добавляет World Info. Прочитано записей текущей книги · '+cache.entries.length)+
                row('Прошлые тома · '+cache.past.length+' глав',cache.sources.join(' · ')||'Дополнительные книги пока не обнаружены.')+
                cache.failures.map(n=>row('Не удалось прочитать',n)).join('')+
                select(o,'booksMode','Добавлять в память HW',{auto:'Только прошлое по теме',st:'Только World Info',search:'Поиск во всех томах'})+
                checked(o,'booksAuto','Искать дополнительные книги','Подключённые к персонажу книги с записями Memory Books.')+
                checked(o,'globalBooks','Учитывать глобальные книги','Включай, если прошлый том подключён глобально. Возможно пересечение с другими историями.')+
                '<small>У дополнительной книги «Всегда» включает также обычные записи без меток STMB. Отключённые записи пропускаются. Книги не изменяются.</small>'+
                btn('refresh','Обновить список')+
                all.map(n=>'<label><span>'+esc(n)+'</span><select data-book="'+esc(n)+'">'+option('auto','Авто',!o.books.includes(n)&&!o.excludeBooks.includes(n))+option('yes','Всегда',o.books.includes(n))+option('no','Исключить',o.excludeBooks.includes(n))+'</select></label>').join('')+
                '<form data-add><input name="name" placeholder="Точное имя дополнительной книги"><button type="submit">Подключить</button></form>';
        }
        if(tab==='check')content=stats+row('Проверка памяти',issues.length?'Устаревшие источники исключаются автоматически. Остальные замечания требуют оценки по ситуации.':'Проверки источников, тайн и заданий не выявили проблем.')+
            issues.slice(0,40).map(x=>row(x)).join('')+row('Исключённые подсказки · '+view.hidden.size,'Исключение действует на новую историю HW. Тексты чата, архив, сводки и карточки остаются прежними.')+
            [...view.hidden].map(id=>{const [key,index]=id.split('.'),r=md.hw_story?.nodes?.[key]?.rows?.[index];return r?row(describe(r))+btn('mute','Вернуть','data-key="'+esc(id)+'"'):'';}).join('');
        if(tab==='branches'){
            const points=c.chat.map((m,i)=>({s:m?.extra?.hw_state,i})).filter(x=>x.s?.ents||x.s?.hwPacked).reverse();
            content=row('Новая ветка в SillyTavern','Точки со снимком мира. Родительский чат сохраняется. Копирование активной книги и её откат настраиваются в Memory Books. Общие дополнительные книги остаются общими.')+
                points.slice(page*30,page*30+30).map(({s,i})=>row('№'+i+' · '+s.time,s.loc)+btn('branch','Создать ветку здесь','data-key="'+i+'"')).join('')+
                (page?btn('prev','Назад'):'')+(points.length>(page+1)*30?btn('next','Ещё 30'):'')+
                (!points.length?'<small>Точки появятся после первого учтённого ответа.</small>':'');
        }
        const scroll=root.querySelector('article')?.scrollTop||0;
        root.innerHTML='<header><b>HW Engine</b><small>'+esc(st.time)+' · '+esc(st.loc||'Мир')+'</small></header><nav>'+
            Object.entries(tabs).map(([k,t])=>btn('tab',t,'data-key="'+k+'" aria-pressed="'+(k===tab)+'"')).join('')+'</nav><article>'+content+'</article><footer>Настройки сохраняются для этого чата</footer>';
        const section=root.querySelector('article'); if(section)section.scrollTop=scroll;
    }
    const changeBook=async(n,v)=>{
        if(!n||n===cache.book)return;
        const o=preferences(c.chatMetadata), books=o.books.filter(x=>x!==n), excludeBooks=o.excludeBooks.filter(x=>x!==n);
        if(v==='yes')books.push(n);
        if(v==='no')excludeBooks.push(n);
        await save({books,excludeBooks});await refresh();
    };
    async function run(task){
        if(busy||!valid())return;
        busy=true;
        root.setAttribute('aria-busy','true');
        try {await task();render();}
        catch(e){api.warn(e.message);}
        finally{busy=false;root.setAttribute('aria-busy','false');}
    }
    root.addEventListener('change',ev=>{
        const el=ev.target, key=el.dataset?.option;
        if(el.dataset?.book)return run(()=>changeBook(el.dataset.book,el.value));
        if(key)return run(async()=>{await save({[key]:el.type==='checkbox'?el.checked:el.value});if(['booksAuto','globalBooks','booksMode'].includes(key))await refresh();});
    });
    root.addEventListener('submit',ev=>{
        ev.preventDefault();const f=ev.target;
        if(f.hasAttribute('data-add'))return run(()=>changeBook(f.elements.name.value.trim(),'yes'));
        term=f.elements.term.value;kind=f.elements.kind.value;page=0;render();
    });
    root.addEventListener('click',ev=>{
        const el=ev.target.closest('[data-do]');if(!el)return;
        const {do:act,key}=el.dataset;
        if(act==='visit'){tab='story';term=key;kind='';page=0;render();const area=root.querySelector('article');if(area)area.scrollTop=0;return;}
        if(act==='life'){tab='life';return render();}
        return run(async()=>{
            if(act==='tab'){tab=key;page=0;const section=root.querySelector('article');if(section)section.scrollTop=0;}
            if(act==='enable')api.enable();
            if(act==='mute')await mute(key);
            if(act==='refresh')await refresh();
            if(act==='prev')page--;
            if(act==='next')page++;
            if(act==='branch')await branch(Number(key));
        });
    });
    render();
    await c.callGenericPopup(root,c.POPUP_TYPE.TEXT,'',{wide:true,okButton:'Закрыть'});
}
