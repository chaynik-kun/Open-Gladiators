# Engine adapter

## Status

The adapter now owns one `EngineDuel` per duel and exposes the Phase 1 contract:

- `install()` registers the damage and healing filters once
- `join`/`leave`/`finish` attach and clean the hidden combat modifier
- scripted damage uses the filter's post-mitigation value and commits actual HP loss
- native damage reconstructs source, type, category, owner and semantic flags
- actual HP deltas are measured after the engine callback; `ApplyDamage` return values are not used for statistics
- attack lifecycle callbacks forward start, attack, landed, miss and dodge stages
- native critical attacks are marked without applying a second multiplier
- scripted and native healing pass through the Core healing contract and record actual recovery
- casts, mana gain, death, shields, ticking, pending state and leech are forwarded
- member lookup is scoped by duel, preventing cross-duel damage and healing
- unresolved callback paths emit short diagnostics and are settled during `tick`

## Offline verification

`npm --prefix addon run build:vscripts` passes.

`luajit tests/combat_engine.lua` passes (`combat_engine PASS`). This harness provides filters, synchronous HP mutation, hidden modifier callbacks, and entity APIs.

`luajit tests/engine_adapter.lua` currently fails at its guardian-shell shield assertion. Its ApplyDamage directly subtracts data.damage, bypassing the registered filter. Declare local filter before defining ApplyDamage (remove later shadow), call filter with entindex_attacker_const, entindex_victim_const, damagetype_const and damage. On false do not debit HP; on true copy event.damage into lastDamage.damage and debit that amount. Scripted OnTakeDamage is optional because hit settles on return. Native Dota was not run per task scope.

## Mock requirements

Provide `GameRules.GetGameModeEntity`, idempotent `SetDamageFilter` and `SetHealingFilter`, `LinkLuaModifier`, `ApplyDamage`, `EntIndexToHScript`, and `print`. `ApplyDamage` must invoke the damage filter after engine mitigation, mutate the event's `damage`, then mutate HP and for native damage invoke `OnTakeDamage`. Healing must invoke the healing filter before HP mutation. Units need `entindex`, `IsNull`, `GetHealth`, `GetMaxHealth`, `Heal`, `AddNewModifier`, and `RemoveModifierByName`. Attack tests additionally need modifier attack callbacks and critical-strike return handling.

## Files

- `addon/src/vscripts/og/combat_engine.ts`
- `addon/src/vscripts/og/combat_engine_modifier.ts`
- `addon/tests/combat_engine.lua`
Native healing is sampled before the next damage/heal or tick; unrelated HP changes can contaminate this delta. Crit attribution covers adapter rolls only; dodge requires fail_type 3. No native accuracy property is assumed. GameRules.GetGameTime is required.
