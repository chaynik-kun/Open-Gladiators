import { craft, Rune, Reward } from './p5';
import { artifacts, gear, profiles } from './loot';
import { rewards } from './loadout';
import { isPve, potentialLoss, schedule } from './schedule';
import { BotPolicy, decide, BotOffer, BotOwnedCard } from './bot_policy';
import { card, cards, hero, heroes, rules, School, schools } from './catalog';
import { Pool } from './card_pool';
import { Economy } from './economy';
import { Progression, ProgressionState } from './progression';
import { Shop } from './shop';

export type Phase = 'lobby' | 'selection' | 'prepare' | 'pairing' | 'battle' | 'settlement' | 'finished';
export interface Request { kind: string; seq: number; key?: string; slot?: number; rev?: number }
export interface Seat {
    readonly id: number;
    readonly bot: boolean;
    connected: boolean;
    hero: string;
    hp: number;
    strategy: BotPolicy;
    gear:string[]; artifacts:string[]; talents:string[]; custom?:Rune;
    choice?:{kind:'gear'|'artifact'|'talent'; options:string[]; round:number};
    ready:boolean; freeRolls:number; discount:number;
    wins: number;
    losses: number;
    rev: number;
    seq: number;
    calculator: Progression;
    previous?: number;
    altar?: School;
    offers: string[];
    build: Record<string, number | undefined>;
    shop: Shop;
    economy: Economy;
    progression: ProgressionState & { levels: Record<School, number> };
}
export interface Duel { readonly id: number; readonly a: number; readonly b?: number; done: boolean; victor?: number }
export interface Result { readonly round: number; readonly a: number; readonly b?: number; readonly victor?: number }

const edges: Record<Phase,Phase[]> = {
    lobby:['selection'], selection:['prepare'], prepare:['pairing','prepare'], pairing:['battle'],
    battle:['settlement'], settlement:['prepare','finished'], finished:[],
};
const config = {startingHp:40,
    maxMoves:8, saveAboveHp:12};
const policies: BotPolicy[] = ['aggressive','economic','balanced','mono-school','hybrid'];

const MOD = 2147483647;
function roll(seed: number): number { return (seed * 48271) % MOD; }
function position(n: number, max: number): boolean { return n >= 0 && n < max && Math.floor(n) === n; }

export class Match {
    public phase: Phase = 'lobby';
    readonly transitions: Phase[] = ['lobby'];
    private enter(next: Phase): void {
        if (!edges[this.phase].includes(next)) throw new Error(`Illegal transition ${this.phase} -> ${next}`);
        this.phase = next;
        this.transitions.push(next);
    }
    public round = 0;
    public winner?: number;
    public duels: Duel[] = [];
    public history: Result[] = [];
    public readonly active: School[];
    private readonly players: Seat[] = [];
    private serial = 0;
    private readonly pool = new Pool();
    readonly initialSeed: number;
    private seed: number;

    constructor(seed: number, private readonly size: number) {
        if (!position(size, 9) || size < 2) throw new Error('size must be 2..8');
        this.seed = Math.floor(Math.abs(seed)) % (MOD - 1) + 1;
        this.initialSeed = this.seed;
        this.active = schools.slice();
        if (rules.activeCount < 1 || rules.activeCount > schools.length) throw new Error('activeCount');
        while (this.active.length > rules.activeCount) this.active.splice(this.random()%this.active.length,1);
    }

    public seats(): Seat[] { return this.players.slice(); }
    public player(id: number): Seat | undefined { return this.players.find(p => p.id === id); }
    private random(): number { this.seed = roll(this.seed); return this.seed; }
    private insert(id: number, bot: boolean): void {
        const levels = {ember:0,tide:0,storm:0,stone:0};
        const shop = new Shop(this.pool,id,this.seed,this.active);
        const economy = new Economy(rules.start,rules.income,rules.rate,rules.cap,id);
        const calculator = new Progression();
        this.players.push({id,bot,gear:[],artifacts:[],talents:[],ready:false,freeRolls:0,discount:0,connected:!bot,hero:'',hp:config.startingHp,strategy:policies[(this.initialSeed+id)%policies.length],wins:0,losses:0,rev:0,seq:0,calculator,offers:shop.offers,build:shop.owned,shop,economy,progression:{...calculator.calculate(levels),levels}});
    }
    public addHuman(id: number): boolean {
        if (this.phase !== 'lobby' || !position(id, this.size) || this.player(id)) return false;
        this.insert(id, false); return true;
    }
    public setConnected(id: number, connected: boolean): boolean {
        const p = this.player(id);
        if (!p || p.bot) return false;
        p.connected = connected; return true;
    }
    public start(): boolean {
        if (this.phase !== 'lobby') return false;
        for (let id=0; id<this.size; id++) if (!this.player(id)) this.insert(id, true);
        this.players.sort((a,b) => a.id-b.id);
        this.enter('selection'); return true;
    }

