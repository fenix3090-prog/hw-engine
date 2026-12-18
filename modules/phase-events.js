// Событие текущей сцены отделено от команд учёта и от накопленной истории.
import {escRe,firstWord,sameEntityName} from './utils.js';

const lower=s=>String(s??'').trim().toLowerCase().replace(/ё/g,'е');
const amb=/(?:^|[^\p{L}])(?:амбрози(?:[яиюе]|ей|ею)|ambrosia)(?!\p{L})/iu;
export function isAmbrosia(fx,grim){
    return amb.test(fx?.name)||amb.test(fx?.effect)||amb.test(grim?.name);
}
const skip=/(?:^|[^\p{L}])(?:не|ни|нет|без|никогда|еще|если|ли|или|будто|словно|вчера|позавчера|давно|назад|прежде|раньше|когда-то|вновь\s+вспомнила|уже\s+тогда|накануне|недавно|прошл\p{L}*|было|бы|тогда|намер\p{L}*|планир\p{L}*|обещ\p{L}*|предлож\p{L}*|мечта\p{L}*|вспом\p{L}*|показал\p{L}*|читал\p{L}*|представ\p{L}*|предполож\p{L}*|подумал\p{L}*|снилось|напомн\p{L}*|вспомин\p{L}*|рассказ\p{L}*|говор\p{L}*|сказа\p{L}*|слыш\p{L}*|узна\p{L}*|обсужд\p{L}*|помн\p{L}*|отказ\p{L}*|услов\p{L}*|фаза|этап|триггер|счетчик|стадий|была|был|снилось|сон|воспоминани\p{L}*)(?!\p{L})/iu;
const verb='(?:принял[ао]?|выпил[ао]?|проглотил[ао]?|отпил[ао]?|поглотил[ао]?|получил[ао]?(?=\\s+дозу\\s)|сделал[ао]?(?=\\s+глоток\\s)|впитал[ао]?|принимает|выпивает|проглатывает|поглощает|впитывает)';
const dose='(?:(?:всю|очередную|новую|следующую|еще одну|вторую|первую|последнюю|полную|одну|свою|малую|целую)\\s+)?(?:(?:дозу|порцию|глоток|каплю|немного|остаток|остатки|эликсир|зелье)\\s+)?';
const targetWord = s => lower(firstWord(s||'')).replace(/^[^\p{L}]+|[^\p{L}]+$/gu,'');
const adverb='(?:(?:наконец|жадно|молча|снова|сразу|затем|только что|вновь|быстро|медленно|сама|сам|послушно|осторожно|безропотно)\\s+){0,2}';
function activeObject(trigger){
    const choices=['амбрози[юия]|ambrosia'];
    // Если в механике в явном виде задан другой субстрат, проверяем и его.
    const normalized=lower(trigger);
    for(const [key,pattern] of [['семен','семя|семени'],['семя','семя|семени'],['сперм','сперм[уы]']])
        if(normalized.includes(key))choices.push(pattern);
    return '(?:'+choices.join('|')+')(?!\\p{L})';
}
export function intakeInScene(st,fx,grim,narrative){
    if(fx?.active===false||fx?.manualTrigger||!isAmbrosia(fx,grim))return false;
    const who=targetWord(fx.target);
    if(!who)return false;
    const actors=(st?.ents||[]).filter(e=>e.p||e.g==='Characters'||e.g==='Спутники и творения');
    const fullTarget=lower(fx.target||'').replace(/\s+/g,' ').trim();
    const whoMatch=actors.filter(e=>targetWord(e.n)===who).length>1?fullTarget:who;
    if(!whoMatch)return false;
    const obj=activeObject(grim?.mech?.trigger);
    const action=new RegExp('(?:^|[^\\p{L}])'+escRe(whoMatch)+'\\s+'+adverb+verb+'\\s+'+dose+'[«„“"]?'+obj,'iu');
    const text=lower(narrative).replace(/<(?:think|thinking|reasoning|options|summary)\b[^>]*>[\s\S]*?(?:<\/(?:think|thinking|reasoning|options|summary)>|$)/gi,' ')
        .replace(/\[[^\]\n]*\]/g,' ').replace(/[*_~`]/g,'').replace(/[ \t]+/g,' ');
    for(const piece of text.split(/(?<=[.!?;…])|\n/)){
        const line=piece.trim();
        if(!line||skip.test(line)||line.includes('?')||/^[—–«“"„]/.test(line))continue;
        const hit=action.exec(line);
        if(!hit||/^\s*[»”"]?\s+за\s/iu.test(line.slice(hit.index+hit[0].length)))continue;
        const before=line.slice(0,hit.index);
        if(/[«"“„:]/.test(before)||/(?:как|что|чтобы|почему|когда|где)\s*$/i.test(before))continue;
        if(/(?:[,—–]\s*)?(?:сказал|ответил|добавил|сообщил|прошепта|вспомнил|подумал|спросил)/i.test(line.slice(hit.index+hit[0].length)))continue;
        return true;
    }
    return false;
}
// Никакая команда модели сама не создаёт повторный приём. Если он подтверждён,
// один локальный проход после применения карточек запустит ровно один цикл.
export function guardAutomaticFx(st,cmd,grim,matchName,source){
    if(!cmd||typeof cmd!=='object')return null;
    const name=String(cmd.effect||cmd.name||'').trim(),target=String(cmd.target||'').trim();
    const effects=(st.fx||[]).filter(Boolean);
    const byId=cmd.id&&effects.find(f=>f.id===cmd.id);
    const hits=effects.filter(f=>((cmd.grimId&&f.grimId===cmd.grimId)||matchName(f.name,name))&&(!target||sameEntityName(f.target,target)));
    const fx=byId||hits[0],g=fx?grim(fx):grim({name,grimId:cmd.grimId});
    if(!isAmbrosia(cmd,g)&&!isAmbrosia(fx)&&!hits.some(f=>isAmbrosia(f,grim(f))))return cmd;
    const action=lower(cmd.action||cmd.act||'apply');
    if(!fx){
        if(byId||action==='apply'&&effects.some(f=>isAmbrosia(f,grim(f))&&targetWord(f.target)===targetWord(target)))return null;
        if(action!=='apply'||!target||!source.allowNew)return null;
        return {action:'apply',effect:name||g?.name,grimId:g?.id,target,triggerNow:false};
    }
    if(fx.active===false||(!byId&&(!target||hits.length!==1))||target&&!sameEntityName(fx.target,target))return null;
    if(action==='phase0_done'&&fx.inPhase0&&source.narrative&&
        /(?:перв(?:ая|ичная) реакция|фаза\s*(?:0|ноль)|нулевая фаза)\s+(?:прошла|завершилась|закончилась|миновала)/iu.test(lower(source.narrative))&&
        lower(source.narrative).includes(targetWord(fx.target))&&amb.test(source.narrative)){
        return {action,id:fx.id,effect:fx.name,target:fx.target};
    }
    if((action==='remove'||action==='delete')&&source.allowRemove)return {action:'remove',id:fx.id,effect:fx.name,target:fx.target};
    return null;
}

