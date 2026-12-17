export const schedule = {
    artifacts:[3,8,13], neutrals:[5,10,15], boss:20, craft:16, talentLevel:2,
    neutralLoss:3, baseLoss:6, lossStep:3,
};
export function isPve(round:number): boolean {
    return round===schedule.boss || schedule.neutrals.includes(round);
}
export function potentialLoss(round:number): number {
    if (round===schedule.craft) return 0;
    return isPve(round) ? schedule.neutralLoss : schedule.baseLoss+Math.floor(round/schedule.lossStep);
}
