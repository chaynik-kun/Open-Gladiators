# Чистая арена для Workshop Tools

[`open_gladiators_arena.vmap`](../content/maps/open_gladiators_arena.vmap) — независимый редактируемый исходник Hammer (DMX KeyValues2, VMAP v29), а не результат сборки. Геометрия и сущности генерируются из собственной разметки [`arena.json`](arena.json) и кода [`generate_arena.py`](generate_arena.py); использована общая схема VMAP, без импортов карт или ресурсов оригинального аддона.[5][6][8]

В исходнике восемь раздельных площадок, отдельное лобби, сплошные стены, 16 боевых маркеров и `og_lobby`. В лобби стоят восемь `info_player_start_dota` с `teamnumber` 2, 3 и 6–11; освещение задано `env_global_light`.[2] Верх пола на Z=96, маркеры и точки старта на Z=128. Использованы два материала из установленного `game/dota/pak01_dir.vpk`: у `materials/dev/reflectivity_50.vmat` (верх пола) подтверждён атрибут `dota.nav.walkable=1`, у `materials/dev/dev_measuregeneric01b.vmat` (стены, низ и бока пола) такого атрибута нет. Имя `reflectivity_30c_notwalkable.vmat` обманчиво: в проверенном клиенте оно тоже имеет `dota.nav.walkable=1`, поэтому материал не используется.

Из корня репозитория (Python 3.10+):

```sh
python3 addon/mapspec/generate_arena.py > addon/content/maps/open_gladiators_arena.vmap
python3 -m unittest discover -s scripts/tests -p test_arena_map.py -v
```

Тесты проверяют воспроизводимость исходника, имена и координаты маркеров, топологию, разнесение площадок, материалы, спавны и свет. Независимый DMX-парсер `srctools` 2.7.0 также прочитал исходник. Ни одна из этих проверок не запускает Hammer и не проверяет работу GridNav в Dota.

## Обзор в игре

Передняя сторона каждой площадки (`−Y`, со стороны камеры) — низкий парапет: 64 единицы над плиткой пола. Боковые и задние стены остаются высотой 256 единиц над плиткой. Координаты спавнов, границы плиток и назначение walkable-материалов не менялись. Пересборка на CachyOS описана в [отчёте о Linux](../../reports/LINUX_COMPATIBILITY.md).

Площадки оформлены в стиле амфитеатра: каменная облицовка и настил, ступени за задней стеной, колонны, знамена, статуи, огни и кристалл на пьедестале. Знак из перекрещённых клинков и облицовка пола — отдельные меши без физики, декоративные модели размещены без коллизии. При сравнении VPK с предыдущей сборкой CRC сетки GridNav (`b2d0bb1c`) и карты рельефа (`236d4bcc`) остались прежними. Все ресурсы декора — ссылки на установленную Dota, а не содержимое референса. Камера Panorama приближается при подготовке и немного отъезжает в бою.

## Сборка и приёмка на Windows

1. После согласования переноса открыть официальный Dota 2 Workshop Tools DLC. Создать или открыть локальный аддон `open_gladiators`; разместить `.vmap` в `content/dota_addons/open_gladiators/maps/`, игровой код — в `game/dota_addons/open_gladiators/`. Не импортировать ничего из `reference/`.
2. Открыть текстовый `.vmap` в Hammer. Проверить наличие всех девяти платформ, материалов и сущностей и посмотреть предпросмотр навигации. Нажать **F9 / File → Build Map**, включить **Build Physics**, **Build Grid Nav** и загрузку в движок.[10][12] Зафиксировать, открылся ли файл и завершилась ли компиляция. Ожидаемый выход Hammer: `game/dota_addons/open_gladiators/maps/open_gladiators_arena.vpk`; вход упаковщика репозитория — `addon/game/maps/open_gladiators_arena.vpk`.
3. Проверить в игре спавн всех восьми команд, видимость и освещение, распознавание 17 маркеров, телепортацию и возврат в лобби. Через `dota_gridnav_show 1` и фактическое перемещение проверить проход между A и B в каждой паре и отсутствие наземных путей между платформами.[12] Провести бой с реальными перемещениями и атаками, проверить камеру на краю карты и для выбывшего, Панораму и `script_reload`. Пока этот проход не выполнен, не считать карту проверенной в движке.

## Что есть на проверенном Linux-хосте

- Единственная зарегистрированная Steam-библиотека (`~/.local/share/Steam/steamapps/libraryfolders.vdf`): нативная Dota 2 (`appmanifest_570.acf`, build `27331355`, `game/bin/linuxsteamrt64/dota2`), Proton Experimental (`experimental-11.0-20261209-x86_64`), дополнительные Proton-сборки в `compatibilitytools.d` и существующий префикс `steamapps/compatdata/570`.
- В установке Dota, префиксе и каталоге загрузок Steam не найдены `dota2.exe`, `hammer.exe`/`hammer.dll`, `resourcecompiler.exe`/`resourcecompiler.dll` или нативный `resourcecompiler`. Есть каталог `game/bin/win64` с остаточными данными и конфигурация Hammer, но не исполняемые инструменты. В имевшихся локальных метаданных SteamCMD DLC `313250` указан как `oslist=windows`.
- Запуск через Proton не проверен: ему нужны отсутствующие Windows-бинарники. Публичный неофициальный `dota2-tools-linux` описывает отдельный префикс и загрузку подходящих к версии Dota Windows-бинарников и DLC; его README предупреждает о проблеме создания префикса в Proton 11. Трекер Valve содержит отдельные сообщения пользователей, а не подтверждение совместимости этой установки.[4][9] Steam, DLC и настройки пользователя не менялись, инструменты не запускались.

На этом хосте **не получены** ни результат компиляции, ни VPK карты. Копирование в Steam и публикация не выполнялись.

## Sources

[2] https://raw.githubusercontent.com/SteamTracking/GameTracking-Dota2/master/game/dota/dota.fgd
[4] https://github.com/ValveSoftware/Proton/issues/318
[5] https://www.source2.wiki/FileFormats/vmap
[6] https://raw.githubusercontent.com/ValveResourceFormat/ValveResourceFormat/master/ValveResourceFormat/IO/ContentFormats/ValveMap.cs
[8] https://raw.githubusercontent.com/ValveResourceFormat/ValveResourceFormat/master/ValveResourceFormat/IO/Hammer/HammerMeshBuilder.cs
[9] https://github.com/leamare/dota2-tools-linux
[10] https://developer.valvesoftware.com/wiki/Dota_2_Workshop_Tools/Level_Design/Compile_and_Run
[12] https://www.dota2.com.cn/wiki/Dota_2_Workshop_Tools/Level_Design/Dota/Navigation_Mesh.htm
