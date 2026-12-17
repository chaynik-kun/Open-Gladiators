import { expandRoster } from './roster';
import { operations, Rune, triggers } from './p5';
import { directions, runeCards } from './rune_cards';

export type School = 'ember' | 'tide' | 'storm' | 'stone';
export const schools: School[] = ['ember', 'tide', 'storm', 'stone'];
export const rules = {
    slots: 3, reroll: 20, start: 400, sellRatio: 0.5, buildLimit: 6,
    income: 250, win: 50, rate: 0.05, cap: 1000, thresholds: [4,10,20,40], activeCount: 3,
};
export const shopWeights = {
    stages: [
        {round: 1, rarity: [80, 17, 3]},
        {round: 6, rarity: [65, 27, 8]},
        {round: 12, rarity: [50, 35, 15]},
    ],
    affinity: 2,
};
const prices = {1: 100, 2: 150, 3: 250};
const effectIds = ['strike', 'burst', 'mend', 'guard', 'interrupt', 'drain', 'pace', 'vigor', 'fury', 'summon', 'native', 'rune'] as const;
export type Effect = typeof effectIds[number];
type StockSpell = {owner: string; school: School; rarity: 1 | 2} & ({mode: 'target' | 'point'} | {mode: 'radius'; radiusKey: string; fallbackRadius: number});
export const stockSpells: Partial<Record<string,StockSpell>> = {
    sven_storm_bolt:{owner:'sven',school:'stone',rarity:2,mode:'target'},
    zuus_lightning_bolt:{owner:'zuus',school:'storm',rarity:2,mode:'target'},
    vengefulspirit_magic_missile:{owner:'vengefulspirit',school:'ember',rarity:1,mode:'target'},
    lina_light_strike_array:{owner:'lina',school:'ember',rarity:2,mode:'point'},
    slardar_slithereen_crush:{owner:'slardar',school:'stone',rarity:2,mode:'radius',radiusKey:'crush_radius',fallbackRadius:300},
    axe_battle_hunger:{owner:'axe',school:'stone',rarity:1,mode:'target'},
    tiny_avalanche:{owner:'tiny',school:'stone',rarity:2,mode:'point'},
    ember_spirit_searing_chains:{owner:'ember_spirit',school:'ember',rarity:2,mode:'radius',radiusKey:'radius',fallbackRadius:350},
    dragon_knight_breathe_fire:{owner:'dragon_knight',school:'ember',rarity:2,mode:'point'},
    drow_ranger_wave_of_silence:{owner:'drow_ranger',school:'storm',rarity:1,mode:'point'},
    windrunner_shackleshot:{owner:'windrunner',school:'storm',rarity:1,mode:'target'},
    razor_plasma_field:{owner:'razor',school:'storm',rarity:2,mode:'radius',radiusKey:'radius',fallbackRadius:450},
    tidehunter_gush:{owner:'tidehunter',school:'tide',rarity:1,mode:'target'},
    morphling_waveform:{owner:'morphling',school:'tide',rarity:2,mode:'point'},
};
export interface Card {
    id: string;
    tags: School[];
    maxLevel: number;
    school: School;
    rarity: 1 | 2 | 3;
    kind: 'skill' | 'item' | 'artifact';
    effect: Effect;
    direction?: string;
    runes?: Rune[];
    price: number;
    value: number;
    cooldown: number;
    mana: number;
    range: number;
    scalePerRank: number;
    effects: Effect[];
    copies: number;
    weight: number;
    icon: string;
    nameToken: string;
    descriptionToken: string;
    metadata: {source: 'DOTA_BASE' | 'PROJECT'};
    availability: {shop: boolean};
}
const schoolIcons: Record<School, string> = {
    ember:'lina_dragon_slave', tide:'morphling_waveform', storm:'razor_plasma_field', stone:'tiny_avalanche',
};
type RequiredFields = 'id' | 'school' | 'rarity' | 'kind' | 'effect' | 'value' | 'cooldown' | 'mana' | 'range';
type Definition = Pick<Card, RequiredFields> & Partial<Omit<Card, RequiredFields>>;
const definitions: Definition[] = [
    {id:'cinder',school:'ember',rarity:1,kind:'skill',effect:'strike',value:83,cooldown:4,mana:25,range:600},
    {id:'flare',school:'ember',rarity:2,kind:'skill',effect:'burst',value:135,cooldown:7,mana:45,range:500},
    {id:'igneous_edge',school:'ember',rarity:1,kind:'item',effect:'fury',value:15,cooldown:0,mana:0,range:0},
    {id:'furnace',school:'ember',rarity:3,kind:'artifact',effect:'burst',value:215,cooldown:10,mana:60,range:420},
    {id:'emberfang',tags:['ember','tide'],school:'ember',rarity:2,kind:'skill',effect:'drain',value:105,cooldown:6,mana:35,range:380},
    {id:'spring',school:'tide',rarity:1,kind:'skill',effect:'mend',value:90,cooldown:5,mana:30,range:0},
    {id:'undertow',school:'tide',rarity:2,kind:'skill',effect:'drain',value:92,cooldown:5,mana:40,range:600},
    {id:'kelp_mail',school:'tide',rarity:1,kind:'item',effect:'vigor',value:110,cooldown:0,mana:0,range:0},
    {id:'deluge',school:'tide',rarity:3,kind:'artifact',effect:'mend',value:230,cooldown:10,mana:55,range:0},
    {id:'riptide',school:'tide',rarity:2,kind:'skill',effect:'strike',value:132,cooldown:6,mana:35,range:670},
    {id:'spark',school:'storm',rarity:1,kind:'skill',effect:'strike',value:66,cooldown:3,mana:22,range:700},
    {id:'gale',school:'storm',rarity:2,kind:'skill',effect:'interrupt',value:55,cooldown:7,mana:35,range:610},
    {id:'windstep',school:'storm',rarity:1,kind:'item',effect:'pace',value:24,cooldown:0,mana:0,range:0},
    {id:'thunderhead',school:'storm',rarity:3,kind:'artifact',effect:'interrupt',value:130,cooldown:10,mana:60,range:720},
    {id:'crosswind',school:'storm',rarity:2,kind:'skill',effect:'burst',value:98,cooldown:5,mana:36,range:510},
    {id:'rampart',school:'stone',rarity:1,kind:'skill',effect:'guard',value:75,cooldown:5,mana:25,range:0},
    {id:'faultline',school:'stone',rarity:2,kind:'skill',effect:'burst',value:143,cooldown:8,mana:45,range:420},
    {id:'granite_plate',school:'stone',rarity:1,kind:'item',effect:'vigor',value:130,cooldown:0,mana:0,range:0},
    {id:'monolith',school:'stone',rarity:3,kind:'artifact',effect:'guard',value:195,cooldown:9,mana:52,range:0},
    {id:'shard',school:'stone',rarity:2,kind:'skill',effect:'strike',value:123,cooldown:6,mana:36,range:540},
    {id:'sentinel',school:'stone',rarity:2,kind:'skill',effect:'summon',value:220,cooldown:11,mana:45,range:0},
    {id:'mistling',school:'tide',rarity:3,kind:'artifact',effect:'summon',value:340,cooldown:12,mana:55,range:0},
];
for (const id of Object.keys(stockSpells).sort()) {
    const spell = stockSpells[id];
    if (spell !== undefined) definitions.push({id,school:spell.school,rarity:spell.rarity,kind:'skill',effect:'native',value:0,cooldown:0,mana:0,range:0});
}
for (const entry of runeCards) {
    definitions.push({
        ...entry, school: entry.tags[0], kind: 'skill', effect: 'rune',
        value: entry.runes[0].amount, scalePerRank: 0.15, cooldown: 0, mana: 0, range: 0,
    });
}
export const cards: Card[] = definitions.map((c): Card => ({
    tags: [c.school], price: prices[c.rarity],
    maxLevel: c.effect === 'native' ? 4 : c.rarity === 1 ? 10 : c.rarity === 2 ? 8 : 6,
    scalePerRank: 0.45, effects: [c.effect], copies: 12, weight: 1,
    nameToken: 'og_' + c.id,
    descriptionToken: 'og_' + (c.effect === 'native' || c.effect === 'rune' ? c.id + '_effect' : c.effect),
    icon: c.effect === 'native' ? c.id : schoolIcons[c.school],
    metadata: {source: c.effect === 'native' ? 'DOTA_BASE' : 'PROJECT'},
    availability: {shop: true},
    ...c,
}));

