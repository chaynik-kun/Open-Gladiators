import type {Seat} from './match';
import {Binding,Reward} from './p5';
import {card} from './catalog';
import {gear,artifacts,profiles} from './loot';
export function rewards(p:Seat):Reward[] {
    const profile=profiles[p.hero];
    return [...gear.filter(x=>p.gear?.includes(x.id)),...artifacts.filter(x=>p.artifacts?.includes(x.id)),
        ...(profile?.talents.filter(x=>p.talents?.includes(x.id)) ?? [])];
}
export function loadout(p:Seat):Binding[] {
    const profile=profiles[p.hero];
    const result:Binding[]=[];
    for (const id of Object.keys(p.build).sort()) {
        const c=card(id);
        if (c?.runes && (p.build[id]??0)>0) result.push({id,runes:c.runes,rank:p.build[id]!,scalePerRank:c.scalePerRank});
    }
    const perks=rewards(p);
    if (profile !== undefined && p.talents !== undefined) perks.push(profile.passive,profile.ultimate);
    for (const item of perks) if (item.runes.length>0) result.push({id:item.id,runes:item.runes,rank:1,scalePerRank:0});
    if (p.custom) result.push({id:'custom',runes:[p.custom],rank:1,scalePerRank:0});
    return result;
}
