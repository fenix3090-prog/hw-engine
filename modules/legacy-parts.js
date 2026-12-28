// Split only at the top level, and only before a recognised heading.
// In particular keep commas in lists and semicolons in parentheses intact.
export function labelled(text,isHeading,hard='\n|'){
    const out=[];
    const pairs={'(':')','[':']','«':'»','"':'"','“':'”'},stack=[];
    let start=0;
    for(let i=0;i<text.length;i++){
        const c=text[i];
        if(stack.length&&c===stack.at(-1)){stack.pop();continue;}
        if(Object.hasOwn(pairs,c)){stack.push(pairs[c]);continue;}
        if(stack.length||(!hard.includes(c)&&!',;.|\n•'.includes(c)))continue;
        if(!hard.includes(c)&&!isHeading(text.slice(i+1,i+141).trimStart()))continue;
        const part=text.slice(start,i).trim();
        if(part)out.push(part);
        start=i+1;
    }
    const last=text.slice(start).trim();
    if(last)out.push(last);
    return out;
}
