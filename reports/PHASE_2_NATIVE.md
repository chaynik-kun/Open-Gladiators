# Phase 2 native acceptance — interim

The Linux Dota 2 client loaded `open_gladiators_arena` from the supplied build identified by the parent as `3fe6f52`. The controlled probe passed all 15 numbered assertions. Full match acceptance remains open. At the first snapshot seed 21001 had reached round 2 with zero POST_GAME confirmations. Run `python3 logs/p2summary.py` from the project root for current results.

## Controlled VScript checks

`logs/p2native/21001.log` lines 4782–5278 contain the checks and P2PROBE DONE. `logs/p2native/21001.lua` records the exact entry. Eight EngineDuel instances used real og_melee units and the installed damage filter. Inputs include direct scripted hits and explicit core attack events. These checks cover individual mechanisms, not entire autonomous build matchups.

| §11 | Observed result | Status |
|---|---|---|
|1|Stone defense reduced 100 physical to 80|PASS|
|2|25% native resistance reduced 100 magical to 75|PASS|
|3|100 pure passed through physical defense|PASS|
|4|Storm emitted one critical event in bounded attempts|PASS|
|5|Attack leech raised HP from 400 to 420|PASS|
|6|Low-health shield left 20 damage from 120|PASS|
|7|One delayed kiln_ash event arrived|PASS|
|8|Kiln and arc both registered on the hybrid build|PASS|
|9|First save held 1 HP, subsequent save reached 121|PASS|
|10|Anti-healing reduced 100 healing to 60|PASS|
|11|One attack event triggered 58 combined damage|PASS|
|12|Distinct scripted lethal hits from one attacker were blocked during protection and lethal after saves|PASS|
|13|Eight concurrent pairs, cross-arena ApplyDamage left victim at 782|PASS|
|14|Tick after finish left HP at 782 with burn outstanding|PASS|
|15|Fresh pair on arena 7 took 100 pure once and retained 700 HP|PASS|

The actual first battle separately logged `live=8` at line 6439. This verifies peak encounter count. It does not establish sustained performance parity with phase 1. Checks 8 and 11 share one interaction. Check 12 does not cover separate attacker entities. State cleanup is sampled through behavior, without exhaustive timer, handler or queue accounting.

## Batch and evidence

`python3 -u logs/p2run.py p2native` started as session `proc_0cfdde1c1d9a`, unit `og2test` per client. Do not launch a competing copy. Seeds 21001–21010 set the match RNG state before selection. Seats use bot policy. Selection and preparation waits are shortened to 6 and 1 seconds. Combat timing is unchanged. The runner captures console deltas in `logs/p2native/<seed>.log`, stops on the first missing POST_GAME, limits startup to 100 seconds and each run to 540 seconds, with a 570-second systemd cap. The progress file records terminated attempts. A P2POST marker requires finished match state and native POST_GAME. The summary checks final ranking, cleared encounter count, observed battle durations, selected Lua error markers and distinct final builds. Review logs before declaring acceptance.

`logs/p2native/backup` preserves the previous installation. `clean` freezes the supplied build. The runner restores the clean built entry upon observing startup and again on exit. Directory comparison during seed 21001 found no differences between installed vscripts and clean. Clean entry SHA-256 `a5b488b69b3544f2dd2ca21b218d42aebd52e3e423d8e9ca8b33d262b0d77765`.
