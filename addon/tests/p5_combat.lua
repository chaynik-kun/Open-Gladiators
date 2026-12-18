package.path = './game/scripts/vscripts/?.lua;' .. package.path
local now,damage,flags=0
local mode={SetDamageFilter=function(_,f,obj) damage=function(p) return f(obj,p) end end,SetHealingFilter=function() end}
GameRules={GetGameModeEntity=function() return mode end, GetGameTime=function() return now end}
IsServer=function() return true end
LinkLuaModifier=function(_,path) require(path) end
class=function(t) return t end
DAMAGE_TYPE_PHYSICAL,DAMAGE_TYPE_MAGICAL,DAMAGE_TYPE_PURE=1,2,4
DOTA_DAMAGE_FLAG_REFLECTION,DOTA_DAMAGE_FLAG_HPLOSS=16,32
local noop=function() end
local units={}
local function unit(id)
    local u={id=id,hp=800,max=800,mana=0,attack=50}
    function u:entindex() return id end
    function u:IsNull() return self.removed==true end
    function u:IsAlive() return self.hp>0 end
    function u:GetHealth() return self.hp end
    function u:GetMaxHealth() return self.max end
    function u:SetHealth(n) self.hp=n end
    function u:Heal(n) self.hp=math.min(self.max,self.hp+n) end
    function u:GetMana() return self.mana end
    function u:GetMaxMana() return 100 end
    function u:SetMana(n) self.mana=n end
    function u:AddNewModifier(_,_,name)
        self.mod=setmetatable({GetParent=function() return u end},{__index=assert(_G[name])})
    end
    function u:RemoveModifierByName() self.mod=nil end
    function u:IsStunned() return false end
    function u:IsSilenced() return false end
    units[id]=u
    return u
end
function ApplyDamage(p)
    local a,b=p.attacker,p.victim
    flags=p.damage_flags
    local event={entindex_attacker_const=a.id,entindex_victim_const=b.id,damagetype_const=p.damage_type,damage=p.damage}
    if not damage(event) then return 0 end
    b.hp=math.max(0,b.hp-math.ceil(event.damage))
    b.mod:OnTakeDamage({unit=b,attacker=a,damage=event.damage})
    return event.damage
end
local Engine=require('og.combat_engine').EngineDuel
Engine:install()
local bind=require('og.runes').bindRunes
local function rune(trigger,op,n,t)
    t=t or {}; t.trigger=trigger; t.op=op; t.amount=n; return t
end
local function setup(left,right,rank)
    now=10
    local d=setmetatable({},Engine.prototype);d:____constructor(4,1,now,true)
    local a,b=unit(1),unit(2)
    d:join(a);d:join(b)
    local function side(u,v,list,id,level)
        return bind(nil,d,u,v,{{id=id,runes=list or {},rank=level or 1,scalePerRank=0.5}})
    end
    local first,second=side(a,b,left,'left',rank),side(b,a,right,'right')
    d:tick(now)
    local function step(dt)
        now=now+dt;d:tick(now);d.effects:tick(now);first(nil);second(nil)
    end
    return d,a,b,d.core,step
end
do
    local d,a,b,c=setup({rune('attack','physical',8,{every=2,cd=1,limit=2}),rune('cast','magical',10),
        rune('attack','pure',6,{chance=0}),rune('start','loss',12)}, {rune('start','shield',18)},2)
    assert(b.hp==782 and c:shieldTotal(2)==18 and flags==DOTA_DAMAGE_FLAG_HPLOSS)
    for i=1,4 do c:attack(1,2,'landed') end
    assert(c:shieldTotal(2)==6 and b.hp==782)
    d:cast(a,'spell'); assert(b.hp==773)
    for i=1,2 do now=now+1;d:tick(now); c:attack(1,2,'landed');c:attack(1,2,'landed') end
    local s=c.stats.actors[1].sources.left
    assert(b.hp==761 and s.loss==18 and s.damage==21 and s.physical==12 and s.magical==9 and s.procs==4)
    d:finish()
end
do
    local d,a,b,c,step=setup({rune('start','antiheal',.5),rune('attack','poison',10,{duration=3,stacks=2}),
        rune('start','regen',5,{duration=2}),rune('timer','mana',60,{interval=2}),rune('heal','pure',2)},
        {rune('hurt','heal',8),rune('dodge','mana',15)})
    a.hp=700
    for i=1,3 do c:attack(1,2,'landed') end
    c:attack(1,2,'dodge'); assert(b.mana==15 and a.mana==0)
    step(1);assert(a.hp==705 and c.stats.actors[1].sources.left.periodic==20)
    step(1);assert(a.hp==710 and a.mana==60)
    step(2);assert(a.hp==710 and a.mana==100 and c.stats.actors[1].sources.left.periodic==60)
    assert(c.stats.actors[2].sources.right.blocked>0 and c.stats.actors[1].sources.left.blockedHealing>0)
    d:finish();step(2);assert(a.hp==710)
