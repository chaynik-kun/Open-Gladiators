import { School, schools } from './catalog';

export interface ProgressionState {
    gladiatorLevel: number;
    rarities: Record<School, number>;
    bonuses: Record<School, number>;
    next: Record<School, number | undefined>;
}

const thresholds = [4, 10, 20, 40];

export class Progression {
    public calculate(levels: Record<School, number>): ProgressionState {
        const rarities = {ember: 1, tide: 1, storm: 1, stone: 1};
        const bonuses = {ember: 0, tide: 0, storm: 0, stone: 0};
        const next = {ember: undefined, tide: undefined, storm: undefined, stone: undefined} as Record<School, number | undefined>;
        let gladiatorLevel = 1;
        for (const school of schools) {
            const level = Math.max(0, levels[school] ?? 0);
            for (const threshold of thresholds) if (level >= threshold) {
                gladiatorLevel++;
                bonuses[school] += 1;
                if (threshold >= 10) rarities[school] = 2;
                if (threshold >= 20) rarities[school] = 3;
            }
            next[school] = thresholds.find(threshold => threshold > level);
        }
        return {gladiatorLevel, rarities, bonuses, next};
    }
}
