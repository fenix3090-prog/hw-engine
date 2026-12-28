// Извлекаем выдержку для одного поля. В базу она не записывается.
const skip=new Set('когда потом сейчас сегодня может можно здесь чтобы этого такой такая были было была есть будет только просто очень который которая после перед снова меня себя тебе тебя него ними нему свою если потому теперь этот должна надо говорит сказала сказал спросил спросила посмотрел посмотрела давай тогда больше ничего почему какой откуда тоже даже знаю один пока свои этом'.split(' '));
function terms(text){
    const words=String(text||'').toLowerCase().replace(/ё/g,'е').match(/[а-яa-z]{4,}|\d{4}-\d\d-\d\d/g)||[];
    return new Set(words.filter(w=>!skip.has(w)).map(w=>w.length>5&&!w.includes('-')?w.slice(0,5):w));
}
export function topic(scene){
    return terms(String(scene||'').slice(-2000));
}
export function hits(text,q){
    if(!q.size)return 0;
    let n=0;
    for(const word of terms(text))if(q.has(word))n++;
    return n;
}
function edge(text,n,end=false){
    if(text.length<=n)return text;
    return end?text.slice(-n).replace(/^\S*\s+/,'').replace(/^[\uDC00-\uDFFF]/,'').trim():
        text.slice(0,n).replace(/\s+\S*$/,'').replace(/[\uD800-\uDBFF]$/,'').trim();
}
// Учитываем разные слова, а не количество повторений имени.
// При равном весе выигрывает более поздний фрагмент. Начало и итог остаются в исходном порядке.
export function fieldPassage(text,n,q){
    if(!q?.size||text.length<=n||n<100||/[\[\]]|\|\|/.test(text))return null;
    const groups=[];
    const width=Math.floor(n*0.62);
    for(const m of text.matchAll(/[^\n]+/g)){
        const line=m[0];
        if(line.length<=width){groups.push(m);continue;}
        for(const piece of line.matchAll(/.+?(?:[.!?](?=\s)|$)/gu)){
            if(piece[0].length<=width){groups.push({index:m.index+piece.index,0:piece[0]});continue;}
            // Длинная запись без точек. Окна перекрываются, чтобы сохранить короткие фразы.
            for(let j=0;j<piece[0].length;j+=Math.floor(width/2)){
                const raw=piece[0].slice(j,j+width),start=j?(raw.match(/^\S*\s+/)?.[0].length||0):0;
                const end=j+width<piece[0].length?raw.replace(/\s+\S*$/,'').length:raw.length;
                const part=raw.slice(start,end).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g,'');
                if(part)groups.push({index:m.index+piece.index+j+start,0:part});
                if(j+width>=piece[0].length)break;
            }
        }
    }
    const freq=new Map();
    for(const g of groups){
        g.words=[...terms(g[0])].filter(w=>q.has(w));
        for(const w of g.words)freq.set(w,(freq.get(w)||0)+1);
    }
    let top=null,score=0;
    for(const g of groups){
        const s=g.words.reduce((v,w)=>v+1/Math.sqrt(freq.get(w)),0);
        if(s&&s>=score){top=g;score=s;}
    }
    if(!top)return null;
    let start=top.index,end=start+top[0].length;
    // Расширяем влево, в частности для сохранения даты или указания источника.
    let room=n-8-(end-start);
    const before=text.slice(0,start);
    const lineStart=before.lastIndexOf('\n')+1;
    if(start-lineStart<=Math.floor(room*.6)){
        room-=start-lineStart;
        start=lineStart;
    }
    // Если дата или источник заданы отдельным заголовком, забираем и его.
    if(start===lineStart&&start>0){
        const prev=before.lastIndexOf('\n',start-2)+1;
        if(start-prev<room*.6&&/^\s*(?:день\s*\d+|\d{4}-\d\d-\d\d|со слов\s|подозрения\s*:|слухи\s*:)/i.test(before.slice(prev,start))){
            room-=start-prev;
            start=prev;
        }
    }
    let head=Math.min(start,Math.floor(room*.52));
    const tail=Math.min(text.length-end,room-head);
    head=Math.min(start,room-tail);
    const left=edge(text.slice(0,start),head);
    const right=tail?edge(text.slice(end),tail,true):'';
    const middle=text.slice(start,end);
    const out=(head===start?text.slice(0,start):left+' … ')+middle+(text.length-end===tail?text.slice(end):' … '+right);
    return out.trim();
}

