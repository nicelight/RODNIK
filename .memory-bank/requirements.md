---
description: "Требования и проверки RODNIK. Запуск V1 и отдельный сценарий «Глобальный род мира»."
status: draft
---
# Требования RODNIK

[Продукт](product.md) описывает результат для семьи. [PRD V1](prd.md) задаёт поведение и границы запуска, [конституция](constitution.md) и [инварианты](invariants.md) — обязательные ограничения. В [таблице проверок](#traceability-rtm) каждое требование связано с критериями приёмки.

## REQ list

### REQ-000

До разработки первой функции подтвердить [локальный путь Vue → Go → PostgreSQL](foundation.md#minimal-work-path) на вымышленной записи.

#### Запись через Go

Сервер сохраняет значение в PostgreSQL, выдаёт идентификатор и по нему возвращает ту же запись согласно [контракту](contracts/http-api.md#тестовая-запись).

#### Границы проверки

Тестовый экран и операции доступны [только локально](foundation.md#локальный-режим).

#### Изоляция прогона

Миграции, запись и очистка затрагивают только [временную БД прогона](testing/postgresql-integration.md#изоляция), в том числе при сбое.

#### Чтение на экране

После сохранения через Vue и перезапуска Go с той же БД открываем экран в новом контексте браузера. По одному идентификатору экран получает с сервера и показывает исходные идентификатор и значение.

#### Повторяемость

Клиент и сервер собираются с типами из одного OpenAPI. [Сквозная проверка](foundation.md#foundation-exit-criteria) проходит два раза подряд без внешних сервисов, каждый раз на чистой БД.

#### Запуск stage

В режиме stage Go отдаёт отдельную сборку Vue с утверждённым оформлением, меткой stage и версией. Готовность зависит от постоянной PostgreSQL. Экран, API и таблица локальной проверки отсутствуют.

#### Выкладка stage

Вручную выложить сборку на [стенд](architecture/system-architecture.md#стенд-stage) через общий Caddy. При обновлении сохранять том PostgreSQL. Для проверки готовности достаточно ответа `ok` по HTTPS. На stage резервные копии не создаём.

### Дерево и родство

[EP-001 · Дерево и родство](epics/EP-001-family-tree.md) объединяет функции этого раздела.

- **REQ-001**. После регистрации человек начинает дерево с себя и одного родственника без перехода в «Род мира», раскрывает ветви, находит карточку по имени или его варианту и может связать уже добавленных людей. [PRD](prd.md#первый-вход).
- **REQ-002**. Одноразовое [приглашение в дерево](prd.md#приглашение-в-дерево) даёт управление карточкой с 14 лет после входа и «Это я» аккаунту без дерева. При регистрации человек подтверждает возраст без ввода даты. Известный возраст до 14 лет в карточке исключает принятие. Ссылка создаётся из карточки без указания получателя. Действует первое допустимое подтверждение. До принятия получатель видит только текущую ручную миниатюру отправителя либо нейтральный значок и вопрос о родстве; автоматический портрет события не раскрывается. Отправитель может отозвать неиспользованную ссылку.
- **REQ-003**. Семья указывает непосредственные связи при неполных сведениях, разных браках и усыновлении. Статус каждого брака, родители ребёнка и видимость ветвей независимы. [PRD](prd.md#семейные-связи).
- **REQ-004**. Для себя и родственника или любой пары из дерева видны один из кратчайших путей, название родства и пояснение с учётом предположительных и недостающих сведений. [PRD](prd.md#определение-родства).
- **REQ-039**. Без выделения прокрутка масштабирует дерево. Закреплён только центр из REQ-040, в том числе оба портрета пары. Любой другой шарик можно перетащить или изменить его диаметр с помощью Ctrl и колеса в пределах 50–200 % исходного. При отпускании поверх другого шарика перетаскиваемый возвращается за две секунды с небольшим перелётом и затухающими колебаниями. [Управление деревом](prd.md#управление-деревом).
- **REQ-040**. В центре семейного дерева и личного таймлайна показываем [сдвоенную аватарку](prd.md#центральная-аватарка), если у владельца ровно один супруг. Если супругов нет или их несколько, в центре только владелец. Учитываем только действующие браки. В [исходной раскладке дерева](prd.md#управление-деревом) предки внизу на корнях, дети вверху в кроне.
- **REQ-041**. [Выделенные мышью шарики](prd.md#выделение-нескольких-человек) можно вместе перемещать и менять в размере прокруткой. При столкновении в момент отпускания возвращается вся группа. Закреплённые шарики остаются на месте.
- **REQ-042**. [Изогнутые линии родства](guides/design.md#линии-родства) соединяют тех же людей и сохраняют толщину на экране при любом масштабе, изменении размера шариков, перемещении, возврате и подсветке пути.
- **REQ-030**. При первом входе через Telegram в существующий аккаунт с номером +992 человек разрешает передать номер. Совпадение с номером RODNIK позволяет подключить Telegram и сразу войти без SMS. До отключения старого номера для первой привязки подходит любой из двух номеров. Привязанный Telegram сохраняется после отключения старого номера, заменить его нельзя. При несовпадении вход не происходит, а подсказка помогает выбрать или добавить нужный аккаунт Telegram. [PRD](prd.md#первый-вход-через-telegram-в-существующий-аккаунт).
- **REQ-031**. На [первом этапе сайта](prd.md#первый-вход) регистрация и вход проходят через Telegram Login без номера. Повторный вход через тот же Telegram возвращает в прежний аккаунт. На следующем этапе для полной версии нужен номер +992, подтверждённый одноразовым кодом из SMS, или [иностранный аккаунт](prd.md#иностранный-аккаунт). До регистрации через Telegram предупреждаем о постоянной привязке. После регистрации в Mini App владелец обычного аккаунта может добавить номер +992 сразу или позже в действующем сеансе. Номер может отличаться от номера Telegram. Без номера и сеанса доступ к тому же аккаунту возможен только через прежний Telegram. [PRD](prd.md#если-telegram-недоступен).
- **REQ-032**. Внизу формы регистрации есть ссылка «у меня нет таджикского номера». На отдельной странице человек подтверждает, что находится за пределами Таджикистана, у него нет таджикского номера и он понимает ограничения. После авторизации через Telegram аккаунт получает иностранный статус, вход и восстановление доступа возможны только через тот же Telegram. Семейные права сохраняются. [PRD](prd.md#иностранный-аккаунт).
- **REQ-033**. Сеанс действует три календарных месяца. «Бессрочный вход» охватывает все устройства аккаунта. Завершить остальные сеансы можно через 10 суток с первого входа в этом профиле браузера или Mini App. Если Mini App не запоминает устройство, действие там недоступно. Без защищённого хранилища при каждом запуске проверяем Telegram без SMS. Если одно из хранилищ недоступно, рекомендуем официальный Telegram. Выход, отключение номера и удаление аккаунта завершают соответствующие сеансы без ожидания. [PRD](prd.md#срок-сеанса).

- **REQ-046**. После входа [настройки пользователя](prd.md#настройки-пользователя) доступны из общей навигации. «Аккаунт» объединяет доступные владельцу действия, «Интерфейс» сохраняет личный оттенок на всех устройствах. При закрытии сохраняется место в приложении. Если полупрозрачное окно воспроизводимо замедляет интерфейс, настройки открываются отдельной страницей.

### Служебный доступ и статистика

- **REQ-043**. По специальной ссылке администратор входит по служебному логину и паролю. Доступ к [статистике, спискам и журналу приглашений](prd.md#админка) проверяется на сервере при каждом запросе в своём окружении. На stage и prod общий логин администратора и разные пароли. Ссылка и обычный вход в дерево таких прав не дают.
- **REQ-044**. Сайт отправляет [маячки активности](contracts/http-api.md#маячки) при открытии и каждые пять минут. Окно онлайна — шесть минут. Служебные записи исключены. Администратор видит «Онлайн / Зарегистрировано». Нажатие на каждое число открывает первую страницу соответствующего списка. Сервер выдаёт до 50 пользователей на страницу и не пересчитывает онлайн при каждом маячке.
- **REQ-045**. В [журнале приглашений](prd.md#проблемы-с-приглашениями) администратор своего окружения может найти каждую проблемную попытку, установить этап и точную причину, узнать, кому и как написать, если контакт доступен. В журнал попадает и открытие ссылки аккаунтом с деревом. С экрана ошибки можно передать разработчикам телефон и сообщение для этой попытки.

### Карточки и семейный архив

[EP-002 · Карточки и семейный архив](epics/EP-002-personal-archive.md) объединяет функции этого раздела.

- **REQ-005**. Семья вручную заполняет карточку по частям, включая варианты имени, неполные даты, фото и биографические сведения. [Портрет человека](prd.md#аватарки-человека-и-семьи) можно загрузить отдельно. До первой ручной загрузки его выбирают случайно из первого личного альбома. При просмотре пустые разделы скрыты. В Mini App из семейных медиа доступны только разрешённые подписи. По нейтральному значку можно открыть ту же карточку на сайте с проверкой прав. [PRD](prd.md#карточка-человека).
- **REQ-006**. В карточке можно собрать документы, ссылки и пояснения к сведениям без заполнения соответствующих полей. [PRD](prd.md#источники-сведений).
- **REQ-007**. Каждый родственник может сохранить под своим именем рассказ о себе или близком, приложить фото и записать голос. Агент кратко подписывает запись. При сбое оригинал доступен без подписи. [PRD](prd.md#семейные-воспоминания).
- **REQ-008**. Семья повторно использует названия мест и организаций в дереве и видит совпадения у двух людей по четырём направлениям с учётом известных периодов. [PRD](prd.md#пересечения-биографий).

### Кто ведёт карточку

[EP-003 · Кто ведёт карточку](epics/EP-003-card-stewardship.md) объединяет функции этого раздела.

- **REQ-009**. Личные сведения и биографию меняет владелец. Для семейного ведения учитываются возраст ребёнка, зарегистрированные родители и правила поколений. [PRD](prd.md#редактирование-карточек).
- **REQ-010**. Автор применяет правку сразу или получает одно одобрение с нужной стороны семьи с учётом поколений и активности за 60 дней. При отправке и одобрении проверяем права и актуальность всей карточки. При конфликте показываем расхождение. До одобрения и при отказе правка на карточку не влияет. [PRD](prd.md#правила-поколений).
- **REQ-011**. Семья видит автора, время, значения до и после правки и при необходимости того, кто её одобрил. Ручное исправление тоже остаётся в журнале. [PRD](prd.md#история-изменений).
- **REQ-012**. Три разных совершеннолетних родственника возвращают ведение карточки семье, подтвердив смерть владельца. Владелец может снять ошибочную отметку. [PRD](prd.md#подтверждение-смерти-владельца).
- **REQ-013**. Человек видит последствия, выбирает, что удалить из своего вклада, и теряет вход через удалённый аккаунт. Чужие сообщения под удалённой фотографией сохраняются на прежних условиях. Карточку снова ведёт семья, даже если ушёл создатель дерева. Подтвердив «Это я» с нового аккаунта в прежней карточке, человек возвращает все свои права в дереве. [PRD](prd.md#удаление-аккаунта).
- **REQ-029**. При смене номера владелец подтверждает новый таджикский номер +992 по SMS. Запрос получают все зарегистрированные прямые родственники. Подтвердить его можно только в RODNIK. Бот напоминает только с разрешения адресата. Если их нет, смена происходит сразу, если один — с его подтверждением, иначе нужны любые двое. Прежний номер действует ещё семь суток. Для досрочного отключения действует такое же правило с отдельным запросом и новыми подтверждениями. В обоих случаях завершаются все сеансы старого номера, а сеансы нового номера и Telegram сохраняются. [Смена номера](prd.md#смена-номера-для-входа).

### События, альбомы и хроника

[EP-004 · События, альбомы и хроника](epics/EP-004-family-events.md) объединяет функции этого раздела.

- **REQ-014**. Личный таймлайн показывает события с учётом неполных дат, личной значимости и двух режимов отображения. [PRD](prd.md#таймлайн-жизни).
- **REQ-015**. Родственник вступает самостоятельно в открытое событие, в закрытое — после подтверждения владельца. Исключённого возвращает только владелец. Присутствие в событии и включение в личную историю требуют отдельных решений. Для карточек, которые ведёт семья, действуют права на правку. [PRD](prd.md#подтверждение-участия).
- **REQ-016**. Участники публикуют свои материалы без предварительного одобрения. Первый собственный вклад второго участника создаёт один общий альбом с просмотром по авторам. У каждого участника своя [аватарка семьи](prd.md#аватарки-человека-и-семьи) в этом дереве. До первой ручной загрузки снимок выбирается случайно из первого общего альбома с учётом прав доступа. [Предложения для личной истории](prd.md#предложение-для-личного-таймлайна) не учитываются. Владелец события может [убрать неподходящий снимок и исключить автора](prd.md#не-относится-к-событию). [PRD](prd.md#массовое-событие-и-общий-альбом).
- **REQ-017**. Только создатели управляют общим статусом и видимостью события. С первой записи материалы доступны участникам, а всей семье — при включённой отметке «Видно всему роду». [PRD](prd.md#доступ-к-семейному-архиву).
- **REQ-018**. Каждое массовое событие автоматически появляется в хронике рода один раз независимо от личных таймлайнов, значимости и видимости альбома. [PRD](prd.md#семейная-хроника).

### Голосовые интервью

[EP-005 · Голосовые интервью](epics/EP-005-voice-interviews.md) объединяет функции этого раздела.

- **REQ-019**. Старший родственник без посторонней помощи и регистрации в RODNIK открывает на телефоне конкретное интервью и отправляет голосовой ответ. Успех проверяют и на сайте, и в Telegram. [PRD](prd.md#рассказ-о-себе-по-ссылке).
- **REQ-020**. Агент задаёт по одному короткому вопросу, учитывает последний ответ и предыдущие реплики только этой беседы. После паузы помнит рассказ и отказ от темы. [PRD](prd.md#как-агент-ведёт-интервью).
- **REQ-021**. Одна беседа остаётся в одном событии. Сохранение подтверждаем после записи оригинала. Повтор отправки не дублирует ответ. Родные с доступом к беседе сразу слышат добавленный в неё голос, даже без подписи. При неоднозначном ответе в Telegram запись закрыта до [выбора беседы](prd.md#выбор-беседы-в-telegram). [PRD](prd.md#интервью-в-карточке-события).
- **REQ-022**. Бот Telegram напоминает о паузе через 12 часов и при молчании ещё через 24 часа. При неизвестном результате попытку засчитывает. Учитывает назначенное время и прекращает напоминания при отказе, завершении или двух попытках без ответа. [PRD](prd.md#напоминания-в-telegram).

### Семейная переписка

[EP-006 · Семейная переписка](epics/EP-006-family-conversations.md) объединяет функции этого раздела.

- **REQ-023**. В каждом разговоре сохраняются текст, автор, время, порядок и связь с исходным местом. Автор может удалить своё сообщение. Переписка продолжается между посещениями. [PRD](prd.md#как-работает-переписка).
- **REQ-024**. Чтение и отправка сообщений в дереве, событии и под фотографией события зависят от текущих прав в соответствующем месте, включая доступ к уже отправленным сообщениям. [PRD](prd.md#чаты).

### Общие условия приёмки

- **REQ-025**. После изменения заполненного дерева сохранённые данные, авторство, связи людей и привязки к событиям остаются целыми. [Повтор отправки файла](contracts/archive-files.md#повтор-и-очистка) не создаёт копий. При удалении исчезает только выбранный вклад автора. Если удаление аккаунта не состоялось, сохраняются все материалы и доступ. [Сохранность](constitution.md#сохранность-данных) и [удаление](prd.md#удаление-аккаунта).
- **REQ-026**. У одного человека одинаковые права при любом пути к сведениям. Только семья видит дерево и архив. Ссылка на интервью даёт доступ исключительно к этой беседе. При отзыве прав приложение сразу закрывает материалы события и обсуждения. [Ссылка на файл](contracts/resource-access.md#выдача-файла) действует пять минут с выдачи. [Доступ к архиву](prd.md#доступ-к-семейному-архиву) и [переписке](prd.md#чаты).
- **REQ-027**. Интерфейс, приглашения, вопросы, напоминания и подписи в V1 на русском. Имена, названия, рассказы и сообщения сохраняют исходное написание независимо от языка интерфейса. [PRD](prd.md#язык-первой-версии).
- **REQ-028**. Дерево и архив бесплатны на старте и открываются в браузере без установки. В четырёх сценариях пилота сохранённые сведения и права на телефоне и компьютере совпадают. [Границы запуска](prd.md#границы-первой-версии) и [пилот](prd.md#как-проверить-замысел).

### Глобальный род мира

[EP-007](epics/EP-007-world-tree.md) описывает [сценарий без назначенной версии](prd_v2.md#глобальный-род-мира). REQ-034–REQ-038 не входят в условия приёмки V1.

- **REQ-034**. Из семейного дерева можно перейти к 11 историческим личностям и обратно. На месте круга «Ваша семья» с рекламного постера появляется круг «Моя семья». Ветви с портретами раскрываются сверху вниз.
- **REQ-035**. Участник отмечает предание о происхождении, родные видят автора и могут подтвердить, что тоже слышали эту историю. Линия к портрету не меняет родство в дереве.
- **REQ-036**. С платным аккаунтом видно количество независимых деревьев, отметивших конкретную личность. Каждое дерево учитывается один раз.
- **REQ-037**. С платным аккаунтом можно предложить знакомство взрослым из других семей, которые отметили или подтвердили то же предание и разрешили себя находить. Доступ к чужим деревьям и архивам остаётся закрытым.
- **REQ-038**. Позднее администратор сможет добавлять исторических личностей для выбора семьями.

## Out of scope

К запуску относятся только правила V1. Отложенные возможности не служат условиями приёмки. Изменения объёма согласуем через `/write-prd`.

- [Границы первой версии](prd.md#границы-первой-версии) исключают платежи и смену условий записи голоса, личные переписки, отдельные группы, вложения и реакции в чатах, отметки о прочтении, ленту, календарь, памятные страницы, массовый импорт и экспорт, книги, карту переездов, восстановление фотографий и создание видеороликов.
- [Правила после появления подписки](prd.md#хранение-голоса) относятся к будущим ответам. Бесплатный доступ к ранее сохранённым оригиналам с соблюдением прав обязателен уже в V1.
- [V2](product_v2.md) отдельно охватывает переключение языка, все пути родства, две родословные, объединение деревьев, расширенный родительский контроль, серые списки, архивирование переписки, восстановление версий, спорные факты, распознавание и импорт данных, автозаполнение, разбиение интервью, послания и поиск совпадений за пределами семьи. В V1 сохраняем исходные тексты и связь сообщений с разговорами для [смены языка](prd.md#язык-первой-версии) и [будущего архива](prd.md#переход-к-v2).

## Traceability (RTM)

В столбце Test приведены ссылки на критерии и способы проверки. Состояние относится ко всем критериям строки. Для FT-001 мобильные сценарии проверяются в браузере. Проверки на физических устройствах [отложены в плане реализации](tasks/plans/IMPL-FT-001.md#проверка).

| REQ | Epic | Feature | Test | Lifecycle |
|---|---|---|---|---|
| [REQ-000](#req-000) | — | [FT-000](features/FT-000-foundation.md) | [Локальная проверка](foundation.md#minimal-work-path) и [stage](foundation.md#foundation-stage) | verified |
| REQ-001 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-001](features/FT-001-first-family-tree.md#ft-001-ac-001), [FT-001-AC-002](features/FT-001-first-family-tree.md#ft-001-ac-002), [FT-001-AC-003](features/FT-001-first-family-tree.md#ft-001-ac-003), [FT-001-AC-013](features/FT-001-first-family-tree.md#ft-001-ac-013), [FT-001-AC-014](features/FT-001-first-family-tree.md#ft-001-ac-014), [FT-001-AC-015](features/FT-001-first-family-tree.md#ft-001-ac-015), [FT-001-AC-016](features/FT-001-first-family-tree.md#ft-001-ac-016) | verified |
| REQ-002 | [EP-001](epics/EP-001-family-tree.md) | [FT-002](features/FT-002-tree-invitation.md) | [FT-002-AC-001](features/FT-002-tree-invitation.md#ft-002-ac-001), [FT-002-AC-002](features/FT-002-tree-invitation.md#ft-002-ac-002), [FT-002-AC-003](features/FT-002-tree-invitation.md#ft-002-ac-003), [FT-002-AC-004](features/FT-002-tree-invitation.md#ft-002-ac-004), [FT-002-AC-005](features/FT-002-tree-invitation.md#ft-002-ac-005), [FT-002-AC-006](features/FT-002-tree-invitation.md#ft-002-ac-006), [FT-002-AC-007](features/FT-002-tree-invitation.md#ft-002-ac-007), [FT-002-AC-008](features/FT-002-tree-invitation.md#ft-002-ac-008), [FT-002-AC-009](features/FT-002-tree-invitation.md#ft-002-ac-009), [FT-002-AC-010](features/FT-002-tree-invitation.md#ft-002-ac-010) | verified |
| REQ-002 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-012](features/FT-012-account-deletion.md) | [FT-012-AC-003](features/FT-012-account-deletion.md#ft-012-ac-003) | planned |
| REQ-003 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-002](features/FT-001-first-family-tree.md#ft-001-ac-002), [FT-001-AC-014](features/FT-001-first-family-tree.md#ft-001-ac-014) | verified |
| REQ-003 | [EP-001](epics/EP-001-family-tree.md) | [FT-003](features/FT-003-family-relationships.md) | [FT-003-AC-001](features/FT-003-family-relationships.md#ft-003-ac-001), [FT-003-AC-002](features/FT-003-family-relationships.md#ft-003-ac-002), [FT-003-AC-003](features/FT-003-family-relationships.md#ft-003-ac-003) | verified |
| REQ-004 | [EP-001](epics/EP-001-family-tree.md) | [FT-003](features/FT-003-family-relationships.md) | [FT-003-AC-003](features/FT-003-family-relationships.md#ft-003-ac-003) | verified |
| REQ-004 | [EP-001](epics/EP-001-family-tree.md) | [FT-004](features/FT-004-kinship-path.md) | [FT-004-AC-001](features/FT-004-kinship-path.md#ft-004-ac-001), [FT-004-AC-002](features/FT-004-kinship-path.md#ft-004-ac-002) | verified |
| REQ-005 | [EP-002](epics/EP-002-personal-archive.md) | [FT-005](features/FT-005-person-profile.md) | [FT-005-AC-001](features/FT-005-person-profile.md#ft-005-ac-001), [FT-005-AC-002](features/FT-005-person-profile.md#ft-005-ac-002), [FT-005-AC-003](features/FT-005-person-profile.md#ft-005-ac-003), [FT-005-AC-004](features/FT-005-person-profile.md#ft-005-ac-004) | planned |
| REQ-006 | [EP-002](epics/EP-002-personal-archive.md) | [FT-006](features/FT-006-profile-sources.md) | [FT-006-AC-001](features/FT-006-profile-sources.md#ft-006-ac-001) | planned |
| REQ-007 | [EP-002](epics/EP-002-personal-archive.md) | [FT-007](features/FT-007-family-memories.md) | [FT-007-AC-001](features/FT-007-family-memories.md#ft-007-ac-001), [FT-007-AC-002](features/FT-007-family-memories.md#ft-007-ac-002) | planned |
| REQ-008 | [EP-002](epics/EP-002-personal-archive.md) | [FT-005](features/FT-005-person-profile.md) | [FT-005-AC-002](features/FT-005-person-profile.md#ft-005-ac-002) | planned |
| REQ-008 | [EP-002](epics/EP-002-personal-archive.md) | [FT-008](features/FT-008-biography-overlap.md) | [FT-008-AC-001](features/FT-008-biography-overlap.md#ft-008-ac-001), [FT-008-AC-002](features/FT-008-biography-overlap.md#ft-008-ac-002) | planned |
| REQ-009 | [EP-001](epics/EP-001-family-tree.md) | [FT-002](features/FT-002-tree-invitation.md) | [FT-002-AC-001](features/FT-002-tree-invitation.md#ft-002-ac-001), [FT-002-AC-003](features/FT-002-tree-invitation.md#ft-002-ac-003), [FT-002-AC-008](features/FT-002-tree-invitation.md#ft-002-ac-008) | verified |
| REQ-009 | [EP-002](epics/EP-002-personal-archive.md) | [FT-007](features/FT-007-family-memories.md) | [FT-007-AC-001](features/FT-007-family-memories.md#ft-007-ac-001) | planned |
| REQ-009 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-009](features/FT-009-profile-editing.md) | [FT-009-AC-001](features/FT-009-profile-editing.md#ft-009-ac-001), [FT-009-AC-002](features/FT-009-profile-editing.md#ft-009-ac-002), [FT-009-AC-003](features/FT-009-profile-editing.md#ft-009-ac-003), [FT-009-AC-005](features/FT-009-profile-editing.md#ft-009-ac-005) | planned |
| REQ-009 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-010](features/FT-010-profile-history.md) | [FT-010-AC-002](features/FT-010-profile-history.md#ft-010-ac-002) | planned |
| REQ-009 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-011](features/FT-011-death-confirmation.md) | [FT-011-AC-001](features/FT-011-death-confirmation.md#ft-011-ac-001), [FT-011-AC-002](features/FT-011-death-confirmation.md#ft-011-ac-002) | planned |
| REQ-009 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-012](features/FT-012-account-deletion.md) | [FT-012-AC-002](features/FT-012-account-deletion.md#ft-012-ac-002) | planned |
| REQ-009 | [EP-004](epics/EP-004-family-events.md) | [FT-014](features/FT-014-event-participation.md) | [FT-014-AC-003](features/FT-014-event-participation.md#ft-014-ac-003) | planned |
| REQ-010 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-009](features/FT-009-profile-editing.md) | [FT-009-AC-003](features/FT-009-profile-editing.md#ft-009-ac-003), [FT-009-AC-004](features/FT-009-profile-editing.md#ft-009-ac-004), [FT-009-AC-005](features/FT-009-profile-editing.md#ft-009-ac-005) | planned |
| REQ-010 | [EP-004](epics/EP-004-family-events.md) | [FT-014](features/FT-014-event-participation.md) | [FT-014-AC-003](features/FT-014-event-participation.md#ft-014-ac-003) | planned |
| REQ-011 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-009](features/FT-009-profile-editing.md) | [FT-009-AC-005](features/FT-009-profile-editing.md#ft-009-ac-005) | planned |
| REQ-011 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-010](features/FT-010-profile-history.md) | [FT-010-AC-001](features/FT-010-profile-history.md#ft-010-ac-001), [FT-010-AC-002](features/FT-010-profile-history.md#ft-010-ac-002) | planned |
| REQ-012 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-011](features/FT-011-death-confirmation.md) | [FT-011-AC-001](features/FT-011-death-confirmation.md#ft-011-ac-001), [FT-011-AC-002](features/FT-011-death-confirmation.md#ft-011-ac-002) | planned |
| REQ-013 | [EP-001](epics/EP-001-family-tree.md) | [FT-029](features/FT-029-session-duration.md) | [FT-029-AC-003](features/FT-029-session-duration.md#ft-029-ac-003) | planned |
| REQ-013 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-012](features/FT-012-account-deletion.md) | [FT-012-AC-001](features/FT-012-account-deletion.md#ft-012-ac-001), [FT-012-AC-002](features/FT-012-account-deletion.md#ft-012-ac-002), [FT-012-AC-003](features/FT-012-account-deletion.md#ft-012-ac-003), [FT-012-AC-004](features/FT-012-account-deletion.md#ft-012-ac-004) | planned |
| REQ-013 | [EP-006](epics/EP-006-family-conversations.md) | [FT-024](features/FT-024-photo-discussion.md) | [FT-024-AC-003](features/FT-024-photo-discussion.md#ft-024-ac-003) | planned |
| REQ-014 | [EP-004](epics/EP-004-family-events.md) | [FT-013](features/FT-013-personal-timeline.md) | [FT-013-AC-001](features/FT-013-personal-timeline.md#ft-013-ac-001), [FT-013-AC-002](features/FT-013-personal-timeline.md#ft-013-ac-002), [FT-013-AC-003](features/FT-013-personal-timeline.md#ft-013-ac-003), [FT-013-AC-004](features/FT-013-personal-timeline.md#ft-013-ac-004) | planned |
| REQ-014 | [EP-004](epics/EP-004-family-events.md) | [FT-014](features/FT-014-event-participation.md) | [FT-014-AC-001](features/FT-014-event-participation.md#ft-014-ac-001) | planned |
| REQ-014 | [EP-004](epics/EP-004-family-events.md) | [FT-015](features/FT-015-shared-event-album.md) | [FT-015-AC-003](features/FT-015-shared-event-album.md#ft-015-ac-003) | planned |
| REQ-015 | [EP-004](epics/EP-004-family-events.md) | [FT-014](features/FT-014-event-participation.md) | [FT-014-AC-001](features/FT-014-event-participation.md#ft-014-ac-001), [FT-014-AC-002](features/FT-014-event-participation.md#ft-014-ac-002), [FT-014-AC-003](features/FT-014-event-participation.md#ft-014-ac-003) | planned |
| REQ-016 | [EP-004](epics/EP-004-family-events.md) | [FT-014](features/FT-014-event-participation.md) | [FT-014-AC-002](features/FT-014-event-participation.md#ft-014-ac-002) | planned |
| REQ-016 | [EP-004](epics/EP-004-family-events.md) | [FT-015](features/FT-015-shared-event-album.md) | [FT-015-AC-001](features/FT-015-shared-event-album.md#ft-015-ac-001), [FT-015-AC-002](features/FT-015-shared-event-album.md#ft-015-ac-002), [FT-015-AC-003](features/FT-015-shared-event-album.md#ft-015-ac-003), [FT-015-AC-004](features/FT-015-shared-event-album.md#ft-015-ac-004) | planned |
| REQ-016 | [EP-004](epics/EP-004-family-events.md) | [FT-016](features/FT-016-event-visibility.md) | [FT-016-AC-002](features/FT-016-event-visibility.md#ft-016-ac-002) | planned |
| REQ-016 | [EP-004](epics/EP-004-family-events.md) | [FT-017](features/FT-017-family-chronicle.md) | [FT-017-AC-001](features/FT-017-family-chronicle.md#ft-017-ac-001) | planned |
| REQ-016 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-018](features/FT-018-interview-invitation.md) | [FT-018-AC-004](features/FT-018-interview-invitation.md#ft-018-ac-004) | planned |
| REQ-016 | [EP-006](epics/EP-006-family-conversations.md) | [FT-023](features/FT-023-event-chat.md) | [FT-023-AC-002](features/FT-023-event-chat.md#ft-023-ac-002) | planned |
| REQ-016 | [EP-006](epics/EP-006-family-conversations.md) | [FT-024](features/FT-024-photo-discussion.md) | [FT-024-AC-002](features/FT-024-photo-discussion.md#ft-024-ac-002) | planned |
| REQ-017 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-012](features/FT-012-account-deletion.md) | [FT-012-AC-003](features/FT-012-account-deletion.md#ft-012-ac-003) | planned |
| REQ-017 | [EP-004](epics/EP-004-family-events.md) | [FT-013](features/FT-013-personal-timeline.md) | [FT-013-AC-002](features/FT-013-personal-timeline.md#ft-013-ac-002) | planned |
| REQ-017 | [EP-004](epics/EP-004-family-events.md) | [FT-015](features/FT-015-shared-event-album.md) | [FT-015-AC-001](features/FT-015-shared-event-album.md#ft-015-ac-001), [FT-015-AC-004](features/FT-015-shared-event-album.md#ft-015-ac-004) | planned |
| REQ-017 | [EP-004](epics/EP-004-family-events.md) | [FT-016](features/FT-016-event-visibility.md) | [FT-016-AC-001](features/FT-016-event-visibility.md#ft-016-ac-001), [FT-016-AC-002](features/FT-016-event-visibility.md#ft-016-ac-002), [FT-016-AC-003](features/FT-016-event-visibility.md#ft-016-ac-003), [FT-016-AC-004](features/FT-016-event-visibility.md#ft-016-ac-004), [FT-016-AC-005](features/FT-016-event-visibility.md#ft-016-ac-005) | planned |
| REQ-017 | [EP-004](epics/EP-004-family-events.md) | [FT-017](features/FT-017-family-chronicle.md) | [FT-017-AC-002](features/FT-017-family-chronicle.md#ft-017-ac-002) | planned |
| REQ-017 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-018](features/FT-018-interview-invitation.md) | [FT-018-AC-002](features/FT-018-interview-invitation.md#ft-018-ac-002) | planned |
| REQ-017 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-020](features/FT-020-interview-recordings.md) | [FT-020-AC-003](features/FT-020-interview-recordings.md#ft-020-ac-003) | planned |
| REQ-018 | [EP-004](epics/EP-004-family-events.md) | [FT-015](features/FT-015-shared-event-album.md) | [FT-015-AC-002](features/FT-015-shared-event-album.md#ft-015-ac-002) | planned |
| REQ-018 | [EP-004](epics/EP-004-family-events.md) | [FT-017](features/FT-017-family-chronicle.md) | [FT-017-AC-001](features/FT-017-family-chronicle.md#ft-017-ac-001), [FT-017-AC-002](features/FT-017-family-chronicle.md#ft-017-ac-002) | planned |
| REQ-018 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-018](features/FT-018-interview-invitation.md) | [FT-018-AC-004](features/FT-018-interview-invitation.md#ft-018-ac-004) | planned |
| REQ-019 | [EP-004](epics/EP-004-family-events.md) | [FT-016](features/FT-016-event-visibility.md) | [FT-016-AC-003](features/FT-016-event-visibility.md#ft-016-ac-003) | planned |
| REQ-019 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-018](features/FT-018-interview-invitation.md) | [FT-018-AC-001](features/FT-018-interview-invitation.md#ft-018-ac-001), [FT-018-AC-002](features/FT-018-interview-invitation.md#ft-018-ac-002), [FT-018-AC-003](features/FT-018-interview-invitation.md#ft-018-ac-003), [FT-018-AC-005](features/FT-018-interview-invitation.md#ft-018-ac-005) | planned |
| REQ-019 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-019](features/FT-019-guided-interview.md) | [FT-019-AC-002](features/FT-019-guided-interview.md#ft-019-ac-002) | planned |
| REQ-020 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-019](features/FT-019-guided-interview.md) | [FT-019-AC-001](features/FT-019-guided-interview.md#ft-019-ac-001), [FT-019-AC-002](features/FT-019-guided-interview.md#ft-019-ac-002) | planned |
| REQ-020 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-021](features/FT-021-telegram-reminders.md) | [FT-021-AC-002](features/FT-021-telegram-reminders.md#ft-021-ac-002) | planned |
| REQ-021 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-018](features/FT-018-interview-invitation.md) | [FT-018-AC-003](features/FT-018-interview-invitation.md#ft-018-ac-003), [FT-018-AC-004](features/FT-018-interview-invitation.md#ft-018-ac-004), [FT-018-AC-005](features/FT-018-interview-invitation.md#ft-018-ac-005) | planned |
| REQ-021 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-020](features/FT-020-interview-recordings.md) | [FT-020-AC-001](features/FT-020-interview-recordings.md#ft-020-ac-001), [FT-020-AC-002](features/FT-020-interview-recordings.md#ft-020-ac-002), [FT-020-AC-003](features/FT-020-interview-recordings.md#ft-020-ac-003) | planned |
| REQ-022 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-021](features/FT-021-telegram-reminders.md) | [FT-021-AC-001](features/FT-021-telegram-reminders.md#ft-021-ac-001), [FT-021-AC-002](features/FT-021-telegram-reminders.md#ft-021-ac-002) | planned |
| REQ-023 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-012](features/FT-012-account-deletion.md) | [FT-012-AC-001](features/FT-012-account-deletion.md#ft-012-ac-001) | planned |
| REQ-023 | [EP-006](epics/EP-006-family-conversations.md) | [FT-022](features/FT-022-tree-chat.md) | [FT-022-AC-001](features/FT-022-tree-chat.md#ft-022-ac-001), [FT-022-AC-002](features/FT-022-tree-chat.md#ft-022-ac-002) | planned |
| REQ-023 | [EP-006](epics/EP-006-family-conversations.md) | [FT-023](features/FT-023-event-chat.md) | [FT-023-AC-001](features/FT-023-event-chat.md#ft-023-ac-001), [FT-023-AC-002](features/FT-023-event-chat.md#ft-023-ac-002) | planned |
| REQ-023 | [EP-006](epics/EP-006-family-conversations.md) | [FT-024](features/FT-024-photo-discussion.md) | [FT-024-AC-001](features/FT-024-photo-discussion.md#ft-024-ac-001), [FT-024-AC-002](features/FT-024-photo-discussion.md#ft-024-ac-002), [FT-024-AC-003](features/FT-024-photo-discussion.md#ft-024-ac-003) | planned |
| REQ-024 | [EP-006](epics/EP-006-family-conversations.md) | [FT-022](features/FT-022-tree-chat.md) | [FT-022-AC-001](features/FT-022-tree-chat.md#ft-022-ac-001) | planned |
| REQ-024 | [EP-006](epics/EP-006-family-conversations.md) | [FT-023](features/FT-023-event-chat.md) | [FT-023-AC-001](features/FT-023-event-chat.md#ft-023-ac-001) | planned |
| REQ-024 | [EP-006](epics/EP-006-family-conversations.md) | [FT-024](features/FT-024-photo-discussion.md) | [FT-024-AC-001](features/FT-024-photo-discussion.md#ft-024-ac-001), [FT-024-AC-003](features/FT-024-photo-discussion.md#ft-024-ac-003) | planned |
| REQ-025 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-002](features/FT-001-first-family-tree.md#ft-001-ac-002), [FT-001-AC-014](features/FT-001-first-family-tree.md#ft-001-ac-014) | verified |
| REQ-025 | [EP-001](epics/EP-001-family-tree.md) | [FT-002](features/FT-002-tree-invitation.md) | [FT-002-AC-001](features/FT-002-tree-invitation.md#ft-002-ac-001), [FT-002-AC-002](features/FT-002-tree-invitation.md#ft-002-ac-002), [FT-002-AC-006](features/FT-002-tree-invitation.md#ft-002-ac-006), [FT-002-AC-007](features/FT-002-tree-invitation.md#ft-002-ac-007), [FT-002-AC-010](features/FT-002-tree-invitation.md#ft-002-ac-010) | verified |
| REQ-025 | [EP-001](epics/EP-001-family-tree.md) | [FT-003](features/FT-003-family-relationships.md) | [FT-003-AC-002](features/FT-003-family-relationships.md#ft-003-ac-002) | verified |
| REQ-025 | [EP-001](epics/EP-001-family-tree.md) | [FT-026](features/FT-026-telegram-account-linking.md) | [FT-026-AC-001](features/FT-026-telegram-account-linking.md#ft-026-ac-001) | planned |
| REQ-025 | [EP-001](epics/EP-001-family-tree.md) | [FT-027](features/FT-027-login-without-telegram.md) | [FT-027-AC-002](features/FT-027-login-without-telegram.md#ft-027-ac-002) | planned |
| REQ-025 | [EP-001](epics/EP-001-family-tree.md) | [FT-028](features/FT-028-foreign-account-registration.md) | [FT-028-AC-003](features/FT-028-foreign-account-registration.md#ft-028-ac-003) | planned |
| REQ-025 | [EP-002](epics/EP-002-personal-archive.md) | [FT-005](features/FT-005-person-profile.md) | [FT-005-AC-001](features/FT-005-person-profile.md#ft-005-ac-001), [FT-005-AC-003](features/FT-005-person-profile.md#ft-005-ac-003) | planned |
| REQ-025 | [EP-002](epics/EP-002-personal-archive.md) | [FT-007](features/FT-007-family-memories.md) | [FT-007-AC-001](features/FT-007-family-memories.md#ft-007-ac-001) | planned |
| REQ-025 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-009](features/FT-009-profile-editing.md) | [FT-009-AC-002](features/FT-009-profile-editing.md#ft-009-ac-002), [FT-009-AC-004](features/FT-009-profile-editing.md#ft-009-ac-004), [FT-009-AC-005](features/FT-009-profile-editing.md#ft-009-ac-005) | planned |
| REQ-025 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-010](features/FT-010-profile-history.md) | [FT-010-AC-001](features/FT-010-profile-history.md#ft-010-ac-001), [FT-010-AC-002](features/FT-010-profile-history.md#ft-010-ac-002) | planned |
| REQ-025 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-011](features/FT-011-death-confirmation.md) | [FT-011-AC-002](features/FT-011-death-confirmation.md#ft-011-ac-002) | planned |
| REQ-025 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-012](features/FT-012-account-deletion.md) | [FT-012-AC-001](features/FT-012-account-deletion.md#ft-012-ac-001), [FT-012-AC-002](features/FT-012-account-deletion.md#ft-012-ac-002), [FT-012-AC-003](features/FT-012-account-deletion.md#ft-012-ac-003), [FT-012-AC-004](features/FT-012-account-deletion.md#ft-012-ac-004) | planned |
| REQ-025 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-025](features/FT-025-phone-number-change.md) | [FT-025-AC-001](features/FT-025-phone-number-change.md#ft-025-ac-001) | planned |
| REQ-025 | [EP-004](epics/EP-004-family-events.md) | [FT-013](features/FT-013-personal-timeline.md) | [FT-013-AC-001](features/FT-013-personal-timeline.md#ft-013-ac-001) | planned |
| REQ-025 | [EP-004](epics/EP-004-family-events.md) | [FT-014](features/FT-014-event-participation.md) | [FT-014-AC-003](features/FT-014-event-participation.md#ft-014-ac-003) | planned |
| REQ-025 | [EP-004](epics/EP-004-family-events.md) | [FT-015](features/FT-015-shared-event-album.md) | [FT-015-AC-001](features/FT-015-shared-event-album.md#ft-015-ac-001), [FT-015-AC-003](features/FT-015-shared-event-album.md#ft-015-ac-003) | planned |
| REQ-025 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-018](features/FT-018-interview-invitation.md) | [FT-018-AC-003](features/FT-018-interview-invitation.md#ft-018-ac-003), [FT-018-AC-004](features/FT-018-interview-invitation.md#ft-018-ac-004), [FT-018-AC-005](features/FT-018-interview-invitation.md#ft-018-ac-005) | planned |
| REQ-025 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-020](features/FT-020-interview-recordings.md) | [FT-020-AC-001](features/FT-020-interview-recordings.md#ft-020-ac-001), [FT-020-AC-002](features/FT-020-interview-recordings.md#ft-020-ac-002) | planned |
| REQ-025 | [EP-006](epics/EP-006-family-conversations.md) | [FT-022](features/FT-022-tree-chat.md) | [FT-022-AC-002](features/FT-022-tree-chat.md#ft-022-ac-002) | planned |
| REQ-025 | [EP-006](epics/EP-006-family-conversations.md) | [FT-023](features/FT-023-event-chat.md) | [FT-023-AC-002](features/FT-023-event-chat.md#ft-023-ac-002) | planned |
| REQ-025 | [EP-006](epics/EP-006-family-conversations.md) | [FT-024](features/FT-024-photo-discussion.md) | [FT-024-AC-002](features/FT-024-photo-discussion.md#ft-024-ac-002), [FT-024-AC-003](features/FT-024-photo-discussion.md#ft-024-ac-003) | planned |
| REQ-026 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-003](features/FT-001-first-family-tree.md#ft-001-ac-003), [FT-001-AC-013](features/FT-001-first-family-tree.md#ft-001-ac-013), [FT-001-AC-016](features/FT-001-first-family-tree.md#ft-001-ac-016), [изоляция тестовых семей](contracts/resource-access.md#тестовый-вход-на-stage) | verified |
| REQ-026 | [EP-001](epics/EP-001-family-tree.md) | [FT-002](features/FT-002-tree-invitation.md) | [FT-002-AC-002](features/FT-002-tree-invitation.md#ft-002-ac-002), [FT-002-AC-004](features/FT-002-tree-invitation.md#ft-002-ac-004), [FT-002-AC-005](features/FT-002-tree-invitation.md#ft-002-ac-005), [FT-002-AC-006](features/FT-002-tree-invitation.md#ft-002-ac-006), [FT-002-AC-007](features/FT-002-tree-invitation.md#ft-002-ac-007), [FT-002-AC-008](features/FT-002-tree-invitation.md#ft-002-ac-008), [FT-002-AC-009](features/FT-002-tree-invitation.md#ft-002-ac-009), [FT-002-AC-010](features/FT-002-tree-invitation.md#ft-002-ac-010) | verified |
| REQ-026 | [EP-001](epics/EP-001-family-tree.md) | [FT-003](features/FT-003-family-relationships.md) | [FT-003-AC-002](features/FT-003-family-relationships.md#ft-003-ac-002) | verified |
| REQ-026 | [EP-001](epics/EP-001-family-tree.md) | [FT-004](features/FT-004-kinship-path.md) | [FT-004-AC-001](features/FT-004-kinship-path.md#ft-004-ac-001) | verified |
| REQ-026 | [EP-001](epics/EP-001-family-tree.md) | [FT-026](features/FT-026-telegram-account-linking.md) | [FT-026-AC-001](features/FT-026-telegram-account-linking.md#ft-026-ac-001), [FT-026-AC-002](features/FT-026-telegram-account-linking.md#ft-026-ac-002), [FT-026-AC-003](features/FT-026-telegram-account-linking.md#ft-026-ac-003), [FT-026-AC-004](features/FT-026-telegram-account-linking.md#ft-026-ac-004) | planned |
| REQ-026 | [EP-001](epics/EP-001-family-tree.md) | [FT-027](features/FT-027-login-without-telegram.md) | [FT-027-AC-002](features/FT-027-login-without-telegram.md#ft-027-ac-002) | planned |
| REQ-026 | [EP-001](epics/EP-001-family-tree.md) | [FT-028](features/FT-028-foreign-account-registration.md) | [FT-028-AC-004](features/FT-028-foreign-account-registration.md#ft-028-ac-004) | planned |
| REQ-026 | [EP-001](epics/EP-001-family-tree.md) | [FT-029](features/FT-029-session-duration.md) | [FT-029-AC-005](features/FT-029-session-duration.md#ft-029-ac-005) | planned |
| REQ-026 | [EP-002](epics/EP-002-personal-archive.md) | [FT-005](features/FT-005-person-profile.md) | [FT-005-AC-001](features/FT-005-person-profile.md#ft-005-ac-001), [FT-005-AC-004](features/FT-005-person-profile.md#ft-005-ac-004) | planned |
| REQ-026 | [EP-002](epics/EP-002-personal-archive.md) | [FT-006](features/FT-006-profile-sources.md) | [FT-006-AC-001](features/FT-006-profile-sources.md#ft-006-ac-001) | planned |
| REQ-026 | [EP-002](epics/EP-002-personal-archive.md) | [FT-007](features/FT-007-family-memories.md) | [FT-007-AC-002](features/FT-007-family-memories.md#ft-007-ac-002) | planned |
| REQ-026 | [EP-002](epics/EP-002-personal-archive.md) | [FT-008](features/FT-008-biography-overlap.md) | [FT-008-AC-001](features/FT-008-biography-overlap.md#ft-008-ac-001) | planned |
| REQ-026 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-009](features/FT-009-profile-editing.md) | [FT-009-AC-001](features/FT-009-profile-editing.md#ft-009-ac-001) | planned |
| REQ-026 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-011](features/FT-011-death-confirmation.md) | [FT-011-AC-001](features/FT-011-death-confirmation.md#ft-011-ac-001) | planned |
| REQ-026 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-012](features/FT-012-account-deletion.md) | [FT-012-AC-002](features/FT-012-account-deletion.md#ft-012-ac-002), [FT-012-AC-003](features/FT-012-account-deletion.md#ft-012-ac-003), [FT-012-AC-004](features/FT-012-account-deletion.md#ft-012-ac-004) | planned |
| REQ-026 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-025](features/FT-025-phone-number-change.md) | [FT-025-AC-001](features/FT-025-phone-number-change.md#ft-025-ac-001) | planned |
| REQ-026 | [EP-004](epics/EP-004-family-events.md) | [FT-015](features/FT-015-shared-event-album.md) | [FT-015-AC-004](features/FT-015-shared-event-album.md#ft-015-ac-004) | planned |
| REQ-026 | [EP-004](epics/EP-004-family-events.md) | [FT-016](features/FT-016-event-visibility.md) | [FT-016-AC-001](features/FT-016-event-visibility.md#ft-016-ac-001), [FT-016-AC-002](features/FT-016-event-visibility.md#ft-016-ac-002), [FT-016-AC-003](features/FT-016-event-visibility.md#ft-016-ac-003), [FT-016-AC-004](features/FT-016-event-visibility.md#ft-016-ac-004), [FT-016-AC-005](features/FT-016-event-visibility.md#ft-016-ac-005) | planned |
| REQ-026 | [EP-004](epics/EP-004-family-events.md) | [FT-017](features/FT-017-family-chronicle.md) | [FT-017-AC-002](features/FT-017-family-chronicle.md#ft-017-ac-002) | planned |
| REQ-026 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-018](features/FT-018-interview-invitation.md) | [FT-018-AC-001](features/FT-018-interview-invitation.md#ft-018-ac-001), [FT-018-AC-004](features/FT-018-interview-invitation.md#ft-018-ac-004) | planned |
| REQ-026 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-019](features/FT-019-guided-interview.md) | [FT-019-AC-002](features/FT-019-guided-interview.md#ft-019-ac-002) | planned |
| REQ-026 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-020](features/FT-020-interview-recordings.md) | [FT-020-AC-003](features/FT-020-interview-recordings.md#ft-020-ac-003) | planned |
| REQ-026 | [EP-006](epics/EP-006-family-conversations.md) | [FT-022](features/FT-022-tree-chat.md) | [FT-022-AC-001](features/FT-022-tree-chat.md#ft-022-ac-001) | planned |
| REQ-026 | [EP-006](epics/EP-006-family-conversations.md) | [FT-023](features/FT-023-event-chat.md) | [FT-023-AC-001](features/FT-023-event-chat.md#ft-023-ac-001) | planned |
| REQ-026 | [EP-006](epics/EP-006-family-conversations.md) | [FT-024](features/FT-024-photo-discussion.md) | [FT-024-AC-001](features/FT-024-photo-discussion.md#ft-024-ac-001), [FT-024-AC-003](features/FT-024-photo-discussion.md#ft-024-ac-003) | planned |
| REQ-027 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-003](features/FT-001-first-family-tree.md#ft-001-ac-003), [FT-001-AC-016](features/FT-001-first-family-tree.md#ft-001-ac-016) | verified |
| REQ-027 | [EP-001](epics/EP-001-family-tree.md) | [FT-002](features/FT-002-tree-invitation.md) | [FT-002-AC-001](features/FT-002-tree-invitation.md#ft-002-ac-001), [FT-002-AC-003](features/FT-002-tree-invitation.md#ft-002-ac-003), [FT-002-AC-005](features/FT-002-tree-invitation.md#ft-002-ac-005), [FT-002-AC-006](features/FT-002-tree-invitation.md#ft-002-ac-006) | verified |
| REQ-027 | [EP-001](epics/EP-001-family-tree.md) | [FT-026](features/FT-026-telegram-account-linking.md) | [FT-026-AC-001](features/FT-026-telegram-account-linking.md#ft-026-ac-001), [FT-026-AC-002](features/FT-026-telegram-account-linking.md#ft-026-ac-002) | planned |
| REQ-027 | [EP-001](epics/EP-001-family-tree.md) | [FT-027](features/FT-027-login-without-telegram.md) | [FT-027-AC-001](features/FT-027-login-without-telegram.md#ft-027-ac-001) | planned |
| REQ-027 | [EP-001](epics/EP-001-family-tree.md) | [FT-028](features/FT-028-foreign-account-registration.md) | [FT-028-AC-001](features/FT-028-foreign-account-registration.md#ft-028-ac-001) | planned |
| REQ-027 | [EP-001](epics/EP-001-family-tree.md) | [FT-029](features/FT-029-session-duration.md) | [FT-029-AC-002](features/FT-029-session-duration.md#ft-029-ac-002), [FT-029-AC-004](features/FT-029-session-duration.md#ft-029-ac-004), [FT-029-AC-006](features/FT-029-session-duration.md#ft-029-ac-006), [FT-029-AC-007](features/FT-029-session-duration.md#ft-029-ac-007) | planned |
| REQ-027 | [EP-002](epics/EP-002-personal-archive.md) | [FT-005](features/FT-005-person-profile.md) | [FT-005-AC-001](features/FT-005-person-profile.md#ft-005-ac-001) | planned |
| REQ-027 | [EP-002](epics/EP-002-personal-archive.md) | [FT-007](features/FT-007-family-memories.md) | [FT-007-AC-001](features/FT-007-family-memories.md#ft-007-ac-001), [FT-007-AC-002](features/FT-007-family-memories.md#ft-007-ac-002) | planned |
| REQ-027 | [EP-002](epics/EP-002-personal-archive.md) | [FT-008](features/FT-008-biography-overlap.md) | [FT-008-AC-001](features/FT-008-biography-overlap.md#ft-008-ac-001) | planned |
| REQ-027 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-025](features/FT-025-phone-number-change.md) | [FT-025-AC-002](features/FT-025-phone-number-change.md#ft-025-ac-002), [FT-025-AC-004](features/FT-025-phone-number-change.md#ft-025-ac-004), [FT-025-AC-005](features/FT-025-phone-number-change.md#ft-025-ac-005) | planned |
| REQ-027 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-018](features/FT-018-interview-invitation.md) | [FT-018-AC-001](features/FT-018-interview-invitation.md#ft-018-ac-001), [FT-018-AC-002](features/FT-018-interview-invitation.md#ft-018-ac-002), [FT-018-AC-004](features/FT-018-interview-invitation.md#ft-018-ac-004) | planned |
| REQ-027 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-019](features/FT-019-guided-interview.md) | [FT-019-AC-001](features/FT-019-guided-interview.md#ft-019-ac-001) | planned |
| REQ-027 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-020](features/FT-020-interview-recordings.md) | [FT-020-AC-001](features/FT-020-interview-recordings.md#ft-020-ac-001) | planned |
| REQ-027 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-021](features/FT-021-telegram-reminders.md) | [FT-021-AC-001](features/FT-021-telegram-reminders.md#ft-021-ac-001) | planned |
| REQ-027 | [EP-006](epics/EP-006-family-conversations.md) | [FT-022](features/FT-022-tree-chat.md) | [FT-022-AC-001](features/FT-022-tree-chat.md#ft-022-ac-001) | planned |
| REQ-028 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-001](features/FT-001-first-family-tree.md#ft-001-ac-001), [FT-001-AC-013](features/FT-001-first-family-tree.md#ft-001-ac-013) | verified |
| REQ-028 | [EP-002](epics/EP-002-personal-archive.md) | [FT-005](features/FT-005-person-profile.md) | [FT-005-AC-003](features/FT-005-person-profile.md#ft-005-ac-003) | planned |
| REQ-028 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-018](features/FT-018-interview-invitation.md) | [FT-018-AC-001](features/FT-018-interview-invitation.md#ft-018-ac-001) | planned |
| REQ-028 | [EP-005](epics/EP-005-voice-interviews.md) | [FT-020](features/FT-020-interview-recordings.md) | [FT-020-AC-002](features/FT-020-interview-recordings.md#ft-020-ac-002), [FT-020-AC-003](features/FT-020-interview-recordings.md#ft-020-ac-003) | planned |
| REQ-028 | [EP-006](epics/EP-006-family-conversations.md) | [FT-022](features/FT-022-tree-chat.md) | [FT-022-AC-002](features/FT-022-tree-chat.md#ft-022-ac-002) | planned |
| REQ-029 | [EP-001](epics/EP-001-family-tree.md) | [FT-026](features/FT-026-telegram-account-linking.md) | [FT-026-AC-004](features/FT-026-telegram-account-linking.md#ft-026-ac-004) | planned |
| REQ-029 | [EP-001](epics/EP-001-family-tree.md) | [FT-029](features/FT-029-session-duration.md) | [FT-029-AC-003](features/FT-029-session-duration.md#ft-029-ac-003) | planned |
| REQ-029 | [EP-003](epics/EP-003-card-stewardship.md) | [FT-025](features/FT-025-phone-number-change.md) | [FT-025-AC-001](features/FT-025-phone-number-change.md#ft-025-ac-001), [FT-025-AC-002](features/FT-025-phone-number-change.md#ft-025-ac-002), [FT-025-AC-003](features/FT-025-phone-number-change.md#ft-025-ac-003), [FT-025-AC-004](features/FT-025-phone-number-change.md#ft-025-ac-004), [FT-025-AC-005](features/FT-025-phone-number-change.md#ft-025-ac-005) | planned |
| REQ-030 | [EP-001](epics/EP-001-family-tree.md) | [FT-026](features/FT-026-telegram-account-linking.md) | [FT-026-AC-001](features/FT-026-telegram-account-linking.md#ft-026-ac-001), [FT-026-AC-002](features/FT-026-telegram-account-linking.md#ft-026-ac-002), [FT-026-AC-003](features/FT-026-telegram-account-linking.md#ft-026-ac-003), [FT-026-AC-004](features/FT-026-telegram-account-linking.md#ft-026-ac-004) | planned |
| REQ-031 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-004](features/FT-001-first-family-tree.md#ft-001-ac-004) | verified |
| REQ-031 | [EP-001](epics/EP-001-family-tree.md) | [FT-027](features/FT-027-login-without-telegram.md) | [FT-027-AC-001](features/FT-027-login-without-telegram.md#ft-027-ac-001), [FT-027-AC-002](features/FT-027-login-without-telegram.md#ft-027-ac-002), [FT-027-AC-003](features/FT-027-login-without-telegram.md#ft-027-ac-003) | planned |
| REQ-031 | [EP-001](epics/EP-001-family-tree.md) | [FT-028](features/FT-028-foreign-account-registration.md) | [FT-028-AC-002](features/FT-028-foreign-account-registration.md#ft-028-ac-002) | planned |
| REQ-032 | [EP-001](epics/EP-001-family-tree.md) | [FT-028](features/FT-028-foreign-account-registration.md) | [FT-028-AC-001](features/FT-028-foreign-account-registration.md#ft-028-ac-001), [FT-028-AC-002](features/FT-028-foreign-account-registration.md#ft-028-ac-002), [FT-028-AC-003](features/FT-028-foreign-account-registration.md#ft-028-ac-003), [FT-028-AC-004](features/FT-028-foreign-account-registration.md#ft-028-ac-004) | planned |
| REQ-033 | [EP-001](epics/EP-001-family-tree.md) | [FT-029](features/FT-029-session-duration.md) | [FT-029-AC-001](features/FT-029-session-duration.md#ft-029-ac-001), [FT-029-AC-002](features/FT-029-session-duration.md#ft-029-ac-002), [FT-029-AC-003](features/FT-029-session-duration.md#ft-029-ac-003), [FT-029-AC-004](features/FT-029-session-duration.md#ft-029-ac-004), [FT-029-AC-005](features/FT-029-session-duration.md#ft-029-ac-005), [FT-029-AC-006](features/FT-029-session-duration.md#ft-029-ac-006), [FT-029-AC-007](features/FT-029-session-duration.md#ft-029-ac-007) | planned |
| REQ-039 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-005](features/FT-001-first-family-tree.md#ft-001-ac-005), [FT-001-AC-006](features/FT-001-first-family-tree.md#ft-001-ac-006), [FT-001-AC-007](features/FT-001-first-family-tree.md#ft-001-ac-007), [FT-001-AC-009](features/FT-001-first-family-tree.md#ft-001-ac-009), [FT-001-AC-010](features/FT-001-first-family-tree.md#ft-001-ac-010), [FT-001-AC-011](features/FT-001-first-family-tree.md#ft-001-ac-011) | verified |
| REQ-040 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-008](features/FT-001-first-family-tree.md#ft-001-ac-008) | verified |
| REQ-040 | [EP-001](epics/EP-001-family-tree.md) | [FT-003](features/FT-003-family-relationships.md) | [FT-003-AC-002](features/FT-003-family-relationships.md#ft-003-ac-002) | verified |
| REQ-040 | [EP-004](epics/EP-004-family-events.md) | [FT-013](features/FT-013-personal-timeline.md) | [FT-013-AC-004](features/FT-013-personal-timeline.md#ft-013-ac-004) | planned |
| REQ-041 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-009](features/FT-001-first-family-tree.md#ft-001-ac-009), [FT-001-AC-010](features/FT-001-first-family-tree.md#ft-001-ac-010), [FT-001-AC-011](features/FT-001-first-family-tree.md#ft-001-ac-011) | verified |
| REQ-042 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-012](features/FT-001-first-family-tree.md#ft-001-ac-012) | verified |
| REQ-042 | [EP-001](epics/EP-001-family-tree.md) | [FT-004](features/FT-004-kinship-path.md) | [FT-004-AC-001](features/FT-004-kinship-path.md#ft-004-ac-001) | verified |
| REQ-043 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-017](features/FT-001-first-family-tree.md#ft-001-ac-017), [FT-001-AC-019](features/FT-001-first-family-tree.md#ft-001-ac-019), [FT-001-AC-020](features/FT-001-first-family-tree.md#ft-001-ac-020) | verified |
| REQ-043 | [EP-001](epics/EP-001-family-tree.md) | [FT-002](features/FT-002-tree-invitation.md) | [FT-002-AC-012](features/FT-002-tree-invitation.md#ft-002-ac-012), [FT-002-AC-013](features/FT-002-tree-invitation.md#ft-002-ac-013) | verified |
| REQ-044 | [EP-001](epics/EP-001-family-tree.md) | [FT-001](features/FT-001-first-family-tree.md) | [FT-001-AC-018](features/FT-001-first-family-tree.md#ft-001-ac-018), [FT-001-AC-019](features/FT-001-first-family-tree.md#ft-001-ac-019), [FT-001-AC-020](features/FT-001-first-family-tree.md#ft-001-ac-020) | verified |
| REQ-045 | [EP-001](epics/EP-001-family-tree.md) | [FT-002](features/FT-002-tree-invitation.md) | [FT-002-AC-011](features/FT-002-tree-invitation.md#ft-002-ac-011), [FT-002-AC-012](features/FT-002-tree-invitation.md#ft-002-ac-012), [FT-002-AC-013](features/FT-002-tree-invitation.md#ft-002-ac-013) | verified |
| REQ-046 | [EP-001](epics/EP-001-family-tree.md) | [FT-035](features/FT-035-user-settings.md) | [FT-035-AC-001](features/FT-035-user-settings.md#ft-035-ac-001), [FT-035-AC-002](features/FT-035-user-settings.md#ft-035-ac-002), [FT-035-AC-003](features/FT-035-user-settings.md#ft-035-ac-003), [FT-035-AC-004](features/FT-035-user-settings.md#ft-035-ac-004) | verified |

### Проверки «Глобального рода мира»

| REQ | Epic | Feature | Test | Lifecycle |
|---|---|---|---|---|
| REQ-025 | [EP-007](epics/EP-007-world-tree.md) | [FT-031](features/FT-031-family-tradition.md) | [FT-031-AC-002](features/FT-031-family-tradition.md#ft-031-ac-002) | planned |
| REQ-026 | [EP-007](epics/EP-007-world-tree.md) | [FT-033](features/FT-033-family-introductions.md) | [FT-033-AC-002](features/FT-033-family-introductions.md#ft-033-ac-002) | planned |
| REQ-034 | [EP-007](epics/EP-007-world-tree.md) | [FT-030](features/FT-030-world-tree.md) | [FT-030-AC-001](features/FT-030-world-tree.md#ft-030-ac-001), [FT-030-AC-002](features/FT-030-world-tree.md#ft-030-ac-002) | planned |
| REQ-035 | [EP-007](epics/EP-007-world-tree.md) | [FT-031](features/FT-031-family-tradition.md) | [FT-031-AC-001](features/FT-031-family-tradition.md#ft-031-ac-001), [FT-031-AC-002](features/FT-031-family-tradition.md#ft-031-ac-002) | planned |
| REQ-036 | [EP-007](epics/EP-007-world-tree.md) | [FT-032](features/FT-032-family-count.md) | [FT-032-AC-001](features/FT-032-family-count.md#ft-032-ac-001) | planned |
| REQ-037 | [EP-007](epics/EP-007-world-tree.md) | [FT-033](features/FT-033-family-introductions.md) | [FT-033-AC-001](features/FT-033-family-introductions.md#ft-033-ac-001), [FT-033-AC-002](features/FT-033-family-introductions.md#ft-033-ac-002) | planned |
| REQ-038 | [EP-007](epics/EP-007-world-tree.md) | [FT-034](features/FT-034-historical-figures.md) | [FT-034-AC-001](features/FT-034-historical-figures.md#ft-034-ac-001) | planned |
