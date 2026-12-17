package.path = './game/scripts/vscripts/?.lua;' .. package.path
local new = require('lualib_bundle').__TS__New
local catalog = require('og.catalog')
local Pool = require('og.card_pool').Pool
local Shop = require('og.shop').Shop

assert(catalog.rules and catalog:validateCatalog())
local active = {'ember','storm','tide'}
local levels = {ember=0,storm=0,tide=0,stone=40}
local p = new(Pool)
local s = new(Shop,p,0,431,active)
local twin = new(Shop,new(Pool),0,431,active)
for i=1,30 do
    s:roll(levels,i)
    twin:roll(levels,i)
    assert(table.concat(s.offers) == table.concat(twin.offers))
    for _,id in ipairs(s.offers) do
        local c = catalog:card(id)
        assert(c.rarity == 1 and c.school ~= 'stone' and c.price == 100)
    end
end
local first,second = s.offers[1],s.offers[2]
assert(s:lock() and not s:lock())
s:roll(levels,99)
assert(s.offers[1] == first and not s:buy(0) and not s:buy(4) and not s:buy(1.5))
assert(s:buy(1) and not s:buy(1) and s.offers[1] == '' and s.offers[2] == second)
assert(p:owned(first)==1 and p:reserved(first)==0)
local other = new(Shop,p,1,431,active)
assert(not other:sell(first) and s:sell(first) and not s:sell(first))
assert(s:unlock() and not s:unlock() and s:buy(2))
s:eliminate()
s:eliminate()
s:roll(levels,100)
assert(table.concat(s.offers)=='' and not s:sell(second) and p:invariant())
for _,c in ipairs(catalog.cards) do assert(p:reserved(c.id)==0 and p:owned(c.id)==0) end
local c = catalog:card('cinder')
assert(not catalog:validateCatalog({c,c}))
local native = catalog:card('axe_battle_hunger')
local cap = native.maxLevel
native.maxLevel = 5
assert(not catalog:validateCatalog())
native.maxLevel = cap
for _,school in ipairs(catalog.schools) do
    local pool = new(Pool)
    local solo = new(Shop,pool,0,431,{school})
    local progress, build, distinct = 0, {}, 0
    for step=1,600 do
        if progress==40 then break end
        solo:roll({[school]=progress},step)
        local choice
        for slot,id in ipairs(solo.offers) do
            if id~='' then
                local entry = catalog:card(id)
                assert(#entry.tags==1 and entry.school==school)
                assert((build[id] or 0)<entry.maxLevel)
                if build[id] or (distinct<catalog.rules.buildLimit and entry.maxLevel>=8) then choice=slot end
            end
        end
        if choice then
        local id = solo.offers[choice]
        assert(solo:buy(choice))
        if not build[id] then distinct=distinct+1 end
        build[id]=(build[id] or 0)+1
        progress=progress+1
        end
    end
    assert(progress==40,school)
    solo:eliminate()
    for id in pairs(build) do assert(pool:owned(id)==0) end
    assert(pool:invariant())
end
print('shop: PASS')