import { reloadable } from './lib/tstl-utils';
import { card, heroes, rules, schools } from './og/catalog';
import { directions } from './og/rune_cards';
import { thresholdBonus } from './og/thresholds';
import { artifacts, gear, profiles } from './og/loot';
import { craft, craftTriggers, craftOps, Reward } from './og/p5';
import { potentialLoss, schedule } from './og/schedule';
import { look, removeActor } from './og/appearance';
import { Combat } from './og/combat';
import { EngineDuel } from './og/combat_engine';
import { Match, Seat } from './og/match';
import { check, correlation, parse } from './og/wire';

function indexed<T>(values:readonly T[]):OgList<T> {
    const result:OgList<T>={};
    values.forEach((value,i)=>result[i+1]=value);
    return result;
}
function rewardView({id,en,ru,descEn,descRu,icon}:Reward):OgReward {
    return {id,en,ru,descEn,descRu,icon};
}
function publishPages(kind:'gear'|'artifact', rewards:Reward[]):number {
    const size=8;
    let page=0;
    for (let i=0;i<rewards.length;i+=size) {
        page++;
        const entries=indexed(rewards.slice(i,i+size).map(rewardView));
        CustomNetTables.SetTableValue('og_match',`${kind}_${page}`,{entries});
    }
    return page;
}
function publishCatalogue():void {
    const pages={gear:publishPages('gear',gear),artifact:publishPages('artifact',artifacts)};
    for (const hero of heroes) {
        const profile=profiles[hero.id];
        if (!profile) continue;
        const {en,ru,passive,ultimate,talents}=profile;
        CustomNetTables.SetTableValue('og_match',`profile_${hero.id}`,{
            en,ru,portrait:look(hero.id)?.portrait,passive:rewardView(passive),ultimate:rewardView(ultimate),talents:indexed(talents.map(rewardView))
        });
    }
    const recipes:Record<string,OgRune>={};
    for (const trigger of craftTriggers) for (const op of craftOps) {
        const key=`${trigger}_${op}`;
        const rune=craft(key);
        if (rune) recipes[key]=rune;
    }
    CustomNetTables.SetTableValue('og_match','catalogue',{
        heroes:indexed(heroes),pages,triggers:indexed(craftTriggers),operations:indexed(craftOps),recipes,
        thresholds:indexed(rules.thresholds),craftRound:schedule.craft,talentLevel:schedule.talentLevel,
        schools:indexed(schools),directions:indexed(directions),pve:indexed([...schedule.neutrals,schedule.boss]),
        boss:schedule.boss,schoolBonuses:thresholdBonus,buildLimit:rules.buildLimit
    });
}
function rollPrice(p:Seat):number { return p.freeRolls>0 ? 0 : Math.max(0,rules.reroll-p.discount); }
function loadoutView(p:Seat):OgLoadout {
    return {gear:indexed(p.gear),artifacts:indexed(p.artifacts),talents:indexed(p.talents),custom:p.custom};
}

const teams = [DotaTeam.GOODGUYS,DotaTeam.BADGUYS,DotaTeam.CUSTOM_1,DotaTeam.CUSTOM_2,DotaTeam.CUSTOM_3,DotaTeam.CUSTOM_4,DotaTeam.CUSTOM_5,DotaTeam.CUSTOM_6];
const time = { selection:24, prepare:35, battle:32 };

declare global { interface CDOTAGameRules { Addon: GameMode } }

@reloadable
export class GameMode {
    private readonly match = new Match(RandomInt(1,2000000000),teams.length);
    private readonly combat = new Combat();
    private readonly controllers: Record<number,PlayerID | undefined> = {};
    private readonly previews: Record<number,{hero:string;unit:CDOTA_BaseNPC} | undefined> = {};
    private readonly recent: Record<number,number | undefined> = {};
    private readonly versions: Record<number,number> = {};
    private readonly syncAfter: Record<number,number> = {};
    private until = 0;
    private lastSync = 0;
    private blocked = false;

    public static Precache(this: void, context: CScriptPrecacheContext): void { Combat.precache(context); }
    public static Activate(this: void): void { GameRules.Addon = new GameMode(); }

