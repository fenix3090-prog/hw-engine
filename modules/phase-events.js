// Событие текущей сцены отделено от команд учёта и от накопленной истории.
import {escRe,firstWord,sameEntityName} from './utils.js';

const lower=s=>String(s??'').trim().toLowerCase().replace(/ё/g,'е');
const amb=/(?:^|[^\p{L}])(?:амбрози(?:[яиюе]|ей|ею)|ambrosia)(?!\p{L})/iu;
export function isAmbrosia(fx,grim){
    return amb.test(fx?.name)||amb.test(fx?.effect)||amb.test(grim?.name);
}
const nonEventFrame=/(?:^|[^\p{L}])(?:вчера|позавчера|давно|прежде|раньше|когда-то|накануне|прошл\p{L}*|если\s+бы|хотел[аои]?\s+бы|намер\p{L}*|планир\p{L}*|обещ\p{L}*|мечта\p{L}*|вспомн\p{L}*|вспомин\p{L}*|снилось|приснил\p{L}*|воспоминани\p{L}*|представ\p{L}*|предполож\p{L}*|фаза\s*(?:0|ноль)|этап\s*\d|триггер|счетчик|стадий)(?!\p{L})/iu;
const localNegRe=/(?:^|[^\p{L}])(?:не\s+(?:стал[аои]?|будет|хочет|выпил[аои]?|пил[аои]?|проглотил[аои]?|глотал[аои]?|сглотнул[аои]?|глотнул[аои]?|принял[аои]?|получил[аои]?|кончил[аои]?|излил[аои]?|разрядил[аои]?|впитал[аои]?|слизал[аои]?|облизал[аои]?|дал[аои]?|влил[аои]?|попал[аои]?)|отказал(?:ся|ась|ись)|выплюнул[аои]?|сплюнул[аои]?|без\s+(?:дозы|амброз\p{L}*|семен\p{L}*|сперм\p{L}*)|мимо\s+(?:рта|губ|не[её]))(?!\p{L})/iu;
const verb='(?:принял[аои]?|выпил[аои]?|проглотил[аои]?|сглотнул[аои]?|глотнул[аои]?|глота(?:ет|ла|л)|отпил[аои]?|поглотил[аои]?|слизал[аои]?|слизыва(?:ет|ла|л)|облизал[аои]?|облизыва(?:ет|ла|л)|впитал[аои]?|вкусил[аои]?|получил[аои]?(?=\\s+(?:новую\\s+|очередную\\s+|свою\\s+)?(?:дозу|порцию))|сделал[аои]?(?=\\s+(?:глубокий\\s+|большой\\s+|жадный\\s+|очередной\\s+)?глоток)|принимает|выпивает|проглатывает|сглатывает|поглощает|впитывает)';
const deliveryVerb='(?:кончил|кончает|излил(?:ся)?|изливается|разрядил(?:ся)?|разряжается|выплеснул|выпл[её]скивает|наполнил|наполняет|влил|вливает|впрыснул|оросил|дал\\s+(?:ей\\s+|ему\\s+)?(?:выпить|проглотить|сглотнуть|принять))';
const deliveryTarget='(?:в\\s+(?:не[её]|рот|горло|лоно|нутро|тело|киск[уе]|анал|поп[уе]|глубин[уе]|утроб[уе])|ей\\s+(?:в\\s+(?:рот|горло|лоно|нутро|киск[уе]|анал)|на\\s+(?:язык|губы))|ему\\s+в\\s+рот|на\\s+(?:е[её]\\s+)?(?:язык|губы)|внутрь)';
const targetWord = s => lower(firstWord(s||'')).replace(/^[^\p{L}]+|[^\p{L}]+$/gu,'');

function targetPattern(st,fx){
    const who=targetWord(fx?.target);
    if(!who)return null;
    const actors=(st?.ents||[]).filter(e=>e.p||e.g==='Characters'||e.g==='Спутники и творения');
    const fullTarget=lower(fx.target||'').replace(/\s+/g,' ').trim();
    const shared=actors.filter(e=>targetWord(e.n)===who).length>1;
    if(shared)return {exact:new RegExp('(?:^|[^\\p{L}])'+escRe(fullTarget)+'(?![\\p{L}\\d])','iu'),shared:true,who:fullTarget};
    const stem=who.length>=5?who.replace(/[аяеуыоиью]$/,''):who;
    const pat=stem.length>=4?escRe(stem)+'[а-яё]{0,3}':escRe(who);
    return {exact:new RegExp('(?:^|[^\\p{L}])'+pat+'(?![\\p{L}])','iu'),shared:false,who};
}

