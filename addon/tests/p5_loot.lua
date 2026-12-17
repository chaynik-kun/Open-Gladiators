package.path = (arg[1] or './game/scripts/vscripts') .. '/?.lua;' .. package.path
local roster = require('og.roster')
local loot = require('og.loot')
assert(not package.loaded['og.catalog'])
local original = { 'sven', 'axe', 'tiny', 'lina', 'ember_spirit', 'dragon_knight', 'drow_ranger',
    'windrunner', 'razor', 'tidehunter', 'slardar', 'morphling' }
local base = {{id = 'sentinel'}}
local expanded = roster:expandRoster(base)
assert(#base == 1 and expanded[1] == base[1] and #expanded >= 31)
assert(#roster:expandRoster(base) == #expanded)
local function index(list)
    local result = {}
    for _, value in ipairs(list) do result[value] = true end
    return result
end
local catalog = require('og.catalog')
local schools = index(catalog.schools)
local ids, stats = {}, {}
local function claim(id)
    assert(#id <= 32 and id:match('^[a-z][a-z0-9_]*$') and not ids[id], id)
    ids[id] = true
end
for _, card in ipairs(catalog.cards) do claim(card.id) end
local function verifyHeroes(heroes)
    for i, hero in ipairs(heroes) do
        claim(hero.id)
        assert(not original[i] or original[i] == hero.id)
        assert(schools[hero.school] and hero.hp > 0 and hero.attack > 0 and hero.range > 0 and hero.speed > 0, hero.id)
        local key = table.concat({hero.hp, hero.attack, hero.speed, hero.range}, '/')
        assert(not stats[key], hero.id)
        stats[key] = true
    end
end

local p5 = require('og.p5')
local triggers, ops = index(p5.triggers), index(p5.operations)
local fractional = index({'armor','haste','slow','reflect','leech','weaken','evasion','vulnerable','antiheal','crit','spellcrit','amplify'})
local function positive(n) return type(n) == 'number' and n > 0 and n < math.huge end
local names, seenOps, total = {}, {}, 0
local function label(item)
    assert(item.en:match('[A-Za-z]') and item.ru:match('[\208\209]') and not names[item.en] and not names[item.ru], item.en)
    names[item.en], names[item.ru] = true, true
end
local function reward(item)
    claim(item.id)
    label(item)
    assert(item.icon:match('^[a-z_]+$') and #item.runes >= 1, item.id)
    assert(item.descEn:match('[A-Za-z]') and item.descRu:match('[\208\209]') and item.descEn ~= item.descRu, item.id)
    local parts = {}
    for _, r in ipairs(item.runes) do
        assert(triggers[r.trigger] and ops[r.op] and positive(r.amount), item.id)
        assert(not fractional[r.op] or r.amount <= 1, item.id)
        assert((r.trigger == 'timer') == positive(r.interval), item.id)
        if r.chance then assert(positive(r.chance) and r.chance <= 1, item.id) end
        for _, key in ipairs({'every','stacks','limit'}) do
            if r[key] then assert(positive(r[key]) and r[key] % 1 == 0, item.id) end
        end
        if r.duration then assert(positive(r.duration), item.id) end
        if r.cd then assert(positive(r.cd), item.id) end
        seenOps[r.op] = true
        table.insert(parts, r.trigger .. '/' .. r.op)
    end
    for _, field in ipairs({'income','interest','discount','freeRolls','levels'}) do
        if item[field] then
            assert(positive(item[field]), item.id)
            table.insert(parts, field .. (item.school or ''))
        end
    end
    assert((item.school == nil and item.levels == nil) or (schools[item.school] and item.levels), item.id)
    total = total + 1
    table.sort(parts)
    return table.concat(parts, ' ')
end
local designs = {}
local function pool(items, minimum)
    assert(#items >= minimum)
    for _, item in ipairs(items) do
        local key = reward(item)
        assert(not designs[key], item.id .. ' duplicates ' .. tostring(designs[key]))
        designs[key] = item.id
    end
end
pool(loot.gear, 40)
print('Gear OK', #loot.gear)
pool(loot.artifacts, 50)
local fields = {}
for _, item in ipairs(loot.artifacts) do
    for _, key in ipairs({'income','interest','discount','freeRolls'}) do
        if item[key] then fields[key] = true end
    end
    if item.school then fields[item.school] = true end
end
for school in pairs(schools) do assert(fields[school], school) end
assert(fields.income and fields.interest and fields.discount and fields.freeRolls)
print('Artifacts OK', #loot.artifacts)
assert(#catalog.heroes == #original + #expanded - 1, 'catalog must export the expanded roster')
verifyHeroes(catalog.heroes)
print('Roster OK', #catalog.heroes)
local count, passives, ultimates, branches = 0, {}, {}, {}
for id in pairs(loot.profiles) do
    assert(catalog:hero(id), id)
    count = count + 1
end
assert(count == #catalog.heroes)
for _, hero in ipairs(catalog.heroes) do
    local p = assert(loot.profiles[hero.id], hero.id)
    label(p)
    local passive, ultimate = reward(p.passive), reward(p.ultimate)
    assert(not passives[passive] and not ultimates[ultimate] and passive ~= ultimate, hero.id)
    passives[passive], ultimates[ultimate] = true, true
    assert(#p.talents == 2 and p.talents[3] == nil, hero.id)
    local first, second = reward(p.talents[1]), reward(p.talents[2])
    assert(first ~= second and not branches[first] and not branches[second], hero.id .. ': ' .. first .. ', ' .. second)
    branches[first], branches[second] = true, true
end
for op in pairs(ops) do assert(seenOps[op], op) end
print('Profiles OK', count, 'talents', count * 2, 'total rewards', total)

local Match = require('og.match').Match
local new = require('lualib_bundle').__TS__New
local bindings = require('og.loadout').loadout
assert(require('og.schedule').schedule.talentLevel == 2)
local function checkLoadout(p, expected)
    local byId = {}
    for _, item in ipairs(expected) do byId[item.id] = item.runes end
    local actual = bindings(nil, p)
    assert(#actual == #expected, p.hero)
    for _, b in ipairs(actual) do
        assert(byId[b.id] == b.runes and b.rank == 1 and b.scalePerRank == 0, b.id)
        byId[b.id] = nil
    end
end
local function start(hero)
    local m = new(Match, 314, 2)
    assert(m:addHuman(0) and m:start() and m:act(0, {kind='pick', key=hero.id, seq=1}) and m:advance())
    local p = m:player(0)
    assert(p.hero == hero.id and p.progression.gladiatorLevel == 1 and not p.choice)
    return m, p
end
local function selectReward(m, p, kind, key)
    return m:act(0, {kind=kind, key=key, seq=p.seq+1, rev=p.rev})
end
for _, hero in ipairs(catalog.heroes) do
    local profile = loot.profiles[hero.id]
    for which, talent in ipairs(profile.talents) do
        local m, p = start(hero)
        checkLoadout(p, {profile.passive, profile.ultimate})
        assert(not selectReward(m, p, 'talent', talent.id))
        local card = assert(catalog:card(p.offers[1]))
        p.build[card.id] = catalog.rules.thresholds[1] - 1
        m:recalculate(p)
        assert(p.progression.gladiatorLevel == 1 and not p.choice)
        p.build[card.id] = catalog.rules.thresholds[1]
        m:recalculate(p)
        assert(p.progression.gladiatorLevel == 2 and p.choice.kind == 'talent' and #p.choice.options == 2)
        assert(index(p.choice.options)[talent.id] and not selectReward(m, p, 'talent', profile.passive.id))
        assert(selectReward(m, p, 'talent', talent.id) and p.talents[1] == talent.id and not p.choice)
        assert(not selectReward(m, p, 'talent', profile.talents[3-which].id))
        p.build[card.id] = nil
        checkLoadout(p, {profile.passive, profile.ultimate, talent})
    end
end
for kind, items in pairs({gear=loot.gear, artifact=loot.artifacts}) do
    for _, item in ipairs(items) do
        local hero = catalog.heroes[1]
        local m, p = start(hero)
        if item.school then m.active = {item.school} end
        p.choice = {kind=kind, options={item.id}, round=m.round}
        assert(selectReward(m, p, kind, item.id), item.id)
        local profile = loot.profiles[p.hero]
        checkLoadout(p, {profile.passive, profile.ultimate, item})
        if item.school then assert(p.progression.levels[item.school] == item.levels, item.id) end
        assert(p.discount == (item.discount or 0) and p.freeRolls == (item.freeRolls or 0), item.id)
        assert(p.economy.extraIncome == (item.income or 0) and p.economy.extraRate == (item.interest or 0), item.id)
    end
end
print('Match and loadout OK')

local EngineDuel = require('og.combat_engine').EngineDuel
local bind = require('og.runes').bindRunes
local now, filter
local mode = {SetHealingFilter=function() end, SetDamageFilter=function(_, callback, ctx)
    filter = function(event) return callback(ctx, event) end
end}
GameRules = {GetGameModeEntity=function() return mode end, GetGameTime=function() return now end}
DAMAGE_TYPE_PHYSICAL, DAMAGE_TYPE_MAGICAL, DAMAGE_TYPE_PURE, DOTA_DAMAGE_FLAG_HPLOSS = 1, 2, 4, 32
function LinkLuaModifier() end
EngineDuel:install()
local function unit(id)
    local u = {hp=5000, mana=0}
    function u:entindex() return id end
    function u:IsNull() return false end
    function u:IsAlive() return self.hp > 0 end
    function u:IsStunned() return false end
    function u:IsSilenced() return false end
    function u:GetHealth() return self.hp end
    function u:GetMaxHealth() return 10000 end
    function u:Heal(n) self.hp = self.hp + n end
    function u:GetMana() return self.mana end
    function u:GetMaxMana() return 100 end
    function u:SetMana(n) self.mana = n end
    function u:AddNewModifier() end
    function u:RemoveModifierByName() end
    return u
end
function ApplyDamage(hit)
    local target = hit.victim
    local event = {entindex_attacker_const=hit.attacker:entindex(), entindex_victim_const=target:entindex(), damage=hit.damage}
    if filter(event) then
        target.hp = target.hp - event.damage
        require('og.combat_engine'):taken(target, hit.attacker)
    end
end
local events = {attack='ON_ATTACK_LANDED', hurt='ON_DAMAGE_TAKEN', crit='ON_CRITICAL', dodge='ON_DODGE',
    shield='ON_SHIELD_GAIN', heal='ON_HEAL', low='ON_LOW_HEALTH', cast='ON_ABILITY_CAST', freeze='ON_FREEZE', rage='ON_RAGE'}
local checked = 0
local function exercise(item)
    for _, r in ipairs(item.runes) do
        now = 0
        local duel, owner, enemy = new(EngineDuel, 4, 1, now, true), unit(1), unit(2)
        duel:join(owner)
        duel:join(enemy)
        local spawned = false
        local pulse = bind(nil, duel, owner, enemy, {{id=item.id, rank=1, scalePerRank=0, runes={r}}},
            function(_, source, kind, hp, duration)
                spawned = source == item.id and kind == r.op and hp == r.amount and duration == r.duration
                return true
            end)
        duel:tick(now)
        local reverse = r.trigger == 'hurt' or r.trigger == 'low' or r.trigger == 'dodge'
        local event = {actor=reverse and 2 or 1, target=reverse and 1 or 2, source='fixture', context={rules={proc=true}}}
        if r.trigger == 'timer' then
            now = r.interval
            duel:tick(now)
            pulse(nil)
        elseif r.trigger ~= 'start' then
            for i=1,(r.chance and 50 or r.every or 1) do duel.core.bus:emit(assert(events[r.trigger]), event) end
        end
        local stats = duel.core.stats.actors[1].sources[item.id]
        assert(stats and stats.procs > 0, item.id .. '/' .. r.trigger)
        if r.op == 'summon' or r.op == 'illusion' then assert(spawned, item.id) end
        if r.op == 'shield' then assert(duel.core:shieldTotal(1) == r.amount, item.id) end
        if r.op == 'heal' then assert(owner.hp == 5000 + r.amount, item.id) end
        if r.op == 'mana' then assert(owner.mana == r.amount, item.id) end
        if r.op == 'physical' or r.op == 'pure' or r.op == 'loss' or r.op == 'magical' then
            assert(enemy.hp == 5000 - r.amount, item.id)
        end
        duel:finish()
        checked = checked + 1
    end
end
for _, item in ipairs(loot.gear) do exercise(item) end
for _, item in ipairs(loot.artifacts) do exercise(item) end
for _, profile in pairs(loot.profiles) do
    exercise(profile.passive)
    exercise(profile.ultimate)
    for _, talent in ipairs(profile.talents) do exercise(talent) end
end
print('Rune triggers OK', checked)
