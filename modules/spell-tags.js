import {identifyEffect} from './record-effects.js';
// Извлекаем только фактически записанный эффект из ответа учёта.
// Текст игрока, предполагаемые цели и пересказы не создают активных чар.
const lex=/^(?:заклинани[еяй]|чары|волшба|spell)$/i;
const blank=v=>String(v??'').trim();
const clean=v=>blank(v).replace(/[\[\]]/g,'').replace(/\s+/g,' ').replace(/^[«“"']|[»”"']$/g,'').trim();
const key=v=>clean(v).toLowerCase().replaceAll('ё','е');
const blocked=/(?:^|[^а-яё])(?:не|без|прежде|раньше|когда-то|вчера|бывш[а-яё]*|прошл[а-яё]*|сня[лт][а-яё]*|утра[тч][а-яё]*|рассе[яий][а-яё]*|отмен[а-яё]*|собира[а-яё]*|возможно|хочет|планирует|попыта[а-яё]*|рассказ[а-яё]*|науч[а-яё]*|изуч[а-яё]*|предлож[а-яё]*|проч[её]л[а-яё]*|помнит|упом[а-яё]*|обсужд[а-яё]*|книга|свиток|формула|описание|рецепт)(?![а-яё])/i;
const clue=/(?:^|[^а-яё])(?:налож[её]н[а-яё]*|зачарован[а-яё]*|действу[а-яё]*|вплет[а-яё]*|закрепл[а-яё]*|нанес[её]н[а-яё]*|актив[а-яё]*|под|встро[её]н[а-яё]*)(?![а-яё])/i;
const magicField=/чары|зачарован|заклинан|активные эффекты|магические эффекты|печати и руны/i;
const skipField=/истор|хроник|знани|информир|воспомин|цели|план[ыа]|намерен|дневник|слух|цитат|содержим|инвентар|изучен|известн/i;
const spell=/((?:^|[^\p{L}])(?:заклинани(?:ем|е|я|ю|и)|чары|чарами))\s*[:«“"']?\s*([^»”"'()\[\]\n;:,.—–]{2,68}?)\s*[»”"']?\s*(?:\(([^()\n\[\]]{4,650})\)|(?:—|–|:|\s-\s)\s*([^\n;\[\]]{4,650})(?=;|$))/giu;
const isSpell=r=>lex.test(blank(r?.sub||r?.type))||r?.aspect==='ether'&&!r?.sub;
const find=(list,title)=>list.find(x=>isSpell(x)&&key(x.name)===key(title));
const row=(name,full)=>({name,aspect:'ether',sub:'Чары',short:full.split('||')[0].trim().slice(0,155),full:full.includes('||')?full.split('||').slice(1).join('||').trim():full});
export function spellTag(name,short,full){
    const small=clean(short||full||name),long=clean(full||short||name);
    return '[ЧАРЫ: '+clean(name)+' — '+small+' || '+long+']';
}
export function normalizeSpellText(value,field,catalog=[],added=[]){
    if(typeof value!=='string'||skipField.test(field))return value;
    const tagged=(rawName,rawDetail)=>{
        const name=clean(rawName),detail=clean(rawDetail);
        const known=find(catalog,name)||find(added,name);
        if(!name||name.length>70||!known&&detail.length<4)return null;
        const entry=known||row(name,detail);
        if(!known)added.push(entry);
        return spellTag(entry.name,entry.short||detail,entry.full||detail);
    };
    return value.split(/(\[[^\[\]\n]*\])/).map((part,i)=>{
        if(i%2){
            const m=/^\[(?:ЗАКЛИНАНИЕ|ЧАРЫ|SPELL)\s*:\s*([^|\]—–]+?)(?:\s*(?:[—–]|\|\|)\s*(.+?))?\]$/i.exec(part);
            if(!m)return part;
            if(part.startsWith('[ЧАРЫ:')&&part.includes('||')){
                if(m[2]&&!find(catalog,m[1])&&!find(added,m[1]))added.push(row(clean(m[1]),clean(m[2])));
                return part;
            }
            return tagged(m[1],m[2])||part;
        }
        if(!/заклинани|чары|чарами/i.test(part))return part;
        const ended=/^(?:не(?:\s|т)|нет|снят|заверш[её]н|рассеян|погас|переста|ист[её]к|спал[оаи]|отмен[её]н|был[оаи]?\s|из\s|отсутств|планиру|можно|ещ[её] не)/i;
        const prefixOk=(offset,lead)=>{
            const prefix=part.slice(0,offset+(/^[^\p{L}]/u.test(lead)?1:0)).split(/[.!?;\n]/).at(-1).trim();
            return !blocked.test(prefix)&&(!prefix||clue.test(prefix));
        };
        const unnamed=/((?:^|[^\p{L}])(?:заклинание|чары))\s*(?:,\s*котор(?:ое|ые)\s+|:\s*)([^\[\]\n;]{5,600})(?=;|$)/giu;
        const free=part.replace(unnamed,(whole,lead,desc,offset)=>{
            if(!prefixOk(offset,lead)||ended.test(desc.trim())||/^\s*[«"“']|[—–]|(?:^|\s)-\s/.test(desc))return whole;
            if(offset===0&&!magicField.test(field)&&!/, *котор/i.test(whole))return whole;
            const full=desc.trim(),known=[...added,...catalog].find(x=>isSpell(x)&&[x.short,x.full].some(t=>key(t)===key(full)));
            const words=full.split(/[\s,.!?]+/).filter(Boolean).slice(0,5).join(' ').slice(0,60);
            const title=known?.name||words.charAt(0).toUpperCase()+words.slice(1);
            const tag=tagged(title,full);
            return tag?(lead.match(/^[^\p{L}]/u)?.[0]||'')+tag:whole;
        });
        if(free!==part)return normalizeSpellText(free,field,catalog,added);
        return part.replace(spell,(whole,lead,name,inside,detail,offset)=>{
            if(!prefixOk(offset,lead)||ended.test(name.trim())||ended.test(String(inside||detail).trim())&&!/^не\s+(?:пуска|пропуска|да[её]т|позволя|вид|слыш)/i.test(inside||detail)||/^котор/i.test(name.trim()))return whole;
            const tag=tagged(name,inside||detail);
            return tag?(lead.match(/^[^\p{L}]/u)?.[0]||'')+tag:whole;
        });
    }).join('');
}
export function prepareSpells(p,st,catalog){
    const added=Array.isArray(p.grimoire_add)?p.grimoire_add:[];
    for(const it of added){
        if(!it||!isSpell(it))continue;
        it.sub='Чары';it.aspect='ether';
        it.full=it.full||it.description||it.details||it.effect||it.short;
        it.short=it.short||it.summary||clean(it.full).slice(0,155);
    }
    const process=attrs=>{
        for(const [field,v] of Object.entries(attrs||{})){
            if(typeof v==='string')attrs[field]=normalizeSpellText(v,field,catalog,added);
            else if(typeof v?.append==='string')v.append=normalizeSpellText(v.append,field,catalog,added);
        }
    };
    for(const attrs of Object.values(p.set||{}))process(attrs);
    for(const card of p.create||[]){
        if(!identifyEffect({n:card.name,g:card.group||'Предметы',a:card.attributes,tpl:card.template}))process(card.attributes);
    }
    if(added.length)p.grimoire_add=added;
    // Явная пара «носитель + поле» исключает назначение по одному упоминанию имени.
    for(const it of added){
        if(!isSpell(it)||!it.name||!it.full||!it.target||!it.field||it.applied!==true)continue;
        const target=st.ents.filter(e=>key(e.n)===key(it.target));
        if(target.length!==1)continue;
        const e=target[0],field=Object.keys(e.a||{}).find(f=>key(f)===key(it.field));
        if(!field||skipField.test(field)||!magicField.test(field)&&!/(?:установки|внушения|описание и свойства)/i.test(field)&&e.g!=='Локации')continue;
        const patch=p.set?.[e.n];
        const activeField=Object.keys(patch||{}).find(k=>key(k)===key(field))||field;
        const written=patch?.[activeField];
        const present=[e.a[field],...Object.values(patch||{}).map(v=>v?.append??v)].join('\n');
        if((present.match(/\[[^\]\n]*\]/g)||[]).some(x=>key(x).includes(key(it.name))))continue;
        p.set??={};
        if(!Object.hasOwn(p.set,e.n))Object.defineProperty(p.set,e.n,{value:{},writable:true,configurable:true,enumerable:true});
        const tag=spellTag(it.name,it.short,it.full);
        if(written===undefined)p.set[e.n][field]={append:tag};
        else if(typeof written==='string'&&written.trim()&&!blocked.test(written))patch[activeField]=written+'\n'+tag;
        else if(written&&typeof written.append==='string'&&!written.remove&&!blocked.test(written.append))written.append+='\n'+tag;
    }
}

