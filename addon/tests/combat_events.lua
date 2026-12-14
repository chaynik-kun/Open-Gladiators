package.path = './game/scripts/vscripts/?.lua;' .. package.path
local ok, events = pcall(require, 'og.combat_events')
assert(ok, 'missing combat events: ' .. tostring(events))
local newLua = require('lualib_bundle').__TS__New
local function new(id) return newLua(events.EventBus, id or 7, 3) end
local data = {actor=11, target=22, source='fixture', amount=8}

do
    local bus, order = new(), {}
    local function record(label)
        return function(_, e)
            assert(e.name == 'ON_HEAL' and e.data.amount == 8)
            order[#order+1] = label
        end
    end
    bus:on('ON_HEAL', record('last'))
    bus:on('ON_HEAL', record('first'), 10)
    bus:on('ON_HEAL', record('second'), 10)
    bus:emit('ON_HEAL', data)
    assert(table.concat(order, ',') == 'first,second,last')
end
do
    local bus, seen = new(), {}
    local function collect(_, e)
        seen[#seen+1] = e
        assert(bus:busy())
    end
    bus:on('ON_CRITICAL', function(_, e)
        collect(nil, e)
        bus:batch(function()
            bus:batch(function() bus:emit('ON_SHIELD_GAIN', data) end)
        end)
        assert(#seen == 1)
    end)
    bus:on('ON_DAMAGE_DEALT', collect)
    bus:on('ON_SHIELD_GAIN', function(_, e)
        collect(nil, e)
        bus:emit('ON_HEAL', data)
    end)
    bus:on('ON_HEAL', collect)
    local root = bus:lineage()
    bus:batch(function()
        bus:emit('ON_CRITICAL', data)
        bus:batch(function() bus:emit('ON_DAMAGE_DEALT', data) end)
        assert(#seen == 0 and bus:busy())
    end, root)
    assert(#seen == 4 and not bus:busy())
    assert(seen[2].name == 'ON_DAMAGE_DEALT' and seen[2].depth == 0 and not seen[2].parentId)
    assert(seen[3].depth == 1 and seen[3].parentId == seen[1].id)
    assert(seen[4].depth == 2 and seen[4].parentId == seen[3].id)
    local ids = {}
    for _, e in ipairs(seen) do
        assert(not ids[e.id] and e.chainId == root.chainId)
        ids[e.id] = true
    end
    assert(bus:lineage().chainId ~= root.chainId)
end
do
    local bus, other, calls = new(), new(8), 0
    assert(bus:lineage().chainId ~= other:lineage().chainId)
    other:on('ON_HEAL', function() calls = calls + 1 end)
    local removed = bus:on('ON_HEAL', function() error('late listener') end)
    bus:on('ON_HEAL', function()
        assert(not other:busy())
        other:emit('ON_HEAL', data)
        bus:off(removed)
    end, 10)
    bus:emit('ON_HEAL', data)
    assert(calls == 1)
    bus:on('ON_DEATH', function()
        bus:emit('ON_HEAL', data)
        bus:clear()
    end, 10)
    bus:on('ON_DEATH', function() error('listener after clear') end)
    bus:emit('ON_DEATH', data)
    bus:emit('ON_HEAL', data)
    assert(not bus:busy() and calls == 1)
    other:emit('ON_HEAL', data)
    assert(calls == 2)
end
do
    local bus, hits = new(), 0
    bus:on('ON_HEAL', function(_, e)
        hits = hits + 1
        assert(hits <= 40, 'unbounded loop')
        bus:batch(function()
            bus:batch(function() bus:emit('ON_HEAL', data) end, {chainId='wrong', depth=0})
        end)
    end, 0, 100)
    bus:emit('ON_HEAL', data)
    assert(hits == 17 and not bus:busy())
    assert(string.find(bus.diagnostics[1], 'depth'))
end
do
    local bus, hits = new(), 0
    bus:on('ON_DAMAGE_TAKEN', function() hits = hits + 1 end, 0, 2)
    local root = bus:lineage()
    for i=1,3 do
        bus:batch(function() bus:emit('ON_DAMAGE_TAKEN', data) end, root)
    end
    assert(hits == 2, 'repeat budget reset on resume')
    assert(string.find(bus.diagnostics[1], 'repeat'))
    bus:emit('ON_DAMAGE_TAKEN', data)
    assert(hits == 3)
end
do
    local bus, hits = new(), 0
    bus:on('ON_ATTACK', function()
        for i=1,300 do bus:emit('ON_HEAL', data) end
    end)
    bus:on('ON_HEAL', function() hits = hits + 1 end, 0, 500)
    bus:emit('ON_ATTACK', data)
    assert(hits == 127, 'fan-out must include root in budget')
    assert(#bus.diagnostics == 1 and string.find(bus.diagnostics[1], 'nodes'))
    bus:emit('ON_HEAL', data)
    assert(hits == 128)
end
do
    local bus, hits = new(), 0
    bus:on('ON_HEAL', function() hits = hits + 1 end)
    bus:on('ON_DEATH', function()
        bus:emit('ON_HEAL', data)
        error('listener failure')
    end)
    local success, err = pcall(function() bus:emit('ON_DEATH', data) end)
    assert(not success and string.find(tostring(err), 'listener failure'))
    assert(not bus:busy(), 'failed listener stranded queue')
    bus:emit('ON_HEAL', data)
    assert(hits == 1)
end
do
    local bus = new()
    local line = bus:lineage()
    line.private = 'context-only'
    local payload = {actor=11, target=22, source='fixture', amount=8}
    local captured
    bus:on('ON_HEAL', function(_, e) captured = e end)
    bus:batch(function()
        bus:emit('ON_HEAL', payload)
        payload.amount = 99
    end, line)
    assert(captured.data.amount == 8 and captured.private == nil, 'unstable envelope')
end

print('combat_events: PASS')
