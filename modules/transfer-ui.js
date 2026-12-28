import {esc} from './utils.js';
import {ownRows,types,rowTitle,summaryLine} from './person-ledger.js';
import {ledgerEditor} from './ledger-ui.js';
import {fields,kinds,related,sample,suggestions} from './transfer-fields.js';
import {createDraft,commitDraft,fragment,readArchive,needsArchive,stale} from './transfer-draft.js';

const button=(id,label,primary=false)=>'<button type="button" class="hl-btn'+(primary?' hl-primary':'')+'" data-do="'+esc(id)+'">'+esc(label)+'</button>';
const option=(id,label,value)=>'<option value="'+esc(id)+'"'+(String(id)===String(value)?' selected':'')+'>'+esc(label)+'</option>';
const group=(label,html)=>html?'<optgroup label="'+esc(label)+'">'+html+'</optgroup>':'';
const pick=(label,id,html)=>'<label>'+esc(label)+'<select class="text_pole" data-pick="'+id+'">'+html+'</select></label>';
const bar=html=>'<div class="hl-bar">'+html+'</div>';
const textBox=(id,label,value,read=false)=>'<label>'+label+'<textarea class="text_pole hm-text" spellcheck="false" data-'+id+(read?' readonly':'')+'>'+esc(value)+'</textarea></label>';
const msg='<div class="hm-msg" role="status" aria-live="polite"></div>';
const ok=v=>v===true||v===1;
function sourceList(d,i,api){
    const from=d.get(i),visible=fields(from,api).map(x=>x.name);
    const list=visible.filter(k=>from.a[k]?.trim()).map(k=>({i,k,code:'t'+k,label:k,value:from.a[k]}));
    list.sort((a,b)=>Number(b.k==='Экипировка')-Number(a.k==='Экипировка'));
    d.archive.forEach((entry,arch)=>{
        if(!entry.inactive&&entry.who===from.n&&visible.includes(entry.k))list.push({i,k:entry.k,arch,code:'a'+arch,label:entry.k+' · '+entry.at,value:entry.value});
    });
    return list;
}
function targetList(e,api){
    return [...fields(e,api).map(x=>({...x,code:'t'+x.name})),
        ...kinds(e).map(kind=>({code:'@'+kind,kind,name:types[kind]})),{code:'+',name:'＋ Своё поле'}];
}
export function renderTransfer(d,view,api){
    const {from,to}=view,e=d.get(to);
    const people=id=>d.ids.map(i=>option(i,d.get(i).n,id)).join('');
    const sources=sourceList(d,from,api);
    const src=sources.find(x=>x.code===view.source)??(view.source===undefined?sources[0]:undefined);
    view.source=src?.code||'';
    const choices=targetList(e,api);
    const suggested=related(src?.k||'').map(k=>choices.find(x=>x.code===(k.startsWith('@')?k:'t'+k))).filter(Boolean);
    const vacant=x=>x.code.startsWith('t')&&!String(e.a[x.name]??'').trim();
    const target=choices.find(x=>view.dest===x.code)||suggested[0]||choices.find(vacant)||choices[0];
    view.dest=target.code;
    const custom=target.code==='+',kind=target.kind;
    const rows=kind?ownRows(e).filter(x=>x.kind===kind):[];
    const current=rows.find(x=>x.id===view.row);
    view.row=current?.id||'';
    const list=(name,arr)=>group(name,arr.map(x=>option(x.code,(vacant(x)?'○ ':'')+x.name,target.code)).join(''));
    const other=choices.filter(x=>!suggested.includes(x));
    const selected=pick('Куда записать · ○ пустое поле','dest',
        list('Подходит по теме',suggested)+list('Пустые поля',other.filter(vacant))+
        list('Заполненные поля',other.filter(x=>x.code.startsWith('t')&&!vacant(x)))+
        list('Отдельные записи',other.filter(x=>x.kind))+option('+','＋ Создать своё поле',target.code));
    const original=src&&src.arch==null&&d.base[from].a[src.k];
    const hint=sample(kind||target.name,target.rule);
    const same=src&&from===to&&src.arch==null&&target.name===src.k&&!kind;
    const changed=d.changes().length;
    const left=pick('Карточка','from',people(from))+pick('Откуда взять текст','source',
        option('','Без источника · с нуля',view.source)+['Карточка','Архив исходников'].map((g,n)=>
            group(g,sources.filter(x=>Number(x.arch!=null)===n).map(x=>option(x.code,x.label,view.source)).join(''))).join(''));
    const actions=src?bar(button('select','Весь текст')+(same?'':button('copy',kind?'В заметку →':'Копировать →'))+
        (src.arch!=null?'':(!kind&&!same?button('move','Перенести →',true):'')+button('keep','Оставить выделенное')+button('archive','В архив'))):'';
    const right=pick('Карточка получателя','to',people(to))+selected+
        (custom?'<label>Название<input class="text_pole" data-name maxlength="65" placeholder="Например, Привычные маршруты"></label>':'')+
        '<div class="hm-hint"><b>Образец заполнения</b><div>'+esc(hint)+'</div></div>'+
        (kind?(rows.length?pick('Запись','row',option('','＋ Новая запись',view.row)+rows.map(x=>option(x.id,rowTitle(x)||types[kind],view.row)).join('')):'')+
            '<div class="hl-grid">'+ledgerEditor(d.work,e,kind,current||{},api.grim(),'save',true)+'</div>':
            textBox('new','Новое значение',custom?'':e.a[target.name]))+
        bar(button('stage','В черновик',true)+button('reset','Сбросить ввод'));
    return {src,target,html:
        '<header><strong>Редактор характеристик</strong><small>Поиск без ИИ по одной или всем карточкам · изменений в черновике — '+changed+'</small></header>'+
        bar(button('auto','Заполнить пустые · '+e.n,true)+button('batch','Заполнить все карточки')+button('undo','Отменить шаг')+button('backup','Скачать копию JSONL'))+
        msg+'<div class="hm-panes"><section><h4>Исходная характеристика</h4>'+left+
        (src?textBox('old',src.arch!=null?'Архив · только чтение':'Выдели фрагмент',src.value,true)+actions+
        (src.arch!=null?'<small>Копирование сохраняет текущий текст. Для восстановления с заменой отредактируй поле справа.</small>':
        '<small>«Перенести» уберёт выделение из старого поля. «Оставить выделенное» уберёт всё остальное. «В архив» уберёт только выделение. При применении сохранится исходник.</small>')+
        (original&&original!==src.value?'<details><summary>До правок</summary><p>'+esc(original)+'</p></details>':''):
        '<div class="hm-empty">Выбери пустую характеристику справа. Если факта пока нет, оставь её пустой. «Заполнить пустые» ищет сведения по всей карточке получателя.</div>')+
        '</section><section><h4>Новая характеристика</h4>'+right+'</section></div>'+
        '<small>Сначала добавь ввод в черновик. Сохранение доступно после проверки всех изменений. Черновик хранится до закрытия окна.</small>'};
}
export function renderSuggestions(rows,scope){
    return '<header><strong>Заполнить пустые поля</strong><small>'+esc(scope)+' · найдено фрагментов — '+rows.length+'. Проверь, к кому относится каждая запись. Исходники сохранятся.</small></header>'+
        bar(button('back','К редактору')+(rows.length?button('all','Выбрать всё')+button('none','Снять всё')+button('fill','Выбранное в черновик',true):''))+
        msg+(rows.length?'<div class="hm-proposals">'+rows.map(({src,field,value,quote},i)=>
            '<label class="hl-proposal"><input type="checkbox" data-found="'+i+'" checked><span><small>'+esc(src.who+' · '+src.k)+' →</small><b>'+esc(field)+'</b><div>'+esc(value)+'</div>'+(quote!==value?'<small>«'+esc(quote)+'»</small>':'')+'</span></label>').join('')+'</div>':
        '<p>Однозначных совпадений нет. Остальные поля можно оставить пустыми, заполнить вручную или проверить через «Заполнить пустые с ИИ» в разделе «Память и токены».</p>');
}
export function renderChanges(d){
    const changes=d.changes();
    return '<header><strong>Проверка изменений · '+changes.length+'</strong><small>Слева было, справа станет. Заменённый текст попадёт в архив текущего чата. При отмене вернёшься к черновику.</small></header>'+
        changes.map(x=>{
            const display=v=>!v?'Пусто':x.sheet?[summaryLine(v,d.work.time,true),v.at,v.source].filter(Boolean).join(' · '):v;
            return '<article><b>'+esc(x.who+' · '+(x.sheet?types[x.k]:x.k))+'</b>'+(needsArchive(x)?'<small>Исходник будет в архиве</small>':'')+
                '<div class="hm-panes"><section><small>Было</small><p>'+esc(display(x.before))+'</p></section>'+
                '<section><small>Станет</small><p>'+esc(display(x.after))+'</p></section></div></article>';
        }).join('');
}
function popup(c,root,primary,cancel){
    return c.callGenericPopup(root,c.POPUP_TYPE.CONFIRM,'',{wide:true,large:true,allowVerticalScrolling:true,okButton:primary,cancelButton:cancel});
}
const create=()=>{const el=document.createElement('div');el.className='hw-ledger hw-manual';return el;};
export async function manualDialog(api,only=''){
    const ctx=api.context(),{st,c,valid}=ctx;
    const archiveKey=c.chatMetadata.hw_manual_archive;
    const archive=await readArchive(c.chatMetadata);
    const d=createDraft(st,api,archive);
    const first=only?d.ids.find(i=>d.get(i).n===only):d.ids.find(i=>d.get(i).p)??d.ids[0];
    if(first==null||!valid())throw Error(stale);
    const view={from:first,to:first},root=create(),q=sel=>root.querySelector(sel);
    let shown,found,dirty=false;
    const say=t=>{const out=q('.hm-msg');if(out)out.textContent=t;};
    function render(note=''){
        found=null;dirty=false;
        shown=renderTransfer(d,view,api);
        root.innerHTML=shown.html;
        say(note);
    }
    const destination=()=>({i:view.to,k:shown.target.code==='+'?q('[data-name]').value.trim():shown.target.name,custom:shown.target.code==='+'});
    function stage(){
        const kind=shown.target.kind;
        if(kind){
            const values=Object.fromEntries(Array.from(root.querySelectorAll('[data-value]'),el=>[el.dataset.value,el.value.trim()]));
            d.row(view.to,{...values,kind},view.row);
            view.row='';
        }else{
            const {i,k,custom}=destination();
            d.edit(i,k,q('[data-new]').value,custom);
            view.dest='t'+k;
        }
        render('Добавлено в черновик. Можно продолжить с другим полем.');
    }
    const safe=fn=>ev=>{try{if(!valid())throw Error(stale);fn(ev);}catch(error){say(error.message);}};
    const pending=()=>{if(dirty)throw Error('Сначала нажми «В черновик» или «Сбросить ввод».');};
    root.addEventListener('input',ev=>{
        if(ev.target.matches('[data-value],[data-name],[data-new]'))dirty=true;
    });
    root.addEventListener('change',safe(ev=>{
        const el=ev.target,id=el.dataset.pick;
        if(!id){if(el.hasAttribute('data-value'))dirty=true;return;}
        if(dirty){el.value=String(view[id]);pending();}
        if(id==='from'){view.from=view.to=+el.value;view.source=view.dest=undefined;}
        if(id==='source'){view.source=el.value;view.dest=undefined;}
        if(id==='to'){view.to=+el.value;view.dest=undefined;}
        if(id==='dest')view.dest=el.value;
        view.row=id==='row'?el.value:'';
        render();
    }));
    const consume=()=>{
        const rows=Array.from(root.querySelectorAll('[data-found]')).filter(x=>x.checked).map(x=>found[+x.dataset.found]);
        d.fill(rows);
        render('В черновике фрагментов из поиска · '+rows.length+'. Проверь изменения перед сохранением.');
    };
    root.addEventListener('click',safe(ev=>{
        const id=ev.target.closest('[data-do]')?.dataset.do;
        if(!id)return;
        if(id==='backup')return api.backup(c);
        if(id==='back'||id==='reset')return render();
        if(id==='stage')return stage();
        if(id==='all'||id==='none'){for(const el of root.querySelectorAll('[data-found]'))el.checked=id==='all';return;}
        if(id==='fill')return consume();
        const old=q('[data-old]');
        if(id==='select'){old.focus();old.select();return;}
        if(id==='copy'&&shown.target.kind){
            const text=fragment(shown.src.value,old.selectionStart,old.selectionEnd).selected;
            const note=q('[data-value="note"]');
            note.value=[note.value,text].filter(Boolean).join('\n');dirty=true;return say('Прочти заметку, заполни форму и добавь запись в черновик.');
        }
        pending();
        if(id==='auto'||id==='batch'){
            const who=id==='auto'?d.get(view.to).n:'';
            found=suggestions(d.work,api,who);
            root.innerHTML=renderSuggestions(found,who||'Все карточки');
            return;
        }
        if(id==='undo')return render(d.undo()?'Последний шаг отменён.':'Нет предыдущих шагов.');
        const target=destination();
        d.transfer(shown.src,old.selectionStart,old.selectionEnd,target,id);
        if(target.custom&&['move','copy'].includes(id))view.dest='t'+target.k;
        render('Изменение в черновике. Исходная карточка ещё не изменена.');
    }));
    render();
    while(valid()){
        const result=await popup(c,root,'Проверить изменения','Закрыть');
        if(!valid())throw Error(stale);
        if(!ok(result)){
            if(!dirty&&!d.changes().length)return;
            const warn=create();warn.innerHTML='<header><strong>Выйти без сохранения?</strong>Ввод и черновик будут потеряны.</header>';
            if(ok(await popup(c,warn,'Отбросить','Вернуться')))return;
            continue;
        }
        try{if(found)consume();if(dirty)stage();}catch(e){say(e.message);continue;}
        if(!d.changes().length){say('Изменений пока нет. Для выхода нажми «Закрыть».');continue;}
        const review=create();review.innerHTML=renderChanges(d);
        if(!ok(await popup(c,review,'Применить','К черновику')))continue;
        if(c.chatMetadata.hw_manual_archive!==archiveKey)throw Error(stale);
        return commitDraft(d,ctx,api);
    }
    throw Error(stale);
}
