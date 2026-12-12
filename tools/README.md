# Локальные инструменты

Инструменты ставились в `tools/`, не в обычные игровые папки Steam и не глобально. Версии среды: Git 2.56.1, Python 3.14.10, Node.js 26.12.1, npm 11.20.0, ripgrep 16.0.0, `luac5.1` 5.1.5, pygount 3.2.0 (`uvx`).

## SteamCMD

Установлен Valve SteamCMD (`1794537082`), загрузка из официального Linux-bootstrap.[12] Повторная **загрузка в отдельный кэш** (не работает через сессию пользовательского Steam):

```sh
(
  cd tools/steamcmd || exit
  export HOME="$PWD/home" LC_ALL=C
  export XDG_DATA_HOME="$HOME/.local/share" XDG_CONFIG_HOME="$HOME/.config" XDG_CACHE_HOME="$HOME/.cache"
  ./steamcmd.sh +login anonymous +workshop_download_item 570 3147450491 +quit
)
```

Проверить строку `Success. Downloaded item …` и непустой каталог `tools/steamcmd/home/Steam/steamapps/workshop/content/570/3147450491`. У SteamCMD код выхода сам по себе недостаточен. Для новой версии прочитать номер манифеста в `tools/steamcmd/home/Steam/steamapps/workshop/appworkshop_570.acf`, скопировать целиком в **новый** `reference/original/steam-3147450491-<manifest>` и сверить SHA-256 копии с кэшем. Сохранить состав split-VPK и `publish_data.txt`, не переименовывать части.

## Source 2 Viewer

`tools/source2viewer-21.2/Source2Viewer-CLI`, официальный 21.2 Linux x64, SHA-256 проверен по GitHub-релизу.[5] `-i <VPK> --vpk_list`, `--vpk_verify`, `-o <пустая директория>` и `-d` документированы в CLI.[9] Проектная обвязка запускает его через `bwrap`: сеть отключена, доступ на запись только в целевую директорию. Тестовая карта из репозитория VRF не связана с Auto Gladiators.[14]

## Workshop MCP (не включён в текущий профиль Hermes)

`tools/Dota2_Workshop_MCP/dist/index.js`, `0.1.0`, ревизия `db04afc9a33cc87c1dccce37a85f837df7595990`. В upstream не было тега релиза; закреплён наблюдавшийся `main`. Установлены зависимости из lockfile и собран JS.[7][16]

Проверен локальный запуск stdio через `bwrap` без сети и без записи в проект/в Steam: сервер объявил 111 инструментов, прочитана `dota_doctor`, выполнен офлайн-поиск VScript API. По `dota_doctor` проект распознан как TypeScript, не связан с Dota; Windows-инструменты не обнаружены (наличие нативной Linux Dota проверялось отдельно).

[hermes-mcp.example.yaml](hermes-mcp.example.yaml) — пример конфигурации для отдельного профиля с разрешёнными только справкой и диагностикой, не применён автоматически. Hermes поддерживает такой stdio и фильтрацию инструментов.[10] Подключать только по явной необходимости. При пробе запуска Hermes с пустым проектным `HERMES_HOME` лаунчер сообщил об отсутствии зарегистрированного dependency environment, поэтому фактическая проверка выполнена через протокол MCP, а не через активный профиль. Не исправлять это переустановкой Hermes или экспортом всех tools в рабочий профиль.

Инструменты сборки карт, запуска, VConsole и hot-reload в upstream MCP предназначены для Windows Workshop Tools; доступность справки по stdio этого не меняет.[7]

## Sources

[5] https://github.com/ValveResourceFormat/ValveResourceFormat/releases/tag/21.2 — Source 2 Viewer 21.2 — официальный релиз
[7] https://raw.githubusercontent.com/ex3lite/Dota2_Workshop_MCP/main/README.md — Dota2 Workshop MCP — README
[9] https://s2v.app/ValveResourceFormat/guides/command-line.html — Source2Viewer-CLI — гайд
[10] https://hermesagent.com/docs/user-guide/features/mcp — Hermes Agent — MCP
[12] https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz — Valve CDN — SteamCMD Linux bootstrap
[14] https://raw.githubusercontent.com/ValveResourceFormat/ValveResourceFormat/21.2/Tests/Files/small_map_with_material.vpk — VRF 21.2 — тестовый VPK отдельный от Workshop
[16] https://github.com/ex3lite/Dota2_Workshop_MCP/tree/db04afc9a33cc87c1dccce37a85f837df7595990 — Dota2 Workshop MCP — закреплённая ревизия
