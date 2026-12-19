import {hashArchiveText} from './archive-v3.js';
import {esc} from './utils.js';

const number=(v,min,max,d)=>v!==''&&v!=null&&Number.isFinite(+v)?Math.min(max,Math.max(min,+v)):d;
const slotOf=(v)=>({
    zoom:number(v?.zoom,100,500,100),
    x:number(v?.x,0,100,50),
    y:number(v?.y,0,100,15),
});
const isDefaultSlot=(s)=>s.zoom===100&&s.x===50&&s.y===15;

export function normFrameUrl(u){
    let s=String(u??'').trim();
    if(!s)return '';
    if(/^data:/i.test(s))return s;
    s=s.split('#')[0].split('?')[0].replace(/\\/g,'/');
    try{s=decodeURIComponent(s);}catch{}
    return s.replace(/^\/+/,'');
}
export function sameFrameUrl(a,b){
    const na=normFrameUrl(a),nb=normFrameUrl(b);
    return !!na&&na===nb;
}
function urlBasename(u){
    const n=normFrameUrl(u);
    if(!n||/^data:/i.test(n))return '';
    const part=n.split('/').at(-1)||'';
    return part.length>=5?part.toLowerCase():'';
}

export function frameOf(v){
    const ava=slotOf(v);
    const legacyCover=v?.cover===true;
    const card=v?.card&&typeof v.card==='object'
        ? slotOf(v.card)
        : (legacyCover?{...ava}:slotOf(null));
    const hasCardCustom=!isDefaultSlot(card);
    return {...ava,card,cover:legacyCover||hasCardCustom};
}
export function hasCustomFrame(frame,large=false){
    if(!frame)return false;
    const full=frameOf(frame);
    if(large){
        if(!frame.card&&!frame.cover)return false;
        return !isDefaultSlot(full.card)||frame.cover===true;
    }
    return !isDefaultSlot(full);
}
export function readFrame(e,url,row){
    if(!e||!url)return;
    const norm=normFrameUrl(url);
    const rawKey=hashArchiveText(String(url));
    const normKey=norm?hashArchiveText(norm):'';
    const look=row||e?.outfits?.find?.(o=>o?.id===e?.activeOutfit);
    if(look?.avatarFrame&&sameFrameUrl(look.img,url)){
        const imgTag=look.avatarFrame.image;
        if(!imgTag||imgTag===rawKey||imgTag===normKey||sameFrameUrl(look.avatarFrame.u,url))return look.avatarFrame;
    }
    const store=e?.avatarFrames;
    if(store&&typeof store==='object'){
        if(normKey&&store[normKey])return store[normKey];
        if(store[rawKey])return store[rawKey];
        const entries=Object.values(store).filter(x=>x&&typeof x==='object');
        const byNorm=entries.find(x=>x.u&&sameFrameUrl(x.u,url));
        if(byNorm)return byNorm;
        const base=urlBasename(url);
        if(base){
            const byBase=entries.find(x=>x.u&&urlBasename(x.u)===base);
            if(byBase)return byBase;
        }
    }
    if(Array.isArray(e?.outfits)){
        const anyLook=e.outfits.find(o=>o?.avatarFrame&&sameFrameUrl(o.img,url));
        if(anyLook)return anyLook.avatarFrame;
    }
}
export function writeFrame(e,url,frame,look){
    if(!e||!url||!frame)return;
    const norm=normFrameUrl(url);
    const key=hashArchiveText(norm||String(url));
    const rawKey=hashArchiveText(String(url));
    const f={...frameOf(frame),image:key,u:norm||String(url)};
    if(look&&sameFrameUrl(look.img,url)){
        look.avatarFrame={...f};
    }
    const store={...e.avatarFrames};
    if(rawKey&&rawKey!==key)delete store[rawKey];
    delete store[key];
    store[key]=f;
    e.avatarFrames=Object.fromEntries(Object.entries(store).slice(-12));
}
export function frameStyle(frame,large=false){
    if(!frame)return '';
    const full=frameOf(frame);
    const target=large?full.card:full;
    if(large&&!frame.card&&!frame.cover)return '';
    if(large&&isDefaultSlot(target)&&!frame.cover)return '';
    if(!large&&isDefaultSlot(target))return '';
    const position=target.x+'% '+target.y+'%';
    return 'object-fit:cover!important;object-position:'+position+'!important;transform-origin:'+position+'!important;transform:scale('+(target.zoom/100)+')!important;';
}
export function avatarCssVars(frame){
    const {zoom,x,y}=frameOf(frame);
    return {pos:x+'% '+y+'%',scale:String(Math.round(zoom)/100)};
}
export function frameMarkup(){
    const slider=(k,l,min,max,d)=>`<label>${l} <small data-r="crop-lbl-${k}"></small><input data-r="crop-${k}" type="range" min="${min}" max="${max}" value="${d}"></label>`;
    return `<details data-r="crop" class="hw-s-config hw-crop" hidden><summary>Кадр аватара и карточки</summary>
      <div class="hw-crop-tabs">
        <button type="button" class="hw-s-btn on" data-r="crop-tab-ava">Аватарка (чат и HUD)</button>
        <button type="button" class="hw-s-btn" data-r="crop-tab-card">Карточка персонажа</button>
      </div>
      <div class="hw-crop-active" data-r="crop-active-lbl">Сейчас настраивается: <b>Аватарка (чат и HUD)</b></div>
      <div class="hw-crop-box">
        <figure class="hw-crop-item on" data-r="crop-pick-ava">
          <div class="hw-crop-circle" data-r="crop-preview"></div>
          <figcaption>Аватарка · <strong data-r="crop-value">100%</strong></figcaption>
        </figure>
        <figure class="hw-crop-item" data-r="crop-pick-card">
          <div class="hw-crop-rect" data-r="crop-preview-card"></div>
          <figcaption>Карточка · <strong data-r="crop-value-card">100%</strong></figcaption>
        </figure>
      </div>
      <div class="hw-s-inline">
        <button type="button" class="hw-s-btn" data-r="crop-bust">До груди</button>
        <button type="button" class="hw-s-btn" data-r="crop-copy">Взять с карточки</button>
        <button type="button" class="hw-s-btn" data-r="crop-reset">Сбросить</button>
      </div>
      ${slider('zoom','Увеличение',100,500,100)}${slider('x','Левее / правее',0,100,50)}${slider('y','Выше / ниже',0,100,15)}
      <small>Аватарка в чате/HUD и фото в карточке настраиваются отдельно. Нажмите на нужную вкладку или предпросмотр выше, затем нажмите «Применить» внизу окна.</small></details>`;
}
// Отдельный черновик на каждый вариант, даже при одинаковых путях у образа и портрета.
export function bindFrame($,api){
    if(!$('crop'))return;
    const fields=['zoom','x','y'],drafts=new Map();
    let focus,src,current,mode='ava';

    const activeSlot=()=>mode==='card'?current.card:current;

    function paintTarget(){
        const isCard=mode==='card';
        $('crop-tab-ava')?.classList?.toggle('on',!isCard);
        $('crop-tab-card')?.classList?.toggle('on',isCard);
        $('crop-pick-ava')?.classList?.toggle('on',!isCard);
        $('crop-pick-card')?.classList?.toggle('on',isCard);
        const copyBtn=$('crop-copy');
        if(copyBtn)copyBtn.textContent=isCard?'Взять с аватарки':'Взять с карточки';
        const lbl=$('crop-active-lbl');
        if(lbl)lbl.innerHTML='Сейчас настраивается: <b>'+(isCard?'Карточка персонажа':'Аватарка (чат и HUD)')+'</b>';
    }

    function paintPreview(el,slot,alt){
        if(!el)return;
        if(el.hwSrc!==src){
            el.innerHTML=src?`<img src="${esc(src)}" alt="${alt}" referrerpolicy="no-referrer">`:'';
            el.hwSrc=src;
        }
        const position=slot.x+'% '+slot.y+'%';
        const css='object-fit:cover!important;object-position:'+position+'!important;transform-origin:'+position+'!important;transform:scale('+(slot.zoom/100)+')!important;';
        el.querySelector?.('img')?.setAttribute('style',css);
    }

    function set(f){
        current=frameOf(f);
        const slot=activeSlot();
        for(const k of fields){
            const inp=$('crop-'+k);
            if(inp)inp.value=slot[k];
            const lb=$('crop-lbl-'+k);
            if(lb)lb.textContent=slot[k]+'%';
        }
        paintTarget();
        paintPreview($('crop-preview'),current,'Аватар');
        paintPreview($('crop-preview-card'),current.card,'Карточка');
        if($('crop-value'))$('crop-value').textContent=current.zoom+'%';
        if($('crop-value-card'))$('crop-value-card').textContent=current.card.zoom+'%';
    }

    function editSlot(patch){
        if(!focus)return;
        const next=mode==='card'
            ? {...current,card:{...current.card,...patch}}
            : {...current,...patch};
        set(next);
        drafts.set(focus,current);
    }

    const switchMode=(nextMode)=>{
        mode=nextMode==='card'?'card':'ava';
        if(current)set(current);
        else paintTarget();
    };

    if($('crop-tab-ava'))$('crop-tab-ava').onclick=()=>switchMode('ava');
    if($('crop-tab-card'))$('crop-tab-card').onclick=()=>switchMode('card');
    if($('crop-pick-ava'))$('crop-pick-ava').onclick=()=>switchMode('ava');
    if($('crop-pick-card'))$('crop-pick-card').onclick=()=>switchMode('card');

    for(const k of fields){
        const inp=$('crop-'+k);
        if(inp)inp.oninput=()=>editSlot({[k]:inp.value});
    }
    if($('crop-reset'))$('crop-reset').onclick=()=>editSlot({zoom:100,x:50,y:15});
    if($('crop-bust'))$('crop-bust').onclick=()=>editSlot({zoom:185,x:50,y:10});
    if($('crop-copy'))$('crop-copy').onclick=()=>{
        if(!current)return;
        const from=mode==='card'?current:current.card;
        editSlot({zoom:from.zoom,x:from.x,y:from.y});
    };

    return {
        show(key,url,pick){
            $('crop').hidden=!url;
            const prev=src;
            src=url;
            if(!url){focus=null;return;}
            if(key===focus&&prev===src)return;
            focus=key;
            const saved=pick==='saved'?api.outfit?.avatarFrame:pick==='current'?api.studio.currentFrame:null;
            set(drafts.get(key)||saved);
            if(api.studio.frameOpen)$('crop').open=true;
        },
        saved:()=>drafts.get(focus),
        clear:key=>drafts.delete(key)
    };
}
