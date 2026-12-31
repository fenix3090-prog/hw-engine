// Событие текущей сцены отделено от команд учёта и от накопленной истории.
import {escRe,firstWord,sameEntityName} from './utils.js';

const lower=s=>String(s??'').trim().toLowerCase().replace(/ё/g,'е');
const doseTrigger=/(?:при[её]м\p{L}* (?:доз|порци|препарат|настой|сыворотк)|доз[ауые]|проглот|попадани\p{L}* внутрь|выпи(?:ть|л)|глоток)/iu;
export function isDoseEffect(fx,grim){
    return [fx,grim].some(v=>v?.triggerKind==='intake'||v?.mech?.triggerKind==='intake'||
        [v?.trigger,v?.mech?.trigger,v?.mech?.triggerText].some(t=>typeof t==='string'&&doseTrigger.test(t)));
}
const namesEffect=(value,name)=>!!lower(name)&&lower(value).includes(lower(name));
const nonEventFrame=/(?:^|[^\p{L}])(?:вчера|позавчера|давно|прежде|раньше|когда-то|накануне|прошл\p{L}*|если\s+бы|хотел[аои]?\s+бы|намер\p{L}*|планир\p{L}*|обещ\p{L}*|мечта\p{L}*|вспомн\p{L}*|вспомин\p{L}*|снилось|приснил\p{L}*|воспоминани\p{L}*|представ\p{L}*|предполож\p{L}*|фаза\s*(?:0|ноль)|этап\s*\d|триггер|счетчик|стадий)(?!\p{L})/iu;
const localNegRe=/(?:^|[^\p{L}])(?:не\s+(?:стал[аои]?|будет|хочет|выпил[аои]?|пил[аои]?|проглотил[аои]?|глотал[аои]?|сглотнул[аои]?|глотнул[аои]?|принял[аои]?|получил[аои]?|кончил[аои]?|излил[аои]?|разрядил[аои]?|впитал[аои]?|слизал[аои]?|облизал[аои]?|дал[аои]?|влил[аои]?|залил[аои]?|попал[аои]?)|отказал(?:ся|ась|ись)|выплюнул[аои]?|сплюнул[аои]?|без\s+(?:дозы|семен\p{L}*|сперм\p{L}*)|мимо\s+(?:рта|губ|не[её]))(?!\p{L})/iu;
const verb='(?:принял[аои]?|выпил[аои]?|проглотил[аои]?|сглотнул[аои]?|глотнул[аои]?|глота(?:ет|ла|л)|отпил[аои]?|поглотил[аои]?|слизал[аои]?|слизыва(?:ет|ла|л)|облизал[аои]?|облизыва(?:ет|ла|л)|подлизыва(?:ет|ла|л)|впитал[аои]?|вкусил[аои]?|собрал[аои]?(?=\\s+(?:все\\s+|каждую\\s+)?капл)|получил[аои]?(?=\\s+(?:новую\\s+|очередную\\s+|свою\\s+)?(?:дозу|порцию))|сделал[аои]?(?=\\s+(?:глубокий\\s+|большой\\s+|жадный\\s+|очередной\\s+)?глоток)|принимает|выпивает|проглатывает|сглатывает|поглощает|впитывает)';
const deliveryVerb='(?:кончил|кончает|кончить|кончу|кончаю|излил(?:ся)?|изливается|излить|изольюсь|разрядил(?:ся)?|разряжается|разрядиться|разряжусь|выплеснул|выплескивает|выплеснуть|наполнил|наполняет|наполнить|наполню|залил|заливал|заливает|залить|залью|вкачал|вкачать|влил|вливает|влить|влью|впрыснул|впрыснуть|оросил|обкончал|обкончать|брызнул|выстрелил|хлынул[аои]?|дал\\s+(?:ей\\s+|ему\\s+)?(?:выпить|проглотить|сглотнуть|принять))';
const deliveryTarget='(?:в\\s+(?:не[её]|рот|горло|лоно|нутро|тело|киск[уе]|пизд[уе]|анал|поп[уе]|жоп[уе]|глубин[уе]|утроб[уе]|живот)|ей\\s+(?:в\\s+(?:рот|горло|лоно|нутро|киск[уе]|пизд[уе]|анал|жоп[уе])|на\\s+(?:язык|губы|кожу|лицо|грудь|живот))|ему\\s+в\\s+рот|на\\s+(?:е[её]\\s+)?(?:язык|губы|кожу|лицо|грудь|живот|бедр[ао])|внутрь)';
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

