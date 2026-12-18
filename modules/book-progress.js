// Счётчик STMB адресует сообщения ровно одного чата. Не переносим его и не
// вычисляем по дополнительным книгам, сводкам старших уровней и другим веткам.
const text=v=>typeof v==='string'?v.trim():'';
const id=v=>/^\d+$/.test(String(v??'').trim())&&Number.isSafeInteger(Number(v))?Number(v):null;
export const bookMetaKey=k=>/^(?:st)?mem(?:ory)?books?$/.test(String(k).replace(/[\s_-]/g,'').toLowerCase());
export function mainBook(md={}){
    return text(md.STMemoryBooks?.manualLorebook)||text(md.world_info)||text(md.stmemorybooks?.lorebook)||text(md.memory_books?.lorebook);
}
export function bookStatus(ctx,book,data){
    const md=ctx.chatMetadata||{},mb=md.STMemoryBooks,chat=ctx.chat||[],owner=text(ctx.getCurrentChatId?.());
    const previous=id(mb?.highestMemoryProcessed);
    const stop=reason=>({blocked:reason,previous});
    if(!book||book!==mainBook(md)||!owner||!chat.length)return stop('Это не основная книга активного чата.');
    if(text(md.world_info)&&text(mb?.manualLorebook)&&text(md.world_info)!==text(mb.manualLorebook))
        return stop('В Memory Book и World Info выбраны разные книги. Сначала проверь привязки.');
    if(!mb||typeof mb!=='object'||Array.isArray(mb))return stop('Сначала выбери текущую книгу и профиль в Memory Book.');
    if(mb.sceneStart!=null||mb.sceneEnd!=null)return stop('В Memory Book идёт выбор сцены. Заверши его перед сверкой.');
    if(md.hw_play?.earlier?.includes?.(book))return stop('Эта книга отмечена как предыдущий том.');
    const rows=[];
    let missing=false;
    for(const entry of Object.values(data?.entries||{})){
        if(!entry||entry.STMB_summary||entry.disabledBySummaryId)continue;
        const m=/\(messages?\s*(\d+)\s*[-–]\s*(\d+)\)/i.exec(entry.comment||'');
        if(!m&&!entry.stmemorybooks&&entry.STMB_start==null&&entry.STMB_end==null)continue;
        const from=id(entry.STMB_start??m?.[1]),to=id(entry.STMB_end??m?.[2]);
        const chatId=text(entry.STMB_chatId);
        if(chatId&&chatId!==owner)return stop('В книге есть записи другого чата. Счётчик не изменён.');
        if(from===null||to===null||from>to||to>=chat.length)return stop('Границы глав выходят за пределы чата или не указаны.');
        if(entry.disable||entry.disabled||entry.enabled===false)return stop('Есть отключённые главы. Проверь их в Memory Book.');
        if(!chatId)missing=true;
        rows.push({from,to});
    }
    if(!rows.length)return stop('Нет глав с известными границами. Прогресс не изменён.');
    rows.sort((a,b)=>a.from-b.from);
    for(let i=1;i<rows.length;i++){
        const prevEnd=rows[i-1].to,nextStart=rows[i].from;
        if(nextStart<=prevEnd)return stop('В диапазонах есть пропуск или пересечение. Сначала проверь главы.');
        if(nextStart>prevEnd+1){
            let onlySystem=true;
            for(let k=prevEnd+1;k<nextStart;k++){
                if(chat[k]&&!chat[k].is_system){onlySystem=false;break;}
            }
            if(!onlySystem)return stop('В диапазонах есть пропуск или пересечение. Сначала проверь главы.');
        }
    }
    const last=rows.at(-1).to,start=rows[0].from;
    const settings=ctx.extensionSettings?.STMemoryBooks?.moduleSettings;
    const step=Math.min(1000,id(settings?.autoSummaryInterval)||40);
    const buffer=id(settings?.autoSummaryBuffer)??25;
    const waiting=Math.max(0,chat.length-1-last-buffer);
    const ranges=[];
    for(let i=last+1;i<=last+waiting&&ranges.length<8;i+=step)
        ranges.push([i,Math.min(i+step-1,last+waiting)]);
    const old=previous!=null&&previous>=chat.length;
    const reset=previous==null||previous<start||previous===0;
    const repair=previous!==last&&(old||reset);
    const auto=repair&&old&&!missing&&start<=2&&Number(md.hw_volume)>1&&
        (!mb.manualLorebook||text(mb.manualLorebook)===book);
    return {book,owner,previous,last,start,count:rows.length,missing,repair,auto,waiting,step,buffer,ranges,
        stamp:JSON.stringify([book,owner,chat.length,mb.highestMemoryProcessed,mb.progressRevision,mb.sceneStart,mb.sceneEnd,rows,missing])};
}
export async function repairBook(ctx,getCtx,book,preview,fetchBook,save,manual=false){
    const md=ctx.chatMetadata,old=md.STMemoryBooks;
    const current=()=>getCtx().chatMetadata===md&&getCtx().chat===ctx.chat&&getCtx().getCurrentChatId?.()===preview.owner&&mainBook(md)===book;
    if(!preview.repair||!manual&&!preview.auto||!current())return false;
    const data=await fetchBook(book);
    if(!current())return false;
    const now=bookStatus(ctx,book,data);
    if(!current()||old!==md.STMemoryBooks||now.stamp!==preview.stamp||!now.repair||!manual&&!now.auto)return false;
    const revision=Date.now()+'-hw-'+Math.random().toString(36).slice(2,10);
    // Сохраняем профиль, выбор книги и настройки, включая незнакомые поля новой версии.
    const next={...old,highestMemoryProcessed:now.last,progressRevision:revision,
        memoryReminderState:{...old.memoryReminderState}};
    delete next.memoryReminderState.automatic;
    md.STMemoryBooks=next;
    try{
        if(!await save(getCtx,true))throw Error('Сохранение счётчика Memory Book не подтверждено.');
        return current()&&md.STMemoryBooks===next&&next.progressRevision===revision;
    }catch(error){
        if(md.STMemoryBooks===next&&next.progressRevision===revision&&next.highestMemoryProcessed===now.last)md.STMemoryBooks=old;
        throw error;
    }
}
