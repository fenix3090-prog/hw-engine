// Независимые снимки. Ветка ST может обрезать чат с любой стороны, поэтому ссылок
// на соседние сообщения нет. Распаковка синхронна для findState, архива и свайпов.
const limit=16*1024*1024;
const hash=bytes=>{
    let h=0x811c9dc5;
    for(const b of bytes)h=Math.imul(h^b,16777619);
    return h>>>0;
};
const encode=bytes=>{
    let s='';
    for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(s);
};
// Русский текст в UTF-8 обычно занимает два байта на букву. Внутри блока
// алфавит занимает диапазон 128..193, а прочие байты UTF-8 экранируются.
function letters(bytes){
    const out=new Uint8Array(bytes.length*2);
    let at=0;
    for(let i=0;i<bytes.length;i++){
        const a=bytes[i],b=bytes[i+1];
        if(a<128)out[at++]=a;
        else if(a===208&&b>=144&&b<=191){out[at++]=128+b-144;i++;}
        else if(a===209&&b>=128&&b<=143){out[at++]=176+b-128;i++;}
        else if(a===208&&b===129||a===209&&b===145){out[at++]=a===208?192:193;i++;}
        else {out[at++]=255;out[at++]=a;}
    }
    return out.subarray(0,at);
}
function restoreLetters(data){
    const out=new Uint8Array(data.length*2);
    let at=0;
    for(let i=0;i<data.length;i++){
        const b=data[i];
        if(b<128)out[at++]=b;
        else if(b<176){out[at++]=208;out[at++]=144+b-128;}
        else if(b<192){out[at++]=209;out[at++]=128+b-176;}
        else if(b<=193){out[at++]=b===192?208:209;out[at++]=b===192?129:145;}
        else if(b===255&&i+1<data.length)out[at++]=data[++i];
        else throw Error('Ошибка алфавита снимка.');
    }
    return out.subarray(0,at);
}
// 0..127 — последовательность литералов, 128..255 — ссылка назад с длиной 4..131.
function zip(bytes){
    const table=new Int32Array(65536).fill(-1);
    const out=new Uint8Array(bytes.length+Math.ceil(bytes.length/128)+16);
    let at=0,start=0;
    function literals(end){
        while(start<end){
            const n=Math.min(128,end-start);
            out[at++]=n-1;
            out.set(bytes.subarray(start,start+n),at);
            start+=n;at+=n;
        }
    }
    for(let i=0;i+3<bytes.length;){
        const word=(bytes[i]<<24)|(bytes[i+1]<<16)|(bytes[i+2]<<8)|bytes[i+3];
        const k=Math.imul(word,0x9e3779b1)>>>16;
        const old=table[k];table[k]=i;
        const offset=i-old;
        let n=0;
        if(old>=0&&offset<=65535)while(n<131&&i+n<bytes.length&&bytes[old+n]===bytes[i+n])n++;
        if(n<4){i++;continue;}
        literals(i);out[at++]=128+n-4;out[at++]=offset&255;out[at++]=offset>>>8;
        start=i+=n;
    }
    literals(bytes.length);
    return out.subarray(0,at);
}
function decode(row){
    const bad=()=>{throw Error('Повреждён снимок HW. Сохрани копию открытого чата перед восстановлением.');};
    const {size,checksum,block}=row;
    if(!Number.isInteger(size)||size<=0||size>limit||typeof block!=='string'||block.length>size)bad();
    const input=atob(block),out=new Uint8Array(size);
    let at=0;
    for(let i=0;i<input.length;){
        const token=input.charCodeAt(i++);
        if(token<128){
            if(i+token>=input.length||at+token>=size)bad();
            for(let j=0;j<=token;j++)out[at++]=input.charCodeAt(i++);
        }else{
            if(i+1>=input.length)bad();
            const offset=input.charCodeAt(i++)+(input.charCodeAt(i++)<<8);
            const end=at+token-124;
            if(!offset||offset>at||end>size)bad();
            while(at<end){out[at]=out[at-offset];at++;}
        }
    }
    if(at!==size)bad();
    const raw=row.ru?restoreLetters(out):out;
    if(hash(raw)!==checksum)bad();
    return new TextDecoder('utf-8',{fatal:true}).decode(raw);
}
export function unpackState(st){
    if(!st?.hwPacked||Array.isArray(st.ents))return st;
    if(st.hwPacked!==1)throw Error('Обнови HW Engine для чтения снимка.');
    const data=JSON.parse(decode(st));
    if(!Array.isArray(data?.ents))throw Error('В снимке отсутствует список карточек.');
    return data;
}
export function openState(extra){
    if(!extra?.hw_state)return;
    const state=unpackState(extra.hw_state);
    if(extra.hw_state!==state)extra.hw_state=state;
    return state;
}
export function packState(st){
    if(!Array.isArray(st?.ents)||st.hwPacked)return st;
    const json=JSON.stringify(st);
    if(json.length<8192||json.length>limit)return st;
    const bytes=new TextEncoder().encode(json);
    if(bytes.length>limit)return st;
    const shortened=letters(bytes),ru=shortened.length<bytes.length*.93;
    const source=ru?shortened:bytes;
    const block=encode(zip(source));
    if(block.length>=bytes.length*.90||block.length>source.length)return st;
    const packed={hwPacked:1,time:st.time,loc:st.loc,here:st.here,size:source.length,ru,checksum:hash(bytes),block};
    if(decode(packed)!==json)return st;
    return packed;
}
const examined=new WeakSet();
// Изменяется только ключ HW. Чужие данные, порядок, количество и варианты ответов сохраняются.
export async function compactHistory(chat,valid=()=>true,all=false){
    let packed=0,skipped=0,seen=0;
    let last=performance.now();
    const recent=new Set();
    for(let i=chat.length-1;i>=0&&recent.size<3;i--)if(chat[i]?.extra?.hw_state)recent.add(i);
    const length=chat.length;
    for(let i=length-1;i>=0;i--){
        const m=chat[i];
        if(!m||recent.has(i)||i>=length-2)continue;
        const rows=[m.extra,...(Array.isArray(m.swipe_info)?m.swipe_info.map(x=>x?.extra):[])];
        for(const extra of rows){
            const st=extra?.hw_state;
            if(!st||st.hwPacked||!Array.isArray(st.ents)||examined.has(st)&&!all)continue;
            if(!valid()||chat.length!==length||chat[i]!==m)return {packed,skipped,stale:true};
            try{
                const result=packState(st);
                examined.add(st);seen++;
                if(result!==st){extra.hw_state=result;packed++;}
            }catch{skipped++;}
            if(performance.now()-last>14){
                await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();
            }
            if(!all&&seen>=12)return {packed,skipped};
        }
    }
    return {packed,skipped};
}
const len=x=>x==null?0:new Blob([JSON.stringify(x)]).size;
const size=n=>(n/1048576).toFixed(2).replace('.',',')+' МБ';
export function chatStats(c){
    let messages=0,world=0,swipes=0,words=0,packed=0;
    const metadata=len(c.chatMetadata);
    for(const m of c.chat||[]){
        messages+=len(m)+1;
        words+=len(m?.mes);
        world+=len(m?.extra?.hw_state)+len(m?.extra?.hw_swipes);
        if(m?.extra?.hw_state?.hwPacked)packed++;
        for(const v of Array.isArray(m?.swipe_info)?m.swipe_info:[]){
            swipes+=len(v?.extra?.hw_state)+len(v?.extra?.hw_swipes);
            if(v?.extra?.hw_state?.hwPacked)packed++;
        }
    }
    return {total:metadata+messages,words,metadata,world,swipes,packed};
}
export function statsMarkup(c){
    const a=chatStats(c);
    return `<div class="hw-size-panel"><strong>Открытый чат · ≈ ${size(a.total)}</strong>
        <div>Тексты сообщений · ${size(a.words)}</div><div>Снимки HW · ${size(a.world)}</div>
        <div>Копии HW в вариантах · ${size(a.swipes)}</div><div>Метаданные всех расширений · ${size(a.metadata)}</div>
        <div>Остальные данные · ${size(Math.max(0,a.total-a.metadata-a.words-a.world-a.swipes))}</div>
        <small>Размер JSON в открытой вкладке до сетевого сжатия. Подтверждение записи на сервер здесь не проверяется. Сжато снимков · ${a.packed}. Упаковка сохраняет номера сообщений и варианты ответов. Для чтения упакованных точек нужен HW 26.0.14 или новее.</small>
        <button type="button" class="menu_button hw-text-action" data-hw-backup>Скачать копию чата JSONL</button>
        <button type="button" class="menu_button hw-text-action" data-hw-pack>Упаковать снимки и сохранить</button>
        <small>Если сервер не сохранил ход, сначала скачай копию из этой вкладки. Она содержит личную переписку и данные расширений. Файлы картинок хранятся отдельно.</small></div>`;
}
export function backupBlob(c){
    const header={user_name:c.name1||'unused',character_name:c.name2||'unused',chat_metadata:c.chatMetadata||{}};
    const out=[JSON.stringify(header)];
    const expand=extra=>extra?.hw_state?.hwPacked?{...extra,hw_state:unpackState(extra.hw_state)}:extra;
    for(const m of c.chat||[]){
        let copy=m;
        try{
            if(m?.extra?.hw_state?.hwPacked)copy={...m,extra:expand(m.extra)};
            if(Array.isArray(m?.swipe_info)&&m.swipe_info.some(v=>v?.extra?.hw_state?.hwPacked)){
                copy={...copy,swipe_info:m.swipe_info.map(v=>v?.extra?{...v,extra:expand(v.extra)}:v)};
            }
        }catch{copy=m;} // При повреждении отдаём исходные байты, не подменяем снимок.
        out.push('\n',JSON.stringify(copy));
    }
    return new Blob(out,{type:'application/jsonl;charset=utf-8'});
}
export function downloadChat(c){
    const url=URL.createObjectURL(backupBlob(c));
    const a=document.createElement('a');
    a.href=url;a.download='HW-chat-'+new Date().toISOString().replaceAll(':','-')+'.jsonl';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
}
