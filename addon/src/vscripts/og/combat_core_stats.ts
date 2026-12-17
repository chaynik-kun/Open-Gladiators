import type { DamageContext } from './combat_core';

function counters() {
    return {
        blockedHealing: 0, saves: 0, revives: 0, savedDamage: 0, attempts: 0, procs: 0, requested: 0, adjusted: 0, healed: 0, received: 0, blocked: 0, overheal: 0,
        attacks: 0, hits: 0, misses: 0, dodges: 0, casts: 0, mana: 0,
        absorbed: 0, prevented: 0, overkill: 0, damage: 0, physical: 0, magical: 0, pure: 0, loss: 0, taken: 0, crits: 0,
        attack: 0, ability: 0, item: 0, proc: 0, summon: 0, illusion: 0, reflected: 0, periodic: 0, lossTaken: 0,
    };
}

type Totals = ReturnType<typeof counters>;
interface Ledger { total: Totals; sources: Record<string, Totals> }

export class CombatStatistics {
    duration = 0;
    readonly actors: Record<number, Ledger> = {};
    constructor(readonly duel: number, readonly round: number) {}

    record(x: DamageContext) {
        if (!x.rules.stats) return;
        const actor = x.owner ?? x.attacker;
        this.count(actor, x.source, 'overkill', x.overkill);
        this.count(x.target, x.source, 'prevented', x.prevented);
        this.count(actor, x.source, x.kind, x.actual);
        if (x.kind === 'loss') {
            this.count(x.target, x.source, 'lossTaken', x.actual);
            return;
        }
        if (x.critical) this.count(actor, x.source, 'crits', 1);
        this.count(actor, x.source, 'damage', x.actual);
        this.count(actor, x.source, x.category, x.actual);
        this.count(x.target, x.source, 'taken', x.actual);
        for (const tag of ['summon', 'illusion', 'periodic', 'reflected'] as const) {
            if (x.tags.includes(tag)) this.count(actor, x.source, tag, x.actual);
        }
    }

    count(actor: number, source: string, field: keyof Totals, amount: number) {
        const row = this.actors[actor] ??= { total: counters(), sources: {} };
        const detail = row.sources[source] ??= counters();
        row.total[field] += amount;
        detail[field] += amount;
    }
}

export class MatchStats {
    readonly players: Record<number, Ledger> = {};
    readonly duels: Record<string, Record<number, Ledger>> = {};

    archive(stats: CombatStatistics, seat: number, entity: number): void {
        const key = `${stats.round}:${stats.duel}`;
        const duel = this.duels[key] ??= {};
        if (duel[seat] !== undefined) return;
        const player = this.players[seat] ??= {total:counters(), sources:{}} as Ledger;
        const row: Ledger = {total:counters(), sources:{}};
        const ledger = stats.actors[entity];
        if (ledger !== undefined) {
            row.total = {...ledger.total};
            for (const field of Object.keys(row.total) as (keyof Totals)[]) player.total[field] += row.total[field];
            for (const id of Object.keys(ledger.sources)) {
                const source = row.sources[id] = {...ledger.sources[id]};
                const total = player.sources[id] ??= counters();
                for (const field of Object.keys(source) as (keyof Totals)[]) total[field] += source[field];
            }
        }
        duel[seat] = row;
    }
}
