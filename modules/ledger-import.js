import {labelled} from './legacy-parts.js';
// Импорт только явно подписанных фактов. Снимки предыдущих ходов и e.a не трогаем.
import {hashArchiveText} from './archive-v3.js';
import {extraField,fieldOK,items,pets} from './entity-profiles.js';
import {developed,adult,person,validate,identity,findRow,saveRow,summaryLine,eq,sheet,personal} from './person-ledger.js';
const clean=x=>String(x??'').trim().replace(/[.;]+$/,'').trim();
const tag=x=>hashArchiveText(JSON.stringify(x));
const nil=/^(?:нет|нет данных|неизвестно|отсутству[ею]т|не указано|—|-)$/i;
const uncertain=/(?:\?|возможно|наверно|вероятно|подозр|якобы|может быть|предполож|неясно|планирует|в прошлом|раньше|когда-то|вчера|завтра|по слухам|примерно|около |если |не подтвержд)/i;
const fields=/^(?:Ранг(?:, талант и навыки|, способности и свойства)?|[Пп]уть|тип силы|[Шш]кола|[Тт]алант|Таланты и способности|Способности|Навыки|Освоенные навыки|Интимная физиология|Игрушки|Интимные предметы|Сексуальный опыт|Беременность|Цикл|Лактация|Фертильность|Сексуальное отношение|Ориентация и фетиши|Био-свойства|Изменения организма)$/i;
const isBioField=k=>/интим|игруш|сексуал|беремен|цикл|лактац|фертильн|ориентац|био-свойств|изменения организма/i.test(k);
function chunks(v){
    const out=[];
    let depth=0,start=0;
    for(let i=0;i<v.length;i++){
        const c=v[i];
        if('(['.includes(c))depth++;
        if(')]'.includes(c))depth--;
        if(depth<0)return [];
        if(!depth&&',;\n'.includes(c)){out.push(v.slice(start,i));start=i+1;}
    }
    if(depth)return [];
    return [...out,v.slice(start)].map(clean).filter(Boolean);
}
// Номера пунктов внутри описания (например, «уровни 1–10») не являются
// соседними способностями. Читаем каждое пояснение до парной скобки.
function aspects(text,add,review){
    const header=/^([1-9]\d?|семь)\s+аспект(?:а|ов)?(?:\s+[\p{L}-]+)?\s*[:—-]\s*/iu.exec(text);
    if(!header){review('Проверь заголовок списка Аспектов');return;}
    const count=Number(header[1])||7;
    let rest=text.slice(header[0].length);
    const entries=[],names=new Set();
    for(let i=1;i<=count;i++){
        const m=/^([1-9]\d?)[.)]\s*(?:Аспект\s+)?([А-ЯЁа-яё -]{2,55}?)\s*\(/i.exec(rest);
        if(!m||Number(m[1])!==i||names.has(m[2].trim().toLowerCase()))break;
        let pos=m[0].length,depth=1;
        const start=pos;
        for(;pos<rest.length&&depth;pos++){
            if(rest[pos]==='(')depth++;
            if(rest[pos]===')')depth--;
        }
        if(depth)break;
        const note=rest.slice(start,pos-1).trim();
        if(!note||note.length>500)break;
        const name=m[2].trim();
        names.add(name.toLowerCase());
        entries.push({kind:'ability',name:'Аспект '+name,source:'Аспекты',note});
        rest=rest.slice(pos).replace(/^[\s;.,]+/,'');
    }
    if(entries.length!==count||/^\d+[.)]/.test(rest)){
        review('Проверь нумерацию и описания аспектов. Список сохранён в исходном поле.');
        return;
    }
    for(const entry of entries)add(entry);
    if(rest&&!/^Скопированные\/украденные навыки:\s*нет\.?$/i.test(rest))
        review('Текст после списка аспектов оставлен в исходном поле. Он не добавляется к последней способности.');
}

