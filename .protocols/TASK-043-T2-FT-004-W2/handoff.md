# TASK-043 · Передача W2

W1 и W2 кодово готовы; произвольная пара, направление, подсветка, отдельное выделение для перемещения, временное раскрытие/возврат и защитные состояния реализованы. По решению оператора ручная W2 исполнена при формально незакрытой W1. W1 остаётся `in_progress`, W2 `planned`. `/verify` W2 `NEEDS-CLARIFICATION` ([отчёт](verification.md)); feature semantic verdict `semantic-concern`. Никакого фиктивного PASS/closure.

## Локальный повтор для полной приёмки

На разрешённой локальной среде (Go 1.24+, Node, штатный Chromium Playwright, PostgreSQL с Unix-domain sockets), от актуальной ветки `borey/implement-ft004`, на вымышленных семьях, без внешних SMS/Telegram/storage/voice. Установить зависимости проекта штатным способом и выполнить:

```sh
go -C backend test -count=1 ./...
go -C backend generate ./...
npm --prefix frontend ci
npm --prefix frontend run generate:api
npm --prefix frontend run build:stage
npm --prefix frontend run test:tree
(cd frontend && npx vitest run src/tree)
(cd frontend && npx playwright test kinship-path.spec.ts frontend-state.spec.ts --reporter=list)
```

Особенно `go -C backend test -count=1 ./cmd/rodnik -run '^TestKinshipPathFT004$' -v`: существующий проектный тест поднимает одноразовую изолированную БД normal user / mode0700 / peer local / reject host / listen_addresses='' / Unix socket; проверяет `SHOW data_directory` и завершает кластер fast stop. Нужны реальные 200 своей пары, пустые 403 чужого дерева и каждого чужого конца, отсутствие закрытых ID/имён, различение отсутствующего/предположительного пути. Выполнить и сохранить замеры фактических PostgreSQL read rows/time на 1k/10k/100k синтетических узлах (имеющиеся BFS rows — входные факты в памяти, не SQL rows), тест group-drag с Go/PG. Провести физический мобильный профиль для двух путей с общим сегментом, сохранив d/толщину/цвет и временный возврат, отдельно от Pixel5 emulation.

После локальных доказательств повторить независимые `/verify TASK-042-T3-FT-004-W1`, `/red-verify TASK-042-T3-FT-004-W1`, `/verify TASK-043-T2-FT-004-W2` и feature-level `/red-verify --feature FT-004` согласно tier-policy, reconcile штатный вход/закрытие. До этого не считать feature verified. Ни автоматическая проверка, ни ручное продолжение не заменяют решение владельца о закрытии при остаточном риске.
