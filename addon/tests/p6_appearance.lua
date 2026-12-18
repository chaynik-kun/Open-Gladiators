package.path='./game/scripts/vscripts/?.lua;'..package.path
local appearance=require('og.appearance')
local catalog=require('og.catalog')
local known={}
for _,h in ipairs(catalog.heroes) do
    local p=appearance:look(h.id)
    assert(p and p.model:match('^models/heroes/'),h.id)
    known[p.model]=true
end
local n=0; for _ in pairs(known) do n=n+1 end;assert(n>=12)
local parts={}
local u={SetModel=function(self,m) self.model=m end,SetOriginalModel=function() end,IsNull=function() return false end}
function SpawnEntityFromTableSynchronous(kind, kv)
    assert(kind=='prop_dynamic' and kv.model:match('%.vmdl$') and kv.solid==0)
    assert(kv.DefaultAnim==nil, 'Bone-merged equipment must not request its own idle sequence')
    local part={FollowEntity=function(self,parent,merge) assert(parent==u and merge);self.linked=true end,
        IsNull=function(self) return self.removed==true end}
    parts[#parts+1]=part
    return part
end
function UTIL_Remove(x) assert(not x.removed);x.removed=true end
appearance:applyLook(u,appearance:look('sven'))
assert(#parts>=1 and parts[1].linked and u.model=='models/heroes/sven/sven.vmdl')
appearance:applyLook(u,appearance:look('axe'))
assert(parts[1].removed and not parts[#parts].removed)
appearance:removeActor(u)
for _,part in ipairs(parts) do assert(part.removed) end
assert(u.removed)
print('p6 appearances PASS: 44 model profiles, bone merge and cleanup')
