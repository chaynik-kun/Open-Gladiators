package.path = './game/scripts/vscripts/?.lua;' .. package.path
local damage, healing, linked, now = nil, nil, nil, 1
local mode = {}
function mode:SetDamageFilter(f, obj) assert(not damage); damage = function(p) return f(obj,p) end end
function mode:SetHealingFilter(f, obj) healing = function(p) return f(obj,p) end end
GameRules = { GetGameModeEntity=function() return mode end, GetGameTime=function() return now end }
IsServer = function() return true end
LinkLuaModifier = function(name,path) linked=name; require(path) end
class = function(t) return t end
DAMAGE_TYPE_PHYSICAL,DAMAGE_TYPE_MAGICAL,DAMAGE_TYPE_PURE = 1,2,4
DOTA_DAMAGE_FLAG_REFLECTION,DOTA_DAMAGE_FLAG_HPLOSS = 16,32
local function unit(id)
    local u = {hp=800}
    function u:entindex() return id end
    function u:GetHealth() return self.hp end
    function u:GetMaxHealth() return 800 end
    function u:IsNull() return false end
    function u:AddNewModifier(_,_,name)
        assert(name==linked and _G[name])
        self.mod = setmetatable({GetParent=function() return u end},{__index=_G[name]})
        return self.mod
    end
    function u:RemoveModifierByName(name) assert(name==linked);self.mod=nil end
    return u
end
function ApplyDamage(p)
    local a,b = p.attacker,p.victim
    local factor = ({[1]=0.625,[2]=0.75,[4]=1})[p.damage_type]
    local event = {entindex_attacker_const=a:entindex(),entindex_victim_const=b:entindex(),damagetype_const=p.damage_type,damage=p.damage*factor}
    if not damage(event) then return 0 end
    b.hp=math.max(0,b.hp-math.ceil(event.damage))
    b.mod:OnTakeDamage({unit=b,attacker=a,damage=event.damage})
    return event.damage
end
local Engine = require('og.combat_engine').EngineDuel
Engine:install();Engine:install()
local function duel(id)
    local d = setmetatable({}, Engine.prototype)
    d:____constructor(id,1,now)
    return d
end
local d,e = duel(1),duel(2)
local a,b,c = unit(10),unit(20),unit(30)
d:join(a);d:join(b);e:join(c)
local deals = 0
local commit = d.core.commit
local last
function d.core:commit(ctx,...)
    deals=deals+1
    last=ctx
    return commit(self,ctx,...)
end
assert(d:hit(a,b,'cut',100,'physical')==63 and b.hp==737 and deals==1)
assert(d:hit(a,c,'bad',100,'pure')==0 and c.hp==800)
assert(not damage({entindex_attacker_const=10,entindex_victim_const=30,damage=5}))
assert(damage({entindex_attacker_const=100,entindex_victim_const=101,damage=5}))
local seen = {}
for _,name in ipairs({'ON_CRITICAL','ON_ATTACK_START','ON_ATTACK','ON_ATTACK_LANDED','ON_ATTACK_MISS','ON_DODGE','ON_ABILITY_CAST','ON_DEATH','ON_HEAL','ON_MANA_GAIN'}) do
    d.core.bus:on(name,function(_,event) seen[name]=(seen[name] or 0)+1 end)
end
local spell = {GetAbilityName=function() return 'missile' end, IsItem=function() return false end}
EntIndexToHScript=function(id) if id==99 then return spell end end
local function native(raw,resisted,record,ability)
    local p={target=b,unit=b,attacker=a,original_damage=raw,damage=resisted,record=record,inflictor=ability,damage_type=ability and 2 or 1}
    assert(b.mod:GetModifierIncomingDamageConstant(p)==0)
    local f={damage=resisted,damagetype_const=p.damage_type,entindex_attacker_const=10,entindex_victim_const=20,entindex_inflictor_const=ability and 99}
    if damage(f) then
        b.hp=math.max(0,b.hp-math.ceil(f.damage))
        b.mod:OnTakeDamage(p);b.mod:OnTakeDamage(p)
    end
end
native(100,75,7,spell)
assert(deals==2 and last.source=='missile' and last.raw==100 and last.actual==75 and last.kind=='magical')
local p={attacker=a,target=b,record=8}
a.mod:OnAttackStart(p)
d.core:add(10,'critChance','test',1)
assert(a.mod:GetModifierPreAttack_CriticalStrike(p)==200)
a.mod:OnAttack(p);a.mod:OnAttackLanded(p)
native(100,62.5,8)
assert(last.category=='attack' and last.actual==63 and seen.ON_CRITICAL==1)
assert(seen.ON_ATTACK_START==1 and seen.ON_ATTACK==1 and seen.ON_ATTACK_LANDED==1)
a.mod:OnAttackFail({attacker=a,target=b,record=9,fail_type=3})
assert(seen.ON_ATTACK_MISS==1 and seen.ON_DODGE==1 and seen.ON_ATTACK_LANDED==1)
a.mod:OnAbilityFullyCast({unit=a,ability=spell}); d:cast(a,'cut')
a.mod:OnManaGained({unit=a,gain=10})
assert(seen.ON_ABILITY_CAST==2 and seen.ON_MANA_GAIN==1)
function b:Heal(amount)
    local event={entindex_target_const=20,heal=amount}
    if healing(event) then self.hp=math.min(800,self.hp+event.heal) end
end
b:Heal(10); d:tick(now)
assert(b.hp==609 and seen.ON_HEAL==1)
d:heal(b,'restore',300)
assert(b.hp==800 and seen.ON_HEAL==2)
assert(not healing({entindex_target_const=20,entindex_healer_const=30,heal=1}))
d:shield(b,'ward',25,5)
assert(d:hit(a,b,'spark',20,'pure')==0 and b.hp==800)
assert(d:hit(a,b,'spark',10,'pure')==5)
assert(d:hit(a,b,'end',1200,'pure')==795)
b.mod:OnDeath({unit=b}); assert(seen.ON_DEATH==1)
d:leave(b); assert(not b.mod and not d:pending(b))
d:finish();d:finish();d:join(a);assert(not a.mod and c.mod)
e:finish();assert(not c.mod)
print('combat_engine PASS')
