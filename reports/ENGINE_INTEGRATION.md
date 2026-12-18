# Интеграция Source 2 — Phase 6A

## Исправленные блокеры

1. Старый список упаковщика не включал обязательные модули Phase 3–5. Lua в пакете теперь выбирается по исходным TS/Lua, с рекурсией и проверкой наличия каждого выхода. Неуказанные старые результаты компиляции не копируются. Адаптер отработал полный матч с `package.path` установленного аддона.
2. Подмена тела у безоружной базовой сущности не создаёт штатных деталей. Профили, предзагрузка и симметричная очистка описаны в [HERO_EQUIPMENT.md](HERO_EQUIPMENT.md).
3. Раньше PvE менял характеристики, но не выставлял уровень `CDOTA_BaseNPC_Creature`. Теперь для раундов 5/10/15/20 применяется `CreatureLevelUp`, после него записываются прежние HP, урон и скорость. Босс 20-го — собственный, не Рошан.
4. В production Panorama добавлена кнопка магазина по центру снизу. Панели сохраняют серверный источник данных, состояние выбора закрывается при переходе из подготовки. Переключатель не шлёт сетевых команд. Превью осталось самостоятельным демонстрационным стендом.

## Сборка и безопасная установка (Windows, Git Bash)

Из корня, с существующим toolchain. Путь указывает на `dota 2 beta`, не `game/dota`.

```bash
DOTA='C:/Program Files (x86)/Steam/steamapps/common/dota 2 beta'
python -m scripts.build_windows --dota "$DOTA" --output dist/open-gladiators-phase6a-final.zip
python -m scripts.build_windows --dota "$DOTA" --output dist/open-gladiators-phase6a-final.zip --install
python -m scripts.build_windows --dota "$DOTA" --output dist/open-gladiators-phase6a-lab-final.zip --lab --log logs/phase6a-lab-compiler.log
python -m scripts.build_windows --dota "$DOTA" --output dist/open-gladiators-phase6a-lab-final.zip --install --lab
```

Скрипт не запускает Steam/Dota и не заменяет существующий ZIP или установленный аддон. Для новой версии использовать другое имя архива, а старую установку переносить вручную в резервное место. Сборка создаёт временное зеркало `content/dota_addons` и `game/dota_addons` с конечным именем аддона. Оно использует временные junctions к установленным базовым ресурсам и компилирует только внутри зеркала. Компилятору передаётся `-game .../game/dota` в зеркале (каталог, не файл `gameinfo.gi`). Ресурсы со ссылкой на экспериментальное имя `og_stage_*` отклоняются. Перед компиляцией VMAP конвертируется в бинарный DMX только в копии. Компилируются XML, CSS, JS и SVG отдельно; VPK проверяется по CRC для всех вложенных записей и по наличию карты, сущностей, физики и `gnv`. У собранного ZIP и установленной копии сверяются пути и SHA-256 каждого файла. Повторяемость относится к процедуре; побайтовая идентичность VPK после нового запуска Valve Tools не заявляется.

Обычная установка: `game/dota_addons/open_gladiators`. Лаборатория: `game/dota_addons/open_gladiators_dev`. Пакеты содержат только runtime; staging и исходники в игру не копируются.

## Локальная лаборатория

После отдельного разрешения на запуск открывать `open_gladiators_dev` в локальном **Workshop Tools Mode** на `open_gladiators_arena`. У обычного аддона нет регистраций `og_lab`. У лаборатории отдельный Lua-вход: без Tools Mode и на dedicated команды не регистрируются; при доступном клиенте команды разрешены только локальному месту 0. Не подключена к Panorama или сетевым событиям.

Команды консоли сервера (проверены Lua-тестом, не запускались в Source 2):

```text
og_lab reset
og_lab hero 0 sven
og_lab threshold 0 stone 40
og_lab card 0 sven_storm_bolt 4
og_lab gear 0 gear_plumb_spear
og_lab artifact 0 art_mint
og_lab craft 0 crit_shield
og_lab run 20
og_lab stats
og_lab restart
```

`threshold` заменяет сборку набором настоящих карт выбранной школы. Чтобы проверить легендарную карту или спасение от смерти, взять ID и диапазон ранга из каталога, дать её `og_lab card`, а противнику — атакующую комбинацию. Для обычной дуэли использовать `run 1`; для PvE — `run 5`, `10`, `15` или `20`. `restart` очищает предыдущую дуэль и вызывает production Combat с теми же конфигурациями. `stats` выводит урон, лечение, поглощение, проки, спасения и воскрешения по источникам.