export type EventName =
    | 'ON_BATTLE_START' | 'ON_BATTLE_END' | 'ON_ATTACK_START' | 'ON_ATTACK' | 'ON_ATTACK_LANDED'
    | 'ON_ATTACK_MISS' | 'ON_DODGE' | 'ON_CRITICAL' | 'ON_DAMAGE_DEALT' | 'ON_DAMAGE_TAKEN'
    | 'ON_PHYSICAL_DAMAGE' | 'ON_MAGICAL_DAMAGE' | 'ON_PURE_DAMAGE' | 'ON_HP_LOSS' | 'ON_DAMAGE_PREVENTED'
    | 'ON_SAVE_COMMIT' | 'ON_BLOCK' | 'ON_HEAL' | 'ON_SHIELD_GAIN' | 'ON_SHIELD_ABSORB' | 'ON_SHIELD_BREAK' | 'ON_SHIELD_EXPIRE'
    | 'ON_SHIELD_REMOVE' | 'ON_ABILITY_CAST' | 'ON_MANA_GAIN' | 'ON_LOW_HEALTH' | 'ON_LETHAL_DAMAGE'
    | 'ON_DEATH' | 'ON_REVIVE' | 'ON_KILL' | 'ON_FREEZE' | 'ON_RAGE' | 'ON_RUNE_TIMER';

export interface EventData {
    readonly actor: number;
    readonly target: number;
    readonly source: string;
    readonly amount?: number;
    readonly [key: string]: unknown;
}

export interface Lineage {
    readonly chainId: string;
    readonly parentId?: string;
    readonly depth: number;
}

export interface CombatEvent extends Lineage {
    readonly id: string;
    readonly name: EventName;
    readonly data: EventData;
}

type Handler = (event: CombatEvent) => void;
interface Listener { id: number; priority: number; fn: Handler; maxPerChain: number }
interface Budget { nodes: number; calls: Record<number, number>; reported: Record<string, boolean> }

const MAX_NODES = 128;
const MAX_DEPTH = 16;

export class EventBus {
    readonly diagnostics: string[] = [];
    private budgets: Record<string, Budget> = {};
    private listeners: Partial<Record<EventName, Listener[]>> = {};
    private names: Record<number, EventName> = {};
    private nextListener = 0;

    private nextChain = 0;
    private nextEvent = 0;
    private active?: Lineage;
    private queue: CombatEvent[] = [];

    constructor(readonly duel: number, readonly round: number) {}

    on(name: EventName, fn: Handler, priority = 0, maxPerChain = MAX_NODES): number {
        const id = ++this.nextListener;
        this.names[id] = name;
        const list = (this.listeners[name] ?? []).slice();
        list.push({ id, fn, priority, maxPerChain });
        list.sort((a, b) => a.priority === b.priority ? a.id - b.id : b.priority - a.priority);
        this.listeners[name] = list;
        return id;
    }

    off(id: number): void {
        const name = this.names[id];
        if (name === undefined) return;
        delete this.names[id];
        this.listeners[name] = this.listeners[name]?.filter(listener => listener.id !== id);
    }

    clear(): void {
        this.listeners = {};
        this.names = {};
        this.budgets = {};
        this.queue = [];
    }

    busy(): boolean { return this.active !== undefined; }

    lineage(): Lineage {
        return this.active ?? { chainId: `${this.duel}:${this.round}:${++this.nextChain}`, depth: 0 };
    }

    batch(fn: () => void, lineage?: Lineage): void {
        if (this.active) {
            fn();
            return;
        }
        this.active = lineage ?? this.lineage();
        try {
            fn();
            this.drain();
        } catch (failure) {
            this.resetDispatch();
            throw failure;
        }
        this.resetDispatch();
    }

    private resetDispatch(): void {
        this.queue = [];
        this.active = undefined;
    }

    private drain(): void {
        for (let i = 0; i < this.queue.length; i++) {
            const event = this.queue[i];
            this.active = { chainId: event.chainId, parentId: event.id, depth: event.depth + 1 };
            for (const listener of this.listeners[event.name] ?? []) {
                if (this.names[listener.id] === undefined) continue;
                const budget = this.budget(event);
                const count = budget.calls[listener.id] ?? 0;
                if (count >= listener.maxPerChain) {
                    this.report(`repeat:${listener.id}`, event);
                    continue;
                }
                budget.calls[listener.id] = count + 1;
                listener.fn(event);
            }
        }
    }

    private budget(line: Lineage): Budget {
        return this.budgets[line.chainId] ??= { nodes: 0, calls: {}, reported: {} };
    }

    private report(reason: string, line: Lineage): void {
        const budget = this.budget(line);
        if (budget.reported[reason]) return;
        budget.reported[reason] = true;
        if (this.diagnostics.length >= 32) this.diagnostics.shift();
        const message = `[combat] ${reason} ${line.chainId} ${line.parentId ?? '-'} depth=${line.depth}`;
        this.diagnostics.push(message);
        print(message);
    }

    emit(name: EventName, data: EventData): void {
        const line = this.lineage();
        if (line.depth > MAX_DEPTH) {
            this.report('depth', line);
            return;
        }
        const budget = this.budget(line);
        if (budget.nodes >= MAX_NODES) {
            this.report('nodes', line);
            return;
        }
        budget.nodes++;
        const id = `${line.chainId}:e${++this.nextEvent}`;
        const { chainId, parentId, depth } = line;
        this.queue.push({ chainId, parentId, depth, name, data: { ...data }, id });
        if (!this.active) this.batch(() => {}, line);
    }
}
