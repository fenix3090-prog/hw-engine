import {lifeNames} from './personal-data.js';
import {esc,clone} from './utils.js';
import {isPerson} from './character-memory.js';
import {developed,activeModifiers,activePregnancy,eq,adult,ageInfo,person,personal,types,origins,levels,learnable,trainable,perPartner,timed,rowsFor,status,parentEvents,summaryLine,action,saveRow,sheet,rowTitle} from './person-ledger.js';
import {migrationPlan,importRows} from './ledger-import.js';

const button=(act,title,i='',cls='')=>`<button type="button" class="hl-btn ${cls}" data-led="${act}" data-i="${esc(i)}">${esc(title)}</button>`;
const list=(values,v)=>values.map(x=>`<option value="${esc(x)}"${String(v??'')===String(x)?' selected':''}>${esc(x||'—')}</option>`).join('');
const options=(name,label,values,v)=>`<label>${esc(label)}<select class="text_pole" data-value="${name}">${list(values,v)}</select></label>`;
function input(k,label,value='',attrs=''){
    return `<label>${esc(label)}<input class="text_pole" type="text" data-value="${k}" value="${esc(value)}" ${attrs}></label>`;
}
const number=(k,label,v,lo,hi)=>`<label>${esc(label)}<input class="text_pole" inputmode="numeric" type="number" step="1" min="${lo}" max="${hi}" data-value="${k}" value="${esc(v??'')}"></label>`;
const kinds=Object.keys(types),labels={item:'Название предмета',pair:'Тип события',talent:'Название таланта',change:'Что изменилось',body:'Особенность'};
const title=(t,small='')=>`<header><strong>${esc(t)}</strong><small>${esc(small)}</small></header>`;
const bar=html=>`<div class="hl-bar">${html}</div>`;
function persons(st,e,privateOnly){
    return st.ents.filter(x=>x.n!==e.n&&developed(x)&&(!privateOnly||adult(x))).map(x=>x.n);
}
export function ledgerEditor(st,e,kind,r={},grim=[],act='save',inline=false){
    const k=kind;
    let html=inline?'':title(types[k],e.n+' · '+st.time);
    const transfer=['copy','give','take'].includes(act);
    if(transfer){
        html+=`<p>${esc(r.name)} · ${act==='copy'?'оригинал останется':'у источника запись перестанет действовать'}</p>`;
        html+=options('to','Кому',['',...persons(st,e,false)],'');
    }else if(act==='train'){
        html+=`<p>${esc(rowTitle(r))} · 100 очков повышают уровень на один. Остаток сохраняется.</p>`+number('points','Начислить очков',10,1,100)+input('teacher','Наставник',r.teacher);
    }else if(act==='delete'||act==='finish'){
        html+=`<p>${esc(rowTitle(r)||types[k])}. ${act==='delete'?'Удалить из реестра? Исходный текст карточки останется.':'Завершить сейчас и оставить в истории?'} ${k==='pair'?'Изменение коснётся обеих карточек.':''}</p>`;
    }else{
        if(perPartner(k))html+=options('partner','Второй персонаж · 18+',['',...persons(st,e,true)],r.partner);
        if(['item','pair','body','change'].includes(k)||trainable(k))html+=input('name',labels[k]||'Название',r.name??(k==='talent'?'Основной талант':''));
        if(k==='rank'){
            const values=['',...Array.from({length:11},(_,i)=>i),'Абсолют'];
            html+=options('real','Настоящий ранг',values,r.real)+options('visible','Видимый ранг',values,r.visible)+options('standing','Особый статус сверх ранга',['','Абсолют'],r.standing)+input('path','Путь или тип силы',r.path)+input('school','Школа',r.school);
        }
        if(k==='talent')html+=options('grade','Класс таланта',['',...levels],r.grade);
        if(learnable(k))html+=number('level','Уровень · 0–10',r.level,0,10)+number('progress','Прогресс · 0–99',r.progress,0,99);
        if(trainable(k)){
            html+=options('origin','Происхождение',['',...origins],r.origin)+input('teacher','Наставник',r.teacher)+input('limits','Условия и ограничения',r.limits);
            html+=options('grim','Запись Гримуара',['',...new Set([r.grim,...grim.map(g=>g.name)].filter(Boolean))],r.grim);
        }
        if(k==='pair')html+=number('count','Итого за всю историю',r.count??1,0,999999)+'<small>Одна общая запись для двух карточек. При исправлении вводи итог.</small>';
        if(k==='item')html+=input('where','Размещение',r.where)+input('effect','Действующее влияние',r.effect)+number('minutes','До начала учёта прошло минут',r.minutes,0,5256000);
        if(k==='item')html+=number('arousal','Поправка к возбуждению · от −7 до +7',r.arousal,-7,7)+number('shame','Поправка к стыду · от −7 до +7',r.shame,-7,7);
        if(k==='preg')html+=number('day','День на дату отсчёта · 1–10',r.day??1,1,10)+input('father','Отец, если известен',r.father)+'<small>В этом сценарии роды приходятся на 10-й день. Восстановление занимает три игровых дня.</small>';
        if(k==='cycle')html+=number('day','День на дату отсчёта',r.day??1,1,365)+number('period','Продолжительность в днях',r.period??28,1,365);
        if(k==='milk'||k==='relation')html+=input('state','Состояние',r.state);
        if(k==='fertility')html+=number('value','Игровое значение · %',r.value,0,100);
        html+=input('at','Отсчёт · ГГГГ-ММ-ДД ЧЧ:ММ',r.at||st.time.slice(0,16));
        if(timed(k))html+=input('until','Окончание · оставь пустым для бессрочного',r.until,'placeholder="ГГГГ-ММ-ДД ЧЧ:ММ"');
        html+=input('source','Источник',r.source)+`<label>Заметка<textarea class="text_pole" rows="2" data-value="note">${esc(r.note)}</textarea></label>`;
    }
    if(inline)return html;
    const ok=({train:'Начислить',finish:'Завершить',delete:'Удалить',take:'Изъять',copy:'Скопировать',give:'Передать'})[act]||'Сохранить';
    return html+bar(button('ok',ok,'',act==='delete'?'hl-danger':'hl-primary')+button('back','Назад без изменений'));
}
const buttonInCard=(act,label)=>'<button type="button" class="hl-btn" data-act="'+act+'">'+label+'</button>';
export function syncPregnancyField(st,e){
    if(!e||!isPerson(e))return;
    const activePreg=rowsFor(st,e).map(x=>x.r).find(r=>r.kind==='preg'&&status(r,st.time).active);
    e.a??={};
    if(activePreg){
        const cur=status(activePreg,st.time);
        const parts=[cur.label,activePreg.father?'отец: '+activePreg.father:'',activePreg.note||''].filter(Boolean);
        e.a['Сведения о беременности']=parts.join(' · ');
    }else if(Object.hasOwn(e.a,'Сведения о беременности')){
        const delivered=rowsFor(st,e).map(x=>x.r).filter(r=>r.kind==='preg').at(-1);
        if(delivered){
            const cur=status(delivered,st.time);
            e.a['Сведения о беременности']=[cur.label,delivered.father?'отец: '+delivered.father:'',delivered.note||''].filter(Boolean).join(' · ');
        }
    }
}
export function cardLedger(st,e){
    if(!developed(e))return '';
    const activeRows=rowsFor(st,e).filter(x=>status(x.r,st.time).active);
    const n=activeRows.length;
    const person=isPerson(e);
    const heading=person?'Развитие и личная история':'Развитие существа';
    const actions=buttonInCard('sheet-power','Силы и обучение')+
        (person?buttonInCard('sheet-life','Личные данные'):'')+
        (e.hwRetired?.length?buttonInCard('sheet-restore','Восстановить из архива'):'');
    const preg=activePregnancy(e,st.time);
    const chips=[];
    for(const {r} of activeRows){
        if(r.kind==='preg'){
            const cur=status(r,st.time);
            const label=['Беременность: '+cur.label,r.father?'отец '+r.father:'',r.note?r.note.slice(0,80):''].filter(Boolean).join(' · ');
            chips.push(`<button type="button" class="hw-ledger-pill preg" data-act="sheet-life" title="Открыть запись беременности в реестре">${esc(label)}</button>`);
        }else if(r.kind==='rank'){
            const t=rowTitle(r);
            if(t)chips.push(`<button type="button" class="hw-ledger-pill" data-act="sheet-power" title="Открыть развитие в реестре">${esc(t)}</button>`);
        }else if(r.kind==='milk'&&r.state){
            chips.push(`<button type="button" class="hw-ledger-pill" data-act="sheet-life" title="Открыть личные данные в реестре">Лактация: ${esc(r.state.slice(0,48))}</button>`);
        }else if(r.kind==='cycle'){
            if(preg){
                const reason=preg.status.delivered?'восстановление':'беременность';
                chips.push(`<button type="button" class="hw-ledger-pill muted" data-act="sheet-life" title="Цикл автоматически приостановлен на время беременности и восстановления">Цикл: на паузе (${reason})</button>`);
            }else{
                const cur=status(r,st.time);
                if(cur.label)chips.push(`<button type="button" class="hw-ledger-pill" data-act="sheet-life" title="Открыть цикл в реестре">Цикл: ${esc(cur.label)}</button>`);
            }
        }
    }
    const strip=chips.length?`<div class="hw-ledger-live">${chips.slice(0,4).join('')}</div>`:'';
    return strip+'<details class="hw-fold hw-ledger-short"><summary>'+heading+(n?' · '+n:'')+'</summary>'+
        bar(actions)+'<small>'+(n?'В реестре хранятся действующие записи и история изменений.':'Добавь запись через «Силы и обучение».')+'</small></details>';
}
function totalPairs(rows){
    const pairs=rows.map(x=>x.r).filter(r=>r.kind==='pair');
    if(!pairs.length)return '';
    const group=k=>{
        const m=new Map();
        for(const x of pairs)m.set(x[k],(m.get(x[k])||0)+x.count);
        return [...m].map(([n,v])=>esc(n)+' · '+v).join(' / ');
    };
    return `<details class="hl-box"><summary>По записям · ${pairs.reduce((s,p)=>s+p.count,0)}</summary><p>По партнёрам<br>${group('partner')}</p><p>По типам<br>${group('name')}</p><small>Сумма отдельных записей может отличаться от числа сцен.</small></details>`;
}
export function sheetPage(st,e,tab,grim){
    if(!isPerson(e)&&tab==='life')tab='power';
    let html=title(e.n,'Игровое время · '+st.time)+bar([['power','Развитие'],['life','Личные данные'],['history','История']].filter(([k])=>k!=='life'||isPerson(e)).map(([k,t])=>button('tab',t,k,tab===k?'hl-primary':'')).join(''));
    const priv=tab==='life',events=parentEvents(st,e);
    if(st.hwSheetCheck?.t===st.time)html+='<p>В этом ходе были неподтверждённые записи. Проверь текущие значения.</p>';
    if(tab==='history'){
        const data=(e.hwSheet?.log||[]).slice().reverse();
        html+=`<p>Изменения развития · ${data.length}</p>`+data.map(([t,msg])=>`<section class="hl-box"><small>${esc(t)}</small>${esc(msg)}</section>`).join('');
        for(const {r} of rowsFor(st,e).filter(x=>perPartner(x.r.kind))){
            const entries=r.steps||[[r.at,r.kind==='pair'?r.count:r.state]];
            html+=`<details class="hl-box"><summary>${esc(r.partner)} · ${esc(r.name||types[r.kind])}</summary>${entries.map(([t,v])=>`<p>${esc(t)} · ${esc(v)}</p>`).join('')}</details>`;
        }
        for(const {r} of rowsFor(st,e).filter(x=>!status(x.r,st.time).active))html+=`<div class="hl-box">${esc(summaryLine(r,st.time,true))}</div>`;
        return {html,rows:[]};
    }
    // Раздел личных данных доступен для всех карточек без ограничения проверки возраста.
    const rows=rowsFor(st,e).filter(x=>personal(x.r.kind)===priv).sort((a,b)=>Number(status(b.r,st.time).active)-Number(status(a.r,st.time).active));
    html+=bar(button('new','＋ Добавить','','hl-primary'));
    let notes=0;
    if(priv){
        for(const k of lifeNames){
            if(e.m?.[k]?.hidden||!e.a?.[k]?.trim?.())continue;
            notes++;
            html+='<details class="hl-box"><summary>'+esc(k)+'</summary><p>'+esc(e.a[k])+'</p><small>Исходные сведения. Для текущих чисел смотри действующие записи реестра.</small></details>';
        }
        const mods=activeModifiers(e,st.time);
        if(mods)html+=`<section class="hl-box"><small>Временное влияние предметов · пока действуют</small>${esc(mods)}</section>`;
        html+=totalPairs(rows);
        for(const evt of events)html+=`<section class="hl-box"><b>Роды · ${esc(evt.when)}</b>${esc(evt.mother)} · ${esc(evt.father)}</section>`;
    }
    if(!rows.length&&!notes)html+='<p>В этом разделе пока нет записей. Можно начать с переноса старых характеристик.</p>';
    const preg=priv?activePregnancy(e,st.time):null;
    rows.forEach(({owner,r},i)=>{
        const cur=status(r,st.time);
        const displayLabel=(preg&&r.kind==='cycle'&&cur.active)
            ?(preg.status.delivered?'на паузе · восстановление после родов':'на паузе · беременность')
            :cur.label;
        const g=r.grim&&grim.find(x=>eq(x.name,r.grim));
        const meta=[r.updated&&'Обновлено · '+r.updated,r.origin,r.source&&'Источник · '+r.source,r.teacher&&'Наставник · '+r.teacher,r.limits,r.note,r.until&&'Срок · '+r.until,r.import&&'Перенесено из «'+r.import+'»'].filter(Boolean);
        for(const [key,label] of [['arousal','Возбуждение'],['shame','Стыд']])if(r[key])meta.push(label+' '+(r[key]>0?'+':'')+r[key]);
        let actions=button('edit','Изменить',i);
        if(cur.active&&learnable(r.kind)&&r.level!==10)actions+=button('train','Обучение',i);
        if(cur.active&&trainable(r.kind))actions+=button('copy','Копия',i)+button('give','Передать',i)+button('take','Изъять',i);
        if(cur.active&&(timed(r.kind)||r.kind==='preg'&&!cur.delivered))actions+=button('finish',r.kind==='item'?'Снять':'Завершить',i);
        actions+=button('delete','Удалить',i,'hl-danger');
        html+=`<details class="hl-box ${cur.active?'':'hl-old'}"><summary><small>${esc(types[r.kind])}</small>
            <b>${esc(rowTitle(r))}</b> ${esc(displayLabel)}</summary>
            ${learnable(r.kind)&&r.level!=null?`<progress max="100" value="${r.level===10?100:r.progress||0}"></progress>`:''}
            <small>Отсчёт · ${esc(r.at)}${r.kind==='item'&&!cur.active?' · '+cur.minutes+' мин':''}</small>
            ${meta.map(t=>`<p>${esc(t)}</p>`).join('')}
            ${g?`<p><b>Гримуар · ${esc(g.name)}</b><br>${esc(g.short||g.full)}</p>`+button('grimoire','Открыть в Гримуаре',i):r.grim?'<p>Связь не найдена · '+esc(r.grim)+'</p>':''}
            ${owner!==e?'<small>Общая запись · '+esc(owner.n)+'</small>':''}${bar(actions)}</details>`;
    });
    return {html,rows};
}


