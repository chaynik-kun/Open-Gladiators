import { School } from './catalog';
import { EngineDuel, member } from './combat_engine';
import { available, elements } from './elements';

interface Passive { id: string; school: School; level: number; stat: string; value: number; hostile?: boolean }
const passives: Passive[] = [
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
        if (available(levels,p.school,p.level)) core.add(p.hostile ? target : owner,p.stat,p.id,p.value);
    }
    let next = 0, left = 0;
    if (available(levels,'ember',kiln.level)) {
        core.bus.on('ON_ATTACK_LANDED', event => {
            if (event.data.actor !== owner || event.data.target !== target || !live()) return;
            if (left === 0) next = core.now + kiln.interval;
            left = kiln.ticks;
            engine.hit(unit,enemy,'kiln',kiln.impact,'pure','proc');
        });
    }
    return () => {
        while (left > 0 && next <= core.now && live()) {
            left--;
            next += kiln.interval;
            engine.hit(unit,enemy,'kiln_ash',kiln.burn,'magical','proc',['periodic']);
        }
    };
}
