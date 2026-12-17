import { EffectsRuntime } from './effects/runtime';
import { Core, DamageContext, Hit, Kind } from './combat_core';

const modifier = 'modifier_og_combat';
interface Request { hit: Hit; result?: Pending }
interface Pending { ctx: DamageContext; actual?: number }
interface Member {
    duel: EngineDuel;
    unit: CDOTA_BaseNPC;
    owner?: number;
    kind?: 'summon' | 'illusion';
    source?: string;
    pending: Pending[];
    incoming?: ModifierInstanceEvent;
    rolls: Record<number, number>;
    landed?: { target: CDOTA_BaseNPC; record: number; crit: boolean };
    scriptedHeal?: boolean;
    recovery?: { actor: number; source: string; before: number; requested: number; adjusted: number };

}
const members: Record<number, Member> = {};
let installed = false;

export function member(unit?: CDOTA_BaseNPC): Member | undefined {
    if (!unit || unit.IsNull()) return;
    const m = members[unit.entindex()];
    return m?.unit === unit ? m : undefined;
}

function recover(m: Member) {
    const h = m.recovery;
    if (!h) return;
    m.recovery = undefined;
    m.duel.core.healed(h.actor, m.unit.entindex(), h.source, h.requested, h.adjusted,
        Math.max(0, m.unit.GetHealth() - h.before));
}

function settle(m: Member, p: Pending) {
    if (p.actual !== undefined) return;
    const i = m.pending.indexOf(p);
    if (i < 0) return;
    m.pending.splice(i, 1);
    const hp = Math.max(0, m.unit.GetHealth());
    p.actual = Math.max(0, p.ctx.hpBefore - hp);
    // 结算时保留真实扣血量，复生不计治疗
    if (p.ctx.reviveHp !== undefined && hp > 0) {
        m.unit.SetHealth(Math.min(m.unit.GetMaxHealth(),p.ctx.reviveHp));
        m.duel.core.revive(m.unit.entindex());
    }
    m.duel.core.commit(p.ctx, p.actual, hp, m.unit.GetMaxHealth());
}

export function incoming(unit: CDOTA_BaseNPC, p: ModifierInstanceEvent) {
    const m = member(unit);
    if (m && member(p.attacker)?.duel === m.duel) m.incoming = p;
}

function nativeHit(a: Member, b: Member, event: DamageFilterEvent, p?: ModifierInstanceEvent): Hit {
    const id = event.entindex_inflictor_const;
    const ability = p?.inflictor ?? (id !== undefined && id > 0 ? EntIndexToHScript(id) as CDOTABaseAbility : undefined);
    const type = p?.damage_type ?? event.damagetype_const;
    const tags = ['native'];
    if (p?.original_damage === undefined) tags.push('raw_unknown');
    const flags = p?.damage_flags ?? 0;
    if (bit.band(flags, DamageFlag.REFLECTION) !== 0) tags.push('reflected');
    const loss = bit.band(flags, DamageFlag.HPLOSS) !== 0;
    const landed = a.landed;
    const attack = !ability && !loss && type === DamageTypes.PHYSICAL && landed?.target === b.unit;
    if (attack) a.landed = undefined;
    return {
        attacker: a.unit.entindex(), target: b.unit.entindex(), owner: a.owner,
        raw: p?.original_damage ?? event.damage, tags,
        category: attack ? 'attack' : ability ? (ability.IsItem() ? 'item' : 'ability') : 'proc',
        nativeCrit: attack && landed.crit,
        source: attack ? 'attack' : ability?.GetAbilityName() ?? 'unknown', allowCrit: type === DamageTypes.MAGICAL && !!ability,
        kind: loss ? 'loss' : type === DamageTypes.PHYSICAL ? 'physical' : type === DamageTypes.MAGICAL ? 'magical' : 'pure',
    };
}

export function taken(unit: CDOTA_BaseNPC, attacker: CDOTA_BaseNPC) {
    const m = member(unit);
    if (!m || member(attacker)?.duel !== m.duel) return;
    const p = m.pending[m.pending.length - 1];
    if (p && p.ctx.attacker === attacker.entindex()) settle(m, p);
}

export class EngineDuel {
    readonly core: Core;
    private request?: Request;
    readonly effects = new EffectsRuntime();
    private closed = false;
    private seed: number;

