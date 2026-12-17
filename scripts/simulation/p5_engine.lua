package.path = (os.getenv('OG_SIM_LUA') or 'game/scripts/vscripts') .. '/?.lua;../scripts/simulation/?.lua;' .. package.path
local battle = require('headless')()
local function run(round, builds, custom, gear)
    local match={round=round,duels={}}
    local results={}
    function match:player(id)
        return {id=id,hero='sven',build=builds[id],gear=gear and gear[id],custom=custom and custom[id]}
    end
    function match:resolve(id)
        local duel=self.duels[id]
        assert(not duel.done)
        duel.done=true
        return true
    end
    for i=1,#builds,2 do
        match.duels[#match.duels+1]={id=#match.duels+1,a=i,b=i+1,done=false}
    end
    battle(match,function(kind,data)
        assert(kind=='duel' and match.duels[data.id].done)
        results[data.id]=data
    end)
    assert(#results==#match.duels)
    return results
end

local results=run(2,{
    {sentinel=1,granite_plate=3},{igneous_edge=3},
    {gale=1,cinder=1},{kelp_mail=5},
    {sven_storm_bolt=1},{granite_plate=4},
    {lina_light_strike_array=1},{granite_plate=4},
    {slardar_slithereen_crush=1},{granite_plate=4},
    {igneous_edge=10},{},
    {igneous_edge=10},{},
    {granite_plate=4},{granite_plate=4},
},{
    [12]={trigger='start',op='save',amount=25},
    [14]={trigger='start',op='revive',amount=300},
    [15]={trigger='start',op='poison',amount=25,duration=3},
})
assert(results[1].combat.summon>0 and results[1].adapter.summons>0)
local active=results[2]
assert(active.adapter.stunned_ticks>0 and active.combat.mana>0)
assert(active.adapter.mana_spent>100 and active.adapter.mana_spent<=100+active.combat.mana)
assert(active.casts_by_source.cinder>=2 and active.casts_by_source.cinder<=1+math.floor(active.duration/4))
for i,id in ipairs({'sven_storm_bolt','lina_light_strike_array','slardar_slithereen_crush'}) do
    local d=results[i+2]
    assert(d.stock_casts[id]>=2 and d.adapter.stunned_ticks>0 and d.combat.ability>0,id)
    assert(not d.combat.summon and not d.combat.periodic)
end
assert(results[6].combat.saves==1 and results[6].combat.prevented>0)
assert(results[7].combat.revives==1 and results[7].duration>results[6].duration)
assert(results[8].combat.periodic>0 and results[8].duration==32)

local extra=run(3,{{},{},{},{}},{
    [1]={trigger='start',op='illusion',amount=100,duration=5},
    [3]={trigger='start',op='haste',amount=0.5,duration=20},
})
assert(extra[1].combat.illusion>0 and extra[1].adapter.illusions==1)
assert(extra[2].damage_a>extra[2].damage_b)
local equipped=run(4,{{},{}},nil,{{'gear_plumb_spear'}})[1]
assert(equipped.casts_by_source.gear_plumb_spear>=2 and equipped.combat.item>0)
for _,c in ipairs(require('og.catalog').cards) do
    if c.effect=='native' then
        local spell=run(5,{{[c.id]=1},{granite_plate=2}})[1]
        assert(spell.stock_casts[c.id] and spell.adapter.mana_spent>0,c.id)
    end
end
