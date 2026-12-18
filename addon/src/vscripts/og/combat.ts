import { equip } from './schools';
import { elements, scale } from './elements';
import { EngineDuel, member } from './combat_engine';
import { Card, cards, heroes, hero, stockSpells } from './catalog';
import { Duel, Seat } from './match';
import { opponentForRound, PveOpponent, pveOpponents } from './pve';
import { decideDuel } from './wire';

import { applyThresholds } from './thresholds';
import { loadout } from './loadout';
import { bindRunes } from './runes';

import { applyLook, look, removeActor } from './appearance';

function distance2D(a: Vector, b: Vector): number {
    const dx = a.x-b.x;
    const dy = a.y-b.y;
    return Math.sqrt(dx*dx+dy*dy);
}

interface Actor {
    readonly unit: CDOTA_BaseNPC;
    readonly seat?: Seat;
    readonly pve?: PveOpponent;
    readonly strength: number;
    readonly spawn: Vector;
    readonly cooldowns: Record<string,number>;
    readonly native: CDOTABaseAbility[];
    castLockUntil: number;
    nextOrder: number;
    guardUntil: number;
    readonly engine: EngineDuel;
    shell?: {baseArmor: number; active: boolean};
    pulse?: () => void;
    slamAt?: number;
    pets: {unit: CDOTA_BaseNPC; until: number; nextOrder: number; legacy: boolean}[];
}
interface Encounter { readonly engine: EngineDuel; readonly duel: Duel; readonly a: Actor; readonly b: Actor }

import { MatchStats } from './combat_core_stats';

export class Combat {
    readonly matchStats = new MatchStats();
    private encounters: Encounter[] = [];
    public lastStats: Record<number,EngineDuel['core']['stats']> = {};

    public static lobbyPreview(id: string, origin: Vector, team: DotaTeam): CDOTA_BaseNPC | undefined {
        if (!hero(id)) return;
        const unit=CreateUnitByName('og_melee',origin,true,undefined,undefined,team);
        if (!unit) return;
        applyLook(unit,look(id)!);
        unit.SetModelScale(1.25);
        unit.SetForwardVector(Vector(0,-1,0));
        unit.AddNewModifier(unit,undefined,'modifier_invulnerable',{});
        unit.AddNewModifier(unit,undefined,'modifier_disarmed',{});
        return unit;
    }
    public static precache(context: CScriptPrecacheContext): void {
        const paths = new Set<string>();
        for (const h of heroes) {
            const appearance=look(h.id)!;
            paths.add(appearance.model);
            for (const part of appearance.wearables) paths.add(part);
        }
        for (const path of paths) PrecacheResource('model',path,context);
        pveOpponents.forEach(p=>PrecacheResource('model',p.model,context));
        PrecacheResource('particle','particles/base_attacks/ranged_tower_bad.vpcf',context);
        for (const spell of Object.values(stockSpells)) {
            if (spell !== undefined) PrecacheUnitByNameSync(`npc_dota_hero_${spell.owner}`,context);
        }
    }

    public static validateMap(): boolean {
        if (!Entities.FindByName(undefined,'og_lobby')) return false;
        for (let i=1;i<=8;i++) {
            if (!Entities.FindByName(undefined,`og_arena_${i}_a`) || !Entities.FindByName(undefined,`og_arena_${i}_b`)) return false;
        }
        return true;
    }

