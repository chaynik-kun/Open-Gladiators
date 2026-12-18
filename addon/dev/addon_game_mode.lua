local new = require('lualib_bundle').__TS__New
local cat = require('og.catalog')
local Combat = require('og.combat').Combat
local engine = require('og.combat_engine').EngineDuel
local loot = require('og.loot')
local phases = require('og.schedule')
local Progression = require('og.progression').Progression
local combat, seats, round, serial, deadline, active
local function reset()
    if combat then combat:clear() end
    combat = new(Combat)
    seats = {}
    for i, id in ipairs({'sven','axe'}) do seats[i] = {id=i-1,hero=id,build={},gear={},artifacts={},talents={}} end
    round, serial, active = 1, 0, false
end

local function progress(p)
    local levels = {ember=0,tide=0,storm=0,stone=0}
    for id,n in pairs(p.build) do
        for _, tag in ipairs(cat:card(id).tags) do levels[tag] = levels[tag]+n end
    end
    local stats = new(Progression):calculate(levels)
    stats.levels = levels
    p.progression = stats
end

local function run()
    if not Combat:validateMap() then return false end
    combat:clear()
    active = false
    for _,p in ipairs(seats) do progress(p) end
    serial = serial+1
    local duel = {id=serial,a=0,done=false}
    if not phases:isPve(round) then duel.b=1 end
    active=combat:begin({duel},function(_,id) return seats[id+1] end,round)
    deadline=GameRules:GetGameTime()+32
    if active and PlayerResource and PlayerResource:GetPlayer(0) then PlayerResource:SetCameraTarget(0,combat:camera(0)) end
    return active
end

local function stats()
    for _,p in ipairs(seats) do
        local row=combat.matchStats.players[p.id]
        if row then
            for source,counts in pairs(row.sources) do
                print('[OG-LAB] '..p.id..' '..source..' dmg='..counts.damage..' heals='..counts.healed..
                    ' absorbed='..counts.absorbed..' procs='..counts.procs..' saves='..counts.saves..' revives='..counts.revives)
            end
        end
    end
end

local function tick()
    if active then
        local now=GameRules:GetGameTime()
        combat:step(now,now>=deadline,function(_,_,victor)
            print('[OG-LAB] round='..round..' winner='..tostring(victor));stats();active=false
        end)
        if not active then
            if PlayerResource and PlayerResource:GetPlayer(0) then PlayerResource:SetCameraTarget(0,nil) end
            combat:clear()
        end
    end
    return .1
end

local function command(_, verb, a, b, c)
    if not IsInToolsMode() or (IsDedicatedServer and IsDedicatedServer()) then return end
    if Convars.GetCommandClient then
        local client=Convars:GetCommandClient()
        if client and client:GetPlayerID()~=0 then return end
    end
    if verb=='reset' then reset(); return end
    if verb=='stats' then stats(); return end
    if verb=='restart' then if not run() then print('[OG-LAB] arena unavailable') end;return end
    if verb=='run' then
        local n=tonumber(a)
        if not n or n<1 or n>50 or n%1~=0 or n==16 then print('[OG-LAB] invalid combat round');return end
        round=n;if not run() then print('[OG-LAB] arena unavailable') end;return
    end
    local seat=tonumber(a)
    local p=seat and seats[seat+1]
    if active or not p then print('[OG-LAB] idle seat 0 or 1 required');return end
    if verb=='hero' and cat:hero(b) then p.hero=b;p.talents={}
    elseif verb=='card' then
        local card=cat:card(b);local n=tonumber(c or 1)
        if not card or not n or n<0 or n>card.maxLevel or n%1~=0 then print('[OG-LAB] invalid card or level');return end
        p.build[b]=n>0 and n or nil
    elseif verb=='gear' or verb=='artifact' then
        local src, dst=verb=='gear' and loot.gear or loot.artifacts,verb=='gear' and p.gear or p.artifacts
        for _,id in ipairs(dst) do if id==b then return end end
        for _,item in ipairs(src) do if item.id==b then dst[#dst+1]=b;return end end
        print('[OG-LAB] unknown reward');return
    elseif verb=='talent' then
        for _,item in ipairs(loot.profiles[p.hero].talents) do if item.id==b then p.talents={b};return end end
    elseif verb=='craft' then
        local recipe=require('og.p5'):craft(b)
        if recipe then p.custom=recipe end
    elseif verb=='threshold' then
        local need=tonumber(c)
        if need~=4 and need~=10 and need~=20 and need~=40 then return end
        local build={}
        for _,card in ipairs(cat.cards) do
            if need==0 then break end
            if card.rarity==1 and #card.tags==1 and card.school==b and card.effect~='native' then
                local rank=math.min(need,card.maxLevel);build[card.id]=rank;need=need-rank
            end
        end
        if need~=0 then print('[OG-LAB] unknown school or insufficient catalogue levels');return end
        p.build,p.altar=build,b
    else print('[OG-LAB] reset | hero/card/gear/artifact/talent/craft/threshold <seat> ... | run <round> | restart | stats');return end
    progress(p)
end

function Precache(context) Combat:precache(context) end
function Activate()
    if not IsInToolsMode() or (IsDedicatedServer and IsDedicatedServer()) then return end
    reset()
    engine:install()
    GameRules:SetHeroSelectionTime(0)
    GameRules:SetPreGameTime(0)
    GameRules:GetGameModeEntity():SetCustomGameForceHero('npc_dota_hero_wisp')
    Convars:RegisterCommand('og_lab',command,'Open Gladiators local Tools-only duel lab',16384)
    GameRules:GetGameModeEntity():SetContextThink('og_lab',tick,.1)
end
return {state=function() return {seats=seats,combat=combat} end}