# CombatStatistics — server ledger

## Фаза 2

`Combat.matchStats.players[seat]` хранит накопленные total и sources. `Combat.matchStats.duels[round + ":" + duel][seat]` хранит независимую копию результата после finish. Ключом служит место игрока, временный entindex нужен только при чтении текущего боя. Повторная архивация пропускается. Прерванные до разрешения дуэли не учитываются. Данные остаются на сервере до уничтожения Combat.

attempts считает допущенные к броску попытки, procs — успешные броски. savedDamage и prevented относятся к одному предотвращению с разных точек зрения. Складывать их нельзя. blockedHealing показывает измеримое подавление лечения. Для вероятностных эффектов предотвращённый урон не оценивается.


`core.stats` holds duel, round, duration in seconds from first tick, and actors indexed by entity number. Each actor has `total` and `sources[sourceId]` with the same numeric fields. Missing rows mean zero. No HUD changes. Finish retains the ledger but drops open contexts and effects.

- `damage = physical + magical + pure = attack + ability + item + proc`. Each committed context contributes once. `taken` is the target side. Direct HP loss uses `loss` and `lossTaken` instead. `noStats` suppresses hit accounting.
- Owner receives credit instead of attacker when supplied. `summon`, `illusion`, `periodic`, `reflected` are overlapping slices, never add them to damage. A child proc has its own source and measured HP delta. A duplicate commit is ignored.
- `overkill` is remaining demand above pre-hit HP. `absorbed` belongs to the target under shield ID at consumption; `prevented` belongs to the target under incoming source and measures demand removed by a save. Neither counts as HP damage. Example: 120 into 50 HP with a 5 HP floor gives 75 prevented and 45 actual, not 120 damage.
- `attacks` counts starts, `hits` landed, `misses` failed, `dodges` defender evades. Release is notification only. `crits` counts committed critical contexts, including shielded crits. `casts` per ability is separate from damage ticks. `mana` counts positive gains.
- Healer records `requested`, `adjusted`, `blocked` (positive difference between amplified and adjusted), `healed` (actual), `overheal` (positive adjusted excess); target records `received`. Example: 80 × 1.5 × 0.75 → 90 adjusted, 30 blocked; 60 HP room gives 60 healed and 30 overheal. Report each heal once, before changing amplification. Zero effective healing produces no ON_HEAL.

Offline checks from root: `npm --prefix addon run build:vscripts`, then `cd addon && luajit tests/combat_core.lua`. Engine mitigation and HP deltas are inputs to these tests, not native measurements.
