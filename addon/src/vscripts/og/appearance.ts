import { hero } from './catalog';

interface Look { model:string; wearables:string[]; portrait?:string }
function stock(dir:string, body:string, ...parts:string[]): Look {
    const path=(file:string)=>`models/heroes/${dir}/${file}.vmdl`;
    const portrait=dir==='tiny_01' ? 'tiny' : dir==='drow' ? 'drow_ranger' : dir;
    return {model:path(body),wearables:parts.map(path),portrait};
}
const base: Record<string,Look> = {
    sven:stock('sven','sven','sven_sword','sven_mask','sven_shoulder','sven_gauntlet','sven_belt'),
    axe:stock('axe','axe','axe_weapon','axe_armor','axe_belt'),
    tiny:stock('tiny_01','tiny_01'),
    lina:stock('lina','lina','lina_head','lina_neck','lina_arms','lina_belt'),
    ember_spirit:stock('ember_spirit','ember_spirit','weapon1','weapon2','head','arm','back','belt','shoulder'),
    dragon_knight:stock('dragon_knight','dragon_knight','weapon','shield','helmet','shoulders','bracers','skirt'),
    drow_ranger:stock('drow','drow_base','drow_weapon','drow_cape','drow_haircowl','drow_quiver','drow_armor','drow_bracer','drow_legs'),
    windrunner:stock('windrunner','windrunner','windrunner_bow','windrunner_quiver','windrunner_cape','windrunner_head','windrunner_shoulderpads'),
    razor:stock('razor','razor','razor_weapon','razor_armor','razor_bracers','razor_head','razor_robe'),
    tidehunter:stock('tidehunter','tidehunter','tidehunter_anchor','tidehunter_belt','tidehunter_bracer'),
    slardar:stock('slardar','slardar','slardar_weapon','slardar_arms','slardar_back'),
    morphling:stock('morphling','morphling'),
};
const styles = {
    ember:['ember_spirit','lina'], stone:['dragon_knight','drow_ranger'],
    storm:['sven','windrunner'], tide:['slardar','morphling'],
};
const equipped = new Map<CBaseEntity,CBaseEntity[]>();

export function look(id:string):Look | undefined {
    if (base[id] !== undefined) return base[id];
    const info = hero(id);
    if (info) return base[styles[info.school][info.range > 200 ? 1 : 0]];
}

function clearParts(unit:CBaseEntity):void {
    for (const part of equipped.get(unit) ?? []) if (!part.IsNull()) UTIL_Remove(part);
    equipped.delete(unit);
}

export function applyLook(unit:CDOTA_BaseNPC, appearance:Look):void {
    clearParts(unit);
    unit.SetModel(appearance.model);
    unit.SetOriginalModel(appearance.model);
    if (typeof SpawnEntityFromTableSynchronous !== 'function') return;
    const parts:CBaseEntity[]=[];
    equipped.set(unit,parts);
    for (const model of appearance.wearables) {
        const part=SpawnEntityFromTableSynchronous('prop_dynamic', {model,solid:0});
        if (part !== undefined && !part.IsNull()) {
            parts.push(part);
            part.FollowEntity(unit,true);
        }
    }
}

export function removeActor(unit:CDOTA_BaseNPC):void {
    clearParts(unit);
    if (!unit.IsNull()) UTIL_Remove(unit);
}