function validId(id: string): boolean {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    if (typeof id !== 'string' || id.length === 0 || id.length > 64 || !letters.includes(id[0])) return false;
    for (const ch of id) if (!(letters + '0123456789_').includes(ch)) return false;
    return true;
}

function validShop(): boolean {
    if (!Number.isFinite(shopWeights.affinity) || shopWeights.affinity <= 0 || shopWeights.stages[0]?.round !== 1) return false;
    let previous = 0;
    for (const stage of shopWeights.stages) {
        if (!Number.isInteger(stage.round) || stage.round <= previous || stage.rarity.length !== 3 ||
            stage.rarity.some(n => !Number.isInteger(n) || n < 0) ||
            stage.rarity.reduce((sum, n) => sum + n, 0) !== 100) return false;
        previous = stage.round;
    }
    return true;
}

function validSpell(c: Card): boolean {
    const spell = stockSpells[c.id];
    if (c.effect !== 'native') return spell === undefined;
    if (spell === undefined || c.kind !== 'skill' || c.maxLevel > 4 || c.school !== spell.school ||
        c.rarity !== spell.rarity || !validId(spell.owner) || !c.id.startsWith(spell.owner + '_')) return false;
    if (spell.mode !== 'radius') return spell.mode === 'target' || spell.mode === 'point';
    return validId(spell.radiusKey) && Number.isFinite(spell.fallbackRadius) && spell.fallbackRadius > 0;
}

