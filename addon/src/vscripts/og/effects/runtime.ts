export type EffectKind = 'damage' | 'heal' | 'shield' | 'status';
export type RefreshMode = 'stack' | 'refresh' | 'replace';

export interface InstantEffect {
    id: string;
    until?: number;
    category?: 'item' | 'ability';
    tags?: string[];
}

export interface EffectEvent {
    kind: EffectKind | string;
    id?: string;
    amount: number;
    source: any;
    target: any;
    effect?: EffectInstance;
    time: number;
    chain: number;
    instant?: InstantEffect;
    actual?: number;
    [key: string]: any;
}

export interface EffectDefinition {
    kind: EffectKind;
    sourceId?: string;
    category?: 'item' | 'ability' | 'proc';
    harmful?: boolean;
    clear?: () => void;
    amount: number;
    duration?: number;
    period?: number;
    ticks?: number;
    stacks?: number;
    priority?: number;
    refresh?: RefreshMode;
    on?: string;
    trigger?: (event: EffectEvent) => void;
}

export interface EffectInstance {
    id: string;
    definition: EffectDefinition;
    source: any;
    target: any;
    amount: number;
    stacks: number;
    applied: number;
    expires?: number;
    nextTick?: number;
    remaining?: number;
    order: number;
    removed: boolean;
}

interface Hook {
    fn: (event: EffectEvent) => void;
    priority: number;
}

function entityId(entity: any): any {
    if (typeof entity === 'number') return entity;
    if (entity && entity.id !== undefined) return entity.id;
    if (entity && entity.entindex !== undefined) return entity.entindex();
    return entity;
}

export class EffectsRuntime {
    private definitions: { [id: string]: EffectDefinition } = {};
    private active: EffectInstance[] = [];
    private hooks: { [name: string]: Hook[] } = {};
    private now = 0;
    private chainLimit: number;
    private depth = -1;
    private nodes = 0;
    private sequence = 0;

    constructor(options?: { chainLimit?: number }) {
        this.chainLimit = options && options.chainLimit !== undefined ? options.chainLimit : 8;
    }

    define(id: string, definition: EffectDefinition): void {
        if (definition.period !== undefined && !(definition.period > 0)) throw new Error('Invalid period');
        this.definitions[id] = definition;
    }

    on(name: string, handler: (event: EffectEvent) => void, priority = 0): void {
        if (!this.hooks[name]) this.hooks[name] = [];
        this.hooks[name].push({ fn: handler, priority });
        this.hooks[name].sort((a, b) => b.priority - a.priority);
    }

    apply(id: string, source: any, target: any, time = this.now): EffectInstance {
        this.now = Math.max(time,this.now);
        const definition = this.definitions[id];
        if (!definition) throw new Error('Unknown effect: ' + id);
        let same = this.find(id, target, source);
        if (same?.expires !== undefined && same.expires <= this.now) {
            this.tick(this.now);
            same = this.find(id, target, source);
        }
        if (same) {
            const mode = definition.refresh || 'refresh';
            if (mode === 'replace') {
                this.remove(same);
            } else {
                if (mode === 'stack') same.stacks = Math.min(definition.stacks || 1, same.stacks + 1);
                if (definition.duration !== undefined) same.expires = this.now + definition.duration;
                same.amount = definition.amount;
                same.remaining = definition.ticks;
                return same;
            }
        }
        const instance: EffectInstance = {
            id, definition, source, target, order: ++this.sequence, amount: definition.amount,
            remaining: definition.ticks, stacks: definition.refresh === 'stack' ? 1 : definition.stacks ?? 1, applied: this.now, removed: false
        };
        if (definition.duration !== undefined) instance.expires = this.now + definition.duration;
        if (definition.period !== undefined) instance.nextTick = this.now + definition.period;
        this.active.push(instance);
        this.sortActive();
        return instance;
    }

    remove(effect: EffectInstance): void {
        if (effect.removed) return;
        effect.removed = true;
        this.removeActive(effect);
        this.dispatch('remove', { kind: 'remove', id: effect.id, amount: 0, source: effect.source, target: effect.target, effect, time: this.now, chain: 0 });
    }

    has(id: string, target: any, source?: any): boolean {
        return this.find(id, target, source) !== undefined;
    }

    cleanup(entity?: any): void {
        for (const e of this.active.slice()) {
            if (entity === undefined || entityId(e.target) === entityId(entity) || entityId(e.source) === entityId(entity)) this.remove(e);
        }
    }

