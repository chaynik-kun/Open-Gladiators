type OgKind = 'pick' | 'altar' | 'buy' | 'sell' | 'lock' | 'unlock' | 'reroll' | 'gear' | 'artifact' | 'talent' | 'ready' | 'craft';
type OgCode = 'ok' | 'invalid' | 'stale_seq' | 'stale_rev' | 'busy' | 'phase' | 'funds' | 'locked' | 'unavailable' | 'full' | 'max_level';
interface OgCommand {kind: OgKind; seq: number; key?: string; slot?: number; rev?: number}
interface OgResult {kind: OgKind | 'invalid'; requestSeq: number; seq: number; rev: number; code: OgCode}
interface OgDamageMix { physical:number; magical:number; pure:number; ability:number; item:number; summon:number }
interface OgAttributes { mana?:number; maxMana?:number; attack?:number; attackSpeed?:number; armor?:number; baseMagicResist?:number; crit:number; evasion:number; lifesteal:number }
interface OgArenaView { a:number; b:number; x:number; y:number; z:number }
interface OgBattleTotals { damageMix?:OgDamageMix; procs:number; damage:number; taken:number; healing:number; absorbed:number }
interface OgStats extends OgBattleTotals { attributes?:OgAttributes; hp:number; maxHp:number; shield:number; effects:Record<number,string> }
interface OgLive { round:number; fighters:Record<number,OgStats> }
interface OgEntry { round:number; source:string; delta:number }
type OgList<T> = Record<number,T>;
interface OgRune { trigger:string; op:string; amount:number; duration?:number; cd?:number; limit?:number }
interface OgReward { id:string; en:string; ru:string; descEn:string; descRu:string; icon:string }
interface OgProfile { portrait?:string; en:string; ru:string; passive:OgReward; ultimate:OgReward; talents:OgList<OgReward> }
interface OgPage { entries:OgList<OgReward> }
interface OgLoadout { gear:OgList<string>; artifacts:OgList<string>; talents:OgList<string>; custom?:OgRune }
interface OgPlayer extends OgLoadout { name?:string; streak?:number; gold:number; loss:number; ready:number; level:number; build:Record<string,number>; rank:number; opponent:number; strategy:string; id: number; hero: string; hp: number; wins: number; losses: number; bot: number; connected: number }
interface OgPublic { arenas?:OgList<OgArenaView>; active: Record<string,number>; phase: string; round: number; ends: number; winner: number; players: Record<number, OgPlayer> }
interface OgOwned { key: string; effect: string; maxLevel: number; sell: number }
interface OgCard { direction?:string; growth?:number; descriptionToken?:string; icon?:string; key: string; tags: Record<number,string>; maxLevel: number; price: number; rarity: number; school: string; kind: string; effect: string; value: number; cooldown: number; mana: number; range: number }
interface OgProgression {
    gladiatorLevel: number;
    levels: Record<string,number>;
    bonuses: Record<string,number>;
    rarities: Record<string,number>;
    next: Record<string,number | undefined>;
}
interface OgPrivate extends OgLoadout {
    ready:number; round:number; finalStats?:OgBattleTotals;
    choice?:{kind:'gear'|'artifact'|'talent'; options:OgList<string>; round:number};
    progression: OgProgression; bank: number; locked: number; slots: number; reroll: number;
    owned: Record<string,OgOwned>;
    id: number; hero: string; gold: number; seq: number; rev: number; altar: string; offers: Record<number, OgCard>; build: Record<string, number>; version:number; ledger:Record<number,OgEntry> }
interface OgDelta { base:number; version:number; seq:number; rev:number; changes:Partial<OgPrivate> }
interface OgRecent { round: number; a: number; b: number; winner: number }
interface OgHistory { rounds: Record<number, OgRecent> }
interface OgGladiator { id: string; hp: number; attack: number; speed: number; range: number; school: string }
interface OgCatalogue {
    heroes:OgList<OgGladiator>; pages:{gear:number; artifact:number};
    triggers:OgList<string>; operations:OgList<string>; recipes:Record<string,OgRune>;
    thresholds:OgList<number>; craftRound:number; talentLevel:number;
    schools?:OgList<string>; directions?:OgList<string>; pve?:OgList<number>; boss?:number;
    schoolBonuses?:Record<string,{stat:string;value:number}>; buildLimit?:number;
}
interface CustomGameEventDeclarations {
    og_command: OgCommand;
    og_result: OgResult;
    og_delta: OgDelta;
    og_live: OgLive;
    og_sync: {};
    og_private: OgPrivate;
}
interface CustomNetTableDeclarations {
    og_match: {state: OgPublic; history: OgHistory; catalogue: OgCatalogue;
        [key:`profile_${string}`]:OgProfile;
        [key:`gear_${number}` | `artifact_${number}`]:OgPage;
    };
}