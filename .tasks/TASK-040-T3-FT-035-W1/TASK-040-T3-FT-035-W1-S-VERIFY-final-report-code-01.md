# Независимые проверки TASK-040-T3-FT-035-W1

1 января 2027 года, локально. Go 1.25.5, PostgreSQL 18.7, Node.js 22.22.1. Файлы рабочей копии проверялись поверх HEAD `64622e59c5168e7dc3310ec7b521b12c7301d3c0`.

## Повтор прогона

Из корня проекта. Исходник временной пробы и конфигурация overlay сохранены в хранилище треда. Overlay добавляет только проверочный файл в пакет access на время команды.

```sh
probe_root=/home/serg/.bb-machines/nicelight.getbb.app/thread-storage/thr_zdt6mcuc9c/ft035-local/verify040
/tmp/rodnik-ft035-vbf3n4b3/run go -C backend test -count=1 -v -overlay "$probe_root/overlay.json" ./access -run '^TestIndependentPalette040$'
```

В обоих сценариях проверены фактические `data_directory`, Unix-сокет, режим каталога 0700 и отсутствие TCP у PostgreSQL до миграции. `testpostgres.WithCluster` останавливает свой экземпляр через `pg_ctl -m fast -w stop`. Исчезновение обоих каталогов подтверждено после возврата из помощника. HTTP шёл по локальному HTTPS через `access.Register`. Подтверждения входа подписывались локальным тестовым ключом, а ключи сеансов для дочернего процесса передавались через stdin.

## Функциональный результат

```text
    palette_independent_test.go:143: PostgreSQL isolation verified before migration: data directory, Unix socket, no TCP, mode 0700
2027/01/01 13:30:04 goose: no migrations to run. current version: 15
    palette_independent_test.go:143: new account, registered through the site: honey by default, spring persists through repeated Goose
    palette_independent_test.go:143: with the existing card assigned to a different account, the new owner sees honey and the former owner keeps spring
    palette_independent_test.go:150: PostgreSQL stopped and private temporary directory removed
    palette_independent_test.go:143: PostgreSQL isolation verified before migration: data directory, Unix socket, no TCP, mode 0700
    palette_independent_test.go:143: v14 → v15: honey/honey; two relatives independently persist spring/leaf/honey, repeated values, GET matches PostgreSQL; ten table snapshots equal excluding palette
    palette_independent_test.go:143: 400: ten invalid requests; 403: three missing/invalid/repeated header forms; 401: absent session, admin cookie, interview URL alone, device cookie alone, mixed channels and exact expiry; no data, cookies or writes on rejection
    palette_independent_test.go:143: logout/new site login on a different device and Go process restart (parent PID 91); === RUN   TestIndependentPalette040Restart
        2027/01/01 13:30:05 goose: no migrations to run. current version: 15
            palette_independent_test.go:476: child PID 154: Goose reapplication unchanged; GET and PostgreSQL agree on spring/leaf
            palette_independent_test.go:486: closed database connection: GET and PATCH return 503 without data or cookies
    palette_independent_test.go:150: PostgreSQL stopped and private temporary directory removed
--- PASS: TestIndependentPalette040 (1.63s)
    --- PASS: TestIndependentPalette040/empty_schema (0.89s)
    --- PASS: TestIndependentPalette040/populated_v14 (0.74s)
ok  	rodnik/access	1.632s
```

После 503 от обработчиков родительский процесс перечитал PostgreSQL и подтвердил прежние значения. Клиентская часть AC-003 закреплена за TASK-041. Для отрицательного сценария интервью использована синтетическая ссылка без пользовательского сеанса.

## Команды карточки

Генераторы и сборка выполнены в копии исходников в `$probe_root/gates`, с локальным кэшем зависимостей. Полный Go-прогон выполнен из корня рабочей копии.

```sh
/tmp/rodnik-ft035-vbf3n4b3/run sh -c 'GOPATH="$GOMODCACHE/../go-path" GOPROXY=file://$GOMODCACHE/cache/download go -C backend generate ./...'
/tmp/rodnik-ft035-vbf3n4b3/run npm --prefix frontend run generate:api
/tmp/rodnik-ft035-vbf3n4b3/run go -C backend test -count=1 ./...
/tmp/rodnik-ft035-vbf3n4b3/run npm --prefix frontend run build:stage
```

Все команды завершились с кодом 0. Контрольные суммы всех файлов backend до и после `go generate` совпали. `cmp` подтвердил равенство сгенерированных TypeScript-типов рабочей копии. `vue-tsc` завершился успешно, Vite собрал 76 модулей. Изолированная копия для сборки включает `docs/design`, откуда Vue импортирует шрифты, изображения и параметры. Сборка локальная, без запуска стенда.

```text
ok   rodnik                       0.019s
ok   rodnik/access               10.828s
ok   rodnik/cmd/rodnik           19.103s
?    rodnik/cmd/testpostgres      [no test files]
?    rodnik/internal/localcheck   [no test files]
ok   rodnik/internal/testpostgres 1.778s
ok   rodnik/tree                  0.005s
ok   rodnik/tree/kinship          0.002s
```