function close(root){
    root.closest('dialog')?.querySelector('.popup-button-ok, .popup-button-cancel')?.click();
}
export async function sheetDialog(api,name,firstTab='power'){
    let tab=firstTab;
    for(;;){
        const {c,st,valid}=api.context();
        const e=person(st,name);
        if(!e||!valid())return;
        if(!isPerson(e)&&tab==='life')tab='power';
        const root=document.createElement('div');
        root.className='hw-ledger';
        const grim=api.grim();
        let rows=[],mode=null,selected=null,next=null,busy=false;
        function paint(html){
            root.innerHTML=html+'<p class="hl-error" role="alert"></p>';
            if(root.parentElement)root.parentElement.scrollTop=0;
        }
        function view(){
            const page=sheetPage(st,e,tab,grim);
            rows=page.rows;selected=null;mode=null;
            paint(page.html);
        }
        function edit(kind,record,act='save'){
            mode={kind,act};
            paint(ledgerEditor(st,e,kind,record,grim,act));
        }
        view();
        root.addEventListener('click',ev=>{
            const b=ev.target.closest('[data-led]');
            if(!b||busy)return;
            const a=b.dataset.led,i=b.dataset.i;
            try{
                if(!valid())throw Error('Состояние уже изменилось. Открой карточку заново.');
                if(a==='tab'||a==='back'){if(a==='tab')tab=i;view();return;}
                if(a==='new'){
                    selected=null;
                    paint(title('Новая запись',e.n)+bar(kinds.filter(k=>personal(k)===(tab==='life')).map(k=>button('kind',types[k],k)).join(''))+button('back','Назад'));
                    return;
                }
                if(a==='kind'){edit(i,{});return;}
                if(a==='grimoire'){next={grim:rows[+i].r.grim};close(root);return;}
                if(a==='adult'&&ageInfo(e).reason==='unknown'){next={confirmAge:true};close(root);return;}
                if(a!=='ok'){
                    selected=rows[+i];
                    edit(selected.r.kind,selected.r,a==='edit'?'save':a);
                    return;
                }
                const values=Object.fromEntries(Array.from(root.querySelectorAll('[data-value]')).map(f=>[f.dataset.value,f.value.trim()]));
                if(!mode)return;
                const change=draft=>{
                    const owner=person(draft,selected?.owner.n||e.n);
                    const id=selected?.r.id,act=mode.act;
                    const touched=[owner.n];
                    if(act==='save'){
                        if(owner.n!==e.n){
                            if(values.partner!==owner.n)throw Error('Меняй партнёра в исходной карточке «'+owner.n+'».');
                            values.partner=e.n;
                        }
                        saveRow(draft,owner,{...values,kind:mode.kind},id);
                        if(mode.kind==='preg')syncPregnancyField(draft,owner);
                    }else{
                        action(draft,owner,id,act,values);
                        if(selected?.r?.kind==='preg')syncPregnancyField(draft,owner);
                        if(values.to)touched.push(values.to);
                    }
                    return touched;
                };
                // Все поля проверяются до закрытия, изменения применяются только к отдельной копии.
                const probe={time:st.time,ents:st.ents.map(x=>({...x,hwSheet:clone(x.hwSheet)}))};
                change(probe);
                next={change};busy=true;close(root);
            }catch(err){
                const p=root.querySelector('.hl-error');if(p)p.textContent=err.message;
            }
        });
        await c.callGenericPopup(root,c.POPUP_TYPE.TEXT,'',{wide:true,large:true,allowVerticalScrolling:true,okButton:'Закрыть'});
        if(!next)return;
        if(!valid())throw Error('Игра изменилась. Открой реестр заново.');
        if(next.grim){api.openGrim(next.grim);return;}
        if(next.confirmAge)await api.commit(valid,'Подтверждение возраста',draft=>{
            const x=person(draft,name);
            if(ageInfo(x).reason!=='unknown')throw Error('Проверь возраст в описании.');
            sheet(x).adult=true;return [name];
        });
        else if(next.change)await api.commit(valid,'Реестр · '+name,next.change);
    }
}
export function migrationMarkup(st,plan){
    const grouped=new Map();
    for(const x of plan.out){
        if(!grouped.has(x.who))grouped.set(x.who,[]);
        grouped.get(x.who).push(x);
    }
    const conflicts=plan.out.filter(x=>x.conflict).length;
    const supplements=plan.out.filter(x=>x.before).length;
    return title('Перенос характеристик','Игровое время · '+st.time+' · без запросов к ИИ')+
        bar(button('backup','Скачать копию чата JSONL'))+
        '<p>Сохрани копию чата перед переносом. Исходные поля остаются. Для подробного разбора свободного текста открой «Память и токены» → «Перенести с ИИ». Дни и сроки считаются от указанного времени. Проверь их перед применением.</p>'+
        (supplements?'<p>Дополнений к прежним записям · '+supplements+'. Сохранятся прежние даты и уже заполненные поля. Повторных карточек не будет.</p>':'')+
        (conflicts?'<p class="hl-alert">Спорные варианты выключены. Выбери только верный вариант или оставь все без отметок.</p>':'')+
        (plan.out.length?bar(button('all','Выбрать бесспорные')+button('none','Снять все')+'<b data-total aria-live="polite">Выбрано · '+(plan.out.length-conflicts)+'</b>'):'<p>Новых однозначных значений нет. Ничего сохранять не нужно.</p>')+
        Array.from(grouped,([name,items],idx)=>{
            const e=st.ents.find(x=>x.n===name);
            return `<details class="hl-box" ${idx===0?'open':''}><summary>${esc(name)} · ${items.length}</summary>${bar(button('one','Выбрать бесспорные')+button('clear','Снять в карточке'))}
                ${items.map(x=>`<label class="hl-proposal"><input type="checkbox" data-row="${x.id}" ${x.conflict?'':'checked'}><span><small>${x.conflict?'Проверь · ':''}${x.before?'Дополнить запись · ':''}${esc(x.k)}</small>${esc(x.text)}</span></label>`).join('')}
                <details><summary>Исходные значения</summary>${[...new Set(items.map(x=>x.k))].map(k=>`<p><b>${esc(k)}</b><br>${esc(e?.a?.[k])}</p>`).join('')}</details></details>`;
        }).join('')+
        (plan.ignored.length?`<details class="hl-box"><summary>Осталось в старых полях · ${plan.ignored.length}</summary>
          <p>Эти поля не удалось полностью разобрать. Можно добавить запись вручную из карточки.</p>${plan.ignored.map(x=>`<p><b>${esc(x.who)} · ${esc(x.k)}</b><br>${esc(x.reason)}</p>`).join('')}</details>`:'');
}
export async function migrateDialog(api,only=''){
    const {st,c,valid}=api.context();
    if(!valid())throw Error('Дождись завершения хода и учёта.');
    const plan=migrationPlan(st,only);
    const root=document.createElement('div');
    root.className='hw-ledger';
    root.innerHTML=migrationMarkup(st,plan);
    const boxes=()=>Array.from(root.querySelectorAll('[data-row]'));
    function count(){
        const dest=root.querySelector('[data-total]');
        if(dest)dest.textContent='Выбрано · '+boxes().filter(b=>b.checked).length;
    }
    root.addEventListener('change',ev=>{
        const i=ev.target.dataset.row,x=plan.out[i];
        if(ev.target.checked&&x?.conflict)for(const b of boxes())if(b!==ev.target&&plan.out[b.dataset.row].key===x.key)b.checked=false;
        count();
    });
    root.addEventListener('click',ev=>{
        const b=ev.target.closest('[data-led]');
        if(!b)return;
        const a=b.dataset.led,local=['one','clear'].includes(a);
        if(a==='backup'){api.backup(c);return;}
        for(const box of boxes())if(!local||b.closest('details').contains(box))
            box.checked=['all','one'].includes(a)&&!plan.out[box.dataset.row].conflict;
        count();
    });
    const ok=await c.callGenericPopup(root,plan.out.length?c.POPUP_TYPE.CONFIRM:c.POPUP_TYPE.TEXT,'',{
        wide:true,large:true,allowVerticalScrolling:true,okButton:plan.out.length?'Перенести выбранное':'Закрыть',cancelButton:'Отмена'
    });
    if(!plan.out.length||!(ok===true||ok===1))return;
    const ids=new Set(boxes().filter(b=>b.checked).map(b=>+b.dataset.row));
    if(!ids.size)return;
    if(!valid()||JSON.stringify(migrationPlan(st,only))!==JSON.stringify(plan))throw Error('Данные изменились. Повтори проверку.');
    await api.commit(valid,'Перенос характеристик',draft=>importRows(draft,plan,ids));
    api.done(ids.size);
}

