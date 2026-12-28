// Дополнительная схема поверх шаблона пользователя. В снимок попадают только факты.
import {isDocumentTemplate,isDocumentRecord} from './records.js';
import {ownRows,status,adult,eq} from './person-ledger.js';
import {memoryFields} from './character-memory.js';
import {lifeOverlayFor} from './personal-data.js';
import {esc} from './utils.js';
import {current,fieldText,joinCurrent} from './runtime-field.js';

export const pets='Спутники и творения', items='Предметы';
const split=s=>s.split('|');
const power=split('Ранг|Тип силы|Школа|Талант|Навыки|Способности');
const creature=split('Особенности существа|Вид|Происхождение|Особые приметы|Характер|Связь с хозяином|Текущий приказ|Здоровье|Травмы|Запас сил');
const thing=split('Состояние вещи|Материал|Происхождение|Количество|Износ|Ношение|Влияние на носителя');
const profiles={
    npc:['Персонаж', [...power,...memoryFields]],
    pet:['Питомец',split('Хозяин|Привычки|Знает команды|Доверие|Потребности')],
    monster:['Монстр',split('Территория|Поведение|Уязвимости|Сопротивления|Отношение к группе')],
    creation:['Творение',split('Создатель|Назначение|Источник энергии|Заряд|Ограничения приказов|Целостность')],
    other:['Вещь',split('Назначение|Содержимое|Стоимость')],
    equip:['Одежда и украшения',split('Слот|Слой|Размер|Состояние ткани|Чары')],
    weapon:['Снаряжение',split('Слот|Комплект|Прочность|Чары')],
    artifact:['Артефакт',split('Заряд|Активация|Ограничения|Чары|Связан с')],
    relic:['Реликвия',split('Даритель|Значение|Связан с|Чары|Обет')],
    alchemy:['Алхимия',split('Дозы|Действие|Срок действия|До какого дня|Побочные эффекты')],
    keys:['Ключи и ценности',split('Открывает|Допуск|Содержимое|Стоимость')],
    document:['Книга или документ',split('Автор или источник|Тип документа|Язык|Краткое описание содержимого|Полное описание|Страницы|Прочитано страниц|Кто читал|Где остановились')]
};
export const bookTemplate={title:'Книги, записи и списки',target_group:items,trigger:'Именная книга, записка или документ. Не использовать для других вещей.',
    attributes:split('Название|Автор или источник|Краткое описание содержимого|Полное описание|Владелец и место').map(name=>({name,value:'',type:'text'}))};
export const petTemplate={title:'Питомец, монстр или творение',target_group:pets,trigger:'Питомец, монстр, фамильяр или созданное существо.',
    attributes:split('Вид, происхождение и облик|Ранг, способности и свойства|Привязка и приказы|Состояние и место|Целостность и здоровье').map(name=>({name,value:'',type:'text'}))};