function substratePattern(grim,userText=''){
    const choices=['амбрози(?:[яиюе]|ей|ею)','ambrosia'];
    const triggerBlob=lower([grim?.mech?.trigger,grim?.mech?.rules,grim?.full,grim?.short,userText].filter(Boolean).join(' '));
    const hasFluid=/(?:семя|семен|сперм|эякуляц|разрядк|кончи|жидкост|внутрь|глот|оральн|вагинальн|эликсир|нектар)/i.test(triggerBlob);
    if(hasFluid||/амбрози/i.test(lower(grim?.name||''))){
        choices.push('сем(?:я|ени|енем)','сперм[ауыеой]{1,2}','(?:горяч\\p{L}*|густ\\p{L}*|т[её]пл\\p{L}*|вязк\\p{L}*|сладк\\p{L}*|прян\\p{L}*)\\s+(?:жидкост\\p{L}*|нектар\\p{L}*|эликсир\\p{L}*|поток\\p{L}*|стру[яюей]\\p{L}*)');
    }
    if(/нектар/i.test(triggerBlob))choices.push('нектар\\p{L}*');
    if(/эликсир/i.test(triggerBlob))choices.push('эликсир\\p{L}*');
    return '(?:'+choices.join('|')+')(?!\\p{L})';
}

function cleanProse(raw){
    return lower(raw)
        .replace(/<(?:think|thinking|reasoning|options|summary)\b[^>]*>[\s\S]*?(?:<\/(?:think|thinking|reasoning|options|summary)>|$)/gi,' ')
        .replace(/\[[^\]\n]*\]/g,' ')
        .replace(/[*_~`]/g,'')
        .replace(/[ \t]+/g,' ');
}

function hasLocalNegation(line,idx,len){
    const win=line.slice(Math.max(0,idx-45),Math.min(line.length,idx+len+35));
    return localNegRe.test(win);
}

export function userRequestsAmbrosiaIntake(st,fx,grim,userText=''){
    if(fx?.active===false||fx?.manualTrigger||!isAmbrosia(fx,grim))return false;
    const text=cleanProse(userText);
    if(!text||text.includes('?'))return false;
    const tp=targetPattern(st,fx);
    if(!tp)return false;
    const here=Array.isArray(st?.here)?st.here:[];
    const onlyNpc=!tp.shared&&here.length===1&&(sameEntityName(here[0],fx.target)||targetWord(here[0])===targetWord(fx.target));
    const mentionsTarget=tp.exact.test(text)||(onlyNpc&&/(?:^|[^\p{L}])(?:ей|е[её]|в\s+не[её]|она|ему|его|в\s+него|он)(?!\p{L})/iu.test(text));
    if(!mentionsTarget)return false;
    const obj=substratePattern(grim,userText);
    const directRe=new RegExp('(?:'+verb+'[^.!?;\\n]{0,55}'+obj+'|(?:дам|даю|пою|напою|вливаю|влью|кормлю|подмеш|добав|капаю|капну)[^.!?;\\n]{0,55}(?:амбрози(?:[яиюе]|ей|ею)|ambrosia|доз[ауы]\\s+(?:амброз|семен|сперм))|(?:кончаю|кончу|изливаюсь|изольюсь|разряжаюсь|разряжусь|выплеск)[^.!?;\\n]{0,45}'+deliveryTarget+')','iu');
    const m=directRe.exec(text);
    if(!m)return false;
    return !hasLocalNegation(text,m.index,m[0].length);
}

export function intakeInScene(st,fx,grim,narrative,userText=''){
    if(fx?.active===false||fx?.manualTrigger||!isAmbrosia(fx,grim))return false;
    const tp=targetPattern(st,fx);
    if(!tp)return false;
    const text=cleanProse(narrative);
    if(!text)return false;

    const here=Array.isArray(st?.here)?st.here:[];
    const onlyNpc=!tp.shared&&here.length===1&&(sameEntityName(here[0],fx.target)||targetWord(here[0])===targetWord(fx.target));
    const obj=substratePattern(grim,userText);
    const consumeRe=new RegExp('(?:^|[^\\p{L}])'+verb+'[^.!?;\\n]{0,65}'+obj,'iu');
    const passiveConsumeRe=new RegExp('(?:^|[^\\p{L}])'+obj+'[^.!?;\\n]{0,55}(?:попал[аои]?\\s+(?:внутрь|в\\s+рот|в\\s+горло|на\\s+язык|ей\\s+в|в\\s+не[её])|потекл[аои]?\\s+(?:по\\s+горл|внутрь)|проглочен[ао]?|выпит[ао]?|впитан[ао]?|наполнил[ао]?\\s+(?:е[её]|рот|горло|лоно|нутро))','iu');
    const deliveryRe=new RegExp('(?:^|[^\\p{L}])'+deliveryVerb+'[^.!?;\\n]{0,45}'+deliveryTarget,'iu');
    const userAskedIntake=userRequestsAmbrosiaIntake(st,fx,grim,userText);
    const simpleSwallowRe=/(?:^|[^\p{L}])(?:проглотил[аои]?|сглотнул[аои]?|глотнул[аои]?|выпил[аои]?|допил[аои]?|слизал[аои]?|впитал[аои]?|принял[аои]?\s+(?:внутрь|в\s+себя|дозу|порцию))(?!\p{L})/iu;
    const pronounRe=/(?:^|[^\p{L}])(?:она|е[её]|ей|не[её]|он|его|ему|него)(?!\p{L})/iu;
    const speechReportRe=/(?:[,—–]\s*)?(?:сказал|ответил|добавил|сообщил|прошепта|вспомнил|подумал|спросил)/i;

    const sentences=text.split(/(?<=[.!?;…])|\n/).map(s=>s.trim()).filter(Boolean);
    let recentTargetAt=-99;

    for(let i=0;i<sentences.length;i++){
        const line=sentences[i];
        const hasTarget=tp.exact.test(line);
        if(hasTarget)recentTargetAt=i;
        if(nonEventFrame.test(line)||line.includes('?')||/^[—–«“"„]/.test(line))continue;

        const targetInContext=hasTarget||(!tp.shared&&(onlyNpc||(i-recentTargetAt<=2&&pronounRe.test(line))));
        if(!targetInContext)continue;

        // 1. Прямое употребление (выпила/проглотила/сглотнула/слизала/приняла амброзию/семя/сперму)
        const m1=consumeRe.exec(line);
        if(m1&&!hasLocalNegation(line,m1.index,m1[0].length)){
            const after=line.slice(m1.index+m1[0].length);
            const before=line.slice(0,m1.index);
            if(!/^\s*[»”"]?\s+за\s/iu.test(after)&&!/[«"“„]/.test(before)&&!speechReportRe.test(after.slice(0,35))){
                if(hasTarget||!tp.shared)return true;
            }
        }

        // 2. Пассивная формулировка («семя попало внутрь / потекло по горлу / наполнило её»)
        const m2=passiveConsumeRe.exec(line);
        if(m2&&!hasLocalNegation(line,m2.index,m2[0].length)){
            if(hasTarget||!tp.shared)return true;
        }

        // 3. Прямая передача дозы / семяизвержение внутрь или в рот («кончил ей в рот / излился внутрь / наполнил её»)
        const m3=deliveryRe.exec(line);
        if(m3&&!hasLocalNegation(line,m3.index,m3[0].length)){
            const nearFluid=/(?:семя|семен|сперм|амброз|доз[ауы]|горяч|густ|внутрь|рот|горло|лоно|нутро|язык|киск|анал|поп)/i.test(line);
            if(nearFluid&&(hasTarget||!tp.shared))return true;
        }

        // 4. Игрок в своём ходе прямо дал дозу амброзии/семени цели, а рассказчик подтвердил проглатывание/приём
        if(userAskedIntake){
            const m4=simpleSwallowRe.exec(line);
            if(m4&&!hasLocalNegation(line,m4.index,m4[0].length)&&!/(?:ча[йюя]|вод[уы]|вин[ао]|эл[ья]|хлеб|суп|похл[её]бк|кофе|пив[ао]|молок[ао])/i.test(line)){
                if(hasTarget||!tp.shared)return true;
            }
        }
    }
    return false;
}

// Защищает от ложных срабатываний Амброзии на обычную еду/встречу, но пропускает подтверждённый приём в сцене.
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
        const confirmed=intakeInScene(st,{name:name||g?.name,target,active:true},g,source.narrative,source.userText);
        return {action:'apply',effect:name||g?.name,grimId:g?.id,target,triggerNow:!!confirmed};
    }
    if(fx.active===false||(!byId&&(!target||hits.length!==1))||target&&!sameEntityName(fx.target,target))return null;
    if(['trigger','reset','restart','dose','intake','refresh','retrigger','phase0','start_phase0'].includes(action)){
        if(intakeInScene(st,fx,g,source.narrative,source.userText)){
            return {action:'trigger',id:fx.id,effect:fx.name,target:fx.target};
        }
        return null;
    }
    if(action==='phase0_done'&&fx.inPhase0&&source.narrative&&
        /(?:перв(?:ая|ичная) реакция|фаза\s*(?:0|ноль)|нулевая фаза)\s+(?:прошла|завершилась|закончилась|миновала)/iu.test(lower(source.narrative))&&
        lower(source.narrative).includes(targetWord(fx.target))&&amb.test(source.narrative)){
        return {action,id:fx.id,effect:fx.name,target:fx.target};
    }
    if((action==='remove'||action==='delete')&&source.allowRemove)return {action:'remove',id:fx.id,effect:fx.name,target:fx.target};
    return null;
}