    private shop(p: Seat): void {
        p.shop.roll(p.progression.levels, this.round, p.altar ?? hero(p.hero)?.school);
        p.rev++;
    }

    public act(id: number, request: Request): boolean {
        const p = this.player(id);
        if (!p || p.bot || !p.connected || p.hp <= 0 || !position(request.seq, 1000000000) || request.seq <= p.seq) return false;
        if (!this.apply(p, request)) return false;
        p.seq = request.seq;
        return true;
    }

    private apply(p: Seat, r: Request): boolean {
        if (this.phase === 'selection' && r.kind === 'pick' && r.key && hero(r.key)) {
            p.hero = r.key; return true;
        }
        if (this.phase !== 'prepare') return false;
        if (r.kind !== 'altar' && r.rev !== p.rev) return false;
        if (r.kind==='ready') { p.ready=!p.ready; p.rev++; return true; }
        if (r.kind==='craft' && this.round>=schedule.craft && r.key) {
            const recipe=craft(r.key);
            if (!recipe) return false;
            p.custom=recipe; p.rev++; return true;
        }
        if (p.choice && r.kind===p.choice.kind && r.key && p.choice.options.includes(r.key)) {
            const list=r.kind==='gear'?p.gear:r.kind==='artifact'?p.artifacts:p.talents;
            if (list.includes(r.key)) return false;
            list.push(r.key);
            p.choice=undefined;
            const reward=rewards(p).find(x=>x.id===r.key);
            p.freeRolls+=reward?.freeRolls??0;
            this.recalculate(p); p.rev++; return true;
        }
        if (r.kind === 'reroll' && !p.shop.locked) {
            const cost=p.freeRolls>0?0:Math.max(0,rules.reroll-p.discount);
            if (!p.economy.spend('reroll', p.rev, cost, this.round)) return false;
            if (p.freeRolls>0) p.freeRolls--;
            this.shop(p); return true;
        }
        if (r.kind === 'lock' && r.rev === p.rev) { const ok = p.shop.lock(); if (ok) p.rev++; return ok; }
        if (r.kind === 'unlock' && r.rev === p.rev) { const ok = p.shop.unlock(); if (ok) p.rev++; return ok; }
        if (r.kind === 'buy' && r.rev === p.rev && r.slot !== undefined) {
            const offer = p.offers[r.slot - 1];
            const c = card(offer);
            if (!c || p.economy.balance() < c.price || !c.tags.every(tag => this.active.includes(tag)) || !c.tags.some(tag => p.shop.rarityUnlocked(c.rarity, p.progression.levels[tag] ?? 0))) return false;
            const count = p.build[c.id] ?? 0;
            if (count >= c.maxLevel || (count === 0 && Object.keys(p.build).length >= rules.buildLimit)) return false;
            if (!p.economy.trade('card_buy',p.rev,-c.price,this.round,()=>p.shop.buy(r.slot!),c.id)) return false;
            this.recalculate(p); p.rev++;
            return true;
        }
        if (r.kind === 'sell' && r.key && r.rev === p.rev) {
            const c = card(r.key), count = c && p.build[c.id];
            if (!c || !count || !p.economy.trade('card_sell',p.rev,Math.floor(c.price*rules.sellRatio),this.round,()=>p.shop.sell(c.id),c.id)) return false;
            this.recalculate(p); p.rev++; return true;
        }
        if (r.kind === 'altar' && p.altar === undefined) {
            const school = this.active.find(s => s === r.key);
            if (school) { p.altar = school; return true; }
        }
        return false;
    }

    private recalculate(p: Seat): void {
        const levels = {ember:0,tide:0,storm:0,stone:0};
        for (const id of Object.keys(p.build)) {
            const c = card(id);
            const count = p.build[id] ?? 0;
            if (!c) continue;
            for (const tag of c.tags) levels[tag] += count;
        }
        p.discount=0; p.economy.extraRate=0; p.economy.extraIncome=0;
        for (const reward of rewards(p)) {
            if (reward.school && this.active.includes(reward.school)) levels[reward.school]+=reward.levels??0;
            p.economy.extraRate+=reward.interest??0;
            p.economy.extraIncome+=reward.income??0;
            p.discount+=reward.discount??0;
        }
        p.progression = {...p.calculator.calculate(levels),levels};
        if (p.progression.gladiatorLevel<schedule.talentLevel && p.choice?.kind==='talent') p.choice=undefined;
        if (!p.choice && p.talents.length===0 && p.progression.gladiatorLevel>=schedule.talentLevel) {
            p.choice={kind:'talent',options:profiles[p.hero].talents.map(t=>t.id),round:this.round};
        }
    }

