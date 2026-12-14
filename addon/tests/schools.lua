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
local schools=require('og.schools')
local function setup(build,other)
    local e,a,b=duel(1),unit(11),unit(12)
    for _,u in ipairs({a,b}) do
        function u:Heal(n) self.hp=math.min(800,self.hp+n) end
        function u:IsAlive() return self.hp>0 end
        e:join(u)
    end
    local tick=schools.equip(nil,e,a,b,build)
    schools.equip(nil,e,b,a,other or {})
    return e,a,b,e.core,tick
end
local E={cinder=1,flare=1}
local T={spring=1,undertow=1}
local S={spark=1,gale=1}
local R={rampart=1,shard=1}
do
    local e,a,b,c,tick=setup(E,S)
    assert(c:value(12,'critChance',0)==0.22 and c:value(12,'evasion',0)==0.12)
    c:attack(11,12,'landed');assert(b.hp==782)
    tick(nil);assert(b.hp==782)
    now=2;e:tick(now);tick(nil);tick(nil);assert(b.hp==767)
    now=3;e:tick(now);tick(nil);assert(b.hp==752)
    e:finish();tick(nil);assert(b.hp==752 and c:value(12,'evasion',0)==0)
    e,a,b,c=setup(T,R);assert(c:value(11,'lifesteal',0)==0.2)
    assert(c:value(12,'physicalReduction',0)==0.2);e:finish()
    e,a,b,c=setup({spark=3});assert(c:value(11,'critChance',0)==0);e:finish()
end
do
    local e,a,b,c=setup({spark=1,gale=1,windstep=1})
    c:attack(11,12,'landed');assert(b.hp==770)
    c:attack(11,12,'landed');assert(b.hp==770)
    local n=0
    schools.subscribe(nil,c,11,{id='loop',event='ON_ABILITY_CAST',limit=2},function(_,ev)
        n=n+1;c:cast(11,'again')
    end)
    c:cast(12,'other');c:cast(11,'one');assert(n==1)
    c:cast(11,'two');c:cast(11,'three');assert(n==2)
    e:finish();c:cast(11,'late');assert(n==2)
end
do
    local e=setmetatable({},Engine.prototype);e:____constructor(7,1,now,true)
    local n=0;e.core.bus:on('ON_BATTLE_START',function() n=n+1 end)
    e:tick(now);e:tick(now);assert(n==1);e:finish()
end
do
    local e,a,b,c=setup(R);local blocked=0
    c.bus:on('ON_BLOCK',function(_,event) blocked=event.data.amount end)
    e:hit(b,a,'probe',80,'physical');assert(math.abs(blocked-10)<0.001);e:finish()
end
local E3={cinder=1,flare=1,igneous_edge=1}
local T3={spring=1,undertow=1,riptide=1}
local S3={spark=1,gale=1,windstep=1}
local R3={rampart=1,shard=1,faultline=1}
do
    local e,a,b,c=setup(E3,T3)
    b.hp=400;e:heal(b,'test',100);assert(b.hp==460)
    e:shield(b,'test',100,now+2);e:hit(a,b,'probe',100,'pure');assert(b.hp==435)
    assert(e:hit(a,b,'dot',100,'magical','proc',{'periodic'})==45)
    assert(c.stats.actors[11].sources.salt.blockedHealing==40);e:finish()
    e,a,b,c=setup(S3,R3)
    assert(c:value(11,'critChance',0)==0.11 and c:value(11,'evasion',0)==0.06)
    assert(c:value(12,'procChance',1)==0.75);e:finish()
end
do
    local e,a,b,c=setup({spring=1,undertow=1,riptide=1,rampart=1,shard=1,faultline=1})
    e:hit(b,a,'one',1000,'pure');assert(a.hp==1)
    assert(e:hit(b,a,'two',1000,'pure')==0)
    now=now+2;e:tick(now);e:hit(b,a,'three',1000,'pure');assert(a.hp==121)
    assert(c.stats.actors[11].total.saves==2)
    e:hit(b,a,'four',1000,'pure');assert(a.hp==0);e:finish()
    e,a,b,c=setup(R3);e:hit(b,a,'low',600,'pure');assert(a.hp==200)
    assert(e:hit(b,a,'probe',120,'pure')==20);e:finish()
end
do
    local e,a,b,c=setup(T3,E3)
    e:hit(b,a,'first',900,'pure');assert(a.hp==73)
    now=now+8;e:tick(now);e:hit(b,a,'second',900,'pure');assert(a.hp==73)
    now=now+8;e:tick(now);e:hit(b,a,'last',900,'pure');assert(a.hp==0)
    assert(c.stats.actors[11].sources.backflow.saves==2)
    e:finish()
end
print('school mechanics passed')
