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
export const craftTriggers = ['crit','shield','dodge','freeze','rage','attack','hurt','cast'] as const;
export const craftOps = ['shield','heal','poison','magical','rage','freeze'] as const;
export function craft(key:string): Rune | undefined {
    const amounts={shield:95,heal:70,poison:24,magical:85,rage:12,freeze:1};
    for (const trigger of craftTriggers) for (const op of craftOps) {
        if (key===`${trigger}_${op}` && trigger!==op) {
            return {trigger,op,amount:amounts[op],cd:4,limit:6,duration:op==='freeze'?1:4,interval:1};
        }
    }
}
