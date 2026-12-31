import {frameMarkup,bindFrame} from './avatar-frame.js';
import {esc} from './utils.js';
import {MAX_REFS,KINDS,ROLES,roleList,composePicture,imageSrc,loadPhoto,uploadResult,defaultRole,referenceRole,isScenery,imageShape} from './studio.js';

const option=(v,text,chosen)=>`<option value="${esc(v)}"${chosen===v?' selected':''}>${esc(text)}</option>`;
const list=(key,title,values,selected='')=>`<label>${title}<select class="text_pole" data-r="${key}">${option('','На выбор модели',selected)}${values.map(x=>option(x,x,selected)).join('')}</select></label>`;
const btn=(k,label,icon='',cls='')=>`<button type="button" class="hw-s-btn ${cls}" data-r="${k}">${icon?'<i class="fa-solid fa-'+icon+'"></i> ':''}${label}</button>`;
export function studioMarkup(api,details,oldWarning=''){
    const {actor,outfit,profiles,profile,currentImage,mode,studio:s}=api;
    const person=s.kind==='portrait'||s.kind==='outfit',pose=person||['scene','creature'].includes(s.kind);
    const saved=!!outfit?.img,plain=!!api.generic;
    const landscape=isScenery(s.kind);
    const chosen=saved?'saved':actor?'none':plain&&currentImage?'current':plain&&landscape?'pending':'ref';
    const target=actor?'Портрет образа':'Изображение';
    const action=s.kind==='outfit'?'Для комплекта заполни название и одежду. Можно нажать «Описать по фото».':
        plain&&landscape?'Референсы служат подсказками. Нажми «Создать вариант», затем «Применить», либо явно выбери исходное фото.':
        plain?'Сохранится только выбранное изображение. Текст карточки и сцены не изменится.':'Проверь данные и выбери иллюстрацию предмета.';
    const via=s.direct&&s.route!=='st'?'nano':'st';
    return `<div class="hw-s-head"><div><small>СТУДИЯ ИЗОБРАЖЕНИЙ</small><h3>${esc(s.title||KINDS[s.kind])}</h3></div><span>${esc(KINDS[s.kind])}</span></div>
    ${oldWarning}
    <div class="hw-s-jump">${btn('go-input','Источники')}${btn('go-view','Результат')}${btn('go-render','Генератор')}</div>
    <div class="hw-s-columns">
    <div class="hw-s-spec">
        <h4>Источники <small data-r="counter">0 из ${MAX_REFS}</small></h4>
        <button type="button" data-r="pick" class="hw-ref-drop"><i class="fa-regular fa-images"></i><strong>Добавить фото</strong><small>Перетащи файл или нажми Ctrl + V · до 15 МБ</small></button>
        <input hidden data-r="files" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple>
        <div class="hw-s-inline">
        ${currentImage?btn('use-current',person?'Лицо с портрета':'Из текущего фото','fa-circle-plus'):''}
        ${saved&&outfit.img!==currentImage?btn('use-saved','Из образа','fa-shirt'):''}
        ${s.sources?.length?btn('shelf-toggle','Из игры','fa-book-open'):''}</div>
        ${s.sources?.length?`<section class="hw-s-shelf" data-r="shelf" hidden><label>Поиск по названию<input class="text_pole" data-r="search" placeholder="Персонаж, предмет или место"></label><div data-r="shelf-list"></div></section>`:''}
        <div data-r="preview" class="hw-ref-preview hw-s-refs"></div>
        ${!plain&&!actor?`<label>Что создать<select data-r="kind" class="text_pole">${option('item','Предмет',mode)}${option('equip','Одежда или украшение',mode)}</select></label>`:''}
        <label>Пожелания<textarea class="text_pole" rows="2" data-r="wish" maxlength="500" placeholder="${person?'Сохрани лицо, подбери плащ к сапогам':'Что сохранить, изменить или добавить'}"></textarea></label>
        <label>Профиль для распознавания<select class="text_pole" data-r="profile">${option('','Выбери модель с поддержкой фото',profile)}${profiles.map(p=>option(p.id,p.name||p.id,profile)).join('')}</select></label>
        ${btn('scan','Описать по фото','fa-wand-magic-sparkles')}
        <small>Один запрос с добавленными фото, их ролями и пожеланием. ${profiles.length?'':'Добавь профиль Chat Completion в Connection Manager. '}Поля можно заполнить вручную.</small>
        ${plain?'<label>Описание для рисунка<textarea class="text_pole" rows="3" data-r="desc" placeholder="Можно оставить пустым"></textarea></label>':details}
        <details class="hw-s-config" open><summary>Композиция</summary>
        ${person?'<label class="hw-ref-check"><input type="checkbox" checked data-r="lock"> Сохранить лицо, причёску и телосложение</label>':''}
        <div class="hw-s-pair">${list('frame','Кадр',landscape?['Общий план','Средний план','Широкий план','Панорама','Деталь']:pose?['Портрет по плечи','По пояс','В полный рост','Общий план','Крупный план']:['Общий план','Крупный план','Деталь','Панорама'],s.kind==='outfit'?'В полный рост':s.kind==='portrait'?'По пояс':'')}
        ${list('angle','Ракурс',landscape?['С уровня глаз','Сверху','Снизу','С высоты птичьего полёта','Вид в плане сверху']:['Анфас','В три четверти','В профиль','Со спины','Сверху','Снизу','На уровне глаз','Вид в плане сверху'])}</div>
        ${s.kind==='scene'?'<label>Действие в кадре<input class="text_pole" data-r="pose" maxlength="160" placeholder="Например: фонарь качается на ветру"></label>':pose?'<label>Поза и действие<input class="text_pole" data-r="pose" maxlength="160" placeholder="Свободно стоит, чуть повернувшись"></label>':''}
        <label>${pose?'Фон и освещение':'Окружение и освещение'}<input class="text_pole" data-r="background" maxlength="200" placeholder="Каменная арка в вечернем свете"></label>
        <label>Стиль<input class="text_pole" data-r="style" maxlength="1100" value="${esc(s.style||'')}"></label>
        <label>Исключить<input class="text_pole" data-r="negative" maxlength="500" value="${esc(s.negative||'')}"></label></details>
        <details class="hw-s-config"><summary>Исходное описание и итоговый запрос</summary>
            ${s.sceneContext?`<p>Сначала текстовая модель опишет выбранный ответ. Предыдущий ответ может уточнить только недостающие видимые детали.</p>
            <label>Описание сцены от модели<textarea data-r="scene-description" class="text_pole" rows="4" maxlength="2200" placeholder="Появится при создании первого варианта"></textarea></label>`:''}
            <label>${s.sceneContext?'Дополнительные детали сцены':'Что взять из игры'}<textarea data-r="subject" class="text_pole" rows="4" maxlength="2300">${esc(s.subject||'')}</textarea></label>
            ${s.detail||s.prepareScene?btn('detail','Детализировать с ИИ','fa-wand-magic-sparkles')+'<small>Один текстовый запрос. Изменит описание выше без генерации изображения. Фотографии сюда не отправляются.</small>':''}
            <label>Будет отправлено генератору<textarea data-r="prompt" class="text_pole" rows="7" readonly></textarea></label>
        </details>
    </div>
    <div class="hw-s-result">
        <h4>Предпросмотр <small data-r="which"></small></h4>
        <div data-r="portrait" class="hw-s-stage" title="Открыть крупно"></div>
        <div class="hw-s-inline" data-r="preview-tools" hidden>${btn('zoom','Увеличить','fa-magnifying-glass-plus')}<a data-r="download" class="hw-s-download" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" download>Скачать</a>${currentImage?btn('original','Оригинал','fa-image'):''}</div>
        <div data-r="large" class="hw-s-zoom" hidden><div data-r="fullsize"></div>${btn('close-large','Вернуться','fa-xmark')}</div>
        <div class="hw-s-gallery" data-r="results"></div>
        <label>${target} при сохранении<select class="text_pole" data-r="photo">
        ${plain&&landscape&&!currentImage?option('pending','Сначала выбери результат',chosen):''}
        ${saved?option('saved','Оставить прежний',chosen):''}
        ${currentImage?option('current',actor?'Текущий портрет персонажа':'Текущее изображение',chosen):''}
        ${option('ref',landscape?'Использовать первое фото без генерации':'Первое загруженное фото',chosen)}
        ${!plain?option('none',actor?'Не менять портрет при надевании':'Без изображения',chosen):''}
        <option value="render" disabled>Результат генерации</option>
        </select></label>
        <small data-r="storage"></small>
        ${['room','place','scene'].includes(s.kind)||s.noFrame?'':frameMarkup()}
        ${s.active?`<label class="hw-ref-check"><input type="checkbox" data-r="bind" checked>Привязать к образу «${esc(s.active)}»</label>`:''}
        <label>Генератор<select class="text_pole" data-r="route">${option('nano','NanoGPT · фото и текст',via)}${option('st','SillyTavern · только текст',via)}</select></label>
        <div data-r="direct">
        <label>Модель NanoGPT<input class="text_pole" data-r="model" list="hw-s-models" value="${esc(s.model||'')}" autocomplete="off" placeholder="ID модели с поддержкой фото"></label>
        <datalist id="hw-s-models" data-r="models"></datalist>
        ${s.direct?btn('list','Загрузить модели','fa-rotate'):'<small>Нужен «Прямой ключ NanoGPT» в настройках изображений HW Engine.</small>'}
        <div data-r="catalog"></div>
        <label data-r="mode-row" hidden>Передача референсов<select class="text_pole" data-r="format">
        ${option('auto','Авто по модели',s.format||'auto')}${option('json','JSON · генерация с фото',s.format)}${option('files','Файлы · редактирование',s.format)}</select></label>
        <small data-r="route-info"></small></div>
        <small data-r="hint"></small>
        ${btn('generate','Создать вариант','fa-palette','hw-s-primary')}
        <div data-r="status" role="status" aria-live="polite"></div>
        <small>${action} Закрой окно без сохранения, чтобы оставить всё как было.</small>
    </div></div>`;
}
export function thumbMarkup(r,i,kind){
    return `<div class="hw-s-tile"><img src="${r.url}" alt="Фото ${i+1}"><b>${i+1}</b>
    <button class="hw-ref-x" type="button" data-del="${i}" aria-label="Убрать фото ${i+1}">×</button>
    <select class="text_pole" aria-label="Роль фото ${i+1}" data-role="${i}">${roleList(kind).map(k=>option(k,ROLES[k],r.role)).join('')}</select>
    <input class="text_pole" aria-label="Деталь фото ${i+1}" maxlength="64" data-note="${i}" value="${esc(r.note||'')}" placeholder="Деталь или имя">
    <button type="button" class="hw-ref-main" data-first="${i}" ${!i?'disabled':''}>${i?'Сделать главным':'Главное фото'}</button></div>`;
}
const preview=(src,label)=>`<img src="${esc(src)}" referrerpolicy="no-referrer" alt="${esc(label)}">`;
export function bindStudio(root,api,refs,{get:$,job,say,valid,makeReference,render}){
    const s=api.studio,results=[];
    let selected=-1,known=[],stale=false,checked=false,preparedScene='';
    const val=k=>$(k)?.value||'';
    const setText=(k,t)=>{if($(k))$(k).textContent=t;};
    const direct=()=>val('route')==='nano';
    const crop=bindFrame($,api);
    const output=()=>results[selected];
    const files=()=>!!refs.length&&(val('format')==='files'||val('format')!=='json'&&/(?:^|[/:_-])(?:edit|edits|editing)(?:[/:_-]|$)/i.test(val('model')));
    function choices(){
        const list=known.filter(x=>x.min<=MAX_REFS&&(!refs.length||x.max>0));
        const label=x=>x.name+(x.max?' · '+x.min+'–'+x.max+' фото':' · только текст');
        const available=list.filter(x=>refs.length>=x.min&&refs.length<=x.max);
        const rows=[...available,...list.filter(x=>!available.includes(x))];
        return rows.map(x=>option(x.id,label(x),val('model'))).join('');
    }
    const sceneDescription=()=>$('scene-description')?val('scene-description'):preparedScene;
    const request=()=>composePicture({kind:s.kind,refs:direct()?refs:[],
        subject:s.sceneContext?[sceneDescription(),val('subject')].filter(Boolean).join('\n'):val('subject'),
        desc:val('desc'),wish:val('wish'),
        style:val('style'),negative:val('negative'),pose:val('pose'),angle:val('angle'),frame:val('frame'),background:val('background'),lock:!!$('lock')?.checked});
    function update(){
        if($('prompt'))$('prompt').value=request();
        if($('direct'))$('direct').hidden=!direct();
        const card=known.find(k=>k.id===val('model').trim());
        if(known.length&&$('catalog')?.querySelector?.('select')&&$('catalog').hwCount!==refs.length){
            $('catalog').hwCount=refs.length;
            $('catalog').querySelector('select').innerHTML=option('','Выбери модель')+choices();
        }
        if($('mode-row'))$('mode-row').hidden=!refs.length;
        const shape=imageShape(s.size,card),format=Object.values(shape)[0];
        const formatHint=s.size?(format?'Формат по каталогу: '+format+'.':card?'Для '+s.size+' в каталоге нет подходящего формата; размер определит модель.':'Запрос: '+s.size+'. Фактический формат зависит от возможностей модели.'):'';
        setText('route-info',(refs.length?(files()?'Файлы · нужна модель редактирования':'JSON · нужны входные изображения у модели')+(card?' · принимает '+card.min+'–'+card.max:' · ID не проверен. '):'')+formatHint);
        setText('counter',refs.length+' из '+MAX_REFS);
        const reason=card&&refs.length<card.min?'Добавь минимум '+card.min+' фото. ':card&&refs.length>card.max?(card.max?'Лимит этой модели — '+card.max+' фото. ':'Эта модель принимает только текст. '):'';
        setText('hint',direct()?reason+'В NanoGPT уйдут запрос и фото ('+refs.length+'). Один вариант за нажатие. Возможна оплата.':
            'Только текст через Image Generation. Сначала нажми «Описать по фото» или заполни описание вручную. Создание варианта может быть платным.');
        if($('generate'))$('generate').disabled=!!root.hwStudioBusy||direct()&&(!s.direct||!val('model').trim()||!!reason);
        if(direct()&&!s.direct)setText('hint','Для отправки референсов нужен прямой ключ NanoGPT в настройках изображений HW.');
        if(direct()&&s.direct&&!val('model').trim())setText('hint','Нажми «Загрузить модели» и выбери модель для этого типа изображения.');
    }
    function gallery(){
        if(!$('results'))return;
        const key=results.length+'-'+selected+'-'+val('photo');
        if($('results').hwSignature===key)return;
        $('results').hwSignature=key;
        $('results').innerHTML=results.map((r,i)=>`<button type="button" data-result="${i}" aria-pressed="${i===selected&&val('photo')==='render'}" title="Вариант ${i+1}">${preview(r.url,'Вариант '+(i+1))}</button>`).join('');
    }
    function paint(){
        const pick=val('photo'),option=$('photo').querySelector?.('option[value="render"]');
        if(option)option.disabled=!output();
        const entry=pick==='render'?output():null;
        const url=entry?.url||(pick==='ref'?refs[0]?.url:pick==='current'?api.currentImage:pick==='saved'?api.outfit?.img:'');
        const src=imageSrc(url?api.safeUrl(url):'');
        const box=$('portrait');
        if($('preview-tools'))$('preview-tools').hidden=!src;
        if($('download')){
            $('download').hidden=!src||root.hwStudioBusy;
            if(src)$('download').href=src;
            else $('download').removeAttribute?.('href');
        }
        crop?.show(entry||(pick==='ref'?refs[0]:pick),src,pick);
        if(box.hwShown!==src){
            box.hwShown=src;
            box.innerHTML=src?preview(src,'Выбранное изображение'):'<span><i class="fa-regular fa-image"></i>Здесь появится выбранный снимок или результат генерации</span>';
        }
        setText('which',entry?'Вариант '+(selected+1):pick==='ref'&&src?'Главное фото':src?'Сохранённое':'');
        setText('storage',pick==='pending'?'Сначала создай вариант или явно выбери фото без генерации.':entry?(stale?'Настройки изменились. Выбран предыдущий вариант. ':'')+'При подтверждении сохранится выбранный результат.':
            pick==='ref'?'Сохранится главное фото. Остальные снимки используются как подсказки.':
            pick==='none'?'Сохранится только текст.':'Сохранится выбранное изображение.');
        gallery();update();
    }
    function choose(i){
        if(!results[i])return;
        selected=i;
        const opt=$('photo').querySelector?.('option[value="render"]');
        if(opt)opt.disabled=false;
        $('photo').value='render';
        stale=request()!==output().prompt;
        paint();
    }
    function changed(){
        stale=!!output();update();
        if(stale&&val('photo')==='render')setText('storage','Настройки изменились. Выбран предыдущий вариант.');
    }
    function addFrom(url,role){
        if(refs.length>=MAX_REFS){say('Уже добавлено шесть референсов.',true);return;}
        return job('Подготавливаю фото…',async ctl=>{
            const f=await loadPhoto(api.safeUrl(url),ctl.signal);
            if(!valid()||ctl.signal.aborted)return;
            const ref=await makeReference(f);
            if(!valid()||ctl.signal.aborted)return;
            refs.push({...ref,role:referenceRole(s.kind,role,refs.length)});
            if($('shelf'))$('shelf').hidden=true;
            changed();say('Фото добавлено. Проверь его роль.');
        });
    }
    function shelf(){
        const term=val('search').trim().toLowerCase();
        const rows=s.sources.map((v,i)=>({...v,i})).filter(v=>v.title.toLowerCase().includes(term)).slice(0,30);
        $('shelf-list').innerHTML=rows.map(v=>`<button type="button" data-source="${v.i}">${preview(v.url,v.title)}<span>${esc(v.title)}</span></button>`).join('')||'<small>Совпадений нет.</small>';
    }
    function listen(key,event,fn){if($(key))$(key)['on'+event]=fn;}
    function enlarge(src){
        if(!src||!$('large'))return;
        $('large').hidden=false;
        $('fullsize').innerHTML=preview(src,'Крупный план');
        $('close-large').focus?.();
    }
    function minimize(){
        $('large').hidden=true;$('fullsize').replaceChildren();
        $('zoom')?.focus?.();
    }
    for(const [key,dest] of [['go-input','pick'],['go-view','portrait'],['go-render','route']]){
        listen(key,'click',()=>$(dest)?.scrollIntoView?.({block:'center',inline:'nearest'}));
    }
    listen('zoom','click',()=>enlarge($('portrait').hwShown));
    listen('portrait','click',()=>enlarge($('portrait').hwShown));
    listen('original','click',()=>enlarge(imageSrc(api.safeUrl(api.currentImage))));
    listen('close-large','click',minimize);
    listen('fullsize','click',minimize);
    root.addEventListener?.('keydown',e=>{
        if(e.key==='Escape'&&$('large')&&!$('large').hidden){e.preventDefault();e.stopPropagation();minimize();}
    },true);
    listen('shelf-toggle','click',()=>{$('shelf').hidden=!$('shelf').hidden;if(!$('shelf').hidden)shelf();});
    listen('search','input',shelf);
    listen('shelf-list','click',ev=>{
        const el=ev.target.closest('[data-source]'),v=el&&s.sources[Number(el.dataset.source)];
        if(v)return addFrom(v.url,v.role);
    });
    listen('use-current','click',()=>addFrom(api.currentImage,defaultRole(s.kind,0,true)));
    listen('use-saved','click',()=>addFrom(api.outfit.img,'base'));
    listen('results','click',ev=>{const el=ev.target.closest('[data-result]');if(el&&!root.hwStudioBusy)choose(Number(el.dataset.result));});
    listen('preview','change',e=>{
        const i=e.target.dataset?.role;if(i===undefined||!refs[i])return;
        refs[i].role=referenceRole(s.kind,e.target.value,i);changed();
    });
    listen('preview','input',e=>{
        const i=e.target.dataset?.note;if(i===undefined||!refs[i])return;
        refs[i].note=e.target.value;changed();
    });
    for(const k of ['scene-description','subject','desc','wish','style','negative','pose','background','model'])listen(k,'input',changed);
    for(const k of ['route','format','angle','frame','lock'])listen(k,'change',changed);
    listen('list','click',()=>job('Получаю список моделей…',async ctl=>{
        const models=await s.models(ctl.signal);
        if(!valid())return;
        known=models;checked=true;
        const supported=known.filter(x=>x.max>0&&x.min<=MAX_REFS);
        $('models').innerHTML=choices();
        $('catalog').innerHTML=`<select aria-label="Модели изображений" class="text_pole">${option('','Выбери модель')}${choices()}</select>`;
        $('catalog').onchange=e=>{if(e.target.value){$('model').value=e.target.value;changed();}};
        say('В каталоге '+known.length+' моделей, из них с фото: '+supported.length+'. Можно ввести ID вручную.');
    }));
    listen('detail','click',()=>job('Уточняю описание…',async ctl=>{
        const target=s.sceneContext?'scene-description':'subject';
        const before=request();
        const subject=[val('subject'),val('desc'),val('wish')].filter(Boolean).join('\n');
        if(!s.sceneContext&&!subject.trim())throw Error('Сначала добавь описание или пожелание.');
        const value=s.sceneContext?await s.prepareScene(ctl.signal):await s.detail({subject,style:val('style'),negative:val('negative'),wish:[val('frame'),val('pose'),val('background')].filter(Boolean).join(', ')},ctl.signal);
        if(!valid()||ctl.signal.aborted)return;
        if(request()!==before)throw Error('Поля изменились. Сохранил твои правки.');
        if(s.sceneContext)preparedScene=value;
        $(target).value=value;
        changed();say('Описание готово. Проверь итоговый запрос перед генерацией.');
    }));
    listen('generate','click',()=>job(s.sceneContext?'Проверяю параметры сцены…':'Генерирую один вариант…',async ctl=>{
        const usePhotos=direct(),model=val('model').trim();
        if(!usePhotos&&refs.length&&!val('desc').trim()&&!val('wish').trim())throw Error('Для текстового генератора нажми «Описать по фото» или опиши детали в пожеланиях.');
        if(usePhotos&&!s.direct)throw Error('Для NanoGPT нужен прямой ключ в настройках изображений.');
        if(usePhotos&&refs.length&&!checked&&s.checkModels){
            // Каталог не получает ни запрос, ни файлы. Сбой каталога не приводит к платной попытке.
            try{known=await s.models(ctl.signal);checked=true;}
            catch{
                if(!val('format')||val('format')==='auto')throw Error('Не удалось проверить модель. Обнови каталог или выбери вручную «JSON» либо «Файлы». Генерации не было.');
            }
            if(!valid()||ctl.signal.aborted)return;
            if(known.length)$('models').innerHTML=choices();
        }
        const spec=usePhotos&&known.find(x=>x.id===model);
        if(spec&&refs.length>spec.max)throw Error(spec.max?'У модели лимит '+spec.max+' фото. Убери лишние.':'Модель работает только по тексту. Нажми «Загрузить модели» и выбери модель с фото.');
        if(spec&&refs.length<spec.min)throw Error('Для модели нужно минимум '+spec.min+' фото.');
        if(usePhotos&&s.checkModels&&refs.length&&known.length&&!spec&&val('format')==='auto')throw Error('Такого ID нет в каталоге. Выбери модель из списка или укажи способ передачи вручную.');
        if(s.sceneContext){
            if(!preparedScene&&!sceneDescription().trim()){
                say('Текстовая модель описывает сцену…');
                if(!s.prepareScene)throw Error('Не удалось подготовить выбранную сцену. Открой студию заново.');
                const description=await s.prepareScene(ctl.signal);
                if(!valid()||ctl.signal.aborted)return;
                preparedScene=description;
                if($('scene-description'))$('scene-description').value=description;
            }
            if(!sceneDescription().trim())throw Error('Восстанови описание сцены или открой студию заново.');
        }
        const prompt=request();
        update();
        if(s.sceneContext)say('Генерирую один вариант…');
        const url=await s.generate({direct:usePhotos,model,prompt,size:s.size||'',files:usePhotos&&files(),format:val('format'),refs:usePhotos?refs.map(r=>({url:r.url})):[],known,signal:ctl.signal});
        if(!valid()||ctl.signal.aborted)return;
        if(!imageSrc(url))throw Error('Генератор не вернул изображение.');
        if(results.length===4){const removed=results.shift();crop?.clear(removed);}
        results.push({url,prompt});$('results').hwSignature=null;
        choose(results.length-1);
        if(root.clientWidth<660)$('portrait')?.scrollIntoView?.({block:'center',inline:'nearest'});
        say('Вариант выбран. Можно сохранить его, выбрать другой или добавить ещё один. В окне остаются последние четыре.');
    }));
    return {paint,changed,frame:()=>crop?.saved(),async save(signal){
        const result=output();if(!result)throw Error('Сначала создай вариант.');
        if(!result.path)result.path=await uploadResult(result.url,api.upload,signal);
        return result.path;
    },destroy(){results.length=0;$('fullsize')?.replaceChildren();$('download')?.removeAttribute?.('href');$('portrait').hwShown='';if($('results'))$('results').replaceChildren();if($('shelf-list'))$('shelf-list').replaceChildren();}};
}