// Сначала отделяем маскировку, затем различаем числовой ранг пути и статус.
// Числа из пояснений в скобках не являются рангами.
function readRank(part){
    const split=/(?:^|[\s;.,]+)видимый(?:\s+ранг)?[^:|\n]{0,60}:\s*/i.exec(part);
    const actual=clean(split?part.slice(0,split.index):part);
    const visible=split?part.slice(split.index+split[0].length).trim():'';
    const result={};
    if(split){
        const label=visible.split('(')[0].trim();
        const match=/^(?:[^\d/]{1,60}?\s*\/\s*)?(?:ранг\s*[:—-]?\s*)?(\d{1,2}|абсолют|вне рангов)\s*[.;]?$/i.exec(label);
        if(!match)return null;
        result.visible=match[1];
    }
    if(!actual)return split?result:null;
    const value=actual.replace(/^(?:реальный|настоящий)(?:\s+ранг)?\s*:\s*/i,'');
    const invalid=/(?:^|\s)(?:не|был|будет|бывший|до|от)\s+(?:ранг|\d)|\d+\s*[-–—…]\s*\d|\d\s+(?:или|либо)\s+\d/i;
    const flat=value.replace(/\([^()]*\)/g,'');
    if(invalid.test(flat)||/(?:ранг\s*\d+|\d+\s*ранга).+(?:ранг\s*\d+|\d+\s*ранга)/i.test(flat))return null;
    const high=/\s*\/\s*абсолют(?:\s*\(([^()]*)\))?\s*$/i.exec(value);
    const main=clean(high?value.slice(0,high.index):value);
    const ordinal=/^(?:([а-яё][а-яё -]{0,74}?)\s+)?(\d{1,2})\s*(?:[-‐‑–—]?\s*(?:го|ого))?\s+ранга(?:\s*\(([^()]*)\))?$/i.exec(main);
    const m=ordinal||/^(?:(.{1,74}?),\s*)?(?:ранг\s*[:—-]?\s*)?(\d{1,2}|вне рангов|абсолют)(?=$|[.,\s(|/])/i.exec(main);
    if(!m||/\d\s*\/\s*\d/.test(flat)||/ранг\s*\d/i.test(m[1]||''))return null;
    result.real=m[2];
    if(m[1])result.path=m[1].trim();
    if(high&&/^\d+$/.test(m[2])){
        result.standing='Абсолют';
        const mask=visible.match(/\(([^()]*)\)\s*$/)?.[1];
        const shownAs=visible.match(/^([^\d/]{1,60}?)\s*\//)?.[1]?.trim();
        const qualifiers=ordinal?.[3]?.split(/,\s*/).filter(x=>!mask?.toLowerCase().includes(x.toLowerCase())).join(', ');
        const note=[qualifiers,high[1],shownAs&&'Для окружающих — '+shownAs,mask].filter(Boolean).join(' · ');
        if(note&&note.length<=500)result.note=note;
    }
    return result;
}
function power(k,v,add,review){
    if(/^(?:тип силы|путь|школа)$/i.test(k)){add({kind:'rank',[/школ/i.test(k)?'school':'path']:v});return;}
    const titles=/^Таланты и способности$/i.test(k);
    if(titles&&/^(?:[1-9]\d?|семь)\s+аспект/i.test(v)){
        aspects(v,add,review);return;
    }
    const headings=/^(?:таланты?|навыки|освоенные навыки|способности|тип силы|путь|школа|свойства|сопротивления|уязвимости)\s*[:=—-]/i;
    const parts=labelled(v,next=>headings.test(next)).map(clean);
    const rank={kind:'rank'};
    let continuation='';
    for(let part of parts){
        const bullet=/^(?:[•*-]|\d+[.)])\s+/;
        if(continuation&&bullet.test(part)&&!headings.test(part.replace(bullet,'')))part=continuation+': '+part.replace(bullet,'');
        else part=part.replace(bullet,'');
        const listType=/^(навыки|освоенные навыки|способности|таланты)\s*[:=—-]\s*/i.exec(part);
        continuation=listType?.[1]||'';
        if(!part||nil.test(part))continue;
        if(uncertain.test(part)||/[\[\]]/.test(part)){
            if(/^ранг/i.test(k)&&/ранг|реальный|видимый/i.test(part))rank.skip=true;
            review('Нужна проверка формулировки');continue;
        }
        const named=/^(тип силы|путь|школа)\s*[:=—-]\s*(.+)$/i.exec(part);
        if(named){add({kind:'rank',[/школ/i.test(named[1])?'school':'path']:named[2]});continue;}
        if(/^(?:свойства|уязвимости|сопротивления)\s*[:=—-]/i.test(part)){review('Дополнительные свойства проверь отдельно');continue;}
        if(listType||/^(?:Освоенные навыки|Навыки|Способности)$/i.test(k)){
            const kind=/^способности/i.test(continuation||k)?'ability':/^таланты/i.test(continuation)?'talent':'skill';
            const pieces=chunks(listType?part.slice(listType[0].length):part);
            if(!pieces.length)review('Сложный список');
            for(const raw of pieces){
                const item=raw.replace(/^(?:[•*-]|\d+[.)])\s+/,'');
                if(nil.test(item))continue;
                if(kind==='talent'){
                    const t=/^([^:()]{2,90}?)\s*(?:\(|[:—-])\s*([A-FS])\s*\)?$/i.exec(item);
                    if(t)add({kind,name:t[1].trim(),grade:t[2]});
                    else review('Не выделено название и класс таланта');
                    continue;
                }
                const m=/^([^()[\]:\d|]{2,90}?)(?:\s*(?:[—-]\s*)?(?:ур\.?|уровень)\s*:?\s*(\d{1,2})(?:\s*\/\s*10)?(?:\s*\(?(\d{1,2})%\)?)?|\s*\((.{1,280})\))?$/i.exec(item);
                if(!m||/^(?:нет |не |утрачен|потерян|забыт|бывш|передан)/i.test(item)){review('Проверь навык или способность');continue;}
                add({kind,name:m[1].trim(),level:m[2],progress:m[3],note:m[4]});
            }
            continue;
        }
        const t=/талант\s*[:—-]?\s*([A-FS]|нет)(?=$|[\s,;.(|])(?:\s*\(([^)]+)\))?/i.exec(k==='Талант'?'талант '+part:part);
        if(t)add({kind:'talent',name:'Основной талант',grade:t[1],note:t[2]});
        if(!/^ранг/i.test(k)&&!/^ранг\s*[:=—-]?\s*\d/i.test(part)){if(!t)review('Не указан точный тип');continue;}
        const parsed=readRank(part);
        if(!parsed){
            if(!t||/ранг|реальный|видимый/i.test(part)){
                review('Неоднозначный ранг. Проверь исходное поле целиком.');
                rank.skip=true;
            }
            continue;
        }
        for(const [key,val] of Object.entries(parsed)){
            if(rank[key]!=null&&!eq(rank[key],val)){review('Несколько рангов или путей');rank.skip=true;}
            rank[key]=val;
        }
    }
    if(!rank.skip&&Object.keys(rank).length>1)add(rank);
}
function biology(k,v,add,review){
    if(/^Сексуальный опыт$/i.test(k)){
        let recognized=0;
        for(const match of v.matchAll(/\[\s*с\s+([^:\]\n]{1,95}):\s*([^\[\]]+)\]/gi)){
            const parts=chunks(match[2]);
            if(!parts.length)review('Неоднозначная запись');
            for(const part of parts){
                const m=/^([^0-9—|:()]{1,70}?)\s*(?:—|–|-|:|×)\s*(\d{1,6})(?:\s*раз(?:а)?)?$/i.exec(part);
                if(!m||uncertain.test(part)||/примерно|около|больше|меньше|минимум|максимум|свыше/i.test(part)){review('Нет точного числа или однозначного партнёра');continue;}
                add({kind:'pair',partner:match[1].trim(),name:m[1].trim(),count:+m[2]});
                recognized++;
            }
        }
        if(!recognized||v.replace(/\[[^\[\]]+\]/g,'').replace(/[\s.;,|]/g,''))review('Исходные записи сохранены для сверки');
        return;
    }
    if(/^Сексуальное отношение$/i.test(k)){
        const m=/^(?:к|с)\s+([^:\n]+):\s*([^|\n]+)$/i.exec(v);
        if(m)add({kind:'relation',partner:m[1].trim(),state:m[2]});else review('Не выделена конкретная связь');
        return;
    }
    const input=/^Интимная физиология$/i.test(k)?v:k+': '+v;
    const head=/^(?:цикл|беременность|лактация|фертильность|игрушки|интимные предметы|био-свойства|изменения организма|особенности)\s*:/i;
    for(const s of labelled(input,next=>head.test(next)).map(clean)){
        const m=/^(цикл|беременность|лактация|фертильность|игрушки|интимные предметы|био-свойства|изменения организма|особенности)\s*:\s*(.+)$/i.exec(s);
        if(!m){if(s)review('Свободное описание оставлено в карточке');continue;}
        const name=m[1].toLowerCase(),body=clean(m[2]);
        if(nil.test(body))continue;
        if(uncertain.test(body)||/[\[\]]/.test(body)){review('Требуется ручная проверка');continue;}
        let hit;
        if(name==='цикл'&&(hit=/^(?:день\s*)?(\d{1,3})\s*\/\s*(\d{1,3})(?:\s*\([^)]+\))?$/i.exec(body)))
            add({kind:'cycle',day:hit[1],period:hit[2]});
        else if(name==='беременность'&&(hit=/^(?:день\s*)?(\d{1,2})\s*\/\s*10(?:\s*[,;·]\s*отец\s*[:—-]?\s*([^,;|]{1,90}))?$/i.exec(body)))
            add({kind:'preg',day:hit[1],father:nil.test(hit[2])?'':hit[2]});
        else if(name==='фертильность'&&(hit=/^(\d{1,3})\s*%$/.exec(body)))add({kind:'fertility',value:hit[1]});
        else if(name==='лактация')add({kind:'milk',state:body});
        else if(name==='игрушки'||name==='интимные предметы'){
            const values=body.split(/\s*;\s*/);
            const item={kind:'item',name:values.shift()};
            let ok=!/[,|]|\d+\s*ч|сня[тл]|раньше|не используется/i.test(item.name);
            for(const x of values){
                const d=/^(место|эффект|влияние|часов|до)\s*:\s*(.+)$/i.exec(x);
                if(!d){ok=false;break;}
                const key=({место:'where',эффект:'effect',влияние:'effect',часов:'minutes',до:'until'})[d[1].toLowerCase()];
                item[key]=key==='minutes'?Number(d[2])*60:d[2];
            }
            if(ok)add(item);else review('Проверь название, размещение и срок');
        }else if(/био-свойства|особенности|изменения организма/.test(name)){
            for(const trait of labelled(body,()=>false,';')){
                if(!nil.test(trait))add({kind:name==='изменения организма'?'change':'body',name:trait});
            }
        }else review('Неоднозначный срок или состояние');
    }
}
// Свободная проза и ярлыки не трактуются как команды. При конфликте нужен выбор.
function planFields(st,e,out,ignored){
    if(e.g===items&&e.a['Владелец и место']&&!e.holder&&!e.locKey&&!e.posManual&&!e.m?.['Владелец и место']?.hidden){
        const k='Владелец и место',raw=String(e.a[k]||'').trim();
        const value=raw.replace(/^(?:владелец|у кого|носитель)\s*:\s*/i,'').trim();
        const owners=st.ents.filter(x=>developed(x)&&eq(x.n,value));
        if(owners.length===1)out.push({who:e.n,k,owner:owners[0].n,key:JSON.stringify(['owner',e.n]),marks:[],text:'Носитель · '+owners[0].n});
    }
    const peers=new Map(),alias={'заряды':'Заряд','зарядов':'Заряд','прочитано':'Прочитано страниц','доз':'Дозы','приказ':'Текущий приказ','носит':'Ношение'};
    for(const [k,v] of Object.entries(e.a||{})){
        if(typeof v!=='string'||e.m?.[k]?.hidden||e.m?.[k]?.type==='number'||extraField(e,k))continue;
        if(!/^(?:Описание и свойства|Описание|Состояние и статус|Владелец и место|Вид, происхождение и облик|Привязка и приказы|Целостность и здоровье|Состояние и место|Ранг, способности и свойства|Свойства|Параметры|Прогресс чтения|Статус)$/i.test(k))continue;
        const header=next=>/^[а-яё ][а-яё -]{1,48}\s*[:=]/i.test(next);
        for(const part of labelled(v.replace(/\[[^\]]*\]/g,'?'),header,'\n;|')){
            const m=/^\s*([а-яё ]{2,48})\s*[:=]\s*(.{1,260}?)\s*$/i.exec(part);
            if(!m)continue;
            const key=m[1].trim().toLowerCase(),field=extraField(e,alias[key]||key),value=clean(m[2]);
            if(!field||!value||nil.test(value)||e.m?.[field]?.hidden||e.m?.[field]?.type==='number'||/^(Ранг|Тип силы|Талант|Навыки|Способности|Школа)$/i.test(field))continue;
            const old=String(e.a[field]??'').trim();
            if(old===value)continue;
            if(old||uncertain.test(value)||!fieldOK(field,value)){
                ignored.push({who:e.n,k,reason:field+' · '+(old?'Уже заполнено':'Требуется уточнение')});continue;
            }
            const prior=peers.get(field);
            if(prior?.value===value)continue;
            if(field==='Прочитано страниц'&&/^\d+$/.test(e.a.Страницы||'')&&Number(value)>Number(e.a.Страницы)){
                ignored.push({who:e.n,k,reason:'Больше страниц, чем в книге'});continue;
            }
            const row={who:e.n,k,field,value,key:JSON.stringify(['profile',e.n,field]),text:field+' · '+value,marks:[],conflict:!!prior};
            if(prior)prior.conflict=true;
            else peers.set(field,row);
            out.push(row);
        }
    }
}
// До 26.2.2 импорт сохранял только маску составного ранга и названия Аспектов.
// Проверяем старую отметку и саму неизменённую запись перед дополнением.
export function legacySignature(k,r){
    if(r.kind==='ability'&&r.note&&r.source==='Аспекты')
        return tag([k,{kind:r.kind,name:r.name,source:r.source}]);
    if(r.kind==='rank'&&r.visible!=null&&r.real!=null)
        return tag([k,{kind:r.kind,visible:r.visible}]);
}
function canSupplement(old,r){
    if(old.end||old.until||old.updated||old.note)return false;
    if(r.kind==='rank')return old.real==null&&old.visible===r.visible&&
        (!old.path||old.path===r.path)&&!old.standing&&(!old.school||!r.school||r.school===old.school);
    return r.kind==='ability'&&old.source===r.source&&old.name===r.name;
}
export function migrationPlan(st,only='',generalOnly=false){
    const out=[],byKey=new Map(),ignored=[],names=new Set(),dups=new Set();
    for(const e of st.ents||[]){
        const id=String(e.n||'').toLowerCase().trim().replace(/ё/g,'е');
        if(names.has(id))dups.add(id);names.add(id);
    }
    for(const e of (st.ents||[])){
        if(only&&only!==e.n)continue;
        if(!e.a||!e.n)continue;
        if(dups.has(e.n.toLowerCase().trim().replace(/ё/g,'е'))){
            ignored.push({who:e.n,k:'Имя',reason:'Несколько карточек с одним именем'});continue;
        }
        if(e.g===items||e.g===pets)planFields(st,e,out,ignored);
        if(!developed(e))continue;
        for(const [k,value] of Object.entries(e.a||{})){
            const v=clean(value);
            if(!fields.test(k)||!v||nil.test(v))continue;
            const review=reason=>{
                if(!ignored.some(x=>x.who===e.n&&x.k===k&&x.reason===reason))ignored.push({who:e.n,k,reason});
            };
            if(e.m?.[k]?.hidden||e.m?.[k]?.type==='number'){review('Поле скрыто или имеет числовую шкалу');continue;}
            if(isBioField(k)&&(generalOnly||!adult(e)))continue;
            const add=raw=>{
                let r;
                try{r=validate(st,e,raw);}catch(err){review(err.message);return;}
                const value={...r};delete value.at;
                const mark=tag([k,value]);
                if(e.hwSheet?.seen?.includes(mark))return;
                const existing=findRow(st,e,r);
                let supplement;
                const previous=legacySignature(k,r);
                if(previous&&e.hwSheet?.seen?.includes(previous)){
                    if(!existing)return;
                    const old=existing.r;
                    if(old.import===k&&old.id&&existing.owner===e&&canSupplement(old,r)){
                        supplement={...old};
                    }
                }
                if(existing&&!supplement&&r.kind==='rank'&&existing.r.import&&existing.r.id&&
                   (r.path||r.school)&&r.real==null&&r.visible==null&&
                   (!r.school||!existing.r.school||r.school===existing.r.school)&&(!r.path||!existing.r.path||r.path===existing.r.path)&&
                   (r.path&&!existing.r.path||r.school&&!existing.r.school)){
                    supplement={...existing.r};
                }
                if(existing&&!supplement){
                    if(Object.entries(value).some(([a,v])=>v!==existing.r[a]))review('Есть действующая запись. Изменения не замещаются.');
                    return;
                }
                const pair=r.kind==='pair',names=pair?[e.n,r.partner].sort():[e.n];
                const key=JSON.stringify([names,identity(pair?{...r,partner:''}:r)]);
                const prior=byKey.get(key);
                if(prior){
                    if(pair&&prior.r.count===r.count||!pair&&JSON.stringify(prior.r)===JSON.stringify(r)){
                        prior.marks.push([e.n,mark]);return;
                    }
                    if(r.kind==='rank'&&Object.keys(r).every(a=>a==='at'||prior.r[a]==null||prior.r[a]===r[a])){
                        Object.assign(prior.r,r,{at:prior.r.at});prior.marks.push([e.n,mark]);return;
                    }
                    prior.conflict=true;
                }
                const candidate={who:e.n,k,r,marks:[[e.n,mark]],key,conflict:!!prior};
                if(supplement){
                    candidate.before=supplement;
                    candidate.r={...supplement,...r,at:supplement.at};
                }
                out.push(candidate);
                if(!prior)byKey.set(key,candidate);
            };
            if(isBioField(k))biology(k,v,add,review);else power(k,v,add,review);
        }
    }
    for(const [i,x] of out.entries()){
        x.id=i;if(x.r)x.text=summaryLine(x.r,st.time,true);
    }
    return {out,ignored};
}
export function importRows(st,plan,ids){
    const marked=plan.out.filter(x=>ids.has(x.id));
    if(new Set(marked.map(x=>x.key)).size!==marked.length)throw Error('Выбери один вариант для каждого спорного значения.');
    const names=new Set(),marks=new Map();
    for(const entry of plan.out){
        if(!marks.has(entry.key))marks.set(entry.key,[]);
        marks.get(entry.key).push(...entry.marks);
    }
    for(const x of marked){
        if(x.owner){
            const e=st.ents.find(o=>o.n===x.who&&o.g===items);
            if(!e||e.holder||e.locKey||e.posManual||!person(st,x.owner))throw Error('Проверь положение предмета.');
            e.holder=x.owner;names.add(e.n);continue;
        }
        if(x.field){
            const e=st.ents.find(o=>o.n===x.who);
            if(!e||!extraField(e,x.field)||e.m?.[x.field]?.hidden||String(e.a?.[x.field]??'').trim()||!fieldOK(x.field,x.value))throw Error('Карточка изменилась.');
            e.a[x.field]=x.value;
            names.add(x.who);
            continue;
        }
        const e=person(st,x.who);
        if(!e||personal(x.r.kind)&&!adult(e))throw Error('Карточка изменилась.');
        if(x.before){
            const current=findRow(st,e,x.r)?.r;
            if(!current||JSON.stringify(current)!==JSON.stringify(x.before))throw Error('Запись изменилась. Открой перенос заново.');
        }
        const added=saveRow(st,e,x.r,x.before?.id||'','import');
        added.import=x.k;
        for(const [name,mark] of marks.get(x.key)){
            const owner=person(st,name);
            const seen=sheet(owner).seen??=[];
            if(!seen.includes(mark))seen.push(mark);
            names.add(name);
        }
    }
    return [...names];
}


// Разбор одного фрагмента без записи. Для автоматической очистки отказываемся
// от всего фрагмента, если парсер не распознал хотя бы одну его часть.
export function readLegacyRows(st,e,k,text){
    let rejected=false;
    const rows=[];
    try{
        (isBioField(k)?biology:power)(k,text,raw=>rows.push(validate(st,e,raw)),()=>{rejected=true;});
    }catch{return;}
    if(!rejected&&rows.length)return rows;
}
export function legacyMark(k,r){
    const data={...r};delete data.at;
    return tag([k,data]);
}
