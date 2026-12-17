# Phase 5 Combat — офлайн

## Контракт симулятора

Вызывать production `Combat.begin/step/clear`, `EngineDuel.install()` и зарегистрированные фильтры с синхронным временем `GameRules.GetGameTime()`. Включить реальные события через `modifier_og_combat` (атаки, промахи, крит, каст, урон). `member(nil, unit).duel.core:value(entity, stat, 0)` отдаёт `stun`, `freeze`, `silence` (>0), `haste`, `slow` (доли), `rage` (плоская прибавка к атаке), `evasion` (доля). Скорость атаки и движения через `haste - slow`, минимум −80%. `Combat.turn` проверяет контроль, модель автоатак должна тоже учитывать его. Призывы и иллюзии получают собственные `og_melee`/`og_ranged` и `MoveToTargetToAttack`. Удалять из модели при `UTIL_Remove`. Путь `ApplyDamage` для `loss` использует `DAMAGE_TYPE_PURE` и `DOTA_DAMAGE_FLAG_HPLOSS`. Воскрешение выполняется на том же юните с восстановлением HP после подтверждения урона. Ведение второй таблицы эффектов не требуется.