function nonnegative(n: number): boolean {
    return Number.isFinite(n) && n >= 0;
}

function validCount(n?: number): boolean {
    return n === undefined || (Number.isInteger(n) && n > 0);
}

function validRune(r: Rune): boolean {
    return !!r && triggers.includes(r.trigger) && operations.includes(r.op) &&
        Number.isFinite(r.amount) && r.amount > 0 &&
        (r.trigger === 'timer' ? r.interval !== undefined && Number.isFinite(r.interval) && r.interval > 0 : r.interval === undefined) &&
        (r.duration === undefined || (Number.isFinite(r.duration) && r.duration > 0)) &&
        (r.cd === undefined || nonnegative(r.cd)) &&
        (r.chance === undefined || (Number.isFinite(r.chance) && r.chance > 0 && r.chance <= 1)) &&
        validCount(r.every) && validCount(r.stacks) && validCount(r.limit);
}

function validRunes(c: Card): boolean {
    if (c.effect !== 'rune') return c.runes === undefined && !c.effects.includes('rune');
    return c.kind === 'skill' && c.effects.length === 1 && directions.some(d => d === c.direction) &&
        Array.isArray(c.runes) && c.runes.length > 0 && c.runes.every(validRune) && c.runes[0].amount === c.value;
}

export function validateCatalog(entries: Card[] = cards): boolean {
    if (!Array.isArray(entries) || entries.length === 0 || !validShop()) return false;
    const ids: Record<string, boolean> = {};
    for (const c of entries) {
        if (!c || !validId(c.id) || ids[c.id] || !['skill', 'item', 'artifact'].includes(c.kind) ||
            !Array.isArray(c.tags) || c.tags[0] !== c.school || c.tags.length > 2 ||
            c.tags.some((tag,i) => !schools.includes(tag) || c.tags.indexOf(tag) !== i) ||
            !Array.isArray(c.effects) || c.effects[0] !== c.effect ||
            c.effects.some((id,i) => !effectIds.includes(id) || c.effects.indexOf(id) !== i || (id === 'native' && i !== 0))) return false;
        if (![1,2,3].includes(c.rarity) || c.price !== prices[c.rarity] ||
            !Number.isInteger(c.maxLevel) || c.maxLevel < 1 || !Number.isInteger(c.copies) || c.copies < 1 ||
            !Number.isFinite(c.weight) || c.weight <= 0 ||
            !nonnegative(c.value) || !nonnegative(c.cooldown) || !nonnegative(c.mana) ||
            !nonnegative(c.range) || !nonnegative(c.scalePerRank)) return false;
        const native = c.effect === 'native';
        if (!validSpell(c) || !validRunes(c) || typeof c.availability?.shop !== 'boolean' ||
            c.metadata?.source !== (native ? 'DOTA_BASE' : 'PROJECT') ||
            c.icon !== (native ? c.id : schoolIcons[c.school]) || c.nameToken !== 'og_' + c.id ||
            c.descriptionToken !== 'og_' + (native || c.effect === 'rune' ? c.id + '_effect' : c.effect)) return false;
        ids[c.id] = true;
    }
    return entries !== cards || Object.keys(stockSpells).every(id => ids[id] === true);
}
if (!validateCatalog()) throw new Error('Invalid card catalog');

export interface Gladiator { id: string; hp: number; attack: number; speed: number; range: number; school: School }
const baseHeroes: Gladiator[] = [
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
export const heroes = expandRoster(baseHeroes);
export function card(id: string): Card | undefined { return cards.find(c => c.id === id); }
export function hero(id: string): Gladiator | undefined { return heroes.find(h => h.id === id); }
