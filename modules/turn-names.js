// Никакого сравнения по подстроке. Полное совпадение важнее короткой формы.
// Обе части составного имени остаются значимыми, в том числе номера копий.
export const nameKey=s=>String(s??'').normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g,'').trim()
    .replace(/^(?:\*\*([^*]+)\*\*|`([^`]+)`|«([^»]+)»|"([^"]+)"|“([^”]+)”|\[([^\[\]]+)\])$/u,'$1$2$3$4$5$6')
    .toLowerCase().replace(/ё/g,'е').replace(/\s+/gu,' ').trim()
    .replace(/\s*№\s*(?=\d)/g,' №').replace(/\s*[,，]\s*/g,', ')
    .replace(/\s+\(([^()]+)\)$/,' — $1').replace(/\s*(?:[—–]|\s-|-[ \t])\s*/g,' — ');
const short=s=>nameKey(s).split(' — ')[0];
const npc=x=>!x.hero&&['Characters','Спутники и творения'].includes(x.group);
export function turnNames(cards,userName=''){
    const exact=new Map(),alias=new Map();
    function addTo(map,k,e){
        if(!k)return;
        if(!map.has(k))map.set(k,new Set());
        map.get(k).add(e);
    }
    function add(e){
        const full=nameKey(e.name),base=short(e.name);
        addTo(exact,full,e);addTo(alias,base,e);
        if(full.includes(' — '))addTo(alias,full.replaceAll(' — ','-'),e);
        if(e.hero)for(const k of ['{{user}}','игрок','герой игрока','главный герой',nameKey(userName)])addTo(alias,k,e);
        if(Array.isArray(e.aliases)){
            for(const al of e.aliases){
                const ak=nameKey(al);
                if(ak){addTo(alias,ak,e);addTo(alias,short(al),e);}
            }
        }
        if(npc(e)){
            const nicks=[...String(e.name??'').matchAll(/[«"“]([^»"”]{2,28})[»"”]/g)].map(m=>nameKey(m[1])).filter(Boolean);
            for(const nk of nicks)addTo(alias,nk,e);
            const stripped=nameKey(String(e.name??'').replace(/[«"“][^»"”]{1,28}[»"”]/g,' ').replace(/\s+/g,' '));
            if(stripped&&stripped!==full){addTo(alias,stripped,e);addTo(alias,short(stripped),e);}
            const firstTok=short(stripped||base).split(' ')[0];
            if(firstTok&&/^[а-яa-z]{3,}$/i.test(firstTok)&&!/^(?:старик|старуха|мужчина|женщина|девушка|девочка|мальчик|парень|мужик|незнакомец|незнакомка|старш|младш|охранник|водитель|боец|стрелок|фермер|хозяин)/i.test(firstTok)){
                addTo(alias,firstTok,e);
            }
        }
    }
    cards.forEach(add);
    function find(s,people=false){
        const k=nameKey(s);
        const exactSet=exact.get(k);
        let matches=Array.from(exactSet||alias.get(k)||[]);
        if(people)matches=matches.filter(npc);
        if(matches.length!==1)return {reason:matches.length?'несколько карточек':'имя не найдено'};
        const e=matches[0];
        if(Object.hasOwn(Object.prototype,e.name)||exact.get(nameKey(e.name))?.size>1)return {reason:'имя неоднозначно'};
        return {name:e.name};
    }
    // Запятые входят и в полные имена. Предпочитаем самое длинное точное
    // совпадение. Строка с неизвестным участником не обнуляет прежний состав.
    function split(s){
        const parts=s.split(/[,，]/);
        if(parts.length>128)return [s];
        const out=[];
        for(let i=0;i<parts.length;){
            let j=parts.length;
            while(j>i+1&&!exact.has(nameKey(parts.slice(i,j).join(','))))j--;
            out.push(parts.slice(i,j).join(',').trim());i=j;
        }
        return out;
    }
    return {add,find,split,known:s=>exact.has(nameKey(s))||alias.has(nameKey(s))};
}
