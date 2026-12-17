package.path = './game/scripts/vscripts/?.lua;' .. package.path
local new = require('lualib_bundle').__TS__New
local Policy = require('og.bot_policy')

local cards = {
    {id='cinder', tags={'ember'}, school='ember', rarity=1, kind='skill', effect='strike', price=100, value=83, cooldown=4, mana=25, range=600},
    {id='flare', tags={'ember'}, school='ember', rarity=2, kind='skill', effect='burst', price=150, value=135, cooldown=7, mana=45, range=500},
    {id='emberfang', tags={'ember','tide'}, school='ember', rarity=2, kind='skill', effect='drain', price=150, value=105, cooldown=6, mana=35, range=380},
    {id='spark', tags={'storm'}, school='storm', rarity=1, kind='skill', effect='strike', price=100, value=66, cooldown=3, mana=22, range=700},
}
local function snapshot(overrides)
    local result = {
        gold=250, round=8, locked=false, activeSchool='ember',
        offers={{slot=1, card=cards[1]}, {slot=2, card=cards[2]}, {slot=3, card=cards[4]}},
        owned={{id='cinder', count=1, card=cards[1]}},
    }
    for key,value in pairs(overrides or {}) do result[key]=value end
    return result
end

local s = snapshot()
local before = s.offers[1].card.value
local action = Policy:decide('aggressive', s, 'buy')
assert(action.kind == 'buy' and action.slot == 2)
assert(s.offers[1].card.value == before and not s.locked)
assert(Policy:decide('aggressive', snapshot({gold=19}), 'buy') == nil)
assert(Policy:decide('aggressive', snapshot({gold=250, offers={}}), 'reroll').kind == 'reroll')
assert(Policy:decide('aggressive', snapshot({gold=19}), 'reroll') == nil)

local economic = Policy:decide('economic', snapshot({gold=120}), 'buy')
assert(economic.kind == 'buy' and economic.slot == 1)
assert(Policy:decide('economic', snapshot({gold=40, offers={}}), 'reroll') == nil)

local balanced = Policy:decide('balanced', snapshot({gold=250}), 'buy')
assert(balanced.kind == 'buy' and balanced.slot == 2)
local mono = Policy:decide('mono-school', snapshot({activeSchool='storm'}), 'buy')
assert(mono.kind == 'buy' and mono.slot == 3)
local hybrid = Policy:decide('hybrid', snapshot(), 'buy')
assert(hybrid.kind == 'buy' and hybrid.slot == 2)

assert(Policy:decide('aggressive', snapshot({locked=true}), 'lock') == nil)
assert(Policy:decide('aggressive', snapshot(), 'lock').kind == 'lock')
local sell = Policy:decide('economic', snapshot(), 'sell')
assert(sell.kind == 'sell' and sell.id == 'cinder')
assert(Policy:decide('aggressive', snapshot(), 'upgrade') == nil)
print('bot_policy: PASS')
