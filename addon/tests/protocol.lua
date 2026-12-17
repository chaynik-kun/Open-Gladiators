package.path = './game/scripts/vscripts/?.lua;' .. package.path
local parse = require('og.wire').parse
local result = require('og.wire').decideDuel
local check = require('og.wire').check
assert(check and check(nil,{kind='buy',seq=2,slot=1,rev=4},1,5)=='stale_rev')
assert(check(nil,{kind='lock',seq=1,rev=4},1,5)=='stale_seq')
assert(check(nil,nil,0,1)=='invalid')
local r = parse(nil, {kind='buy',seq=7,slot=3,rev=2,PlayerID=99,price=0})
assert(r and r.kind == 'buy' and r.seq == 7 and r.slot == 3 and r.PlayerID == nil and r.price == nil)
assert(not parse(nil, {kind='buy',seq='7',slot=3,rev=2}))
assert(not parse(nil, {kind='buy',seq=7,slot=3.1,rev=2}))
assert(not parse(nil, {kind='buy',seq=7,slot=0,rev=2}))
assert(not parse(nil, {kind='buy',seq=7,slot=1,rev=-1}))
assert(not parse(nil, {kind='pick',seq=1,key=string.rep('x',100)}))
assert(not parse(nil, {kind='nothing',seq=1}))
assert(not parse(nil,{kind='buy',seq=7,slot=4,rev=2}))
for _,kind in ipairs({'sell','lock','unlock','reroll'}) do
    assert(not parse(nil,{kind=kind,seq=7,key='gale'}))
    assert(not parse(nil,{kind=kind,seq=7,key='gale',rev=1.5}))
    local cmd=parse(nil,{kind=kind,seq=7,key='gale',rev=2,price=0,slot=1})
    assert(cmd and cmd.kind==kind and cmd.rev==2 and cmd.seq==7 and cmd.price==nil and cmd.slot==nil)
    assert(cmd.key==(kind=='sell' and 'gale' or nil))
end
assert(not parse(nil,{kind='sell',seq=7,rev=2}))
assert(result(nil,100,100,false) == 'ongoing')
assert(result(nil,0,10,false) == 'b')
assert(result(nil,10,0,false) == 'a')
assert(result(nil,0,0,false) == 'draw')
assert(result(nil,50,53,true) == 'draw')
assert(result(nil,58,50,true) == 'a')
print('PASS: wire allowlist, untrusted fields omitted, battle timeout and result policy')