    constructor() {
        teams.forEach(team=>GameRules.SetCustomGameTeamMaxPlayers(team,1));
        GameRules.SetShowcaseTime(0);
        GameRules.SetHeroSelectionTime(0);
        GameRules.SetPreGameTime(0);
        GameRules.SetHeroRespawnEnabled(false);
        const mode = GameRules.GetGameModeEntity();
        EngineDuel.install();
        mode.SetCustomGameForceHero('npc_dota_hero_wisp');
        mode.SetFogOfWarDisabled(true);
        mode.SetExecuteOrderFilter(event=>event.issuer_player_id_const < 0,this);
        ListenToGameEvent('npc_spawned', event=>{
            const npc = EntIndexToHScript(event.entindex) as CDOTA_BaseNPC | undefined;
            if (npc && npc.IsRealHero()) {
                npc.AddNoDraw();
                npc.AddNewModifier(npc,undefined,'modifier_invulnerable',{});
                npc.AddNewModifier(npc,undefined,'modifier_disarmed',{});
                const lobby = Entities.FindByName(undefined,'og_lobby');
                if (lobby) FindClearSpaceForUnit(npc,lobby.GetAbsOrigin(),true);
            }
        },undefined);
        CustomGameEventManager.RegisterListener('og_command',(source,data)=>{
            const player = this.fromSource(source);
            if (!player) return;
            const seat = this.seatFor(player.GetPlayerID());
            if (seat === undefined) return;
            const p = this.match.player(seat);
            if (!p) return;
            const request = parse(data);
            let code = this.rateLimit(seat) ? check(request,p.seq,p.rev) : 'busy';
            if (request && code === 'ok') {
                if (this.blocked || !p.connected || p.hp <= 0 || this.match.phase !== (request.kind === 'pick' ? 'selection' : 'prepare')) code='phase';
                else if (!this.match.act(seat,request)) {
                    const offer = request.kind === 'buy' ? card(p.offers[request.slot!-1]) : undefined;
                    const cost = request.kind === 'reroll' ? rollPrice(p) : offer?.price ?? 0;
                    if (request.kind === 'reroll' && p.shop.locked) code='locked';
                    else if (cost > p.economy.balance()) code='funds';
                    else if (offer && (p.build[offer.id] ?? 0) >= offer.maxLevel) code='max_level';
                    else if (offer && !p.build[offer.id] && Object.keys(p.build).length >= rules.buildLimit) code='full';
                    else code='unavailable';
                } else {
                    this.sendPrivate(seat,request.kind as OgKind);
                    if (request.kind === 'pick') this.camera(p,false);
                    this.publish();
                }
            }
            const result: OgResult = {...correlation(data),seq:p.seq,rev:p.rev,code};
            CustomGameEventManager.Send_ServerToPlayer(player,'og_result',result);
        });
        CustomGameEventManager.RegisterListener('og_sync',(source)=>{
            const player = this.fromSource(source);
            if (!player) return;
            const seat = this.seatFor(player.GetPlayerID());
            if (seat !== undefined && (this.syncAfter[seat] ?? -1) <= Time()) {
                this.syncAfter[seat]=Time()+0.5;
                this.sendPrivate(seat);
            }
        });
        publishCatalogue();
        this.publish();
        GameRules.GetGameModeEntity().SetContextThink('open_gladiators',()=>this.tick(),0.25);
    }

    public Reload(): void { publishCatalogue(); this.publish(); }

    private fromSource(source: EntityIndex): CDOTAPlayerController | undefined {
        for (let seat=0;seat<teams.length;seat++) {
            const id = this.controllers[seat];
            if (id !== undefined) {
                const player = PlayerResource.GetPlayer(id);
                if (player && player.entindex() === source) return player;
            }
        }
    }

    private seatFor(id: PlayerID): number | undefined {
        for (let seat=0;seat<teams.length;seat++) if (this.controllers[seat] === id) return seat;
    }

    private rateLimit(seat: number): boolean {
        const now = Time();
        if ((this.recent[seat] ?? -1) > now) return false;
        this.recent[seat] = now+0.12;
        return true;
    }

    private hostStart(now: number): void {
        if (!Combat.validateMap()) { this.blocked = true; this.publish(); return; }
        for (let id=0;id<24;id++) if (PlayerResource.IsValidPlayerID(id)) {
            const seat = teams.indexOf(PlayerResource.GetTeam(id));
            if (seat >= 0 && this.match.addHuman(seat)) this.controllers[seat]=id;
        }
        this.match.start();
        this.until = now+time.selection;
        this.match.seats().forEach(p=>{ this.camera(p,false); this.sendPrivate(p.id); });
        this.publish();
    }

