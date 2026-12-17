package.path = './game/scripts/vscripts/?.lua;' .. package.path
local progression = require('og.progression')
local Progression = progression.Progression
local newLua = require('lualib_bundle').__TS__New

local p = newLua(Progression)
local levels = {ember = 20, tide = 4, storm = 0, stone = 0}
local state = p:calculate(levels)
assert(state.gladiatorLevel == 5)
assert(state.rarities.ember == 3)
assert(state.rarities.tide == 1)
assert(state.next.ember == 40)
assert(state.next.tide == 10)
assert(state.bonuses.ember > 0 and state.bonuses.tide > 0)
local hybrid = p:calculate({ember = 10, tide = 10, storm = 0, stone = 0})
assert(hybrid.gladiatorLevel == 5)
assert(hybrid.rarities.ember == 2 and hybrid.rarities.tide == 2)
print('progression: PASS')
