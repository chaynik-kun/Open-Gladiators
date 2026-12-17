assert(jit, 'LuaJIT required')
package.path = (os.getenv('OG_SIM_LUA') or 'game/scripts/vscripts') .. '/?.lua;../scripts/simulation/?.lua;' .. package.path
local model = arg[4] or 'engine'
assert(model=='engine' or model=='simple','combat mode')
local headless = model=='engine' and require('headless')
local new = require('lualib_bundle').__TS__New
local Match = require('og.match').Match
local Core = require('og.combat_core').Core
local catalog = require('og.catalog')
local opponent = require('og.pve').opponentForRound
local decide = require('og.wire').decideDuel
local mode = require('GameMode').GameMode.prototype

local function encode(v)
    if type(v)=='string' then
        return '"'..v:gsub('[%c"\\]', function(c) return ('\\u%04x'):format(c:byte()) end)..'"'
    end
    if type(v)~='table' then return tostring(v) end
    local fields = {}
    for k,x in pairs(v) do fields[#fields+1] = encode(tostring(k))..':'..encode(x) end
    table.sort(fields)
    return '{'..table.concat(fields, ',')..'}'
end

local seed, match
local output=print
local function emit(kind,data)
    output(encode({seed=seed,round=match and match.round or 0,type=kind,data=data}))
end

-- 诊断信息也走事件流，保留外层统计脚本的输出钩子
local function diagnostic(message,detail)
    if type(message)=='string' and message:match('^%[combat%] ') then
        emit('combat_diagnostic',{message=message})
    else
        error(tostring(message)..' '..tostring(detail or ''),0)
    end
end

local function fighter(core,id,p,round)
    local stats = p and assert(catalog.hero(nil,p.hero)) or opponent(nil,round)
    local hp, attack = stats.hp, stats.attack
    if p then
        for _,c in ipairs(catalog.cards) do
            local level = p.build[c.id] or 0
            if level>0 and (c.effect=='vigor' or c.effect=='fury') then
                core:add(id,c.effect=='vigor' and 'maxHealth' or 'attackDamage',c.id,c.value*level)
            end
        end
        require('og.thresholds').applyThresholds(nil, core, id, p.progression.bonuses)
    else
        hp, attack = hp+round*62, attack+round*4
    end
    hp = core:value(id,'maxHealth',hp)
    return {id=id,hp=hp,max=hp,attack=core:value(id,'attackDamage',attack)}
end

local function hit(core,a,b)
    local x = core:prepare({attacker=a.id,target=b.id,source='attack',category='attack',
        kind='physical',raw=a.attack},a.attack,b.hp)
    local lost = math.min(x.remaining,b.hp)
    b.hp = b.hp-lost
    core:commit(x,lost,b.hp,b.max)
end

local function duel(d)
    local core = new(Core,d.id,match.round,seed+d.id)
    local a = fighter(core,1,match:player(d.a),match.round)
    local b = fighter(core,2,d.b and match:player(d.b),match.round)
    for tick=1,60 do
        core:tick(tick)
        hit(core,a,b)
        hit(core,b,a)
        local result = decide(nil,a.hp*100/a.max,b.hp*100/b.max,tick==60)
        if result~='ongoing' then
            core:finish()
            local victor = result=='a' and d.a or result=='b' and (d.b or -1) or nil
            assert(match:resolve(d.id,victor),'resolve')
            local actors = core.stats.actors
            emit('duel',{id=d.id,a=d.a,b=d.b or -1,winner=victor or -2,duration=tick,
                damage_a=actors[1].total.damage,damage_b=actors[2].total.damage})
            return
        end
    end
    error('duel timeout')
end

local function checkPool()
    assert(match.pool:invariant(),'pool invariant')
    local exhausted = {}
    for _,c in ipairs(catalog.cards) do
        if match.pool:free(c.id)==0 then exhausted[c.id]=true end
    end
    emit('pool',{phase=match.phase,exhausted=exhausted})
end

CustomNetTables = {SetTableValue=function(_,name,key,value) emit(key,value) end}
PlayerResource = {GetPlayer=function(_,id) return id end}
CustomGameEventManager = {Send_ServerToPlayer=function(_,player,key,value) emit(key,value) end}

local function snapshots()
    local server = setmetatable({match=match,controllers={},versions={},['until']=0},{__index=mode})
    server:publish()
    server:publishHistory()
    for _,p in ipairs(match:seats()) do
        server.controllers[p.id] = p.id
        server:sendPrivate(p.id)
    end
end

local function play(players)
    local battle = headless and headless()
    match = new(Match,seed,players)
    assert(match:start() and match:advance(),'start')
    while match.phase~='finished' do
        assert(match.round<=100 and match.phase=='prepare','prepare')
        checkPool()
        for _,p in ipairs(match:seats()) do
            if p.hp>0 then emit('shop',{id=p.id,offers=p.offers,locked=p.shop.locked,gold=p.economy:balance()}) end
        end
        local round=match.round
        assert(match:advance(),'advance')
        if match.phase=='prepare' then
            assert(match.round==round+1,'prepare stalled')
            emit('prepare_only',{round=round})
        else
            assert(match.phase=='battle','battle')
            checkPool()
            for _,p in ipairs(match:seats()) do
                if p.hp>0 then emit('build',{id=p.id,build=p.build,level=p.progression.gladiatorLevel,
                    gold=p.economy:balance(),locked=p.shop.locked,altar=p.altar}) end
            end
            if battle then battle(match,emit)
            else for _,d in ipairs(match.duels) do duel(d) end end
            assert(match:advance(),'settle')
        end
    end
    checkPool()
    for _,p in ipairs(match:seats()) do
        local hybrid = {}
        for id,n in pairs(p.build) do
            if #catalog.card(nil,id).tags>1 then hybrid[id]=n end
        end
        emit('seat',{id=p.id,strategy=assert(p.strategy),hero=p.hero,build=p.build,hybrid=hybrid,
            progression=p.progression,gold=p.economy:balance(),log=p.economy:log(),won=p.id==match.winner})
    end
    snapshots()
    emit('finish',{winner=assert(match.winner)})
end

local first, count, players = tonumber(arg[1]), tonumber(arg[2]), tonumber(arg[3])
for i=0,count-1 do
    seed, match = first+i, nil
    emit('match_start',{players=players})
    print=diagnostic
    local ok,err = pcall(play,players)
    print=output
    if not ok then emit('failure',{error=tostring(err)}) end
end
