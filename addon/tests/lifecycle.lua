package.path='./game/scripts/vscripts/?.lua;'..package.path
local new=require('lualib_bundle').__TS__New
local Match=require('og.match').Match
local catalog=require('og.catalog')
local r=catalog.rules
local m=new(Match,55,8)
assert(not m:advance())
for i=0,7 do assert(m:addHuman(i)) end
assert(m:start() and m:advance())
local a=m:player(0)
local function act(p,k,slot,key)
 return m:act(p.id,{kind=k,seq=p.seq+1,rev=p.rev,slot=slot,key=key})
end
assert(act(a,'lock'))
local before=table.concat(a.offers,',')
assert(not act(a,'reroll') and a.economy:balance()==r.start,'locked reroll')
local count={}
for _,s in ipairs(m:seats()) do
 if s.id>0 then
  local id=s.offers[1];count[id]=(count[id] or 0)+1
  assert(act(s,'buy',1) and m.pool:owned(id)==count[id])
  assert(not act(s,'buy',1) and s.economy:balance()==r.start-catalog.card(nil,id).price)
 end
end
local b=m:player(1);b.hp=1
local interest=a.economy:preview()
assert(m:advance() and not m:advance())
for _,d in ipairs(m.duels) do local w=d.a;if w==1 then w=-1 end;assert(m:resolve(d.id,w)) end
assert(m:advance() and b.hp==0 and m.pool:invariant())
assert(table.concat(m.transitions,',')=='lobby,selection,prepare,pairing,battle,settlement,prepare')
assert(a.shop.locked and before==table.concat(a.offers,','))
assert(a.economy:balance()==r.start+interest+r.income+r.win)
for id in pairs(b.build) do assert(m.pool:owned(id)==count[id]-1) end
assert(act(a,'unlock'))
local id=a.offers[1];assert(m.pool:release(id,'seat:0'))
local gold=a.economy:balance();local rev=a.rev
assert(not act(a,'buy',1) and gold==a.economy:balance() and rev==a.rev and a.offers[1]==id)
assert(m.pool:reserve(id,'seat:0'))
assert(act(a,'buy',1) and act(a,'sell',nil,id))
assert(a.progression.gladiatorLevel==1)
print('lifecycle PASS')