package.path = (os.getenv('OG_UI_LUA') or './game/scripts/vscripts') .. '/?.lua;' .. package.path
local now, think, winner, spawned, removed, peak, markers = 0, nil, nil, 0, 0, 0, true
local listeners, tables, private = {}, {}, {}
local noop = function() end
DOTA_TEAM_GOODGUYS, DOTA_TEAM_BADGUYS = 2, 3
for i=1,6 do _G['DOTA_TEAM_CUSTOM_'..i] = i+5 end
DOTA_GAMERULES_STATE_GAME_IN_PROGRESS = 10
DOTA_CONNECTION_STATE_CONNECTED = 2
DAMAGE_TYPE_MAGICAL = 2
ACT_DOTA_CAST_ABILITY_1 = 1510
local engine = setmetatable({SetContextThink=function(_,_,cb) think=cb end}, {__index=function() return noop end})
GameRules = setmetatable({GetGameModeEntity=function() return engine end, GetGameTime=function() return now end, State_Get=function() return 10 end, SetGameWinner=function(_,team) winner=team end}, {__index=function() return noop end})
local function controller(id, entity)
    return {GetPlayerID=function() return id end,entindex=function() return entity end}
end
local players = {[7]=controller(7,171),[13]=controller(13,172)}
local connected, cameras = {[7]=true,[13]=true}, {}
PlayerResource = {IsValidPlayerID=function(_,id) return players[id] ~= nil end,GetTeam=function(_,id) return id==7 and 8 or 2 end,GetPlayer=function(_,id) return players[id] end,GetConnectionState=function(_,id) return connected[id] and 2 or 3 end,SetCameraTarget=function(_,id,target) cameras[id]=target end}
PlayerResource.GetSelectedHeroEntity=noop
local results,live,snapshots={},{},{}
CustomGameEventManager = {RegisterListener=function(_,name,event) listeners[name]=event end,Send_ServerToPlayer=function(_,who,event,data)
    local id=who:GetPlayerID()
    if event=='og_result' then results[id]=data
    elseif event=='og_live' then live[id]=data
    elseif event=='og_private' then private[id]=data; snapshots[id]=(snapshots[id] or 0)+1
    else
        assert(event=='og_delta' and private[id].version==data.base and data.version==data.base+1)
        for k,v in pairs(data.changes) do private[id][k]=v end
        private[id].version,private[id].seq,private[id].rev=data.version,data.seq,data.rev
    end
end}
CustomNetTables = {SetTableValue=function(_,_,key,data) tables[key]=data end}
Entities = {FindByName=function(_,_,name)
    if not markers then return nil end
    local arena, side = name:match('og_arena_(%d+)_([ab])')
    return {GetAbsOrigin=function() return {x=(tonumber(arena) or 0)*3000+(side=='b' and 480 or 0),y=0,z=0} end}
end}
Time=function() return now end
RandomInt=function() return 441 end
Vector=function(x,y,z) return {x=x,y=y,z=z} end
ListenToGameEvent=noop
FindClearSpaceForUnit=noop
UTIL_Remove=function(target) assert(not target.removed);target.removed=true;removed=removed+1 end
local precached = {}
PrecacheResource=function(kind,path) if kind=='model' then precached[path]=true end end
PrecacheUnitByNameSync=noop
local spells, lastDamage = 0, nil
local nativeOrders = {}
local units = {}
local filter
ApplyDamage=function(data)
    local t=data.victim
    local event={entindex_attacker_const=data.attacker:entindex(),entindex_victim_const=t:entindex(),damage=data.damage,damagetype_const=data.damage_type}
    if not filter(event) then return 0 end
    data.damage=event.damage
    lastDamage=data; spells=spells+1
    t.hp=math.max(0,t.hp-math.ceil(data.damage))
    return data.damage