const petIds=['pet','monster','creation'];
export const profileIds=g=>g===pets?petIds:g===items?Object.keys(profiles).slice(4):g==='Characters'?['npc']:[];
const qty=new Set(split('Количество|Прочитано страниц|Страницы|До какого дня'));
const scale=new Set(split('Прочность|Дозы|Заряд|Здоровье|Запас сил|Целостность'));
export const counterField=k=>qty.has(k)||scale.has(k);
export function amount(v,key){
    const m=/^(0|[1-9]\d{0,7})(?:\s*\/\s*([1-9]\d{0,7}))?$/.exec(String(v??'').trim());
    if(!m||m[2]&&(!scale.has(key)||+m[1]>+m[2]))return null;
    return [+m[1],m[2]?+m[2]:null];
}
const npcHints={
    'Характер и мировоззрение':'Ключевые черты характера, принципы, темперамент, манера общения и отношение к людям',
    'Знания и источники':'Что персонаж достоверно знает (факты, события, тайны), от кого и когда узнал',
    'Мысли и мотивы':'Текущие мысли, переживания и главные внутренние мотивы персонажа',
    'Текущая задача':'Чем занят прямо сейчас или ближайшая практическая задача',
    'Личные цели':'Долгосрочные цели, желания и планы персонажа',
    'Связи с другими':'Семья, родственники, союзники, враги и отношения с другими персонажами',
    'Самочувствие и лечение':'Физическое состояние, усталость, раны, болезни, лечение и зависимости',
    'При себе':'Предметы, деньги и вещи, которые персонаж носит с собой сейчас',
    'Оставлено':'Вещи персонажа, оставленные дома, в комнате или на хранении',
    'Границы':'Личные границы, табу, принципы и условия, которые персонаж отстаивает',
    'Отношение к герою':'Текущее отношение к герою, степень доверия, привязанности или недоверия и причины',
    'Манера речи':'Интонация, словарь, привычные обороты и стиль речи персонажа',
    'Опорные черты':'Главные неизменные черты личности и темперамента',
    'Обязательства':'Обещания, долги, клятвы и взятые на себя обязанности',
    'Опасения':'Страхи, тревоги и чего персонаж избегает',
    'Привычки':'Бытовые и поведенческие привычки, жесты, распорядок',
    'Травмы':'Актуальные физические раны, переломы, синяки и последствия травм',
    'Зависимости':'Активные зависимости от веществ или эффектов (или отсутствие зависимостей)',
    'Особые приметы':'Шрамы, родинки, метки, татуировки и отличительные черты внешности',
};
const hint=k=>qty.has(k)?'Целое число от 0':scale.has(k)?'Число или текущее / предел, например 3/5':
    k==='Ношение'?'Надето, при себе или оставлено':k==='Навыки'||k==='Способности'?'Название ур. 2 (30%), через запятую':
    k==='Ранг'?'0–10 или Абсолют':k==='Талант'?'F, E, D, C, B, A, S или Нет':npcHints[k]||'Только установленный факт';
