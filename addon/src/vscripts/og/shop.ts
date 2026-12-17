import { Card, cards, rules, School } from './catalog';
import { Pool } from './card_pool';

import { shopWeights } from './catalog';
export { shopWeights };
const MOD = 2147483647;

export class Shop {
    public locked = false;
    public readonly offers: string[] = [];
    public readonly owned: Record<string, number> = {};
    private readonly owner: string;
    private eliminated = false;
    private seed: number;

    public constructor(private readonly pool: Pool, seatId: number, seed: number, private readonly active: School[]) {
        this.owner = 'seat:' + seatId;
        this.seed = Math.floor(Math.abs(seed + seatId * 104729)) % (MOD - 1) + 1;
        for (let i = 0; i < rules.slots; i++) this.offers.push('');
    }

    public rarityUnlocked(rarity: number, level: number): boolean {
        return rarity === 1 || (rarity === 2 && level >= rules.thresholds[1]) ||
            (rarity === 3 && level >= rules.thresholds[2]);
    }

    public roll(levels: Record<School, number>, round: number, affinity?: School): void {
        if (this.locked || this.eliminated) return;
        this.releaseOffers();
        let weights = shopWeights.stages[0].rarity;
        for (const stage of shopWeights.stages) if (round >= stage.round) weights = stage.rarity;
        const groups: Card[][] = [[], [], []];
        const chances: number[][] = [[], [], []];
        for (const c of cards) {
            const free = this.pool.free(c.id);
            if (!c.availability.shop || free === 0 || (this.owned[c.id] ?? 0) >= c.maxLevel ||
                !c.tags.every(tag => this.active.includes(tag)) ||
                !c.tags.some(tag => this.rarityUnlocked(c.rarity, levels[tag] ?? 0))) continue;
            groups[c.rarity - 1].push(c);
            chances[c.rarity - 1].push(c.weight * free * (this.owned[c.id] !== undefined ? 6 : 1) * (affinity !== undefined && c.tags.includes(affinity) ? shopWeights.affinity : 1));
        }
        for (let i = 0; i < this.offers.length; i++) {
            const group = this.pick(groups.map((g,j) => g.length > 0 ? weights[j] : 0));
            if (group < 0) break;
            const index = this.pick(chances[group]);
            const id = groups[group].splice(index, 1)[0].id;
            chances[group].splice(index, 1);
            if (this.pool.reserve(id, this.owner)) this.offers[i] = id;
        }
    }

    private pick(weights: number[]): number {
        let total = 0;
        for (const weight of weights) total += weight;
        if (total <= 0) return -1;
        this.seed = (this.seed * 48271) % MOD;
        let draw = this.seed / MOD * total;
        for (let i = 0; i < weights.length; i++) {
            draw -= weights[i];
            if (draw < 0) return i;
        }
        return -1;
    }

    public buy(slot: number): boolean {
        if (!Number.isInteger(slot) || slot < 1 || slot > this.offers.length) return false;
        const id = this.offers[slot - 1];
        if (id === '' || !this.pool.acquire(id, this.owner)) return false;
        this.offers[slot - 1] = '';
        this.owned[id] = (this.owned[id] ?? 0) + 1;
        return true;
    }

    public sell(id: string): boolean {
        if ((this.owned[id] ?? 0) <= 0 || !this.pool.returnOwned(id)) return false;
        if (this.owned[id] === 1) delete this.owned[id];
        else this.owned[id]--;
        return true;
    }

    public lock(): boolean {
        if (this.locked || this.eliminated) return false;
        this.locked = true;
        return true;
    }

    public unlock(): boolean {
        if (!this.locked) return false;
        this.locked = false;
        return true;
    }

    public eliminate(): void {
        if (this.eliminated) return;
        this.eliminated = true;
        this.locked = false;
        this.releaseOffers();
        for (const id of Object.keys(this.owned)) {
            while ((this.owned[id] ?? 0) > 0) {
                if (!this.sell(id)) throw new Error('Pool ownership mismatch: ' + id);
            }
        }
    }

    private releaseOffers(): void {
        for (let i = 0; i < this.offers.length; i++) {
            const id = this.offers[i];
            if (id !== '') this.pool.release(id, this.owner);
            this.offers[i] = '';
        }
    }
}