package.path='./game/scripts/vscripts/?.lua;'..package.path
local new=require('lualib_bundle').__TS__New
local m=new(require('og.match').Match,33,2)
assert(m:addHuman(0) and m:start() and m:advance())
local p=m:player(0)
local recipes=require('og.p5')
for _,tr in ipairs(recipes.craftTriggers) do
 for _,op in ipairs(recipes.craftOps) do
  assert((recipes:craft(tr..'_'..op)~=nil)==(tr~=op))
 end
end
local function act(k,key) return m:act(0,{kind=k,key=key,rev=p.rev,seq=p.seq+1}) end
for n=1,21 do
 assert(m.round==n and m.phase=='prepare')
 if n==3 or n==8 or n==13 or n==6 or n==11 or n==16 or n==21 then
  local q=assert(p.choice);assert(#q.options==3 and not act(q.kind,'invalid'))
  assert(act(q.kind,q.options[2]) and not act(q.kind,q.options[2]))
 end
 if n==16 then
  assert(not act('craft','shield_shield') and act('craft','crit_shield'))
  assert(m:advance() and m.phase=='prepare')
 else
  if n==17 then assert(act('craft','dodge_poison')) end
  assert(m:advance() and m.phase=='battle')
  for _,d in ipairs(m.duels) do
   assert((d.b==nil)==(n<=20 and n%5==0),'schedule '..n)
   assert(m:resolve(d.id,d.a))
  end
  for _,s in ipairs(m:seats()) do s.hp=40 end
  assert(m:advance())
 end
end
assert(#p.artifacts==3 and #p.gear==4 and p.custom.op=='poison')
print('P5 schedule PASS')