import { card, cards, hero, heroes, rules, School, schools } from './catalog';
import { Pool } from './card_pool';
import { Economy } from './economy';
import { Progression, ProgressionState } from './progression';
import { Shop } from './shop';

export type Phase = 'lobby' | 'selection' | 'prepare' | 'battle' | 'finished';
export interface Request { kind: string; seq: number; key?: string; slot?: number; rev?: number }
export interface Seat {
    readonly id: number;
    readonly bot: boolean;
    connected: boolean;
    hero: string;
    hp: number;
    gold: number;
    wins: number;
    losses: number;
    rev: number;
    seq: number;
    shopSeed: number;
    previous?: number;
    altar?: School;
    offers: string[];
    build: Record<string, number | undefined>;
    shop: Shop;
    economy: Economy;
    progression: ProgressionState & { levels: Record<string, number>; state?: ProgressionState };
}
export interface Duel { readonly id: number; readonly a: number; readonly b?: number; done: boolean; victor?: number }
export interface Result { readonly round: number; readonly a: number; readonly b?: number; readonly victor?: number }

const MAX_ROUND = 24;
const MAX_BUILD = 6;
const MOD = 2147483647;
function roll(seed: number): number { return (seed * 48271) % MOD; }
function position(n: number, max: number): boolean { return n >= 0 && n < max && Math.floor(n) === n; }

export class Match {
    public phase: Phase = 'lobby';
    public round = 0;
    public winner?: number;
    public duels: Duel[] = [];
    public history: Result[] = [];
    public readonly active: School[];
    private readonly players: Seat[] = [];
    private serial = 0;
    private readonly pool = new Pool();
    private readonly progression = new Progression();
    private seed: number;

    constructor(seed: number, private readonly size: number) {
        if (!position(size, 9) || size < 2) throw new Error('size must be 2..8');
        this.seed = Math.floor(Math.abs(seed)) % (MOD - 1) + 1;
        this.active = schools.slice(0, rules.activeCount);
    }

    public seats(): Seat[] { return this.players.slice(); }
    public player(id: number): Seat | undefined { return this.players.find(p => p.id === id); }
    private random(): number { this.seed = roll(this.seed); return this.seed; }
    private insert(id: number, bot: boolean): void {
        const levels = {ember:0,tide:0,storm:0,stone:0};
        const shop = new Shop(this.pool,id,this.seed,this.active);
        const economy = new Economy(rules.start,rules.income,rules.rate,rules.cap);
        this.players.push({id,bot,connected:!bot,hero:'',hp:40,gold:rules.start,wins:0,losses:0,rev:0,seq:0,shopSeed:this.random(),offers:shop.offers,build:{},shop,economy,progression:{...this.progression.calculate(levels),levels,state:this.progression.calculate(levels)}});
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
        this.phase = 'selection'; return true;
    }

    private shop(p: Seat): void {
        p.shop.roll(p.progression.levels, this.round, p.altar);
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
        if (r.kind === 'reroll' && r.rev === p.rev && p.economy.balance() >= rules.reroll) {
            if (!p.economy.spend('reroll', r.seq, rules.reroll, this.round)) return false;
            p.gold = p.economy.balance();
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
            if (!p.economy.spend('card_buy', r.seq, c.price, this.round) || !p.shop.buy(r.slot)) return false;
            p.gold = p.economy.balance(); p.build[c.id] = count + 1; this.recalculate(p); p.rev++;
            return true;
        }
        if (r.kind === 'sell' && r.key && r.rev === p.rev) {
            const c = card(r.key), count = c && p.build[c.id];
            if (!c || !count || !p.shop.sell(c.id) || !p.economy.credit('card_sell', r.seq, Math.floor(c.price * rules.sellRatio), this.round)) return false;
            p.gold = p.economy.balance(); if (count === 1) delete p.build[c.id]; else p.build[c.id] = count - 1; this.recalculate(p); p.rev++; return true;
        }
        if (r.kind === 'altar' && p.altar === undefined) {
            const school = schools.find(s => s === r.key);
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
        p.progression = {...this.progression.calculate(levels),levels,state:this.progression.calculate(levels)};
    }

    private prepare(): void {
        this.round++;
        this.phase = 'prepare';
        for (const p of this.players) if (p.hp > 0) {
            p.altar = undefined;
            this.shop(p);
        }
    }

    private botTurn(p: Seat): void {
        const policy = p.id % 3;
        const school = hero(p.hero)?.school;
        this.apply(p, {kind:'altar',seq:0,key:school});
        for (let move=0; move<5; move++) {
            let best = -1;
            let score = -1;
            p.offers.forEach((id, i) => {
                const c = card(id);
                if (!c || c.price > p.gold || (p.build[id] ?? 0) >= 3 || (!p.build[id] && Object.keys(p.build).length >= MAX_BUILD)) return;
                const rating = policy === 0 ? 8-c.price : c.rarity + (c.school === school ? policy*3 : 0) + (p.build[id] ?? 0)*policy*2;
                if (rating > score) { best = i; score = rating; }
            });
            if (best >= 0) this.apply(p,{kind:'buy',seq:0,slot:best+1,rev:p.rev});
            else if (policy !== 0 && move < 2 && p.gold >= 5) this.apply(p,{kind:'reroll',seq:0,rev:p.rev});
            else break;
        }
    }

    private beginBattle(): void {
        const remaining = this.players.filter(p => p.hp > 0);
        this.duels = [];
        for (const p of remaining) if (p.bot || !p.connected) this.botTurn(p);
        this.phase = 'battle';
        const pve = this.round === 1 || this.round % 5 === 0;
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
                    p.hp = Math.max(0, p.hp - (duel.b === undefined ? 3 : 6 + Math.floor(this.round/3)));
                }
                p.economy.credit(won ? 'battle_win' : 'round_income', this.round * 100 + p.id, won ? rules.win : rules.income, this.round);
                p.gold = p.economy.balance();
            }
        }
        for (const p of this.players) {
            p.economy.bankInterest(this.round);
            p.gold = p.economy.balance();
        }
        const living = this.players.filter(p => p.hp > 0);
        if (living.length <= 1 || this.round >= MAX_ROUND) {
            const order = (living.length === 0 ? this.players.slice() : living).sort((a,b) => a.hp !== b.hp ? b.hp-a.hp : a.wins !== b.wins ? b.wins-a.wins : a.id-b.id);
            this.winner = order[0].id;
            this.phase = 'finished';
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
                this.settle(); return true;
            default: return false;
        }
    }
}