    cleanse(target: any, harmful: boolean): void {
        for (const effect of this.active.slice()) {
            if (effect.definition.harmful === harmful && effect.target === target) this.remove(effect);
        }
    }

    ids(target: any): string[] {
        return this.active.filter(e => entityId(e.target) === entityId(target)).map(e => e.definition.sourceId ?? e.id);
    }

    absorb(target: any, amount: number): number {
        let remaining = amount;
        for (const effect of this.active.slice()) {
            if (remaining <= 0) break;
            if (!effect.removed && entityId(effect.target) === entityId(target) && effect.definition.kind === 'shield') {
                const absorbed = Math.min(remaining, effect.amount * effect.stacks);
                effect.amount = effect.amount * effect.stacks - absorbed;
                effect.stacks = 1;
                remaining = remaining - absorbed;
                if (effect.amount <= 0) this.remove(effect);
            }
        }
        return amount - remaining;
    }

    emit(kind: string, source: any, target: any, amount: number, parent?: EffectEvent, instant?: InstantEffect): EffectEvent | undefined {
        const chain = Math.max(this.depth, parent?.chain ?? -1) + 1;
        if (chain > this.chainLimit) return;
        const event: EffectEvent = { kind, amount, source, target, time: this.now, chain, instant, id: instant?.id ?? parent?.effect?.definition.sourceId ?? parent?.effect?.id, effect: parent ? parent.effect : undefined };
        this.dispatch(kind, event);
        return event;
    }

    tick(time: number): void {
        if (time < this.now) return;
        this.now = time;
        const snapshot = this.active.slice();
        for (let i = 0; i < snapshot.length; i++) {
            const effect = snapshot[i];
            if (effect.removed) continue;
            const period = effect.definition.period;
            while (period !== undefined && effect.nextTick !== undefined && effect.nextTick <= time &&
                (effect.expires === undefined || effect.nextTick < effect.expires) && !effect.removed) {
                const due = effect.nextTick;
                effect.nextTick += period;
                if (effect.remaining !== undefined) effect.remaining--;
                this.emit(effect.definition.kind, effect.source, effect.target, effect.amount * effect.stacks,
                    { kind: 'periodic', amount: effect.amount, source: effect.source, target: effect.target, effect, time: due, chain: 0 });
                if (effect.remaining === 0 || effect.nextTick <= due) break;
            }
            if (!effect.removed && (effect.remaining === 0 || (effect.expires !== undefined && time >= effect.expires))) {
                effect.removed = true;
                this.removeActive(effect);
                this.dispatch('expire', { kind: 'expire', id: effect.id, amount: 0, source: effect.source, target: effect.target, effect, time, chain: 0 });
            }
        }
    }

    private dispatch(name: string, event: EffectEvent): void {
        const previous = this.depth;
        if (previous < 0) this.nodes = 0;
        event.chain = Math.max(previous + 1, event.chain);
        if (event.chain > this.chainLimit || ++this.nodes > 128) return;
        this.depth = event.chain;
        try {
            const listeners = name === 'expire' || name === 'remove' ? [event.effect!] : this.active.slice();
            for (const hook of this.hooks[name]?.slice() ?? []) hook.fn(event);
            for (const e of listeners) {
                if (e.removed && e !== event.effect) continue;
                if (e.removed && name !== 'expire' && name !== 'remove') continue;
                if (e.definition.on !== name || entityId(e.target) !== entityId(event.target) || entityId(e.source) !== entityId(event.source)) continue;
                e.definition.trigger?.({...event, effect:e, id:e.id});
            }
        } catch (error) {
            this.depth = previous;
            throw error;
        }
        this.depth = previous;
    }

    private find(id: string, target: any, source?: any): EffectInstance | undefined {
        for (let i = 0; i < this.active.length; i++) {
            const effect = this.active[i];
            if (!effect.removed && effect.id === id && (source === undefined || entityId(effect.source) === entityId(source)) && entityId(effect.target) === entityId(target)) return effect;
        }
        return undefined;
    }

    private removeActive(effect: EffectInstance): void {
        const index = this.active.indexOf(effect);
        if (index >= 0) this.active.splice(index, 1);
        effect.definition.clear?.();
    }

    private sortActive(): void {
        this.active.sort((a, b) => {
            const priority = (b.definition.priority ?? 0) - (a.definition.priority ?? 0);
            return priority === 0 ? a.order - b.order : priority;
        });
    }
}