export function profile(e,category){
    const ids=profileIds(e.g);
    if(!ids.length)return '';
    if(ids.includes(e.hwProfile))return e.hwProfile;
    if(e.g==='Characters')return 'npc';
    const txt=[e.n,e.tpl,e.a?.['Вид, происхождение и облик'],e.a?.Вид,e.a?.Тип].join(' ');
    if(e.g===pets){
        const t=txt.replace(/питомец, монстр или творение/gi,'');
        return /голем|гомункул|конструкт|автоматон|творени|созданн|механическ/i.test(t)||e.a?.Создатель?'creation':
            /монстр|чудовищ|дикий|дикая|чудищ|бестия/i.test(t)||e.a?.Территория?'monster':'pet';
    }
    if(isDocumentRecord(e.n||'',e.a)||isDocumentTemplate({title:e.tpl}))return 'document';
    if(ids.includes(e.cat))return e.cat;
    const c=category?.(e);
    if(ids.includes(c))return c;
    return 'other';
}
export const profileTitle=id=>profiles[id]?.[0]||'';
export function overlay(id){
    if(!Object.hasOwn(profiles,id))return [];
    const base=petIds.includes(id)?[...creature,...power]:id==='npc'?[]:id==='document'?['Происхождение','Количество','Состояние вещи']:thing;
    return [...new Set([...base,...profiles[id][1]])].map(name=>({name,value:'',type:'text',group:profiles[id][0],rule:hint(name),hwOptional:true}));
}
const byGroup=new Map();
function fields(g){
    if(!byGroup.has(g))byGroup.set(g,new Map(profileIds(g).flatMap(overlay).map(a=>[a.name.toLowerCase(),a.name])));
    return byGroup.get(g);
}
export function extraField(e,key){return fields(e.g).get(String(key).trim().toLowerCase());}
export function extend(t,id){
    const keys=new Set(t.attributes.map(a=>a.name.toLowerCase()));
    return {...t,hwProfile:id,attributes:[...t.attributes,...overlay(id).filter(a=>!keys.has(a.name.toLowerCase()))]};
}
export function variants(tpls){
    return tpls.flatMap(t=>{
        if(t.target_group==='Characters')return [extend(t,'npc')];
        if(![items,pets].includes(t.target_group))return [t];
        if(isDocumentTemplate(t))return [extend(t,'document')];
        const ids=profileIds(t.target_group).filter(id=>id!=='document');
        const auto=extend(t,t.target_group===pets?'pet':'other');
        auto.hwProfile='';
        auto.attributes=auto.attributes.filter(a=>!a.hwOptional||(t.target_group===pets?[...creature,...power]:thing).includes(a.name));
        return [auto,...ids.map(id=>({...extend(t,id),label:t.title+' · '+profileTitle(id)}))];
    });
}
// Вручную выбранные поля и нестандартные шаблоны не переписываем.
export function extraMeta(e,key){
    if(!extraField(e,key))return '';
    if(power.includes(key))return 'Развитие';
    return e.g===pets?'Существо':e.g===items?'Свойства и учёт':'Личная память';
}
export function fieldOK(k,v,old){
    if(!qty.has(k)&&!scale.has(k))return true;
    const m=amount(v,k),before=amount(old,k);
    if(!m)return false;
    return !before?.[1]||m[1]===before[1];
}
export function counter(e,k,step){
    if(![items,pets].includes(e.g)||!(qty.has(k)||scale.has(k))||!extraField(e,k)||![-1,1].includes(step)||e.m?.[k]?.hidden||e.m?.[k]?.type==='number')throw Error('Недоступный счётчик.');
    const m=amount(visible(e,k),k);
    if(!m)throw Error('Сначала укажи значение.');
    const [value,max]=m,after=value+step;
    const pages=k==='Прочитано страниц'?amount(visible(e,'Страницы'),'Страницы')?.[0]:null;
    if(after<0||after>(max??pages??99999999))throw Error('Достигнут предел.');
    setCurrent(e,k,String(after)+(max?'/'+max:''));
}
function visible(e,k){return fieldText(e,k,true);}
function setCurrent(e,k,v){
    const old=e.a[k],active=current(old);
    // Поменялась действующая цифра, а не неподтверждённая отложенная запись.
    const retained=old!==active?old.slice(active.length):'';
    e.a[k]=joinCurrent(v,retained);
}
export function effectLinks(st,e){
    const out=[];
    const match=(name,g)=>{const a=st.ents.filter(x=>x.g===g&&eq(x.n,name));return a.length===1?a[0]:null;};
    const subjects=e.g===items?st.ents.filter(x=>x.g==='Characters'||x.p||x.g===pets):[e];
    for(const actor of subjects){
        if(adult(actor))for(const r of ownRows(actor)){
            if(r.kind!=='item'||!status(r,st.time).active)continue;
            const item=match(r.name,items);
            if(!item||e.g===items&&item!==e)continue;
            const different=item.holder&&!eq(item.holder,actor.n)||item.locKey||/^оставлено$/i.test(visible(item,'Ношение')||'');
            out.push([item,actor,different?'Проверь место и активное влияние':r.effect||'Действует',true]);
        }
        const owned=e.g===items?[e]:st.ents;
        for(const it of owned){
            if(it.g!==items||!it.holder||!eq(it.holder,actor.n)||!/^надето$/i.test(visible(it,'Ношение')||''))continue;
            if(out.some(([item,a])=>item===it&&a===actor))continue;
            const effect=visible(it,'Влияние на носителя');
            if(String(visible(it,'Количество')??'1')!=='0')out.push([it,actor,String(effect||'Надето'),false]);
        }
    }
    return out;
}
export function profileHint(st,e,scene,day){
    if(!profileIds(e.g).length||!st)return '';
    const out=[];
    if(e.g===items){
        if(e.holder)out.push('У кого · '+e.holder);
        else if(e.locKey)out.push('Место · '+e.locKey);
        for(const k of ['Количество','Заряд','Дозы','Прочность'])if(amount(visible(e,k),k)?.[0]===0)out.push(k+' исчерпано');
        if(visible(e,'До какого дня')&&Number(visible(e,'До какого дня'))<day)out.push('Срок истёк');
    }else if(/одежд|экипир|предмет|надел|надет|носит|сним|эффект|влияни|плащ|кольц|амулет/i.test(scene)){
        for(const [item,,effect,priv] of effectLinks(st,e))if(!priv&&out.length<4)out.push(item.n+' → '+effect);
    }
    return out.join(' · ').slice(0,200);
}
export function profilePanel(st,e,category){
    const id=profile(e,category);
    if(!id)return '';
    const buttons=[];
    for(const k of Object.keys(e.a||{})){
        const v=visible(e,k);
        if(![items,pets].includes(e.g)||!extraField(e,k)||!amount(v,k)||!scale.has(k)&&!['Количество','Прочитано страниц'].includes(k)||e.m?.[k]?.hidden||e.m?.[k]?.type==='number')continue;
        buttons.push('<div class="hl-bar"><b>'+esc(k)+' · '+esc(v)+'</b>'+[-1,1].map(n=>'<button type="button" class="hl-btn" data-act="resource-step" data-field="'+esc(k)+'" data-step="'+n+'">'+(n<0?'−1':'+1')+'</button>').join('')+'</div>');
    }
    const bag=st.ents.filter(x=>x.g===items&&x.holder===e.n&&/^при себе$/i.test(visible(x,'Ношение')||''));
    const carry=bag.length?'<p>При себе · '+bag.map(x=>esc(x.n)).join(', ')+'</p>':'';
    const related=effectLinks(st,e).map(([it,actor,msg,priv])=>'<p>'+esc(e===it?actor.n:it.n)+' · '+esc(msg)+(priv?' · запись персонажа':'')+'</p>').join('');
    return '<details class="hw-fold hw-ledger-short"><summary>'+esc(id==='npc'?'Память и характеристики':'Свойства · '+profileTitle(id))+'</summary>'+buttons.join('')+carry+related+
        '<div class="hl-bar"><button type="button" class="hl-btn" data-act="profile-edit">Настроить поля</button><button type="button" class="hl-btn" data-act="profile-wear">Передать или надеть</button></div></details>';
}
export async function profileEditor(api,name,category){
    const {c,st,valid}=api.context(),e=st.ents.find(x=>x.n===name);
    if(!e||!valid())throw Error('Дождись завершения хода и учёта.');
    const ids=profileIds(e.g);
    if(!ids.length)return;
    const root=document.createElement('div'),id=profile(e,category),cache=new Map();
    root.className='hw-ledger';
    root.innerHTML='<h3>'+esc(name)+'</h3><p>Пустые поля не займут места. При смене типа заполненные поля останутся в карточке. Для удаления используй обычный редактор поля.</p>'+
        '<label>Профиль<select class="text_pole">'+ids.map(x=>'<option value="'+x+'" '+(x===id?'selected':'')+'>'+profileTitle(x)+'</option>').join('')+'</select></label><div class="hl-grid"></div>';
    const sel=root.querySelector('select'),grid=root.querySelector('.hl-grid');
    function paint(){
        for(const el of grid.querySelectorAll('textarea'))cache.set(el.dataset.k,el.value);
        const fieldsList=sel.value==='npc'?[...overlay(sel.value),...lifeOverlayFor(e)]:overlay(sel.value);
        grid.innerHTML=fieldsList.filter(a=>!api.blocked?.(e,a.name)&&!e.m?.[a.name]?.hidden&&e.m?.[a.name]?.type!=='number').map(({name:k,rule})=>
            '<label>'+esc(k)+'<textarea rows="2" class="text_pole" data-k="'+esc(k)+'" placeholder="'+esc(rule)+'">'+esc(cache.get(k)??e.a?.[k]??'')+'</textarea></label>').join('');
    }
    sel.addEventListener('change',paint);paint();
    const ok=await c.callGenericPopup(root,c.POPUP_TYPE.CONFIRM,'',{wide:true,large:true,allowVerticalScrolling:true,okButton:'Сохранить',cancelButton:'Отмена'});
    if(ok!==true&&ok!==1)return;
    for(const el of grid.querySelectorAll('textarea'))cache.set(el.dataset.k,el.value);
    const changes=Array.from(cache,([k,v])=>[k,v.trim()]).filter(([k,v])=>v&&v!==String(e.a[k]??''));
    for(const [k,v] of changes)if(!fieldOK(k,v))throw Error(k+' · '+hint(k));
    if(!changes.length&&id===sel.value)return;
    await api.commit(valid,'Характеристики · '+name,draft=>{
        const x=draft.ents.find(o=>o.n===name);
        if(!x||x.g!==e.g)throw Error('Карточка изменилась.');
        if(x.g!=='Characters'){x.hwProfile=sel.value;if(x.g===items)x.cat=sel.value==='document'?'keys':sel.value;}
        for(const [k,v] of changes)x.a[k]=v;
        return [name];
    });
}
// Обычный ход получает только относящиеся к нему ключи.
export function extraGuide(text){
    const s=String(text).toLowerCase(),lines=[];
    if(/монстр|питом|голем|фамильяр|творени|звер[ьяю]|волк|дракон|конструкт/.test(s))lines.push('Спутники и творения: Вид, Хозяин или Создатель, Текущий приказ, Здоровье, Запас сил, Заряд, Территория. Развитие как у NPC через ledger.');
    if(/вещ[ьи]|артефакт|одежд|надел|снял|амулет|плащ|доз[уыа]|заряд|зель|реликви|книг|дневник|прочита|ключ[аи]? |предмет|эликсир/.test(s))lines.push('Предметы: Ношение (Надето/При себе/Оставлено), holder или locKey, Слот, Влияние на носителя, Чары, Открывает, Даритель, Действие, Где остановились. Количество, Дозы, Заряд, Прочитано страниц — лишь явный новый итог цифрами, сохраняй /предел.');
    return lines.length?'\nПоля set/create по факту. '+lines.join(' '):'';
}
export function explicitProfile(e,group,template){
    const text=String(group||'')+' '+String(template||'');
    if(e.g===pets){
        const t=text.replace(/Спутники и творения|Питомец, монстр или творение/gi,'');
        if(/монстр|чудовищ|monster/i.test(t))e.hwProfile='monster';
        else if(/творени|голем|конструкт/i.test(t))e.hwProfile='creation';
        else if(/питом|фамильяр|\bpet/i.test(t))e.hwProfile='pet';
    }
    if(e.g===items&&!isDocumentTemplate({title:template})){
        const key=/реликви/i.test(text)?'relic':/алхими/i.test(text)?'alchemy':/одежд|украшени/i.test(text)?'equip':/артефакт/i.test(text)?'artifact':'';
        if(key){e.hwProfile=key;e.cat=key;}
    }
}
const namesForCounter={
    'Заряд':/заряд|энерги/i,'Здоровье':/здоров|жизн|очк/i,'Запас сил':/сил|вынослив/i,
    'Дозы':/доз|порци/i,'Количество':/количеств|остал|штук|единиц/i,'Целостность':/целостн/i,
    'Прочность':/прочност/i,'Прочитано страниц':/страниц|прочита/i,'Страницы':/страниц/i,'До какого дня':/годен|годна|срок/i
};
export function checkChange(e,k,v,opt){
    if(!fieldOK(k,v,visible(e,k)))return false;
    if(!Object.hasOwn(namesForCounter,k)||!opt?.sourceHash)return true;
    if(!opt.narrative)return false;
    if(e.n.trim().length<2)return false;
    const first=e.n.toLowerCase().split(/[\s—-]+/)[0],stem=first.length>=5?first.slice(0,-1):first;
    const m=amount(v,k);
    if(k==='Прочитано страниц'&&m[0]>(amount(visible(e,'Страницы'),'Страницы')?.[0]??Infinity))return false;
    return String(opt.narrative).toLowerCase().split(/(?<=[.!?])\s+|\n/).some(s=>{
        if(s.includes('?')||!s.includes(stem)||!namesForCounter[k].test(s)||/возможно|наверно|завтра|вчера|раньше|если |было |мог бы|собира|планиру|хочет|думает|не стал/.test(s))return false;
        const values=[...s.matchAll(/\d+(?:\s*\/\s*\d+)?/g)].map(t=>t[0].replace(/\s/g,''));
        if(values.length>1&&!values.includes(m.join('/')))return false;
        return values.includes(m.join('/').replace(/\/$/,''))||m[1]===amount(visible(e,k),k)?.[1]&&values.includes(String(m[0]));
    });
}
export function currentText(e,k,v){
    if(!/^(?:Состояние вещи|Особенности существа|Описание и свойства|Описание|Состояние и статус|Владелец и место|Вид, происхождение и облик|Привязка и приказы|Целостность и здоровье|Состояние и место|Свойства|Параметры|Прогресс чтения|Статус)$/i.test(k))return v;
    if(typeof v!=='string')return v;
    if(v.includes('[')){
        if((v.match(/\[/g)||[]).length!==(v.match(/\]/g)||[]).length)return v;
        return v.split(/(\[[^\[\]]*\])/g).map((part,i)=>i%2||part.includes('[')?part:currentText(e,k,part)).join('');
    }
    return v.replace(/(^|[;|\n])(\s*)([а-яё ]{2,48})(\s*[:=]\s*)(\d+(?:\s*\/\s*\d+)?)(?=\s*(?:[;|\n]|\.?$))/gi,(match,sep,prefix,name,colon)=>{
        const canonical=extraField(e,({'заряды':'Заряд','доз':'Дозы','зарядов':'Заряд','прочитано':'Прочитано страниц'})[name.trim().toLowerCase()]||name);
        const value=visible(e,canonical);
        return (qty.has(canonical)||scale.has(canonical))&&amount(value,canonical)?sep+prefix+name+colon+value:match;
    });
}

