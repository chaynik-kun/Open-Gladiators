# Карта доступного кода и ресурсов

## Где искать

| Обозначение | Путь от корня проекта |
|---|---|
| `R` — сырой Steam-снимок | `reference/extracted/steam-3147450491-3680740054183973977/root/3147450491.vpk/` |
| `D` — читаемые ресурсы Steam | `reference/decompiled/steam-3147450491-3680740054183973977/root/3147450491.vpk/` |
| `M` — восстановленные карты Steam | `reference/decompiled/steam-3147450491-3680740054183973977/nested/root/3147450491.vpk/maps/` |
| `G` — исторический снимок | `reference/github/dota2-customs/` (`cd98db1e83e9a89f109eb6d3cce221c23a96bdef`).[17] |

В `R` у Panorama расширения `_c`; `D` содержит XML/CSS/JS. Lua, KV, события и локализации в `R` получены как есть. В `G` интерфейс уже преобразован, а VPK карт лежат в `maps/`; отдельные результаты для них — `reference/decompiled/github-vpk-cd98db1e83e9/root/maps/`.

## Проверенные маршруты чтения

1. **Запуск и развилка.** `R/addoninfo.txt:6–9,19–25` перечисляет `platform_entry` (карта по умолчанию, 1 игрок) и `test_map` (тестовый режим до 24 по метаданным, не доказательство играбельности). `R/scripts/vscripts/addon_game_mode.lua:1–14` направляет платформенные карты в `eom_platform.server.ActivatePlatform`, остальные — через `__eom_original_server.lua` в оригинальный режим или тестовый обработчик. `addon_game_mode_original.lua` определяет `ActivateOriginal`, `PrecacheOriginal`, `SpawnGroupPrecacheOriginal`; `requires.lua` и `precache.lua` помогают проследить инициализацию. `game.lua` — защищённый модуль. Управляемый клиент начинает с `addon_game_mode_client.lua` и `eom_platform/client.lua`.
2. **Навыки, бой, раунды.** `R/scripts/vscripts/abilities/ability_ai.lua` показывает `_StartThink`, `_IsReady`, варианты каста и `FindUnitsInRadius`. `units/ai.lua` — читаемый вспомогательный ИИ с методами `processAI` и `stopProcessAI`. `mechanics/match_battle.lua`, `mechanics/match_battle_new.lua`, `mechanics/round.lua`, `mechanics/damage.lua` и `game_states/` — защищённые. Точки арены видны в карте, состояние боя — частично в UI и сетевых таблицах.
3. **Магазин и конфиги.** `R/scripts/npc/kv/abilities/` и `…/gameplay/` содержат списки навыков, предметов, рангов и этапов; `kv.lua` связывает данные с режимом. `mechanics/artifact.lua` открыт для чтения; `mechanics/ability_upgrades.lua` содержит, например, `AddAbilityMechanicsUpgradeByID` и `CalcSpecialValueUpgrade`. `mechanics/ability_shop.lua` и `class/player_data_class.lua` защищены. `D/panorama/scripts/custom_game/hud_main.js` и `shopabilitycard.js` показывают, что отображается и что запрашивает UI, а не как сервер разрешает покупку.
4. **Интерфейс и события.** Начать с `D/panorama/layout/custom_game/custom_ui_manifest.xml` и `D/panorama/scripts/custom_game/init.js`. Сопоставлять `Subscribe`/`SendCustomGameEventToServer`, `SubscribeNetTableListener` с `R/scripts/custom.gameevents`, `R/scripts/eom_platform.gameevents`, `R/scripts/custom_net_tables.txt` и Lua `request.lua`, `framework/nettable.lua`, `custom_net_data.lua`. `R/resource/addon_*.txt` — токены четырёх языков.
5. **Аккаунт, маршрут, прогресс.** `R/scripts/eom_platform.txt`, `platform_routing.txt` и `eom_platform_manifest.json` задают платформу и маршрут; `R/scripts/vscripts/eom_platform/connection_client.lua` и `server.lua` — доступные части handshake/перенаправления на игровой сервер. `service/service_client.lua` — клиентский HTTP-транспорт. `service/config.lua`, `service/service_server.lua`, `service/http_utils.lua`, `service/leaderboard.lua` и другие backend-адаптеры поставлены как защищённые тела. `G/scripts/vscripts/eom_platform/lobby_server.lua` — дополнительное свидетельство старого платформенного транспорта, а не бэкенд.

## Что считать исходником

- В Steam — 2 077 Lua-файлов; 84 защищённых обёртки, 1 993 Lua без них. В GitHub — 2 022, из них 86 защищённых и 1 936 без обёрток. У большей части доступного Lua есть признаки TypeScriptToLua, минификации, source map infrastructure или сгенерированных обвязок. Дамп не предоставляет авторские `.ts` только потому, что присутствует `tsconfig.tsbuildinfo`.
- `M/rank_map.vpk/maps/rank_map.vmap`, `M/casual_map.vpk/maps/casual_map.vmap`, `M/platform_entry.vpk/maps/platform_entry.vmap` — примеры восстановленных карт. Присутствие файла не означает, что карта запускается из стандартного лобби или воспроизводится в Hammer без недостающих ссылок.
- Подробная разбивка по всем 18 компонентам — [RECOVERY_MATRIX.md](RECOVERY_MATRIX.md); сетевой контур — [DEPENDENCIES.md](DEPENDENCIES.md). Локальные машинные индексы: `research/private/lua-coverage.tsv.gz`, `lua-symbol-map.json`, `steam-files.tsv.gz`, `github-inventory.json`.

## Sources

[17] https://github.com/kq7v/dota2-customs/tree/cd98db1e83e9a89f109eb6d3cce221c23a96bdef — Auto Gladiators — зафиксированный исторический GitHub-снимок
