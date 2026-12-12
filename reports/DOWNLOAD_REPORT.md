# Получение Auto Gladiators

Проверено **12 декабря 2026 года** на CachyOS x86_64. App ID `570`, Workshop ID `3147450491`. Официальная страница называется **Auto Gladiators: S12 - Elemental Altar**.[1]

| Способ | Что сделано | Результат |
|---|---|---|
| A — локальный Steam | Проверены стандартные алиасы Steam, `libraryfolders.vdf`, монтирования и `appworkshop_570.acf`. Один зарегистрированный корень: `~/.local/share/Steam`. | В установке Dota есть Linux-клиент, но `steamapps/workshop/content/570/3147450491/`, папки загрузки item и записи этого ID в локальном Workshop-манифесте не было. Нечего копировать. |
| B — SteamCMD | Linux-bootstrap с Valve CDN установлен в `tools/steamcmd/` (без `sudo`), для запуска задан отдельный `HOME`. Выполнено `+login anonymous +workshop_download_item 570 3147450491 +quit`.[12] | **Успех, код 0.** Подтверждена загрузка `2295322133` байт, зафиксирован SteamCMD `1794537082`. Вход через пользовательский Steam не потребовался. |
| C — GitHub | `git ls-remote --heads --exit-code … auto-gladiators`, затем `git clone --single-branch -b auto-gladiators …` в независимый каталог, проверены `HEAD`, состояние, история и наличие LFS-заглушек.[3][4][17] | **Успех.** `cd98db1e83e9a89f109eb6d3cce221c23a96bdef`; коммит `2026-10-30 09:44:50 UTC`, 15 коммитов истории, чистый рабочий каталог. 51 763 отслеживаемых файла, 3 952 096 574 байта без `.git`, LFS-заглушек нет. |

## Снимок Steam

- Копия `reference/original/steam-3147450491-3680740054183973977/`: **7 файлов** — `3147450491.vpk`, пять частей `3147450491_000.vpk`–`3147450491_004.vpk`, `publish_data.txt`.
- Steam Workshop-манифест `3680740054183973977`, `timeupdated=1796891369` → **2026-12-10 08:29:29 UTC**; `publish_data.txt` указывает `source_folder=c4` и `publish_time=1796891287` → 08:28:07 UTC. Размер и время совпали с общедоступными метаданными Steam.[2]
- Полная копия сверена с кэшем SteamCMD по SHA-256 для всех семи файлов (`logs/16-steam-original.sha256`). VPK-проверка прошла по контрольным суммам, архив не подписан. Использован отдельный кэш; штатная Steam-библиотека не использовалась для загрузки.

## Снимок GitHub

- `reference/github/dota2-customs/` содержит отдельную готовую выгрузку (уже преобразованные ресурсы и VPK карт, не оригинальный центральный VPK). `info.json` **в самом коммите**: `workshop_id=3147450491`, версия Workshop от **2026-10-29 09:53:51 UTC**, `parsed_at=2026-10-30 09:42:43 UTC`.[18]
- Дамп старше декабрьского Steam-снимка. Разные даты и содержимое не позволяют объявить его полным эквивалентом; защищённые модули в нём тоже есть. История сохранена в `.git`, не накладывается на текущую версию. В `reference/original/github-vpk-cd98db1e83e9/` лежит отдельно помеченная копия **только** 835 VPK из исторического дерева.
- Первый запуск клонирования был прерван: незавершённый `tmp_pack` и отсутствие коммита. Остаток сохранён в `reference/github/.interrupted-first-attempt/`; рабочий клон получен заново без удаления данных.

Доказательства: `logs/01-environment-steam.txt`, `logs/03-steamcmd.txt`, `logs/05-git-remote.txt`, `logs/06-workshop-metadata.json`, `logs/12-steam-original-layout.txt`, `logs/16-steam-snapshot.txt`, `logs/22-github-clone.txt`, `logs/36-github-vpk-staging.txt`.

## Sources

[1] https://steamcommunity.com/sharedfiles/filedetails/?id=3147450491 — Steam Workshop — Auto Gladiators
[2] https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1 — Steam Workshop — общедоступные метаданные item 3147450491 (POST)
[3] https://raw.githubusercontent.com/kq7v/dota2-customs/main/README.md — kq7v/dota2-customs — схема выгрузки
[4] https://github.com/kq7v/dota2-customs/tree/auto-gladiators — kq7v/dota2-customs — ветка auto-gladiators
[12] https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz — Valve CDN — SteamCMD Linux bootstrap
[17] https://github.com/kq7v/dota2-customs/tree/cd98db1e83e9a89f109eb6d3cce221c23a96bdef — Auto Gladiators — зафиксированный исторический GitHub-снимок
[18] https://github.com/kq7v/dota2-customs/blob/cd98db1e83e9a89f109eb6d3cce221c23a96bdef/info.json — GitHub-снимок — Workshop ID и время обновления (локальный git checkout)