    private spawn(engine: EngineDuel, at: Vector, team: DotaTeam, round: number, seat?: Seat): Actor | undefined {
        const info = seat ? hero(seat.hero) : undefined;
        const pve = seat ? undefined : opponentForRound(round);
        const stats = info ?? pve;
        if (!stats) return;
        const ranged = pve?.ranged ?? (info !== undefined && info.range > 200);
        const unit = CreateUnitByName(ranged ? 'og_ranged' : 'og_melee',at,true,undefined,undefined,team);
        if (!unit) return;
        const school = seat?.altar;
        const strength = school && seat ? elements(seat.build)[school] : 0;
        let hp = stats.hp + (pve ? round*62 : 0);
        let attack = stats.attack + (pve ? round*4 : 0);
        let speed = stats.speed + (pve ? Math.min(round,15)*2 : 0);
        for (const c of cards) {
            const level = seat?.build[c.id] ?? 0;
            if (level <= 0) continue;
            for (const effect of c.effects) {
                const stat = effect === 'vigor' ? 'maxHealth' : effect === 'fury' ? 'attackDamage' : effect === 'pace' ? 'moveSpeed' : undefined;
                if (stat) engine.core.add(unit.entindex(),stat,c.id,c.value*level);
            }
        }
        applyThresholds(engine.core, unit.entindex(), seat?.progression?.bonuses);
        hp = engine.core.value(unit.entindex(),'maxHealth',hp);
        attack = engine.core.value(unit.entindex(),'attackDamage',attack);
        speed = engine.core.value(unit.entindex(),'moveSpeed',speed);
        applyLook(unit,info ? look(info.id)! : {model:pve!.model,wearables:[]});
        const creature = unit as CDOTA_BaseNPC_Creature;
        if (pve !== undefined && typeof creature.CreatureLevelUp === 'function') {
            const level = Math.max(0,round-creature.GetLevel());
            if (level > 0) creature.CreatureLevelUp(level);
        }
        unit.SetBaseMaxHealth(hp);
        unit.SetMaxHealth(hp);
        unit.SetHealth(hp);
        unit.SetBaseDamageMin(attack);
        unit.SetBaseDamageMax(attack);
        unit.SetBaseMoveSpeed(speed);
        const native: CDOTABaseAbility[] = [];
        const baseMana = unit.GetMaxMana();
        let maxMana = baseMana;
        for (const c of cards) {
            const level = seat?.build[c.id] ?? 0;
            if (c.effect !== 'native' || level <= 0) continue;
            const ability = unit.AddAbility(c.id);
            if (ability !== undefined && !ability.IsNull()) {
                ability.SetLevel(level);
                maxMana = Math.max(maxMana,ability.GetManaCost(level-1));
                native.push(ability);
            }
        }
        if (maxMana > baseMana) unit.SetMaxMana(maxMana);
        unit.SetMana(unit.GetMaxMana());
        engine.join(unit);
        return {engine,unit,seat,pve,strength,pets:[],spawn:at,cooldowns:{},native,castLockUntil:0,nextOrder:0,guardUntil:0};
    }

    public begin(duels: Duel[], seat: (id: number) => Seat | undefined, round: number): boolean {
        this.clear();
        this.lastStats = {};
        for (let n=0;n<duels.length;n++) {
            const duel = duels[n];
            const challenger = seat(duel.a);
            const opponent = duel.b === undefined ? undefined : seat(duel.b);
            const left = Entities.FindByName(undefined,`og_arena_${n+1}_a`);
            const right = Entities.FindByName(undefined,`og_arena_${n+1}_b`);
            if (!left || !right || !challenger || (duel.b !== undefined && !opponent)) { this.clear(); return false; }
            const engine = new EngineDuel(duel.id,round,GameRules.GetGameTime(),true);
            const a = this.spawn(engine,left.GetAbsOrigin(),DotaTeam.GOODGUYS,round,challenger);
            const b = this.spawn(engine,right.GetAbsOrigin(),DotaTeam.BADGUYS,round,opponent);
            if (!a || !b) {
                engine.finish();
                if (a) removeActor(a.unit);
                if (b) removeActor(b.unit);
                this.clear(); return false;
            }
            this.bind(a,b,challenger);
            if (opponent) this.bind(b,a,opponent);
            engine.tick(engine.core.now);
            this.encounters.push({engine,duel,a,b});
        }
        return true;
    }

    public view(id: number) {
        const e = this.encounters.find(f => !f.duel.done && (f.duel.a === id || f.duel.b === id));
        if (!e) return;
        const unit = (e.duel.a === id ? e.a : e.b).unit;
        if (member(unit)?.duel !== e.engine || !unit.IsAlive()) return;
        const entity = unit.entindex();
        const current = e.engine.core.stats.actors[entity]?.total;
        const core=e.engine.core;
        const attributes:OgAttributes={
            mana:unit.GetMana(),maxMana:unit.GetMaxMana(),
            attack:typeof unit.GetAttackDamage==='function' ? unit.GetAttackDamage() : undefined,
            attackSpeed:typeof unit.GetAttacksPerSecond==='function' ? unit.GetAttacksPerSecond(false) : undefined,
            armor:typeof unit.GetPhysicalArmorValue==='function' ? unit.GetPhysicalArmorValue(false) : undefined,
            baseMagicResist:typeof unit.GetBaseMagicalResistanceValue==='function' ? unit.GetBaseMagicalResistanceValue() : undefined,
            crit:core.value(entity,'critChance',0),evasion:core.value(entity,'evasion',0),lifesteal:core.value(entity,'lifesteal',0),
        };
        return {
            ...this.totals(id,current), attributes,hp:unit.GetHealth(), maxHp:unit.GetMaxHealth(),
            shield:e.engine.core.shieldTotal(entity),effects:e.engine.effects.ids(unit),
        };
    }