    private tick(): number | undefined {
        if (this.blocked || this.match.phase === 'finished') return;
        const now = GameRules.GetGameTime();
        if (this.match.phase === 'lobby') {
            if (GameRules.State_Get() === GameState.GAME_IN_PROGRESS) this.hostStart(now);
            return 0.25;
        }
        if (now >= this.lastSync) {
            for (const p of this.match.seats()) {
                const id = this.controllers[p.id];
                if (id !== undefined) {
                    const connected = PlayerResource.GetConnectionState(id) === ConnectionState.CONNECTED;
                    if (connected !== p.connected) {
                        this.match.setConnected(p.id,connected);
                        if (connected) {
                            this.camera(p, this.match.phase === 'battle');
                            this.sendPrivate(p.id);
                        }
                        this.publish();
                    }

                }
            }
            this.lastSync = now+2;
        }
        if (this.match.phase === 'battle') {
            this.combat.step(now,now >= this.until,(duel,who)=>{ this.match.resolve(duel,who); });
            this.live();
            if (this.match.advance()) {
                this.match.seats().forEach(p=>this.camera(p,false));
                this.combat.clear();
                this.publishHistory();
                this.match.seats().forEach(p=>this.sendPrivate(p.id));
                if (this.match.winner !== undefined) {
                    this.until = now;
                } else this.until = now+time.prepare;
                this.publish();
                if (this.match.winner !== undefined) GameRules.SetGameWinner(teams[this.match.winner]);
            }
        } else if (now >= this.until) {
            this.match.advance();
            // 锻造回合结束后直接进入下一轮准备
            if (this.wasBattle() && this.match.duels.length > 0) {
                this.until = now+time.battle;
                if (!this.combat.begin(this.match.duels,id=>this.match.player(id),this.match.round)) this.blocked = true;
                if (!this.blocked) this.match.seats().forEach(p=>this.camera(p,true));
            } else {
                this.until = now+time.prepare;
                this.match.seats().forEach(p=>this.camera(p,false));
            }
            this.publish();
            this.match.seats().forEach(p=>this.sendPrivate(p.id));
        }
        return 0.25;
    }

    private wasBattle(): boolean { return this.match.phase === 'battle'; }

    private camera(p: Seat, fight: boolean): void {
        const id = this.controllers[p.id];
        if (id === undefined) return;
        const preview=this.previews[p.id];
        if (fight || this.match.winner !== undefined) {
            PlayerResource.SetCameraTarget(id,undefined);
            if (preview) removeActor(preview.unit);
            delete this.previews[p.id];
            return;
        }
        if (preview && preview.hero === p.hero && !preview.unit.IsNull()) {
            PlayerResource.SetCameraTarget(id,preview.unit);
            return;
        }
        const lobby=Entities.FindByName(undefined,'og_lobby');
        const center=lobby?.GetAbsOrigin();
        const unit=center && p.hero !== '' && p.hp > 0
            ? Combat.lobbyPreview(p.hero,Vector(center.x+(p.id%4-1.5)*155,center.y+(p.id<4 ? 35 : 245),center.z),teams[p.id])
            : undefined;
        this.previews[p.id]=unit !== undefined ? {hero:p.hero,unit} : undefined;
        PlayerResource.SetCameraTarget(id,unit ?? PlayerResource.GetSelectedHeroEntity(id));
        if (preview) removeActor(preview.unit);
    }

    private opponent(id:number): number {
        if (this.match.phase !== 'battle') return -2;
        for (const duel of this.match.duels) {
            if (duel.a === id) return duel.b ?? -1;
            if (duel.b === id) return duel.a;
        }
        return -2;
    }

    private live(): void {
        for (const p of this.match.seats()) {
            const pid=this.controllers[p.id];
            if (pid === undefined || !p.connected) continue;
            const player=PlayerResource.GetPlayer(pid);
            if (!player) continue;
            const data: OgLive={round:this.match.round,fighters:{}};
            for (const id of [p.id,this.opponent(p.id)]) {
                if (id >= 0) {
                    const view=this.combat.view(id);
                    if (view) data.fighters[id+1]=view;
                }
            }
            CustomGameEventManager.Send_ServerToPlayer(player,'og_live',data);
        }
    }

