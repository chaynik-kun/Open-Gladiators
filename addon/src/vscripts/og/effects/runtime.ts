export type EffectKind = 'damage' | 'heal' | 'shield';
export type RefreshMode = 'stack' | 'refresh' | 'replace';

export interface EffectEvent {
    kind: EffectKind | string;
    id?: string;
    amount: number;
    source: any;
    target: any;
    effect?: EffectInstance;
    time: number;
    chain: number;
    [key: string]: any;
}

export interface EffectDefinition {
    kind: EffectKind;
    amount: number;
    duration?: number;
    period?: number;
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
    removed: boolean;
}

interface Hook {
    fn: (event: EffectEvent) => void;
    priority: number;
}

function entityId(entity: any): any {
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

    constructor(options?: { chainLimit?: number }) {
        this.chainLimit = options && options.chainLimit !== undefined ? options.chainLimit : 8;
    }

    define(id: string, definition: EffectDefinition): void {
        this.definitions[id] = definition;
    }

    on(name: string, handler: (event: EffectEvent) => void, priority = 0): void {
        if (!this.hooks[name]) this.hooks[name] = [];
        this.hooks[name].push({ fn: handler, priority });
        this.hooks[name].sort((a, b) => b.priority - a.priority);
    }

    apply(id: string, source: any, target: any): EffectInstance {
        const definition = this.definitions[id];
        if (!definition) throw new Error('Unknown effect: ' + id);
        const same = this.find(id, target);
        if (same) {
            const mode = definition.refresh || 'refresh';
            if (mode === 'replace') {
                this.remove(same);
            } else {
                if (mode === 'stack') same.stacks = Math.min(definition.stacks || 1, same.stacks + 1);
                if (definition.duration !== undefined) same.expires = this.now + definition.duration;
                same.amount = definition.amount;
                return same;
            }
        }
        const instance: EffectInstance = {
            id, definition, source, target, amount: definition.amount,
            stacks: definition.stacks || 1, applied: this.now, removed: false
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

    has(id: string, target: any): boolean {
        return this.find(id, target) !== undefined;
    }

    absorb(target: any, amount: number): number {
        let remaining = amount;
        for (let i = 0; i < this.active.length && remaining > 0; i++) {
            const effect = this.active[i];
            if (!effect.removed && effect.target === target && effect.definition.kind === 'shield') {
                const absorbed = Math.min(remaining, effect.amount * effect.stacks);
                effect.amount = effect.amount * effect.stacks - absorbed;
                effect.stacks = 1;
                remaining = remaining - absorbed;
                if (effect.amount <= 0) this.remove(effect);
            }
        }
        return amount - remaining;
    }

    emit(kind: string, source: any, target: any, amount: number, parent?: EffectEvent): EffectEvent | undefined {
        const chain = parent ? parent.chain + 1 : 0;
        if (chain > this.chainLimit) return;
        const event: EffectEvent = { kind, amount, source, target, time: this.now, chain, effect: parent ? parent.effect : undefined };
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
            if (effect.expires !== undefined && time >= effect.expires) {
                this.dispatch('expire', { kind: 'expire', id: effect.id, amount: 0, source: effect.source, target: effect.target, effect, time, chain: 0 });
                effect.removed = true;
                this.removeActive(effect);
                continue;
            }
            const period = effect.definition.period;
            if (period !== undefined && effect.nextTick !== undefined) {
                while (!effect.removed && effect.nextTick <= time) {
                    this.emit(effect.definition.kind, effect.source, effect.target, effect.amount * effect.stacks, { kind: 'periodic', amount: effect.amount, source: effect.source, target: effect.target, effect, time: effect.nextTick, chain: 0 });
                    effect.nextTick = effect.nextTick + period;
                }
            }
        }
    }

    private dispatch(name: string, event: EffectEvent): void {
        const hooks = this.hooks[name];
        if (hooks !== undefined) for (let i = 0; i < hooks.length; i++) {
            const handler = hooks[i].fn;
            handler(event);
        }
        if (event.effect && event.effect.definition.on === name && event.effect.definition.trigger) {
            const trigger = event.effect.definition.trigger;
            trigger(event);
        }
    }

    private find(id: string, target: any): EffectInstance | undefined {
        for (let i = 0; i < this.active.length; i++) {
            const effect = this.active[i];
            if (!effect.removed && effect.id === id && entityId(effect.target) === entityId(target)) return effect;
        }
        return undefined;
    }

    private removeActive(effect: EffectInstance): void {
        const index = this.active.indexOf(effect);
        if (index >= 0) this.active.splice(index, 1);
    }

    private sortActive(): void {
        this.active.sort((a, b) => (b.definition.priority || 0) - (a.definition.priority || 0));
    }
}
