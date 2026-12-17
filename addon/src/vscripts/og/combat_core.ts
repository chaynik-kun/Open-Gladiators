import { defaults, resolve, Rules } from './combat_core_rules';
import { EventBus } from './combat_events';
import { CombatStatistics } from './combat_core_stats';

export type Kind = 'physical' | 'magical' | 'pure' | 'loss';
export interface Hit {
    attacker: number;
    target: number;
    source: string;
    category: 'attack' | 'ability' | 'item' | 'proc';
    kind: Kind;
    raw: number;
    tags?: string[];
    allowCrit?: boolean;
    nativeCrit?: boolean;
    forcedCrit?: boolean;
    baseChance?: number;
    baseMultiplier?: number;
    owner?: number;
    ability?: string;
    item?: string;
}

export interface DamageContext extends Hit {
    id: string;
    duel: number;
    round: number;
    chainId: string;
    parentId?: string;
    depth: number;
    resisted: number;
    tags: string[];
    rules: Rules;
    reflected: boolean;
    periodic: boolean;
    critical: boolean;
    multiplier: number;
    modified: number;
    remaining: number;
    saveSource?: string;
    reviveHp?: number;
    prevented: number;
    overkill: number;
    absorbed: number;
    actual: number;
    hpBefore: number;
    hpAfter?: number;
}

interface Effect {
    actor: number; stat: string; source: string; flat: number; percent: number; expires?: number; factor: number; owner?: number; key?: string;
}

export class Core {
    readonly rules = defaults();
    now = 0;
    private effects: Effect[] = [];
    private started?: number;
    readonly bus: EventBus;
    readonly stats: CombatStatistics;
    private serial = 0;
    private open: Record<string, DamageContext> = {};

    constructor(readonly duel: number, readonly round: number, private seed: number) {
        this.bus = new EventBus(duel, round);
        this.stats = new CombatStatistics(duel, round);
    }

    prepare(hit: Hit, resisted: number, hpBefore: number): DamageContext {
        const id = `${this.duel}:${this.round}:hit:${++this.serial}`;
        const semantics = resolve(hit, this.rules);
        const amp = this.value(hit.attacker, 'damageAmp', 0) + this.value(hit.attacker, hit.kind + 'Amp', 0);
        const reduction = this.value(hit.target, 'damageReduction', 0) + this.value(hit.target, hit.kind + 'Reduction', 0)
            + (semantics.periodic ? this.value(hit.target,'periodicReduction',0) : 0);
        const critical = (hit.nativeCrit === true && hit.kind !== 'loss') || (semantics.rules.crit && this.rollCrit(hit));
        const multiplier = critical && !hit.nativeCrit
            ? Math.max(1, this.value(hit.attacker, 'critMultiplier', hit.baseMultiplier ?? 2)) : 1;
        const modified = Math.max(0, resisted) * multiplier * (hit.kind === 'loss' ? 1 : Math.max(0, 1 + amp) * Math.max(0, 1 - (semantics.rules.defense ? reduction : 0)));
        const x: DamageContext = {
            ...hit, ...semantics, ...this.bus.lineage(), id, duel: this.duel, round: this.round,
            ability: hit.ability ?? (hit.category === 'ability' ? hit.source : undefined),
            item: hit.item ?? (hit.category === 'item' ? hit.source : undefined),
            resisted, critical, multiplier, modified, remaining: modified, hpBefore, prevented: 0, overkill: 0, absorbed: 0, actual: 0,
        };
        if (this.ended) {
            x.remaining = 0;
            return x;
        }
        this.open[id] = x;
        this.bus.batch(() => {
            const beforeDefense = Math.max(0,resisted) * multiplier * Math.max(0,1 + amp);
            if (x.rules.defense && beforeDefense > modified) {
                this.bus.emit('ON_BLOCK',{actor:hit.target,target:hit.target,source:hit.source,context:x,amount:beforeDefense-modified});
            }
            if (x.rules.shield) this.absorb(x);
            if (hpBefore > 0 && x.remaining >= hpBefore) this.lethal(x);
            x.overkill = Math.max(0, x.remaining - hpBefore);
        }, x);
        return x;
    }

