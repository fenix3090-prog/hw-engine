// HW Engine v27.0 — Стандартная библиотека шаблонов и характеристик для конструктора игр
import { esc, clone } from './utils.js';

export const STANDARD_ATTR_GROUPS = [
    {
        id: 'profile',
        title: 'Профиль и личность',
        icon: 'fa-id-card',
        attrs: [
            { name: 'Описание и возраст', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Возраст, происхождение, профессия, роль и социальный статус.' },
            { name: 'Внешность и параметры', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Рост (см), вес (кг), телосложение, черты лица, волосы, глаза, голос и приметы; для женщин — размер и форма груди (напр. 3/C, форма, упругость), пропорции талии и бёдер; для мужчин — ширина плеч и мускулатура. Указывай конкретные параметры, не общие слова.' },
            { name: 'Характер и мировоззрение', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Стойкие черты характера, принципы, манера речи, личные границы и причины недоверия.' },
            { name: 'Отношение к герою', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Текущее отношение к {{user}} и ключевым персонажам, уровень доверия и его причины.' },
            { name: 'Границы и табу', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Принципы и черты, через которые персонаж не переступит без веских причин.' },
            { name: 'Знания и слепые зоны', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Что персонаж достоверно видел/слышал лично и чего НЕ знает (анти-метагейминг).' },
            { name: 'Тайные цели и мотивы', group: 'Секреты', type: 'text', value: '', hidden: true, rule: 'Скрытые мотивы, планы и секреты персонажа (скрыто от игрока до раскрытия).' },
        ],
    },
    {
        id: 'dynamics',
        title: 'Динамика и состояние',
        icon: 'fa-heart-pulse',
        attrs: [
            { name: 'Состояние и место', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Точная текущая локация, занятие и эмоциональное состояние.' },
            { name: 'Экипировка', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'ТОЛЬКО одежда, обувь, надетая броня/плитник/разгрузка и рюкзак (надето/снято/повреждено). БЕЗ оружия, патронов, приборов и расходников — они в полях ниже.' },
            { name: 'Здоровье и раны', group: 'Динамика', type: 'text', value: 'Здоров.', hidden: false, rule: 'Травмы со сроками заживления, кровопотеря, болезни и физическое состояние.' },
            { name: 'Усталость и потребности', group: 'Динамика', type: 'text', value: 'Бодр.', hidden: false, rule: 'Уровень усталости, голод, жажда, сон, переохлаждение или стресс.' },
            { name: 'Установки и эффекты', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Активные эффекты, статусы, внушения, проклятия или чары в ярлыках [ТИП: ...].' },
            { name: 'Ближайший план', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Текущая задача, расписание и ближайшие намерения.' },
        ],
    },
    {
        id: 'resources',
        title: 'Ресурсы, бой и прогрессия',
        icon: 'fa-shield-halved',
        attrs: [
            { name: 'Ранг и уровень', group: 'Прогрессия', type: 'text', value: '', hidden: false, rule: 'Боевой или магический ранг, уровень, класс и скрытый потолок таланта.' },
            { name: 'Навыки и способности', group: 'Прогрессия', type: 'text', value: '', hidden: false, rule: 'Умения, боевые и ремесленные навыки, способности и ограничения.' },
            { name: 'Оружие и боеприпасы', group: 'Ресурсы', type: 'text', value: '', hidden: false, rule: 'ТОЛЬКО оружие (основное, запасное, холодное), его обвес, точный счётчик магазинов/патронов (напр. 7 маг., 210 патр. 5.56) и износ. НЕ дублировать в Экипировке и Инвентаре.' },
            { name: 'Мана / Энергия', group: 'Ресурсы', type: 'number', value: '100', min: 0, max: 100, hidden: false, rule: 'Текущий запас энергии или маны (0..100); уменьшай при применении способностей.' },
            { name: 'Инвентарь и припасы', group: 'Ресурсы', type: 'text', value: '', hidden: false, rule: 'ТОЛЬКО приборы/электроника (рация, ПНВ, фонари и их батареи с ~ч работы), медицина (IFAK/меднабор и дозы), еда/пайки (шт. · ~дн.), вода (л · ~дн.), карты, инструменты и ключи. БЕЗ дублирования одежды, брони, рюкзака и оружия. Пересчитывай при расходе.' },
            { name: 'Деньги / Казна', group: 'Ресурсы', type: 'text', value: '', hidden: false, rule: 'Наличные, счета, валюта мира и долги.' },
            { name: 'Слава и репутация', group: 'Прогрессия', type: 'text', value: '', hidden: false, rule: 'Известность, репутация среди фракций, подписчики или титулы.' },
        ],
    },
    {
        id: 'intimate',
        title: 'Тело и интим (18+)',
        icon: 'fa-fire',
        attrs: [
            { name: 'Ориентация и предпочтения', group: 'Тело и интим', type: 'text', value: '', hidden: false, rule: 'Ориентация, вкусы, чувствительные зоны и личные предпочтения.' },
            { name: 'Интимная физиология', group: 'Тело и интим', type: 'text', value: '', hidden: false, rule: 'СТРОГО БЕЗ пола, возраста и заглушек («здоров», «анатомически нормальный»). Заполняй реалистичными параметрами сразу при создании карточки: М — член (длина×диаметр см, обхват см, форма), растительность в паху, особенности; Ж — грудь (размер, форма, упругость, ареолы/соски), влагалище/анал и чувствительность, растительность, цикл (день X/28), беременность/лактация (если есть).' },
            { name: 'Интимный опыт', group: 'Тело и интим', type: 'text', value: '', hidden: false, rule: 'Опыт и история близости по партнёрам и форматам.' },
            { name: 'Возбуждение', group: 'Тело и интим', type: 'number', value: '0', min: 0, max: 10, hidden: false, rule: 'Уровень возбуждения 0..10; меняется постепенно от событий сцены.' },
            { name: 'Стыд / Смущение', group: 'Тело и интим', type: 'number', value: '0', min: 0, max: 10, hidden: false, rule: 'Уровень стыда или смущения 0..10.' },
            { name: 'Покорность / Доверие', group: 'Тело и интим', type: 'number', value: '0', min: 0, max: 10, hidden: false, rule: 'Уровень покорности или готовности уступать 0..10.' },
        ],
    },
    {
        id: 'world',
        title: 'Локация, база, предмет и мир',
        icon: 'fa-globe',
        attrs: [
            { name: 'Расположение и облик', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Где находится место, планировка, архитектура и атмосфера.' },
            { name: 'Обитатели и охрана', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Кто контролирует место, патрули, ключевые NPC и уровень угрозы.' },
            { name: 'Запасы и укрепления', group: 'Ресурсы', type: 'text', value: '', hidden: false, rule: 'Запасы базы с точным количеством и автономностью на текущее число людей (еда · ~X дн., вода · ~X дн., топливо · ~X ч/км, батареи · ~X ч, патроны, медикаменты), замки, стены и состояние обороны.' },
            { name: 'Описание и свойства', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Вид, материал, особенности, свойства и стоимость предмета.' },
            { name: 'Владелец и место', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'У кого находится предмет или в какой комнате/тайнике лежит.' },
            { name: 'Прогресс цели', group: 'Основное', type: 'number', value: '0', min: 0, max: 10, hidden: false, rule: 'Прогресс выполнения задачи/квеста от 0 до 10.' },
        ],
    },
];

export const STANDARD_TEMPLATES = [
    {
        id: 'npc_basic',
        icon: 'fa-user',
        title: 'Новый персонаж (NPC) — Базовый',
        desc: 'Универсальный шаблон для любой ролевой игры: профиль, характер, одежда, раны, знания и скрытые планы.',
        template: {
            title: 'Новый персонаж (NPC)',
            target_group: 'Characters',
            name_source: 'имя и роль персонажа',
            trigger: 'Новый именной NPC, союзник, спутник или противник, значимый для сюжета. Не создавай для безымянной массовки.',
            delete_trigger: 'Персонаж погиб или навсегда исчез из сюжета.',
            attributes: [
                { name: 'Описание и возраст', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Возраст, происхождение, роль и статус.' },
                { name: 'Характер и мировоззрение', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Стойкие черты характера, принципы, манера речи и личные границы.' },
                { name: 'Внешность и параметры', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Рост (см), вес (кг), сложение, лицо, волосы, глаза, приметы; для женщин — размер и форма груди, пропорции фигуры; для мужчин — мускулатура и сложение.' },
                { name: 'Отношение к герою', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Отношение к {{user}} и группе, уровень доверия и причины.' },
                { name: 'Состояние и место', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Точная локация, занятие и эмоциональное состояние.' },
                { name: 'Экипировка', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'ТОЛЬКО актуальная одежда, обувь, броня/разгрузка и рюкзак (без дублирования оружия и припасов).' },
                { name: 'Здоровье и раны', group: 'Динамика', type: 'text', value: 'Здоров.', hidden: false, rule: 'Раны, усталость и физическое состояние.' },
                { name: 'Знания и слепые зоны', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Что персонаж видел/слышал лично и чего НЕ знает.' },
                { name: 'Тайные цели и мотивы', group: 'Секреты', type: 'text', value: '', hidden: true, rule: 'Скрытые мотивы и планы персонажа.' },
            ],
        },
    },
    {
        id: 'npc_survival',
        icon: 'fa-person-rifle',
        title: 'Выживший / Боец отряда (Тактика / Постапок)',
        desc: 'Под The Walking Dead и тактическое выживание: оружие, патроны, раны, голод, лояльность и специализация.',
        template: {
            title: 'Выживший / Боец',
            target_group: 'Characters',
            name_source: 'имя и специализация выжившего',
            trigger: 'Новый именной выживший, боец отряда, торговец или рейдер, с которым произошло значимое взаимодействие.',
            delete_trigger: 'Персонаж погиб, обратился или навсегда ушёл из региона.',
            attributes: [
                { name: 'Описание и прошлое', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Возраст, кем был до катастрофы, специализация и роль в группе.' },
                { name: 'Характер и мировоззрение', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Характер, моральный компас, стрессоустойчивость и отношение к чужакам.' },
                { name: 'Внешность и приметы', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Внешность, одежда, шрамы и отличительные детали.' },
                { name: 'Состояние и место', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Точная локация, позиция в строю и психическое состояние.' },
                { name: 'Здоровье, раны и усталость', group: 'Динамика', type: 'text', value: 'Здоров, бодр.', hidden: false, rule: 'Ранения, инфекции, укусы, усталость, голод и жажда.' },
                { name: 'Оружие и боеприпасы', group: 'Ресурсы', type: 'text', value: '', hidden: false, rule: 'ТОЛЬКО основное, запасное и холодное оружие, обвес и точное число магазинов/патронов (не дублировать в других полях).' },
                { name: 'Снаряжение и припасы', group: 'Ресурсы', type: 'text', value: '', hidden: false, rule: 'ТОЛЬКО приборы (рация, ПНВ, фонарь и батареи с ~ч работы), медицина (IFAK/дозы), пайки/еда (шт. · ~дн.), вода (л · ~дн.), карты, инструменты и топливо. БЕЗ дублирования одежды, брони и оружия. Пересчитывай при расходе.' },
                { name: 'Лояльность и скрытые мотивы', group: 'Секреты', type: 'text', value: '', hidden: true, rule: 'Реальная лояльность отряду и {{user}}, скрытые страхи или планы.' },
            ],
        },
    },
    {
        id: 'npc_18',
        icon: 'fa-fire',
        title: 'Персонаж (NPC) — Расширенный (18+ / Психология)',
        desc: 'С группами «Тело и интим», шкалами возбуждения/стыда, границами, одеждой по слоям и эффектами.',
        template: {
            title: 'Персонаж (18+)',
            target_group: 'Characters',
            name_source: 'имя и роль персонажа',
            trigger: 'Значимый именной персонаж, спутник или романтический интерес.',
            delete_trigger: 'Персонаж погиб или навсегда покинул историю.',
            attributes: [
                { name: 'Описание и возраст', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Точный возраст (18+), роль, происхождение и статус.' },
                { name: 'Характер и мировоззрение', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Характер, принципы, манера речи, гордость и личные границы.' },
                { name: 'Внешность и параметры', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Рост (см), вес (кг), фигура, лицо, волосы, глаза; для женщин — размер, форма и упругость груди, пропорции талии и бёдер; для мужчин — плечи и мускулатура.' },
                { name: 'Отношение к герою', group: 'Личность', type: 'text', value: '', hidden: false, rule: 'Чувства, доверие, привязанность, обиды или сопротивление.' },
                { name: 'Состояние и место', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Точная локация и текущее эмоциональное/физическое состояние.' },
                { name: 'Экипировка', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Слои одежды (надето/расстёгнуто/задрано/снято/бельё) и аксессуары.' },
                { name: 'Установки и эффекты', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Активные эффекты, теги [ТИП: ...] и действующие табу.' },
                { name: 'Ориентация и предпочтения', group: 'Тело и интим', type: 'text', value: '', hidden: false, rule: 'Ориентация, чувствительные зоны, вкусы и личные границы.' },
                { name: 'Интимная физиология и опыт', group: 'Тело и интим', type: 'text', value: '', hidden: false, rule: 'СТРОГО БЕЗ пола, возраста и заглушек («здоров», «анатомически нормальный»). Заполняй реалистичными параметрами сразу при создании: М — член (длина×диаметр см, обхват см, форма), растительность, особенности; Ж — грудь (размер, форма, упругость, ареолы/соски), влагалище/анал, растительность, цикл (X/28), беременность/лактация; плюс опыт.' },
                { name: 'Возбуждение', group: 'Тело и интим', type: 'number', value: '0', min: 0, max: 10, hidden: false, rule: 'Уровень возбуждения 0..10.' },
            ],
        },
    },
    {
        id: 'location_base',
        icon: 'fa-fort-awesome',
        title: 'Локация / База / Убежище',
        desc: 'Для укреплённых баз, городов, лагерей, квартир и сюжетных мест с учётом припасов и охраны.',
        template: {
            title: 'Локация / База',
            target_group: 'Локации',
            name_source: 'название места или базы',
            trigger: 'Значимая посещённая локация, убежище, база, район или здание.',
            delete_trigger: 'Временная стоянка полностью покинута или уничтожена.',
            attributes: [
                { name: 'Расположение и облик', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Где находится, планировка, входы/выходы и атмосфера.' },
                { name: 'Обитатели и охрана', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Кто здесь живёт или дежурит, лидеры и уровень опасности.' },
                { name: 'Запасы и укрепления', group: 'Ресурсы', type: 'text', value: '', hidden: false, rule: 'Оборона, замки, оставленные вещи и запасы с точным количеством и автономностью (еда · ~дн., вода · ~дн., топливо · ~л/~ч, батареи · ~ч, патроны, медикаменты).' },
                { name: 'Статус и события', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Последствия визитов {{user}}, слухи и изменения.' },
            ],
        },
    },
    {
        id: 'item_gear',
        icon: 'fa-toolbox',
        title: 'Важный предмет / Снаряжение / Артефакт',
        desc: 'Уникальное оружие, артефакты, ключи, транспортные средства или памятные вещи.',
        template: {
            title: 'Важный предмет',
            target_group: 'Предметы',
            name_source: 'название предмета',
            trigger: 'Уникальный, сюжетно важный, редкий или памятный предмет, оружие или артефакт.',
            delete_trigger: 'Предмет уничтожен или утрачен навсегда.',
            attributes: [
                { name: 'Описание и свойства', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Внешний вид, материал, свойства, чары или характеристики.' },
                { name: 'Владелец и место', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'У кого находится или где хранится.' },
                { name: 'Состояние и заряд', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Прочность, заряд, боезапас, дозы и исправность.' },
            ],
        },
    },
    {
        id: 'quest_goal',
        icon: 'fa-compass',
        title: 'Задание / Цель / Контракт',
        desc: 'Сюжетные квесты, контракты, расследования, долги и сроки выполнения.',
        template: {
            title: 'Задание / Цель',
            target_group: 'Quests',
            name_source: 'название цели или задания',
            trigger: 'Новая сюжетная цель, контракт, расследование, долг или важное обещание.',
            delete_trigger: 'Задание отменено или окончательно закрыто и больше не актуально.',
            attributes: [
                { name: 'Суть и условия', group: 'Основное', type: 'text', value: '', hidden: false, rule: 'Что нужно сделать, заказчик, награда и риски.' },
                { name: 'Прогресс', group: 'Основное', type: 'number', value: '0', min: 0, max: 10, hidden: false, rule: 'Прогресс выполнения от 0 до 10.' },
                { name: 'Срок и последствия', group: 'Основное', type: 'text', value: '', hidden: false, rule: 'Дедлайн и что случится при провале.' },
            ],
        },
    },
    {
        id: 'vehicle_companion',
        icon: 'fa-truck-monster',
        title: 'Транспорт / Корабль / Существо',
        desc: 'Внедорожник в постапокалипсисе, звездолёт, питомец, голем или дрон.',
        template: {
            title: 'Транспорт / Существо',
            target_group: 'Спутники и творения',
            name_source: 'название транспорта или существа',
            trigger: 'Рабочий транспорт отряда, корабль, приручённый зверь, дрон или созданное существо.',
            delete_trigger: 'Уничтожено, брошено навсегда или погибло.',
            attributes: [
                { name: 'Вид и характеристики', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Тип, модель или порода, броня, вместимость и особенности.' },
                { name: 'Состояние и место', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Где находится сейчас, целостность, поломки или раны.' },
                { name: 'Топливо / Энергия / Груз', group: 'Ресурсы', type: 'text', value: '', hidden: false, rule: 'Точный остаток топлива/энергии с оценкой запаса хода (напр. «Бензин: 12 л · ~90 км / ~1.5 ч») и груз в багажнике/трюме с количеством и автономностью (пайки · ~дн., вода · ~л/~дн., батареи · ~ч).' },
                { name: 'Привязка и команды', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'Владелец, текущий приказ или статус охраны.' },
            ],
        },
    },
    {
        id: 'clue_doc',
        icon: 'fa-file-lines',
        title: 'Улика / Документ / Записка',
        desc: 'Для детективов, интриг и лора: письма, контракты, дневники, аудиозаписи и улики.',
        template: {
            title: 'Записки, записи, книги',
            target_group: 'Предметы',
            name_source: 'название документа или улики',
            trigger: 'Найденная записка, документ, книга, письмо, файл или важная улика.',
            delete_trigger: 'Уничтожено или утрачено без возможности восстановления.',
            attributes: [
                { name: 'Название', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Точное или условное название документа/улики.' },
                { name: 'Краткое описание содержимого', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Ключевые факты, имена, даты и смысл.' },
                { name: 'Автор или источник', group: 'Профиль', type: 'text', value: '', hidden: false, rule: 'Кто создал или где найдено.' },
                { name: 'Владелец и место', group: 'Динамика', type: 'text', value: '', hidden: false, rule: 'У кого находится сейчас.' },
            ],
        },
    },
];

export async function openTemplateCatalogDialog(c, W, onChanged) {
    const root = document.createElement('div');
    root.className = 'hw-ed';
    const existingTitles = new Set((W.templates || []).map(t => String(t.title || '').trim().toLowerCase()));
    root.innerHTML = `<h3><i class='fa-solid fa-layer-group'></i> Стандартные шаблоны сущностей</h3>`
        + `<p class='hw-ed-note'>Отметьте нужные шаблоны — они добавятся в текущий сценарий со всеми полями и готовыми правилами для технической модели.</p>`
        + `<div class='hw-st-grid'>`
        + STANDARD_TEMPLATES.map((item, idx) => {
            const exists = existingTitles.has(item.template.title.toLowerCase());
            return `<label class='hw-st-card' style='cursor:pointer'>`
                + `<div class='hw-st-card-hd'><b><input type='checkbox' data-tc='${idx}' style='margin-right:6px'><i class='fa-solid ${item.icon}'></i> ${esc(item.title)}</b><span class='hw-ws-bdg'>${item.template.attributes.length} пол.</span></div>`
                + `<p>${esc(item.desc)}${exists ? ' <i>(похожий уже есть)</i>' : ''}</p>`
                + `</label>`;
        }).join('')
        + `</div>`;
    const ok = await c.callGenericPopup(root, c.POPUP_TYPE.CONFIRM, '', { wide: true, large: true, allowVerticalScrolling: true, okButton: 'Добавить выбранные', cancelButton: 'Отмена' });
    if (!ok) return 0;
    const picked = [...root.querySelectorAll('input[data-tc]:checked')].map(el => STANDARD_TEMPLATES[Number(el.dataset.tc)]).filter(Boolean);
    if (!picked.length) return 0;
    let added = 0;
    for (const item of picked) {
        const tpl = clone(item.template);
        tpl._o = tpl.target_group;
        tpl.attributes = tpl.attributes.map(a => ({ ...a, min: a.min ?? null, max: a.max ?? null, _o: a.name }));
        W.templates.push(tpl);
        added++;
    }
    if (added && typeof onChanged === 'function') onChanged(added);
    return added;
}

export async function openAttrCatalogDialog(c, targetAttrs, onChanged) {
    const root = document.createElement('div');
    root.className = 'hw-ed';
    const existingNames = new Set((targetAttrs || []).map(a => String(a.name || '').trim().toLowerCase()));
    root.innerHTML = `<h3><i class='fa-solid fa-list-check'></i> Стандартная библиотека характеристик</h3>`
        + `<p class='hw-ed-note'>Выберите отдельные характеристики или целые группы — каждое поле добавится с готовым разделом и правилом для технической модели.</p>`
        + STANDARD_ATTR_GROUPS.map((grp, gi) =>
            `<div class='hw-diff-card' style='margin-bottom:8px'>`
            + `<div class='hw-diff-hd'><b><i class='fa-solid ${grp.icon}'></i> ${esc(grp.title)}</b>`
            + `<button type='button' class='hw-cmd-btn' data-acgrp='${gi}'>Выбрать группу</button></div>`
            + `<div class='hw-mod-grid' style='margin-top:6px'>`
            + grp.attrs.map((a, ai) => {
                const has = existingNames.has(a.name.toLowerCase());
                return `<label class='checkbox_label' title='${esc(a.rule)}' style='${has ? 'opacity:0.55' : ''}'>`
                    + `<input type='checkbox' data-acg='${gi}' data-aca='${ai}'${has ? ' disabled' : ''}>`
                    + `<span><b>${esc(a.name)}</b>${a.type === 'number' ? ' <small>(шкала)</small>' : ''}${a.hidden ? ' <small>(скрыто)</small>' : ''}${has ? ' <small>✓ есть</small>' : ''}</span>`
                    + `</label>`;
            }).join('')
            + `</div></div>`
        ).join('');

    root.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-acgrp]');
        if (!btn) return;
        const gi = btn.dataset.acgrp;
        const boxes = [...root.querySelectorAll(`input[data-acg='${gi}']:not(:disabled)`)];
        const allChecked = boxes.length && boxes.every(b => b.checked);
        boxes.forEach(b => { b.checked = !allChecked; });
    });

    const ok = await c.callGenericPopup(root, c.POPUP_TYPE.CONFIRM, '', { wide: true, large: true, allowVerticalScrolling: true, okButton: 'Добавить поля', cancelButton: 'Отмена' });
    if (!ok) return 0;
    let added = 0;
    root.querySelectorAll('input[data-acg]:checked').forEach(el => {
        const grp = STANDARD_ATTR_GROUPS[Number(el.dataset.acg)];
        const attr = grp?.attrs?.[Number(el.dataset.aca)];
        if (!attr) return;
        if (existingNames.has(attr.name.toLowerCase())) return;
        targetAttrs.push({
            group: attr.group || 'Профиль',
            name: attr.name,
            type: attr.type === 'number' ? 'number' : 'text',
            value: attr.value ?? '',
            rule: attr.rule ?? '',
            hidden: !!attr.hidden,
            min: attr.type === 'number' ? (attr.min ?? 0) : null,
            max: attr.type === 'number' ? (attr.max ?? 10) : null,
        });
        existingNames.add(attr.name.toLowerCase());
        added++;
    });
    if (added && typeof onChanged === 'function') onChanged(added);
    return added;
}
