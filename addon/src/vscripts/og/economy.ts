export interface EconomyEntry {
    id: string;
    source: string;
    player: number;
    delta: number;
    reason: string;
    round: number;
}

export class Economy {
    private gold: number;
    private readonly seen: Record<string, boolean> = {};
    private readonly entries: EconomyEntry[] = [];

    public constructor(
        initial: number,
        private readonly roundIncome: number,
        private readonly interestRate: number,
        private readonly interestCap: number,
    ) {
        if (initial < 0 || roundIncome < 0 || interestRate < 0 || interestCap < 0) throw new Error('invalid economy configuration');
        this.gold = initial;
    }

    public balance(): number { return this.gold; }
    public preview(): number { return Math.floor(Math.min(this.gold, this.interestCap) * this.interestRate); }
    public logSize(): number { return this.entries.length; }
    public log(): EconomyEntry[] { return this.entries.slice(); }

    public credit(source: string, id: number, amount: number, round: number): boolean {
        return this.apply(source, id, amount, 'credit', round);
    }

    public spend(source: string, id: number, amount: number, round: number): boolean {
        if (amount < 0 || this.gold < amount) return false;
        return this.apply(source, id, -amount, 'spend', round);
    }

    public bankInterest(round: number): number {
        const interest = Math.min(this.gold, this.interestCap) * this.interestRate;
        const amount = Math.floor(interest);
        if (amount <= 0) return 0;
        return this.apply('bank_interest', round, amount, 'interest', round) ? amount : 0;
    }

    private apply(source: string, id: number, delta: number, reason: string, round: number): boolean {
        const key = source + ':' + id;
        if (this.seen[key] || this.gold + delta < 0) return false;
        this.seen[key] = true;
        this.gold += delta;
        this.entries.push({id:key,source,player:0,delta,reason,round});
        return true;
    }
}