    commit(x: DamageContext, actual: number, hpAfter: number, maxHp: number): void {
        if (this.open[x.id] !== x) return;
        delete this.open[x.id];
        x.hpAfter = hpAfter;
        x.actual = Math.max(0, Math.min(actual, x.hpBefore));
        this.stats.record(x);
        if (this.state(x.target) === 'resolving' && hpAfter > 0) this.states[x.target] = 'alive';
        this.bus.batch(() => {
            const data = { actor: x.attacker, target: x.target, source: x.source, context: x, amount: x.actual };
            if (x.saveSource) this.bus.emit('ON_SAVE_COMMIT',{...data,source:x.saveSource});
            if (x.critical) this.bus.emit('ON_CRITICAL', data);
            if (x.actual <= 0) return;
            if (x.kind === 'loss') this.bus.emit('ON_HP_LOSS', data);
            else {
                if (x.rules.proc) this.bus.emit('ON_DAMAGE_DEALT', data);
                this.bus.emit('ON_DAMAGE_TAKEN', data);
                this.bus.emit(x.kind === 'physical' ? 'ON_PHYSICAL_DAMAGE' : x.kind === 'magical' ? 'ON_MAGICAL_DAMAGE' : 'ON_PURE_DAMAGE', data);
            }
            if (x.rules.leech && this.leech) {
                const rate = this.value(x.attacker, x.category === 'attack' ? 'lifesteal' : 'spellLifesteal', 0);
                if (rate > 0) this.leech(x.attacker, x.actual * rate, x.source);
            }
            if (hpAfter <= 0 && x.hpBefore > 0 && x.attacker !== x.target) {
                this.bus.emit('ON_KILL',{...data,actor:x.owner ?? x.attacker});
            }
            const threshold = maxHp * 0.25;
            if (x.reviveHp === undefined && x.hpBefore > threshold && hpAfter > 0 && hpAfter <= threshold) this.bus.emit('ON_LOW_HEALTH', data);
        }, x);
    }

    leech?: (actor: number, amount: number, source: string) => void;
    private ended = false;

    healing(actor: number, target: number, source: string, requested: number): number {
        if (this.ended) return 0;
        return this.amplified(actor, requested) * Math.max(0, 1 - this.value(target, 'healReduction', 0));
    }

    private amplified(actor: number, requested: number): number {
        return Math.max(0, requested) * Math.max(0, 1 + this.value(actor, 'healAmp', 0));
    }

    healed(actor: number, target: number, source: string, requested: number, adjusted: number, actual: number): void {
        if (this.ended) return;
        const amount = Math.max(0, actual);
        const blocked = Math.max(0, this.amplified(actor, requested) - adjusted);
        if (blocked > 0) {
            const counters = this.effects.filter(e => e.actor === target && e.stat === 'healReduction' && e.flat > 0);
            let weight = 0;
            for (const e of counters) weight += e.flat;
            for (const e of counters) {
                if (e.owner !== undefined) this.stats.count(e.owner,e.source,'blockedHealing',blocked * (e.flat / weight));
            }
        }
        const overheal = Math.max(0, adjusted - amount);
        this.stats.count(actor, source, 'requested', requested);
        this.stats.count(actor, source, 'adjusted', adjusted);
        this.stats.count(actor, source, 'healed', amount);
        this.stats.count(actor, source, 'blocked', blocked);
        this.stats.count(actor, source, 'overheal', overheal);
        this.stats.count(target, source, 'received', amount);
        if (amount > 0) this.bus.emit('ON_HEAL', { actor, target, source, requested, adjusted, amount, blocked, overheal });
    }

    attack(actor: number, target: number, stage: 'start' | 'attack' | 'landed' | 'miss' | 'dodge'): void {
        if (this.ended) return;
        const source = 'attack';
        if (stage === 'dodge') this.stats.count(target, source, 'dodges', 1);
        else if (stage !== 'attack') this.stats.count(actor, source, stage === 'start' ? 'attacks' : stage === 'miss' ? 'misses' : 'hits', 1);
        const events = { start: 'ON_ATTACK_START', attack: 'ON_ATTACK', landed: 'ON_ATTACK_LANDED', miss: 'ON_ATTACK_MISS', dodge: 'ON_DODGE' } as const;
        this.bus.emit(events[stage], { actor, target, source });
    }

