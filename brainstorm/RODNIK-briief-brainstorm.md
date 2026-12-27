# RODNIK: техническое и продуктовое исследование

## Решение по первому сценарию

RODNIK не стоит начинать ни как «ещё одно большое генеалогическое дерево», ни как полностью автономный голосовой AI-сервис. Наиболее сильный первый сценарий — **минимальное семейное дерево + приглашение родственника + безопасное присоединение к уже созданной карточке + голосовое заполнение профиля как ускоритель + первое объяснимое пересечение по учёбе/работе/месту**.

Это объединяет две гипотезы из брифа:

1. дерево создаёт семейный сетевой эффект и повод пригласить второго человека;
2. голос снижает трение заполнения профиля;
3. социальные слои дают RODNIK отличие от обычных генеалогических сервисов;
4. полезность может появиться уже при двух активных родственниках, тогда как полноценный поиск одноклассников и коллег требует намного большей плотности данных.

У конкурентов уже хорошо реализованы дерево, совместная работа, фото и семейные воспоминания. MyHeritage поддерживает совместные семейные сайты, фото, документы, события и механизмы сопоставления; Ancestry позволяет приглашать редакторов дерева и разделяет публичные, приватные и неиндексируемые деревья; FamilySearch сочетает общее дерево с Memories — фото, историями, документами и аудио. Поэтому просто «дерево + альбом» не является достаточно сильной дифференциацией. citeturn718954search3turn718954search28turn718954search2

Сильная продуктовая формула RODNIK выглядит так:

> **«Расскажи о себе обычным голосом → получи семейную и жизненную хронологию → пригласи родственника → вместе уточните историю → увидьте реальные пересечения поколений, мест, школ и организаций».**

При этом пересечение должно быть **выводом из событий**, а не новым постоянным ребром между каждой парой людей. Если 10 000 человек учились в одном университете, создание всех парных связей потребовало бы порядка 50 млн рёбер. Вместо этого Person связывается с Participation/Event/Organization, а «возможное пересечение» вычисляется по организации, месту и временному интервалу. PostgreSQL нативно поддерживает range types и оператор пересечения `&&`, а GiST/SP-GiST могут индексировать такие запросы. citeturn304179search6

**Главное архитектурное решение:** не моделировать RODNIK как «одно большое дерево». Ядром должна стать система **утверждений о людях, событиях и участиях**, из которой строятся разные проекции графа.

Например:

```text
Person
  │
  ├── Assertion ── birth_place ──> Place
  ├── Assertion ── parent_of ────> Person
  │
  ├── Participation ─────────────> EducationOccurrence
  │                                 │
  │                                 └── School
  │
  ├── Participation ─────────────> EmploymentOccurrence
  │                                 │
  │                                 └── Organization
  │
  ├── Participation ─────────────> ResidenceOccurrence ──> Place
  │
  └── Participation ─────────────> HobbyOccurrence ──────> Community
```

Один и тот же набор фактов можно показать как:

- родословную;
- граф учёбы;
- граф работы;
- граф миграции;
- граф увлечений;
- временную шкалу;
- карту;
- «где наши жизни пересекались»;
- семейную книгу.

Это существенно лучше, чем поддерживать пять независимых типов графов с дублирующимися данными.

**Рекомендация для 12-недельного MVP:** не строить полноценный глобальный social discovery, чат, realtime voice agent, Neo4j, собственный поисковый движок или глобальное разрешение идентичностей. Строить компактный modular monolith на PostgreSQL с правильной моделью данных и прав, а сложность добавлять только по измеримым сигналам.

## Модель продукта и системная архитектура

**Ключевые сущности.** Минимальное ядро должно отделять человека от аккаунта. Один Person может существовать без пользователя, у одного Account может быть разрешение редактировать несколько Person, а права на конкретные факты не должны автоматически вытекать из родства.

| Сущность | Назначение |
|---|---|
| `Account` | аутентифицированный пользователь |
| `Person` | человек как объект истории; не равен аккаунту |
| `FamilySpace` | приватное пространство семьи |
| `Membership` | роль пользователя в FamilySpace |
| `PersonClaim` | безопасное связывание аккаунта с существующей Person |
| `Assertion` | утверждение: субъект, предикат, объект/значение |
| `RelationshipAssertion` | родство, знакомство, опека и другие Person↔Person отношения |
| `EventOccurrence` | учёба, работа, проживание, событие, кружок, проект |
| `Participation` | участие человека в EventOccurrence с ролью и периодом |
| `Entity` | школа, университет, предприятие, клуб, организация |
| `Place` | населённый пункт/регион с историческими именами |
| `Source` / `Citation` | происхождение сведения |
| `MediaAsset` | оригинал фото/аудио/документа |
| `MediaDerivative` | превью, реставрация, транскрипция, AI-версия |
| `VisibilityPolicy` | кому разрешён факт/объект |
| `Proposal` | предложенное изменение |
| `MergeCase` | потенциальный дубль и решение о слиянии |
| `AuditEvent` | неизменяемый журнал значимых изменений |

Модель `Assertion` желательно строить ближе к модели доказуемых утверждений, чем к обычным колонкам `Person.birth_city`, `Person.job`. Хороший концептуальный ориентир — Wikibase: statement состоит из claim, qualifiers, references и rank и допускает конкурирующие утверждения. Это полезно именно для генеалогии, где «родился в 1941» и «родился в 1942» могут одновременно существовать как две версии до разрешения конфликта. citeturn904155search0turn904155search1

Для RODNIK я бы добавил к каждому Assertion:

```text
subject
predicate
object | scalar_value
valid_from / valid_to
asserted_by
source
confidence_class
status = draft | proposed | accepted | disputed | superseded
visibility
created_at
supersedes_assertion_id
```

Не следует полагаться на числовую «уверенность LLM» как на вероятность. Она может быть сохранена как диагностический сигнал, но пользовательское решение должно опираться на provenance, подтверждение и тип источника.

**Дополнительные графовые слои.** Помимо обязательных родства, учёбы, работы, географии и увлечений, я бы приоритизировал:

| Слой | Приоритет | Причина |
|---|---:|---|
| Семейные события: свадьбы, похороны, встречи | высокий | связывают поколения и медиа |
| Фото/видео-соприсутствие | высокий | естественная точка совместного расследования |
| Проекты и волонтёрство | средний-высокий | полезно вне формальной работы |
| Учителя/наставники | средний | создаёт интересные межпоколенческие связи |
| Военная/государственная служба | средний | исторически полезно, но чувствительно |
| Языки | средний | полезно для диаспоры и поиска историй |
| Религиозные/общинные связи | низкий для MVP | чувствительные данные; только explicit opt-in |
| Медицинские/генетические данные | не включать | резко увеличивают правовые и этические риски |
| Точный адрес проживания | не включать | достаточно города/района/периода |

**Типы результата пересечения должны быть формально различны:**

```text
SHARED_ENTITY
"оба связаны с Таджикским техническим университетом"

TEMPORAL_OVERLAP
"учились в одном университете в пересекающиеся годы"

POSSIBLE_ENCOUNTER
"возможное пересечение: один факультет, 2007–2009"

CONFIRMED_ACQUAINTANCE
"оба пользователя подтвердили, что были знакомы"
```

Последний статус должен появляться только как явное утверждение. Фамилия, город, школа или период никогда не должны автоматически превращаться в родство или знакомство.

