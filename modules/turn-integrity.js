import {hashArchiveText,messageHash} from './archive-v3.js';

// Подписи старых томов относятся к репликам, а не к доказанной паре участников.
export const HISTORY_ACK='hw_history_ack';
const PROOF='hw_turn_proof';
const PLAYER_ID='hw_player_id';
const id=x=>typeof x==='string'&&x.length>0&&x.length<=100;
const visible=m=>m&&!m.is_system;
const swipe=m=>Number(m?.swipe_id)||0;
export function previousUserHash(chat,idx,expected=''){
    for(let i=idx-1;i>=0;i--){
        const m=chat[i];
        if(!m)continue;
        if(m.is_system){
            if(m.is_user&&expected&&messageHash(m)===expected)return expected;
            continue;
        }
        return m.is_user?messageHash(m):'';
    }
    return '';
}
function priorVisible(chat,idx){
    for(let i=idx-1;i>=0;i--)if(visible(chat[i]))return i;
    return -1;
}
function untrackable(m){
    return !visible(m)||!!m.extra?.isSmallSys||!!m.extra?.isHidden||!!m.extra?.hw_hidden;
}

// Создаётся только при учёте нового хода (или восстановлении его точного черновика).
// Никогда не «доказываем» происхождение старой реплики задним числом.
export function markTurnProof(chat,idx,userIdx,newId,expected){
    const narrator=chat?.[idx],player=chat?.[userIdx];
    if(!narrator?.extra)return;
    const rid=narrator.extra.hw_turn_id;
    if(!id(rid)||narrator.is_user||untrackable(narrator)||untrackable(player)||!player?.is_user||
        userIdx!==priorVisible(chat,idx)||!expected||messageHash(player)!==expected){
        delete narrator.extra[PROOF];return;
    }
    const pe=player.extra??={};
    const uid=id(pe[PLAYER_ID])?pe[PLAYER_ID]:newId();
    if(!id(uid))return;
    pe[PLAYER_ID]=uid;
    return narrator.extra[PROOF]={v:1,rid,uid,r:messageHash(narrator),u:expected,s:swipe(narrator)};
}

const entries=x=>Array.isArray(x)?x.filter(y=>typeof y==='string'&&/^[a-z0-9_]+$/.test(y)&&y.length<=32):[];
export function addHistoryAcknowledgement(previous,fp){
    return [...new Set([...entries(previous),fp])].slice(-64);
}
export function advisoryWatermark(idx){
    const n=Number.isFinite(Number(idx))?Math.max(0,Math.floor(Number(idx))):0;
    return 'adv_upto_'+n;
}