    private offerReward(p:Seat,kind:'artifact'|'gear'):void {
        const source=kind==='gear'?gear:artifacts;
        const candidates=source.filter(x=>!p.gear.includes(x.id) && !p.artifacts.includes(x.id) && (!x.school || this.active.includes(x.school)));
        const options:string[]=[];
        while (options.length<3 && candidates.length>0) options.push(candidates.splice(this.random()%candidates.length,1)[0].id);
        p.choice={kind,options,round:this.round};
    }

    private choose(p:Seat):void {
        for (let i=0;i<2 && p.choice;i++) {
            const q=p.choice;
            const source:Reward[]=q.kind==='gear'?gear:q.kind==='artifact'?artifacts:profiles[p.hero].talents;
            let best=q.options[0], score=-1;
            for (const id of q.options) {
                const x=source.find(a=>a.id===id)!;
                let value=x.school===hero(p.hero)?.school?4:0;
                if (p.strategy==='economic' && (x.income || x.interest || x.freeRolls)) value+=3;
                for (const r of x.runes) {
                    const defensive=['shield','heal','save','revive','armor'].includes(r.op);
                    value+=defensive===(p.hp<=15 || p.strategy==='balanced')?2:1;
                }
                if (value>score) { best=id; score=value; }
            }
            if (!this.apply(p,{kind:q.kind,key:best,seq:0,rev:p.rev})) throw new Error('invalid timeout reward');
        }
    }

    private prepare(): void {
        this.round++;
        this.enter('prepare');
        for (const p of this.players) if (p.hp > 0) {
            p.altar = undefined;
            p.ready=false; p.freeRolls=0;
            for (const x of rewards(p)) p.freeRolls+=x.freeRolls??0;
            if (schedule.artifacts.includes(this.round)) this.offerReward(p,'artifact');
            else if (isPve(this.round-1)) this.offerReward(p,'gear');
            this.shop(p);
        }
    }

    public standings(): Seat[] {
        return this.seats().sort((a,b)=>a.hp !== b.hp ? b.hp-a.hp : a.wins !== b.wins ? b.wins-a.wins : a.id-b.id);
    }

    private botTurn(p: Seat): void {
        const preferred = hero(p.hero)!.school;
        const activeSchool = p.altar ?? (this.active.includes(preferred) ? preferred : this.active[p.id%this.active.length]);
        const act = (kind:string,slot?:number,key?:string)=>this.apply(p,{kind,slot,key,seq:0,rev:p.rev});
        if (p.altar === undefined) act('altar',undefined,activeSchool);
        if (p.shop.locked) act('unlock');
        const rival=p.previous===undefined?undefined:this.player(p.previous);
        const threats:string[]=[];
        if (rival) for (const id of Object.keys(rival.build)) {
            const c=card(id);
            if (c) {
                threats.push(c.effect);
                for (const r of c.runes??[]) threats.push(r.op);
            }
        }
        for (let step=0;step<config.maxMoves;step++) {
            const owned:BotOwnedCard[]=[];
            for (const id of Object.keys(p.build).sort()) owned.push({id,card:card(id)!,count:p.build[id]!});
            const full=owned.length>=rules.buildLimit;
            const gold=p.economy.balance();
            const reserve=p.strategy==='economic' && p.hp>config.saveAboveHp && this.round>2 ? Math.min(rules.cap,Math.floor(this.round*rules.income/5)) : 0;
            const offers:BotOffer[]=[];
            for (let i=0;i<p.offers.length;i++) {
                const c=card(p.offers[i]);
                if (c && c.tags.some(t=>p.progression.rarities[t]>=c.rarity)) offers.push({slot:i+1,card:c});
            }
            const view={gold,round:this.round,locked:p.shop.locked,activeSchool,owned,offers,threats};
            const rare=offers.filter(x=>x.card.rarity>1 && p.build[x.card.id]===undefined).sort((a,b)=>b.card.rarity-a.card.rarity);
            const upgrade=rare[0]?.card;
            if (upgrade && full && step+1<config.maxMoves && (upgrade.rarity===3 || upgrade.tags.includes(activeSchool))) {
                const candidates=owned.filter(x=>x.card.rarity<upgrade.rarity &&
                    x.count<config.maxMoves-step && gold+Math.floor(x.card.price*rules.sellRatio)*x.count>=upgrade.price &&
                    upgrade.tags.some(t=>p.shop.rarityUnlocked(upgrade.rarity,p.progression.levels[t]-(x.card.tags.includes(t)?x.count:0))));
                candidates.sort((a,b)=>a.count-b.count);
                const victim=candidates[0];
                if (victim !== undefined) {
                    for (let n=0;n<victim.count;n++) if (!act('sell',undefined,victim.id)) return;
                    step+=victim.count-1;
                    if (!act('buy',rare[0].slot)) return;
                    step++;
                    continue;
                }
            }
            const legal=offers.filter(x=>!full || p.build[x.card.id]!==undefined);
            const focus=legal.filter(x=>x.card.rarity===3 || x.card.tags.includes(activeSchool) || (p.build[x.card.id]??0)>0);
            const shortlist=focus.length>0?focus:owned.length<2 || p.hp<=config.saveAboveHp ? legal:[];
            const budget=shortlist.some(x=>x.card.rarity>1)?gold:Math.max(0,gold-reserve);
            const buy=decide(p.strategy,{...view,gold:budget,offers:shortlist},'buy');
            if (buy?.kind==='buy' && act('buy',buy.slot)) continue;
            if (shortlist.length>0 && decide(p.strategy,view,'lock')) act('lock');
            else if (budget>=rules.reroll+100 && decide(p.strategy,{...view,gold:budget,offers:[]},'reroll') && act('reroll')) continue;
            return;
        }
    }

