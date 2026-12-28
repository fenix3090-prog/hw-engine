// Справочник хранит описание. Добавление сюда никогда не создаёт действующего эффекта.
const types=[
    ['mind','Установка','установк[аи](?:\\s+(?:(?:в|на)\\s+)?(?:под)?сознани[яеию])?'],
    ['mind','Внушение','внушени[ея]'],['mind','Закладка','закладк[аи]'],
    ['mind','Триггер','триггер'],['mind','Запрет','запрет'],['mind','Приказ','приказ'],
    ['ether','Руна','рун[аы]'],['ether','Печать','печат(?:ь|и)'],
    ['ether','Зачарование','зачаровани[ея]'],['ether','Проклятие','прокляти[ея]'],
    ['ether','Ритуал','ритуал'],['ether','Чары','чары|заклинани[еяй]|spell'],
    ['life','Метка','метк[аи]'],['life','Био-свойство','био[- ]?свойство'],
    ['life','Эффект','эффект'],['matter','Свойство','свойство']
].map(([aspect,sub,pattern])=>({aspect,sub,re:new RegExp('^(?:'+pattern+')(?![\\p{L}\\p{N}])','iu')}));
const magic=/^(?:ментальн|магическ|мысленн|постгипнотическ|внедр[её]нн|эфирн|защитн|сдерживающ|запирающ|охранн|огненн|ледян|древн|тайн|запретн|руническ|энергетическ|усиливающ|целительн|сигнальн|подавляющ)[а-яё]*\s+/i;
const ordinary=/(?:сургуч|восков|печатк[аи]|штемпел|оттиск|гербов|канцеляр|штамп|фамильн|королевск|государственн|книжн|бумажн|деревянн|торгов[а-яё]* печат|станок|оборудовани|клавиш|механизм|конструкци[яию]|гравирова|медн[а-яё]* печат|подпис[ьи]|документ)/i;
const material=/(?:^|[^\p{L}])(?:предмет|артефакт|пластин[акуы]|табличка|камень|камушек|кристалл|свиток|листок|книга|амулет|медальон|перстень|кольцо|браслет|талисман|ключ|флакон|кулон|диск|панель|плитка|жетон|пластинка|монета|кинжал|меч|посох|механизм|устройство|украшение)(?![\p{L}])/iu;
const additional=/аспект|внуш|носител|эффект|сработ|заклин|чар[аы]|магич|активиру|менталь|эфир|накладыва|нанесена на|триггер|сознани|приказ сознания|закреплен[ао]? в/i;
const keyOf=n=>String(n||'').trim().toLowerCase().replace(/ё/g,'е').replace(/["'«»“”]/g,'').replace(/\s+/g,' ');
const clean=n=>String(n||'').replace(/^[\s«»"'“”:\[\]—–-]+|[\s«»"'“”\]]+$/g,'').replace(/\s+/g,' ').trim();
const field=(e,re)=>String(Object.entries(e.a||{}).find(([k,v])=>re.test(k.trim())&&v)?.[1]||'').trim();
function match(s){
    const text=clean(s).replace(/^аспект (?:сознания|эфира|жизни|материи)\s*[:/·—-]\s*/i,'');
    const stem=text.replace(magic,'').replace(magic,'');
    const type=types.find(x=>x.re.test(stem));
    if(!type)return null;
    return {aspect:type.aspect,sub:type.sub,rest:clean(stem.replace(type.re,'')),modified:text!==stem};
}
export function identifyEffect(e,force=false){
    if(!e||!e.n||e.p||(!force&&(e.groupLocked||e.templateLocked||e.posManual)))return null;
    if(!force&&!['Предметы','Characters','Установки','Записи','Гримуар','Эффекты','Руны','Печати','Заклинания','Внушения','Способности'].includes(e.g))return null;
    const name=String(e.n).trim(), explicit=Object.entries(e.a||{}).filter(([k,v])=>/^(тип|категория|вид|тип эффекта|подтип|sub)$/i.test(k.trim())&&v).map(([,v])=>String(v).trim()).sort((a,b)=>Number(!!match(b))-Number(!!match(a)))[0]||'';
    const identity=field(e,/^(возраст|биография|родство|внешность|характер|здоровье)/i);
    if(!force&&e.g==='Characters'&&identity)return null;
    const desc=field(e,/^(?:описание и свойства|описание и возраст|описание|полное описание|краткое описание содержимого|название|суть|текст эффекта|full)$/i)
        .replace(/^(?:описание и свойства|описание)\s*:\s*/i,'');
    const subtype=name.match(/\s*(?:\(|\[|(?:—|–|-|·)\s+)(?:магическое\s+)?(заклинание|чары|spell)\s*[\])]?\s*$/i);
    const category=field(e,/^(тип заклинания|школа магии|формула заклинания|действие заклинания)$/i);
    const heading=desc.replace(/^(?:тип|вид|категория)\s*:\s*/i,'').replace(/^(?:это\s+)?(?:(?:новое|постоянное|временное|активное|пассивное|мощное|бытовое|исцеляющее|лечебное|универсальное|боевое|сотвор[её]нное|авторское|магическое|защитное)\s+){0,3}/i,'');
    const standalone=/^(?:заклинание|чары|spell)(?![\p{L}])/iu.test(heading)&&!/^(?:заклинание|чары)\s+(?:на|внутри|в)\s+(?:книге|свитке|кольце|амулете|медальоне|артефакте)/i.test(heading);
    const affirm=!!subtype||!!category||standalone||/^(?:\[\s*)?заклинание\s*:/i.test(desc);
    const named=match(name)|| (subtype?{...match('чары'),rest:clean(name.slice(0,subtype.index))}:null);
    const typed=match(explicit)||match(e.tpl)||(affirm?match('чары'):null);
    const tag=desc.match(/^\s*\[([а-яё -]+)(?::|\])/i)?.[1];
    const found=named||typed||match(e.g)||match(tag);
    if(!found)return null;
    if(!force){
        // Предмет с нанесённой руной и сама руна имеют разные карточки.
        const magicSignal=additional.test([name,explicit,desc].join(' '));
        if(found.sub==='Чары'&&(!named||subtype)&&(material.test(name)||/^(?:книга|фолиант|свиток|рукопись|гримуар|рецепт|письмо|записка|трактат|черт[её]ж|учебник|страниц[аы]|том|носитель)(?![а-яё])/i.test(name)))return null;
        if((!named&&material.test(name))||ordinary.test(name)||/^(?:механическ|физическ|материальн|техническ|алхимическ|печатн|промышленн)/i.test(explicit))return null;
        if(/^(?:установка\s+(?:для|по|из)|печать\s+(?:дома|рода|короля|лорда|гильдии)|руна\s+из\s+)/i.test(name)&&!magicSignal)return null;
        if(ordinary.test(desc.slice(0,120))&&!magicSignal&&!typed)return null;
        if(material.test(desc.slice(0,80))&&!magicSignal&&!typed&&!named?.modified&& !/^\[/.test(name))return null;
        if(!named&&!typed&&(!tag||e.g==='Предметы') && !['Гримуар','Установки','Эффекты','Печати','Руны','Заклинания'].includes(e.g))return null;
        if(!typed&&!magicSignal&&!named?.modified&&!/^\[/.test(name)&&['Закладка','Приказ','Запрет','Триггер','Метка','Эффект','Свойство'].includes(found.sub))return null;
        if(found.sub==='Установка'&&e.g!=='Установки'&&!magicSignal&&!typed&&!named?.modified&&!/^(?:\[|установка\s*[:«"—])/i.test(name))return null;
    }
    const label=(named?.rest || (!named?clean(name):'') || clean(field(e,/^(название эффекта|название механики)$/i)) || clean(name));
    return {aspect:found.aspect,sub:found.sub,name:label,short:desc||label};
}
export function effectIdentity(it){
    if(!it)return '';
    const n=match(it.name);
    const base=n?.sub===it.sub&&n.rest?n.rest:it.name;
    return [it.aspect,it.sub,keyOf(base)].join('|');
}
export function describeEffect(e){
    return Object.entries(e.a||{}).filter(([,v])=>String(v??'').trim()).map(([k,v])=>k+': '+String(v).trim()).join('\n')||e.n;
}
export function separateEffects(st,enabled,protectedNames){
    const moved=new Set();
    if(!Array.isArray(st.ents))return moved;
    const rows=Array.isArray(st.hwGrimCards)?st.hwGrimCards:[];
    for(const card of st.ents){
        if(!card||protectedNames?.has(card.n))continue;
        const type=identifyEffect(card);
        if(!type)continue;
        if(!enabled){
            if(card.g!=='Установки'&&card.g!=='Записи')card.g=type.aspect==='mind'?'Установки':'Записи';
            continue;
        }
        let row=rows.find(x=>x.card?.n===card.n);
        if(row)row.card={...row.card,...card,a:{...row.card.a,...card.a}};
        else {row={card};rows.push(row);}
        row.aspect=type.aspect;row.sub=type.sub;row.name=type.name;
        moved.add(card.n);
    }
    if(moved.size){
        st.hwGrimCards=rows;
        st.ents=st.ents.filter(e=>!moved.has(e.n));
        if(Array.isArray(st.here))st.here=st.here.filter(n=>!moved.has(n));
    }
    return moved;
}
// Подключается только к активному состоянию. Просмотр истории не меняет общий каталог.
export function publishEffects(st,catalog,makeId,ignored=[]) {
    let count=0;
    for(const row of st.hwGrimCards||[]){
        if(!row?.card?.n||!row.name||!row.sub)continue;
        const key=effectIdentity(row), id=makeId(key);
        if(ignored.includes(id))continue;
        const current=catalog.find(it=>it.id===(row.link||id))||catalog.find(it=>effectIdentity(it)===key);
        const details=describeEffect(row.card);
        const first=identifyEffect(row.card,true)?.short||row.name;
        if(current){
            if(current.src==='card'&&row.link===current.id&&row.signature===makeId(current.full||'')&&current.full!==details.slice(0,4000)){
                current.full=details.slice(0,4000);
                current.short=first.slice(0,180);
                row.signature=makeId(current.full);
                count++;
            }
            row.link=current.id;
            continue;
        }
        catalog.push({id,aspect:row.aspect,sub:row.sub,name:row.name,short:first.slice(0,180),full:details.slice(0,4000),
            src:'card',fav:false,uses:0,createdAt:Date.now()+count});
        row.link=id;
        row.signature=makeId(details.slice(0,4000));
        count++;
    }
    return count;
}
