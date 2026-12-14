# Фаза 1 — результаты

- `bash scripts/build_linux.sh`: PASS, `logs/phase1-build.log`. Прошли семь наборов LuaJIT/Node и 14 тестов Python. В симуляции матча создано и удалено 179 юнитов, пик 18. Очередь дополнительно проверена под Lua 5.1.
- Регрессии: смерть во время continuing сохраняется до истечения ожидания; повторная смерть до возрождения не дублируется. Тестовый ApplyDamage теперь вызывает установленный фильтр до изменения HP. Для проверки щита отсчёт времени новой дуэли согласован с игровыми часами.
- Нативная арена, `logs/phase1-accept.lua`, `logs/phase1-live1.log`: в 20:18:55 `[OGACC] complete 0`. Проверки сценария: физический/магический/чистый урон 100 при броне 10 и MR 25% — потеря 63/75/100 HP; щиты 30 и 50 — потеря 45 и 0; лечение +60; обычная атака −32; принудительные шансы крита для физических и магических способностей — потеря 100/60; смертельный удар; две параллельные дуэли и запрет чужого урона. Для Magic Missile проверяется уменьшение HP, а не точное значение. Запись PASS child event подтверждает вызов обработчика при глубине больше нуля.
- Матч Source 2 завершён на 18-м раунде. В первом раунде одновременно работало восемь боёв. К финалу активных боёв не осталось. Поиск ошибок Lua и пропусков фильтра не выявил совпадений. Точка входа восстановлена и проверена через cmp.

## Выдержка из журнала арены

```text
12/14 20:18:51 [VScript] [OGACC] event	1	physical	63	0
12/14 20:18:51 [VScript] [OGACC]	PASS	physical	63	63
12/14 20:18:51 [VScript] [OGACC]	PASS	physical_return	63	63
12/14 20:18:51 [VScript] [OGACC] event	1	magic	75	0
12/14 20:18:51 [VScript] [OGACC]	PASS	magic	75	75
12/14 20:18:51 [VScript] [OGACC]	PASS	magic_return	75	75
12/14 20:18:51 [VScript] [OGACC] event	1	pure	100	0
12/14 20:18:51 [VScript] [OGACC]	PASS	pure	100	100
12/14 20:18:51 [VScript] [OGACC]	PASS	pure_return	100	100
12/14 20:18:51 [VScript] [OGACC]	PASS	parallel isolation	0	0
12/14 20:18:51 [VScript] [OGACC] event	2	parallel	40	0
12/14 20:18:51 [VScript] [OGACC]	PASS	second hp	760	760
12/14 20:18:51 [VScript] [OGACC]	PASS	first hp	562	562
12/14 20:18:51 [VScript] [OGACC]	PASS	foreign blocked	760	760
12/14 20:18:51 [VScript] [OGACC] shield	1	guard	0
12/14 20:18:51 [VScript] [OGACC] event	1	guarded	45	0
12/14 20:18:51 [VScript] [OGACC]	PASS	guarded	45	45
12/14 20:18:51 [VScript] [OGACC]	PASS	guarded_return	45	45
12/14 20:18:51 [VScript] [OGACC] shield	1	guard2	0
12/14 20:18:51 [VScript] [OGACC]	PASS	blocked	0	0
12/14 20:18:51 [VScript] [OGACC]	PASS	blocked_return	0	0
12/14 20:18:51 [VScript] [OGACC]	PASS	heal	60	60
12/14 20:18:51 [VScript] [OGACC] event	1	child_root	25	0
12/14 20:18:51 [VScript] [OGACC] shield	1	child	1
12/14 20:18:51 [VScript] [OGACC]	PASS	child event	true	true
12/14 20:18:51 [VScript] [OGACC]	PASS	child_root	25	25
12/14 20:18:51 [VScript] [OGACC]	PASS	child_root_return	25	25
12/14 20:18:52 [VScript] [OGACC] event	1	attack	32	0
12/14 20:18:52 [VScript] [OGACC]	PASS	ordinary attack	32	32
12/14 20:18:52 [VScript] [OGACC] event	1	physical_crit	100	0
12/14 20:18:52 [VScript] [OGACC]	PASS	physical_crit	100	100
12/14 20:18:52 [VScript] [OGACC]	PASS	physical_crit_return	100	100
12/14 20:18:52 [VScript] [OGACC] event	1	magical_crit	60	0
12/14 20:18:52 [VScript] [OGACC]	PASS	magical_crit	60	60
12/14 20:18:52 [VScript] [OGACC]	PASS	magical_crit_return	60	60
12/14 20:18:53 [VScript] [OGACC] event	1	vengefulspirit_magic_missile	150	0
12/14 20:18:54 [VScript] [OGACC] native loss	150
12/14 20:18:54 [VScript] [OGACC]	PASS	native missile	true	true
12/14 20:18:54 [VScript] [OGACC] event	1	lethal	210	0
12/14 20:18:54 [VScript] [OGACC]	PASS	lethal	210	210
12/14 20:18:54 [VScript] [OGACC]	PASS	lethal_return	210	210
12/14 20:18:54 [VScript] [OGACC]	PASS	dead	false	false
12/14 20:18:55 [VScript] [OGACC]	PASS	resolved	false	false
12/14 20:18:55 [VScript] [OGACC]	PASS	second count	1	1
12/14 20:18:55 [VScript] [OGACC] complete	0
12/14 20:38:47 [VScript] [OGMATCH]	finished:18	winner	7	encounters	0
12/14 20:38:47 S:Gamerules: entering state 'DOTA_GAMERULES_STATE_POST_GAME'
```
