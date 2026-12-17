Phase 5. Read user brief C:/Users/chaynik/AppData/Local/hermes/composer-pastes/pasted_content_2026-12-17_12-15-29-623_d9e990.txt. Offline ONLY. No game, graphics, Steam, downloads, Git mutations. Shared workspace, exclusive files. All paths below relative to addon/src/vscripts/og unless specified. Original designs, no copying characters/assets. Use existing four schools. Test emitted Lua (use isolated tstl outDir when possible), new tests named p5_<area>*. No changes to package.json.

Shared interface p5.ts owned by integration. Each new ability, artifact, gear, passive, ult and talent uses one or more Rune records. Effects are applied to self for beneficial ops, enemy for harmful. Every is event count per duel, interval is seconds for timer, cd seconds, stacks max, duration seconds, amount base per application scaled by rank via scalePerRank. key for source is parent id.
Catalog agent owns catalog.ts and new card data, tests/catalog.*, localization addon/game/resource/addon_*.txt. Card.runes?: Rune[], Card.direction?: string. New effect discriminator 'rune', no existing fields removed. Catalog exports heroes from roster via base heroes array extended using expandRoster(base:Gladiator[]):Gladiator[] from roster.ts. Parent has roster.ts owned by loot agent.
Loot agent owns roster.ts with expandRoster (import type Gladiator only), loot.ts exports gear:Reward[], artifacts:Reward[], profiles:Record<string,Profile> keyed by hero id. New original gladiators use model fallback to existing generic unit by combat agent. No localization files, use bilingual fields.
Integration owns Match, progression, economy, bot_policy, shop, pve, p5.ts, loadout.ts. Seat fields: gear:string[], artifacts:string[], talents:string[], custom?:Rune, choice?:{kind:'gear'|'artifact'|'talent', options:string[], round:number}, ready:boolean. Request kinds gear/artifact/talent with key=id, craft key=trigger+'_'+op (simple trigger/op ids only), ready; all require rev and seq. Choice made during prepare, timeout by end prepare. round16 prepare -> round17 prepare no battle. Duel.b undefined only for PvE, odd PvP player gets bye. loadout.ts exports loadout(p:Seat): Binding[] with every rune incl hero, card, talent, gear, artifact, custom.
Combat agent owns combat*.ts, schools, effects, new runes.ts. Import loadout. Ship EngineDuel integration. Simulation agent owns scripts/simulation/, scripts/tests/test_simulation.py, uses production Combat via Lua mocks incl GameMode (see engine_adapter.lua); instrument shop, economy from Lua only. UI agent owns GameMode.ts, wire.ts, addon/src/common, addon/src/panorama, addon/content/panorama, tools/ui-preview, tests/engine_adapter.lua, tests/protocol.lua, tests/panorama.cjs and ui_preview* only, use inline bilingual text for new labels. Avoid full catalog in one NetTable. For UI, constructor options exported p5.ts triggers and operations.
export const triggers = ['attack','hurt','crit','dodge','shield','heal','low','start','timer','freeze','rage','cast','kill'] as const;
export const operations = ['physical','magical','pure','loss','poison','heal','regen','shield','freeze','silence','slow','rage','vulnerable','crit','spellcrit','evasion','leech','antiheal','reflect','purge','save','revive','summon','illusion','haste','armor','mana','stun','weaken','dispel','amplify'] as const;
export interface Rune {
    trigger: typeof triggers[number];
    op: typeof operations[number];
    amount: number;
    duration?: number;
    interval?: number;
    cd?: number;
    every?: number;
    stacks?: number;
    chance?: number;
    limit?: number;
}
export interface Binding { id:string; runes:Rune[]; rank:number; scalePerRank:number }
export interface Reward {
    id:string; en:string; ru:string; descEn:string; descRu:string; icon:string; runes:Rune[];
    income?:number; interest?:number; freeRolls?:number; discount?:number; school?:'ember'|'storm'|'tide'|'stone'; levels?:number;
}
export interface Profile { en:string; ru:string; passive:Reward; ultimate:Reward; talents:Reward[]; }

Use fractional amounts for chance, stat percentages, leech, slow, haste, crit, antiheal, armor (physical reduction), weaken, reflect, vulnerable, amplify, spellcrit, evasion. Other amounts flat points; revive amount HP, summon/illusion amount HP, CC duration seconds. Item discount flat reroll cost reduction, interest fractional, freeRolls per round. No cyclic runtime imports. Existing defaults unchanged. Each agent writes reports/PHASE5_<AREA>.md.