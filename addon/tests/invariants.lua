package.path='./game/scripts/vscripts/?.lua;'..package.path
local new=require('lualib_bundle').__TS__New
local Match=require('og.match').Match
local catalog=require('og.catalog')
local Economy=require('og.economy').Economy
local r=catalog.rules
local e=new(Economy,r.start,r.income,r.rate,r.cap,4)
local expected=r.start
for i=1,100000 do
 local delta=i%2==1 and 1 or -1
 assert(e:trade('property',i,delta,1,function() return true end))
 expected=expected+delta
 assert(not e:trade('property',i,delta,1,function() error('replay') end))
 assert(e:balance()==expected)
end
assert(e:logSize()==100000)
local function check(m)
 local owned,reserved={},{}
 for _,s in ipairs(m:seats()) do
  assert(s.economy:balance()>=0)
  if s.hp>0 and m.phase~='finished' then
   for id,n in pairs(s.build) do
    assert(n>0 and n<=catalog:card(id).maxLevel)
    owned[id]=(owned[id] or 0)+n
   end
   for _,id in ipairs(s.offers) do if id~='' then reserved[id]=(reserved[id] or 0)+1 end end
  end
 end
 assert(m.pool:invariant())
 for _,c in ipairs(catalog.cards) do
  assert(m.pool:owned(c.id)==(owned[c.id] or 0))
  assert(m.pool:reserved(c.id)==(reserved[c.id] or 0))
 end
end
local strategies={}
for seed=1,40 do
 local m=new(Match,seed,8)
 assert(m:start() and m:advance())
 while m.phase~='finished' do
  check(m); assert(m:advance());check(m)
  if m.phase=="prepare" then assert(m.round==17 and m:advance()) end
  for _,d in ipairs(m.duels) do assert(m:resolve(d.id,d.a)) end
  assert(m:advance())
 end
 check(m)
 for _,s in ipairs(m:seats()) do
  local balance=r.start
  for _,op in ipairs(s.economy:log()) do
   assert(op.player==s.id);balance=balance+op.delta
   if op.source=='card_buy' then strategies[s.strategy]=true end
  end
  assert(balance==s.economy:balance())
 end
end
for _,key in ipairs({'aggressive','balanced','economic','mono-school','hybrid'}) do assert(strategies[key],key) end
print('100000 trades + 40 full roster conservation checks PASS')