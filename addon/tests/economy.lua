package.path = './game/scripts/vscripts/?.lua;' .. package.path
local economy = require('og.economy')
local Economy = economy.Economy
local newLua = require('lualib_bundle').__TS__New

local e = newLua(Economy, 100, 10, 0.1, 1000)
assert(e:balance() == 100)
assert(e:credit('round_income', 1, 20, 1))
assert(e:balance() == 120)
assert(not e:credit('round_income', 1, 20, 1))
assert(e:spend('card_buy', 2, 100, 1))
assert(e:balance() == 20)
assert(not e:spend('reroll', 3, 21, 1))
assert(e:bankInterest(1) == 2)
assert(e:balance() == 22)
assert(e:logSize() == 3)
print('economy: PASS')