    public totals(id:number,current?:MatchStats['players'][number]['total']):OgBattleTotals {
        const archived=this.matchStats.players[id]?.total;
        const total=(key:keyof NonNullable<typeof current>)=>(archived?.[key] ?? 0)+(current?.[key] ?? 0);
        return {damageMix:{physical:total('physical'),magical:total('magical'),pure:total('pure'),
            ability:total('ability'),item:total('item'),summon:total('summon')},
            procs:total('procs'),damage:total('damage'),taken:total('taken'),healing:total('healed'),absorbed:total('absorbed')};
    }

    public cameraViews():OgArenaView[] {
        return this.encounters.map(({duel,a,b})=>({a:duel.a,b:duel.b ?? -1,
            x:(a.spawn.x+b.spawn.x)/2,y:(a.spawn.y+b.spawn.y)/2,z:(a.spawn.z+b.spawn.z)/2}));
    }

    public camera(id: number): CDOTA_BaseNPC | undefined {
        const e = this.encounters.find(f=>f.duel.a === id || f.duel.b === id);
        if (e) return e.duel.a === id ? e.a.unit : e.b.unit;
        return this.encounters.find(f=>!f.duel.done)?.a.unit;
    }

    private bind(actor: Actor, enemy: Actor, seat: Seat): void {
        const {engine,unit} = actor;
        equip(engine,unit,enemy.unit,seat.build);
        actor.pulse = bindRunes(engine,unit,enemy.unit,loadout(seat),
            (id,kind,hp,duration) => this.summon(actor,hp,engine.core.now,id,kind,duration),
            id => seat.gear?.includes(id) === true);
    }

    private removeSummon(actor: Actor, index?: number): void {
        const removed = index === undefined ? actor.pets.splice(0,actor.pets.length) : actor.pets.splice(index,1);
        for (const {unit} of removed) {
            actor.engine.leave(unit);
            removeActor(unit);
        }
    }

    private summon(actor: Actor, health: number, now: number, id?: string, kind: 'summon' | 'illusion' = 'summon', duration = 8): boolean {
        const source = actor.unit;
        const at = source.GetAbsOrigin();
        const copy = kind === 'illusion';
        const info = copy && actor.seat ? hero(actor.seat.hero) : undefined;
        const name = info && info.range > 200 ? 'og_ranged' : 'og_melee';
        const summon = CreateUnitByName(name,Vector(at.x+72,at.y+72,at.z),true,undefined,undefined,source.GetTeamNumber());
        if (!summon) return false;
        if (info) {
            applyLook(summon,look(info.id)!);
        }
        const hp = Math.max(1,Math.floor(health));
        summon.SetBaseMaxHealth(hp);
        summon.SetMaxHealth(hp);
        summon.SetHealth(hp);
        const attack = copy ? Math.max(1,Math.floor(source.GetBaseDamageMin()*0.5)) : 28;
        summon.SetBaseDamageMin(attack);
        summon.SetBaseDamageMax(copy ? attack : 32);
        actor.engine.join(summon,source,kind,id);
        actor.pets.push({unit:summon,until:now+duration,nextOrder:0,legacy:id === undefined});
        return true;
    }

    private orderSummon(source: Actor, target: Actor, now: number): void {
        for (let i=source.pets.length-1;i>=0;i--) {
            const pet = source.pets[i];
            if (pet.unit.IsNull() || !pet.unit.IsAlive() || now >= pet.until || !source.unit.IsAlive()) {
                this.removeSummon(source,i);
            } else if (target.unit.IsAlive() && now >= pet.nextOrder) {
                if (distance2D(pet.unit.GetAbsOrigin(),source.spawn) > 1350) FindClearSpaceForUnit(pet.unit,source.spawn,true);
                pet.unit.MoveToTargetToAttack(target.unit);
                pet.nextOrder = now+1.25;
            }
        }
    }

