# Офлайн-симуляция Open Gladiators

Из корня проекта с LuaJIT в PATH и собранными `addon/game/scripts/vscripts` выполните следующие команды. Для обновления Lua при установленных зависимостях подходит `npm --prefix addon run build:vscripts`. Во время серии оставьте сборку неизменной.

```sh
python -m unittest scripts.tests.test_simulation
python -m scripts.simulation --matches 1000 --players 8 --seed 1 --economy-ops 100000 --duels 10000 --format both --out logs/simulation
```

`--economy-ops` и `--duels` задают минимумы по завершённым матчам. Считаются записи `Economy.log()` всех мест, включая проценты, и дуэли после успешного `Match.resolve()`. Запросы и отказы не увеличивают объём. Код 0 означает достижение обоих порогов без ошибок, 2 означает недобор, 1 означает ошибку. При ошибке внутри матча `failure_seeds` и событие `failure` сохраняют seed и причину, серия продолжается. Ошибка загрузки Lua прерывает процесс до отчёта.

## Воспроизведение

Для отдельного seed используйте `--matches 1 --seed N` с исходным числом мест. Для полной проверки на той же сборке запустите из корня проекта следующий код Python.

```python
import json
from pathlib import Path
from scripts.simulation import SimulationRunner
report = json.loads(Path('logs/simulation.json').read_text(encoding='utf-8'))
result = SimulationRunner.replay(report['events'])
assert result.replay_hash == report['replay_hash'] and result.metrics == report['metrics']
```

SHA-256 сборки охватывает `match.lua` симулятора и все Lua в дереве vscripts. Порядок событий задан массивом JSON. Числовые индексы таблиц Lua записаны строковыми ключами. В памяти хранится вся серия. CSV содержит одну строку агрегатов, вложенные поля кодируются JSON.

## Границы измерений

- Реальный `Match` управляет ботами, магазином, прогрессией, расчётами и фазами. `pool_checks` считает проверки `Pool.invariant()` до и после ходов ботов и в финале. `exhaustion` считает наблюдения нулевого свободного остатка по карте.
- `cards`, `winning_cards` и `hybrid` суммируют копии на финише по всем местам, победителям и картам с несколькими тегами соответственно. `strategies` и `strategy_wins` считают места и победы. `gold` и `progression` дают распределения итогового баланса и уровня гладиатора. `school_levels` и `bonuses` суммируются по школам. `interest` измерен в золоте.
- В каждой дуэли работает новый `Core` с `prepare`, `commit`, статистикой урона и `wire.decideDuel`. Модель задаёт парные одновременные физические атаки с базовыми статами каталога, PvE, vigor, fury и бонусами школы. `durations` измеряется в модельных тактах до 60. `damage` включает обе стороны и PvE. Движковые заклинания, движение, броня и полная логика Combat не проверяются. Выводы о нативном балансе ограничены.
- Финальные `state`, `history`, `og_private` формирует собранный `GameMode`. Транспорт и получатели локальные. Доставка по сети и клиент не проверялись.

## Проверка

См. [итоги серии](BALANCE_REPORT.md). Для повторения с тем же именем файла используйте `--out logs/phase4`. `purchases` и `sales` учитывают операции по ID карты, `pairs` и `winning_pairs` учитывают совместное присутствие в итоговых сборках. Нативная проверка отложена.
