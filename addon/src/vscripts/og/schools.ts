import { School } from './catalog';
import { EngineDuel, member } from './combat_engine';
import { available, elements } from './elements';

import { CombatEvent, EventName } from './combat_events';
import { Core, DamageContext } from './combat_core';

interface Trigger {
    id: string; event: EventName; side?: 'actor' | 'target'; chance?: number; cooldown?: number; limit?: number;
    every?: number; priority?: number; passive?: boolean;
    when?: (event: CombatEvent) => boolean;
}
export function subscribe(core: Core, owner: number, rule: Trigger, fire: (event: CombatEvent) => void) {
    let count = 0, uses = 0, ready = core.now;
    const seen: Record<string,boolean> = {};
    return core.bus.on(rule.event, event => {
        if (event.name !== 'ON_BATTLE_START' && event.name !== 'ON_BATTLE_END' && event.data[rule.side ?? 'actor'] !== owner) return;
        if (seen[event.chainId] || (rule.limit !== undefined && uses >= rule.limit)) return;
        if (rule.when && !rule.when(event)) return;
        if (++count % Math.max(1,rule.every ?? 1) !== 0 || core.now < ready) return;
        seen[event.chainId] = true;
        core.stats.count(owner,rule.id,'attempts',1);
        if (!rule.passive && !core.roll(core.value(owner,'procChance',rule.chance ?? 1))) return;
        uses++;
        ready = core.now + (rule.cooldown ?? 0);
        core.stats.count(owner,rule.id,'procs',1);
        fire(event);
    }, rule.priority);
}

interface Passive { id: string; school: School; level: number; stat: string; value: number; hostile?: boolean; factor?: number }
const passives: Passive[] = [
    {id:'salt',school:'ember',level:3,stat:'healReduction',value:0.4,hostile:true},
    {id:'crack',school:'ember',level:3,stat:'shieldPower',value:0,factor:0.75,hostile:true},
    {id:'mist',school:'tide',level:3,stat:'magicalReduction',value:0.2},
    {id:'wash',school:'tide',level:3,stat:'periodicReduction',value:0.2},
    {id:'ground',school:'stone',level:3,stat:'critChance',value:0,factor:0.5,hostile:true},
    {id:'pin',school:'stone',level:3,stat:'evasion',value:0,factor:0.5,hostile:true},
    {id:'static',school:'storm',level:3,stat:'procChance',value:0,factor:0.75,hostile:true},
    {id:'highwire',school:'storm',level:2,stat:'critChance',value:0.22},
    {id:'slipstream',school:'storm',level:2,stat:'evasion',value:0.12},
    {id:'brine',school:'tide',level:2,stat:'lifesteal',value:0.2},
    {id:'strata',school:'stone',level:2,stat:'physicalReduction',value:0.2},
];
const kiln = {level:2, impact:18, burn:20, interval:1, ticks:2};

export function equip(engine: EngineDuel, unit: CDOTA_BaseNPC, enemy: CDOTA_BaseNPC,
    build: Record<string,number | undefined>) {
    const levels = elements(build);
    const core = engine.core;
    const owner = unit.entindex(), target = enemy.entindex();
    const live = () => member(unit)?.duel === engine && member(enemy)?.duel === engine && unit.IsAlive() && enemy.IsAlive();
    for (const p of passives) {
        if (available(levels,p.school,p.level)) core.add(p.hostile ? target : owner,p.stat,p.id,p.value,0,undefined,p.factor,owner);
    }
    for (const save of saves) {
        if (levels[save.school] < save.level) continue;
        let charges = save.charges, ready = core.now;
        core.protect(save.priority,x => {
            if (x.target !== owner || x.kind === 'loss' || charges <= 0 || ready > core.now || !live()) return;
            charges--;
            ready = core.now + save.cooldown;
            x.saveSource = save.id;
            core.stats.count(owner,save.id,'saves',1);
            core.stats.count(owner,save.id,'savedDamage',x.remaining - (x.hpBefore - 1));
            if (save.duration > 0) core.add(owner,'damageReduction',save.id,1,0,core.now + save.duration);
            return 1;
        });
        core.bus.on('ON_SAVE_COMMIT',e => {
            if (e.data.target === owner && e.data.source === save.id && save.heal > 0 && live()) {
                engine.heal(unit,save.id,save.heal);
            }
        });
    }
    if (levels.stone >= brace.level) {
        subscribe(core,owner,{...brace,event:'ON_LOW_HEALTH',side:'target',
            when:e=>live() && !(e.data.context as DamageContext).saveSource}, () => {
            engine.shield(unit,brace.id,brace.power,core.now + brace.duration);
        });
    }

    if (available(levels,'ember',kiln.level)) {
        engine.effects.define('kiln_ash',{harmful:true,kind:'damage',amount:kiln.burn,period:kiln.interval,ticks:kiln.ticks});
        subscribe(core,owner,{id:'kiln',event:'ON_ATTACK_LANDED',when:e=>e.data.target === target && live()}, () => {
            engine.effects.apply('kiln_ash',unit,enemy,core.now);
            engine.hit(unit,enemy,'kiln',kiln.impact,'pure','proc');
        });
    }
    if (levels.storm >= arc.level) {
        subscribe(core,owner,{...arc,event:'ON_ATTACK_LANDED',when:e=>e.data.target === target && live()}, () => {
            engine.hit(unit,enemy,arc.id,arc.power,'magical','proc');
        });
    }
    if (levels.stone >= recoil.level) {
        subscribe(core,owner,{...recoil,event:'ON_DAMAGE_TAKEN',side:'target',
            when:e=>live() && e.data.actor === target && (e.data.context as DamageContext).rules.proc}, () => {
            engine.hit(unit,enemy,recoil.id,recoil.power,'physical','proc',['reflected']);
        });
    }
    return () => engine.effects.tick(core.now);
}
const arc = {id:'arc',level:3,chance:0.5,cooldown:2,limit:6,power:40};
const recoil = {id:'recoil',level:3,cooldown:1,power:24};
const brace = {id:'brace',level:3,limit:1,duration:3,power:100};
const saves = [
    {id:'bedrock',school:'stone',level:3,priority:20,charges:1,cooldown:0,duration:1,heal:0},
    {id:'backflow',school:'tide',level:3,priority:10,charges:2,cooldown:8,duration:0,heal:120},
] as const;