function otherPresentPatterns(st,fx){
    const here=Array.isArray(st?.here)?st.here:[];
    const tWho=targetWord(fx?.target);
    const out=[];
    for(const h of here){
        if(sameEntityName(h,fx?.target)||targetWord(h)===tWho)continue;
        const w=targetWord(h);
        if(!w)continue;
        const stem=w.length>=5?w.replace(/[аяеуыоиью]$/,''):w;
        const pat=stem.length>=4?escRe(stem)+'[а-яё]{0,3}':escRe(w);
        out.push(new RegExp('(?:^|[^\\p{L}])'+pat+'(?![\\p{L}])','iu'));
    }
    return out;
}

function isSoleDoseEffectInHere(st,fx){
    const here=Array.isArray(st?.here)?st.here:[];
    if(!here.length)return false;
    const targetHere=here.some(h=>sameEntityName(h,fx?.target)||targetWord(h)===targetWord(fx?.target));
    if(!targetHere)return false;
    const activeDoses=(st?.fx||[]).filter(x=>x&&x.active!==false&&isDoseEffect(x));
    const ambInHere=activeDoses.filter(x=>here.some(h=>sameEntityName(h,x.target)||targetWord(h)===targetWord(x.target)));
    return ambInHere.length===1&&sameEntityName(ambInHere[0].target,fx.target);
}