end
do
    local d,a,b,c=setup({rune('start','spellcrit',1),rune('start','leech',.5),rune('start','amplify',.25),
        rune('cast','magical',40),rune('crit','shield',5),rune('shield','heal',2)},
        {rune('start','armor',.5),rune('start','evasion',.25),rune('start','crit',1)})
    a.hp=500
    assert(a.mod:GetModifierPreAttack_CriticalStrike({attacker=a,target=b,record=1})==0)
    assert(b.mod:GetModifierPreAttack_CriticalStrike({attacker=b,target=a,record=1})==200)
    assert(b.mod:GetModifierEvasion_Constant()==25)
    d:cast(a,'spell');assert(b.hp==700 and a.hp==552 and c:shieldTotal(1)==5)
    assert(d:hit(a,b,'armor',80,'physical')==50)
    d:finish()
end
do
    local d,a,b,c,step=setup({rune('start','vulnerable',.5,{duration=2}),rune('start','weaken',.5),
        rune('start','reflect',.5)}, {rune('start','reflect',1)})
    d:hit(b,a,'probe',40,'pure'); assert(a.hp==780 and b.hp==785)
    assert(c.stats.actors[1].sources.left.reflected==15 and c.stats.actors[2].total.reflected==0)
    step(2);assert(d:hit(a,b,'probe',10,'pure')==10)
    d:finish()
end
do
    local d,a,b,c,step=setup({rune('start','save',75,{limit=1}),rune('low','revive',110,{limit=1}),
        rune('low','mana',19)}, {rune('kill','shield',45)})
    local revives=0
    c.bus:on('ON_REVIVE',function() revives=revives+1 end)
    assert(d:hit(b,a,'one',900,'magical')==725 and a.hp==75 and a.mana==19)
    assert(c.stats.actors[1].sources.left.saves==1 and c:shieldTotal(2)==0)
    a.hp=1
    assert(d:hit(b,a,'two',10,'physical')==0 and a.hp==110 and not d:pending(a))
    assert(revives==1 and c:state(1)=='alive' and c.stats.actors[1].sources.left.revives==1)
    assert(d:hit(b,a,'three',120,'pure')==110 and a.hp==0 and c:shieldTotal(2)==45)
    a.mod:OnDeath({unit=a});assert(c:shieldTotal(2)==45)
    d:finish()
end
do
    local d,a,b,c,step=setup({rune('start','shield',50),rune('start','save',99),rune('start','revive',88,{duration=2})})
    step(2);assert(d:hit(b,a,'end',900,'loss')==800 and a.hp==0 and c:shieldTotal(1)==50)
    d:finish()
end
MODIFIER_STATE_STUNNED=1;MODIFIER_STATE_FROZEN=2;MODIFIER_STATE_SILENCED=3
do
    local d,a,b,c,step=setup({rune('attack','freeze',1,{duration=1}),rune('freeze','rage',4,{duration=2,stacks=2}),
        rune('rage','pure',2),rune('start','haste',.3),rune('start','slow',.25,{duration=1})})
    for i=1,3 do c:attack(1,2,'landed') end
    assert(b.hp==794 and b.mod:CheckState()[2] and b.mod:CheckState()[1])
    assert(a.mod:GetModifierPreAttack_BonusDamage()==8 and a.mod:GetModifierAttackSpeedBonus_Constant()==30)
    assert(b.mod:GetModifierMoveSpeedBonus_Percentage()==-25)
    step(1);assert(not b.mod:CheckState()[1] and b.mod:GetModifierMoveSpeedBonus_Percentage()==0)
    step(1);assert(a.mod:GetModifierPreAttack_BonusDamage()==0)
    d:finish()
