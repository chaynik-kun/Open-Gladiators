import { EngineDuel, member } from './combat_engine';
import type { DamageContext } from './combat_core';
import type { EventName } from './combat_events';
import type { Binding, Rune } from './p5';
import { subscribe } from './schools';

const events: Record<Rune['trigger'], EventName> = {
    attack:'ON_ATTACK_LANDED', hurt:'ON_DAMAGE_TAKEN', crit:'ON_CRITICAL', dodge:'ON_DODGE',
    shield:'ON_SHIELD_GAIN', heal:'ON_HEAL', low:'ON_LOW_HEALTH', start:'ON_BATTLE_START',
    timer:'ON_RUNE_TIMER', freeze:'ON_FREEZE', rage:'ON_RAGE', cast:'ON_ABILITY_CAST', kill:'ON_KILL',
};

const stats: Partial<Record<Rune['op'],string>> = {
    armor:'physicalReduction', antiheal:'healReduction', vulnerable:'damageReduction', weaken:'damageAmp',
    amplify:'damageAmp', crit:'critChance', spellcrit:'spellCritChance', evasion:'evasion', leech:'lifesteal',
    reflect:'reflect', haste:'haste', slow:'slow', rage:'rage', freeze:'freeze', stun:'stun', silence:'silence',
};

export function bindRunes(engine: EngineDuel, unit: CDOTA_BaseNPC, enemy: CDOTA_BaseNPC, bindings: Binding[],
    spawn?: (id:string, kind:'summon' | 'illusion', health:number, duration:number) => boolean,
    isGear?: (id:string) => boolean) {
    const {core,effects} = engine;
    const owner = unit.entindex(), target = enemy.entindex();
    const live = () => member(unit)?.duel === engine && unit.IsAlive() && member(enemy)?.duel === engine;
    const timers: (() => void)[] = [];
    for (const binding of bindings) {
        const id = binding.id;
        const category = isGear?.(id) ? 'item' : 'proc';
        let lastCast: number | undefined;
        for (const [index,rune] of binding.runes.entries()) {
            const {op,trigger,duration} = rune;
            const key = `${owner}:${id}:${index}`;
            const amount = rune.amount * (1 + (binding.rank - 1) * binding.scalePerRank);
            const stat = stats[op];
            const periodic = op === 'regen' || op === 'poison';
            const harmful = ['poison','antiheal','weaken','vulnerable','slow','freeze','stun','silence'].includes(op);
            const recipient = harmful ? enemy : unit;
            const entity = recipient.entindex();
            if (periodic || stat) {
                const period = periodic ? 1 : undefined;
                const control = op === 'freeze' || op === 'stun' || op === 'silence';
                effects.define(key,{
                    kind:op === 'regen' ? 'heal' : op === 'poison' ? 'damage' : 'status',
                    harmful, category, sourceId:id, amount, period, refresh:'stack', stacks:rune.stacks ?? 1,
                    ticks:periodic && (duration !== undefined || op === 'poison') ? Math.max(1,Math.floor(duration ?? 3)) : undefined,
                    duration:periodic ? undefined : duration ?? (control ? amount : undefined),
                    clear:() => core.removeKey(entity,key),
                });
            }
            const protection = op === 'save' || op === 'revive';
            let armed = false, expires: number | undefined;
            if (protection) {
                core.protect(op === 'save' ? 5 : 1,x => {
                    if (x.target !== owner || !armed || !live() || (expires !== undefined && core.now >= expires)) return;
                    if (op === 'save' && x.kind === 'loss') return;
                    armed = false;
                    x.saveSource = id;
                    const points = Math.max(1,Math.floor(amount));
                    const floor = op === 'save' ? Math.min(x.hpBefore,points) : 1;
                    if (op === 'revive') x.reviveHp = points;
                    core.stats.count(owner,id,op === 'save' ? 'saves' : 'revives',1);
                    core.stats.count(owner,id,'savedDamage',x.remaining - (x.hpBefore - floor));
                    return floor;
                });
            }
            if (op === 'reflect') {
                core.bus.on('ON_DAMAGE_TAKEN',e => {
                    const x = e.data.context as DamageContext;
                    if (x.target !== owner || !x.rules.proc || !live() || !enemy.IsAlive()) return;
                    const rate = core.value(owner,key,0);
                    if (rate > 0) engine.hit(unit,enemy,id,x.actual*rate,'pure',category,['reflected']);
                });
            }
            if (trigger === 'timer') {
                const interval = Math.max(0.1, rune.interval ?? 1);
                let due = core.now + interval;
                timers.push(() => {
                    if (core.now < due || !live() || !enemy.IsAlive()) return;
                    due += interval * (1 + Math.floor((core.now - due) / interval));
                    if (engine.stunned(unit) || engine.silenced(unit)) return;
                    core.bus.emit('ON_RUNE_TIMER',{actor:owner,target,source:key});
                });
            }
            subscribe(core,owner,{
                id, event:events[trigger], cooldown:rune.cd, every:rune.every, limit:rune.limit, chance:rune.chance,
                side:trigger === 'hurt' || trigger === 'dodge' || trigger === 'low' ? 'target' : 'actor',
                priority:trigger === 'start' && (stat || protection || op === 'shield') ? 5 : 0,
                passive:trigger === 'start' && rune.chance === undefined,
                when:e => live() && (enemy.IsAlive() || trigger === 'kill') &&
                    (trigger !== 'timer' || e.data.source === key) &&
                    (trigger !== 'hurt' || (e.data.context as DamageContext).rules.proc),
            }, () => {
                if (trigger === 'timer' && lastCast !== core.now) {
                    lastCast = core.now;
                    engine.cast(unit,id);
                }
                if (op === 'summon' || op === 'illusion') {
                    spawn?.(id,op,amount,duration ?? 8);
                } else if (op === 'dispel') {
                    effects.cleanse(unit,true);
                } else if (op === 'purge') {
                    effects.cleanse(enemy,false);
                    core.purgeShields(target);
                } else if (protection) {
                    armed = true;
                    expires = duration === undefined ? undefined : core.now + duration;
                } else if (op === 'mana') {
                    const before = unit.GetMana();
                    unit.SetMana(Math.min(unit.GetMaxMana(),before+amount));
                    core.mana(owner,unit.GetMana()-before,id);
                } else if (periodic || stat) {
                    const effect = effects.apply(key,unit,recipient,core.now);
                    if (!stat) return;
                    core.removeKey(entity,key);
                    const value = amount * effect.stacks * (op === 'weaken' || op === 'vulnerable' ? -1 : 1);
                    const add = (name:string) => core.add(entity,name,id,value,0,effect.expires,1,owner,key);
                    add(op === 'reflect' ? key : stat);
                    if (op === 'leech') add('spellLifesteal');
                    if (op === 'rage' || op === 'freeze') {
                        core.bus.emit(op === 'rage' ? 'ON_RAGE' : 'ON_FREEZE',{actor:owner,target:entity,source:id,amount});
                    }
                } else if (op === 'physical' || op === 'magical' || op === 'pure' || op === 'loss') {
                    engine.hit(unit,enemy,id,amount,op,category,[],true);
                } else if (op === 'shield') {
                    effects.emit('shield',unit,unit,amount,undefined,{id,until:core.now+(duration ?? 4)});
                } else if (op === 'heal') {
                    effects.emit('heal',unit,unit,amount,undefined,{id});
                }
            });
        }
    }
    return () => { for (const timer of timers) timer(); };
}
