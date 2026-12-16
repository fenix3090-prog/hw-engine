import {finishRemainder} from './transfer-remainder.js';
import {reviewFull} from './full-review.js';
import {summaryLine} from './person-ledger.js';
import {esc} from './utils.js';
import {compressJsonObj} from './compression.js';
import {readArchive,stale} from './transfer-draft.js';
import {buildPlan} from './auto-transfer.js';
import {overrides} from './retire-fields.js';

function entries(title,lines,key){
    if(!lines.length)return '';
    return '<details class="hl-box"><summary>'+title+' · '+lines.length+'</summary><div data-report="'+key+'">'+lines.slice(0,40).join('')+'</div>'+
        (lines.length>40?'<button class="hl-btn" type="button" data-more="'+key+'">Показать ещё</button>':'')+'</details>';
}
export function summary(plan,only,full=false,time=''){
    const list=plan.reports.map(x=>'<div class="hm-entry"><b>'+esc(x.who)+'</b> · '+esc(x.k)+'<small>'+
        esc(x.targets.join(', ')||'Пустая строка')+' · '+(x.removed?'исходник в архив':'исходник остаётся')+'</small></div>');
    const skipped=plan.skipped.map(x=>'<div class="hm-entry"><b>'+esc(x.who)+'</b> '+esc(x.k)+'<small>'+esc(x.why)+'</small></div>');
    const templates=plan.templates.map(x=>{
        const [type,group,name]=JSON.parse(x.key);
        return '<div class="hm-entry">'+esc((type==='tpl'?'Шаблон · ':'Стартовая карточка · ')+(name||'Игрок'))+' · <b>'+esc(x.k)+'</b></div>';
    });
    const alerts=(plan.warnings||[]).map(x=>'<div class="hm-entry"><b>'+esc(x.who)+'</b> '+esc(x.k)+'<small>'+esc(x.why)+'</small></div>');
    const comparison=(plan.history||[]).map(x=>'<div class="hm-entry"><b>'+esc(x.who)+'</b> · '+esc(x.k)+'<small>'+esc(x.why)+'</small></div>');
    const preview=(plan.details||[]).filter(d=>d.fields.length||d.rows.length).map(d=>'<details class="hm-entry"><summary>'+esc(d.who)+'</summary>'+d.fields.map(([k,v])=>'<b>'+esc(k)+'</b><p>'+esc(v)+'</p>').join('')+d.rows.map(([,r])=>'<p>'+esc(summaryLine(r,time,true))+'</p>').join('')+'</details>');
    const text='<header><strong>'+(plan.remainder?'Оставшиеся поля · без запросов к ИИ':full?'Полный переход · проверка результата':'Автопереход на новые характеристики')+'</strong><small>'+esc(only||'Все карточки текущей игры')+(full?' · до сохранения':' · без запросов к ИИ')+'</small></header>'+
        '<div class="hm-totals">'+[[plan.checked,'Проверено карточек'],[plan.changed,'Изменится карточек'],[plan.writes,'Заполнится полей'],[plan.rows,'Записей в реестре'],[plan.removed,'Уйдёт в архив'],[plan.templates.length,'Строк в шаблонах']].map(([n,l])=>'<div><b>'+n+'</b>'+l+'</div>').join('')+'</div>'+
        (plan.hasChanges?'<p class="hm-hint">Уберём только пустые или полностью перенесённые старые поля. Их копии останутся в архиве. Существующие значения при конфликте сохранятся. Шаблоны изменятся только в этой игре.</p>':
        '<p class="hm-hint">Готово. Можно продолжать игру. Повторный запуск не требуется.</p>')+
        (plan.empty?'<p class="hm-hint">Пустые поля и пометки об отсутствии данных · '+plan.empty+'. Запрос к ИИ не требовался.</p>':'')+
        (plan.notes?'<p class="hm-hint">Сохранено в памяти как справка · '+plan.notes+'. Текущие задачи, приказы и счётчики из этих фрагментов не меняются.</p>':'')+
        (plan.intact?'<p class="hm-hint">Текстов с непарными скобками или кавычками перенесено целиком · '+plan.intact+'. Числа и приказы из них не вычислялись.</p>':'')+
        (skipped.length?'<p class="hm-empty">Останется в исходном виде · '+skipped.length+'. Подробности в разделе «Что оставлено и почему».</p>':'')+
        (alerts.length?'<p class="hm-empty">Сохраняем исходные сведения. Расхождений в реестре · '+alerts.length+'.</p>':'')+
        entries('Расхождения в реестре',alerts,'alerts')+entries('Сверка счётчиков с архивом',comparison,'comparison')+
        entries('Содержимое новых полей и записей',preview,'preview')+
        entries('Изменения в карточках',list,'list')+entries('Шаблоны и стартовые карточки',templates,'templates')+entries('Что оставлено и почему',skipped,'skipped')+
        '<div class="hl-bar"><button type="button" class="hl-btn" data-more="backup">Скачать копию чата JSONL</button></div>';
    return {text,lists:{list,skipped,templates,alerts,preview,comparison}};
}
export async function autoDialog(api,only='',full=false){
    api={...api,keepNotes:true};
    const {st,c,valid}=api.context(),md=c.chatMetadata;
    const prev=md.hw_manual_archive,old=md.hw_retired_templates;
    const baseline=JSON.stringify([prev,old]);
    const fresh=()=>valid()&&prev===md.hw_manual_archive&&old===md.hw_retired_templates&&JSON.stringify([prev,old])===baseline;
    const archive=await readArchive(md);
    if(!fresh())throw Error(stale);
    const rules=overrides(md);
    if(old!=null&&(!Array.isArray(old)||rules.length!==old.length))throw Error('Не удалось проверить сохранённые правила шаблонов. Изменения остановлены.');
    const offline=full==='remainder';
    const review=offline?{plan:finishRemainder(st,api,archive,rules,only),check:fresh,clear:()=>{}}:full?await reviewFull(api,c,st,archive,rules,only,fresh):null;
    if(full&&!review)return;
    const current=review?.check||fresh;
    const plan=review?.plan||buildPlan(st,api,archive,rules,only),view=summary(plan,only,full,st.time);
    const el=document.createElement('div');
    el.className='hw-ledger hw-manual hw-auto';
    el.innerHTML=view.text;
    const shown=Object.fromEntries(Object.keys(view.lists).map(k=>[k,40]));
    el.addEventListener('click',ev=>{
        const btn=ev.target.closest('[data-more]'),key=btn?.dataset.more;
        if(!key)return;
        if(key==='backup'){if(current())api.backup(c);return;}
        if(!Object.hasOwn(shown,key))return;
        const lines=view.lists[key],from=shown[key];
        el.querySelector('[data-report="'+key+'"]').insertAdjacentHTML('beforeend',lines.slice(from,from+80).join(''));
        shown[key]+=80;
        if(shown[key]>=lines.length)btn.remove();
    });
    const choice=await c.callGenericPopup(el,plan.hasChanges?c.POPUP_TYPE.CONFIRM:c.POPUP_TYPE.TEXT,'',{
        wide:true,large:true,allowVerticalScrolling:true,okButton:plan.hasChanges?'Перенести и очистить':'Закрыть',cancelButton:'Отмена'});
    if(!plan.hasChanges||choice!==true&&choice!==1)return;
    if(!current()||!plan.valid(st))throw Error(stale);
    let packed=prev;
    if(plan.removed){
        packed=await compressJsonObj(plan.archive)||plan.archive;
        const check=await readArchive({hw_manual_archive:packed});
        if(JSON.stringify(check)!==JSON.stringify(plan.archive))throw Error('Архив не прошёл проверку. Исходные поля сохранены.');
    }
    if(!current()||!plan.valid(st))throw Error(stale);
    let started=false;
    try{
        await api.commit(current,offline?'Обработать остаток без ИИ':full?'Полный переход с ИИ':'Автопереход на новые характеристики',next=>{
            const names=plan.apply(next);
            started=true;
            if(plan.removed)md.hw_manual_archive=packed;
            if(plan.templates.length||!only&&full&&!old){
                // Явная метка режима в уже переносимой между томами схеме.
                md.hw_retired_templates=!only&&full?plan.rules.map(r=>({...r,format:2})):plan.rules;
                api.reload();
            }
            return names;
        },!plan.changed);
    }catch(error){
        // После записи в память вкладки сохраняем архив даже при сетевой ошибке.
        if(started&&api.context().st===st){
            for(const [k,value] of [['hw_manual_archive',prev],['hw_retired_templates',old]]){
                if(value===undefined)delete md[k];else md[k]=value;
            }
            api.reload();
        }
        throw error;
    }
    review?.clear();
    api.done(plan);
}