    constructor(duel: number, round: number, now: number, deferStart = false) {
        this.core = new Core(duel, round, duel * 7919 + round);
        this.seed = duel * 7919 + round + 1;
        if (deferStart) this.core.now = now;
        else this.core.tick(now);
        this.effects.on('damage', e => {
            if (member(e.source)?.duel !== this || member(e.target)?.duel !== this || !e.source.IsAlive() || !e.target.IsAlive()) return;
            e.actual = this.hit(e.source,e.target,e.id ?? 'effect',e.amount,'magical',
                e.instant?.category ?? e.effect?.definition.category ?? 'proc',e.instant?.tags ?? ['periodic'],e.instant !== undefined);
        });
        this.effects.on('shield', e => {
            if (member(e.source)?.duel !== this || member(e.target)?.duel !== this || !e.target.IsAlive()) return;
            this.shield(e.target,e.id ?? 'effect',e.amount,e.instant?.until ?? e.effect?.expires ?? this.core.now);
        });
        this.effects.on('heal', e => {
            if (member(e.source)?.duel === this && member(e.target)?.duel === this && e.source.IsAlive() && e.target.IsAlive()) {
                this.heal(e.target,e.id ?? 'effect',e.amount);
            }
        });
        this.core.leech = (id: number, amount: number, source: string) => {
            const m = members[id];
            if (m?.duel === this) this.heal(m.unit, source, amount);
        };
    }

    static install(): void {
        if (installed) return;
        installed = true;
        LinkLuaModifier(modifier, 'og/combat_engine_modifier', 0 as LuaModifierType);
        const mode = GameRules.GetGameModeEntity();
        mode.SetHealingFilter(function (event) {
            const id = event.entindex_target_const;
            const b = members[id];
            const actor = event.entindex_healer_const;
            const a = actor !== undefined && actor > 0 ? members[actor] : b;
            if (!a && !b) return true;
            if (!a || !b || a.duel !== b.duel) return false;
            if (b.scriptedHeal) return true;
            recover(b);
            const inf = event.entindex_inflictor_const;
            const source = inf !== undefined && inf > 0 ? (EntIndexToHScript(inf) as CDOTABaseAbility)?.GetAbilityName() ?? 'heal' : 'heal';
            const requested = event.heal;
            const adjusted = b.duel.core.healing(a.unit.entindex(), id, source, requested);
            b.recovery = { actor: a.unit.entindex(), source, before: b.unit.GetHealth(), requested, adjusted };
            event.heal = adjusted;
            return adjusted > 0;
        }, mode);
        mode.SetDamageFilter(function (event) {
            const a = members[event.entindex_attacker_const ?? -1];
            const b = members[event.entindex_victim_const];
            if (!a && !b) return true;
            if (!a || !b || a.duel !== b.duel || a.unit.IsNull() || b.unit.IsNull()) return false;
            return a.duel.filter(a, b, event);
        }, mode);
    }

    join(unit: CDOTA_BaseNPC, owner?: CDOTA_BaseNPC, kind: 'summon' | 'illusion' = 'summon', source?: string): void {
        const id = unit.entindex();
        if (this.closed || members[id] !== undefined || (owner && member(owner)?.duel !== this)) return;
        members[id] = { duel: this, unit, owner: owner?.entindex(), kind: owner ? kind : undefined, source, pending: [], rolls: {} };
        unit.AddNewModifier(unit, undefined, modifier, {});
    }

    private filter(a: Member, b: Member, event: DamageFilterEvent): boolean {
        recover(b);
        this.core.tick(GameRules.GetGameTime());
        const req = this.request;
        const p = b.incoming;
        b.incoming = undefined;
        const scripted = req && !req.result && req.hit.attacker === a.unit.entindex() && req.hit.target === b.unit.entindex();
        const hit = scripted ? req.hit : nativeHit(a, b, event, p?.attacker === a.unit ? p : undefined);
        if (a.kind) {
            hit.tags = [...(hit.tags ?? []), a.kind];
            hit.source = a.source ?? hit.source;
        }
        const ctx = this.core.prepare(hit, event.damage, b.unit.GetHealth());
        const pending = { ctx };
        if (scripted) req.result = pending;
        b.pending.push(pending);
        event.damage = ctx.remaining;
        if (event.damage <= 0) settle(b, pending);
        return event.damage > 0;
    }

