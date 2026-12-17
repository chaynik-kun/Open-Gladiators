package.path = './game/scripts/vscripts/?.lua;' .. package.path
local Match = require('og.match').Match
local catalog = require('og.catalog')
local newLua = require('lualib_bundle').__TS__New
local function new()
    return newLua(Match, 431, 8)
end
local function enter(m)
    assert(m:addHuman(0))
    assert(m:start())
    assert(m.phase == 'selection')
    assert(m:act(0, {kind='pick', seq=1, key='sven'}))
    assert(m:advance())
    assert(m.phase == 'prepare')
    return m:player(0)
end
local function winBattles(m)
    local seen = {}
    for _, duel in ipairs(m.duels) do
        assert(not seen[duel.a]); seen[duel.a] = true
        if duel.b ~= nil then assert(not seen[duel.b]); seen[duel.b] = true end
        assert(not m:resolve(duel.id, -9))
        assert(m:resolve(duel.id, duel.a))
        assert(not m:resolve(duel.id, duel.a))
    end
end
local function runMatch(seed, people)
    local m = newLua(Match, seed, 8)
    for id = 0, people - 1 do assert(m:addHuman(id)) end
    assert(m:start() and m:advance())
    for _, seat in ipairs(m:seats()) do assert(catalog.hero(nil, seat.hero), 'unassigned gladiator after selection') end
    local count, sawPve, sawPvp = 0, false, false
    while m.phase ~= 'finished' do
        assert(m.phase == 'prepare' and m:advance())
        if m.phase=="prepare" then assert(m.round==17 and m:advance());count=count+1 end
        assert(#m.duels > 0)
        for _, d in ipairs(m.duels) do
            if d.b == nil then sawPve = true else sawPvp = true end
        end
        winBattles(m)
        assert(m:advance())
        count = count + 1
        assert(count <= 80)
    end
    assert(sawPve and sawPvp and m.winner ~= nil and m.history[#m.history].round == count)
    return m, count
end
local m = new()
assert(not m:addHuman(8) and not m:addHuman(-1) and not m:addHuman(1.5))
local player = enter(m)
assert(player.economy:balance() == 400 and player.hero == 'sven')
assert(not m:act(1, {kind='reroll', seq=1}))
assert(not m:act(0, {kind='buy', seq=2, slot=1, rev=player.rev - 1}))
assert(not m:act(0, {kind='buy', seq=2, slot=999, rev=player.rev}))
assert(not m:act(0, {kind='reroll', seq=1}))
local offer = player.offers[1]
local paid = catalog.card(nil, offer).price
local request = {kind='buy', seq=2, slot=1, rev=player.rev}
assert(m:act(0, request) and player.economy:balance() == 400 - paid and player.build[offer] == 1)
assert(not m:act(0, request) and player.economy:balance() == 400 - paid)
assert(m:act(0, {kind='reroll', seq=3, rev=player.rev}) and player.economy:balance() == 380 - paid)
assert(m:act(0, {kind='sell', seq=4, key=offer, rev=player.rev}) and player.build[offer] == nil)
assert(m:act(0, {kind='altar', seq=5, key=m.active[1]}) and not m:act(0, {kind='altar', seq=6, key='storm'}))
assert(m:advance() and m.phase == 'battle')
assert(not m:advance() and not m:act(0, {kind='reroll', seq=6, rev=player.rev}))
winBattles(m)
assert(m:advance() and m.round == 2)
assert(m:setConnected(0, false) and not m:act(0, {kind='reroll', seq=7, rev=player.rev}))
assert(m:setConnected(0, true) and m:player(0) == player)
local a, x = runMatch(1, 1)
local b, y = runMatch(1, 1)
assert(a.winner == b.winner and x == y)
runMatch(444, 8)
for seed = 1, 32 do runMatch(seed, 0) end
print('PASS: phases, slots, authenticated seat model, replay and stale offer rejection, reconnect, PvP/PvE rounds, elimination and deterministic completion')