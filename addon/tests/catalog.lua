package.path = './game/scripts/vscripts/?.lua;' .. package.path
local catalog = require('og.catalog')
assert(catalog:validateCatalog() and #catalog.cards == 36)
for _, card in ipairs(catalog.cards) do
    assert(card.effects[1] == card.effect and card.scalePerRank == 0.45)
    assert(card.copies == 12 and card.weight == 1 and card.availability.shop)
end
local c = catalog:card('cinder')
local function reject(key, value)
    local old = c[key]
    c[key] = value
    assert(catalog:validateCatalog() == false, key)
    c[key] = old
end
reject('copies', 0)
reject('weight', math.huge)
reject('scalePerRank', nil)
reject('mana', nil)
reject('effects', {'strike', 'unknown'})
reject('tags', {'ember', 'ember'})
reject('id', 'bad key')
assert(catalog:validateCatalog())
print('catalog.lua OK')
