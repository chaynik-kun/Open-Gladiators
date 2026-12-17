package.path = './game/scripts/vscripts/?.lua;' .. package.path
local new = require('lualib_bundle').__TS__New
local catalog = require('og.catalog')
local Pool = require('og.card_pool').Pool
local Shop = require('og.shop').Shop

local active = {'ember','storm','tide'}
local index = {}
for _,c in ipairs(catalog.cards) do index[c.id] = c end
local rolls = 0
local function sample(round, expected)
    local p = new(Pool,2)
    assert(p:reserve('spring','other'))
    local s = new(Shop,p,2,7781,active)
    local levels = {ember=20,storm=20,tide=20,stone=40}
    local counts, hits = {0,0,0}, {}
    for i=1,30000 do
        s:roll(levels,round,'ember')
        rolls = rolls+1
        local seen = {}
        assert(#s.offers==3)
        for slot,id in ipairs(s.offers) do
            local c = assert(index[id])
            assert(not seen[id])
            seen[id] = true
            for _,tag in ipairs(c.tags) do assert(tag~='stone') end
            if slot==1 then
                counts[c.rarity] = counts[c.rarity]+1
                hits[id] = (hits[id] or 0)+1
            end
        end
    end
    for rarity,n in ipairs(counts) do assert(math.abs(n/30000-expected[rarity]) < 0.01) end
    local function ratio(a,b,target)
        local z = math.abs(hits[a]-target*hits[b])/math.sqrt(hits[a]+target*target*hits[b])
        assert(z < 5)
    end
    ratio('cinder','spark',2)
    ratio('spring','spark',0.5)
    assert(hits.emberfang and p:invariant())
    print('round',round,'first slot',unpack(counts))
end
sample(1,{0.80,0.17,0.03})
sample(6,{0.65,0.27,0.08})
sample(12,{0.50,0.35,0.15})
local p = new(Pool,1)
for id in pairs(index) do
    if id~='emberfang' and id~='deluge' and id~='furnace' then assert(p:reserve(id,'other')) end
end
local s = new(Shop,p,0,123,active)
local levels = {ember=0,tide=0,storm=40,stone=40}
for i=1,10000 do
    levels.tide = i%21
    s:roll(levels,12)
    rolls = rolls+1
    local seen = {}
    for _,id in ipairs(s.offers) do if id~='' then assert(not seen[id]) seen[id]=true end end
    assert((seen.emberfang==true)==(levels.tide>=10))
    assert((seen.deluge==true)==(levels.tide>=20))
    assert(not seen.furnace and s.offers[3]=='')
    assert(s.offers[2]=='' or levels.tide==20)
    assert(s.offers[1]=='' or levels.tide>=10)
end
assert(rolls==100000 and p:invariant())
print('statistics: PASS',rolls)