    hit(a: CDOTA_BaseNPC, b: CDOTA_BaseNPC, source: string, power: number, kind: Kind,
        category: 'ability' | 'item' | 'proc' = 'ability', tags: string[] = [], allowCrit = false): number {
        const actor = member(a);
        const victim = member(b);
        if (actor?.duel !== this || victim?.duel !== this || !(power > 0) || b.GetHealth() <= 0) return 0;
        const prior = this.request;
        const req: Request = { hit: { attacker: a.entindex(), target: b.entindex(), owner: actor.owner,
            source, raw: power, kind, category, tags, allowCrit } };
        this.request = req;
        try {
            ApplyDamage({ attacker: a, victim: b, damage: power,
                damage_flags: kind === 'loss' ? DamageFlag.HPLOSS : undefined,
                damage_type: kind === 'physical' ? DamageTypes.PHYSICAL : kind === 'magical' ? DamageTypes.MAGICAL : DamageTypes.PURE });
        } finally {
            this.request = prior;
        }
        if (!req.result) { print('[OG] missing damage filter', source); return 0; }
        settle(victim, req.result);
        return req.result.actual ?? 0;
    }

    critical(m: Member, record: number): number {
        if (m.rolls[record] === undefined) {
            this.seed = this.seed * 48271 % 2147483647;
            const id = m.unit.entindex();
            m.rolls[record] = this.seed / 2147483647 < this.core.value(id, 'critChance', 0)
                ? Math.max(100, this.core.value(id, 'critMultiplier', 2) * 100) : 0;
        }
        return m.rolls[record];
    }

    heal(unit: CDOTA_BaseNPC, source: string, power: number): void {
        const m = member(unit);
        if (m?.duel !== this || power <= 0 || unit.GetHealth() <= 0) return;
        recover(m);
        const id = unit.entindex();
        const adjusted = this.core.healing(id, id, source, power);
        const before = unit.GetHealth();
        m.scriptedHeal = true;
        try { if (adjusted > 0) unit.Heal(adjusted, undefined); }
        finally { m.scriptedHeal = false; }
        this.core.healed(id, id, source, power, adjusted, Math.max(0, unit.GetHealth() - before));
    }

    shield(unit: CDOTA_BaseNPC, source: string, amount: number, until: number): void {
        if (member(unit)?.duel === this) this.core.gain(unit.entindex(), source, amount, until);
    }

    cast(unit: CDOTA_BaseNPC, source: string): void {
        if (member(unit)?.duel === this) this.core.cast(unit.entindex(), source);
    }

    stunned(unit: CDOTA_BaseNPC): boolean {
        const id = unit.entindex();
        return unit.IsStunned() || this.core.value(id,'stun',0) > 0 || this.core.value(id,'freeze',0) > 0;
    }

    silenced(unit: CDOTA_BaseNPC): boolean {
        return unit.IsSilenced() || this.core.value(unit.entindex(),'silence',0) > 0;
    }

    pending(unit: CDOTA_BaseNPC): boolean {
        const m = member(unit);
        return m?.duel === this && (m.pending.length > 0 || !!m.recovery || this.core.pending(unit.entindex()));
    }

    private flush(m: Member): void {
        if (m.unit.IsNull()) return;
        recover(m);
        for (const p of [...m.pending]) {
            print('[OG] missing OnTakeDamage', p.ctx.id);
            settle(m, p);
        }
        m.incoming = undefined;
        m.landed = undefined;
    }

    tick(now: number): void {
        if (this.closed) return;
        this.core.tick(now);
        for (const m of Object.values(members)) if (m.duel === this) this.flush(m);
    }

    leave(unit: CDOTA_BaseNPC): void {
        const m = member(unit);
        if (m?.duel !== this) return;
        this.flush(m);
        this.effects.cleanup(unit);
        delete members[unit.entindex()];
        unit.RemoveModifierByName(modifier);
    }

    finish(): void {
        if (this.closed) return;
        this.closed = true;
        for (const [key, m] of Object.entries(members)) {
            if (m.duel !== this) continue;
            if (m.unit.IsNull()) delete members[Number(key)];
            else this.leave(m.unit);
        }
        this.effects.cleanup();
        this.core.leech = undefined;
        this.core.finish();
    }
}
