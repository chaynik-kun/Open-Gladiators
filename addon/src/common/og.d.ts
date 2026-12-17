type OgKind = 'pick' | 'altar' | 'buy' | 'sell' | 'lock' | 'unlock' | 'reroll';
type OgCode = 'ok' | 'invalid' | 'stale_seq' | 'stale_rev' | 'busy' | 'phase' | 'funds' | 'locked' | 'unavailable' | 'full' | 'max_level';
interface OgCommand {kind: OgKind; seq: number; key?: string; slot?: number; rev?: number}
interface OgResult {kind: OgKind | 'invalid'; requestSeq: number; seq: number; rev: number; code: OgCode}
interface OgStats { hp:number; maxHp:number; shield:number; effects:Record<number,string>; procs:number; damage:number; taken:number; healing:number; absorbed:number }
interface OgLive { round:number; fighters:Record<number,OgStats> }
interface OgEntry { round:number; source:string; delta:number }
interface OgPlayer { rank:number; opponent:number; strategy:string; id: number; hero: string; hp: number; wins: number; losses: number; bot: number; connected: number }
interface OgPublic { active: Record<string,number>; phase: string; round: number; ends: number; winner: number; players: Record<number, OgPlayer> }
interface OgOwned { key: string; effect: string; maxLevel: number; sell: number }
interface OgCard { key: string; tags: Record<number,string>; maxLevel: number; price: number; rarity: number; school: string; kind: string; effect: string; value: number; cooldown: number; mana: number; range: number }
interface OgProgression {
    gladiatorLevel: number;
    levels: Record<string,number>;
    bonuses: Record<string,number>;
    rarities: Record<string,number>;
    next: Record<string,number | undefined>;
}
interface OgPrivate {
    progression: OgProgression; bank: number; locked: number; slots: number; reroll: number;
    owned: Record<string,OgOwned>;
    id: number; hero: string; gold: number; seq: number; rev: number; altar: string; offers: Record<number, OgCard>; build: Record<string, number>; version:number; ledger:Record<number,OgEntry> }
interface OgDelta { base:number; version:number; seq:number; rev:number; changes:Partial<OgPrivate> }
interface OgRecent { round: number; a: number; b: number; winner: number }
interface OgHistory { rounds: Record<number, OgRecent> }
interface OgGladiator { id: string; hp: number; attack: number; speed: number; range: number; school: string }
interface OgCatalogue { heroes: Record<number, OgGladiator> }
interface CustomGameEventDeclarations {
    og_command: OgCommand;
    og_result: OgResult;
    og_delta: OgDelta;
    og_live: OgLive;
    og_sync: {};
    og_private: OgPrivate;
}
interface CustomNetTableDeclarations {
    og_match: {state: OgPublic; history: OgHistory; catalogue: OgCatalogue};
}
