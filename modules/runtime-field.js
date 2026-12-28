// Общее чтение рабочих полей. Этот модуль не загружает перенос и миграцию.
export const foldField=k=>String(k??'').trim().toLowerCase().replace(/ё/g,'е');
// Include the original separator in the provenance tail, including CRLF.
export const reference=/(?:^|\r\n|[\n\r\u2028\u2029])\s*Старая запись «[^»]+» \(актуальность не подтверждена\)/i;
export const joinCurrent=(active,tail)=>active+(active&&tail&&!/^[\t ]*[\r\n\u2028\u2029]/.test(tail)?'\n':'')+tail;
export const isModernSnapshot=st=>st?.hwFormat===2||st?.hwFormat==='2';

export function current(value){
    const from=typeof value==='string'?value.search(reference):-1;
    return from<0?value:value.slice(0,from);
}
export function hiddenField(e,k){
    const key=foldField(k);
    return Object.entries(e?.m||{}).some(([n,m])=>foldField(n)===key&&m?.hidden)||
        Array.isArray(e?.hwRetired)&&e.hwRetired.some(r=>foldField(r?.k)===key);
}
export function fieldText(e,k,currentOnly=false){
    if(!e||!foldField(k)||hiddenField(e,k))return undefined;
    const matches=Object.keys(e.a||{}).filter(n=>foldField(n)===foldField(k));
    if(matches.length!==1)return undefined;
    const value=e.a[matches[0]],active=currentOnly?current(value):value;
    return active!==value?active.trimEnd():active;
}