// Единственный источник положения — карточка вещи. Обе стороны меняют её, без копий в данных носителя.
export function setWear(st,itemName,who,mode){
    const it=st.ents.filter(x=>x.g===items&&x.n===itemName);
    const actors=st.ents.filter(x=>(x.p||x.g==='Characters'||x.g===pets)&&x.n===who);
    if(it.length!==1||actors.length!==1||!['Надето','При себе'].includes(mode))throw Error('Нужны однозначные имена вещи и носителя.');
    const e=it[0];
    if(e.m?.Ношение?.hidden||e.m?.Ношение?.type==='number'||e.hwRetired?.some(x=>eq(x.k,'Ношение')))throw Error('Проверь настройки поля «Ношение».');
    if(amount(visible(e,'Количество'),'Количество')?.[0]===0)throw Error('Предмет закончился.');
    const slot=visible(e,'Слот'),layer=visible(e,'Слой');
    if(mode==='Надето'&&slot){
        const busy=st.ents.some(x=>x!==e&&x.g===items&&x.holder===who&&visible(x,'Ношение')==='Надето'&&eq(visible(x,'Слот'),slot)&&eq(visible(x,'Слой'),layer));
        if(busy)throw Error('Слот этого слоя уже занят. Сначала сними прежнюю вещь.');
    }
    if(effectLinks(st,e).some(([,a,,priv])=>priv&&(mode!=='Надето'||a.n!==who)))throw Error('Сначала заверши действующее влияние в личных данных прежнего носителя.');
    e.holder=who;delete e.locKey;delete e.posManual;setCurrent(e,'Ношение',mode);
    return [e.n];
}
export async function wearEditor(api,name){
    const {c,st,valid}=api.context(),e=st.ents.find(x=>x.n===name);
    if(!e||!valid())throw Error('Дождись завершения хода и учёта.');
    const isItem=e.g===items;
    const choices=st.ents.filter(x=>isItem?(x.p||x.g==='Characters'||x.g===pets):x.g===items);
    if(!choices.length)throw Error('Нет подходящих карточек.');
    const root=document.createElement('div');
    root.className='hw-ledger';
    root.innerHTML='<h3>'+esc(name)+'</h3><label>'+(isItem?'Кому':'Какую вещь')+'<select class="text_pole" data-choice><option value="">Выбери карточку</option>'+
        choices.sort((a,b)=>a.n.localeCompare(b.n,'ru')).map(x=>'<option value="'+esc(x.n)+'" '+(isItem&&x.n===e.holder?'selected':'')+'>'+esc(x.n)+(x.holder?' · '+esc(x.holder):'')+'</option>').join('')+
        '</select></label><label>Положение<select class="text_pole" data-mode><option>При себе</option><option>Надето</option></select></label><p>Меняет текущего носителя и снимает ручную фиксацию места. Оригинал описания сохраняется. Влияние надетой вещи видно в обеих карточках.</p>';
    const ok=await c.callGenericPopup(root,c.POPUP_TYPE.CONFIRM,'',{okButton:'Применить',cancelButton:'Отмена',allowVerticalScrolling:true});
    if(ok!==true&&ok!==1)return;
    const val=root.querySelector('[data-choice]').value,mode=root.querySelector('[data-mode]').value;
    if(!val)throw Error('Карточка не выбрана.');
    await api.commit(valid,'Ношение · '+name,st=>setWear(st,isItem?name:val,isItem?val:name,mode));
}
