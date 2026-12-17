local new = require('lualib_bundle').__TS__New
local engine = require('og.combat_engine')
local Combat = require('og.combat').Combat
local catalog = require('og.catalog')
local ability = require('stock')
local loot = require('og.loot')
local group = {custom='custom'}
for _,profile in pairs(loot.profiles) do
    group[profile.ultimate.id]='ultimate'
    group[profile.passive.id]='passive'
    for _,t in ipairs(profile.talents) do group[t.id]='talent' end
end
for _,item in ipairs(loot.gear) do group[item.id]='gear' end
for _,item in ipairs(loot.artifacts) do group[item.id]='artifact' end
local now, units, record, arenas
local dt, limit = 0.25, 32
local mode = {}
function mode:SetDamageFilter(f) self.damage=f end
function mode:SetHealingFilter(f) self.heal=f end
GameRules = {GetGameModeEntity=function() return mode end, GetGameTime=function() return now end}
DOTA_TEAM_GOODGUYS, DOTA_TEAM_BADGUYS = 2, 3
DAMAGE_TYPE_PHYSICAL, DAMAGE_TYPE_MAGICAL, DAMAGE_TYPE_PURE = 1, 2, 4
DOTA_DAMAGE_FLAG_REFLECTION, DOTA_DAMAGE_FLAG_HPLOSS = 16, 32
ACT_DOTA_CAST_ABILITY_1 = 1510
MODIFIER_STATE_STUNNED, MODIFIER_STATE_FROZEN, MODIFIER_STATE_SILENCED = 1, 2, 3
function IsServer() return true end
function class(t) return t end
function LinkLuaModifier(name, path)
    require((path:gsub('/', '.')))
    assert(_G[name],name)
end
engine.EngineDuel:install()

function Vector(x,y,z) return {x=x,y=y,z=z} end
Entities = {FindByName=function(_,_,name)
    local index, side = name:match('og_arena_(%d+)_([ab])')
    local x = tonumber(index)*3000+(side=='b' and 480 or 0)
    return {GetAbsOrigin=function() return Vector(x,0,0) end}
end}
function FindClearSpaceForUnit(u,pos) u.pos=pos end
function UTIL_Remove(u)
    assert(not u.removed and not engine.member(nil,u),'unit cleanup')
    u.removed=true
end

local function add(t,k,v) t[k]=(t[k] or 0)+v end
local Unit = {}
Unit.__index=Unit
function CreateUnitByName(name,at,_,_,_,team)
    local ranged = name=='og_ranged'
    local arena = assert(arenas[math.floor(at.x/3000+0.5)])
    local u = setmetatable({id=#units+1,pos=at,team=team,hp=1,mana=0,maxMana=100,armor=2,
        speed=300,range=ranged and 550 or 150,rate=ranged and 1.55 or 1.5,
        abilities={},status={},nextAttack=0,arena=arena},Unit)
    units[u.id]=u
    return u
end
function Unit:count(k,v) add(self.arena.adapter,k,v or 1) end
function Unit:entindex() return self.id end
function Unit:IsNull() return self.removed==true end
function Unit:IsAlive() return not self.removed and self.hp>0 end
function Unit:GetTeamNumber() return self.team end
function Unit:GetAbsOrigin() return self.pos end
function Unit:SetModel() end
function Unit:SetOriginalModel() end
function Unit:StartGesture() end
function Unit:RemoveGesture() end
function Unit:SetBaseMaxHealth(h) self.max=h end
function Unit:SetMaxHealth(h) self.max=h end
function Unit:SetHealth(h) self.hp=h end
function Unit:GetHealth() return self.hp end
function Unit:GetMaxHealth() return self.max end
function Unit:GetHealthPercent() return self.hp*100/self.max end
function Unit:SetBaseDamageMin(d) self.low=d end
function Unit:SetBaseDamageMax(d) self.high=d end
function Unit:GetBaseDamageMin() return self.low end
function Unit:SetBaseMoveSpeed(s) self.speed=s end
function Unit:GetPhysicalArmorBaseValue() return self.armor end
function Unit:SetPhysicalArmorBaseValue(a) self.armor=a end
function Unit:GetMana() return self.mana end
function Unit:GetMaxMana() return self.maxMana end
function Unit:SetMaxMana(m) self.maxMana=m end
function Unit:SetMana(m)
    if m<self.mana then self:count('mana_spent',self.mana-m) end
    self.mana=math.min(self.maxMana,math.max(0,m))
