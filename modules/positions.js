// Адрес NPC разбираем по справочнику существующих зданий. Состояние, эффекты и старые
// маршруты не дают оснований назначать комнату. Название этажа имеет смысл внутри здания.
const norm=v=>String(v||'').trim().toLowerCase().replaceAll('ё','е');
const same=(a,b)=>norm(a)===norm(b);
const baseFloor='1-й этаж';
const house=/^(?:дом|двор|подвал)$/i;
const manor=/^(?:база|усадьба|штаб|убежище)(?:\s+.+)?$/i;
const floorPattern=/^(?:\d+(?:-?(?:й|м|ом|го|ой|му))?|перв[а-я]*|втор[а-я]*|трет[а-я]*|четверт[а-я]*|пят[а-я]*)\s+этаж[а-я]*$/;
const order={перв:1,втор:2,трет:3,четв:4,пят:5,шест:6,седь:7,вось:8,девя:9,деся:10};
function floorOf(v){
    const t=norm(v).replace(/[‑–—]/g,'-').replace(/(^|[^\p{L}])(i{1,3}|iv|vi{0,3}|ix|x)(?=\s+эт)/gu,(_,p,r)=>p+['','i','ii','iii','iv','v','vi','vii','viii','ix','x'].indexOf(r))
        .replace(/(\d)\s*эт\.?(?!\p{L})/gu,'$1 этаж');
    const m=/(?:^|[^\p{L}\d])(?:(\d{1,2})(?:\s*[-–]?\s*(?:й|м|ом|го|ой|му))?|((?:перв|втор|трет|четверт|пят|шест|седьм|восьм|девят|десят)[а-я]*))\s*этаж[а-я]*(?!\p{L})/u.exec(t);
    const n=m?(Number(m[1])||order[m[2]?.slice(0,4)]||order[m[2]?.slice(0,3)]):Number(/этаж\s*№?\s*(\d{1,2})(?!\d)/.exec(t)?.[1]);
    return n?n+'-й этаж':'';
}
function floorKey(v){
    const t=norm(v);
    if(/^\d{1,2}(?:-?й)?$/.test(t))return parseInt(t,10)+'-й этаж';
    if(/^(?:этаж\s*№?\s*\d+|[\p{L}\d‑–—-]+\s*эт(?:аж[а-я]*|\.)?)$/u.test(t))return floorOf(t)||t;
    return t;
}
export function floorEquals(a,b){return same(a,b)||!!a&&!!b&&floorKey(a)===floorKey(b);}
export function pickFloor(floors,name){
    const matches=floors.filter(x=>floorEquals(x.name,name));
    return matches.find(x=>same(x.name,name))||(matches.length===1?matches[0]:null);
}
const words=s=>norm(s).match(/[\p{L}\d]+/gu)||[];
const stems=new Map();
function stem(w){
    if(w.length<4||!/[а-я]/.test(w))return w;
    // Ограниченный словарь окончаний. Сохраняем числовые идентификаторы и короткие имена.
    const a=w.replace(/(?:иями|ами|ями|ыми|ими|ого|его|ому|ему|ую|юю|ом|ем|ой|ей|ая|яя|ое|ее|ий|ый|ых|их|ам|ям|ах|ях|ов|ия|ие|а|я|ь|у|е|и|ы|ю)$/,'');
    return a.length>=3?a:w;
}
const roots=s=>{
    if(!stems.has(s)){
        if(stems.size>1600)stems.clear();
        stems.set(s,words(s).filter(w=>!['для','во','в','на','к','у','из'].includes(w)).map(stem));
    }
    return stems.get(s);
};
function strength(text,seq,name){
    const raw=words(name).join(' ');
    if(!raw)return 0;
    if(text.includes(' '+raw+' '))return raw.length*3+9;
    const tokens=roots(name);
    if(!tokens.length)return 0;
    if(seq.includes(' '+tokens.join(' ')+' '))return raw.length*3+3;
    // «Во флигеле» допустимо лишь при единственном подходящем флигеле.
    return tokens.length>1&&/^(флигел|таверн|башн|корпус|трактир|казарм|пристройк)$/.test(tokens[0])&&seq.includes(' '+tokens[0]+' ')?1:0;
}
export function addressText(raw){
    const s=String(raw||'').replace(/\[[^\]]*\]/g,' ').replace(/\s+/g,' ').trim();
    const parts=s.split(/(?:^|[\s,.;])(?:теперь|сейчас|затем|ныне|переш[её]л|перешла|переместил[а-яё]*)\s*[:—-]?\s+/i);
    // Вторая часть «сейчас отдыхает» описывает действие, а не переезд.
    if(parts.length>1&&/^(?:спит|отдыха|сидит|работа|лежит|боле|занят|читает|ранен|жд[её]т|без сознания|бодрств)/i.test(parts.at(-1))&&!/(?:^|\s)(?:на|во?|у)\s/i.test(parts.at(-1)))parts.splice(-2,2,parts.slice(-2).join(' '));
    const place=parts.at(-1).replace(/(?:^|[\s,.;])(?:раньше|прежде|ранее|вчера|завтра|собира[а-яё]+|планиру[а-яё]+|вспомина[а-яё]+|бывш[а-яё]+|не в|вне|мимо|покину[лв]а?|уш[её]л из|в сторону)\s+[^,.;|]+/gi,' ');
    return place.replace(/(?:^|\s)из\s+[^,.;|]+?\s+(в|на)\s+/i,' $1 ').trim();
}
export function buildingRows(st,meta){
    const rows=[];
    for(const l of st.ents||[]){
        if(l.g!=='Локации')continue;
        for(const attrKey of Object.keys(l.a||{})){
            const p=attrKey.split(/\s+\/\s+/);
            if(!p[0]||meta?.test(p[0])||meta?.test(p.at(-1)))continue;
            const tab=p[0],sub=p.slice(1).join(' / '),built=manor.test(l.n)&&house.test(tab);
            const floorOnly=p.length===2&&floorPattern.test(norm(p[1]));
            const floor=built?(floorOnly?p[1]:tab==='Подвал'?'Подвал':''):p.length>2||floorOnly?p[1]:p.length===2?baseFloor:'';
            const room=floorOnly?'':p.slice(p.length>2?2:1).join(' / ');
            rows.push({locName:l.n,attrKey,tab,room,floor,sub,built});
        }
    }
    return rows;
}
export function resolveBuilding(st,value,meta){
    const raw=addressText(value);
    if(!raw)return null;
    const text=' '+words(raw).join(' ')+' ',seq=' '+roots(raw).join(' ')+' ';
    const floor=floorOf(raw),rows=buildingRows(st,meta).filter(a=>!a.built);
    const hits=new Map();
    const score=name=>{if(!hits.has(name))hits.set(name,strength(text,seq,name));return hits.get(name);};
    let options=rows.filter(a=>score(a.tab)>0 && (a.sub||floor||score(a.locName)>0));
    if(!options.length){
        // Не угадываем главный дом по одному номеру этажа.
        if(floor&&rows.some(x=>floorEquals(x.floor,floor))&&!/(?:^|\s)(?:дом(?:а|е|у)?|особняк[ае]?|подвал[ае]?|двор[ае]?)(?![а-яё])/i.test(raw)
            && !rows.some(x=>score(x.locName)&&!manor.test(x.locName)))return {ambiguous:true,label:raw};
        return null;
    }
    const best=Math.max(...options.map(x=>score(x.tab)));
    options=options.filter(a=>score(a.tab)===best);
    const site=Math.max(...options.map(x=>score(x.locName)));
    if(site)options=options.filter(x=>score(x.locName)===site);
    const a=options[0];
    if(options.some(b=>!same(a.locName,b.locName)||!same(a.tab,b.tab)))return {ambiguous:true,label:raw};
    let confirmedFloor='';
    if(floor){
        options=options.filter(x=>floorEquals(x.floor,floor));
        const spelled=options.filter(x=>norm(raw).includes(norm(x.floor))&&floorPattern.test(norm(x.floor)));
        if(spelled.length)options=spelled;
        confirmedFloor=options[0]?.floor||'';
    }
    else if(options.some(x=>x.floor&&score(x.floor)))options=options.filter(x=>score(x.floor)>0);
    // Одно обиходное название («в зале») может обозначать «Общий зал».
    // Уточняем только в пределах одного здания и не выбираем из одинаковых комнат на разных этажах.
    // Номер комнаты не должен исчезать при склонении или совпадать с номером этажа.
    const short=norm(raw).replace(/(?:этаж\s*№?\s*\d+|\d+(?:[-‑–]?(?:й|м|ом|го|ой|му))?\s*эт(?:аж[а-я]*|\.)?)(?!\p{L})/gu,' ');
    const number=s=>/(?:^|[^а-я])(?:комнат[а-я]*|спальн[а-я]*|поко[яйе][а-я]*|зал[аеу]?)\s*(?:№|номер|#)?\s*(\d+[а-я]?)(?![\dа-я])/i.exec(s)?.[1];
    const roomNo=number(short);
    const bareNumber=v=>/^(?:№|#)?\s*(\d+[а-я]?)$/i.exec(norm(v))?.[1];
    if(roomNo){
        const numbered=options.filter(x=>(number(norm(x.room))||bareNumber(x.room))===roomNo);
        if(numbered.length===1)hits.set(numbered[0].room,1000);
        else options=numbered;
    }else{
        for(const x of options){
            if(number(norm(x.room)))hits.set(x.room,0);
            const n=bareNumber(x.room);
            if(n&&!new RegExp('(?:[№#]\\s*|(?:/|·)\\s*)'+n+'(?![\\dа-я])','i').test(short))hits.set(x.room,0);
        }
    }
    const role=roomRole(raw);
    if(!roomNo&&role&&options.length&&!options.some(x=>x.room&&score(x.room))){
        const subset=options.filter(x=>roomRole(x.room)===role);
        if(subset.length===1)hits.set(subset[0].room,2);
    }
    const r=Math.max(0,...options.map(x=>score(x.room)));
    if(r)options=options.filter(x=>score(x.room)===r);
    const exact=options.length===1&&(r>0||(!options[0].room&&(!options[0].floor||floor)));
    const ref=exact?options[0]:null;
    const oneFloor=options.length&&options.every(x=>x.floor===options[0].floor)?options[0].floor:'';
    const result={locName:a.locName,tab:a.tab,floor:ref?.floor||(oneFloor&&(floor||score(oneFloor))?oneFloor:confirmedFloor),room:ref?.room||'',
        attrKey:ref?.attrKey||a.tab,sub:ref?.sub||''};
    if(floor&&!confirmedFloor)result.unresolvedFloor=true;
    result.label=[result.locName,result.tab,result.floor,result.room].filter(Boolean).join(' · ');
    return result;
}
// Для формы используем существующие ключи, в том числе если названия комнат повторяются.
export function positionChoices(st,meta){
    const rows=[];
    const add=a=>{
        const text=[a.locName,a.tab,a.floor===a.tab?'':a.floor,a.room].filter(Boolean).join(' · ');
        if(!rows.some(x=>x.label===text))rows.push({...a,label:text});
    };
    for(const e of st.ents||[])if(e.g==='Локации')add({locName:e.n});
    for(const {built,...a} of buildingRows(st,meta)){
        add({locName:a.locName,tab:a.tab,attrKey:a.tab});
        if(!built&&a.floor&&a.room)add({locName:a.locName,tab:a.tab,floor:a.floor,attrKey:a.tab});
        add(a);
    }
    return rows;
}

export function roomRole(v){
    const t=norm(v);
    if(/(?:^|[^а-я])(?:коридор|холл|проходн)[а-я]*/.test(t))return 'passage';
    if(/(?:^|[^а-я])зал(?:а|е|у|ом)?(?![а-я])/.test(t))return 'hall';
    return '';
}
// У общего помещения и коридора один раздел карточки и одна область чертежа.
export function basementArea(manor,raw){
    if(!manor?.a)return null;
    const t=norm(raw).split(/\s+\|\s+/)[0];
    const b=/(?:^|[^а-я])(?:подвал[аеу]?|подвалом|подвальн[а-я]*|погреб[аеу]?|погребом)(?![а-я])/.test(t);
    const shared=/общее и коридор|общ[а-я]* помещени[еяи] подвал/.test(t);
    if(!b&&!shared)return null;
    if(/(?:выш(?:ел|ла|ли)|уш(?:ел|ла|ли)|сбежал[аи]?|поднял[а-я]*|вернул[а-я]*)\s+из\s+(?:подвал|погреб)|(?:не в|вне|возле входа в|у входа в|из|мимо)\s+(?:подвал|погреб)|покинул[аи]?\s+(?:подвал|погреб)/.test(t))return null;
    const hasCode=/(?:^|[^а-яa-z0-9])[кk]\s*[-№]?\s*[1-6](?![а-яa-z0-9])/.test(t);
    const outside=/(?:у двери|напротив|у входа в камеру|перед камерой|возле камеры|рядом с камерой|мимо камеры|между камер)/.test(t);
    if(hasCode&&!outside)return null;
    const entrance=/погреб|подвал\s*[·/,-]\s*вход|входн[а-я]* помещени/.test(t)&&!/(?:коридор|общ[а-я]* помещени)/.test(t);
    const sub=entrance?'Погреб и вход':'Общее и коридор';
    const attrKey='Подвал / '+sub;
    if(!Object.hasOwn(manor.a,attrKey))return null;
    const room=entrance?'Погреб и вход':/коридор|проход|перед камерой|у двери/.test(t)?'Коридор подвала':'Общее помещение';
    return {locName:manor.n,locEnt:manor,tab:'Подвал',sub,attrKey,room,zone:'basement',floor:'Подвал',
        point:entrance?'b_entry':'b_corridor',label:'Подвал · '+room,isCell:false,cellCode:''};
}