end
CreateUnitByName=function(name,at,_,_,_,team)
    spawned=spawned+1; peak=math.max(peak,spawned-removed)
    local unit={name=name,pos=at,hp=100,max=100,mana=100,armor=2,attack=50,attacks=0,retreat=false,stunned=false,removed=false,stops=0,gesture=false,modifier=false}
    units[spawned]=unit
    local index=spawned
    unit.entindex=function() return index end
    unit.GetLevel=function(u) return rawget(u,'level') or 1 end
    unit.CreatureLevelUp=function(u, n) u.level=u:GetLevel()+n end
    unit.GetHealth=function(u) return u.hp end
    unit.GetMaxHealth=function(u) return u.max end
    unit.SetModel=function(u,m) u.model=m end
    unit.SetOriginalModel=function(u,m) u.originalModel=m end
    unit.GetAbsOrigin=function(u) return u.pos end
    unit.GetTeamNumber=function() return team end
    unit.GetHealthPercent=function(u) return u.hp*100/u.max end
    unit.GetMana=function(u) return u.mana end
    unit.GetMaxMana=function(u) return rawget(u,'maxMana') or 100 end
    unit.SetMaxMana=function(u,m) u.maxMana=m end
    unit.IsAlive=function(u) return u.hp>0 end
    unit.IsNull=function(u) return u.removed end
    unit.IsStunned=function(u) return u.stunned end
    unit.IsSilenced=function(u) return u.silenced == true end
    unit.AddAbility=function(u,name)
        local ability={name=name,level=0,busy=false,ready=true}
        ability.SetLevel=function(a,l) a.level=l end
        ability.GetAbilityName=function(a) return a.name end
        ability.IsNull=function() return false end
        ability.IsInAbilityPhase=function(a) return a.busy end
        ability.IsFullyCastable=function(a) return a.ready end
        ability.GetEffectiveCastRange=function() return 600 end
        ability.GetCastPoint=function() return 0.3 end
        ability.GetManaCost=function(_,level) assert(level==ability.level-1);return 135 end
        ability.GetSpecialValueFor=function(_,key) assert(key=='crush_radius');return 350 end
        u.nativeAbility=ability
        return ability
    end
    unit.CastAbilityOnTarget=function(u,t,a)
        nativeOrders[#nativeOrders+1]={caster=u,target=t,ability=a}
        a.ready=false
        a.busy=true
    end
    unit.CastAbilityOnPosition=function(u,p,a)
        nativeOrders[#nativeOrders+1]={caster=u,point=p,ability=a}
        a.ready=false
    end
    unit.CastAbilityNoTarget=function(u,a)
        nativeOrders[#nativeOrders+1]={caster=u,centered=true,ability=a}
        a.ready=false
    end
    unit.GetPhysicalArmorBaseValue=function(u) return u.armor end
    unit.SetPhysicalArmorBaseValue=function(u,armor) u.armor=armor end
    unit.SetMana=function(u,m) u.mana=m end
    unit.GetBaseDamageMin=function(u) return u.attack end
    unit.SetBaseDamageMin=function(u,a) u.attack=a end
    unit.SetMaxHealth=function(u,h) u.max=h end
    unit.SetHealth=function(u,h) u.hp=h end
    unit.Heal=function(u,h) u.hp=math.min(u.max,u.hp+h) end
    unit.MoveToTargetToAttack=function(u,t) u.attacks=u.attacks+1;t.hp=math.max(0,t.hp-u.attack) end
    unit.MoveToPosition=function(u,pos) u.retreat=pos end
    unit.Stop=function(u) u.stops=u.stops+1 end
    unit.StartGesture=function(u,activity) u.gesture=activity end
    unit.RemoveGesture=function(u,activity) assert(u.gesture==activity);u.gesture=false end
    unit.RemoveModifierByName=function(u,name) if u.modifier==name then u.modifier=nil end end
    unit.AddNewModifier=function(u,_,_,name) u.modifier=name end
    return setmetatable(unit,{__index=function() return noop end})
end
function LinkLuaModifier(name,path) assert(name=='modifier_og_combat' and path=='og/combat_engine_modifier') end
engine.SetHealingFilter=function(_,cb,ctx) engine.healing=function(p) return cb(ctx,p) end end
engine.SetDamageFilter=function(_,cb,ctx) filter=function(p) return cb(ctx,p) end end
local Mode=require('GameMode').GameMode
Mode.Precache({})
Mode.Activate()
assert(filter,'the duel adapter must own the global damage filter')
assert(think() and tables.state.phase=='selection')
now=1;think()
listeners.og_command(999,{PlayerID=7,kind='pick',key='axe',seq=1})
assert(private[7].hero=='')
listeners.og_command(171,{PlayerID=13,kind='pick',key='sven',seq=1})
assert(private[7].hero=='sven' and private[13].hero=='')
local preview = cameras[7]
assert(preview and preview.model=='models/heroes/sven/sven.vmdl','a confirmed pick immediately shows the selected hero in the lobby')
now=26;think()
local rules=require('og.catalog').rules
assert(tables.state.phase=='prepare' and private[7].gold==rules.start)
assert(tables.catalogue.cards==nil and next(tables.state.active))
assert(tables.catalogue.pages and tables.catalogue.pages.gear>0 and tables.catalogue.pages.artifact>0)
assert(tables.gear_1.entries[1].descRu and tables.artifact_1.entries[1].descEn)
assert(tables.profile_sven.talents[2] and tables.profile_sven.ultimate.id)
assert(tables.catalogue.recipes.crit_shield and not tables.catalogue.recipes.shield_shield)
assert(tables.state.players[5].gold==rules.start and tables.state.players[5].ready==0)
assert(tables.state.players[5].loss==require('og.schedule').potentialLoss(nil,1))
assert(private[7].locked==0 and private[7].bank>=0 and private[7].progression.gladiatorLevel>=1)
local offer=assert(private[7].offers[1])
assert(offer.tags[1] and offer.maxLevel>0 and private[7].slots==rules.slots)
assert(cameras[7]==preview and not preview.removed,'the same preview persists through preparation')
local rev=private[7].rev
now=27;listeners.og_command(171,{PlayerID=13,kind='buy',seq=2,slot=1,rev=rev,price=0})
assert(private[7].gold==rules.start-offer.price and private[13].gold==rules.start and private[7].owned[offer.key])
assert(results[7] and results[7].code=='ok' and results[7].kind=='buy' and results[7].requestSeq==2 and not results[13])
local paid=private[7].gold
listeners.og_command(171,{kind='lock',seq=3,rev=rev})
assert(results[7].code=='busy')
now=27.5;listeners.og_command(171,{kind='lock',seq=3,rev=rev})
assert(results[7].code=='stale_rev' and results[7].seq==2 and results[7].rev==private[7].rev)
now=27.75;listeners.og_command(171,{kind='buy',seq=3,slot=999,rev=private[7].rev})
assert(results[7].code=='invalid' and results[7].kind=='buy' and results[7].requestSeq==3)
local before=snapshots[7]
listeners.og_sync(171,{})
assert(snapshots[7]==before+1 and private[7].build[offer.key]==1)
now=28;listeners.og_command(171,{kind='buy',seq=2,slot=1,rev=rev})
assert(private[7].gold==paid and results[7].code=='stale_seq')
connected[7]=false;now=29;think();assert(tables.state.players[5].connected==0)
connected[7]=true;now=32;think();assert(tables.state.players[5].connected==1 and private[7].gold==paid)
assert(snapshots[7]>before+1)
assert(tables.state.players[5].build[offer.key]==1 and tables.state.players[5].gold==paid)
now=33;listeners.og_command(171,{kind='ready',seq=3,rev=private[7].rev})
assert(private[7].ready==1 and tables.state.players[5].ready==1)
now=34;listeners.og_command(171,{kind='ready',seq=4,rev=private[7].rev})
assert(private[7].ready==0 and tables.state.players[5].ready==0)
now=62;think()
assert(tables.state.players[5].opponent>=-1)
now=62.25;think()
assert(live[7] and live[7].fighters[5].maxHp>0)
assert(live[7].fighters[5].attributes.maxMana>=0 and live[7].fighters[5].damageMix.magical>=0)
assert(tables.state.arenas[1] and type(tables.state.arenas[1].x)=='number' and type(tables.state.arenas[1].y)=='number')
assert(tables.state.phase=='battle' and preview.removed and cameras[7]~=preview,'battle camera frees the preview and targets the arena')
for i=1,10000 do now=now+0.25; if not think() then break end end
assert(winner and tables.state.phase=='finished' and spawned>16 and spawned==removed and peak<=32, string.format('winner=%s phase=%s round=%d spawned=%d removed=%d peak=%d',tostring(winner),tables.state.phase,tables.state.round,spawned,removed,peak))
assert(private[7].build[offer.key] and next(private[7].ledger))
assert(private[7].finalStats.damage>=0 and private[7].finalStats.damageMix.physical>=0)
local ranks={}
for _,row in pairs(tables.state.players) do
    assert(row.rank and not ranks[row.rank] and row.build and row.gold and not row.offers and not row.choice and not row.ledger and not row.seq)
    ranks[row.rank]=true
end
local Combat=require('og.combat').Combat
local catalog=require('og.catalog')
local supportedOwners={}
for _,entry in ipairs(catalog.cards) do
    if entry.effect=='native' then
        local spell=assert(catalog.stockSpells[entry.id],'missing cast metadata: '..entry.id)
        supportedOwners[spell.owner]=true
    end
end
for _,hero in ipairs(catalog.heroes) do
    assert(tables['profile_'..hero.id].passive and tables['profile_'..hero.id].talents[2])
end
local probe=require('lualib_bundle').__TS__New(Combat)
local passive={[0]={hero='sven',build={igneous_edge=2,kelp_mail=1,windstep=1}},[1]={hero='axe',build={}}}
assert(probe:begin({{id=9,a=0,b=1,done=false}},function(_,id) return passive[id] end,1))
local duel=probe.encounters[1]
local selfId=duel.a.unit:entindex()
assert(duel.engine.core:value(selfId,'attackDamage',0)==30)
assert(duel.engine.core:value(selfId,'maxHealth',0)==110)
assert(duel.engine.core:value(selfId,'moveSpeed',0)==24)
probe:clear()
local before=spawned
local spellCount=spells
local empty={[0]={hero='sven',build={}},[1]={hero='lina',build={}}}
assert(probe:begin({{id=1,a=0,b=1,done=false}},function(_,id) return empty[id] end,1))
assert(probe.encounters[1].engine.core.bus,'every duel owns its event queue')
probe:step(0.25,false,noop)
assert(spawned-before==2 and spells==spellCount, 'participants without owned cards must not cast or summon')
probe:clear()
local nativeSeats={[0]={hero='sven',build={sven_storm_bolt=2}},[1]={hero='lina',build={}}}
local first, oldOrders = spawned+1, #nativeOrders
assert(probe:begin({{id=1,a=0,b=1,done=false}},function(_,id) return nativeSeats[id] end,1))
local caster, victim = units[first], units[first+1]
assert(rawget(caster,'nativeAbility') and caster.nativeAbility.name=='sven_storm_bolt' and caster.nativeAbility.level==2,'owned card grants the real engine ability at its purchased rank')
assert(caster:GetMana() >= 135,'the gladiator mana pool must cover the native cost at its purchased rank')
caster.silenced=true
probe:step(0.25,false,noop)
assert(#nativeOrders==oldOrders,'silenced gladiators cannot order a native cast')
caster.silenced=false
local initialPosition=victim.pos
victim.pos=Vector(caster.pos.x+601,caster.pos.y,caster.pos.z)
probe:step(0.375,false,noop)
assert(#nativeOrders==oldOrders,'AI respects the live cast range')
victim.pos=initialPosition
local attacks=caster.attacks
local damage=spells
probe:step(0.5,false,noop)
assert(#nativeOrders==oldOrders+1 and nativeOrders[#nativeOrders].target==victim,'native auto-cast targets the opposing duelist')
assert(spells==damage and caster.attacks==attacks,'native abilities must not apply simulated damage or issue a competing attack')
probe:step(2,false,noop)
assert(#nativeOrders==oldOrders+1 and caster.attacks==attacks,'attack AI must not interrupt a native wind-up')
caster.nativeAbility.busy=false
probe:step(5,false,noop)
assert(#nativeOrders==oldOrders+1 and caster.attacks>attacks,'native cooldown blocks repeat cast but not regular attacks')
probe:clear()
local areaSeats={[0]={hero='lina',build={lina_light_strike_array=1}},[1]={hero='slardar',build={slardar_slithereen_crush=1}}}
first, oldOrders = spawned+1, #nativeOrders
assert(probe:begin({{id=1,a=0,b=1,done=false}},function(_,id) return areaSeats[id] end,1))
local lina, slardar = units[first], units[first+1]
probe:step(0.25,false,noop)
assert(#nativeOrders==oldOrders+1 and nativeOrders[#nativeOrders].point==slardar.pos,'ground casts target the duelist position, but a distant self-centered cast is withheld')
lina.pos=Vector(slardar.pos.x-351,slardar.pos.y,slardar.pos.z)
probe:step(1,false,noop)
assert(#nativeOrders==oldOrders+1,'an enemy just outside the radius does not trigger a stomp')
lina.pos=Vector(slardar.pos.x-349,slardar.pos.y,slardar.pos.z)
probe:step(1.25,false,noop)
assert(#nativeOrders==oldOrders+2 and nativeOrders[#nativeOrders].centered and nativeOrders[#nativeOrders].caster==slardar,'stomp issues a no-target order within its native radius')
probe:clear()
local stockCount=0
for id,spell in pairs(catalog.stockSpells) do
    local seats={[0]={hero='sven',build={[id]=4}},[1]={hero='lina',build={}}}
    first,oldOrders=spawned+1,#nativeOrders
    assert(probe:begin({{id=1,a=0,b=1,done=false}},function(_,id) return seats[id] end,1))
    local a,b=units[first],units[first+1]
    assert(a.nativeAbility.name==id and a.nativeAbility.level==4,id)
    a.nativeAbility.GetSpecialValueFor=function(_,key) assert(key==spell.radiusKey);return 300 end
    b.pos=Vector(a.pos.x+175,a.pos.y,a.pos.z)
    probe:step(0.25,false,noop)
    local cast=nativeOrders[#nativeOrders]
    assert(#nativeOrders==oldOrders+1 and cast.caster==a,id)
    assert((spell.mode=='point' and cast.point==b.pos) or
           (spell.mode=='radius' and cast.centered) or
           (spell.mode=='target' and cast.target==b),id)
    stockCount=stockCount+1
    probe:clear()
end
assert(stockCount==14)
print('PASS: all 14 stock spells route rank 4 through their production cast mode')
before=spawned
spellCount=spells
local seats={[0]={hero='sven',build={sentinel=1}},[1]={hero='lina',build={flare=1}}}
assert(probe:begin({{id=1,a=0,b=1,done=false}},function(_,id) return seats[id] end,1))
probe:step(0.25,false,noop)
assert(spawned-before==3,'expected two main units and one summon')
assert(spells-spellCount==2,'expected AoE to hit the gladiator and the nearby summoned unit')
probe:clear()

local function neutral(round, id)
    local first = spawned+1
    assert(probe:begin({{id=id or 1,a=0,done=false}},function(_,seat) return empty[seat] end,round))
    return units[first+1], units[first]
end
local opener, scout, guardian, veteran, boss = neutral(1), neutral(5), neutral(10), neutral(15), neutral(20)
assert(scout:GetLevel()==5 and guardian:GetLevel()==10 and veteran:GetLevel()==15 and boss:GetLevel()==20,'native creature levels must follow the PvE schedule')
assert(opener.name=='og_melee' and scout.name=='og_ranged','round 5 should field a ranged opponent instead of the round 1 brawler')
assert(opener.model~=scout.model and scout.model~=guardian.model and guardian.model~=boss.model and opener.model~=boss.model,'PvE milestones should have distinct looks')
for _,unit in ipairs({opener,scout,guardian,boss}) do
    assert(unit.model==unit.originalModel and precached[unit.model],'neutral model must be precached and set as the original model')
end
assert(veteran.model==opener.model and veteran.max>opener.max and veteran.attack>opener.attack,'round 15 brawler scales with round')
assert(neutral(20,64).model==boss.model,'boss is independent of duel ID')

local scout, challenger = neutral(5)
challenger.pos = Vector(scout.pos.x-150,scout.pos.y,scout.pos.z)
probe:step(1,false,noop)
assert(scout.retreat and scout.retreat.x>scout.pos.x and scout.attacks==0,'skirmisher should retreat when the challenger closes in')
scout.pos = scout.retreat
probe:step(1.25,false,noop)
assert(scout.attacks==0,'skirmisher should not overwrite its retreat on the next tick')
probe:step(2.25,false,noop)
assert(scout.attacks==1,'skirmisher should attack when the challenger is out of melee range')
challenger.pos = Vector(scout.pos.x-150,scout.pos.y,scout.pos.z)
probe:step(3.5,false,noop)
assert(scout.attacks==2,'skirmisher should fight rather than retreat beyond its allowed radius')

now=0
local guardian = neutral(10)
probe:step(0,false,noop)
assert(guardian.armor==2,'guardian should not shell at full health')
guardian.hp = guardian.max*0.55
probe:step(1,false,noop)
assert(guardian.armor>2,'guardian should harden when wounded')
empty[0].build.flare = 1
spellCount=spells
probe:step(1.25,false,noop)
assert(spells==spellCount+1 and lastDamage.victim==guardian and lastDamage.damage==25,'guardian shell should also absorb 110 of the incoming spell damage')
empty[0].build.flare = nil
guardian.stunned = true
probe:step(4,false,noop)
assert(guardian.armor==2,'guardian shell should expire even while stunned')
guardian.stunned = false
probe:step(4.25,false,noop)
assert(guardian.armor==2,'guardian shell should only trigger once per duel')

local function closeBoss()
    local boss, challenger = neutral(20)
    challenger.pos = Vector(boss.pos.x-200,boss.pos.y,boss.pos.z)
    return boss, challenger
end
local boss, challenger = closeBoss()
spellCount=spells
probe:step(1,false,noop)
assert(boss.stops==1 and boss.gesture==ACT_DOTA_CAST_ABILITY_1 and boss.attacks==0,'boss should stop and wind up before its slam')
probe:step(1.75,false,noop)
assert(spells==spellCount and boss.attacks==0,'boss should not damage the challenger during the wind-up')
probe:step(2,false,noop)
assert(spells==spellCount+1 and lastDamage.victim==challenger and lastDamage.damage>0 and challenger.modifier=='modifier_stunned','slam should damage and stun a challenger who stays close')
probe:step(2.25,false,noop)
assert(not boss.gesture and boss.attacks==1 and spells==spellCount+1,'boss should resume attacks after slamming and wait for its cooldown')

boss, challenger = closeBoss()
spellCount=spells
probe:step(1,false,noop)
challenger.pos = Vector(boss.pos.x-400,boss.pos.y,boss.pos.z)
probe:step(2,false,noop)
assert(spells==spellCount and not boss.gesture,'slam should miss a challenger who leaves its radius')

boss = closeBoss()
probe:step(1,false,noop)
boss.stunned = true
probe:step(1.25,false,noop)
boss.stunned = false
probe:step(2,false,noop)
assert(spells==spellCount and not boss.gesture,'stunning the boss during its wind-up should cancel the slam')

boss = closeBoss()
probe:step(1,false,noop)
probe:step(2,true,noop)
assert(spells==spellCount and not boss.gesture,'an expired duel should cancel a pending slam without damaging anyone')

boss, challenger = closeBoss()
challenger.hp = 0
local pveVictor
probe:step(1,false,function(_,_,victor) pveVictor=victor end)
assert(pveVictor==-1,'neutral victory must report the existing -1 sentinel')
probe:clear()
assert(removed==spawned,'neutral rounds leaked units after arena cleanup')

assert(not probe:begin({{id=1,a=0,done=false},{id=2,a=1,b=2,done=false}},function(_,id) return empty[id] end,5),'missing PvP seat must not silently become a PvE opponent')
assert(removed==spawned,'a failed spawn must clean up encounters already created')
-- 验证无战斗回合使用新的准备期限
Mode.Activate();now=now+1;think();now=now+25;think()
local m=GameRules.Addon.match
local client=m:player(4)
local function submit(kind,key)
    now=now+0.25
    listeners.og_command(171,{kind=kind,key=key,rev=private[7].rev,seq=private[7].seq+1})
    assert(results[7].code=='ok',kind..' '..results[7].code)
end
for _,kind in ipairs({'gear','artifact'}) do
    m:offerReward(client,kind)
    now=now+1;listeners.og_sync(171,{})
    local q=private[7].choice
    assert(q.kind==kind and #q.options==3 and not tables.state.players[5].choice)
    submit(kind,q.options[2])
    assert(not private[7].choice and private[7][kind=='gear' and 'gear' or 'artifacts'][1]==q.options[2])
end
client.choice={kind='talent',round=m.round,options={}}
for i,talent in ipairs(tables['profile_'..client.hero].talents) do client.choice.options[i]=talent.id end
now=now+1;listeners.og_sync(171,{})
assert(#private[7].choice.options==2)
submit('talent',private[7].choice.options[1]);assert(private[7].talents[1] and not private[7].choice)
m.round=16
submit('craft','crit_shield');assert(private[7].custom.op=='shield')
now=tables.state.ends;think()
assert(tables.state.phase=='prepare' and tables.state.round==17 and tables.state.ends>now and private[7].round==17)
assert(#m.duels==0 and private[7].custom.trigger=='crit')
submit('craft','dodge_poison');assert(private[7].custom.op=='poison')
m.winner=4
for _,seat in ipairs(m:seats()) do GameRules.Addon:camera(seat,false) end
assert(removed==spawned,'forge fixture leaked previews')
markers=false;Mode.Activate();assert(think() and tables.state.phase=='blocked');assert(not think())
print(string.format('PASS: VScript adapter in test harness: sender provenance, buy/replay, reconnect, complete match, PvE lineup/AI, %d/%d spawned/removed, peak=%d, missing-map guard',spawned,removed,peak))