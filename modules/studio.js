import {isPerson,splitSections} from './character-memory.js';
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
        scene:['subject','background','subject','pose'],room:['base','layout','details','lighting'],
        location:['base','layout','details','background'],place:['background','details','lighting'],
    })[kind]||[])[index]||'style';
}
export function roleList(kind){
    return [...new Set([defaultRole(kind),...(['portrait','outfit','scene'].includes(kind)?['face','body','clothes','shoes','accessory','pose','subject']:[]),
        ...(['room','location','place'].includes(kind)?['layout','background','lighting']:[]),...Object.keys(ROLES)])];
}
export function describeRefs(refs){
    return refs.map((r,i)=>'№'+(i+1)+' — '+(ROLES[r.role]||'основа')+(r.note?' ('+clean(r.note,64)+')':'')).join('. ');
}
export function imageKind(actor){
    return actor?.p||actor?.g==='Characters'?'portrait':actor?.g==='Локации'?'location':
        actor?.g==='Спутники и творения'?'creature':'thing';
}
export function visualSource(e,kind=imageKind(e)){
    const attrs=isPerson(e)?splitSections(e.a||{},['Экипировка','Одежда','Наряд']):e?.a;
    const entries=Object.entries(attrs||{}).filter(([,v])=>typeof v==='string'&&v.trim());
    const pattern={
        portrait:/внешн|волос|глаз|телослож|описание и возраст|^одежда|^экипировка/i,
        outfit:/внешн|волос|глаз|телослож|описание и возраст/i,
        location:/облик|фасад|вид снаружи|расположение|двор|вход/i,
        creature:/облик|внешн|окрас|описание|вид,/i,
        thing:/описание и свойства|внешн|материал|облик|краткое описание|^описание$|^цвет$/i,
    }[kind];
    const visible=entries.filter(([key])=>pattern?.test(key));
    return [clean(e?.n,110),...visible.slice(0,5).map(([k,v])=>clean(k,48)+' — '+clean(v,320))].filter(Boolean).join('\n').slice(0,1050);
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
    const named=describeRefs(refs);
    const person=kind==='portrait'||kind==='outfit';
    const bits=[directions[kind],named&&('Роли изображений по порядку. '+named+'.'),
        refs.length&&'Используй только указанные детали каждого источника. Одна иллюстрация без коллажа и надписей.',
        person&&lock&&'Сохрани лицо, возраст, причёску, цвет волос и пропорции персонажа. Не копируй внешность моделей с примеров одежды.',
        clean(subject,1100),clean(desc,950),clean(wish,500),
        [clean(frame,55),clean(angle,55),clean(pose,160),clean(background,200)].filter(Boolean).join(', '),
        clean(style,320),negative&&('Исключи '+clean(negative,220))];
    return bits.filter(Boolean).join('\n');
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
        const limits=m.input_reference_constraints||m.capabilities?.input_reference_constraints;
        const supports=!!rule||!!limits||params?.includes?.('input_references')||m.architecture?.input_modalities?.includes?.('image')||
            m.capabilities?.image_to_image===true||m.capabilities?.image_editing===true;
        const num=(v,d)=>v!=null&&v!==''&&Number.isInteger(+v)&&+v>=0?+v:d;
        const min=num(rule?.min??rule?.min_items??limits?.min_items??limits?.min,0);
        const max=rule===false||!supports?0:Math.min(MAX_REFS,num(rule?.max??rule?.max_items??limits?.max_items??limits?.max,MAX_REFS));
        return {id:m.id.trim(),name:clean(m.name||m.id,110),min,max};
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
function uploadParts(body){
    if(!body.input_references?.length)throw Error('Для редактирования нужен хотя бы один снимок.');
    const form=new FormData();
    form.set('model',body.model);form.set('prompt',body.prompt);
    for(const [i,url] of body.input_references.entries()){
        const bin=atob(url.split(',')[1]);
        const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));
        form.append(body.input_references.length>1?'image[]':'image',new Blob([bytes],{type:'image/jpeg'}),'ref-'+(i+1)+'.jpg');
    }
    return form;
}
export function imageBody(model,prompt,refs=[],known=[]){
    const id=String(model||'').trim();
    if(!id||id.length>200||/\s/.test(id))throw Error('Укажи идентификатор модели NanoGPT.');
    if(!String(prompt||'').trim())throw Error('Заполни запрос для генерации.');
    const card=known.find(x=>x.id===id);
    if(refs.length>MAX_REFS||refs.some(x=>!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/i.test(x?.url)))
        throw Error('Проверь референсы. Можно добавить до шести подготовленных снимков.');
    if(card&&refs.length>card.max)throw Error(card.max?'Эта модель принимает до '+card.max+' фото. Убери лишние или выбери другую модель.':'Эта модель работает только по тексту. Выбери модель с референсами.');
    if(card&&refs.length<card.min)throw Error('Для этой модели добавь минимум '+card.min+' фото.');
    const body={model:id,prompt,n:1};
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
export async function requestPicture({key,signal,models=false,model,prompt,refs=[],known=[],files=false},send=fetch){
    if(signal?.aborted)throw Error('Запрос остановлен.');
    if(!String(key||'').trim())throw Error('Для прямого запроса укажи ключ NanoGPT в настройках изображений HW Engine.');
    const options={method:models?'GET':'POST',signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        headers:{'x-api-key':key.trim()}};
    const edits=!models&&files;
    if(!models){
        const body=imageBody(model,prompt,refs,known);
        if(edits)options.body=uploadParts(body);
        else{
            options.headers['Content-Type']='application/json';
            options.body=JSON.stringify(body);
        }
    }
    let response;
    try{response=await send(API+(models?'/models':edits?'/edits':''),options);}
    catch{throw Error(signal?.aborted?'Запрос остановлен.':'Нет связи с NanoGPT. Возможна блокировка браузером. Проверь журнал перед повтором.');}
    if(!response.ok){
        const hint=({400:'Проверь модель и допустимое число референсов.',401:'Проверь ключ.',403:'Нет доступа к модели.',
            402:'Проверь баланс.',404:'Проверь название модели.',413:'Уменьши число фото.',422:'Проверь настройки модели и референсы.',429:'Достигнут лимит запросов.'})[response.status];
        const info=await response.json().catch(()=>null);
        const detail=[400,422].includes(response.status)?providerReason(info):'';
        const scope=models?'Каталог':(edits?'Файлы':'JSON')+' · '+refs.length+' фото';
        throw Error('NanoGPT · HTTP '+response.status+' · '+scope+'. '+(detail||hint||'Сервис временно недоступен. Проверь журнал перед повтором.')+
            (!detail&&refs.length&&response.status===400?' Попробуй '+(edits?'«JSON»':'«Файлы» с моделью редактирования')+'.':''));

    }
    if(signal?.aborted)throw Error('Запрос остановлен.');
    if(!models&&/^image\/(?:jpeg|png|webp)\b/i.test(response.headers?.get?.('content-type'))){
        const blob=await response.blob();
        if(blob.size>30*1024*1024)throw Error('Результат больше 30 МБ.');
        const bytes=new Uint8Array(await blob.arrayBuffer());
        let binary='';
        for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
        return pictureResult({image:btoa(binary)});
    }
    const result=await response.json().catch(()=>null);
    if(result?.error)throw Error('NanoGPT · '+(providerReason(result)||'Сервис не выдал результат. Проверь журнал перед повтором.'));

    if(models){
        const list=catalogue(result);
        if(!list.length)throw Error('Не удалось прочитать список. Можно указать модель вручную.');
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
    const path=await upload(input);
    if(!imageSrc(path)||/^data:/i.test(path))throw Error('Сервер не сохранил результат. Черновик остался в окне.');
    return path;
}

