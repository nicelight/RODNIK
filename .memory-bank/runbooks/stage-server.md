---
description: "Вход на sergprod, ручной деплой RODNIK stage и возврат предыдущей версии."
status: active
---
# RODNIK stage

[Открыть стенд](https://rodnikstage.natureonzoom.win/) · [Готовность приложения и БД](https://rodnikstage.natureonzoom.win/readyz)

Страница доступна без входа. Внизу виден номер сборки. Только вымышленные данные. На stage нет резервного копирования.

Для [входа через Telegram](../../backend/README.md#вход-на-сайте) процесс stage получает только свой `TELEGRAM_CLIENT_ID` из `/etc/rodnik-stage/secrets.env`. Без него вход недоступен. Скрипт сборки копирует публичные корневые сертификаты из `/etc/ssl/certs/ca-certificates.crt` для проверки HTTPS при получении открытых ключей Telegram.

## Тестовые семьи

Для [тестового входа](../contracts/resource-access.md#тестовый-вход-на-stage) задайте в локальном файле настроек stage `.env` две переменные. `STAGE_LOGINS` содержит 16 уникальных логинов через запятую без пробелов, отличных от `ADMIN_LOGIN`. `STAGE_PASSWORD` задаёт общий пароль родственников. Порядок логинов закрепляется при первом запуске. Первые восемь относятся к первой семье, остальные ко второй, в [порядке участников](../../backend/tree/stage_families.go). После инициализации сохраняйте логины и их порядок. Общий пароль можно менять независимо.

При запуске с `-stage` Go [готовит семьи](../contracts/resource-access.md#подготовка-тестовых-семей-на-stage) перед открытием сайта. Вход доступен по пути `/stage`. Если обе настройки отсутствуют, подготовка и вход отключены. При неполных настройках или конфликте привязок запуск прерывается. Для исправления проверьте настройки и прежний порядок логинов.

## Служебный вход

Ссылка на стенде — [вход администратора](https://rodnikstage.natureonzoom.win/admin). Служебная пара хранится вне Git и образа. На машине владельца в локальном `.env` используйте общий `ADMIN_LOGIN` и разные `ADMIN_STAGE_PASSWORD` и `ADMIN_PROD_PASSWORD`. На сервере в `/etc/rodnik-stage/.env` с правами 0600 нужны только `ADMIN_LOGIN` и `ADMIN_STAGE_PASSWORD`. Не копируйте сюда файл с настройками prod. Действующий `secrets.env` остаётся на месте.

При запуске [скрипт релиза](../../deploy/stage-release.sh) подключает дополнительный файл, если он есть. Compose передаёт Go только `ADMIN_LOGIN` и пароль этого окружения как `ADMIN_PASSWORD`. Для локального запуска передайте процессу те же две переменные, выбрав пароль его окружения. При отсутствии логина или пароля служебный вход закрыт. Вход родственников работает независимо.

## Как выложить версию

На рабочей машине из корня проекта запустите [скрипт деплоя](../../deploy/stage.sh).

```bash
./deploy/stage.sh
```

Нужны Bash, Go 1.24+, Node.js 22.12+, npm, Docker с Buildx и доступ по SSH. После клонирования или изменения зависимостей выполните `npm --prefix frontend ci`. Если на машине владельца Go не в PATH, доступен `export PATH="$HOME/Projects/GPTG/.local/toolchain/go/bin:$PATH"`.

Выкладывается текущая рабочая копия, включая незакоммиченные изменения. В этом случае в версии будет `-dev`. Push ничего не выкладывает. Скрипт собирает Vue и Go локально, передаёт образ по SSH, применяет [миграции Goose](../../backend/migrations/README.md) и запускает приложение. Ответ `ok` означает, что сайт по HTTPS видит БД.

Чтобы вернуть предыдущий образ, выполните `./deploy/stage.sh rollback`. Схема и данные PostgreSQL остаются текущими. Используйте только для совместимых версий.

## Как зайти на сервер

```bash
ssh sergprod
cd /opt/rodnik-stage
docker compose --env-file /etc/rodnik-stage/secrets.env --env-file release.env ps
docker compose --env-file /etc/rodnik-stage/secrets.env --env-file release.env logs --tail 50 rodnik-stage
```

SSH-псевдоним владельца ведёт на сервер под root. Пароли PostgreSQL лежат в `/etc/rodnik-stage/secrets.env`. [Инициализация БД](../../deploy/init-stage-db.sh) один раз создаёт роль rodnik и базу rodnik_stage на пустом томе. Том `rodnik-stage_postgres` сохраняется при обновлении.

[Проект Compose](../../deploy/compose.yaml) использует общий Caddy через сеть `web` и адрес `rodnik-stage:8080`. БД доступна только внутри проекта. DNS и `/opt/caddy/Caddyfile` уже настроены. Для обычной выкладки их менять не нужно.
