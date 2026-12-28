import {jobKey} from './full-analysis.js';

// Промежуточный результат живёт только в сеансе вкладки. Не пишем его в
// чат, настройки SillyTavern, localStorage и книги. Имена и цитаты не храним
// открытым текстом. Для чтения требуются исходный запрос и тот же профиль.
const prefix='hw.migrate.v2641.';
const bytes=s=>new TextEncoder().encode(s);
function encode(data){
    let binary='';
    for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
    return btoa(binary);
}
function decode(s){return Uint8Array.from(atob(s),x=>x.charCodeAt(0));}
function validate(job,slots){
    return Array.isArray(slots)&&slots.length===job.rows.length&&slots.every((x,i)=>
        x===null||x&&Array.isArray(x.facts)&&(x.field===null||job.rows[i].choices.includes(x.field)));
}
export async function tabProgress(jobs,cache,scope){
    const files=new Map();
    const status={available:false,save:()=>{},clear:()=>{}};
    if(!scope||!jobs.length)return status;
    let storage,subtle;
    try{
        storage=globalThis.sessionStorage;
        subtle=globalThis.crypto?.subtle;
        if(!storage||!subtle)return status;
        const probe=prefix+'check';
        storage.setItem(probe,'1');
        if(storage.getItem(probe)!=='1')return status;
        storage.removeItem(probe);
        status.available=true;
    }catch{return status;}
    for(const job of jobs){
        const id=jobKey(job);
        try{
            const digest=new Uint8Array(await subtle.digest('SHA-512',bytes(JSON.stringify([prefix,scope,id]))));
            const name=prefix+encode(digest.subarray(0,32));
            const key=await subtle.importKey('raw',digest.subarray(32),{name:'AES-GCM'},false,['encrypt','decrypt']);
            files.set(job,{name,key});
            const data=storage.getItem(name);
            if(!data||cache.has(id))continue;
            try{
                const packed=decode(data);
                const plain=await subtle.decrypt({name:'AES-GCM',iv:packed.subarray(0,12)},key,packed.subarray(12));
                const rows=JSON.parse(new TextDecoder().decode(plain));
                if(!validate(job,rows))throw Error();
                cache.set(id,rows);
            }catch{storage.removeItem(name);}
        }catch{status.available=false;break;}
    }
    status.save=async(job,slots)=>{
        if(!status.available||!files.has(job))return;
        const {name,key}=files.get(job);
        try{
            const iv=globalThis.crypto.getRandomValues(new Uint8Array(12));
            const encrypted=await subtle.encrypt({name:'AES-GCM',iv},key,bytes(JSON.stringify(slots)));
            const data=new Uint8Array(12+encrypted.byteLength);
            data.set(iv);data.set(new Uint8Array(encrypted),12);
            storage.setItem(name,encode(data));
        }catch{status.available=false;}
    };
    status.clear=()=>{for(const {name} of files.values())try{storage.removeItem(name);}catch{}};
    return status;
}
