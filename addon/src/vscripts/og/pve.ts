export interface PveOpponent {
    readonly style: 'brawler' | 'skirmisher' | 'guardian' | 'boss';
    readonly model: string;
    readonly ranged: boolean;
    readonly hp: number;
    readonly attack: number;
    readonly speed: number;
}

const neutral = 'models/creeps/neutral_creeps';
const brawler: PveOpponent = {
    style:'brawler', model:`${neutral}/n_creep_centaur_med/n_creep_centaur_med.vmdl`,
    ranged:false, hp:720, attack:47, speed:285,
};
const skirmisher: PveOpponent = {
    style:'skirmisher', model:`${neutral}/n_creep_forest_trolls/n_creep_forest_troll_berserker.vmdl`,
    ranged:true, hp:590, attack:43, speed:305,
};
const guardian: PveOpponent = {
    style:'guardian', model:`${neutral}/n_creep_golem_b/n_creep_golem_b.vmdl`,
    ranged:false, hp:830, attack:40, speed:265,
};
const boss: PveOpponent = {
    style:'boss', model:`${neutral}/n_creep_centaur_lrg/n_creep_centaur_lrg.vmdl`,
    ranged:false, hp:930, attack:53, speed:280,
};

export const pveOpponents = [brawler, skirmisher, guardian, boss];
const rotation = [skirmisher, guardian, brawler];

export function opponentForRound(round: number): PveOpponent {
    if (round <= 1) return brawler;
    if (round === 5) return skirmisher;
    if (round === 10) return guardian;
    if (round >= 15 && round % 5 === 0) return boss;
    return rotation[round % rotation.length];
}
