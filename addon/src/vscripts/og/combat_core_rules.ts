import type { Hit } from './combat_core';

export interface Rules {
    crit: boolean; shield: boolean; proc: boolean; leech: boolean; stats: boolean; defense: boolean;
}

export function defaults(): Record<string, Partial<Rules>> {
    return {
        reflected: { crit: false, proc: false, leech: false },
        periodic: { crit: false }, self: { crit: false, proc: false, leech: false },
        illusion: { leech: false }, summon: { leech: false }, poison: { crit: false }, chaos: {},
        noCrit: { crit: false }, noShield: { shield: false }, noProc: { proc: false },
        noLeech: { leech: false }, noStats: { stats: false }, bypassDefense: { defense: false },
    };
}

export function resolve(hit: Hit, config: Record<string, Partial<Rules>>) {
    const tags = [...(hit.tags ?? [])];
    if (hit.attacker === hit.target && !tags.includes('self')) tags.push('self');
    if (hit.category === 'proc' && !tags.includes('proc')) tags.push('proc');
    const damage = hit.kind !== 'loss';
    const rules: Rules = { crit: damage, shield: damage, proc: damage, leech: damage, stats: true, defense: damage };
    for (const tag of tags) {
        const restriction = config[tag];
        if (!restriction) continue;
        for (const key of Object.keys(rules) as (keyof Rules)[]) {
            if (restriction[key] === false) rules[key] = false;
        }
    }
    return { tags, rules, reflected: tags.includes('reflected'), periodic: tags.includes('periodic') };
}
