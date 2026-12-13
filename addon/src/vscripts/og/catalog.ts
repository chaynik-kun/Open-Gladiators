export type School = 'ember' | 'tide' | 'storm' | 'stone';
export const schools: School[] = ['ember', 'tide', 'storm', 'stone'];
export type Effect = 'strike' | 'burst' | 'mend' | 'guard' | 'interrupt' | 'drain' | 'pace' | 'vigor' | 'fury' | 'summon' | 'native';
type StockSpell = {owner: string; school: School; rarity: 1 | 2; price: number} & ({mode: 'target' | 'point'} | {mode: 'radius'; radiusKey: string; fallbackRadius: number});
export const stockSpells: Partial<Record<string,StockSpell>> = {
    sven_storm_bolt:{owner:'sven',school:'stone',rarity:2,price:5,mode:'target'},
    zuus_lightning_bolt:{owner:'zuus',school:'storm',rarity:2,price:5,mode:'target'},
    vengefulspirit_magic_missile:{owner:'vengefulspirit',school:'ember',rarity:1,price:3,mode:'target'},
    lina_light_strike_array:{owner:'lina',school:'ember',rarity:2,price:5,mode:'point'},
    slardar_slithereen_crush:{owner:'slardar',school:'stone',rarity:2,price:5,mode:'radius',radiusKey:'crush_radius',fallbackRadius:300},
    axe_battle_hunger:{owner:'axe',school:'stone',rarity:1,price:3,mode:'target'},
    tiny_avalanche:{owner:'tiny',school:'stone',rarity:2,price:5,mode:'point'},
    ember_spirit_searing_chains:{owner:'ember_spirit',school:'ember',rarity:2,price:5,mode:'radius',radiusKey:'radius',fallbackRadius:350},
    dragon_knight_breathe_fire:{owner:'dragon_knight',school:'ember',rarity:2,price:5,mode:'point'},
    drow_ranger_wave_of_silence:{owner:'drow_ranger',school:'storm',rarity:1,price:3,mode:'point'},
    windrunner_shackleshot:{owner:'windrunner',school:'storm',rarity:1,price:3,mode:'target'},
    razor_plasma_field:{owner:'razor',school:'storm',rarity:2,price:5,mode:'radius',radiusKey:'radius',fallbackRadius:450},
    tidehunter_gush:{owner:'tidehunter',school:'tide',rarity:1,price:3,mode:'target'},
    morphling_waveform:{owner:'morphling',school:'tide',rarity:2,price:5,mode:'point'},
};
export interface Card {
    id: string;
    school: School;
    rarity: 1 | 2 | 3;
    kind: 'skill' | 'item' | 'artifact';
    effect: Effect;
    price: number;
    value: number;
    cooldown: number;
    mana: number;
    range: number;
}
export const cards: Card[] = [
    {id:'cinder',school:'ember',rarity:1,kind:'skill',effect:'strike',price:3,value:83,cooldown:4,mana:25,range:600},
    {id:'flare',school:'ember',rarity:2,kind:'skill',effect:'burst',price:5,value:135,cooldown:7,mana:45,range:500},
    {id:'igneous_edge',school:'ember',rarity:1,kind:'item',effect:'fury',price:3,value:15,cooldown:0,mana:0,range:0},
    {id:'furnace',school:'ember',rarity:3,kind:'artifact',effect:'burst',price:7,value:215,cooldown:10,mana:60,range:420},
    {id:'emberfang',school:'ember',rarity:2,kind:'skill',effect:'drain',price:5,value:105,cooldown:6,mana:35,range:380},
    {id:'spring',school:'tide',rarity:1,kind:'skill',effect:'mend',price:3,value:90,cooldown:5,mana:30,range:0},
    {id:'undertow',school:'tide',rarity:2,kind:'skill',effect:'drain',price:5,value:92,cooldown:5,mana:40,range:600},
    {id:'kelp_mail',school:'tide',rarity:1,kind:'item',effect:'vigor',price:3,value:110,cooldown:0,mana:0,range:0},
    {id:'deluge',school:'tide',rarity:3,kind:'artifact',effect:'mend',price:7,value:230,cooldown:10,mana:55,range:0},
    {id:'riptide',school:'tide',rarity:2,kind:'skill',effect:'strike',price:5,value:132,cooldown:6,mana:35,range:670},
    {id:'spark',school:'storm',rarity:1,kind:'skill',effect:'strike',price:3,value:66,cooldown:3,mana:22,range:700},
    {id:'gale',school:'storm',rarity:2,kind:'skill',effect:'interrupt',price:5,value:55,cooldown:7,mana:35,range:610},
    {id:'windstep',school:'storm',rarity:1,kind:'item',effect:'pace',price:3,value:24,cooldown:0,mana:0,range:0},
    {id:'thunderhead',school:'storm',rarity:3,kind:'artifact',effect:'interrupt',price:7,value:130,cooldown:10,mana:60,range:720},
    {id:'crosswind',school:'storm',rarity:2,kind:'skill',effect:'burst',price:5,value:98,cooldown:5,mana:36,range:510},
    {id:'rampart',school:'stone',rarity:1,kind:'skill',effect:'guard',price:3,value:75,cooldown:5,mana:25,range:0},
    {id:'faultline',school:'stone',rarity:2,kind:'skill',effect:'burst',price:5,value:143,cooldown:8,mana:45,range:420},
    {id:'granite_plate',school:'stone',rarity:1,kind:'item',effect:'vigor',price:3,value:130,cooldown:0,mana:0,range:0},
    {id:'monolith',school:'stone',rarity:3,kind:'artifact',effect:'guard',price:7,value:195,cooldown:9,mana:52,range:0},
    {id:'shard',school:'stone',rarity:2,kind:'skill',effect:'strike',price:5,value:123,cooldown:6,mana:36,range:540},
    {id:'sentinel',school:'stone',rarity:2,kind:'skill',effect:'summon',price:5,value:220,cooldown:11,mana:45,range:0},
    {id:'mistling',school:'tide',rarity:3,kind:'artifact',effect:'summon',price:7,value:340,cooldown:12,mana:55,range:0},
];
for (const id of Object.keys(stockSpells).sort()) {
    const spell = stockSpells[id];
    if (spell !== undefined) cards.push({id,school:spell.school,rarity:spell.rarity,kind:'skill',effect:'native',price:spell.price,value:0,cooldown:0,mana:0,range:0});
}
export interface Gladiator { id: string; hp: number; attack: number; speed: number; range: number; school: School }
export const heroes: Gladiator[] = [
    {id:'sven',hp:980,attack:64,speed:300,range:150,school:'stone'},
    {id:'axe',hp:1100,attack:53,speed:285,range:150,school:'stone'},
    {id:'tiny',hp:1040,attack:72,speed:270,range:150,school:'stone'},
    {id:'lina',hp:730,attack:52,speed:305,range:625,school:'ember'},
    {id:'ember_spirit',hp:830,attack:60,speed:325,range:150,school:'ember'},
    {id:'dragon_knight',hp:1050,attack:54,speed:290,range:150,school:'ember'},
    {id:'drow_ranger',hp:780,attack:50,speed:305,range:590,school:'storm'},
    {id:'windrunner',hp:800,attack:48,speed:320,range:590,school:'storm'},
    {id:'razor',hp:850,attack:57,speed:320,range:475,school:'storm'},
    {id:'tidehunter',hp:1110,attack:52,speed:280,range:150,school:'tide'},
    {id:'slardar',hp:920,attack:59,speed:315,range:150,school:'tide'},
    {id:'morphling',hp:830,attack:53,speed:300,range:350,school:'tide'},
];
export function card(id: string): Card | undefined { return cards.find(c => c.id === id); }
export function hero(id: string): Gladiator | undefined { return heroes.find(h => h.id === id); }