end
do
    local d,a,b,c,step=setup({rune('start','stun',1,{duration=1}),rune('start','silence',1,{duration=3}),
        rune('start','poison',5,{duration=5}),rune('attack','purge',1)},
        {rune('start','shield',10),rune('start','armor',.5),rune('hurt','dispel',1),rune('timer','pure',40,{interval=1})})
    assert(b.mod:CheckState()[1] and b.mod:CheckState()[3] and not b.mod:CheckState()[2])
    c:attack(1,2,'landed');assert(c:shieldTotal(2)==0 and c:value(2,'physicalReduction',0)==0)
    step(1);assert(not b.mod:CheckState()[1] and not b.mod:CheckState()[3] and b.hp==795)
    step(2);assert(b.hp==795 and #d.effects:ids(b)==0)
    d:finish()
end
do
    local d,a,b,c,step=setup({rune('timer','silence',1,{interval=1,duration=2,limit=1})},
        {rune('timer','pure',20,{interval=1}),rune('cast','mana',7)})
    step(1);step(1);assert(a.hp==800 and b.mana==0)
    step(1);assert(a.hp==780 and b.mana==7 and c.stats.actors[2].sources.right.casts==1)
    d:finish()
end
DOTA_TEAM_GOODGUYS,DOTA_TEAM_BADGUYS=2,3
Vector=function(x,y,z) return {x=x,y=y,z=z} end
Entities={FindByName=function(_,_,name) return {GetAbsOrigin=function() return Vector(name:sub(-1)=='a' and 0 or 120,0,0) end} end}
local serial=10
function CreateUnitByName(name,pos,_,_,_,team)
    serial=serial+1
    local u=unit(serial)
    function u:GetAbsOrigin() return pos end
    function u:GetTeamNumber() return team end
    function u:SetMaxHealth(n) self.max=n end
    function u:SetBaseDamageMin(n) self.attack=n end
    function u:GetBaseDamageMin() return self.attack end
    function u:SetModel(s) self.model=s end
    function u:MoveToTargetToAttack(t) self.target=t end
    function u:GetHealthPercent() return self.hp/self.max*100 end
    u.SetOriginalModel=noop;u.SetBaseMaxHealth=noop;u.SetBaseDamageMax=noop;u.SetBaseMoveSpeed=noop
    u.Stop=noop;u.StartGesture=noop;u.RemoveGesture=noop
    return u
end
UTIL_Remove=function(u) assert(not u.removed); u.removed=true end
local Combat=require('og.combat').Combat
local combat=setmetatable({},Combat.prototype);combat:____constructor()
local seats={[0]={hero='keldra',build={rivet_drive=2},custom=rune('start','summon',140,{duration=2}),gear={'gear_clay_mask'}},
    [1]={hero='sven',build={}},[2]={hero='nethri',build={}},[3]={hero='axe',build={}}}
local function seat(_,i) return seats[i] end
local member=require('og.combat_engine').member
do
    local duel={a=0,b=1,id=4}
    assert(combat:begin({duel,{a=2,b=3,id=5}},seat,7))
    local a,b=combat:camera(0),combat:camera(1)
    local appearance=require('og.appearance')
    assert(a.model==appearance:look('keldra').model and combat:camera(2).model==appearance:look('nethri').model)
    assert(a.model~=combat:camera(2).model)
    local d=member(nil,a).duel
    local spirit,copy
    for _,u in pairs(units) do
        local m=member(nil,u)
        if m and m.owner==a.id then
            if u.max==140 then spirit=u elseif u.max==192 then copy=u end
        end
    end
    assert(spirit and copy and copy.model==a.model and copy.attack~=spirit.attack)
    combat:step(now,false,noop)
    assert(copy.target==b and spirit.target==b)
    d:hit(spirit,b,'attack',10,'physical');d:hit(copy,b,'attack',12,'physical')
    assert(d:hit(copy,combat:camera(2),'attack',999,'physical')==0)
    local s=d.core.stats.actors[a.id]
    assert(s.total.summon==10 and s.total.illusion==12 and s.sources.custom.damage==10 and s.sources.gear_clay_mask.damage==12)
    for i=1,3 do d.core:attack(a.id,b.id,'landed') end
    assert(s.sources.rivet_drive.damage==59)
    now=now+2;combat:step(now,false,noop)
    assert(spirit.removed and not copy.removed)
    combat:step(now,true,noop);assert(copy.removed and not member(nil,a))
    assert(combat.matchStats.players[0].total.illusion==12)
    combat:clear();combat:clear()
    for i=11,serial do assert(units[i].removed and not units[i].mod) end
end
do
    assert(combat:begin({{a=2,id=6}},seat,20))
    local boss=combat.encounters[1].b
    assert(boss.pve.style=='boss');combat:step(now,false,noop);assert(boss.slamAt==now+1)
    boss.engine.core:add(boss.unit.id,'freeze','probe',1);combat:step(now,false,noop);assert(not boss.slamAt)
    combat:clear()
end
do
    seats[1].talents={'talent_a_sven'};seats[1].gear={'gear_plumb_spear'};seats[1].artifacts={'art_mint'}
    assert(combat:begin({{a=1,b=3,id=9}},seat,8))
    local a,b=combat:camera(1),combat:camera(3)
    local c=member(nil,a).duel.core
    for i=1,6 do c:attack(a.id,b.id,'landed') end
    now=now+4;combat:step(now,false,noop)
    local s=c.stats.actors[a.id].sources
    assert(s.passive_sven.procs==3 and s.ult_sven.damage==124 and s.talent_a_sven.procs==1)
    assert(s.art_mint.procs==1 and c:value(a.id,'physicalReduction',0)==.05)
    assert(s.gear_plumb_spear.casts==1 and s.gear_plumb_spear.item==94)
    combat:clear()
end
do
    local d,a,b,c=setup({rune('attack','mana',35),rune('start','antiheal',.4),rune('start','antiheal',.3)})
    c:attack(1,2,'landed');b.hp=600;d:heal(b,'heal',100)
    assert(c.stats.actors[1].sources.left.mana==35 and math.abs(c.stats.actors[1].sources.left.blockedHealing-70)<1e-9)
    d:finish()
end
do
    local d,a,b,c=setup({rune('attack','shield',3),rune('shield','heal',4),rune('heal','shield',5)})
    a.hp=600;c:attack(1,2,'landed')
    assert(a.hp==604 and c:shieldTotal(1)==8 and #c.bus.diagnostics==0)
    d:finish()
end
print('p5_combat PASS')