    cast(actor: number, source: string): void {
        if (this.ended) return;
        this.stats.count(actor, source, 'casts', 1);
        this.bus.emit('ON_ABILITY_CAST', { actor, target: actor, source });
    }

    mana(actor: number, amount: number, source = 'mana'): void {
        if (this.ended || amount <= 0) return;
        this.stats.count(actor, source, 'mana', amount);
        this.bus.emit('ON_MANA_GAIN', { actor, target: actor, source, amount });
    }

    private states: Record<number, string> = {};
    private waits: Record<number, number> = {};
    private saves: { order: number; priority: number; check: (x: DamageContext) => number | undefined }[] = [];

    protect(priority: number, check: (x: DamageContext) => number | undefined): void {
        if (this.ended) return;
        this.saves.push({ priority, check, order: this.saves.length });
        this.saves.sort((a, b) => a.priority === b.priority ? a.order - b.order : b.priority - a.priority);
    }

    private lethal(x: DamageContext): void {
        const target = x.target;
        const data = { actor: x.attacker, target, source: x.source, context: x, amount: x.remaining };
        this.states[target] = 'lethal';
        this.bus.emit('ON_LETHAL_DAMAGE', data);
        for (const save of this.saves) {
            const floor = save.check(x);
            if (floor === undefined || floor <= 0) continue;
            const allowed = Math.max(0, x.hpBefore - floor);
            x.prevented = x.remaining - allowed;
            x.remaining = allowed;
            this.states[target] = 'prevented';
            this.bus.emit('ON_DAMAGE_PREVENTED', { ...data, amount: x.prevented });
            return;
        }
        this.states[target] = 'resolving';
    }

    state(actor: number): string { return this.states[actor] ?? 'alive'; }

    private deferred: Record<number, boolean> = {};
    private notified: Record<number, boolean> = {};
    hold(actor: number, state: 'continuing' | 'resurrecting', expires: number): void {
        if (this.ended || expires <= this.now) return;
        this.states[actor] = state;
        this.waits[actor] = expires;
    }

    pending(actor: number): boolean {
        if (this.ended) return false;
        if (this.bus.busy() || this.waits[actor] !== undefined) return true;
        for (const id of Object.keys(this.open)) if (this.open[id].target === actor) return true;
        return false;
    }

    death(actor: number): void {
        if (this.ended || this.state(actor) === 'dead') return;
        if (this.waits[actor] !== undefined) {
            this.deferred[actor] = true;
            return;
        }
        this.states[actor] = 'dead';
        delete this.deferred[actor];
        if (this.notified[actor]) return;
        this.notified[actor] = true;
        this.bus.emit('ON_DEATH', { actor, target: actor, source: 'death' });
    }

    revive(actor: number): void {
        if (this.ended || this.state(actor) === 'alive') return;
        delete this.waits[actor];
        delete this.deferred[actor];
        delete this.notified[actor];
        this.states[actor] = 'alive';
        this.bus.emit('ON_REVIVE', { actor, target: actor, source: 'revive' });
    }

    finish(): void {
        if (this.ended) return;
        this.ended = true;
        this.bus.emit('ON_BATTLE_END', { actor: 0, target: 0, source: 'duel' });
        this.bus.clear();
        this.effects = [];
        this.shields = [];
        this.open = {};
        this.waits = {};
        this.states = {};
        this.saves = [];
        this.leech = undefined;
    }

    private shields: { target: number; source: string; amount: number; expires: number; priority: number; kinds?: Kind[]; order: number }[] = [];
    private sequence = 0;

    gain(target: number, source: string, amount: number, expires: number, priority?: number, kinds?: Kind[]): void {
        if (this.ended || amount <= 0 || expires <= this.now) return;
        amount = this.value(target,'shieldPower',amount);
        if (amount <= 0) return;
        const old = this.shields.find(s => s.target === target && s.source === source);
        if (old) {
            old.amount += amount;
            old.expires = Math.max(old.expires, expires);
            old.priority = priority ?? old.priority;
            old.kinds = kinds ?? old.kinds;
        } else {
            this.shields.push({ target, source, amount, expires, priority: priority ?? 0, kinds, order: ++this.sequence });
        }
        this.shields.sort((a, b) => b.priority === a.priority ? a.order - b.order : b.priority - a.priority);
        this.bus.emit('ON_SHIELD_GAIN', { actor: target, target, source, amount });
    }

