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
function power(k,v,add,review){
    if(/^(?:тип силы|путь|школа)$/i.test(k)){add({kind:'rank',[/школ/i.test(k)?'school':'path']:v});return;}
    const titles=/^Таланты и способности$/i.test(k);
    if(titles&&/7\s+аспект/i.test(v)){
        let count=0;
        for(const m of v.matchAll(/(?:^|[\s:;])([1-7])\)\s*([А-ЯЁа-яё -]{2,55})\s*\(/g)){
            add({kind:'ability',name:'Аспект '+m[2].trim(),source:'Аспекты Владыки'});count++;
        }
        if(count!==7)review('Проверь названия аспектов');
        review('Подробности способностей остаются в старом тексте');return;
    }
    const parts=v.split(/\s*\|(?!\|)\s*|\n/).map(clean);
    const rank={kind:'rank'};
    for(let part of parts){
        if(!part||nil.test(part))continue;
        if(uncertain.test(part)||/[\[\]]/.test(part)){review('Нужна проверка формулировки');continue;}
        const abilities=/^(?:навыки|освоенные навыки|способности)\s*:\s*/i;
        if(abilities.test(part)||/^(?:Освоенные навыки|Навыки|Способности)$/i.test(k)){
            const kind=/^способности/i.test(part)||/^способности/i.test(k)?'ability':'skill';
            const pieces=chunks(part.replace(abilities,''));
            if(!pieces.length)review('Сложный список');
            for(const item of pieces){
                if(nil.test(item))continue;
                const m=/^([^()[\]:\d|]{2,90}?)(?:\s*(?:[—-]\s*)?(?:ур\.?|уровень)\s*:?\s*(\d{1,2})(?:\s*\/\s*10)?(?:\s*\(?(\d{1,2})%\)?)?|\s*\((.{1,280})\))?$/i.exec(item);
                if(!m||/^(?:нет |не |утрачен|потерян|забыт|бывш|передан)/i.test(item)){review('Проверь навык или способность');continue;}
                add({kind,name:m[1].trim(),level:m[2],progress:m[3],note:m[4]});
            }
            continue;
        }
        const t=/талант\s*[:—-]?\s*([A-FS]|нет)(?=$|[\s,;.(|])(?:\s*\(([^)]+)\))?/i.exec(k==='Талант'?'талант '+part:part);
        if(t)add({kind:'talent',name:'Основной талант',grade:t[1],note:t[2]});
        if(!/^ранг/i.test(k)){if(!t)review('Не указан точный тип');continue;}
        if(/(?:^|\s)(?:не|был|будет|бывший|до|от)\s+ранг|ранг\s*\d+\s*[-–—]\s*\d/i.test(part)){review('Неоднозначный ранг');continue;}
        const actual=part.split(/\s*[.;]\s*(?=видим)/i)[0];
        const shown=part.match(/видим[^:|]{0,60}:\s*[^|.]*?(?:ранг\s*)?(\d{1,2})(?!\d)/i);
        if(shown)rank.visible=shown[1];
        const m=/^(?:(.{1,74}?),\s*)?(?:реальный\s*:\s*)?(?:ранг\s*[:—-]?\s*)?(\d{1,2}|вне рангов|абсолют)(?=$|[.,\s(|/])/i.exec(actual);
        if(m){
            if(/ранг\s*\d+.+ранг\s*\d+/i.test(actual)){review('Несколько рангов');rank.skip=true;continue;}
            if(rank.real!=null&&!eq(rank.real,m[2])){review('Несколько рангов');rank.skip=true;}
            rank.real=m[2];
            if(m[1])rank.path=m[1];
        }else if(!shown&&!t)review('Не удалось выделить ранг');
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
    for(const s of input.split(/(?<!\|)\|(?!\|)|\n/).map(clean)){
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
            add({kind:name==='изменения организма'?'change':'body',name:body});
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
        if(!/^(?:Описание и свойства|Описание|Состояние и статус|Владелец и место|Вид, происхождение и облик|Привязка и приказы|Целостность и здоровье|Состояние и место|Свойства|Параметры|Прогресс чтения|Статус)$/i.test(k))continue;
        for(const part of v.replace(/\[[^\]]*\]/g,'?').split(/[\n;|]/)){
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
export function migrationPlan(st,only=''){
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
                if(!ignored.some(x=>x.who===e.n&&x.k===k))ignored.push({who:e.n,k,reason});
            };
            if(e.m?.[k]?.hidden||e.m?.[k]?.type==='number'){review('Поле скрыто или имеет числовую шкалу');continue;}
            if(isBioField(k)&&!adult(e)){review('Не подтверждён возраст 18+');continue;}
            const add=raw=>{
                let r;
                try{r=validate(st,e,raw);}catch(err){review(err.message);return;}
                const value={...r};delete value.at;
                const mark=tag([k,value]);
                if(e.hwSheet?.seen?.includes(mark))return;
                const existing=findRow(st,e,r);
                if(existing){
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
                    if(r.kind==='rank'&&Object.keys(r).every(a=>prior.r[a]==null||prior.r[a]===r[a])){
                        Object.assign(prior.r,r);prior.marks.push([e.n,mark]);return;
                    }
                    prior.conflict=true;
                }
                const candidate={who:e.n,k,r,marks:[[e.n,mark]],key,conflict:!!prior};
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
        const added=saveRow(st,e,x.r,'','import');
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