end
function Unit:Heal(h)
    local event={entindex_target_const=self.id,entindex_healer_const=self.id,heal=h}
    if mode:heal(event) then self.hp=math.min(self.max,self.hp+event.heal) end
end
function Unit:AddAbility(name)
    local a=ability(self,name)
    self.abilities[#self.abilities+1]=a
    return a
end
function Unit:CastAbilityOnTarget(t,a) a:start(t) end
function Unit:CastAbilityOnPosition(p,a) a:start(nil,p) end
function Unit:CastAbilityNoTarget(a) a:start() end
function Unit:control(k,duration)
    self.status[k]=math.max(self.status[k] or 0,now+duration)
    self:count('controls')
end
function Unit:active(k) return (self.status[k] or 0)>now end
function Unit:state(k)
    return self.mod:CheckState()[k]
end
function Unit:IsStunned() return self:active('stun') or self:state(MODIFIER_STATE_STUNNED) end
function Unit:IsSilenced() return self:active('silence') or self:state(MODIFIER_STATE_SILENCED) end
function Unit:AddNewModifier(_,_,name,params)
    if name=='modifier_stunned' then return self:control('stun',params.duration) end
    assert(name=='modifier_og_combat',name)
    self.mod=setmetatable({GetParent=function() return self end},{__index=modifier_og_combat})
    local member=assert(engine.member(nil,self))
    self.core=member.duel.core
    if member.owner then self:count(member.kind=='illusion' and 'illusions' or 'summons') end
    return self.mod
end
function Unit:RemoveModifierByName(name)
    if name=='modifier_og_combat' then self.mod=nil end
end

-- 先交给过滤器处理护盾和致命伤，再按实扣生命值触发回调
function ApplyDamage(data)
    local a,b,kind=data.attacker,data.victim,data.damage_type
    if not b:IsAlive() then return 0 end
    local incoming={attacker=a,unit=b,target=b,inflictor=data.ability,damage_type=kind,
        original_damage=data.damage,damage_flags=data.damage_flags or 0}
    b.mod:GetModifierIncomingDamageConstant(incoming)
    local factor=1
    if kind==DAMAGE_TYPE_MAGICAL then factor=0.85
    elseif kind==DAMAGE_TYPE_PHYSICAL then factor=1-0.06*b.armor/(1+0.06*math.abs(b.armor)) end
    local event={entindex_attacker_const=a.id,entindex_victim_const=b.id,
        damage=data.damage*factor,damagetype_const=kind}
    a:count('filtered')
    if not mode:damage(event) then return 0 end
    local loss=math.min(b.hp,event.damage)
    b.hp=b.hp-loss
    incoming.damage=loss
    b.mod:OnTakeDamage(incoming)
    if not b:IsAlive() then b.mod:OnDeath(incoming) end
    return loss
end

function Unit:Stop() self.target,self.goal,self.swing=nil,nil,nil end
function Unit:MoveToPosition(p) self:Stop(); self.goal=p end
function Unit:MoveToTargetToAttack(t)
    assert(t.arena==self.arena and t.team~=self.team,'invalid target')
    self.target,self.goal=t,nil
end
function Unit:distance(p)
    local x,y=p.x-self.pos.x,p.y-self.pos.y
    return math.sqrt(x*x+y*y)
end
function Unit:walk(p,stop)
    if self:active('root') then return end
    local d=self:distance(p)
    if d<=stop then return end
    local speed=self.speed*math.max(0.1,1+self.mod:GetModifierMoveSpeedBonus_Percentage()/100-(self:active('slow') and 0.3 or 0))
    local stride=math.min(d-stop,speed*dt)/d
    self.pos=Vector(self.pos.x+(p.x-self.pos.x)*stride,self.pos.y+(p.y-self.pos.y)*stride,0)
end
function Unit:land(p)
    local t=p.target
    self.mod:OnAttack(p)
    local power=(self.low+self.high)*0.5+self.mod:GetModifierPreAttack_BonusDamage()
    local crit=self.mod:GetModifierPreAttack_CriticalStrike(p)
    if self.core:roll(t.mod:GetModifierEvasion_Constant()/100) then
        p.fail_type=3
        self.mod:OnAttackFail(p)
    else
        self.mod:OnAttackLanded(p)
        if t:IsAlive() and self:IsAlive() then
            ApplyDamage({attacker=self,victim=t,damage_type=DAMAGE_TYPE_PHYSICAL,
                damage=power*math.max(1,crit/100)})
        end
    end
    self.mod:OnAttackRecordDestroy(p)
end
function Unit:step()
    if not self.mod or not self:IsAlive() then return end
    local gain=math.min(self.maxMana-self.mana,9*dt)
    if gain>0 then
        self:SetMana(self.mana+gain)
        self.mod:OnManaGained({unit=self,gain=gain})
    end
    for _,a in ipairs(self.abilities) do a:pulse(now) end
    if self.casting then self.casting:complete(now); self.swing=nil; return end
    if self:IsStunned() then self.swing=nil; self:count('stunned_ticks'); return end
    if self.goal then return self:walk(self.goal,0) end
    local t=self.target
    if not t or not t:IsAlive() then return end
    if self.swing then
        if now>=self.swing.due then self:land(self.swing); self.swing=nil end
    elseif self:distance(t.pos)>self.range then self:walk(t.pos,self.range)
    elseif now>=self.nextAttack then
        record=record+1
        local speed=math.max(0.2,1+self.mod:GetModifierAttackSpeedBonus_Constant()/100)
        self.nextAttack=now+self.rate/speed
        self.swing={attacker=self,target=t,record=record,due=now+0.35/speed}
        self.mod:OnAttackStart(self.swing)
    end
end

local function result(e,stats,victor,duration)
    local d=e.duel
    local data={id=d.id,a=d.a,b=d.b or -1,winner=victor or -2,duration=duration,
        adapter=e.a.unit.arena.adapter,combat={},casts_by_source={},stock_casts={}}
    local function summarize(u)
        local row=stats.actors[u.id]
        if not row then return 0 end
        for k,n in pairs(row.total) do
            if n~=0 then add(data.combat,k,n) end
        end
        for id,s in pairs(row.sources) do
            if group[id] and s.procs>0 then add(data.combat,group[id]..'_procs',s.procs) end
            if s.casts>0 then
                add(data.casts_by_source,id,s.casts)
                if catalog.stockSpells[id] then add(data.stock_casts,id,s.casts) end
            end
        end
        return row.total.damage
    end
    data.damage_a=summarize(e.a.unit)
    data.damage_b=summarize(e.b.unit)
    return data
end

local function run(combat,match,emit)
    local start=match.round*64
    now, units, record, arenas=start,{},0,{}
    for i in ipairs(match.duels) do arenas[i]={adapter={}} end
    local function seat(_,id) return match:player(id) end
    assert(combat:begin(match.duels,seat,match.round),'combat.begin')
    local byId={}
    for _,e in ipairs(combat.encounters) do
        byId[e.duel.id]=e
        e.a.unit.foe,e.b.unit.foe=e.b.unit,e.a.unit
    end
    local left=#match.duels
    local function resolve(_,id,victor)
        assert(match:resolve(id,victor),'resolve')
        emit('duel',result(byId[id],assert(combat.lastStats[id]),victor,now-start))
        left=left-1
    end
    -- 到时停止新动作，留出时间处理复活等待队列
    for tick=1,(limit+8)/dt do
        now=start+tick*dt
        if now-start<limit then
            for _,e in ipairs(combat.encounters) do
                if not e.duel.done then e.engine.core:tick(now) end
            end
            for i=1,#units do
                local u=units[i]
                if tick%2==0 then u=units[#units+1-i] end
                u:step()
            end
        end
        combat:step(now,now-start>=limit,resolve)
        if left==0 then return end
    end
    error('combat pending after grace period')
end

return function()
    local combat=new(Combat)
    return function(match,emit)
        local ok,err=pcall(run,combat,match,emit)
        combat:clear()
        if not ok then
            for _,u in ipairs(units) do
                local m=engine.member(nil,u)
                if m then m.duel:finish() end
            end
            error(err,0)
        end
        for _,u in ipairs(units) do assert(u.removed and not u.mod,'unit leak') end
    end
end
