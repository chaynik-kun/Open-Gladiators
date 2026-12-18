import { School, schools } from './catalog';
import type { Core } from './combat_core';

export const thresholdBonus = {
    ember: {stat:'attackDamage', value:3}, tide: {stat:'healAmp', value:0.05},
    storm: {stat:'moveSpeed', value:5}, stone: {stat:'maxHealth', value:25},
};

export function applyThresholds(core: Core, id: number, counts?: Record<School,number>): void {
    for (const key of schools) {
        const bonus = thresholdBonus[key];
        const count = counts?.[key] ?? 0;
        for (let tier = 1; tier <= count; tier++) {
            core.add(id,bonus.stat,`school_${key}_${tier}`,bonus.value);
        }
    }
}
