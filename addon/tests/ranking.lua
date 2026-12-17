package.path='./game/scripts/vscripts/?.lua;'..package.path
local new=require('lualib_bundle').__TS__New
for _,wins in ipairs({{3,7,1},{4,4,0}}) do
    local m=new(require('og.match').Match,431,2)
    assert(m:start() and m:advance() and m:advance())
    for _,p in ipairs(m:seats()) do p.hp=1; p.wins=wins[p.id+1] end
    for _,d in ipairs(m.duels) do assert(m:resolve(d.id,nil)) end
    assert(m:advance() and m.winner==wins[3], 'tie-break winner '..m.winner)
end
print('ranking PASS')