    shieldTotal(target: number): number {
        let amount = 0;
        for (const s of this.shields) if (s.target === target && s.expires > this.now) amount += s.amount;
        return amount;
    }

    purgeShields(target: number): void {
        for (const shield of this.shields) if (shield.target === target) this.removeShield(target,shield.source);
    }

    removeShield(target: number, source: string): void {
        const old = this.shields.find(s => s.target === target && s.source === source);
        if (!old) return;
        this.shields = this.shields.filter(s => s !== old);
        this.bus.emit('ON_SHIELD_REMOVE', { actor: target, target, source, amount: old.amount });
    }

    private absorb(x: DamageContext): void {
        for (const s of this.shields) {
            if (x.remaining <= 0) break;
            if (s.target !== x.target || (s.kinds && !s.kinds.includes(x.kind))) continue;
            const amount = Math.min(s.amount, x.remaining);
            s.amount -= amount;
            x.remaining -= amount;
            x.absorbed += amount;
            if (x.rules.stats) this.stats.count(s.target, s.source, 'absorbed', amount);
            const data = { actor: s.target, target: s.target, source: s.source, amount, context: x };
            this.bus.emit('ON_SHIELD_ABSORB', data);
            if (s.amount === 0) this.bus.emit('ON_SHIELD_BREAK', data);
        }
        this.shields = this.shields.filter(s => s.amount > 0);
    }

    tick(now: number): void {
        if (this.ended) return;
        const first = this.started === undefined;
        this.started ??= now;
        this.now = Math.max(this.started, this.started + this.stats.duration, now);
        this.stats.duration = this.now - this.started;
        if (first) this.bus.emit('ON_BATTLE_START', { actor: 0, target: 0, source: 'duel' });
        for (const key of Object.keys(this.waits)) {
            const actor = Number(key);
            if (this.waits[actor] > this.now) continue;
            delete this.waits[actor];
            if (this.deferred[actor] || this.state(actor) === 'resurrecting') this.death(actor);
            else this.states[actor] = 'alive';
        }
        const expired = this.shields.filter(s => s.expires <= this.now);
        this.shields = this.shields.filter(s => s.expires > this.now);
        for (const s of expired) this.bus.emit('ON_SHIELD_EXPIRE', { actor: s.target, target: s.target, source: s.source, amount: s.amount });
        this.effects = this.effects.filter(e => e.expires === undefined || e.expires > this.now);
    }

    add(actor: number, stat: string, source: string, flat: number, percent = 0, expires?: number, factor = 1, owner?: number, key?: string): void {
        if (this.ended || (expires !== undefined && expires <= this.now)) return;
        this.effects.push({ actor, stat, source, flat, percent, expires, factor, owner, key });
    }

    removeKey(actor: number, key: string): void {
        this.effects = this.effects.filter(e => e.actor !== actor || e.key !== key);
    }

    remove(actor: number, source: string): void {
        this.effects = this.effects.filter(e => e.actor !== actor || e.source !== source);
    }

    value(actor: number, stat: string, base: number): number {
        let percent = 0, factor = 1;
        for (const e of this.effects) {
            if (e.actor !== actor || e.stat !== stat) continue;
            base += e.flat;
            percent += e.percent;
            factor *= e.factor;
        }
        return base * (1 + percent) * factor;
    }

    private rollCrit(hit: Hit): boolean {
        if (!hit.allowCrit || hit.category === 'attack' || hit.tags?.includes('noCrit')) return false;
        if (hit.kind !== 'physical' && hit.kind !== 'magical') return false;
        const spell = hit.kind === 'magical' && this.value(hit.attacker, 'magicCrit', 0) <= 0;
        const chance = this.value(hit.attacker, spell ? 'spellCritChance' : 'critChance', spell ? 0 : hit.baseChance ?? 0);
        if (spell && chance <= 0) return false;
        if (hit.forcedCrit || chance >= 1) return true;
        if (chance <= 0) return false;
        return this.roll(chance);
    }

    roll(chance: number): boolean {
        if (chance >= 1) return true;
        if (!(chance > 0)) return false;
        this.seed = ((this.seed === 0 ? 1 : this.seed) * 48271) % 2147483647;
        return this.seed / 2147483647 < chance;
    }
}
