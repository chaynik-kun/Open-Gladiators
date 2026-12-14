package.path='./game/scripts/vscripts/?.lua;'..package.path
local m=require('og.elements')
local b={cinder=3,flare=1,spring=1}
local a=m.elements(nil,b)
assert(a.ember==2 and a.tide==1 and a.stone==0)
assert(m.available(nil,a,'ember',2) and not m.available(nil,a,'storm',1))
b.flare=nil
assert(m.elements(nil,b).ember==1 and a.ember==2)
assert(m.scale(nil,100,2,2)==145*1.12)
print('elements PASS')
