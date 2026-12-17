import { Card, School, rules } from './catalog';

export type BotPolicy = 'aggressive' | 'economic' | 'balanced' | 'mono-school' | 'hybrid';
export type LegalAction = 'buy' | 'sell' | 'reroll' | 'lock';

export interface BotOffer {
    readonly slot: number;
    readonly card: Card;
}

export interface BotOwnedCard {
    readonly id: string;
    readonly count: number;
    readonly card: Card;
}

export interface BotSnapshot {
    readonly threats?: readonly string[];
    readonly gold: number;
    readonly round: number;
    readonly locked: boolean;
    readonly activeSchool: School;
    readonly offers: readonly BotOffer[];
    readonly owned: readonly BotOwnedCard[];
}

export type BotAction =
    | { readonly kind: 'buy'; readonly slot: number }
    | { readonly kind: 'sell'; readonly id: string }
    | { readonly kind: 'reroll' }
    | { readonly kind: 'lock' };

function affordable(snapshot: BotSnapshot, card: Card): boolean {
    return card.price <= snapshot.gold;
}

function score(policy: BotPolicy, offer: BotOffer, snapshot: BotSnapshot): number {
    const card = offer.card;
    const schoolMatch = card.tags.includes(snapshot.activeSchool) ? 1 : 0;
    const hybrid = card.tags.length > 1 ? 1 : 0;
    const repeatRank=snapshot.owned.find(x=>x.id===card.id)?.count??0;
    const counter=card.runes?.some(x=>
        (x.op==='antiheal' && snapshot.threats?.some(t=>t==='heal'||t==='mend'||t==='leech')) ||
        (x.op==='dispel' && snapshot.threats?.includes('shield')) ||
        (x.op==='purge' && snapshot.threats?.includes('poison')));
    const value = card.value + card.rarity * 20 + (counter?60:0) + repeatRank*12 +
        (snapshot.threats!==undefined ? (card.rarity-1)*300+schoolMatch*80 : 0);
    if (policy === 'aggressive') return value * 100 - card.price;
    if (policy === 'economic') return value * 1000 / card.price - card.price;
    if (policy === 'mono-school') return schoolMatch * 100000 + value;
    if (policy === 'hybrid') return hybrid * 100000 + schoolMatch * 10000 + value;
    const repeat = snapshot.owned.some(x=>x.id===card.id) ? 15 : 0;
    return (value + repeat + schoolMatch * 5) * 100 - card.price;
}

function bestOffer(policy: BotPolicy, snapshot: BotSnapshot): BotOffer | undefined {
    let best: BotOffer | undefined;
    let bestScore = -Infinity;
    for (const offer of snapshot.offers) {
        if (!affordable(snapshot, offer.card)) continue;
        const current = score(policy, offer, snapshot);
        if (best === undefined || current > bestScore ||
            (current === bestScore && offer.slot < best.slot)) {
            best = offer;
            bestScore = current;
        }
    }
    return best;
}

function sellCandidate(policy: BotPolicy, snapshot: BotSnapshot): BotOwnedCard | undefined {
    let candidate: BotOwnedCard | undefined;
    for (const owned of snapshot.owned) {
        if (owned.count <= 0) continue;
        if (candidate === undefined || score(policy, {slot: 0, card: owned.card}, snapshot) <
            score(policy, {slot: 0, card: candidate.card}, snapshot) ||
            (owned.id < candidate.id && score(policy, {slot: 0, card: owned.card}, snapshot) ===
                score(policy, {slot: 0, card: candidate.card}, snapshot))) candidate = owned;
    }
    return candidate;
}

export function decide(policy: BotPolicy, snapshot: BotSnapshot, action: LegalAction): BotAction | undefined {
    if (action !== 'buy' && action !== 'sell' && action !== 'reroll' && action !== 'lock') return undefined;
    if (action === 'buy') {
        const offer = bestOffer(policy, snapshot);
        return offer === undefined ? undefined : {kind: 'buy', slot: offer.slot};
    }
    if (action === 'sell') {
        const candidate = sellCandidate(policy, snapshot);
        return candidate === undefined ? undefined : {kind: 'sell', id: candidate.id};
    }
    if (action === 'reroll') {
        const reserve = policy === 'economic' ? rules.reroll * 3 : rules.reroll;
        return snapshot.locked || snapshot.gold < reserve || snapshot.offers.length > 0 ? undefined : {kind: 'reroll'};
    }
    if (snapshot.locked) return undefined;
    return {kind: 'lock'};
}