**Почему PostgreSQL, а не Neo4j на старте.** PostgreSQL уже даёт recursive CTE для обходов и иерархий, range types для временных пересечений и `pg_trgm` с GiST/GIN для fuzzy matching имён. citeturn304179search7turn304179search6turn304179search1 Neo4j силён в path-oriented запросах и имеет специализированные shortest-path механизмы, но в MVP это добавляет вторую модель хранения, синхронизацию и дополнительную операционную поверхность. citeturn304179search0turn304179search13

Поэтому:

```text
Browser / PWA
      │
      ▼
SSR Web App
      │
      ▼
Modular Monolith API
 ├─ Identity / Auth
 ├─ Families
 ├─ Persons / Assertions
 ├─ Events / Participation
 ├─ Privacy / Authorization
 ├─ Search / Matching
 ├─ AI Interview
 ├─ Media
 └─ Export / Import
      │
 ┌────┴─────────────┐
 ▼                  ▼
PostgreSQL       S3-compatible storage
 │
 ├─ recursive CTE
 ├─ range indexes
 ├─ pg_trgm
 └─ outbox/jobs
      │
      ▼
Worker queue
 ├─ transcription
 ├─ AI extraction
 ├─ thumbnails
 ├─ GEDCOM
 └─ PDF/book generation
```

**Предлагаемый минимальный стек:** Python modular monolith на Django + Django REST Framework либо FastAPI, PostgreSQL, S3-compatible storage, Redis/queue только когда появляется реальная асинхронная нагрузка, Docker, Vue/Nuxt или SvelteKit на frontend, Cytoscape.js для типизированных интерактивных графов и специализированная древовидная раскладка для pedigree. Выбор Django против FastAPI и Vue против Svelte — в первую очередь вопрос навыков команды; для проекта такого размера стоимость смены знакомого стека обычно важнее теоретической разницы фреймворков.

Cytoscape.js специально предназначен для интерактивных графов в вебе и мобильных браузерах; его документация содержит настройки производительности, включая `pixelRatio`. Авторы Cytoscape отдельно рекомендуют не пытаться одновременно отображать весь огромный граф, а выдавать пользователю релевантный подграф под конкретный вопрос. citeturn422686search6turn422686search28 Для pedigree можно использовать D3 tree/tidy-tree, а для DAG-подобных экранов — Dagre или ELK/elkjs. D3 предоставляет tidy tree layout, Dagre — client-side directed layout под MIT, а elkjs переносит алгоритмы Eclipse Layout Kernel в JavaScript. citeturn422686search11turn422686search0turn422686search1

На мобильном не нужно отображать «всё дерево». Режим по умолчанию:

```text
центральный человек
+ родители/дети/партнёры
+ 1 дополнительный уровень
+ свернутые счётчики ветвей
+ фильтр слоя
+ догрузка по tap
```

Это одновременно уменьшает визуальный шум, трафик, стоимость layout и риск случайного раскрытия закрытых ветвей.

**Когда добавлять отдельную graph DB.** Не по количеству пользователей, а по профилированным запросам. Предлагаемый инженерный trigger, являющийся гипотезой, а не внешним стандартом:

- после индексов, closure/materialized projections и кэширования permission-aware 3–6-hop запросы стабильно превышают примерно 500–800 мс P95;
- path queries становятся заметной долей CPU БД;
- команда регулярно поддерживает сложные recursive CTE именно ради пользовательских сценариев;
- Graph projection можно построить без дублирования авторитетной модели прав.

Тогда Neo4j можно использовать как производную read-model, а не authoritative storage.

**Когда добавлять поисковый движок.** Аналогично: сначала PostgreSQL `pg_trgm` и нормализованные alias-таблицы. Отдельный OpenSearch/Meilisearch имеет смысл после измеренного ухудшения multilingual relevance/latency или когда индексируемый корпус достигает масштаба, где ranking, synonyms, transliteration и faceting начинают занимать непропорционально много кода.

**GEDCOM.** GEDCOM 7.0.18 является актуальной опубликованной версией спецификации FamilySearch на момент проверки; формат поддерживает механизм extensions, однако принимающая система может не понимать семантику нестандартных расширений. citeturn248998search6turn393825view0 Поэтому GEDCOM должен быть **адаптером переносимости родословной**, а не внутренним форматом RODNIK. Полный backup должен иметь собственный документированный JSON/ZIP-формат, включающий ACL, provenance, proposals, merge history, social graph и media metadata.

