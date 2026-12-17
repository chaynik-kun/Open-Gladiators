package.path = './game/scripts/vscripts/?.lua;' .. package.path

local Effects = require('og.effects.runtime').EffectsRuntime
local rt = setmetatable({}, Effects.prototype)
rt:____constructor({ chainLimit = 2 })
local events = {}
local function record(name)
    return function(_, event)
        events[#events + 1] = name .. ':' .. event.amount
    end
end
rt:on('damage', record('damage'))
rt:on('heal', record('heal'))
rt:on('expire', function(_, event) events[#events + 1] = 'expire:' .. event.id end)
rt:on('remove', function(_, event) events[#events + 1] = 'remove:' .. event.id end)

local source, target = { id = 10 }, { id = 20, hp = 100, maxHp = 100 }
rt:define('burn', { kind = 'damage', amount = 7, period = 1, duration = 3, priority = 2 })
rt:define('regen', { kind = 'heal', amount = 5, period = 1, duration = 5 })
rt:apply('burn', source, target)
local regen = rt:apply('regen', source, target)
assert(rt:has('burn', target) and rt:has('regen', target))
rt:tick(1)
assert(#events == 2 and events[1] == 'damage:7' and events[2] == 'heal:5')
rt:tick(2)
assert(#events == 4)
rt:tick(3)
assert(events[5] == 'expire:burn')
assert(not rt:has('burn', target) and rt:has('regen', target))
rt:remove(regen)
assert(events[7] == 'remove:regen' and not rt:has('regen', target))

rt:define('ward', { kind = 'shield', amount = 10, duration = 4, stacks = 2, refresh = 'replace' })
local ward = rt:apply('ward', source, target)
assert(ward.stacks == 2 and ward.amount == 10)
local ward2 = rt:apply('ward', source, target)
assert(ward2 ~= ward and ward2.expires == 7)
assert(rt:absorb(target, 15) == 15 and ward2.amount == 5)
assert(rt:absorb(target, 10) == 5 and not rt:has('ward', target))

local chain = 0
rt:define('chain', { kind = 'damage', amount = 1, period = 1, duration = 5, on = 'damage', trigger = function(_, event)
    chain = chain + 1
    rt:emit('damage', event.source, event.target, 1, event)
end })
rt:apply('chain', source, target)
rt:tick(4)
assert(chain == 2)

print('effects PASS')
