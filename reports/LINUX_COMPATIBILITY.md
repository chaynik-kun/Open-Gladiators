# CachyOS: фактический запуск

## Результат

Собственный Lua Open Gladiators фактически исполняется в нативной Dota 2 на CachyOS. Стандартная карта `dota` загружается командой `dota_launch_custom_game open_gladiators dota`. Это временная тестовая копия: собственный `open_gladiators_arena.vmap` и основная конфигурация проекта не заменены.

Установленная игра: `~/.local/share/Steam/steamapps/common/dota 2 beta/game`. Дополнительных зарегистрированных библиотек нет. Создан только свой `game/dota_addons/open_gladiators`; существующие каталоги установщик не перезаписывает. Первые экспериментальные копии сохранены в `logs/native-installed-attempt*`.

## Проверенная последовательность

```sh
bash scripts/build_linux.sh
bash scripts/install_local_addon.sh
bash scripts/launch_local_game.sh
```

При занятом каталоге установка откажет, при работающей игре запуск откажет; существующий матч автоматически не закрывается. Для повторного запуска закрыть собственную тестовую сессию штатно и снова выполнить launch. Логи движка: `game/dota/console.log`; журнал может содержать идентификаторы Steam, поэтому в публичные отчёты переносить только отфильтрованные события.

Установщик копирует результат сборки и добавляет только в установленную копию `og_native_probe.lua`. Он создаёт 17 временных маркеров на штатной карте, регистрирует события фаз, создания бойцов и урона способностей. Координаты стандартной карты не гарантируют изоляцию боёв: обычные крипы, башни и рельеф остаются. Это проверка исполнения и API, не приёмка собственной арены или баланса.

## Ошибки, выявленные движком

1. Прямой запуск `dota.sh` вне Steam Runtime отклонён: `was not launched within the Steam for Linux sniper runtime environment`. Штатный запуск через `steam -applaunch 570` работает.
2. Первая тестовая вставка после Lua `return` дала `'<eof>' expected near 'require'`. Теперь вставка идёт в начале, установленный файл проверяется `luac5.1`.
3. TSTL `sourceMapTraceback=true` обращался к отсутствующему в песочнице Dota глобальному `debug`. Опция выключена в исходной конфигурации; следующая загрузка прошла.
4. KV1-объявление `custom_net_tables` не регистрировало `og_match`. Файл заменён корректным KV3 с массивом таблиц. Ошибки `Unknown custom nettable` в следующем запуске исчезли.
5. Параметр `+con_logfile` не создал ожидаемый отдельный журнал; для проверки использован фактический `game/dota/console.log`, включённый `-condebug`.

Запуски через Steam заняли время на инициализацию; существующая запущенная игра не принимает новую командную строку через повторный `-applaunch`. Наличие процесса не подтверждает загрузку аддона: нужны сообщения `[OG-NATIVE]` и отсутствие ошибок скрипта.

## Первый завершённый движковый матч

12 декабря 2026: `20:49:25` bootstrap/лобби, `20:49:38` выбор, `20:50:38` первый бой, `21:07:03` — `STATE finished ROUND 17 WINNER 0`, затем сервер и клиент вошли в `DOTA_GAMERULES_STATE_POST_GAME`. Фактический журнал: `logs/native-complete-console.log`; безопасно отфильтрованные события: `logs/native-verified-events.txt`. Подсчёт скриптом: 141 успешное создание боевых юнитов, 385 вызовов урона способностей, 37 записей смены фазы/раунда; ноль `Script Runtime Error` и `Unknown custom nettable` в этой сессии. Это проверка серверного ядра с ботами на стандартной карте, без подтверждённого пользовательского HUD. Обычные сущности Dota могли вмешиваться в бой, поэтому баланс и изоляция не приняты.

## Компиляция карты и Panorama

Подробные версии, официальные depots, результаты Wine/Proton и ссылки на исследованные проекты — в [LINUX_TOOLCHAIN.md](LINUX_TOOLCHAIN.md). На первом этапе анонимный SteamCMD получил официальные Windows runtime depots, но depot Tools `381450` ответил `missing license for depot (No subscription)`. Этот блокер позднее снят штатной загрузкой через авторизованный Steam, см. следующий раздел.

`STEAMUGC_INTERFACE_VERSION019` — известное сообщение в исследованном upstream issue, локально не воспроизведено. Изолированный Proton дал другую ошибку `unable to load native steamclient library`. Эти результаты не смешиваются.

## Собственная арена и Panorama на CachyOS

Авторизованный Steam получил официальный depot `381450`, manifest `2684217930963980326`, под `~/.local/share/Steam/steamrt64/steamapps/content/app_570/depot_381450/`. Официальный Resource Compiler запустился через Wine из Valve Proton с официальным DXVK, доступом к `/dev/dri` и ссылками на базовые данные Dota, доступные в sandbox только для чтения. Перед компиляцией карты wrapper выполняет прямую конвертацию из текстового VMAP в бинарный DMX только в изолированной копии. В генератор добавлены метаданные корня VMAP и `ent_dota_game_events`.

Команды после подготовки окружения из [LINUX_TOOLCHAIN.md](LINUX_TOOLCHAIN.md), из корня проекта:

```sh
bash scripts/build_linux.sh
w=tools/linux-compiler/windows-dota/content/dota_addons/open_gladiators
mkdir -p "$w"
cp -a addon/content/. "$w/"
bash scripts/compile_resources_linux.sh "${w#tools/linux-compiler/windows-dota/}/maps/open_gladiators_arena.vmap" -f -v
bash scripts/compile_resources_linux.sh "${w#tools/linux-compiler/windows-dota/}/panorama/layout/custom_game/custom_ui_manifest.xml" -f -v
```

Собраны VPK карты и четыре ресурса Panorama. Последняя сборка карты: `11 compiled, 0 failed`, `logs/linux-compiler/arena-events.log`. SHA-256 установленного VPK совпадает с изолированной сборкой: `525c00e82b3a34b4a4bb0bcfc54ae7c98fc71a254884b39ef87fcc979c4fd2dc`. В тестах сборки прошли четыре Lua/JS-набора и 12 Python-тестов.

13 декабря 2026 года нативный клиент через Steam Linux Runtime Sniper и `SDL_VIDEO_DRIVER=wayland` загрузил `open_gladiators_arena` и дошёл до `GAME_IN_PROGRESS`. Снимки реальной игры: `logs/arena-ingame-small.png` (выбор) и `logs/arena-shop-small.png` (предложения магазина и кнопки алтаря). Отфильтрованный движковый журнал: `logs/arena-native-verified-events.txt`. Для повторного запуска в уже открытой консоли клиента в режиме локальной разработки: `dota_launch_custom_game open_gladiators open_gladiators_arena`.

Статус: **PASS** — загрузка собственной карты и отображение HUD, выбора, магазина и алтаря. **FAIL** — читаемость карты в фазах выбора и подготовки: пол почти чёрный, видны контуры стен. Журнал фиксирует повторяющуюся ошибку `fog_flow_map.vtex` и ошибки шейдера материалов `dev/luminaire` и `dev/primary_white`; причинная связь с чёрным полом не доказана. **NOT TESTED** — ручное подтверждение выбора, покупок и улучшений, эффектов школ, путь бойцов и изоляция арен, три полных матча с человеком и сетевые режимы. Workshop не опубликован.
