# Open Gladiators

Независимый бесплатный автобаттлер для Dota 2. В `addon/` реализованы собственные правила матча, экономика, боты, VScript-адаптер автобоя и Panorama. Статус: **разработка, не релиз 1.0**. Linux-сборка и тесты вне движка прошли; Hammer-карта и матчи в Dota ещё не приняты. [Итог разработки](reports/FINAL_REPORT.md) · [Инфраструктура](reports/ARCADE_INFRASTRUCTURE.md) · [Тесты](reports/TEST_RESULTS.md) · [План](ROADMAP.md).

Предыдущий этап: отдельно сохранены Workshop-снимок Auto Gladiators (`570` / `3147450491`) и историческая выгрузка. `reference/` не используется при сборке или упаковке аддона.[6][15]

## Навигация

| Путь | Что здесь |
|---|---|
| `reference/original/steam-3147450491-3680740054183973977/` | Неподменённый оригинальный комплект Steam от 10 декабря 2026 года. |
| `reference/extracted/`, `reference/decompiled/` | Раздельные деревья: оригинальные байты из VPK и вывод VRF. `root` — источники, `nested` — вложенные архивы без смешения путей. |
| `reference/github/dota2-customs/` | Отдельный октябрьский снимок GitHub и вся история ветки. Скопированные из него VPK карт помечены `github-vpk-*` во всех деревьях. |
| `research/`, `logs/` | Метаданные источников, приватные инвентари и журналы проверки. |
| `tools/`, `scripts/` | Локальные инструменты, CLI получения/распаковки и тесты. |
| `addon/` | Независимый аддон `open_gladiators`: код и проверяемые dev-сборки. Не связан с игровой установкой. |
| `reports/` | [Итог](reports/FINAL_REPORT.md), [загрузка](reports/DOWNLOAD_REPORT.md), [распаковка](reports/EXTRACTION_REPORT.md), [карта файлов](reports/SOURCE_MAP.md), [зависимости](reports/DEPENDENCIES.md), [матрица](reports/RECOVERY_MATRIX.md), [архитектура](reports/ARCHITECTURE.md), [план](reports/DEVELOPMENT_PLAN.md). |

## Проверки и повторение

```sh
npm --prefix addon ci --ignore-scripts --no-audit --no-fund
npm --prefix addon run build
npm --prefix addon test
python3 -m unittest discover -s scripts/tests -v
python3 scripts/package_addon.py --output "dist/open-gladiators-dev-$(date +%Y%m%d-%H%M%S).zip"
```

С установленным Source 2 Viewer и `bwrap` команда `python3 scripts/workspace.py extract ИМЯ_СНИМКА --workers 6` обходит содержимое `reference/original/ИМЯ_СНИМКА/`, проверяет CRC, раскладывает вложенные VPK и сохраняет выводы по каждому. Для использования базовых ресурсов при декомпиляции можно передать `--game '/путь/к/dota 2 beta/game/dota/gameinfo.gi'`; при этом установка доступна только на чтение. `--nested-only` предназначен для случая, когда основное сырое дерево уже проверено и нужно впервые обработать вложения. Команды отказываются перезаписывать готовые деревья, поэтому не запускайте их повторно в существующие пути для «обновления».

`python3 scripts/workspace.py github` клонирует только `auto-gladiators` и сверяет `HEAD` с наблюдавшейся веткой. Использовать на пустом пути назначения, не поверх сохранённого клона. Для SteamCMD и изолированного MCP см. [tools/README.md](tools/README.md).

В системной Dota ничего не устанавливалось и не менялось. На CachyOS проверяется TS → Lua и TS → JS, а Hammer, Resource Compiler и фактический запуск собственного лобби следует проверять на Windows. См. [AGENTS.md](AGENTS.md) перед работой.

## Права и ограничения

`reference/`, `research/private/`, `logs/` и тяжёлые инструменты исключены из Git. Публичный доступ к Workshop или GitHub-выгрузке не даёт разрешения переиздавать код, имена или ресурсы оригинала. Не переносить их в `addon/` и не публиковать. Закрытое тело Lua не раскрывалось, внешние игровые сервисы, ключи и VG Launcher не использованы.[8]

## Sources

[6] https://raw.githubusercontent.com/ModDota/TypeScriptAddonTemplate/master/README.md — ModDota TypeScriptAddonTemplate — README
[8] https://store.steampowered.com/subscriber_agreement — Steam Subscriber Agreement
[15] https://github.com/ModDota/TypeScriptAddonTemplate/tree/cc021e25d9314015fc2338850ef85593e2ffcbde — ModDota — закреплённый шаблон
