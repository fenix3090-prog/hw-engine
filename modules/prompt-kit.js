// Компонуем только контекст HW. Не меняем историю чата, пресет и сторонние сообщения.
const flat=x=>String(x??'').trim().replace(/\s+/g,' ');
export function blocks(...items){
    const out=[],seen=new Set();
    for(const v of items.flat(Infinity)){
        if(typeof v!=='string')continue;
        const key=flat(v);
        if(!key||seen.has(key))continue;
        seen.add(key);out.push(v.trim());
    }
    return out.join('\n');
}
const shortHints=new Map([
    ['Возраст, происхождение, роль и социальный статус.','возраст с точностью источника, происхождение, роль, статус'],
    ['Стойкие черты характера, принципы, манера речи, личные границы и причины недоверия.','Стойкие черты, принципы, речь, границы, причины недоверия'],
    ['Подтверждённые визуальные признаки, телосложение, лицо, волосы, отличительные черты.','видимые приметы, телосложение, лицо, волосы'],
    ['Текущее отношение к {{user}} и другим персонажам, доверие и причины.','к {{user}} и другим, доверие, причины'],
    ['Точная текущая локация, занятие и эмоциональное состояние.','текущее место, занятие, эмоции'],
    ['Что персонаж видел/слышал лично и чего достоверно НЕ знает.','личный опыт и чего НЕ знает'],
    ['Актуальная одежда, снаряжение и оружие.','одежда, снаряжение, оружие сейчас']
]);
export function templateProtocol(templates,baseTemplates,compact){
    const rules=new Map();
    const lines=[];
    for(const t of templates){
        const builtIn=baseTemplates.find(b=>b.title===t.title&&b.target_group===t.target_group);
        const attrs=t.attributes||[];
        const fields=attrs.map(a=>{
            let r=flat(a.rule);
            const tag=a.type==='number'&&a.max!=null?' ['+(a.min??0)+'..'+a.max+']':'';
            if(r){
                const k=JSON.stringify([t.target_group,a.name,r]);
                if(rules.has(k))r='';
                else{
                    rules.set(k,true);
                    // Stock hints may be shortened, never silently marked as sent.
                    // Custom templates with the same title but different rules pass through intact.
                    if(compact&&builtIn?.attributes?.some(b=>b.name===a.name&&flat(b.rule)===r))
                        r=shortHints.get(r)||r;
                }
            }
            return a.name+tag+(r?' ('+r+')':'');
        });
        lines.push('• '+t.title+' → '+t.target_group+(t.name_source?' · имя — '+flat(t.name_source):'')+
            (t.trigger?' · '+flat(t.trigger):'')+(t.delete_trigger?' Удаление — '+flat(t.delete_trigger):'')+'\n  '+fields.join(' | '));
    }
    return {text:blocks(lines),rules};
}
export function turnProtocol({s,templates,clock,chronicle,skills,mechanics,extra}){
    return blocks(
        'УЧЁТ · Верни один JSON без Markdown. Отделяй совершившееся в ответе от просьб, планов и гипотез игрока. Неизменные поля и пустые команды опускай.',
        clock?'time и log обязательны. Установи дату и время по фактам из контекста мира.': 'time и log обязательны. time — конец действия в формате ГГГГ-ММ-ДД ЧЧ:ММ. Не переводи часы назад. Если минута не сменилась, сохрани её.',
        'log — короткий фактический итог с последствиями. log_who — массив имён свидетелей, log_imp — важность 1–5.'+(s.embAiTags===false?'':' log_tags — 3–6 тем без имён.'),
        'loc — адрес героя, present — массив имён NPC в одной сцене с героем ([] если один), mood — calm|tense|action|sad|mystery|romantic|joyful|horror.',
        'Карточки · точные имена и поля. "set":{"Имя":{"Поле":"актуальное значение целиком"}}. Сохрани остальные факты, метки и достоверные числа. Правь отдельную деталь через {"replace":["уникальная точная старая фраза","новая фраза"]}. Для добавления факта допустимо {"append":"новый факт"}.',
        'Новые значимые сущности из сцены внеси в "create":[{"name":"имя","group":"группа","template":"название шаблона","attributes":{"Поле":"подтверждённое значение"}}]. Отдельная карточка на каждого именного участника, уникальную вещь и открытое важное место. Заполни все известные поля по шаблону. Не выдумывай неизвестное. Не создавай массовку и дубли.',
        'Новое имя или прозвище известного персонажа → "rename":{"старое":"новое"}, сохрани фамилию и номер. "delete":["точное имя"] только по явной окончательной утрате. Уход, передача, хранение меняют место и владельца. Для вещи holder — носитель, locKey — место. Книга или документ использует свой шаблон. Способность без физического носителя не вещь.',
        'Знания · "npc_knows":[{"who":"NPC","fact":"новый подтверждённый факт"}]. Упоминание не даёт знания.',
        'Сроки · "timers":{"set":[{"name":"срок","until":"ГГГГ-ММ-ДД ЧЧ:ММ","note":"условия"}],"remove":["закрытый срок"]}. Без дублей фаз действующих эффектов.',
        s.modSim!==false?'При изменениях weather (id, temp, note), eco (supplies), factions (список с name, rep, note), rumors (строки), "quests":[{"name":"задание","status":"active|done|failed","addStep":"шаг","doneStep":"выполненный шаг","due":"ГГГГ-ММ-ДД ЧЧ:ММ"}]. Для принятого нового задания укажи active и первый шаг. Не открывай завершённые без основания.':'',
        s.canonGuard?'Если ответ противоречит любой подтверждённой характеристике без события, не меняй поле и не разноси ошибку в память. Дай "conflicts":[{"name":"карточка","field":"поле","was":"цитата поля","quote":"цитата ответа"}]. Обычные изменения и уточнения идут в set.':'',
        chronicle,skills,mechanics,extra,'ШАБЛОНЫ · название → группа и поля',templates);
}
// Remove only complete repeating lines inside a single attribution boundary.
// Identical facts belonging to two different people must be retained.
export function cleanSections(value){
    const out=[];
    for(const block of String(value||'').split(/\n{2,}/u)){
        const key=block.trim();
        if(!key)continue;
        const lines=key.split('\n');
        const card=key.startsWith('### ');
        const local=new Set();
        out.push(lines.filter(line=>{
            const text=line.trim();
            if(card&&/^-\s+[^:\n]{1,85}:\s*$/u.test(line)&&!lines.some(v=>v.startsWith(' ')&&v.trim()))return false;
            if(!card||text.length<26||!/^-\s/u.test(line))return true;
            if(local.has(text))return false;
            local.add(text);return true;
        }).join('\n'));
    }
    return out.length?(String(value).startsWith('\n')?'\n':'')+out.join('\n\n'):'';
}