Прямые первичные источники: [FamilySearch GEDCOM](https://gedcom.io/specifications/), [PostgreSQL recursive queries](https://www.postgresql.org/docs/current/queries-with.html), [PostgreSQL range types](https://www.postgresql.org/docs/current/rangetypes.html), [PostgreSQL pg_trgm](https://www.postgresql.org/docs/current/pgtrgm.html), [Neo4j shortest paths](https://neo4j.com/docs/cypher-manual/current/patterns/shortest-paths/), [Cytoscape.js](https://js.cytoscape.org/), [Dagre](https://github.com/dagrejs/dagre), [elkjs](https://github.com/kieler/elkjs).

**Собственное ядро против OSS.** Gramps Web уже предлагает collaborative genealogy, источники, citations, media, GEDCOM/Gramps XML и web frontend; его backend/API и frontend публикуются под AGPL-3.0. citeturn248998search0turn248998search1 webtrees — зрелый genealogy web application под GPL-3.0-or-later, с несколькими деревьями, privacy settings, модулями и GEDCOM. citeturn248998search2

Для RODNIK они полезны как:

- эталон edge cases родословной;
- источник идей UX;
- средство проверки GEDCOM interoperability;
- потенциальный быстрый прототип чисто генеалогического сценария.

Но социальные события, cross-layer projections, event participation, reversible identity resolution и fact-level privacy являются достаточно фундаментальными, чтобы **собственное ядро было более подходящим долгосрочным вариантом**. Использование или модификация AGPL/GPL-кода внутри коммерческого продукта требует отдельного лицензионного анализа; я бы не строил архитектуру на предположении, что copyleft-обязательства «как-нибудь обойдут».

## Расширенное досье функций по сложности

Шкала ниже оценивает **инженерную неопределённость и связанность**, а не только количество экранов.

| Уровень | Характер задачи | Типичная трудоёмкость |
|---|---|---:|
| 1 | локальный CRUD/UI, мало зависимостей | 0.5–3 чел.-дня |
| 2 | детерминированный workflow нескольких сущностей | 2–6 |
| 3 | cross-module логика, миграции, права или сложный UX | 5–15 |
| 4 | AI/алгоритмы/масштаб/безопасность с неопределённостью | 10–30 |
| 5 | исследовательская, adversarial или multi-market задача | 20–60+ |

Оценки относятся к production-capable первой версии при уже существующих общих компонентах. Они **не складываются напрямую в календарный срок**: auth, design system, тестовая инфраструктура, media pipeline и ACL многократно переиспользуются.

| ID | Функция и сценарий | Данные / что заложить | Минимум → развитая версия | Узкие места, edge cases и приёмка | Сложн. | Труд, чел.-дни / увер. | Этап | Переменный OPEX |
|---|---|---|---|---|---:|---:|---|---|
| F01 | Регистрация/вход | Account, session | email/OTP → passkeys/social login | rate-limit, recovery; пользователь стабильно восстанавливает доступ | 1 | 2–4 / H | MVP | низкий |
| F02 | Создать семейное пространство | FamilySpace | одно пространство → несколько пространств | tenant isolation; данные семьи A недоступны B | 1 | 1–2 / H | MVP | ≈0 |
| F03 | Карточка человека | Person | имя+год → богатый профиль | living/deceased/unknown dates | 1 | 2–3 / H | MVP | ≈0 |
| F04 | Варианты имени | PersonName | ручные aliases → языки/скрипты/источники | Петров/Petrov/Петровъ; ни один alias не теряется | 1 | 1–3 / H | MVP | ≈0 |
| F05 | Ручное родство | RelationshipAssertion | parent/partner/child → расширенные типы | циклы и неправильные роли; валидатор ловит очевидные инварианты | 1 | 2–3 / H | MVP | ≈0 |
| F06 | Ручная учёба | Participation, Entity | свободный текст → нормализованная школа | неизвестный факультет/период; черновик сохраняется без полного справочника | 1 | 1–3 / H | MVP | ≈0 |
| F07 | Ручная работа | Participation | org+period → dept/project | неполные даты; год без месяца допустим | 1 | 1–3 / H | MVP | ≈0 |
| F08 | Проживание | ResidenceOccurrence, Place | город+период → миграционная цепочка | не собирать адрес по умолчанию | 1 | 1–2 / H | MVP | ≈0 |
| F09 | Увлечения | HobbyOccurrence | tag → клуб/секция/событие | неоднозначные labels | 1 | 1–2 / H | MVP | ≈0 |
| F10 | Privacy presets | VisibilityPolicy | private/family → custom grants | default-deny; новый факт не становится public | 1 | 2–4 / M | MVP | ≈0 |
| F11 | Пригласительная ссылка | Invite | token+TTL → role-aware invite | повторное использование/утечка; revoke действует немедленно | 1 | 2–4 / H | MVP | почта/SMS |
| F12 | Загрузка оригинала фото | MediaAsset | upload → resumable/checksum | EXIF, большие файлы; оригинал неизменяем | 1 | 2–4 / H | MVP | storage |
| F13 | Хронология | Assertion/Event | список → фильтры/группировка | частичные даты | 1 | 2–4 / H | MVP | ≈0 |
| F14 | Журнал значимых изменений | AuditEvent | create/update/delete → diff/event sourcing subset | нельзя тихо переписать источник | 1 | 2–4 / M | MVP | storage |
| F15 | Pedigree view | graph projection | 2 поколения → lazy expansion | повторные браки; мобильная читаемость | 2 | 4–7 / M | MVP | ≈0 |
| F16 | Источник факта | Source/Citation | текст/URL → документ+страница | один источник для нескольких facts | 2 | 3–5 / H | MVP | storage |
| F17 | Claim существующего Person | PersonClaim | invite token → verified claim | злоумышленник не присваивает чужую карточку | 2 | 4–8 / M | MVP | ≈0 |
| F18 | Семейные роли | Membership | owner/editor/viewer → per-person grants | отзыв доступа должен каскадировать | 2 | 3–6 / M | MVP | ≈0 |
| F19 | Proposal/approval | Proposal | предложить факт → approve/reject/dispute | параллельные изменения | 2 | 4–7 / M | MVP+ | ≈0 |
| F20 | Проекции education/work/residence | Participation | отдельные вкладки → типизированный graph explorer | один факт не дублируется | 2 | 4–8 / M | MVP | ≈0 |
| F21 | Пересечение периодов | range index | exact overlap → uncertain interval reasoning | `2004–?`; результат объясним | 2 | 3–6 / H | MVP | ≈0 |
| F22 | Базовый поиск дублей | names, dates, places | pg_trgm candidate → weighted evidence | однофамильцы; никогда auto-merge | 2 | 4–7 / M | Pilot | DB CPU |
| F23 | Reversible merge | MergeCase | merge aliases → full undo | ссылки/ACL/provenance не теряются | 2 | 5–9 / M | Pilot | ≈0 |
| F24 | Thumbnail/media derivatives | MediaDerivative | async resize → multiple formats | derivative не заменяет original | 2 | 3–5 / H | MVP | CPU/storage |
| F25 | Голосовое воспоминание | AudioAsset | record/upload → transcript | permission/retention/delete | 2 | 3–6 / M | MVP+ | ASR/storage |
| F26 | Basic GEDCOM import | GEDCOM adapter | people+families → mapping report | unknown tags/duplicates | 2 | 5–9 / M | Pilot | ≈0 |
| F27 | Basic GEDCOM export | GEDCOM adapter | genealogy subset → documented omissions | round-trip report | 2 | 4–7 / M | Pilot | ≈0 |
| F28 | Карта миграций | Place+Residence | city markers → animated route | геокодер/исторические названия | 2 | 4–8 / M | Pilot | maps API |
| F29 | Объяснение родства | recursive traversal | shortest kin path → multiple paths/common ancestor | pedigree collapse; текст объясним | 3 | 7–14 / M | Pilot | DB CPU |
| F30 | Усыновление/опека/повторные браки | relationship types | базовые relation types → temporal/legal qualifiers | нельзя считать adoption biological | 3 | 6–12 / M | Pilot | ≈0 |
| F31 | Справочник школ/организаций | EntityAlias | пользовательский текст → canonical entity | филиалы, переименования, одинаковые названия | 3 | 8–15 / L | Pilot | moderation |
| F32 | Усиленный invite/claim security | token, audit | TTL/revoke → risk scoring/re-auth | forwarded invitation | 3 | 5–10 / M | Pilot | ≈0 |
| F33 | Права на уровне факта/ребра | VisibilityPolicy | object ACL → fact-level inherited policy | paths/counts могут раскрывать закрытый факт | 3 | 10–18 / M | Pilot | CPU |
| F34 | Opt-in cross-tree discovery | SearchGrant | внутри семьи → разрешённый global candidate search | пользователь не должен обнаруживаться без opt-in | 3 | 8–15 / M | Later pilot | search |
| F35 | Privacy-safe search projection | SearchDocument | authorized document → index-time ACL + query check | stale ACL/index | 3 | 8–16 / L | Later | index |
| F36 | Batch AI voice onboarding | audio, transcript, DraftProfile | ASR→JSON→review → conversational state | hallucination/corrections | 3 | 8–15 / M | MVP | AI |
| F37 | Поправки и provenance AI | Assertion supersession | «нет, это брат» → explicit correction graph | старая версия не исчезает | 3 | 6–12 / M | MVP | AI |
| F38 | Объяснение overlap | Evidence | same org/time → confidence bands/reason string | ложное знакомство | 3 | 5–10 / M | MVP | низкий |
| F39 | UI слияния дублей | MergeCase | side-by-side → source-aware merge | конфликт ACL и живых людей | 3 | 7–14 / M | Pilot | ≈0 |
| F40 | Семейные задания/вопросы | PromptTask | вопрос родственнику → async workflow | спам/давление | 3 | 5–10 / H | Pilot | notif/AI |
| F41 | «Кто на фото?» async loop | MediaPersonTag | ручные marks → question+voice reply+story draft | attribution/privacy | 3 | 8–16 / M | Pilot | AI/storage |
| F42 | Семейная книга PDF | export projection | HTML→PDF → themes/chapters/citations | pagination/fonts/media | 3 | 7–14 / M | Paid later | CPU |
| F43 | Realtime voice agent | ConversationState | batch turns → realtime/barge-in | latency/interruptions/reconnect | 4 | 15–30 / L | Later | высокий AI |
| F44 | RU/TJ/code-switch quality layer | eval corpus | generic ASR → hints/custom normalization | local names/noise/dialects | 4 | 12–25 / L | MVP research | annotation |
| F45 | Большие мобильные графы | graph projection | lazy 100 nodes → virtualization/WebGL | layout freeze/OOM | 4 | 12–25 / M | Pilot | ≈0 |
| F46 | Anti-leak privacy layer | policy engine | ACL tests → path/count/notification/export leakage tests | inference attacks | 4 | 15–30 / L | Before discovery | ≈0 |
| F47 | Исторические места/организации | AliasHistory | aliases → temporal canonicalization | смена границ/языка | 4 | 15–30 / L | Later | curation |
| F48 | Safe recommendations | CandidateEvidence | candidate list → explainable ranking/feedback | stalking/false kinship | 4 | 15–30 / L | Later | AI/search |
| F49 | AI gap/contradiction detector | assertions+sources | deterministic rules → LLM explanation | LLM must not manufacture conflict | 4 | 10–20 / M | Pilot | AI |
| F50 | Full-fidelity archive/restore | export schema | DB dump → portable user archive + restore drill | dangling media/ACL | 4 | 10–18 / M | Before public launch | storage |
| F51 | AI photo restoration | MediaDerivative | provider API → selectable models | historical falsification | 4 | 8–18 / M | Paid later | image AI |
| F52 | Async/idempotent processing | Job/Outbox | retry queue → distributed tracing/DLQ | duplicate AI writes | 4 | 8–15 / H | MVP infra | worker |
| F53 | Глобальное identity resolution | IdentityCluster | manual candidates → probabilistic multi-tree identity | common names/hostile data | 5 | 30–60+ / L | Long term | compute/moderation |
| F54 | Permission-aware global pathfinding | ACL+graph | family paths → cross-family paths | side-channel leakage | 5 | 25–60+ / L | Long term | graph compute |
| F55 | Масштабный multi-tenant graph/search | projections/index | single DB → partition/read models | stale permissions | 5 | 30–60+ / L | Scale | infra |
| F56 | Self-hosted AI production | GPU inference | API fallback → own ASR/LLM fleet | GPU ops/capacity/updates | 5 | 30–60+ / L | Scale/compliance | GPU |
| F57 | Авто-видео семейной истории | media/story | slideshow → generated scenes/voice | synthetic history/authenticity | 5 | 20–50 / L | Paid later | высокий AI |
| F58 | Полноценные личные сообщения/чат | messages | simple thread → abuse/moderation/E2EE option | harassment/minors | 5 | 20–50 / M | Defer | notif/moderation |
| F59 | Multi-country compliance layer | jurisdiction | TJ policy → country-aware storage/consent | localization/cross-border | 5 | 20–60+ / L | Expansion | legal/infra |

**Приоритетная матрица.**

| Функциональный кластер | Пользовательская ценность | Сложность | Ошибка/риск | Приоритет |
|---|---:|---:|---:|---|
| Person + family + manual tree | 5 | 2 | 2 | P0 |
| Invite + safe claim | 5 | 3 | 4 | P0 |
| Privacy defaults | 5 | 3 | 5 | P0 |
| Education/work/residence events | 4 | 2 | 2 | P0 |
| Simple temporal overlap | 5 | 2 | 3 | P0 |
| Batch voice onboarding | 5 | 3 | 4 | P0 experiment |
| Sources/provenance | 4 | 2 | 2 | P0/P1 |
| Basic pedigree visualization | 5 | 2 | 2 | P0 |
| Voice memories/photo questions | 5 | 3 | 3 | P1 |
| Duplicate candidates | 4 | 3 | 4 | P1 |
| Cross-tree discovery | 4 | 4 | 5 | P2 |
| Realtime voice | 3 | 4 | 4 | P2 |
| Global identity resolution | 4 | 5 | 5 | P3 |
| Chat | 2–3 | 5 | 5 | Defer |
| Generated video | 2–3 | 5 | 4 | Paid experiment |

**Трудоёмкость.** Ядро 12-недельного MVP из P0/P0-experiment функций — ориентировочно **110–160 инженерных человеко-дней**, если часть компонентов делается параллельно и не требуется создавать собственные ASR/LLM. Это не 110–160 календарных дней: два full-stack разработчика плюс частичная AI/QA помощь могут закрывать такую величину параллельно. Полный каталог выше — порядка **450–800+ человеко-дней**, причём неопределённость резко возрастает у уровней 4–5. Наивное суммирование отдельных строк завышает труд за счёт общих компонентов, но недооценивает интеграцию, миграции, security review и production hardening.

## Голосовой AI и AI-функции возврата

Для MVP я рекомендую **не realtime-модель, а раздельный конвейер**:

```text
Audio chunks
   │
   ▼
ASR
   │ transcript + timestamps
   ▼
Structured extraction
   │ JSON draft
   ▼
Deterministic validation
   │
   ├─ ambiguity?
   ├─ missing useful field?
   ├─ contradiction?
   └─ privacy-sensitive mention?
   │
   ▼
Approved next-question selector
   │
   ▼
Text / optional spoken question
   │
   ▼
User correction
   │
   ▼
Draft review
   │
   ▼
Explicit Save
```

Это менее эффектно, чем непрерывный realtime-разговор, но намного легче:

- отлаживать;
- восстанавливать после потери сети;
- повторно обрабатывать;
- менять ASR или LLM;
- измерять ошибки отдельно;
- доказывать происхождение каждого факта;
- контролировать стоимость.

OpenAI на момент проверки 27 декабря 2026 года публикует для `gpt-transcribe` цену примерно **$0.0045 за минуту**; модель поддерживает file и realtime transcription и позиционируется как multilingual speech-to-text. citeturn327830search1turn327830search2 Для live transcription в актуальном прайсинге присутствует более дорогой вариант порядка **$0.017/мин**. citeturn327830search0 Прямые источники: [OpenAI API Pricing](https://openai.com/api/pricing/), [Speech-to-text guide](https://platform.openai.com/docs/guides/speech-to-text).

OpenAI Whisper остаётся MIT-licensed open-source multilingual ASR; tokenizer явно содержит коды русского `ru`, таджикского `tg` и узбекского `uz`, но наличие языка в tokenizer **не доказывает высокое качество распознавания таджикской смешанной речи**. citeturn327830search6turn508059search0 Поэтому для RODNIK нельзя выбирать ASR на основании только общего multilingual benchmark. Нужен собственный набор RU/TJ/code-switch.

Для self-hosted ASR практичным кандидатом является faster-whisper на CTranslate2; проект MIT-licensed и публикует собственные performance comparisons, но эти цифры следует перепроверять именно на предполагаемом железе. citeturn508059search5turn508059search6 Для self-hosted LLM можно использовать OpenAI-compatible API поверх vLLM; его документация отдельно предупреждает, что одного API-key механизма недостаточно для защиты всех endpoint'ов, поэтому production deployment требует сетевого reverse proxy и отдельной авторизации. citeturn508059search7

**JSON draft должен быть first-class сущностью, а не скрытым prompt state.** Например:

```json
{
  "draft_id": "d_10482",
  "people": [
    {
      "temp_id": "self",
      "names": [
        {"text": "Фаррух Саидов", "language": "ru"}
      ]
    }
  ],
  "assertions": [
    {
      "subject": "self",
      "predicate": "birth_place",
      "object": {"place_text": "Худжанд"},
      "source": {
        "kind": "voice",
        "segment_id": "seg_12"
      },
      "status": "draft",
      "visibility": "private"
    }
  ],
  "open_questions": [
    {
      "id": "education_start_year",
      "reason": "period_ambiguous"
    }
  ]
}
```

Если пользователь говорит:

> «Нет, в 2004-м туда пошёл брат, а я на два года раньше»,

система не должна просто переписать год. Она должна:

```text
Assertion A: self -> school -> start 2004
status: superseded

Correction C:
"2004 относится к brother"

Assertion B:
self -> school -> start 2002
source: correction segment

Assertion D:
brother -> school -> start 2004
status: draft
```

Это позволяет объяснить, почему информация изменилась, и избежать «магического» редактирования истории.

**Как выбирать следующий вопрос.** На старте лучше вообще не давать LLM право генерировать произвольный вопрос. Пусть существует каталог разрешённых question IDs:

```text
ASK_BIRTH_YEAR
ASK_BIRTH_CITY
ASK_SCHOOL_PERIOD
ASK_WHICH_PERSON
ASK_RELATIONSHIP
ASK_WORK_PERIOD
ASK_CONFIRM_CORRECTION
ASK_VISIBILITY
```

LLM может выбирать из них, а backend проверяет состояние. Позже можно генерировать естественную формулировку.

Условный score:

```text
question_score =
  expected_profile_value
  × ambiguity_reduction
  × confidence_gap
  × relevance
  ÷ user_effort
```

Privacy-sensitive вопросы получают штраф или вообще исключаются.

**Prompt injection и доступ к данным.** AI не должен иметь SQL, unrestricted search или универсальный `get_person()` tool. OWASP в материалах по prompt injection подчёркивает, что вредоносная инструкция может приходить не только текстом, но и через внешние данные, документы и мультимодальные источники; критические операции должны проверяться доверенным приложением, а структурированный output — валидироваться. citeturn110604search5 Для API также необходимо object-level и property-level authorization, а не только проверка того, что пользователь вошёл в систему. citeturn110604search2turn110604search4

Правильная граница:

```text
AI proposes:
{"operation":"create_assertion", ...}

Trusted backend checks:
- schema
- authenticated account
- FamilySpace membership
- permission on subject person
- legal state
- allowed predicate
- visibility
- idempotency key

Only then:
draft assertion is created
```

AI никогда не должен самостоятельно публиковать факт о третьем человеке только потому, что пользователь его упомянул.

**Ориентировочная стоимость 5-минутного batch-интервью.** Это расчёт, а не тарифный quote.

При `gpt-transcribe`:

```text
5 мин × $0.0045 ≈ $0.0225 ASR
```

Если предположить для структурированного извлечения примерно 8k input + 2k output tokens на недорогой structured-output LLM, при тарифе GPT-5.6 Luna $0.20/M input и $1.20/M output это ещё примерно:

```text
8,000 / 1,000,000 × $0.20 = $0.0016
2,000 / 1,000,000 × $1.20 = $0.0024
LLM ≈ $0.004
```

Тарифы GPT-5.6 Luna на момент проверки опубликованы OpenAI. citeturn975598search4

Итого грубая модель:

```text
5-минутное интервью ≈ $0.0265
1000 интервью ≈ $26.50
```

без повторов, хранения, TTS и дополнительного moderation/analysis.

Для live-transcription:

```text
5 × $0.017 = $0.085
+ ≈$0.004 extraction
≈ $0.089 / интервью
≈ $89 / 1000
```

Realtime audio-to-audio сложнее прогнозировать: текущие модели тарифицируют audio input/output token'ами, а официальная документация прямо отмечает, что заранее оценить usage таких сессий сложнее из-за кэширования и структуры аудио-токенов. citeturn327830search4turn765048search12 Поэтому перед production realtime-функцией нужно измерить минимум 100 реальных сессий, а не строить бизнес-модель по одной демонстрации.

OpenAI указывает, что API-данные не используются для обучения моделей по умолчанию; стандартные abuse-monitoring logs могут храниться до 30 дней, а для соответствующих требованиям организаций доступны варианты Zero Data Retention. citeturn667138search5 Это всё равно не освобождает RODNIK от собственного consent/retention дизайна и проверки трансграничной передачи.

**Не стоит строить новый workflow на legacy TTS endpoint:** OpenAI объявляет старый TTS path deprecated с датой прекращения 6 января 2027 года и предлагает новым voice-интеграциям realtime-линейку. citeturn753545search0

**Набор для собственного AI benchmark.** Я бы собрал 200–300 интервью, а не пытался найти один «правильный benchmark»:

| Измерение | Что считать |
|---|---|
| Имена | exact normalized match, CER |
| Топонимы | canonical/alias accuracy |
| Даты | exact year/month/day accuracy |
| Relation attribution | кому именно относится факт |
| Entity extraction | precision/recall/F1 |
| Correction resolution | доля корректно применённых поправок |
| Unsupported facts | галлюцинации на интервью |
| Draft edit rate | сколько AI-фактов пользователь исправил |
| Completion | дошёл ли до review/save |
| Recovery | продолжил ли после обрыва |
| Latency | p50/p95 turn time |
| Privacy | число неразрешённых reads/writes |

Выборка должна включать:

- русский;
- таджикский;
- RU/TJ code-switch;
- кириллицу и латиницу;
- узбекские/таджикские/русские имена;
- Худжанд/Хуҷанд/Khujand и подобные варианты;
- пожилых говорящих;
- шум улицы/семьи;
- дешёвые микрофоны;
- слабую сеть;
- исправления;
- несколько людей в одном предложении;
- исторические названия населённых пунктов.

Go/no-go критерии следует назначить заранее как продуктовые thresholds. Например: **нулевые автоматические публикации неподтверждённых фактов**, >95% корректной attribution relation на тестовом наборе и достаточно высокая точность имён для реального UX; последнюю цифру разумнее установить после baseline, а не придумывать сейчас.

**AI-функции возврата без манипулятивных механик.**

| Идея | Почему человек вернётся | Ошибка/риск | Дешёвый эксперимент | Метрика | Kill criterion |
|---|---|---|---|---|---|
| «Один хороший вопрос бабушке» | появился новый кусок истории | раздражение/спам | вручную отправлять 1 вопрос через Telegram | reply rate, stories saved | <15–20% meaningful replies после нескольких cohorts |
| «Кто на этом фото?» | совместное расследование | неправильная атрибуция | photo + manual circles + share link | identified people/photo | почти никто не отвечает |
| AI draft истории из voice reply | экономит написание | искажение рассказа | ASR+summary+approve | approve/edit ratio | большая часть текста переписывается |
| Пропуски в истории | понятный следующий шаг | назойливость | rule-based missing fields | completion uplift | нет uplift против control |
| Противоречия | семья исправляет архив | семейные конфликты | показать только editors | resolution rate | провоцирует complaints больше пользы |
| «В этот день семьи» | возвращает к архиву | ложная точность даты | только confirmed dates | open→story action | низкая повторная активность |
| Миграционная карта | визуально сильный результат | геокодинг | 5–10 family prototypes | share/save rate | используется один раз и не шарится |
| Семейный digest | асинхронная совместная работа | notification fatigue | weekly email/Telegram link | unique contributors/week | unsubscribe/disable высокий |
| Family book | материальный результат | рендер/печать | downloadable PDF | export intent/payment | низкая willingness-to-pay |
| Photo restoration | эмоционально заметно | историческая фальсификация | 20 user tests | save/share/original toggle | пользователи воспринимают как «истину» |

Численные kill criteria в таблице, где они есть, являются **предлагаемыми экспериментальными порогами**, а не индустриальными нормами.

Функция реставрации должна хранить original и derivative отдельно. MyHeritage также заявляет, что Photo Enhancer сохраняет оригинал и помечает улучшенную AI-версию, что является хорошей практикой provenance. citeturn718954search1

## Данные, графы, приватность и тестирование

**Главный принцип приватности:** ACL должен применяться **до формирования результата**, а не после. Нельзя сначала вычислить путь по закрытым людям, а затем скрыть их имена. Даже:

> «Найдено 3 совпадения»

может раскрыть существование скрытых людей.

Это означает, что privacy необходимо учитывать в:

- search;
- graph traversal;
- recommendations;
- result counts;
- autocomplete;
- notifications;
- AI context;
- exports;
- activity feeds;
- duplicate matching;
- family-book generation.

OWASP отдельно выделяет Broken Object Level Authorization и Broken Object Property Level Authorization как фундаментальные категории риска API. citeturn110604search2turn110604search4

Для каждого запроса полезно мыслить так:

```text
candidate objects
      │
      ▼
authorization predicate
      │
      ▼
allowed projection
      │
      ▼
algorithm
      │
      ▼
privacy-safe aggregation
      │
      ▼
response
```

а не:

```text
all data → algorithm → hide forbidden rows
```

**Временная модель.** Не требовать точных дат. Нужны:

```text
precision = DAY | MONTH | YEAR | APPROX_YEAR | INTERVAL | UNKNOWN
```

и диапазоны:

```text
school: [2002-09, 2007-06]
factory: [2004, 2009]
```

PostgreSQL range types особенно полезны здесь, потому что overlap является нативной операцией и индексируется. citeturn304179search6

**Нормализация имён.** Не нужно превращать всё в один canonical spelling и удалять исходное имя. Хранить:

```text
raw_text
normalized_text
language
script
type = birth | married | alias | transliteration
valid_period
source
```

Candidate matching может использовать:

```text
exact normalized form
+ transliteration aliases
+ trigram similarity
+ birth year distance
+ place overlap
+ relatives overlap
```

Но результат — только **кандидат на объединение**, никогда автоматический merge. `pg_trgm` в PostgreSQL поддерживает similarity search и GiST/GIN indexes. citeturn304179search1

**Переименования организаций и мест.** Нужно разделять Entity и EntityName:

```text
Organization: stable ID
  ├─ "Школа №21"
  ├─ "Средняя школа №21"
  └─ historical name valid 1987–1996
```

То же для места:

```text
Place
  ├─ Худжанд
  ├─ Хуҷанд
  ├─ Khujand
  └─ Ленинабад [historical interval]
```

Важно не смешивать alias и identity. Две школы с одинаковым номером — разные сущности.

**Три главных технических риска и минимальные прототипы.**

**Риск A — утечки через graph/search/AI.**

Прототип:

```text
100,000 synthetic persons
1,000 family spaces
living/deceased/minor cases
mixed ACL
hidden branches
revoked users
cross-family aliases
```

Автоматически генерировать adversarial queries:

```text
path A→B
common ancestor
search surname
result count
duplicate suggestion
AI "who else studied here?"
export
notification
```

Измерять:

```text
unauthorized rows = 0
unauthorized properties = 0
side-channel count leaks = 0
P50/P95 latency
```

Go/no-go: любая воспроизводимая ACL-утечка блокирует cross-tree discovery.

**Риск B — голос, код-свитчинг и поправки.**

Прототип: 200–300 размеченных интервью. Сравнить минимум:

```text
Cloud ASR A
Cloud ASR B
Whisper/faster-whisper baseline
```

при одинаковой extraction pipeline.

Измерять:

```text
name accuracy
place accuracy
relation attribution
date accuracy
correction resolution
unsupported facts
turn latency
completion
```

Решение принимать по реальному набору TJ/RU, а не общему benchmark.

**Риск C — граф на дешёвом Android и слабой сети.**

Synthetic datasets:

```text
1k people
10k people
50k people
```

но UI никогда не получает их все сразу.

Тест:

```text
initial ego projection: 50–100 nodes
expanded projection: 200–300 visible nodes
server-side pagination
slow 4G simulation
budget Android device
```

Предлагаемые thresholds:

```text
first useful graph < 2.5 s
interaction feedback < 100–150 ms
~30+ fps while panning normal visible subgraph
no OOM
no unauthorized prefetch
```

Это проектные цели, а не публичные benchmark Cytoscape.

Cytoscape.js поддерживает mobile browsers, а его экосистема и документация подчёркивают необходимость сокращать визуализируемый набор для крупных графов; WebGL work также связан с ограничениями Canvas rendering больших сетей. citeturn422686search6turn422686search31

**Тесты графовых инвариантов** желательно делать property-based:

```text
biological parent != self
no duplicate exact parent relation
partner relation symmetry where applicable
adoption != biological parentage
unknown parent permitted
deceased account claim prohibited
minor policy enforced
merge→undo restores same graph
visibility cannot increase accidentally
revocation removes every derived permission
```

Очень полезный класс теста:

```text
snapshot_before
merge(A,B)
undo_merge()
snapshot_after

assert semantic_equivalence(snapshot_before, snapshot_after)
```

**Асинхронные операции должны быть идемпотентны.** Особенно:

- ASR;
- AI extraction;
- thumbnails;
- notifications;
- GEDCOM import;
- book generation.

Каждый job получает idempotency key. Результат AI нельзя создавать повторно только из-за сетевого retry.

**Backup и долговременная сохранность.** Для проекта семейного архива backup является частью продукта. Минимум:

```text
daily DB backup
object-store versioning
encrypted off-site copy
monthly restore drill
exportable full family archive
documented schema/version
```

Проверяется не наличие backup-файла, а успешное восстановление семьи в чистое окружение.

**Доступность пожилым пользователям.** WCAG 2.2 задаёт минимальный target size 24×24 CSS px в Success Criterion 2.5.8, а enhanced criterion использует 44×44. Для RODNIK я бы проектировал основные действия ближе к 44×44, крупный текст, одну основную CTA на экран, явные подписи вместо icon-only UI, отсутствие hover-only взаимодействий и очень заметный Undo. citeturn110604search0turn110604search1 Прямой источник: [WCAG 2.2](https://www.w3.org/TR/WCAG22/).

## Конкуренты, рынок и правовые рамки

**Gramps Web и webtrees.** Gramps Web — наиболее интересный OSS-референс: collaborative web genealogy, sources/citations/media, импорт/экспорт GEDCOM и Gramps XML, адаптивный web UI и большое число локализаций. Backend использует Gramps Python ecosystem; API и frontend доступны под AGPL-3.0. citeturn248998search0turn248998search1turn248998search5 Прямые источники: [Gramps Web API](https://github.com/gramps-project/gramps-web-api), [Gramps Web frontend](https://github.com/gramps-project/gramps-web).

webtrees — GPL-3.0-or-later genealogy application с несколькими деревьями, privacy controls, modules и GEDCOM, поддерживающее несколько SQL backends. citeturn248998search2 Прямой источник: [webtrees GitHub](https://github.com/fisharebest/webtrees).

**MyHeritage.** Сильные стороны — genealogy matching, media, photo AI, семейные сайты и большая зрелость genealogy UX. Компания предлагает AI photo tools, включая Photo Enhancer, и сохраняет оригинал отдельно от AI-enhanced результата. citeturn718954search1turn718954search27

**Ancestry.** Позволяет создавать бесплатное дерево, добавлять records/photos/documents и приглашать других с разными правами; privacy model включает public/private/unindexed варианты и специальную защиту living persons. citeturn718954search9turn718954search28

**FamilySearch.** Сильный ориентир по Memories и многопользовательской семейной истории: фото, stories, documents и audio; при этом FamilySearch предупреждает о приватности материалов, связанных с living persons, а family-group функциональность имеет отдельные правила приглашений и несовершеннолетних. citeturn718954search2turn718954search10turn718954search12

**Famiry.** Официальные материалы описывают бесплатное семейное дерево, family wiki, сопоставление персон между деревьями, sharing и работу с архивами. citeturn923285search0turn923285search9

**Familio.** Официальные материалы позиционируют сервис вокруг деревьев, персон, фамилий, мест и документов, включая крупный справочник географических объектов; компания также заявляет GEDCOM import/export. citeturn923285search3turn923285search7 Эти утверждения следует рассматривать как описание функциональности самим поставщиком, а не независимую оценку качества.

Для перечисленных конкурентов я не нашёл качественных первичных публичных данных, из которых можно было бы честно вывести их cohort retention или доказать, что конкретная AI-функция увеличивает retention. Поэтому нельзя использовать фразы вроде «фото повышают удержание на 30%» без собственного эксперимента RODNIK.

**Где есть продуктовая ниша RODNIK.** Не в количестве ancestry records, где международные игроки имеют многолетнее преимущество, а в сочетании:

```text
Central Asia localization
+ mixed-script identity
+ family-owned private spaces
+ voice-first elder interviews
+ social-history graph beyond genealogy
+ temporal overlap explanations
+ messenger-first collaboration
+ explainable provenance
```

Особенно сильным может оказаться сценарий, где родственнику не надо создавать аккаунт, чтобы сначала ответить на один вопрос: он получает безопасную ссылку в Telegram/WhatsApp, записывает голос, видит draft и только затем решает, регистрироваться ли. Это уменьшает зависимость от собственной social feed.

**Таджикистан.** Официальная правовая база включает Закон Республики Таджикистан «О защите персональных данных» №1537 от 3 августа 2018 года. Закон регулирует сбор, обработку, хранение и трансграничную передачу персональных данных. citeturn455350search0turn455350search1 Официальный источник публикует условия трансграничной передачи, включая требования к уровню защиты страны-получателя. citeturn455350search3 В 2025 году функции уполномоченного органа были закреплены за Агентством инноваций и цифровых технологий при Президенте Республики Таджикистан. citeturn455350search2

Прямой официальный источник: [Национальный центр законодательства Республики Таджикистан — ADLIA](https://mmih.adlia.tj/).

До запуска нужно получить письменное заключение местного юриста минимум по следующим вопросам:

1. какая правовая основа применяется, когда пользователь добавляет сведения о живом родственнике, не являющемся пользователем;
2. какие категории данных требуют отдельного consent;
3. считается ли голосовая запись биометрической в зависимости от способа использования;
4. допустима ли обработка аудио/транскрипции зарубежным cloud processor;
5. каковы требования к minors и guardian consent;
6. какие обязательства существуют по удалению, исправлению и отзыву согласия;
7. какие ограничения действуют после смерти человека;
8. какие требования к cross-border transfer и процессорам;
9. требуется ли регистрация каких-либо информационных систем;
10. как юридически оформлять передачу управления семейным архивом.

**Следующий рынок — Узбекистан как гипотеза для проверки, а не уже принятое решение.** Он географически и культурно близок, важен для Центральной Азии и позволит проверить ещё один язык и трансграничный сценарий. Но архитектурно это существенно: действующий узбекский Закон «О персональных данных» содержит требования, связанные с локализацией/регистрацией определённых баз данных, а нормативная база обновлялась и в 2026 году. citeturn455350search4turn455350search5turn455350search6 Прямой официальный источник: [LEX.UZ](https://lex.uz/).

Поэтому нельзя сначала построить «всё в одном западном облаке», а потом надеяться решить localization proxy-сервером. До выхода в Узбекистан нужно заранее решить, какие данные относятся к локализуемым, какие сервисы AI допустимы, требуется ли regional processing, и что должен делать export/delete workflow.

## План на 12 недель, бюджеты, риски и вопросы

**Цель 12 недель:** не «запустить социальную сеть Центральной Азии», а доказать четыре вещи:

```text
1. семья понимает и принимает privacy model;
2. второй родственник действительно приходит по приглашению;
3. voice interview реально быстрее/приятнее формы;
4. social-history overlap вызывает интерес и дальнейшее добавление данных.
```

**Недели 1–2.** Доменная модель, threat model, дизайн токенов приватности, RU/TJ интерфейсный skeleton, Account/FamilySpace/Person, Assertion/Event/Participation, media storage, audit foundation, CI и тесты. Параллельно — 15–20 интервью с потенциальными семьями и сбор первых RU/TJ voice samples.

**Недели 3–4.** Ручное дерево, parent/partner/child, aliases имён, образование/работа/проживание, invite и PersonClaim, privacy presets, источники, фото, базовый pedigree. На этом этапе уже можно показать продукт семьям без AI.

**Недели 5–6.** Typed projections учёбы/работы/географии, temporal overlap, explainable «общее место / возможное пересечение», timeline, первые mobile optimizations. Начать synthetic privacy graph и load tests.

**Недели 7–8.** Batch voice pipeline: запись чанками, pause/resume, ASR, JSON extraction, corrections, approved question selection, draft review, deletion/retention controls. Запустить собственный benchmark нескольких ASR вариантов.

**Недели 9–10.** Duplicate candidates, reversible merge minimal version, privacy leakage tests, better mobile graph loading, basic GEDCOM import/export, full-fidelity backup prototype, photo-question workflow.

**Неделя 11.** Accessibility review, restore drill, instrumentation, error tracking, localization review носителями языка, юридический review consent/privacy texts, onboarding tuning.

**Неделя 12.** Закрытый пилот примерно на 10–20 семьях. Это не статистически значимый growth experiment; задача — обнаружить qualitative failures и получить первые activation funnels.

Основные продуктовые события:

```text
family_created
person_added
relationship_added
voice_started
voice_completed
draft_reviewed
profile_saved
invite_sent
invite_opened
invite_accepted
second_member_contributed
overlap_seen
overlap_opened
story_added
question_sent
question_answered
week4_family_active
```

**Не считать только MAU пользователей.** Для семейного продукта ключевой unit — семья.

Предлагаемые определения:

```text
Activated family =
  ≥4 persons
  AND
  (accepted invite OR second contributor)
  AND
  ≥1 meaningful artifact
within 7 days
```

```text
28-day active family =
  ≥2 distinct family members
  performing meaningful read/write actions
```

Основные метрики:

| Метрика | Что она отвечает |
|---|---|
| Time-to-first-family-result | можно ли получить пользу за заявленные ~5 минут |
| Invite send rate | захотел ли первый пользователь вовлечь семью |
| Invite acceptance | работает ли viral loop |
| Second contributor rate | появилась ли настоящая collaboration |
| Voice completion | помогает ли voice onboarding |
| Draft correction rate | насколько AI ошибается |
| Overlap engagement | ценны ли социальные слои |
| Story/question response | работает ли family memory loop |
| 4/8-week family retention | возвращается ли семья |
| AI cost/completed profile | экономически ли устойчив voice layer |
| Privacy complaint rate | доверяют ли пользователи |

**Минимальная критическая масса.** Для семейных историй достаточно двух активных родственников. Для school/work discovery критическая масса зависит не от общего количества аккаунтов, а от **плотности людей в одинаковых city×institution×time cohorts**. Поэтому выгоднее пилотировать один город/школу/университет/предприятие, чем набрать то же число случайных пользователей по всей стране.

**Команда для 12 недель.**

```text
1 backend/data full-stack engineer
1 frontend/full-stack engineer
0.5 AI/backend engineer в недели 6–10
0.3–0.5 product/UX researcher
0.25 QA/security
локальный RU/TJ researcher/translator
местный privacy lawyer по договору
```

Часть ролей может совмещаться основателями. При одном разработчике scope придётся сокращать примерно до: Person + tree + invite + manual events + batch voice draft без cross-tree discovery и сложного merge.

**Сценарий проверки за $1000.** Здесь труд основателей считается отдельно и не включён в cash budget.

| Статья | Плановый диапазон |
|---|---:|
| Hosting/domain/storage | $50–100 |
| API AI/ASR эксперименты | $50–100 |
| Вознаграждение участникам | $250–350 |
| Разметка RU/TJ записей | $150–250 |
| Консультация местного юриста | $250–400 |
| Резерв | остаток |

При жёстком лимите $1000 лучше потратить меньше на инфраструктуру и больше на пользователей, разметку языка и юридические неизвестные. Из расчётов выше видно, что сама transcription для сотен коротких интервью стоит сравнительно мало; дорогими становятся человеческая разметка, UX research и разработка.

**Что можно проверить даже без готового приложения за $1000:**

```text
Figma/PWA prototype
+
Telegram invite
+
browser voice recorder
+
manual/semiautomatic AI processing
+
generated family timeline
+
one overlap card
```

Такой concierge prototype уже покажет, готовы ли люди:

- рассказывать голосом;
- исправлять draft;
- приглашать родственника;
- отвечать на семейные вопросы;
- интересоваться пересечениями.

**Сценарий $20 000.** Если основатели сами реализуют основную разработку, $20k достаточно для серьёзного закрытого пилота: cloud, contractor assistance, QA/security, legal, participants, localization и media processing. Если же из этих $20k необходимо полностью оплатить рыночный труд двух-трёх опытных web/AI инженеров на 12 недель, этот бюджет, вероятно, недостаточен. Поэтому $20k нельзя трактовать одновременно как «весь payroll» и как «операционный бюджет проекта».

Рациональная структура cash spend при founder-led development:

| Категория | Ориентир |
|---|---:|
| Legal/privacy/TOS | $2k–4k |
| UX/local research/participants | $2k–3k |
| QA/security review | $2k–4k |
| Contract engineering/design gaps | $4k–7k |
| Infra/API/storage/maps | $1k–2k |
| RU/TJ localization/content | $1k–2k |
| Reserve | $2k–4k |

Это плановые допущения, а не текущие vendor quotes.

**Монетизация.** Гипотеза семейной подписки $3–5/мес выглядит пригодной именно как эксперимент, но пока не как финансовое предположение. Базовые privacy, просмотр и участие не стоит запирать за paywall. Возможные платные value units:

```text
больше storage
AI interview minutes
photo restoration
family book
print fulfillment
video export
advanced archive import
genealogy assistance
```

Необходимо отдельно считать:

```text
accounts
persons in graph
family spaces
activated families
paying families
AI-consuming families
storage-heavy families
```

Нельзя использовать число Person как число пользователей или число пользователей как число платящих семей.

**Зависимость от AI-поставщика.** С самого начала стоит иметь интерфейсы:

```text
TranscriptionProvider
ExtractionProvider
VoiceProvider
ImageEnhancementProvider
```

и хранить provider-independent structured result. Тогда переход cloud→self-host не требует миграции доменной модели.

OpenAI публикует, что API data не используются для обучения по умолчанию, но retention и residency зависят от конкретного режима и организации; региональная обработка и Zero Data Retention имеют отдельные условия. citeturn667138search5turn667138search1turn667138search26 Поэтому provider abstraction полезен не только из-за цены, но и из-за юрисдикции.

**Основные рискованные предположения, которые нельзя считать доказанными:**

| Предположение | Как быстро проверить |
|---|---|
| Людям реально удобнее говорить, чем заполнять | A/B voice vs manual form |
| Старшие родственники откроют web-link из мессенджера | 30–50 реальных приглашений |
| Пользователь готов добавить данные других родственников | moderated family sessions |
| Privacy model понятен | comprehension testing |
| Пересечение школа/работа вызывает «вау» | prototype cards |
| Две активные персоны создают достаточную пользу | 10–20 family pilots |
| Люди хотят cross-tree discovery | opt-in intent test |
| $3–5 family subscription приемлема | pricing interviews + fake-door |
| Таджикский ASR достаточен | собственный benchmark |
| Одной PostgreSQL хватит надолго | production profiling |
| AI photo restoration повышает retention | feature experiment |
| Семейный чат нужен | сначала messenger-share behavior |

**Вопросы, сильнее всего влияющие на стоимость и направление проекта:**

1. Должен ли RODNIK когда-либо быть глобальной базой идентичностей людей или всегда системой отдельных семейных пространств с контролируемыми мостами?
2. Может ли живой человек существовать в нескольких FamilySpace как независимые Person, пока не подтверждено объединение?
3. Какой минимальный набор данных о третьем лице разрешено хранить до его согласия?
4. Что именно означает «найти одноклассника»: обнаружить существование пользователя, отправить blind invitation или раскрыть профиль?
5. Нужна ли полноценная двусторонняя social network или достаточно семейных ссылок через существующие мессенджеры?
6. Какую долю первых пользователей реально составят пожилые люди, а какую — дети/внуки, которые интервьюируют их?
7. Какие языковые пары первичны: RU/TJ, TJ-only, RU-only, затем UZ?
8. Нужен ли offline-first режим в первом году или достаточно resumable upload?
9. Насколько часто семьи действительно имеют GEDCOM, чтобы оправдать ранний импорт?
10. Может ли проект юридически использовать зарубежный AI для голоса в Таджикистане и Узбекистане в предполагаемой конфигурации?
11. Кто наследует управление семейным архивом при смерти владельца аккаунта?
12. Кто имеет право подтверждать факты об умершем человеке?
13. Какие сведения должны иметь «вечную» provenance, даже если удалено исходное аудио?
14. Что пользователь ожидает от удаления: удалить Account, Person, конкретное утверждение или все упоминания?
15. Как RODNIK должен разрешать конфликт двух семей, каждая из которых считает свою версию факта правильной?

Наиболее важная архитектурная инвестиция на старте — не Neo4j, не realtime voice и не сложная визуализация. Это **Person ≠ Account, assertions с provenance, event/participation model, временные интервалы, default-private ACL и reversible changes**. Если эти основания сделаны правильно, родословная, школа, работа, миграция, увлечения, AI-интервью, поиск совпадений и будущие графовые проекции смогут развиваться как разные представления одной модели. Если же начать с таблицы `people` и набора прямых Person↔Person рёбер, практически каждая сильная идея из брифа впоследствии потребует болезненной переделки ядра.