import {hashArchiveText} from './archive-v3.js';
import {esc} from './utils.js';

const number=(v,min,max,d)=>v!==''&&Number.isFinite(+v)?Math.min(max,Math.max(min,+v)):d;
export function frameOf(v){
    return {zoom:number(v?.zoom,100,500,100),x:number(v?.x,0,100,50),y:number(v?.y,0,100,15),cover:v?.cover===true};
}
export function readFrame(e,url,row){
    if(!url)return;
    const look=row||e?.outfits?.find?.(o=>o?.id===e?.activeOutfit);
    if(look?.img===url&&look.avatarFrame?.image===hashArchiveText(url))return look.avatarFrame;
    return e?.avatarFrames?.[hashArchiveText(url)];
}
export function writeFrame(e,url,frame,look){
    if(!e||!url||!frame)return;
    const image=hashArchiveText(url),f=frameOf(frame);
    if(look&&look.img===url){look.avatarFrame={...f,image};return;}
    const store={...e.avatarFrames};
    delete store[image];
    store[image]=f;
    e.avatarFrames=Object.fromEntries(Object.entries(store).slice(-12));
}
export function frameStyle(frame,large=false){
    if(!frame||large&&!frame.cover)return '';
    const {zoom,x,y}=frameOf(frame),position=x+'% '+y+'%';
    return 'object-fit:cover!important;object-position:'+position+'!important;transform-origin:'+position+'!important;transform:scale('+(zoom/100)+')!important';
}
export function frameMarkup(){
    const slider=(k,l,min,max,d)=>`<label>${l}<input data-r="crop-${k}" type="range" min="${min}" max="${max}" value="${d}"></label>`;
    return `<details data-r="crop" class="hw-s-config hw-crop" hidden><summary>Кадр аватара</summary>
      <div class="hw-crop-box"><div data-r="crop-preview"></div><strong data-r="crop-value"></strong></div>
      <div class="hw-s-inline"><button type="button" class="hw-s-btn" data-r="crop-bust">До груди</button>
      <button type="button" class="hw-s-btn" data-r="crop-reset">Сбросить</button></div>
      ${slider('zoom','Увеличение',100,500,100)}${slider('x','Левее / правее',0,100,50)}${slider('y','Выше / ниже',0,100,15)}
      <label class="hw-ref-check"><input type="checkbox" data-r="crop-cover"> Также на обложке карточки</label>
      <small>Положение можно уточнить ползунками. Полный снимок останется в студии. Дополнительной генерации нет.</small></details>`;
}
// Отдельный черновик на каждый вариант, даже при одинаковых путях у образа и портрета.
export function bindFrame($,api){
    if(!$('crop'))return;
    const fields=['zoom','x','y'],drafts=new Map();
    let focus,src,current;
    function set(f){
        current=frameOf(f);
        for(const k of fields)$('crop-'+k).value=current[k];
        $('crop-cover').checked=current.cover;
        const el=$('crop-preview');
        if(el.hwSrc!==src){
            el.innerHTML=src?`<img src="${esc(src)}" alt="Аватар" referrerpolicy="no-referrer">`:'';
            el.hwSrc=src;
        }
        el.querySelector?.('img')?.setAttribute('style',frameStyle(current));
        $('crop-value').textContent=current.zoom+'%';
    }
    function edit(f){
        if(!focus)return;
        set(f);drafts.set(focus,current);
    }
    for(const k of fields)$('crop-'+k).oninput=()=>edit({...current,[k]:$('crop-'+k).value});
    $('crop-cover').onchange=()=>edit({...current,cover:$('crop-cover').checked});
    $('crop-reset').onclick=()=>edit({});
    $('crop-bust').onclick=()=>edit({zoom:185,x:50,y:10,cover:current?.cover});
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
