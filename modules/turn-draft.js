import {compressJsonObj,decompressJsonObj} from './compression.js';
export const draftPrefix='hw-engine:turn-draft:v1:';
const maxChars=1500000;
const json=v=>JSON.stringify(v);
const deviceStorage=()=>{try{return globalThis.localStorage;}catch{return null;}};
export function draftKey(c){
    const chat=String(c?.getCurrentChatId?.()??'').trim();
    // An ordinal character index may name a different card after a reload.
    const avatar=String(c?.characters?.[c?.characterId]?.avatar??'').trim();
    const grouped=typeof c?.groupId==='number'||(typeof c?.groupId==='string'&&c.groupId!=='');
    return chat&&avatar&&!grouped?draftPrefix+JSON.stringify([avatar,chat]):'';
}
export function draftSignature(chat,index,hash){
    const m=chat?.[index];
    if(!m||m.is_user||m.is_system)return null;
    let user=-1;
    for(let i=index-1;i>=0;i--){
        const row=chat[i];
        if(!row||row.is_system)continue;
        if(row.is_user)user=i;
        break;
    }
    return {index,length:chat.length,reply:hash(m),swipe:Number(m.swipe_id)||0,
        before:hash(chat[index-1]),user,userHash:user>=0?hash(chat[user]):''};
}
export function sourceMatchesDraft(a,b){return !!a&&!!b&&
    ['index','length','reply','swipe','before','user','userHash'].every(k=>a[k]===b[k]);}
export function makeDraftStore(storage=deviceStorage){
    const cache=new Map();
    const peek=key=>{
        if(!key)return null;
        if(cache.has(key))return cache.get(key);
        let row=null;
        try{
            const raw=storage()?.getItem(key);
            if(raw&&raw.length<=maxChars){
                const x=JSON.parse(raw);
                if(x?.v===1&&typeof x.id==='string'&&x.sig&&typeof x.base==='string'&&(typeof x.gz==='string'||x.data))row=x;
            }
        }catch{}
        if(cache.size>=12)cache.clear();
        cache.set(key,row);
        return row;
    };
    return {
        peek,invalidate:key=>cache.delete(key),
        async put(key,header,data,valid=()=>true){
            if(!key||!storage())return false;
            try{
                const gz=await compressJsonObj(data);
                if(!valid())return false;
                const row={...header,v:1,...(gz?{gz}:{data})};
                const packed=json(row);
                if(packed.length>maxChars)return false;
                storage().setItem(key,packed);cache.set(key,row);return true;
            }catch{return false;}
        },
        async open(row){
            if(!row)return null;
            const data=row.gz?await decompressJsonObj(row.gz):row.data;
            if(!Array.isArray(data?.state?.ents)||!Array.isArray(data?.archive))return null;
            return data;
        },
        remove(key,id){
            if(!key)return;
            // Do not remove a newer write from another tab.
            cache.delete(key);
            if(peek(key)?.id!==id)return;
            try{storage()?.removeItem(key);cache.delete(key);}catch{}
        },
    };
}
