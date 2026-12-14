# Source 2 — контроль до подключения ядра

14.12.2026, нативная Dota 2, `open_gladiators_arena`, серверная копия исходного `138fcb6` с локальным инструментированием только в установленном аддоне. Два `og_melee`, 800 HP цели, базовая броня 10, MR 25%, регенерация HP отключена. Первое подключение через отдельный `require` не перехватило Activate; после переноса обёртки в окружение entrypoint получены `logs/phase1-trace.log` (19:53) и `logs/phase1-normal.log` (19:55, добавлен обычный приказ). Диагностический модификатор вызывал предупреждение `unknown modifier type` на клиенте; его серверные колбэки подтверждены записями. Временная копия убрана, исходный каталог сверён `diff -qr`. Это измерения до интеграции, а не приёмка реализации.

| Источник | Наблюдавшаяся последовательность | HP цели |
|---|---|---|
| `ApplyDamage` 100 physical | incoming constant (original 100, damage 62.5) → фильтр 62.5 → OnTakeDamage 63 → возврат 62.5 | 800 → 737 |
| 100 magical | incoming 75 → фильтр 75 → OnTakeDamage 75 | 737 → 662 |
| 100 pure | incoming 100 → фильтр 100 → OnTakeDamage 100 | 662 → 562 |
| 100 magical, property −15 | incoming 75 → фильтр 60 → OnTakeDamage 60 | 562 → 502 |
| PerformAttack, без крита | OnAttack → OnAttackLanded 50 → incoming и фильтр 31.25 → OnTakeDamage 32 | 502 → 470 |
| PerformAttack, preattack critical strike 200% | запрос крита → OnAttack → OnAttackLanded 100 → incoming и фильтр 62.5 → OnTakeDamage 63 | 470 → 407 |
| PerformAttack, evasion 100% | OnAttack → OnAttackFail; нет landed, фильтра или урона | 407 → 407 |
| `Heal(60)` | HealingFilter 60 при 407 → возврат с 467; OnHealthGained в этом наблюдении не зарегистрирован | 407 → 467 |
| Штатная Magic Missile, уровень 1 | приказ → отложенное попадание, inflictor `vengefulspirit_magic_missile`, incoming original 100 → фильтр 75 → OnTakeDamage 75 | 467 → 392 |
| Реальный приказ MoveToTargetToAttack (второй запуск) | OnAttackStart record 65535 → OnAttack record 8192 → OnAttackLanded 50 → incoming/фильтр 31.25 → OnTakeDamage 32; следующий start прерван | 392 → 360 |
| 1200 pure (первый запуск) | фильтр 1200 → OnTakeDamage 392 → OnDeath → entity_killed → возврат ApplyDamage 1200 | 392 → 0 |

**Выводы для интеграции.** В этом окружении броня/MR уже учтены перед incoming constant и фильтром. Фильтр видит эффект вычитания из incoming constant. Не повторять расчёт движка. `crit` в параметрах трассы был nil даже на гарантированном нативном крите; не выводить факт крита из величины попадания. `record` не следует переносить со старта замаха на попадание. `PerformAttack` в данном режиме не дал OnAttackStart. Для учёта overkill, drain и округления нельзя использовать возврат `ApplyDamage` вместо фактического изменения HP. Не распространять порядок на непроверенные сторонние модификаторы или все версии движка.
