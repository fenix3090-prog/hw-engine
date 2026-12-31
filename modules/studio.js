import {isPerson,splitSections} from './character-memory.js';
import {foldField,current,hiddenField} from './runtime-field.js';
// Изолированный запрос студии. История чата и списки персонажей в транспорт не передаются.
const API='https://api.nano-gpt.com/api/v1/images';
export const MAX_REFS=6;
export const KINDS={
    outfit:'Образ',portrait:'Портрет',thing:'Предмет',creature:'Существо',location:'Локация',
    room:'Помещение',place:'Фон места',scene:'Сцена',
};
export const ROLES={
    face:'Лицо и волосы',body:'Телосложение',clothes:'Одежда',shoes:'Обувь',accessory:'Аксессуары',
    base:'Основа',details:'Детали',material:'Материал',shape:'Форма',pose:'Поза',layout:'Планировка',
    subject:'Персонаж',background:'Фон',lighting:'Освещение',style:'Стиль',palette:'Цвета',
};
const clean=(s,n=900)=>String(s??'').replace(/data:image\/\S+|\{\{[^}]*\}\}|<[^>]*>/gi,' ').replace(/\s+/g,' ').trim().slice(0,n);
export function defaultRole(kind,index=0,current=false){
    if(kind==='outfit'&&current)return 'face';
    return (({
        portrait:['face','clothes','pose','background'],outfit:['clothes','shoes','accessory','face','pose','background'],
        thing:['base','details','material','palette'],creature:['base','shape','details','pose'],
        scene:['base','background','details','lighting'],room:['base','layout','details','lighting'],
        location:['base','layout','details','background'],place:['background','details','lighting'],
    })[kind]||[])[index]||'style';
}
export function roleList(kind){
    const env=['background','layout','lighting','base','details','material','shape','style','palette'];
    const allowed=['place','room','location'].includes(kind)?env:kind==='thing'?['base','details','material','shape','lighting','background','style','palette']:
        kind==='creature'?['base','shape','details','pose','lighting','background','style','palette','material']:Object.keys(ROLES);
    return [...new Set([defaultRole(kind),...allowed])];
}
export const isScenery=kind=>['scene','place','location','room'].includes(kind);
export function referenceRole(kind,role,i=0){
    if(roleList(kind).includes(role))return role;
    // A character photo on an environment board may suggest a style, never a new subject.
    return role?'style':defaultRole(kind,i);
}
export function describeRefs(refs,kind){
    return refs.map((r,i)=>'№'+(i+1)+' — '+(ROLES[kind?referenceRole(kind,r.role,i):r.role]||'основа')+(r.note?' ('+clean(r.note,64)+')':'')).join('. ');
}
export function imageKind(actor){
    return actor?.p||actor?.g==='Characters'?'portrait':actor?.g==='Локации'?'location':
        actor?.g==='Спутники и творения'?'creature':'thing';
}
export function visualSource(e,kind=imageKind(e),modern=false){
    const attrs=e?.a||{},name=clean(e?.n,110);
    const normalize=foldField;
    const vals=new Map();
    for(const [k,v] of Object.entries(attrs)){
        const key=normalize(k);
        if(vals.has(key)){vals.set(key,{k,value:''});continue;}
        if(!hiddenField(e,k)&&(typeof v==='string'||Number.isFinite(v)))vals.set(key,{k,value:String(current(v)).trim()});
        else vals.set(key,{k,value:''});
    }
    const has=(...keys)=>keys.some(k=>vals.has(normalize(k)));
    const picked=[],seen=new Set();
    function add(...keys){
        for(const k of keys){
            const row=vals.get(normalize(k));
            if(!row?.value||seen.has(row.value))continue;
            // Do not feed stale carried or dropped items into the wardrobe.
            const v=isPerson(e)&&/^(?:экипировка|одежда|наряд)$/i.test(row.k)?
                splitSections({[row.k]:row.value},[row.k])[row.k]:row.value;
            if(!v||/^(?:—|-|нет|неизвестно|н\/д)$/iu.test(v.trim()))continue;
            picked.push(clean(row.k,48)+' — '+clean(v,320));seen.add(row.value);
        }
    }
    function match(re){add(...[...vals.values()].filter(r=>re.test(r.k)).map(r=>r.k));}
    if(kind==='portrait'||kind==='outfit'){
        add('Возраст','Вид','Раса','Особые приметы','Внешность и параметры','Внешность и приметы','Внешность','Облик','Описание и возраст','Appearance','Age');
        if(kind==='portrait'){
            if(vals.get(normalize('Экипировка'))?.value)add('Экипировка');
            else if(!modern)add(['Одежда','Наряд','Одежда и снаряжение','Outfit','Clothes'].find(k=>vals.get(normalize(k))?.value));
        }
        match(/^(?:волос|глаз|телослож|цвет глаз|цвет волос|прич[её]ск|шрам|лицо|рост|силуэт|hair|eyes|height)/i);
        if(!picked.length)add('Описание','Описание и роль','Description');
    }else if(kind==='creature'){
        add('Вид','Особые приметы','Особенности существа','Окрас');
        if(!has('Вид','Особенности существа'))add('Вид, происхождение и облик');
        match(/^(?:внешность|облик|окрас|корпус|габариты|конструкция|модель|телосложение|материал|размер|цвет|внешний вид|appearance)/i);
        if(!picked.length)add('Описание','Описание и свойства','Description');
    }else if(kind==='thing'){
        add('Форма','Материал','Цвет','Размер','Внешний вид','Описание и свойства','Краткое описание','Описание','Состояние вещи','Износ','Состояние ткани','Модель','Материалы','Особые приметы','Description','Material','Color');
        if(!modern&&!has('Состояние вещи','Износ','Состояние ткани'))add('Состояние и статус');
    }else if(kind==='location'){
        match(/^(?:расположение|облик|окружение|фасад|внешний вид|вид снаружи|местность|ландшафт|архитектур|экстерьер|вход|двор|exterior|terrain|appearance)/i);
        if(!picked.length)add('Описание','Description');
    }
    return [name,...picked.slice(0,14)].filter(Boolean).join('\n').slice(0,2100);
}
const directions={
    outfit:'Изобрази персонажа в заданной одежде.',portrait:'Нарисуй портрет персонажа.',
    thing:'Изобрази предмет целиком, покажи форму и материал, без человека.',
    creature:'Изобрази существо, сохрани характерные черты и анатомию.',
    location:'Покажи общий внешний вид локации, без людей.',
    room:'Покажи интерьер выбранного помещения, без людей.',
    place:'Фоновая иллюстрация места без персонажей и животных.',
    scene:'Одна цельная сюжетная иллюстрация выбранного момента.',
};
export function composePicture({kind,subject,desc,wish,refs=[],angle,frame,pose,background,style,negative,lock=true}){
    if(!KINDS[kind])throw Error('Неизвестный вид изображения.');
    const named=describeRefs(refs,kind);
    const person=kind==='portrait'||kind==='outfit';
    const bits=[directions[kind],named&&('Роли изображений по порядку. '+named+'.'),
        refs.length&&'Используй только указанные детали каждого источника. Одна иллюстрация без коллажа и надписей.',
        person&&lock&&'Сохрани лицо, возраст, причёску, цвет волос и пропорции персонажа. Не копируй внешность моделей с примеров одежды.',
        clean(subject,2900),clean(desc,1300),clean(wish,500),
        [clean(frame,55),clean(angle,55),clean(pose,160),clean(background,200)].filter(Boolean).join(', '),
        clean(style,1100),negative&&('Исключи '+clean(negative,500))];
    return [...new Set(bits.filter(Boolean))].join('\n');
}
export function imageSrc(s){
    const value=String(s||'').trim();
    if(/^(?:data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+=*|\/(?!\/)[^\s\\]+|https:\/\/[^\s\\]+)$/i.test(value))return value;
    return '';
}
export function catalogue(payload){
    const items=[payload?.data,payload?.models,payload?.data?.models,payload].find(Array.isArray)||[];
    return items.filter(m=>typeof m?.id==='string'&&m.id.trim()&&m.id.length<200).map(m=>{
        const params=m.supported_parameters,rule=params?.input_references;
        const limits=params?.input_image_constraints||m.input_reference_constraints||m.capabilities?.input_reference_constraints;
        const supports=!!rule||!!limits||Number(params?.max_input_images)>0||params?.includes?.('input_references')||m.architecture?.input_modalities?.includes?.('image')||
            m.capabilities?.image_to_image===true||m.capabilities?.image_editing===true;
        const num=(v,d)=>v!=null&&v!==''&&Number.isInteger(+v)&&+v>=0?+v:d;
        const min=num(rule?.min??rule?.min_items??params?.min_input_images??limits?.min_items??limits?.min,0);
        const max=rule===false||!supports?0:Math.min(MAX_REFS,num(rule?.max??rule?.max_items??params?.max_input_images??limits?.max_items??limits?.max,MAX_REFS));
        const shape={};
        for(const k of ['aspect_ratio','size','resolution']){
            const rule=params?.[k]??(k==='resolution'?params?.resolutions:null);
            const values=Array.isArray(rule)?rule:rule?.values??rule?.enum;
            if(Array.isArray(values))shape[k]=values.filter(v=>typeof v==='string'&&v.length<=32).slice(0,200);
        }
        return {id:m.id.trim(),name:clean(m.name||m.id,110),min,max,...(Object.keys(shape).length?{shape}:{})};
    });
}
// В журнал выводим только известную причину. Сервер может вернуть ключ, ссылку или часть снимка.
function providerReason(payload){
    const e=payload?.error??payload;
    const t=[e?.code,e?.type,e?.message,e?.param,e?.detail,payload?.code,payload?.message,typeof e==='string'?e:'']
        .filter(x=>typeof x==='string').map(x=>x.slice(0,600)).join(' ');
    const rows=[
        [/conflicting_image_inputs/i,'Сервис получил два формата фото. Выбери «Файлы» и модель редактирования.'],
        [/invalid_input_references|invalid (?:image|base64)|image.*(?:decode|format)|invalid_content_type/i,'Сервис отклонил формат фото. Выбери «Файлы» или загрузи JPG.'],
        [/too (?:large|big)|megabyte|payload|image size|file size/i,'Фото превышают лимит размера модели. Уменьши их число.'],
        [/aspect.ratio|resolution|dimensions|image.*(?:width|height)|pixel/i,'Модель не приняла пропорции или разрешение изображения.'],
        [/prompt.*(?:long|character|length|limit)/i,'Слишком длинный запрос. Сократи описание и пожелания.'],
        [/moderation|content.policy|safety|content_filter/i,'Сервис отклонил содержание запроса.'],
        [/billing|insufficient|balance|credits/i,'Проверь баланс NanoGPT.'],
        [/model.*(?:not found|unknown|invalid|unavailable)|missing_model|invalid_model|unknown model/i,'Модель не найдена. Обнови каталог и выбери ID из списка.'],
        [/text.only|does not support|unsupported.*image|not support.*reference/i,'Модель не поддерживает фото в этом режиме. Выбери модель с референсами.'],
        [/input_references|image.*(?:required|count)|too many.*image|maximum.*image|reference.*(?:limit|count)|at (?:least|most).*image/i,'Число снимков не подходит модели. Проверь диапазон в каталоге.']
    ];
    return rows.find(([re])=>re.test(t))?.[1]||'';
}
// Never invent a field/value or upgrade resolution automatically (it can affect price).
export function imageShape(size,card){
    const value=String(size||'').trim().toLowerCase().replace(/\s+/g,'').replace(/[х×]/g,'x');
    const exact=(card?.shape?.size||[]).find(x=>x.toLowerCase()===value);
    if(exact&&/^\d{2,5}x\d{2,5}$/.test(value))return {size:exact};
    const resolution=(card?.shape?.resolution||[]).find(x=>x.toLowerCase()===value);
    if(resolution&&/^(?:\d+k|\d{2,5}x\d{2,5})$/.test(value))return {resolution};
    const dim=/^(\d{2,5})x(\d{2,5})$/.exec(value);
    if(!dim||!+dim[1]||!+dim[2])return {};
    const goal=+dim[1]/+dim[2];
    let best,distance=Infinity;
    for(const entry of card?.shape?.aspect_ratio||[]){
        const m=/^(\d{1,4}):(\d{1,4})$/.exec(entry);
        if(!m||!+m[1]||!+m[2])continue;
        const d=Math.abs(Math.log((+m[1]/+m[2])/goal));
        if(d<=Math.log(1.05)&&d<distance){distance=d;best=entry;}
    }
    return best?{aspect_ratio:best}:{};
}
function uploadParts(body){
    if(!body.input_references?.length)throw Error('Для редактирования нужен хотя бы один снимок.');
    const form=new FormData();
    form.set('model',body.model);form.set('prompt',body.prompt);
    for(const k of ['size','resolution','aspect_ratio'])if(body[k])form.set(k,body[k]);
    for(const [i,url] of body.input_references.entries()){
        const bin=atob(url.split(',')[1]);
        const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));
        form.append(body.input_references.length>1?'image[]':'image',new Blob([bytes],{type:'image/jpeg'}),'ref-'+(i+1)+'.jpg');
    }
    return form;
}
export function imageBody(model,prompt,refs=[],known=[],size=''){
    const id=String(model||'').trim();
    if(!id||id.length>200||/\s/.test(id))throw Error('Укажи идентификатор модели NanoGPT.');
    if(!String(prompt||'').trim())throw Error('Заполни запрос для генерации.');
    const card=known.find(x=>x.id===id);
    if(refs.length>MAX_REFS||refs.some(x=>!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/i.test(x?.url)))
        throw Error('Проверь референсы. Можно добавить до шести подготовленных снимков.');
    if(card&&refs.length>card.max)throw Error(card.max?'Эта модель принимает до '+card.max+' фото. Убери лишние или выбери другую модель.':'Эта модель работает только по тексту. Выбери модель с референсами.');
    if(card&&refs.length<card.min)throw Error('Для этой модели добавь минимум '+card.min+' фото.');
    const body={model:id,prompt,n:1,...imageShape(size,card)};
    if(refs.length)body.input_references=refs.map(x=>x.url);
    return body;
}
export function pictureResult(payload){
    const source=payload?.data??payload?.images??payload?.output??payload?.result??payload;
    const row=Array.isArray(source)?source[0]:source;
    const raw=typeof row==='string'?row:row?.b64_json||row?.base64||row?.imageDataUrl||row?.url||row?.image_url?.url||
        row?.image?.url||row?.image||row?.image_url||row?.images?.[0]?.url||row?.images?.[0]?.b64_json||payload?.image||payload?.url;
    if(typeof raw==='string'&&raw.length<=42000000){
        if(/^https:\/\//i.test(raw)&&imageSrc(raw))return raw;
        const b64=raw.replace(/[\r\n\t ]/g,'').replace(/^data:image\/(?:png|jpeg|webp);base64,/i,'');
        if(/^[a-z0-9+/]+=*$/i.test(b64)){
            const mime=b64.startsWith('/9j/')?'jpeg':b64.startsWith('iVBOR')?'png':b64.startsWith('UklGR')?'webp':'';
            if(mime)return 'data:image/'+mime+';base64,'+b64;
        }
    }
    throw Error('Нет готового изображения в ответе. Автоматического повтора не будет.');
}
let publicList=null;
export async function requestPicture({key,signal,models=false,model,prompt,refs=[],known=[],files=false,size='',valid=()=>true},send=fetch){
    const check=()=>{if(signal?.aborted)throw Error('Запрос остановлен.');if(!valid())throw Error('Чат, сообщение или место изменилось. Картинка не применена.');};
    check();
    if(!models&&!String(key||'').trim())throw Error('Для прямого запроса укажи ключ NanoGPT в настройках изображений HW Engine.');
    const options={method:models?'GET':'POST',signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        headers:models?{}:{'x-api-key':key.trim()}};
    const edits=!models&&files;
    if(!models){
        // The public capability lookup never sees keys, chat text or images. Failure on a
        // text-only route leaves the provider default; there is still at most one paid POST.
        if(size&&!known.length){
            try{known=(send===fetch&&publicList?.until>Date.now())?publicList.models:await requestPicture({models:true,signal,valid},send);}catch{check();}
        }
        check();
        const body=imageBody(model,prompt,refs,known,size);
        if(edits)options.body=uploadParts(body);
        else{
            options.headers['Content-Type']='application/json';
            options.body=JSON.stringify(body);
        }
    }
    let response;
    check();
    try{response=await send(API+(models?'/models':edits?'/edits':''),options);}
    catch{check();throw Error('Нет связи с NanoGPT. Возможна блокировка браузером. Проверь журнал перед повтором.');}
    check();
    if(!response.ok){
        const hint=({400:'Проверь модель и допустимое число референсов.',401:'Проверь ключ.',403:'Нет доступа к модели.',
            402:'Проверь баланс.',404:'Проверь название модели.',413:'Уменьши число фото.',422:'Проверь настройки модели и референсы.',429:'Достигнут лимит запросов.'})[response.status];
        const info=await response.json().catch(()=>null);
        const detail=[400,422].includes(response.status)?providerReason(info):'';
        const scope=models?'Каталог':(edits?'Файлы':'JSON')+' · '+refs.length+' фото';
        throw Error('NanoGPT · HTTP '+response.status+' · '+scope+'. '+(detail||hint||'Сервис временно недоступен. Проверь журнал перед повтором.')+
            (!detail&&refs.length&&response.status===400?' Попробуй '+(edits?'«JSON»':'«Файлы» с моделью редактирования')+'.':''));

    }
    check();
    if(!models&&/^image\/(?:jpeg|png|webp)\b/i.test(response.headers?.get?.('content-type'))){
        const blob=await response.blob();
        if(blob.size>30*1024*1024)throw Error('Результат больше 30 МБ.');
        const bytes=new Uint8Array(await blob.arrayBuffer());
        check();
        let binary='';
        for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
        return pictureResult({image:btoa(binary)});
    }
    const result=await response.json().catch(()=>null);
    check();
    if(result?.error)throw Error('NanoGPT · '+(providerReason(result)||'Сервис не выдал результат. Проверь журнал перед повтором.'));

    if(models){
        const list=catalogue(result);
        if(!list.length)throw Error('Не удалось прочитать список. Можно указать модель вручную.');
        if(send===fetch)publicList={models:list,until:Date.now()+10*60*1000};
        return list;
    }
    return pictureResult(result);
}
// Только текст, показанный в форме. Никаких скрытых запросов на перевод или повторов.
export async function tavernPicture(ctx,prompt,size){
    const cleanText=String(prompt||'').replace(/[|{}=\x00-\x1f\\`]/g,' ').replace(/\s+/g,' ').trim();
    if(!cleanText||!ctx?.executeSlashCommandsWithOptions)throw Error('Проверь Image Generation в SillyTavern и запрос.');
    const m=/^(\d{2,4})[xх×](\d{2,4})$/i.exec(String(size||''));
    const args=m?' width='+m[1]+' height='+m[2]:'';
    const r=await ctx.executeSlashCommandsWithOptions('/imagine quiet=true'+args+' '+cleanText);
    const path=String(r?.pipe||'').trim();
    const url=imageSrc(/^(?:user|images|characters|assets)\//i.test(path)?'/'+path:path);
    if(!url)throw Error('Image Generation не вернул изображение. Проверь настройки генератора в SillyTavern.');
    return url;
}
export async function loadPhoto(url,signal){
    const src=imageSrc(url);
    if(!src)throw Error('Недоступная ссылка. Загрузи фото файлом.');
    const local=src.startsWith('/');
    let response;
    try{response=await fetch(src,{signal,credentials:local?'same-origin':'omit',referrerPolicy:'no-referrer'});}
    catch{throw Error('Браузер не смог открыть изображение. Сохрани его и добавь файлом.');}
    if(!response.ok||Number(response.headers.get('content-length'))>15*1024*1024)
        throw Error('Изображение недоступно или больше 15 МБ. Добавь его файлом.');
    const f=await response.blob();
    if(!f.size||f.size>15*1024*1024||!/^image\/(?:jpeg|png|webp|avif)$/i.test(f.type))throw Error('Нужен файл JPG, PNG, WebP или AVIF до 15 МБ.');
    return f;
}
export async function uploadResult(url,upload,signal){
    if(!imageSrc(url))throw Error('Нет выбранного изображения.');
    if(url.startsWith('/'))return url;
    let input=url;
    if(/^https:/i.test(url)){
        const blob=await loadPhoto(url,signal);
        input=await new Promise((resolve,reject)=>{
            const r=new FileReader();
            r.onload=()=>resolve(r.result);
            r.onerror=()=>reject(Error('Не удалось прочитать изображение.'));
            r.readAsDataURL(blob);
        });
    }
    if(signal?.aborted)throw Error('Загрузка отменена.');
    const path=await upload(input,signal);
    if(!imageSrc(path)||/^data:/i.test(path))throw Error('Сервер не сохранил результат. Черновик остался в окне.');
    return path;
}