    private updateGuardian(actor: Actor, now: number, stunned: boolean): void {
        const unit = actor.unit;
        if (actor.shell) {
            if (actor.shell.active && now >= actor.guardUntil) {
                unit.SetPhysicalArmorBaseValue(actor.shell.baseArmor);
                actor.shell.active = false;
            }
        } else if (!stunned && unit.GetHealthPercent() <= 60) {
            const baseArmor = unit.GetPhysicalArmorBaseValue();
            actor.shell = {baseArmor,active:true};
            actor.engine.cast(unit,'guardian_shell');
            actor.engine.shield(unit,'guardian_shell',110,now+3);
            actor.guardUntil = now+3;
            unit.SetPhysicalArmorBaseValue(baseArmor+14);
        }
    }

    private cancelSlam(actor: Actor): void {
        if (actor.slamAt === undefined) return;
        actor.slamAt = undefined;
        if (!actor.unit.IsNull()) actor.unit.RemoveGesture(GameActivity.DOTA_CAST_ABILITY_1);
    }

    private turnBoss(source: Actor, target: Actor, now: number, distance: number): boolean {
        const unit = source.unit;
        if (source.slamAt !== undefined) {
            if (now >= source.slamAt) {
                this.cancelSlam(source);
                if (distance <= 290) {
                    source.engine.hit(unit,target.unit,'boss_slam',unit.GetBaseDamageMin()+55,'magical');
                    if (target.unit.IsAlive()) target.unit.AddNewModifier(unit,undefined,'modifier_stunned',{duration:0.6});
                }
            }
            return true;
        }
        if (distance > 240 || (source.cooldowns.slam ?? 0) > now) return false;
        source.engine.cast(unit,'boss_slam');
        source.slamAt = now+1;
        source.cooldowns.slam = now+8;
        unit.Stop();
        unit.StartGesture(GameActivity.DOTA_CAST_ABILITY_1);
        return true;
    }

    private turn(source: Actor, target: Actor, now: number): void {
        const a = source.unit;
        const b = target.unit;
        if (!a.IsAlive() || !b.IsAlive()) return;
        const stunned = source.engine.stunned(a);
        const silenced = !stunned && source.engine.silenced(a);
        if (source.pve?.style === 'guardian') this.updateGuardian(source,now,stunned || silenced);
        if (stunned) {
            this.cancelSlam(source);
            return;
        }
        if (distance2D(a.GetAbsOrigin(),source.spawn) > 1350) FindClearSpaceForUnit(a,source.spawn,true);
        const from = a.GetAbsOrigin();
        const to = b.GetAbsOrigin();
        const distance = distance2D(from,to);
        if (silenced) this.cancelSlam(source);
        if (!silenced && source.pve?.style === 'boss' && this.turnBoss(source,target,now,distance)) return;
        if (now < source.castLockUntil || source.native.some(ability=>ability.IsInAbilityPhase())) return;
        if (source.native.length > 0 && !silenced) {
            for (const ability of source.native) {
                const spell = stockSpells[ability.GetAbilityName()];
                if (!spell || !ability.IsFullyCastable()) continue;
                if (spell.mode === 'radius') {
                    const radius = ability.GetSpecialValueFor(spell.radiusKey);
                    if (distance > (radius > 0 ? radius : spell.fallbackRadius)) continue;
                    a.CastAbilityNoTarget(ability,-1);
                } else {
                    if (distance > ability.GetEffectiveCastRange(from,b)) continue;
                    if (spell.mode === 'point') a.CastAbilityOnPosition(to,ability,-1);
                    else a.CastAbilityOnTarget(b,ability,-1);
                }
                source.castLockUntil = now+Math.max(0.75,ability.GetCastPoint()+0.5);
                return;
            }
        }
        if (now >= source.nextOrder) {
            let retreat: Vector | undefined;
            if (source.pve?.style === 'skirmisher' && distance > 0 && distance < 240) {
                const stride = 240/distance;
                const candidate = Vector(from.x+(from.x-to.x)*stride,from.y+(from.y-to.y)*stride,from.z);
                if (distance2D(candidate,source.spawn) <= 420) retreat = candidate;
            }
            if (retreat) a.MoveToPosition(retreat);
            else a.MoveToTargetToAttack(b);
            source.nextOrder = now + 1.25;
        }
        if (source.seat && !silenced) cards.some(c=>this.tryCast(source,target,c,now,distance));
    }

