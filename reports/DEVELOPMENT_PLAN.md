# План разработки и проверки

**Статус:** только подготовка. Никакие механики Open Gladiators не написаны. В `addon/` — независимый шаблон ModDota [6][15] с единственным изменением конфигурации: имя `open_gladiators`. Примеры, которые шли с шаблоном, не заимствованы из Auto Gladiators.

## Что проверено на CachyOS, что осталось на Windows

| Операция | Фактический результат | Дальше |
|---|---|---|
| Git и установка зависимостей | Локальный Git без remote; `npm ci --ignore-scripts` из lockfile прошёл. Git, Node.js, npm, Python и ripgrep доступны. | Не запускать `postinstall` шаблона на исследовательской машине: он двигает `game/` и `content/`. |
| Сборка VScript | `npm run build:vscripts` в составе `npm run build` выпустил Lua; `luac5.1 -p` проверил все 8 Lua-файлов дерева шаблона. | Проверить `Activate()` уже в движке. |
| Panorama | `npm run build:panorama` выпустил 2 JS; синтаксис JS и 2 XML проверены. | `tsc` не компилирует Source 2-ресурсы. Экспорт `.vjs_c`, `.vxml_c`, `.vcss_c` и отрисовка HUD требуют Workshop Tools и теста в Dota. |
| Hammer / Resource Compiler | SteamCMD `app_info_print 313250` вернул `oslist=windows`. Локально есть Linux-клиент Dota, но не `hammer.exe`/`resourcecompiler.exe`; карту не собирали. | Windows + Dota 2 Workshop Tools DLC. Proton — отдельный эксперимент, не проверенный рабочий путь.[11] |
| Лобби и журналы движка | Собственный аддон не ссылался и не запускался; новый `console.log` не получен. | В Windows открыть чистую карту в Tools, запустить тестовое лобби и записать VScript/движковые сообщения через VConsole2.[7] |
| Горячая перезагрузка | Сборка с диска работает; `script_reload` в движке не проверен. | Сменить безопасную тестовую строку Lua, выполнить `script_reload`, подтвердить выводом VConsole2; для KV/регистраций приготовиться перезапускать матч.[7] |
| MCP | Сервер собран локально; `initialize`, `tools/list`, `dota_doctor`, поиск `CreateUnitByName` прошли по stdio без сети. Windows-инструменты через него на этой машине не проверены.[7][10][16] | Использовать только локальные справку и диагностику, пока нет Windows-среды; не экспортировать весь набор инструментов. |

Подтверждения: `logs/14-sandbox-runtime.txt`, `logs/20-workshop-tools-appinfo.txt`, `logs/28-addon-verify.txt`, `logs/29-mcp-stdio.json`.

## Ворота следующего этапа

1. **Windows smoke-тест без игровых механик.** В отдельной dev-установке включить Workshop Tools DLC и создать собственную пустую карту. Подключить только `addon/`, не `reference/`. Условие прохождения: Hammer компилирует карту, Dota запускает локальную сессию, активируются пустой VScript и собственный тестовый Panorama-панель, виден лог, работает перезагрузка Lua.
2. **Каркас матча.** После согласования разработки определить интерфейсы матча, движковый адаптер, форматы собственных KV и протокол снапшотов. Первые тесты: фазы, таймаут, рестарт, один локальный и два подключённых клиента.
3. **Минимальный играбельный цикл.** Собственные герои/навыки, один магазин за матчевую валюту, раунд подготовки → бой → результат; тесты на покупки, нехватку ресурсов, повторные события, победу и ничью.
4. **PvE, PvP и синхронизация.** Внутрилоббийное паросочетание, нейтралы, переподключение без дюпов, согласованные тики. Проверить полный матч несколькими клиентами через обычное кастомное лобби, без внешнего лаунчера и логина.
5. **Контент, локализация, прогресс.** Собственные визуальные материалы и баланс; рейтинг и межматчевое хранение — только как отдельное решение после основного режима. Проверить авторские права, политику Workshop и только затем рассматривать публикацию.

## Sources

[6] https://raw.githubusercontent.com/ModDota/TypeScriptAddonTemplate/master/README.md — ModDota TypeScriptAddonTemplate — README
[7] https://raw.githubusercontent.com/ex3lite/Dota2_Workshop_MCP/main/README.md — Dota2 Workshop MCP — README
[10] https://hermesagent.com/docs/user-guide/features/mcp — Hermes Agent — MCP
[11] https://api.github.com/repos/ValveSoftware/Proton/issues/318 — ValveSoftware/Proton issue #318 — Dota 2 Workshop Tools
[15] https://github.com/ModDota/TypeScriptAddonTemplate/tree/cc021e25d9314015fc2338850ef85593e2ffcbde — ModDota — закреплённый шаблон
[16] https://github.com/ex3lite/Dota2_Workshop_MCP/tree/db04afc9a33cc87c1dccce37a85f837df7595990 — Dota2 Workshop MCP — закреплённая ревизия