    private publish(): void {
        const payload: OgPublic = {phase:this.blocked ? 'blocked' : this.match.phase,round:this.match.round,ends:this.until,winner:this.match.winner??-1,players:{},active:{}};
        if (payload.phase==='battle') payload.arenas=indexed(this.combat.cameraViews());
        for (const school of this.match.active) payload.active[school]=1;
        const risk=this.match.phase==='prepare' || this.match.phase==='battle' ? potentialLoss(this.match.round) : 0;
        this.match.standings().forEach((p,i)=>{
            const opponent=this.opponent(p.id);
            const build:Record<string,number>={};
            for (const key of Object.keys(p.build)) build[key]=p.build[key]!;
            const pid=this.controllers[p.id];
            const name=pid!==undefined && typeof PlayerResource.GetPlayerName==='function' ? PlayerResource.GetPlayerName(pid) : undefined;
            let streak=0;
            for (let j=this.match.history.length-1;j>=0;j--) {
                const result=this.match.history[j];
                if (result.a!==p.id && result.b!==p.id) continue;
                const won=result.victor===p.id;
                if ((streak>0 && !won) || (streak<0 && won)) break;
                streak+=won ? 1 : -1;
            }
            payload.players[p.id+1]={...loadoutView(p),name,streak,rank:i+1,opponent,strategy:p.bot?p.strategy:'',
                id:p.id,hero:p.hero,hp:p.hp,wins:p.wins,losses:p.losses,bot:p.bot?1:0,connected:p.connected?1:0,
                gold:p.economy.balance(),ready:p.ready?1:0,level:p.progression.gladiatorLevel,build,
                loss:p.hp<=0 || (this.match.phase==='battle' && opponent===-2) ? 0 : risk};
        });
        CustomNetTables.SetTableValue('og_match','state',payload);
    }

    private publishHistory(): void {
        const payload: OgHistory = {rounds:{}};
        this.match.history.slice(-24).forEach((r,i)=>payload.rounds[i+1]={round:r.round,a:r.a,b:r.b??-1,winner:r.victor??-2});
        CustomNetTables.SetTableValue('og_match','history',payload);
    }

    private sendPrivate(id: number, operation?: OgKind): void {
        const pid = this.controllers[id];
        const p = this.match.player(id);
        if (pid === undefined || !p) return;
        const player = PlayerResource.GetPlayer(pid);
        if (!player) return;
        const base=this.versions[id] ?? 0;
        const version=base+1;
        this.versions[id]=version;
        const payload: OgPrivate = {
            ...loadoutView(p),round:this.match.round,ready:p.ready?1:0,
            finalStats:this.match.phase==='finished' ? this.combat?.totals(p.id) : undefined,
            choice:p.choice ? {...p.choice,options:indexed(p.choice.options)} : undefined,
            id,hero:p.hero,gold:p.economy.balance(),seq:p.seq,rev:p.rev,altar:p.altar??'',version,ledger:{},
            bank:p.economy.preview(),locked:p.shop.locked ? 1 : 0,progression:p.progression,
            slots:rules.slots,reroll:rollPrice(p),offers:{},build:{},owned:{}
        };
        p.economy.log().slice(-16).forEach(({round,source,delta},i)=>payload.ledger[i+1]={round,source,delta});
        p.offers.forEach((key,i)=>{
            const c=card(key);
            if (c) {
                const {tags,maxLevel,price,rarity,school,kind,effect,value,cooldown,mana,range,descriptionToken,icon,direction,scalePerRank}=c;
                payload.offers[i+1]={key,tags:indexed(tags),maxLevel,price,rarity,school,kind,effect,value,cooldown,mana,range,descriptionToken,icon,direction,
                    growth:effect!=='native' ? scalePerRank : undefined};
            }
        });
        for (const key of Object.keys(p.build)) {
            payload.build[key]=p.build[key]!;
            const c=card(key);
            if (c) payload.owned[key]={key,effect:c.effect,maxLevel:c.maxLevel,sell:Math.floor(c.price*rules.sellRatio)};
        }
        // 空值无法通过增量包清除旧选项
        if (!operation || base === 0 || p.choice || operation==='sell' || operation==='gear' || operation==='artifact' || operation==='talent' || operation==='craft') {
            CustomGameEventManager.Send_ServerToPlayer(player,'og_private',payload);
            return;
        }
        const changes: Partial<OgPrivate> = {ready:payload.ready,reroll:payload.reroll};
        if (operation === 'pick') changes.hero=p.hero;
        else if (operation === 'altar') { changes.altar=payload.altar; changes.progression=p.progression; }
        else if (operation !== 'ready') {
            changes.locked=payload.locked;
            if (operation !== 'lock' && operation !== 'unlock') {
                changes.gold=payload.gold;
                changes.bank=payload.bank;
                changes.ledger=payload.ledger;
                changes.offers=payload.offers;
                if (operation !== 'reroll') {
                    changes.build=payload.build;
                    changes.owned=payload.owned;
                    changes.progression=payload.progression;
                }
            }
        }
        CustomGameEventManager.Send_ServerToPlayer(player,'og_delta',{base,version,seq:p.seq,rev:p.rev,changes});
    }
}