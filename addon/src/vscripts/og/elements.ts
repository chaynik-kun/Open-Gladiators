import { cards, School } from './catalog';
export const tuning = { rank: 0.45, bonuses: [1,1,1.12,1.24] };
export type Levels = Record<School,number>;
export function elements(build: Record<string, number | undefined>): Levels {
    const result = {ember:0,tide:0,storm:0,stone:0};
    for (const c of cards) if ((build[c.id] ?? 0) > 0) result[c.school]++;
    return result;
}
export function available(levels: Levels, school: School, required: number): boolean {
    return required >= 0 && levels[school] >= required;
}
export function scale(base: number, rank: number, aligned: number, scalePerRank = tuning.rank): number {
    return base * (1 + (rank-1)*scalePerRank) * tuning.bonuses[Math.min(aligned,tuning.bonuses.length-1)];
}