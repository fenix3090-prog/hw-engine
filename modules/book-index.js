// Производный индекс. В IndexedDB нет текста книг или названий. При недоступности — расчёт в памяти.
import {hashArchiveText} from './archive-v3.js';
import {terms} from './memory-context.js';

const keyFor=s=>hashArchiveText(s);
const field=e=>[e.title,e.body,...e.keys].join(' ');
const tokens=s=>[...terms(s)].map(keyFor);
export function createPostings(entries) {
    const index=new Map();
    for(let i=0;i<entries.length;i++)for(const key of tokens(field(entries[i]))){
        if(!index.has(key))index.set(key,[]);
        index.get(key).push(i);
    }
    return index;
}
export function lookup(index,query,entries) {
    if(!(index instanceof Map))return entries;
    const ids=new Set();
    for(const word of tokens(query))for(const i of index.get(word)||[])ids.add(i);
    return [...ids].sort((a,b)=>a-b).map(i=>entries[i]).filter(Boolean);
}
let db;
function connect() {
    if(!globalThis.indexedDB)return Promise.resolve(null);
    return db??=new Promise(resolve=>{
        const req=indexedDB.open('hw23-book-search',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('postings');
        req.onerror=req.onblocked=()=>resolve(null);
        req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();db=null;};resolve(req.result);};
    }).catch(()=>null);
}
function get(store,id){
    return new Promise(resolve=>{
        const req=store.transaction('postings','readonly').objectStore('postings').get(id);
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>resolve(null);
    });
}
export async function buildSearch(entries) {
    if(!entries.length)return new Map();
    try{
        const store=await connect();
        if(store){
            const name=keyFor(JSON.stringify([...new Set(entries.map(e=>e.book))]));
            const version=keyFor(JSON.stringify(entries.map(e=>keyFor(field(e)))));
            const hit=await get(store,name);
            if(hit?.version===version && hit.index instanceof Map)return hit.index;
            const index=createPostings(entries);
            const tx=store.transaction('postings','readwrite');
            tx.objectStore('postings').put({version,index},name);
            return index;
        }
    }catch{ /* no storage quota */ }
    return createPostings(entries);
}