    private beginBattle(): void {
        const remaining = this.players.filter(p => p.hp > 0);
        this.duels = [];
        for (const p of remaining) {
            this.choose(p);
            if (this.round===schedule.craft && !p.custom) {
                const key=p.strategy==='aggressive'?'attack_magical':p.strategy==='hybrid'?'hurt_poison':'attack_shield';
                this.apply(p,{kind:'craft',key,rev:p.rev,seq:0});
            }
            if (p.bot || !p.connected) this.botTurn(p);
            this.choose(p);
        }
        if (this.round===schedule.craft) { this.prepare(); return; }
        this.enter('pairing');
        const pve = isPve(this.round);
        if (!pve && remaining.length%2===1) {
            const bye=remaining.splice(this.round%remaining.length,1)[0];
            bye.economy.settle(this.round,0);
        }
        while (remaining.length > 0) {
            const a = remaining.shift()!;
            let b: Seat | undefined;
            if (!pve && remaining.length > 0) {
                const next = remaining.findIndex(p => p.id !== a.previous && p.previous !== a.id);
                b = remaining.splice(next < 0 ? 0 : next, 1)[0];
                b.previous = a.id; a.previous = b.id;
            }
            this.duels.push({id:++this.serial,a:a.id,b:b?.id,done:false});
        }
        this.enter('battle');
    }

    public resolve(id: number, victor?: number): boolean {
        if (this.phase !== 'battle') return false;
        const duel = this.duels.find(d => d.id === id);
        if (!duel || duel.done || (victor !== undefined && victor !== duel.a && (duel.b === undefined ? victor !== -1 : victor !== duel.b))) return false;
        duel.victor = victor;
        duel.done = true;
        return true;
    }

    private settle(): void {
        for (const duel of this.duels) {
            this.history.push({round:this.round,a:duel.a,b:duel.b,victor:duel.victor});
            const seats = duel.b === undefined ? [duel.a] : [duel.a, duel.b];
            for (const id of seats) {
                const p = this.player(id)!;
                const won = duel.victor === id;
                if (won) p.wins++;
                else {
                    p.losses++;
                    p.hp = Math.max(0, p.hp - potentialLoss(this.round));
                }
                p.economy.settle(this.round,won ? rules.win : 0);
                if (p.hp === 0) {
                    p.build = {...p.build};
                    p.shop.eliminate();
                    p.rev++;
                }
            }
        }
        const living = this.players.filter(p => p.hp > 0);
        if (living.length <= 1) {
            this.winner = this.standings()[0].id;
            for (const p of living) {
                p.build = {...p.build};
                p.shop.eliminate();
            }
            this.enter('finished');
        } else this.prepare();
    }

    public advance(): boolean {
        switch (this.phase) {
            case 'selection':
                for (const p of this.players) if (p.hero === '') p.hero = heroes[this.random() % heroes.length].id;
                this.prepare(); return true;
            case 'prepare': this.beginBattle(); return true;
            case 'battle':
                if (this.duels.some(d => !d.done)) return false;
                this.enter('settlement'); this.settle(); return true;
            default: return false;
        }
    }
}