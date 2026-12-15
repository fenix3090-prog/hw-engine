// Одна резервная копия привязок в экспортируемом томе. В историю ходов она не попадает.
import {clone} from './utils.js';
import {hashArchiveText} from './archive-v3.js';

const key=v=>String(v||'').trim().toLowerCase().replace(/ё/g,'е');
const effect=/\[[^\]\n]{1,60}[:|—–][^\]]+\]|зачарова|руна|руны|рунн|печать|печати|свойств|оберег|заклинан|наложен|эффект|установк|чары|магическ/i;
function fields(st){
    const rows=[];
    for(const e of st.ents||[])if(e.g==='Локации'){
        for(const [k,v] of Object.entries(e.a||{})){
            if(typeof v==='string'&&v.trim()&&effect.test(k+'\n'+v))rows.push([e.n,k,v]);
        }
    }
    return rows;
}
const catalogKey=e=>[e.aspect,e.sub,e.name].map(key).join('\n');
// Контроль охватывает также активные эффекты и описания объектов, у которых нет отдельной карточки.
function worldDigest(st){
    const map=[];
    for(const [id,l] of Object.entries(st.map?.levels||{}))for(const n of l?.nodes||[]){
        if(n?.desc&&effect.test(n.desc))map.push([id,n.id,n.desc]);
    }
    return hashArchiveText(JSON.stringify([st.fx||[],map]));
}
function referenced(st,rows,settings){
    const names=new Set((st.ents||[]).filter(e=>e.g==='Локации').flatMap(e=>[e.n,...Object.keys(e.a||{}).flatMap(k=>[k,...k.split(' / ')])]).map(key));
    const onSite=(st.fx||[]).filter(f=>f?.target&&(names.has(key(f.target))||key(f.target).split(/\s*[·/|]\s*/).some(x=>names.has(x))));
    const ids=new Set(onSite.map(f=>f.grimId).filter(Boolean));
    const effects=new Set(onSite.map(f=>key(f.name)));
    for(const e of st.ents||[])for(const r of e.hwSheet?.rows||[])if(r.grim)effects.add(key(r.grim));
    const texts=rows.map(r=>r[2]);
    for(const l of Object.values(st.map?.levels||{}))for(const n of l?.nodes||[])if(n.desc)texts.push(n.desc);
    const body=key(texts.join('\n'));
    const used=(settings?.grimoire||[]).filter(e=>e&&typeof e.name==='string'&&key(e.name)&&
        (ids.has(e.id)||effects.has(key(e.name))||body.includes(key(e.name))));
    const types=[];
    for(const [aspect,subs] of Object.entries(settings?.grimCustomSubs||{})){
        if(!Array.isArray(subs))continue;
        for(const sub of subs)if(sub?.name&&(used.some(e=>e.aspect===aspect&&e.sub===sub.name)||body.includes('['+key(sub.tag||sub.name)+':')))types.push([aspect,sub]);
    }
    const tags=String(settings?.sugTags||'').split(/[,;\n]/).map(s=>s.trim()).filter(t=>t&&body.includes('['+key(t)+':'));
    return {used,types,tags};
}
export function capturePlaces(st,settings){
    const rows=fields(st);
    const bundle=clone({version:1,rows,digest:worldDigest(st),...referenced(st,rows,settings)});
    return {...bundle,checksum:hashArchiveText(JSON.stringify(bundle))};
}
export function checkPlaces(bundle){
    if(bundle===undefined)return; // совместимость с более ранними томами
    const {checksum,...body}=bundle||{};
    if(body.version!==1||!Array.isArray(body.rows)||!Array.isArray(body.used)||!Array.isArray(body.types)||!Array.isArray(body.tags)
        ||body.rows.some(r=>!Array.isArray(r)||r.length!==3||!r.every(x=>typeof x==='string'))
        ||body.types.some(r=>!Array.isArray(r)||typeof r[0]!=='string'||typeof r[1]?.name!=='string')
        ||body.tags.some(t=>typeof t!=='string')||body.used.some(g=>typeof g?.name!=='string')
        ||checksum!==hashArchiveText(JSON.stringify(body)))throw Error('Повреждены привязки эффектов локаций. Том не загружен.');
}
export function verifyPlaces(st,bundle){
    checkPlaces(bundle);
    if(!bundle)return;
    if(bundle.digest!==worldDigest(st))throw Error('Не совпадают эффекты мира или описания объектов карты. Перенос остановлен.');
    for(const [name,k,v] of bundle.rows){
        if(!st.ents.some(e=>e.g==='Локации'&&e.n===name&&e.a?.[k]===v))throw Error('Не совпадает запись об эффектах локации «'+name+'» в поле «'+k+'». Перенос остановлен.');
    }
}
// После обновления старой схемы восстанавливаем утраченные ярлыки ровно в их исходном поле.
// В дальнейшем изменение карточки или снятие эффекта не запускает это восстановление.
export function keepPlaceTags(st,bundle){
    if(!bundle)return;
    for(const [name,k,v] of bundle.rows){
        const e=st.ents.find(x=>x.g==='Локации'&&x.n===name);
        if(!e?.a)throw Error('После обновления не найдена локация «'+name+'».');
        if(!Object.hasOwn(e.a,k)){
            // Для разделённых карточек сверяем новые места, не воссоздаём старую объединённую комнату.
            const legacy=/^подвал\s*\/\s*(?:комнат[а-я]*\s*)?[кk]\s*1\s*[–—\-]\s*[кk]?\s*6$/i.test(k);
            if(legacy||k==='Устав и состояние'){
                const after=Object.entries(e.a).filter(([attr])=>legacy?/^Подвал\s*\//i.test(attr):attr==='Облик и устав').map(([,s])=>s).join('\n');
                if((v.match(/\[[^\[\]]+\]/gu)||[]).some(t=>!after.includes(t)))throw Error('Не удалось перенести все метки раздела «'+k+'». Импорт отменён.');
            }else e.a[k]=v;
            continue;
        }
        const value=e.a[k];
        if(value===v)continue;
        if(!value){e.a[k]=v;continue;}
        const tags=v.match(/\[[^\[\]]+\]/gu)||[];
        const missed=tags.filter(t=>!String(value).includes(t));
        if(missed.length)e.a[k]=[value,...new Set(missed)].join('\n');
    }
}
export function mergePlaceCatalog(bundle,settings){
    const report={fields:bundle?.rows?.length||0,added:0,types:0,conflicts:0};
    if(!bundle||!settings)return report;
    checkPlaces(bundle);
    for(const item of bundle.used){
        const list=settings.grimoire??=[];
        const old=list.find(e=>e&&(item.id&&item.id===e.id||catalogKey(e)===catalogKey(item)));
        if(old){
            if(catalogKey(old)!==catalogKey(item)||old.full!==item.full||JSON.stringify(old.mech)!==JSON.stringify(item.mech))report.conflicts++;
            continue;
        }
        list.push(clone(item));report.added++;
    }
    for(const [aspect,sub] of bundle.types){
        if(!/^[a-z][a-z0-9_-]*$/i.test(aspect)||Object.hasOwn(Object.prototype,aspect))continue;
        const dict=settings.grimCustomSubs??={};
        const list=dict[aspect]??=[];
        if(Array.isArray(list)&&!list.some(x=>key(x?.name)===key(sub.name))){list.push(clone(sub));report.types++;}
    }
    const tags=String(settings.sugTags||'').split(/[,;\n]/).map(t=>t.trim()).filter(Boolean);
    for(const tag of bundle.tags)if(!tags.some(x=>key(x)===key(tag))){tags.push(tag);report.types++;}
    if(bundle.tags.length&&tags.length&&report.types)settings.sugTags=tags.join(', ');
    return report;
}