export function inspectTurnHistory(ctx,{state,idx},matches,acknowledged=ctx.chatMetadata?.[HISTORY_ACK]){
    const chat=ctx.chat||[],end=Math.min(idx,chat.length-1);
    const out={blocking:null,advisory:null,advisories:[]};
    if(end<0)return out;
    const ranges=Array.isArray(state?.hwSkippedTurns)?state.hwSkippedTurns:[];
    const skipped=i=>ranges.some(r=>Array.isArray(r)&&i>=r[0]&&i<=r[1]);
    const accepted=new Set(entries(acknowledged)),acceptedRows=new Set();
    let advUpto=-1;
    for(const tok of accepted){
        const wm=/^adv_upto_(\d+)$/.exec(tok);
        if(wm)advUpto=Math.max(advUpto,Number(wm[1]));
    }
    const advisoryFp=(i,why)=>{
        const m=chat[i],u=priorVisible(chat,i);
        return 'adv_'+hashArchiveText(JSON.stringify([i,why,m?.extra?.hw_turn_id||'',messageHash(m),u>=0?messageHash(chat[u]):'']));
    };
    const advByIdx=new Map();
    const report=(i,why,fp)=>{
        if(fp){
            if(accepted.has(fp)){acceptedRows.add(i);return;}
            if(!out.blocking||i<out.blocking.idx)out.blocking={idx:i,why,fp};
            return;
        }
        if(i<=advUpto)return;
        const stamp=advisoryFp(i,why);
        if(accepted.has(stamp))return;
        if(!advByIdx.has(i))advByIdx.set(i,{idx:i,why,fp:stamp});
    };
    const byId=new Map(),byHash=new Map(),players=new Map();
    const add=(map,key,i)=>{
        if(!key)return;
        if(!map.has(key))map.set(key,[]);
        map.get(key).push(i);
    };
    const proofs=[];
    for(let i=0;i<chat.length;i++){
        const m=chat[i];
        if(!m||skipped(i))continue;
        const x=m.extra;
        if(m.is_user){add(players,x?.[PLAYER_ID],i);continue;}
        add(byId,x?.hw_turn_id,i);
        if(i>end)continue;
        if(x?.[PROOF])proofs.push([i,x[PROOF]]);
        if(!x?.hw_state)continue;
        if(x.hw_src&&!matches(m,x.hw_src))report(i,'ответ изменён');
        if(x.hw_user_src&&previousUserHash(chat,i,x.hw_user_src)!==x.hw_user_src)report(i,'ход игрока изменён');
    }
    for(const [i,p] of proofs){
        const m=chat[i],pi=players.get(p.uid),ni=byId.get(p.rid),j=pi?.[0],player=chat[j];
        // Нет точной пары в этой активной ветке: это может быть скрытие,
        // разбиение, удаление, импорт, повтор текста или перенос индекса.
        if(p?.v!==1||!id(p.rid)||!id(p.uid)||!id(p.r)||!id(p.u)||m.extra?.hw_turn_id!==p.rid||
            swipe(m)!==p.s||ni?.length!==1||pi?.length!==1||j!==priorVisible(chat,i)||
            untrackable(m)||untrackable(player))continue;
        const r=messageHash(m),u=messageHash(player);
        if(r===p.r&&u===p.u)continue;
        const fp=hashArchiveText(JSON.stringify([p.rid,p.uid,p.s,p.r,p.u,r,u]));
        report(i,u!==p.u?'ход игрока изменён':'ответ изменён',fp);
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
    if(Array.isArray(state?.log))
        for(const row of state.log)
            if(row?.src==='turn'&&row.sourceHash)sources.push({...row,idx:row.chatIdx,hash:row.sourceHash});
    if(sources.some(r=>!r.turnId))
        for(let i=0;i<=end;i++)if(chat[i]&&!chat[i].is_user&&!skipped(i))add(byHash,messageHash(chat[i]),i);
    for(const row of sources){
        if(!row.hash||!Number.isInteger(row.idx)||row.idx<0)continue;
        if(row.idx>end&&!(byId.get(row.turnId)||[]).some(i=>i<=end))continue;
        const sameUser=i=>!row.userHash||previousUserHash(chat,i,row.userHash)===row.userHash;
        const samePair=i=>!!chat[i]&&!chat[i].is_user&&messageHash(chat[i])===row.hash&&sameUser(i);
        if(row.turnId){
            const hosts=(byId.get(row.turnId)||[]).filter(i=>i<=end);
            if(hosts.some(samePair))continue;
            if(hosts.length===1){
                const i=hosts[0];
                report(i,messageHash(chat[i])!==row.hash?'ответ изменён':'ход игрока изменён');
            }else if(!hosts.length&&!skipped(row.idx))report(Math.min(row.idx,end),'не найден прежний учтённый ответ');
        }else{
            const candidates=byHash.get(row.hash)||[];
            if(candidates.some(samePair))continue;
            if(candidates.length===1&&row.userHash)report(candidates[0],'ход игрока изменён');
            else if(row.idx<=end&&!skipped(row.idx)&&row.userHash&&chat[row.idx]&&!chat[row.idx].is_user&&sameUser(row.idx))
                report(row.idx,'ответ изменён');
        }
    }
    for(const r of acceptedRows)advByIdx.delete(r);
    out.advisories=[...advByIdx.values()].sort((a,b)=>a.idx-b.idx);
    out.advisory=out.advisories[0]||null;
    return out;
}

export function findTurnConflict(ctx,frame,matches,acknowledged){
    return inspectTurnHistory(ctx,frame,matches,acknowledged).blocking;
}
