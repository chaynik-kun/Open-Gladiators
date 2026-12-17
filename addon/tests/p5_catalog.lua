package.path = (os.getenv('OG_CATALOG_LUA') or './game/scripts/vscripts') .. '/?.lua;' .. package.path
local new = require('lualib_bundle').__TS__New
local catalog = require('og.catalog')
local milestone = tonumber(arg[1] or '150')
assert(milestone == 70 or milestone == 100 or milestone == 150)
assert(#catalog.cards == 150)
while #catalog.cards > milestone do table.remove(catalog.cards) end
assert(catalog:validateCatalog())
local pool = new(require('og.card_pool').Pool)
local Shop = require('og.shop').Shop
local loadout = require('og.loadout')
local engine = require('og.combat_engine')
local runes = require('og.runes')
local now, damage = 0
local mode = {}
function mode:SetDamageFilter(f, obj) damage = function(p) return f(obj,p) end end
function mode:SetHealingFilter() end
GameRules = {GetGameTime=function() return now end, GetGameModeEntity=function() return mode end}
LinkLuaModifier = function() end
DAMAGE_TYPE_PHYSICAL,DAMAGE_TYPE_MAGICAL,DAMAGE_TYPE_PURE = 1,2,4
DOTA_DAMAGE_FLAG_HPLOSS = 32
engine.EngineDuel:install()
function ApplyDamage(p)
    local a,b = p.attacker,p.victim
    local event = {entindex_attacker_const=a.id, entindex_victim_const=b.id, damagetype_const=p.damage_type, damage=p.damage}
    if not damage(event) then return 0 end
    b.hp = math.max(0,b.hp-math.ceil(event.damage))
    engine:taken(b,a)
    return event.damage
end
local function unit(id)
    local u = {id=id,hp=1000,mana=0}
    function u:entindex() return self.id end
    function u:GetHealth() return self.hp end
    function u:GetMaxHealth() return 2000 end
    function u:SetHealth(n) self.hp=n end
    function u:Heal(n) self.hp=math.min(self.hp+n,2000) end
    function u:GetMana() return self.mana end
    function u:GetMaxMana() return 500 end
    function u:SetMana(n) self.mana=n end
    function u:IsAlive() return self.hp>0 end
    function u:IsNull() return false end
    function u:IsStunned() return false end
    function u:IsSilenced() return false end
    function u:AddNewModifier() end
    function u:RemoveModifierByName() end
    return u
end

local function exercise(binding, rune)
    local label = binding.id .. ':' .. rune.trigger .. ':' .. rune.op .. ':' .. binding.rank
    now = 0
    local d = new(engine.EngineDuel, 1, 1, now, true)
    local a,b = unit(1),unit(2)
    d:join(a); d:join(b)
    local core, op, trigger = d.core, rune.op, rune.trigger
    local power = rune.amount * (1+(binding.rank-1)*binding.scalePerRank)
    local spawned = false
    local function spawn(_,id,kind,hp,duration)
        assert(id == binding.id and kind == op and hp == power and duration == rune.duration, label)
        spawned = true
        return true
    end
    if op == 'dispel' then
        d.effects:define('debuff',{kind='status',harmful=true,amount=1})
        d.effects:apply('debuff',b,a,now)
    elseif op == 'purge' then core:gain(2,'ward',100,30) end
    if rune.chance then core:add(1,'procChance','test',1,0) end
    local pulse = runes:bindRunes(d,a,b,{{id=binding.id,rank=binding.rank,scalePerRank=binding.scalePerRank,runes={rune}}},spawn)
    local function procs()
        local row = core.stats.actors[1]
        local detail = row and row.sources[binding.id]
        return detail and detail.procs or 0
    end
    d:tick(now)
    if trigger ~= 'start' then assert(procs()==0,label) end
    if trigger=='timer' then
        now=rune.interval-0.01; d:tick(now); pulse(nil)
        assert(procs()==0,label)
        now=rune.interval; d:tick(now); pulse(nil)
    elseif trigger=='attack' then
        for i=1,rune.every or 1 do
            assert(procs()==0,label)
            core:attack(1,2,'landed')
        end
    elseif trigger=='cast' then d:cast(a,'probe')
    elseif trigger=='shield' then d:shield(a,'probe',20,10)
    elseif trigger=='heal' then d:heal(a,'probe',1)
    elseif trigger=='dodge' then core:attack(2,1,'dodge')
    elseif trigger=='hurt' then d:hit(b,a,'probe',1,'physical')
    elseif trigger=='low' then d:hit(b,a,'probe',550,'physical')
    elseif trigger~='start' then
        local events={crit='ON_CRITICAL',rage='ON_RAGE',freeze='ON_FREEZE'}
        core.bus:emit(assert(events[trigger]),{actor=1,target=2,source='probe'})
    end
    assert(procs()==1,label)
    if op=='save' or op=='revive' then
        d:hit(b,a,'lethal',3000,'pure')
        assert(a.hp==math.floor(power),label)
    elseif op=='summon' or op=='illusion' then assert(spawned,label)
    elseif op=='purge' then assert(core:shieldTotal(2)==0,label)
    elseif op=='dispel' then assert(not d.effects:has('debuff',a),label)
    elseif op=='shield' then assert(core:shieldTotal(1)==power,label)
    elseif op=='heal' then assert(a.hp==(trigger=='low' and 450 or trigger=='hurt' and 999 or 1000)+power,label)
    elseif op=='mana' then assert(a.mana==power,label)
    elseif op=='physical' or op=='magical' or op=='pure' or op=='loss' then assert(b.hp==1000-math.ceil(power),label)
    elseif op=='poison' or op=='regen' then
        local target = op=='poison' and b or a
        local before = target.hp
        now=now+1; d:tick(now); d.effects:tick(now)
        assert(target.hp==before+(op=='poison' and -math.ceil(power) or power),label)
    else
        local hostile = {antiheal=true,slow=true,freeze=true,stun=true,silence=true,weaken=true,vulnerable=true}
        local target = hostile[op] and b or a
        assert(d.effects:ids(target)[1]==binding.id,label)
    end
    d:finish()
    assert(not engine:member(a) and not engine:member(b),label)
end

local function hold(c)
    for i=1,c.copies do assert(pool:reserve(c.id,tostring(i))) end
end
for _,c in ipairs(catalog.cards) do hold(c) end
local checks,levels = 0,0
for _,c in ipairs(catalog.cards) do
    local id = c.id
    for i=1,c.copies do assert(pool:release(id,tostring(i))) end
    local shop = new(Shop,pool,0,1,c.tags)
    local threshold = c.rarity==1 and 0 or catalog.rules.thresholds[c.rarity]
    if threshold>0 then
        shop:roll({[c.school]=threshold-1},12)
        assert(shop.offers[1]=='',id)
    end
    for rank=1,c.maxLevel do
        shop:roll({[c.school]=threshold},12)
        assert(shop.offers[1]==id and shop:buy(1),id)
        local bindings = loadout:loadout({build=shop.owned,hero='test'})
        levels=levels+1
        if c.runes then
            local binding = bindings[1]
            assert(#bindings==1 and binding.id==id and binding.rank==rank and binding.runes==c.runes and binding.scalePerRank==c.scalePerRank,id)
            for _,r in ipairs(binding.runes) do exercise(binding,r); checks=checks+1 end
        else assert(#bindings==0,id) end
    end
    shop:roll({[c.school]=threshold},12)
    assert(shop.offers[1]=='',id)
    shop:eliminate()
    assert(pool:free(id)==c.copies and pool:invariant(),id)
    hold(c)
end
print('p5_catalog OK', #catalog.cards, 'cards',levels,'purchases',checks,'rune checks')
