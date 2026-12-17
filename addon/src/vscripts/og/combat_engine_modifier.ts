import { incoming, member, taken } from './combat_engine';

type Mod = CDOTA_Modifier_Lua;
type Attack = { attacker: CDOTA_BaseNPC; target: CDOTA_BaseNPC; record?: number; fail_type?: number };
function pair(mod: Mod, p: Attack) {
    if (!IsServer() || p.attacker !== mod.GetParent()) return;
    const a = member(p.attacker);
    if (a && member(p.target)?.duel === a.duel) return a;
}
function stage(mod: Mod, p: Attack, name: 'start' | 'attack' | 'landed' | 'miss') {
    const a = pair(mod, p);
    if (!a) return;
    const record = p.record ?? -1;
    const actor = p.attacker.entindex(), target = p.target.entindex();
    if (name === 'landed') a.landed = { target: p.target, record, crit: (a.rolls[record] ?? 0) > 0 };
    if (name === 'landed' || name === 'miss') delete a.rolls[record];
    a.duel.core.attack(actor, target, name);
    if (name === 'miss' && p.fail_type === 3) a.duel.core.attack(actor, target, 'dodge');
}
function value(mod: Mod, stat: string) {
    const unit = mod.GetParent();
    return member(unit)?.duel.core.value(unit.entindex(),stat,0) ?? 0;
}
function speed(mod: Mod) {
    return Math.max(-80,100 * (value(mod,'haste') - value(mod,'slow')));
}
const makeModifier = getfenv().class as (this: void, methods: object) => object;
Object.assign(getfenv(), { modifier_og_combat: makeModifier({
    IsHidden() { return true; },
    IsPurgable() { return false; },
    RemoveOnDeath() { return false; },
    DeclareFunctions() { return [ModifierFunction.ON_TAKEDAMAGE, ModifierFunction.INCOMING_DAMAGE_CONSTANT,
        ModifierFunction.ON_ATTACK_START, ModifierFunction.ON_ATTACK, ModifierFunction.ON_ATTACK_LANDED,
        ModifierFunction.ON_ATTACK_FAIL, ModifierFunction.ON_ATTACK_RECORD_DESTROY, ModifierFunction.PREATTACK_CRITICALSTRIKE,
        ModifierFunction.EVASION_CONSTANT, ModifierFunction.ON_ABILITY_FULLY_CAST,
        ModifierFunction.PREATTACK_BONUS_DAMAGE, ModifierFunction.ATTACKSPEED_BONUS_CONSTANT,
        ModifierFunction.MOVESPEED_BONUS_PERCENTAGE, ModifierFunction.ON_MANA_GAINED, ModifierFunction.ON_DEATH]; },
    CheckState(this: Mod) {
        const frozen = value(this,'freeze') > 0;
        return {
            [ModifierState.STUNNED]: frozen || value(this,'stun') > 0,
            [ModifierState.FROZEN]: frozen,
            [ModifierState.SILENCED]: value(this,'silence') > 0,
        };
    },
    GetModifierPreAttack_BonusDamage(this: Mod) { return value(this,'rage'); },
    GetModifierAttackSpeedBonus_Constant(this: Mod) { return speed(this); },
    GetModifierMoveSpeedBonus_Percentage(this: Mod) { return speed(this); },
    OnAttackStart(this: Mod, p: Attack) { stage(this, p, 'start'); },
    OnAttack(this: Mod, p: Attack) { stage(this, p, 'attack'); },
    OnAttackLanded(this: Mod, p: Attack) { stage(this, p, 'landed'); },
    OnAttackFail(this: Mod, p: Attack) { stage(this, p, 'miss'); },
    OnAttackRecordDestroy(this: Mod, p: Attack) {
        const a = pair(this, p);
        if (a) delete a.rolls[p.record ?? -1];
    },
    GetModifierPreAttack_CriticalStrike(this: Mod, p: Attack) {
        const a = pair(this, p);
        if (a) return a.duel.critical(a, p.record ?? -1);
        return 0;
    },
    GetModifierEvasion_Constant(this: Mod) {
        const u = this.GetParent();
        return 100 * (member(u)?.duel.core.value(u.entindex(), 'evasion', 0) ?? 0);
    },

    OnAbilityFullyCast(this: Mod, p: { unit: CDOTA_BaseNPC; ability: CDOTABaseAbility }) {
        if (IsServer() && p.unit === this.GetParent() && p.ability) member(p.unit)?.duel.cast(p.unit, p.ability.GetAbilityName());
    },
    OnManaGained(this: Mod, p: { unit: CDOTA_BaseNPC; gain: number }) {
        if (IsServer() && p.unit === this.GetParent() && p.gain > 0) member(p.unit)?.duel.core.mana(p.unit.entindex(), p.gain);
    },
    OnDeath(this: Mod, p: { unit: CDOTA_BaseNPC }) {
        if (IsServer() && p.unit === this.GetParent()) member(p.unit)?.duel.core.death(p.unit.entindex());
    },
    GetModifierIncomingDamageConstant(this: Mod, p: ModifierInstanceEvent & { target: CDOTA_BaseNPC }) {
        if (IsServer() && (p.target ?? p.unit) === this.GetParent()) incoming(this.GetParent(), p);
        return 0;
    },
    OnTakeDamage(this: Mod, p: ModifierInstanceEvent) {
        if (IsServer() && p.unit === this.GetParent()) taken(p.unit, p.attacker);
    },
}) });
