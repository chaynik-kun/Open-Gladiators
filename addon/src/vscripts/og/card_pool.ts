import { cards } from './catalog';

type Counts = Record<string, number>;

export class Pool {
    private readonly total: Counts = {};
    private readonly freeCounts: Counts = {};
    private readonly reservedCounts: Counts = {};
    private readonly ownedCounts: Counts = {};
    private readonly reservations: Record<string, string> = {};

    public static new(defaultCopies?: number): Pool {
        return new Pool(defaultCopies);
    }

    public constructor(defaultCopies?: number) {
        if (defaultCopies !== undefined && (!Number.isInteger(defaultCopies) || defaultCopies < 0)) throw new Error('defaultCopies must be non-negative');
        for (const card of cards) {
            this.total[card.id] = defaultCopies ?? card.copies;
            this.freeCounts[card.id] = defaultCopies ?? card.copies;
            this.reservedCounts[card.id] = 0;
            this.ownedCounts[card.id] = 0;
        }
    }

    public free(id: string): number { return this.freeCounts[id] ?? 0; }
    public reserved(id: string): number { return this.reservedCounts[id] ?? 0; }
    public owned(id: string): number { return this.ownedCounts[id] ?? 0; }

    public reserve(id: string, owner: string): boolean {
        if (!this.known(id) || this.reservations[this.key(id, owner)] !== undefined || this.free(id) <= 0) return false;
        this.reservations[this.key(id, owner)] = id;
        this.freeCounts[id] = this.free(id) - 1;
        this.reservedCounts[id] = this.reserved(id) + 1;
        return true;
    }

    public acquire(id: string, owner: string): boolean {
        const key = this.key(id, owner);
        if (this.reservations[key] === undefined) return false;
        delete this.reservations[key];
        this.reservedCounts[id] = this.reserved(id) - 1;
        this.ownedCounts[id] = this.owned(id) + 1;
        return true;
    }

    public release(id: string, owner: string): boolean {
        const key = this.key(id, owner);
        if (this.reservations[key] === undefined) return false;
        delete this.reservations[key];
        this.reservedCounts[id] = this.reserved(id) - 1;
        this.freeCounts[id] = this.free(id) + 1;
        return true;
    }

    public returnOwned(id: string): boolean {
        if (!this.known(id) || this.owned(id) <= 0) return false;
        this.ownedCounts[id] = this.owned(id) - 1;
        this.freeCounts[id] = this.free(id) + 1;
        return true;
    }

    public invariant(): boolean {
        for (const card of cards) {
            const id = card.id;
            if (this.total[id] !== this.free(id) + this.reserved(id) + this.owned(id)) return false;
            if (this.free(id) < 0 || this.reserved(id) < 0 || this.owned(id) < 0) return false;
        }
        return true;
    }

    private known(id: string): boolean { return this.total[id] !== undefined; }
    private key(id: string, owner: string): string { return owner + '\u0000' + id; }
}