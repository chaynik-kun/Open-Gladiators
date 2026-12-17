export interface EconomyEntry {
    id: string;
    source: string;
    player: number;
    delta: number;
    cardId?: string;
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
        private readonly player = 0,
    ) {
        if (![initial,roundIncome,interestCap].every(n=>Number.isInteger(n)) || !Number.isFinite(interestRate) || initial < 0 || roundIncome < 0 || interestRate < 0 || interestCap < 0) throw new Error('invalid economy configuration');
        this.gold = initial;
    }

    public balance(): number { return this.gold; }
    extraRate=0;
    extraIncome=0;
    public preview(): number { return Math.floor(Math.min(this.gold, this.interestCap) * (this.interestRate+this.extraRate)); }
    public logSize(): number { return this.entries.length; }
    public log(): EconomyEntry[] { return this.entries.slice(); }

    public credit(source: string, id: number, amount: number, round: number): boolean {
        return amount >= 0 && this.apply(source, id, amount, 'credit', round);
    }

    public spend(source: string, id: number, amount: number, round: number): boolean {
        if (amount < 0 || this.gold < amount) return false;
        return this.apply(source, id, -amount, 'spend', round);
    }

    public bankInterest(round: number): number {
        const amount = this.preview();
        if (amount <= 0) return 0;
        return this.apply('bank_interest', round, amount, 'interest', round) ? amount : 0;
    }

    settle(round: number, bonus: number): void {
        if (this.seen['round_income:'+round]) return;
        this.bankInterest(round);
        this.credit('round_income',round,this.roundIncome+this.extraIncome,round);
        if (bonus > 0) this.credit('battle_win',round,bonus,round);
    }

    trade(source: string, revision: number, delta: number, round: number, transfer: () => boolean, cardId?: string): boolean {
        if (!Number.isInteger(delta) || this.gold + delta < 0 || this.seen[source+':'+revision]) return false;
        if (!transfer()) return false;
        return this.apply(source,revision,delta,delta < 0 ? 'spend' : 'credit',round,cardId);
    }

    private apply(source: string, id: number, delta: number, reason: string, round: number, cardId?: string): boolean {
        const key = source + ':' + id;
        if (!Number.isInteger(delta) || this.seen[key] || this.gold + delta < 0) return false;
        this.seen[key] = true;
        this.gold += delta;
        this.entries.push({id:this.player+':'+key,source,player:this.player,delta,reason,round,cardId});
        return true;
    }
}