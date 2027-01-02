# Red Verification — TASK-042-T3-FT-004-W1

## Semantic target
- REQ-004/026, FT-004-AC-001 (server slice) and AC-002: one shortest allowed directed path, uncertainty or absence, no unrelated family data, current participant/selection only.
- Accepted authorities: task card, approved plan revision 2, HTTP «Путь родства», resource access «Полномочия на действие», system graph, frontend «Выбор пары и путь», state guide and PostgreSQL isolation.

## Evidence and adversarial coverage

### Облачная проверка W1
- Independent static examination of current W1 diff against e2b88fe; functional verifier runs separately. Examined actual UI logs: `frontend/kinship-final.log` (11/11), `frontend/playwright.log` (44/44), `frontend/vitest.log` (26/26) in task evidence directory. Browser tests use synthetic mock API; not actual backend proof.
- `backend/tree/kinship_path.go`: explicit read-only repeatable-read transaction; existing `ForTreeRead` and both endpoint membership checks precede search; all fact reads use returned member tree ID. `backend/tree/start_tree.sql` tree-scopes people, links and marriages. `backend/tree/tree_http.go` common response maps access denial to empty 403, no-store. Reviewed isolated DB fixture source; no successful runtime execution established.
- `backend/tree/kinship/path.go` BFS visits each eligible person once, filters extra biological edge to direct selected endpoints, stable destination IDs, current union preferred over prior union of same pair; former status, known/unknown gender and per-step uncertainty preserved. Unknown result has no path or role. Pure path and wire tests exercise these distinctions.
- `frontend/src/tree/useKinshipPath.ts`, `FamilyTree.vue`, `readFamily.ts`: pair identity includes tree/person, cancellation and generation guard suppress stale success and error; hide path on read denial/visibility change; re-read participant identity on return from invitation; retry errors distinct from genuine unknown. Browser logs establish these observable UI transitions with mocked response; they do not establish actual session/DB integration.

### Повторная проверка W1 на 5396314

Проверены исходники backend и frontend без изменений относительно 5396314. План и Backbone имеют ревизию 2. Предыдущая пауза была вызвана недоступностью Unix-сокета PostgreSQL в облаке. Теперь вместо допуска с остаточным риском получены результаты независимого прогона в изолированном PostgreSQL. Локальные журналы хранятся в каталогах потока `qa-ft004.n8kysoGU/pg-functional/` и `qa-ft004.n8kysoGU/browser/`.

- В `red.log` на e2b88fe и `target.log` на 5396314 запускалась побайтно одинаковая фикстура `TestKinshipPathFT004`. До реализации она доходила до HTTP и получала 404. Теперь у Али и Марьям 200 с направленными шагами, ролями бабушки и внука и сохранением неподтверждённого шага. Прямая дополнительная биологическая связь доступна, продолжение через неё и несвязанная пара дают `200 unknown` без роли и узлов. Повторный брак возвращает действующий союз, расторгнутый сохраняет признак бывшего супруга.
- Без сеанса получен 401. Замена первого или второго конца на человека другого дерева и запрос чужого дерева дали пустые 403. Независимая проба `TestIndependentFT004Pair` в `compare.log` проверила две доступные пары в разных деревьях с совпадающими именами. Каждая пара вернула 200 своему участнику и пустой 403 другому. Это отделяет проверку членства от отсутствия конкретного конца. При двух равных путях порядок ID устойчив, в обратном направлении при неизвестном поле используется нейтральная роль, после изменения графа использована оставшаяся ветвь. Код `ForTreeRead` и все три запроса графа используют один снимок, проверка концов выполняется до поиска.
- `all.jsonl` содержит 57 успешных тестов верхнего уровня Go. В локальном `kin.log` прошли 54 браузерных сценария, включая 11 проверок W1 с подменой HTTP. Устаревшие 200/401/403/503 не возвращают прежнее объяснение. Текущий 403 скрывает дерево до сверки, 401 завершает сеанс. При возврате из приглашения учитывается смена участника. Доказательство серверных прав получено отдельно от браузерных проверок.
- В [измерениях графа](../../.tasks/TASK-042-T3-FT-004-W1/local-measure/README.md) выборка PostgreSQL вернула 2 359, 23 624 и 236 261 строку на трёх размерах. Время полного обработчика включает проверку сессии и чтение графа.

## Admitted findings

Существенных нарушений в проверенной области W1 не обнаружено.

## Operator questions

Для W1 дополнительных решений по прежнему пробелу PostgreSQL не требуется.

## Verdict
SEMANTIC_VERDICT: semantic-pass

## Owner handoff

Результат относится только к TASK-042. Решение о закрытии остаётся у владельца исполнения после учёта отдельного функционального заключения [verification.md](../../.protocols/TASK-042-T3-FT-004-W1/verification.md). Проверка всей FT-004 проводится отдельно. Статусы не менялись.