    private tryCast(source: Actor, target: Actor, c: Card, now: number, distance: number): boolean {
        const a = source.unit;
        const b = target.unit;
        const level = source.seat?.build[c.id] ?? 0;
        if (level <= 0 || c.cooldown <= 0 || (source.cooldowns[c.id] ?? 0) > now || c.mana > a.GetMana()) return false;
        if (c.range > 0 && distance > c.range) return false;
        if (c.effect === 'mend' && a.GetHealthPercent() > 73) return false;
        if (c.effect === 'guard' && (source.guardUntil > now || distance > 330)) return false;
        const power = scale(c.value, level, source.seat?.altar === c.school ? source.strength : 0,c.scalePerRank);
        if (c.effects.includes('summon') && (source.pets.some(p=>p.legacy) || !this.summon(source,power,now))) return false;
        source.engine.cast(a,c.id);
        a.SetMana(a.GetMana()-c.mana);
        source.cooldowns[c.id] = now+c.cooldown;
        const runtime = source.engine.effects;
        const category = c.kind === 'item' ? 'item' : 'ability';
        for (const effect of c.effects) {
            if (effect === 'mend') runtime.emit('heal',a,a,power,undefined,{id:c.id});
            else if (effect === 'guard') {
                source.guardUntil = now+3;
                runtime.emit('shield',a,a,power,undefined,{id:c.id,until:source.guardUntil});
            } else if (effect === 'strike' || effect === 'burst' || effect === 'drain' || effect === 'interrupt') {
                if (effect === 'interrupt') b.AddNewModifier(a,undefined,'modifier_stunned',{duration:0.65+0.15*level});
                const tags = [c.kind,effect];
                const hit = runtime.emit('damage',a,b,power,undefined,{id:c.id,category,tags});
                if (effect === 'burst') for (const {unit:pet} of target.pets) {
                    if (!pet.IsNull() && pet.IsAlive() && distance2D(b.GetAbsOrigin(),pet.GetAbsOrigin()) <= 260) {
                        runtime.emit('damage',a,pet,power*0.65,undefined,{id:c.id,category,tags:[...tags,'splash']});
                    }
                }
                if (effect === 'drain') runtime.emit('heal',a,a,(hit?.actual ?? 0)*0.55,undefined,{id:c.id});
            }
        }
        return true;
    }

    public step(now: number, expired: boolean, resolve: (id: number, victor?: number) => void): void {
        this.encounters.forEach(e=>{
            if (e.duel.done) return;
            e.engine.tick(now);
            if (e.engine.pending(e.a.unit) || e.engine.pending(e.b.unit)) return;
            if (!expired) {
                e.engine.effects.tick(e.engine.core.now);
                e.a.pulse?.();
                e.b.pulse?.();
                this.orderSummon(e.a,e.b,now);
                this.orderSummon(e.b,e.a,now);
                const aFirst = Math.floor(now*4) % 2 === e.duel.id % 2;
                if (aFirst) { this.turn(e.a,e.b,now); this.turn(e.b,e.a,now); }
                else { this.turn(e.b,e.a,now); this.turn(e.a,e.b,now); }
            }
            if (e.engine.pending(e.a.unit) || e.engine.pending(e.b.unit)) return;
            const a = e.a.unit.IsAlive() ? e.a.unit.GetHealthPercent() : 0;
            const b = e.b.unit.IsAlive() ? e.b.unit.GetHealthPercent() : 0;
            const outcome = decideDuel(a,b,expired);
            if (outcome !== 'ongoing') {
                this.cancelSlam(e.b);
                this.removeSummon(e.a);
                this.removeSummon(e.b);
                e.engine.finish();
                const stats = e.engine.core.stats;
                this.lastStats[e.duel.id] = stats;
                this.matchStats.archive(stats,e.duel.a,e.a.unit.entindex());
                if (e.duel.b !== undefined) this.matchStats.archive(stats,e.duel.b,e.b.unit.entindex());
                resolve(e.duel.id,outcome === 'a' ? e.duel.a : outcome === 'b' ? e.duel.b ?? -1 : undefined);
            }
        });
    }

    public clear(): void {
        for (const e of this.encounters) {
            this.cancelSlam(e.b);
            this.removeSummon(e.a);
            this.removeSummon(e.b);
            if (!e.duel.done) e.engine.finish();
            removeActor(e.a.unit);
            removeActor(e.b.unit);
        }
        this.encounters = [];
    }
}