function substratePattern(grim,userText=''){
    const choices=['доз[ауы]','порци[яию]'];
    if(grim?.name)choices.push(escRe(lower(grim.name)));
    const triggerBlob=lower([grim?.mech?.trigger,grim?.mech?.rules,grim?.full,grim?.short,userText].filter(Boolean).join(' '));
    const hasFluid=/(?:семя|семен|сперм|эякуляц|разрядк|кончи|жидкост|внутрь|глот|оральн|вагинальн|эликсир|нектар|контакт)/i.test(triggerBlob);
    if(hasFluid){
        choices.push('сем(?:я|ени|енем)','сперм[ауыеой]{1,2}','(?:горяч\\p{L}*|густ\\p{L}*|т[её]пл\\p{L}*|вязк\\p{L}*|сладк\\p{L}*|прян\\p{L}*|бел\\p{L}*)\\s+(?:жидкост\\p{L}*|нектар\\p{L}*|эликсир\\p{L}*|поток\\p{L}*|стру[яюей]\\p{L}*|капл\\p{L}*)');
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

// Извлекает авторское описание действия даже из репликовых строк вида:
// «— Господи… сколько в тебе… — она сглотнула, и горло дёрнулось.»
function extractNarrationLine(line){
    let s=String(line||'').trim();
    if(!s)return '';
    s=s.replace(/[«"“„][^»"”\n]{1,260}[»"”]/g,' ');
    if(/^[—–-]\s*/.test(s)){
        const parts=s.split(/\s+[—–]\s+/);
        if(parts.length>=2){
            const authorParts=[];
            for(let k=1;k<parts.length;k++){
                const seg=parts[k].trim();
                if(!seg)continue;
                if(k%2===1)authorParts.push(seg);
            }
            s=authorParts.join(' ');
        }else{
            const tail=s.replace(/^[—–-]\s*/,'').trim();
            if(/^(?:она|он|его|е[её]|ей|горло|тело|живот|губы|язык|[а-яё]+\s+(?:сглотнул|проглотил|выпил|слизал|облизал|впитал|вздрогнул|задохнул|принял))/i.test(tail))s=tail;
            else return '';
        }
    }
    return s.replace(/\s+/g,' ').trim();
}

function hasLocalNegation(line,idx,len){
    const win=line.slice(Math.max(0,idx-45),Math.min(line.length,idx+len+35));
    return localNegRe.test(win);
}

export function userRequestsDoseEffectIntake(st,fx,grim,userText=''){
    if(fx?.active===false||fx?.manualTrigger||!isDoseEffect(fx,grim))return false;
    const text=cleanProse(userText);
    if(!text||text.includes('?'))return false;
    const tp=targetPattern(st,fx);
    if(!tp)return false;
    const here=Array.isArray(st?.here)?st.here:[];
    const onlyNpc=!tp.shared&&here.length===1&&(sameEntityName(here[0],fx.target)||targetWord(here[0])===targetWord(fx.target));
    const soleDose=!tp.shared&&isSoleDoseEffectInHere(st,fx);
    const others=otherPresentPatterns(st,fx);
    const mentionsOther=others.some(re=>re.test(text));
    const mentionsTarget=tp.exact.test(text)||((onlyNpc||soleDose)&&!mentionsOther&&/(?:^|[^\p{L}])(?:ей|е[её]|в\s+не[её]|она|ему|его|в\s+него|он|внутрь|живот)(?!\p{L})/iu.test(text));
    if(!mentionsTarget)return false;
    const obj=substratePattern(grim,userText);
    const directRe=new RegExp('(?:'+verb+'[^.!?;\\n]{0,55}'+obj+'|(?:дам|дать|даю|пою|напою|напоить|вливаю|влить|добавляю|подмешиваю)[^.!?;\\n]{0,55}'+obj+'|'+deliveryVerb+'[^.!?;\\n]{0,45}'+deliveryTarget+')','iu');
    const m=directRe.exec(text);
    if(!m)return false;
    return !hasLocalNegation(text,m.index,m[0].length);
}

export function intakeInScene(st,fx,grim,narrative,userText=''){
    if(fx?.active===false||fx?.manualTrigger||!isDoseEffect(fx,grim))return false;
    const tp=targetPattern(st,fx);
    if(!tp)return false;
    const text=cleanProse(narrative);
    if(!text)return false;

    const here=Array.isArray(st?.here)?st.here:[];
    const onlyNpc=!tp.shared&&here.length===1&&(sameEntityName(here[0],fx.target)||targetWord(here[0])===targetWord(fx.target));
    const soleDose=!tp.shared&&isSoleDoseEffectInHere(st,fx);
    const others=otherPresentPatterns(st,fx);
    const obj=substratePattern(grim,userText);
    const triggerText=lower([grim?.mech?.trigger,grim?.mech?.phase0s?.[0]?.cond].filter(Boolean).join(' '));
    const anyContactTrigger=/контакт\s+с\s+семен|попадани\w*\s+на\s+кожу|поверхност\w*\s+рядом|капли\s+в\s+зоне/i.test(triggerText);

    const consumeRe=new RegExp('(?:^|[^\\p{L}])'+verb+'[^.!?;\\n]{0,65}'+obj,'iu');
    const passiveConsumeRe=new RegExp('(?:^|[^\\p{L}])'+obj+'[^.!?;\\n]{0,65}(?:попал[аои]?\\s+(?:внутрь|в\\s+рот|в\\s+горло|на\\s+язык|на\\s+кожу|на\\s+губы|ей\\s+в|в\\s+не[её])|потекл[аои]?\\s+(?:по\\s+горл|внутрь|по\\s+коже|по\\s+бедр|по\\s+груд)|хлынул[аои]?|проглочен[ао]?|выпит[ао]?|впитан[ао]?|наполнил[ао]?\\s+(?:е[её]|рот|горло|лоно|нутро|живот)|залил[ао]?\\s+(?:е[её]|внутрь|живот|лоно))','iu');
    const deliveryRe=new RegExp('(?:^|[^\\p{L}])'+deliveryVerb+'[^.!?;\\n]{0,55}'+deliveryTarget,'iu');
    const userAskedIntake=userRequestsDoseEffectIntake(st,fx,grim,userText);
    const simpleSwallowRe=/(?:^|[^\p{L}])(?:проглотил[аои]?|сглотнул[аои]?|глотнул[аои]?|глота(?:ет|ла|л)|выпил[аои]?|допил[аои]?|слизал[аои]?|слизыва(?:ет|ла|л)|облизал[аои]?|впитал[аои]?|принял[аои]?\s+(?:внутрь|в\s+себя|дозу|порцию)|горло\s+д[её]рнул|надул(?:ся|ась|ось)\s+живот|живот\s+(?:надул|округлил|припух|наполнил)|хлынул[аои]?\s+(?:внутрь|в\s+не[её]|в\s+горло|в\s+рот)|заполнил[аои]?\s+(?:е[её]|внутрь|живот|лоно))(?!\p{L})/iu;
    const contactRe=anyContactTrigger?new RegExp('(?:^|[^\\p{L}])'+obj+'[^.!?;\\n]{0,55}(?:на\\s+(?:кожу|губ|язык|лиц|груд|живот|бедр|руках|пальц|полу|простын)|брызнул|капнул|стекал|потекл)','iu'):null;
    const pronounRe=/(?:^|[^\p{L}])(?:она|е[её]|ей|не[её]|он|его|ему|него|горло|живот|губы|язык)(?!\p{L})/iu;
    const speechReportRe=/(?:[,—–]\s*)?(?:сказал|ответил|добавил|сообщил|прошепта|вспомнил|подумал|спросил)/i;

    const rawSentences=text.split(/(?<=[.!?;…])|\n/).map(s=>s.trim()).filter(Boolean);
    let recentTargetAt=-99;
    let recentOtherAt=-99;

    for(let i=0;i<rawSentences.length;i++){
        const rawLine=rawSentences[i];
        const hasTargetRaw=tp.exact.test(rawLine);
        const hasOtherRaw=others.some(re=>re.test(rawLine));
        if(hasTargetRaw)recentTargetAt=i;
        if(hasOtherRaw&&!hasTargetRaw)recentOtherAt=i;

        const line=extractNarrationLine(rawLine);
        if(!line||nonEventFrame.test(line)||line.includes('?'))continue;

        const hasTarget=tp.exact.test(line)||hasTargetRaw;
        const hasOtherOnly=others.some(re=>re.test(line))&&!hasTarget;
        if(hasOtherOnly)continue;

        const targetCloserThanOther=recentTargetAt>=0&&(i-recentTargetAt<=6)&&recentTargetAt>=recentOtherAt;
        const targetInContext=hasTarget||(!tp.shared&&(onlyNpc||targetCloserThanOther||(soleDose&&pronounRe.test(line)&&recentOtherAt<i-1)));
        if(!targetInContext)continue;

        const m1=consumeRe.exec(line);
        if(m1&&!hasLocalNegation(line,m1.index,m1[0].length)){
            const after=line.slice(m1.index+m1[0].length);
            if(!/^\s*[»”"]?\s+за\s/iu.test(after)&&!speechReportRe.test(after.slice(0,35))){
                if(hasTarget||!tp.shared)return true;
            }
        }

        const m2=passiveConsumeRe.exec(line);
        if(m2&&!hasLocalNegation(line,m2.index,m2[0].length)){
            if(hasTarget||!tp.shared)return true;
        }

        const m3=deliveryRe.exec(line);
        if(m3&&!hasLocalNegation(line,m3.index,m3[0].length)){
            const nearFluid=/(?:семя|семен|сперм|доз[ауы]|горяч|густ|внутрь|рот|горло|лоно|нутро|язык|киск|пизд|анал|поп|жоп|живот)/i.test(line);
            if(nearFluid&&(hasTarget||!tp.shared))return true;
        }

        if(contactRe){
            const mC=contactRe.exec(line);
            if(mC&&!hasLocalNegation(line,mC.index,mC[0].length)){
                if(hasTarget||!tp.shared)return true;
            }
        }

        if(userAskedIntake){
            const m4=simpleSwallowRe.exec(line);
            if(m4&&!hasLocalNegation(line,m4.index,m4[0].length)&&!/(?:ча[йюя]|вод[уы]|вин[ао]|эл[ья]|хлеб|суп|похл[её]бк|кофе|пив[ао]|молок[ао]|слюн[уы])/i.test(line)){
                if(hasTarget||!tp.shared)return true;
            }
        }
    }
    return false;
}

export function guardAutomaticFx(st,cmd,grim,matchName,source){
    if(!cmd||typeof cmd!=='object')return null;
    const name=String(cmd.effect||cmd.name||'').trim(),target=String(cmd.target||'').trim();
    const effects=(st.fx||[]).filter(Boolean);
    const byId=cmd.id&&effects.find(f=>f.id===cmd.id);
    const hits=effects.filter(f=>((cmd.grimId&&f.grimId===cmd.grimId)||matchName(f.name,name))&&(!target||sameEntityName(f.target,target)));
    const fx=byId||hits[0],g=fx?grim(fx):grim({name,grimId:cmd.grimId});
    if(!isDoseEffect(cmd,g)&&!isDoseEffect(fx)&&!hits.some(f=>isDoseEffect(f,grim(f))))return cmd;
    const action=lower(cmd.action||cmd.act||'apply');
    if(!fx){
        if(byId||action==='apply'&&effects.some(f=>isDoseEffect(f,grim(f))&&targetWord(f.target)===targetWord(target)))return null;
        if(action!=='apply'||!target||!namesEffect(source.userText,name||g?.name))return null;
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
        lower(source.narrative).includes(targetWord(fx.target))&&namesEffect(source.narrative,fx.name)){
        return {action,id:fx.id,effect:fx.name,target:fx.target};
    }
    if((action==='remove'||action==='delete')&&source.allowRemove&&namesEffect(source.userText,fx.name))return {action:'remove',id:fx.id,effect:fx.name,target:fx.target};
    return null;
}
