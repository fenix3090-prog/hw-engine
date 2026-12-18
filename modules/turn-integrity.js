import {messageHash} from './archive-v3.js';

// Никакой автоматической перезаписи: источники нужны только для доказуемой
// проверки сохранённого мира. Старые игры без подписей остаются читаемыми.
export function previousUserHash(chat,idx,expected=''){
    for(let i=idx-1;i>=0;i--){
        const m=chat[i];
        if(!m)continue;
        if(m.is_system){
            // /hide оставляет флаг автора. Сохранённая подпись позволяет
            // отличить скрытый ход игрока от скрытой посторонней строки.
            if(m.is_user&&expected&&messageHash(m)===expected)return expected;
            continue;
        }
        return m.is_user?messageHash(m):'';
    }
    return '';
}

export function findTurnConflict(ctx,{state,idx},matches){
    const chat=ctx.chat||[],end=Math.min(idx,chat.length-1);
    if(end<0)return null;
    const ranges=Array.isArray(state?.hwSkippedTurns)?state.hwSkippedTurns:[];
    const skipped=i=>ranges.some(r=>Array.isArray(r)&&i>=r[0]&&i<=r[1]);
    let first=null;
    const report=(i,why)=>{if(!first||i<first.idx)first={idx:i,why};};
    const byId=new Map(),byHash=new Map();
    const add=(map,key,i)=>{
        if(!key)return;
        if(!map.has(key))map.set(key,[]);
        map.get(key).push(i);
    };
    for(let i=0;i<=end;i++){
        const m=chat[i];
        if(!m||m.is_user||skipped(i))continue;
        const x=m.extra;
        add(byId,x?.hw_turn_id,i);
        // Только актуальное состояние, а не невыбранные варианты ответа.
        if(!x?.hw_state)continue;
        if(x.hw_src&&!matches(m,x.hw_src))report(i,'ответ изменён');
        if(x.hw_user_src&&previousUserHash(chat,i,x.hw_user_src)!==x.hw_user_src)report(i,'ход игрока изменён');
    }
    const nodes=ctx.chatMetadata?.hw_story?.nodes;
    const sources=[],visited=new Set();
    for(let ref=state?.hwHead;ref&&!visited.has(ref);){
        visited.add(ref);
        const row=nodes?.[ref];
        if(!row)break;
        if(!row.detached)sources.push(row);
        ref=row.prev;
    }
    // Отдельно проверяем старую подписанную хронику даже без новой истории.
    if(Array.isArray(state?.log))
        for(const row of state.log)
            if(row?.src==='turn'&&row.sourceHash)sources.push({...row,idx:row.chatIdx,hash:row.sourceHash});
    if(sources.some(r=>!r.turnId))
        for(let i=0;i<=end;i++)if(chat[i]&&!chat[i].is_user&&!skipped(i))add(byHash,messageHash(chat[i]),i);
    for(const row of sources){
        if(!row.hash||!Number.isInteger(row.idx)||row.idx<0)continue;
        const sameUser=i=>!row.userHash||previousUserHash(chat,i,row.userHash)===row.userHash;
        const samePair=i=>!!chat[i]&&!chat[i].is_user&&messageHash(chat[i])===row.hash&&sameUser(i);
        if(row.turnId){
            const hosts=byId.get(row.turnId)||[];
            if(hosts.some(samePair))continue;
            if(hosts.length===1){
                const i=hosts[0];
                report(i,messageHash(chat[i])!==row.hash?'ответ изменён':'ход игрока изменён');
            }else if(!hosts.length&&!skipped(row.idx)){
                // Не считаем сместившийся индекс редактированием: ID ранее
                // учтённого хода должен исчезнуть из текущей цепочки целиком.
                report(Math.min(row.idx,end),'учтённый ответ удалён или заменён');
            }
        }else{
            // Без стабильного ID не гадаем по номерам после удаления/импорта.
            const candidates=byHash.get(row.hash)||[];
            if(candidates.some(samePair))continue;
            if(candidates.length===1&&row.userHash)report(candidates[0],'ход игрока изменён');
            else if(row.idx<=end&&!skipped(row.idx)&&row.userHash&&chat[row.idx]&&!chat[row.idx].is_user&&sameUser(row.idx))
                report(row.idx,'ответ изменён');
        }
    }
    return first;
}
