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
local Combat=require('og.combat').Combat
local combat=setmetatable({},Combat.prototype)
combat:____constructor()
local noop=function() end
local nextId=0
Entities={FindByName=function(_,_,name) return {GetAbsOrigin=function()
    return {x=name:sub(-1)=='a' and -45 or 85,y=12,z=128}
end} end}
UTIL_Remove=noop
function CreateUnitByName()
    nextId=nextId+1
    local u=unit(nextId)
    u.SetBaseMaxHealth=noop; u.SetModel=noop; u.SetOriginalModel=noop; u.SetBaseDamageMax=noop
    function u:SetBaseDamageMin(n) self.attack=n end
    function u:SetBaseMoveSpeed(n) self.speed=n end
    function u:SetMaxHealth(n) self.max=n end
    function u:GetMaxHealth() return self.max end
    function u:SetHealth(n) self.hp=n end
    function u:Heal(n) self.hp=math.min(self.max,self.hp+n) end
    function u:GetHealthPercent() return self.hp*100/self.max end
    function u:IsAlive() return self.hp>0 end
    function u:IsStunned() return true end
    function u:GetMaxMana() return 100 end
    function u:SetMana(n) self.mana=n end
    function u:GetMana() return self.mana end
    return u
end
local seats={[0]={hero='sven',build={cinder=1,flare=1},progression={bonuses={ember=2,tide=1,storm=3,stone=4}}},
    [1]={hero='sven',build={}}}
local function begin(round)
    local duel={a=0,b=1,id=1}
    assert(combat:begin({duel},function(_,id) return seats[id] end,round))
    return combat.encounters[1].engine,combat:camera(0),combat:camera(1)
end
local e,a,b=begin(1)
assert(a.attack==70 and a.max==1080 and a.speed==315)
assert(e.core:value(a:entindex(),'healAmp',0)==0.05)
assert(combat:view(9)==nil and combat:view(0).damage==0)
e:shield(b,'test',10,now+3)
assert(combat:view(1).shield==10)
e.core:attack(a:entindex(),b:entindex(),'landed')
local v=combat:view(1)
assert(v.hp==v.maxHp-8 and v.taken==8 and v.absorbed==10 and v.shield==0)
assert(v.effects[1]=='kiln_ash' and combat:view(0).procs==1)
e:heal(b,'test',100)
assert(combat:view(1).healing==8)
now=3;combat:step(now,false,noop)
assert(#combat:view(1).effects==0 and combat:view(0).damage==38)
local mix=combat:view(0).damageMix
assert(mix.physical+mix.magical+mix.pure==38, 'Damage mix must come from the combat ledger')
local anchor=combat:cameraViews()[1]
assert(anchor.a==0 and anchor.b==1 and anchor.x==20 and anchor.y==12 and anchor.z==128, 'Camera centers between duel spawns')
combat:step(now,true,noop)
assert(combat:view(0)==nil)
e,a,b=begin(2)
assert(combat:view(0).damage==38 and combat:view(1).taken==38)
e.core:attack(a:entindex(),b:entindex(),'landed')
assert(combat:view(0).damage==56)
combat:clear()
assert(not combat:view(1) and not e.effects:has('kiln_ash',b))
seats[0].build={rampart=2}
e,a,b=begin(3)
local card
for _,c in ipairs(require('og.catalog').cards) do if c.id=='rampart' then card=c end end
card.scalePerRank=0.5
local casts=0
e.effects:on('shield',function(_,ev) casts=casts+1 end)
function a:GetMana() return 100 end
local f=combat.encounters[1]
assert(combat:tryCast(f.a,f.b,card,now,100))
assert(casts==1 and combat:view(0).shield==112.5)
assert(e.effects:absorb(a,20)==0)
now=now+3;combat:step(now,false,noop)
assert(combat:view(0).shield==0)
combat:clear()
print('effects_combat PASS')