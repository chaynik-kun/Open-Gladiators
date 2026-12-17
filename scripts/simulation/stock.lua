-- 原生技能只近似施法节奏和命中效果，选技仍由战斗模块负责
local spells = require('og.catalog').stockSpells
local profiles = {
    sven_storm_bolt = {stun=1.25, damage=95, cd=14},
    zuus_lightning_bolt = {stun=0.1, damage=110, cd=6},
    vengefulspirit_magic_missile = {stun=1, damage=90},
    lina_light_strike_array = {stun=1.25, point=0.5},
    slardar_slithereen_crush = {stun=0.75, physical=true},
    axe_battle_hunger = {damage=20, step=7, ticks=5, physical=true},
    tiny_avalanche = {stun=1, damage=100},
    ember_spirit_searing_chains = {root=1.5, damage=45, step=12, ticks=2},
    dragon_knight_breathe_fire = {damage=90},
    drow_ranger_wave_of_silence = {silence=3, damage=0, step=0},
    windrunner_shackleshot = {stun=1, damage=0, step=0},
    razor_plasma_field = {damage=115, cd=12},
    tidehunter_gush = {damage=100, slow=3},
    morphling_waveform = {damage=100, mana=115},
}
local Ability = {}
Ability.__index = Ability
function Ability:GetAbilityName() return self.name end
function Ability:IsNull() return self.owner:IsNull() end
function Ability:IsItem() return false end
function Ability:SetLevel(level) self.level=level end
function Ability:GetManaCost(rank) return (self.profile.mana or 80)+10*rank end
function Ability:GetCastPoint() return self.profile.point or 0.3 end
function Ability:GetEffectiveCastRange() return 650 end
function Ability:GetSpecialValueFor() return self.spell.fallbackRadius end
function Ability:IsInAbilityPhase() return self.owner.casting==self end
function Ability:IsFullyCastable()
    return GameRules:GetGameTime()>=self.ready and self.owner.mana>=self:GetManaCost(self.level-1)
end

function Ability:start(target, point)
    local u = self.owner
    assert(self:IsFullyCastable() and not u.casting and (not target or u.foe==target))
    self.due = GameRules:GetGameTime()+self:GetCastPoint()
    self.target, self.point, u.casting = target or u.foe, point, self
end

local function impact(a, victim)
    local p = a.profile
    local power = (p.damage or 85)+(p.step or 40)*(a.level-1)
    if power>0 then
        ApplyDamage({attacker=a.owner,victim=victim,ability=a,damage=power,
            damage_type=p.physical and DAMAGE_TYPE_PHYSICAL or DAMAGE_TYPE_MAGICAL})
    end
end

function Ability:complete(now)
    local u, t, p = self.owner, self.target, self.profile
    if u:IsStunned() or u:IsSilenced() or not t:IsAlive() then
        u.casting=nil
        u:count('interrupted')
        return
    end
    if now<self.due then return end
    u.casting=nil
    if not self:IsFullyCastable() then return end
    self.ready=now+(p.cd or 10)
    u:SetMana(u.mana-self:GetManaCost(self.level-1))
    u.mod:OnAbilityFullyCast({unit=u,ability=self})
    if self.point and t:distance(self.point)>280 then return end
    if self.spell.mode=='radius' and t:distance(u.pos)>self.spell.fallbackRadius then return end
    for _,kind in ipairs({'stun','silence','root','slow'}) do
        if p[kind] then t:control(kind,p[kind]) end
    end
    impact(self,t)
    if p.ticks then self.remaining, self.nextTick=p.ticks-1, now+1 end
end

function Ability:pulse(now)
    if not self.nextTick or now<self.nextTick or not self.target:IsAlive() then return end
    impact(self,self.target)
    self.remaining=self.remaining-1
    self.nextTick=self.remaining>0 and now+1 or nil
end

return function(unit,name)
    return setmetatable({name=name,owner=unit,ready=0,profile=assert(profiles[name],name),
        spell=assert(spells[name])},Ability)
end
