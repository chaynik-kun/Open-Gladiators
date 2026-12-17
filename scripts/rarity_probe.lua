package.path='game/scripts/vscripts/?.lua;'..package.path
local M=require('og.match').Match.prototype
local C=require('og.catalog')
local totals,seen,pending={},{},{}
local function add(k,v) totals[k]=(totals[k] or 0)+(v or 1) end
local function observe(m,p)
 local first=seen[p] or {};seen[p]=first
 for school,n in pairs(p.progression.levels) do
  for _,t in ipairs(C.rules.thresholds) do
   local token=school..'_'..t
   if n>=t and not first[token] then
    first[token]=true;add('school_'..token);add('firstRoundSum_'..token,m.round)
   end
   if n>=t and not first[t] then
    first[t]=true;add('reached'..t);add('firstRoundSum'..t,m.round);add('round'..m.round..'_threshold'..t);add(p.strategy..'_reach'..t)
   end
  end
 end
end
local oldStart=M.start
function M:start()
 seen={};pending={};add('matches');return oldStart(self)
end
local oldRecalc=M.recalculate
function M:recalculate(p) oldRecalc(self,p);observe(self,p) end
local function flush(p)
 for id,c in pairs(pending[p] or {}) do
  local n=0;for _ in pairs(p.build) do n=n+1 end
  local why=p.economy:balance()<c.price and 'gold' or (n>=C.rules.buildLimit and not p.build[id]) and 'full' or p.shop.locked and 'locked' or 'priority'
  if n>=C.rules.buildLimit and not p.build[id] then add('blockedBySlots'..c.rarity) end
  add('unbought'..c.rarity..'_'..why)
 end
 pending[p]={}
end
local oldShop=M.shop
function M:shop(p)
 if p.shop.locked then oldShop(self,p);return end
 flush(p);observe(self,p);oldShop(self,p)
 add('rolls')
 for _,id in ipairs(p.offers) do
  local c=C:card(id)
  if c and c.rarity>1 then
   local bracket=math.floor(p.economy:balance()/100)*100
   add('goldBracket'..c.rarity..'_'..bracket);add('shownRound'..c.rarity..'_'..self.round)
   pending[p][id]=c;add('shown'..c.rarity);add('goldSum'..c.rarity,p.economy:balance());add('freeSum'..c.rarity,self.pool:free(id))
  end
 end
 local first=seen[p]
 for _,c in ipairs(C.cards) do
  if c.rarity>1 then
   local active,eligible=true,false
   for _,t in ipairs(c.tags) do
    local found=false;for _,k in ipairs(self.active) do if k==t then found=true end end
    active=active and found;eligible=eligible or p.progression.rarities[t]>=c.rarity
   end
   if active and eligible then
    if not first[c.id] then first[c.id]=true;add('unlocked'..c.rarity) end
    if self.pool:free(c.id)==0 then add('exhausted'..c.rarity) end
   end
  end
 end
end
if arg[4]=='space' then
 local turn=M.botTurn
 function M:botTurn(p)
  for slot,id in ipairs(p.offers) do
   local c=C:card(id)
   if c and c.rarity==3 and p.economy:balance()>=c.price then
    local n=0;for _ in pairs(p.build) do n=n+1 end
    if n>=C.rules.buildLimit and not p.build[id] then
     local victim
     for _,candidate in ipairs(C.cards) do
      local rank=p.build[candidate.id]
      if rank and candidate.school~=c.school and #candidate.tags==1 and (not victim or rank<p.build[victim]) then victim=candidate.id end
     end
     if victim then
      for j=1,p.build[victim] do assert(self:apply(p,{kind='sell',key=victim,rev=p.rev,seq=0})) end
     end
    end
    self:apply(p,{kind='buy',slot=slot,rev=p.rev,seq=0})
   end
  end
  turn(self,p)
 end
end
local oldApply=M.apply
function M:apply(p,r)
 local id=r.slot and p.offers[r.slot];local ok=oldApply(self,p,r)
 if ok and r.kind=='buy' then
  local c=C:card(id);add('bought'..c.rarity);add(p.strategy..'_buy'..c.rarity);pending[p][id]=nil
 end
 return ok
end
local oldSettle=M.settle
function M:settle()
 oldSettle(self)
 for _,p in ipairs(self:seats()) do
  if p.hp==0 or self.phase=='finished' then flush(p) end
 end
 if self.phase=='finished' then add('rounds',self.round);add('wins_'..self:player(self.winner).strategy) end
end
local output=print
print=function(line) if line:find('"type":"failure"',1,true) then error(line) end end
dofile('../scripts/simulation/match.lua')
assert(totals.matches==tonumber(arg[2]) and totals.rounds)
local keys={};for key in pairs(totals) do keys[#keys+1]=key end;table.sort(keys)
for _,key in ipairs(keys) do output(key,totals[key]) end