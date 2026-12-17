interface OgPlayer { id: number; hero: string; hp: number; wins: number; losses: number; bot: number; connected: number }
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
    id: number; hero: string; gold: number; seq: number; rev: number; altar: string; offers: Record<number, OgCard>; build: Record<string, number>; accepted: number }
interface OgRecent { round: number; a: number; b: number; winner: number }
interface OgHistory { rounds: Record<number, OgRecent> }
interface OgGladiator { id: string; hp: number; attack: number; speed: number; range: number; school: string }
interface OgCatalogue { heroes: Record<number, OgGladiator> }
interface CustomGameEventDeclarations {
    og_command: {kind: string; seq: number; key?: string; slot?: number; rev?: number};
    og_sync: {};
    og_private: OgPrivate;
}
interface CustomNetTableDeclarations {
    og_match: {state: OgPublic; history: OgHistory; catalogue: OgCatalogue};
}
