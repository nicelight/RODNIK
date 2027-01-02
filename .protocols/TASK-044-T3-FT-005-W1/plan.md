# Plan — TASK-044-T3-FT-005-W1

## Goal
Из дерева, поиска и прямого адреса открывается разрешённая карточка с существующим именем, вариантами и доступными основными сведениями; сохраняется редактор имени с ревизией. Закрытие и возврат из приглашения сохраняют выбор/раскладку и черновик исходного адресата. Обычный выбор и сравнение FT-004 остаются самостоятельными; с обычного поиска или кнопки «Карточка» открывается нужный человек, возврат восстанавливает контекст.

## Scope and non-goals
- W1 standalone profile for existing fields only; no W2 schema, W3 biographies, new media or new module graph. Maintain existing FT-004 and invitation/settings transitions.
- Contract and authorization are owned by Tree and Access respectively; clients use actual API schema.

## Planned change surface (advisory)
- `backend/tree/person_profile.go`
- `backend/tree/tree_http.go`
- `backend/rodnik.openapi.yaml`
- `frontend/src/tree/FamilyTree.vue`
- `frontend/src/tree/mergeFamily.ts`
- `frontend/src/tree/readFamily.ts`
- `frontend/src/tree/useNameEditor.ts`
- `frontend/src/profile/`
- `frontend/src/access/TelegramSignIn.vue`
- `frontend/src/stage.ts`
- `frontend/person-profile.spec.ts`
- `frontend/frontend-state.spec.ts`
- `frontend/src/tree/useKinshipPath.ts`
- `frontend/src/StageShell.vue`
- `frontend/src/access/telegramBack.ts`
- `frontend/src/access/UserSettings.vue`
- `frontend/kinship-path.spec.ts`
- `frontend/user-settings.spec.ts`
- `frontend/relative-search.spec.ts`
- `frontend/person-name.spec.ts`
- `frontend/src/tree/useNameEditor.test.ts`

No hard write boundary is set in card; additional paths only when needed for this same result. Confirm actual diff and touched consumers at implementation/handoff; no forbidden/production changes.

## Claim-linked RED/GREEN
- accepted claim: FT-005-AC-001 (W1 partial result), REQ-005/026/027.
- RED: valid task-level API/browser scenario on pristine baseline lacks independently opening profile/guarded read; baseline existing name-PATCH behavior not a new RED.
- GREEN: same scenario proves independent opening, direct URL, legacy PATCH compatibility, authenticated viewer and revision, plus task-specific preservation of tree/nav and async state.
- Isolated synthetic DB, no production; record command, real output and cleanup. If environment prevents RED, report exact failure separately, never equate setup failure to claim RED.

## Verification targets
- FT-005-AC-001 · Открыть карточку Джамшеда (Ҷамшед) из дерева, поиска и прямой ссылки; сохранить имя/варианты, новое значение с ревизией доступно при повторном входе; неизвестные поля не показаны. Проверить свой/чужой адрес и действующий PATCH прежнего клиента.
- FT-005-AC-001 · A→B→A и отдельно поздний успех/ошибка первого открытия; сохранить имя в A с поздним GET дерева, который добавляет новые связи, но не откатывает имя. Во время сохранения ввод и повтор этой формы заблокированы, остальные действия доступны. Неудачная сверка остаётся заблокированной даже после другого действия. Проверить 409/approval_required, пустой 403, смену участника в том же дереве, поздний 401 прежней сессии, выход/Back, возврат из приглашения с собственным черновиком. Прокрутка карточки не двигает холст.
- FT-005-AC-001 · На реальном FT-004: обычный выбор показывает верный путь, кнопка открывает карточку; поиск вне сравнения открывает, в сравнении задаёт конец пары. Из карточки перейти в другую и назад; сохранить масштаб, прокрутку viewport, раскрытые/временно раскрытые ветви, координаты, выделение и вид пути. Проверить группу/перемещение и терминальную ветвь, отсутствие нежеланного открытия. После смены имени путь сообщает обновлённое имя из принятой ревизии, старый ответ не откатывает его.
- FT-005-AC-001 · Профили широкий/узкий/низкий: панель и холст, фокус и sticky закрытие; один Back/Esc/Telegram Back при карточке поверх дерева, настройках поверх карточки, приглашении и режиме сравнения; возврат из прямого URL без истории корректен. Проверить прямой чужой/несуществующий cardId, позднюю ошибку, смену аккаунта того же дерева и серверный отказ намерению старого viewer без изменения карточки.
- FT-005-AC-001 · Получить полную карточку r1, затем короткий r3 и задержанный GET r2; не показать устаревшие сведения. Отправить A, перейти к B и принять A r4: изменяется только A. Имитировать 503 и повреждённый ответ после фиксации; read-only сверка подтверждает только текущее значение, не автора, неоднозначность блокирует новую отправку. Проверить legacy PATCH {revision} и совместимый серверный ответ.

## Required gates
- [ ] Go и sqlc: `go -C backend generate ./...`
- [ ] OpenAPI Vue: `npm --prefix frontend run generate:api`
- [ ] Go PostgreSQL: `go -C backend test -count=1 ./...`
- [ ] Vue: `npm --prefix frontend run build:stage`
- [ ] Vitest: `cd frontend && npx vitest run src`
- [ ] Карточка: `cd frontend && npx playwright test frontend-state.spec.ts person-profile.spec.ts person-name.spec.ts relative-search.spec.ts kinship-path.spec.ts tree-selection.spec.ts tree-zoom.spec.ts portrait-drag.spec.ts user-settings.spec.ts invite-relative.spec.ts --reporter=list`
- [ ] Vue production: `npm --prefix frontend run build`

## Handoff
- Backend executor owns API/permissions contracts + generated backend code and backend tests. Frontend executor owns panel/navigation/edit state and frontend tests; coordinate generated API and avoid conflicting changes. Independent verifier reviews task once implementation is complete. Orchestrator owns disposition; do not close with missing mandatory gates or independent verification.
