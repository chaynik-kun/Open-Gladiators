import { rules } from './catalog';
import { craft } from './p5';
import { Request } from './match';

export function parse(value: unknown): Request | undefined {
    if (typeof value !== 'object' || value === null) return;
    const r = value as Record<string, unknown>;
    if (!integer(r.seq, 1, 999999999)) return;
    if (r.kind === 'buy' && integer(r.slot, 1, rules.slots) && integer(r.rev, 1, 999999999)) {
        return {kind:r.kind,seq:r.seq,slot:r.slot,rev:r.rev};
    }
    if ((r.kind === 'ready' || r.kind === 'reroll' || r.kind === 'lock' || r.kind === 'unlock') && integer(r.rev, 1, 999999999)) return {kind:r.kind,seq:r.seq,rev:r.rev};
    if ((r.kind === 'pick' || r.kind === 'sell' || r.kind === 'altar' || r.kind === 'gear' || r.kind === 'artifact' || r.kind === 'talent' || r.kind === 'craft') && typeof r.key === 'string' && r.key.length > 0 && r.key.length <= 32) {
        if (r.kind !== 'pick' && r.kind !== 'altar') {
            if (r.kind === 'craft' && !craft(r.key)) return;
            if (!integer(r.rev, 1, 999999999)) return;
            return {kind:r.kind,seq:r.seq,key:r.key,rev:r.rev};
        }
        return {kind:r.kind,seq:r.seq,key:r.key};
    }
}

function integer(v: unknown, min: number, max: number): v is number {
    return typeof v === 'number' && v >= min && v <= max && Math.floor(v) === v;
}

export function decideDuel(a: number, b: number, expired: boolean): 'ongoing' | 'a' | 'b' | 'draw' {
    if (a <= 0 || b <= 0) return a <= 0 && b <= 0 ? 'draw' : a > 0 ? 'a' : 'b';
    if (!expired) return 'ongoing';
    if (Math.abs(a-b) <= 5) return 'draw';
    return a > b ? 'a' : 'b';
}

export function check(r: Request | undefined, seq: number, rev: number): OgCode {
    if (!r) return 'invalid';
    if (r.seq <= seq) return 'stale_seq';
    if (r.rev !== undefined && r.rev !== rev) return 'stale_rev';
    return 'ok';
}

export function correlation(data: OgCommand): Pick<OgResult,'kind' | 'requestSeq'> {
    const kind=data.kind;
    const known=kind==='buy' || kind==='sell' || kind==='lock' || kind==='unlock' || kind==='reroll' || kind==='pick' || kind==='altar' ||
        kind==='gear' || kind==='artifact' || kind==='talent' || kind==='ready' || kind==='craft';
    return {kind:known ? kind : 'invalid',requestSeq:integer(data.seq,1,999999999) ? data.seq : 0};
}