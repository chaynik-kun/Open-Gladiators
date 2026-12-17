package.path = (os.getenv('OG_CATALOG_LUA') or './game/scripts/vscripts') .. '/?.lua;' .. package.path
local catalog = require('og.catalog')
assert(catalog:validateCatalog() and #catalog.cards == 150)
local pool = require('lualib_bundle').__TS__New(require('og.card_pool').Pool)
local elements = require('og.elements')
local native, ranks = {}, 0
for id in pairs(catalog.stockSpells) do table.insert(native, id) end
table.sort(native)
for index, card in ipairs(catalog.cards) do
    local id = card.id
    assert(catalog:card(id) == card and catalog:validateCatalog({card}), id)
    if index > 22 and index <= 36 then assert(native[index-22] == id and card.effect == 'native', id) end
    assert((index > 36) == (card.effect == 'rune'), id)
    assert(pool:free(id) == card.copies and pool:reserve(id,'test') and pool:acquire(id,'test'), id)
    assert(pool:owned(id) == 1 and pool:returnOwned(id) and pool:invariant(), id)
    if index > 36 then
        assert(#card.runes > 0 and card.direction and card.value == card.runes[1].amount, id)
        for _, r in ipairs(card.runes) do
            local previous = 0
            for level=1,card.maxLevel do
                local n = elements:scale(r.amount,level,0,card.scalePerRank)
                assert(n > previous and n < math.huge, id)
                previous, ranks = n, ranks+1
            end
            local op = r.op
            r.op = nil
            assert(not catalog:validateCatalog({card}), id)
            r.op = op
        end
    end
    assert(card.effects[1] == card.effect and card.scalePerRank == (index > 36 and 0.15 or 0.45))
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
print('catalog.lua OK', #catalog.cards, 'cards', ranks, 'rune levels')
