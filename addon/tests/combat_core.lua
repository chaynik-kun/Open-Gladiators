package.path = './game/scripts/vscripts/?.lua;' .. package.path
local loaded, module = pcall(require, 'og.combat_core')
assert(loaded and module.Core, 'missing Core: '..tostring(module))
local function new(id)
    return require('lualib_bundle').__TS__New(module.Core, id or 7, 3, 431)
end
local function hit(c, kind, resisted, fields, hp)
    local h = {attacker=1,target=2,source='bolt',category='ability',kind=kind,raw=100}
    for k,v in pairs(fields or {}) do h[k]=v end
    hp = hp or 500
    local x = c:prepare(h, resisted, hp)
    local lost = math.min(x.remaining,hp)
    c:commit(x,lost,hp-lost,500)
    return x
end

do
    local c = new()
    for _,v in ipairs({{'physical',100},{'physical',60},{'magical',100},{'magical',75},{'pure',100},{'loss',15}}) do
        local x = hit(c,v[1],v[2])
        assert(x.actual==v[2] and x.resisted==v[2] and x.raw==100)
        assert(x.duel==7 and x.round==3 and x.id and x.chainId)
        c:commit(x,100,400,500)
    end
    local p=c.stats.actors[1]
    assert(p.total.damage==435 and p.total.loss==15 and p.total.physical==160)
    assert(p.sources.bolt.magical==175 and p.sources.bolt.pure==100)
    assert(c.stats.actors[2].total.taken==435)
end
do
    local c = new()
    c:tick(10)
    c:add(1,'maxHp','rank',20,0.25)
    c:add(1,'maxHp','temp',5,0.15,12,2)
    assert(c:value(1,'maxHp',75)==280)
    c:tick(12)
    assert(c:value(1,'maxHp',75)==118.75)
    c:remove(1,'rank')
    assert(c:value(1,'maxHp',75)==75)
    c:add(1,'physicalAmp','rank',0.5)
    c:add(2,'physicalReduction','ward',0.25)
    assert(hit(c,'physical',80).modified==90)
    assert(hit(c,'magical',80).remaining==80)
end
do
    local c,events=new(),0
    c.bus:on('ON_CRITICAL',function() events=events+1 end)
    c:add(1,'critChance','rank',1)
    c:add(1,'critMultiplier','rank',0.5)
    local native=hit(c,'physical',150,{category='attack',nativeCrit=true,allowCrit=true})
    assert(native.critical and native.actual==150)
    assert(hit(c,'physical',80,{allowCrit=true}).actual==200)
    assert(hit(c,'physical',80,{allowCrit=true,category='proc'}).actual==200)
    assert(hit(c,'magical',80,{allowCrit=true,forcedCrit=true}).actual==80)
    c:add(1,'magicCrit','mana_blast',1)
    assert(hit(c,'magical',80,{allowCrit=true}).actual==200)
    assert(hit(c,'pure',80,{forcedCrit=true}).actual==80)
    assert(hit(c,'physical',80,{allowCrit=false,forcedCrit=true}).actual==80)
    assert(hit(c,'physical',80,{allowCrit=true,tags={'noCrit'}}).actual==80)
    assert(events==4 and c.stats.actors[1].total.crits==4)
end
do
    local c=new()
    for _,amount in ipairs({300,100,300}) do
        assert(hit(c,'physical',100,{allowCrit=true,baseChance=0.25,baseMultiplier=3}).actual==amount)
    end
    assert(hit(c,'physical',100,{allowCrit=true,forcedCrit=true}).actual==200)
end
do
    local c,events=new(),{}
    for _,name in ipairs({'ON_DAMAGE_DEALT','ON_DAMAGE_TAKEN','ON_PHYSICAL_DAMAGE','ON_MAGICAL_DAMAGE','ON_PURE_DAMAGE','ON_HP_LOSS','ON_LOW_HEALTH'}) do
        c.bus:on(name,function(_,e) events[e.name]=(events[e.name] or 0)+1 end)
    end
    local child
    c.bus:on('ON_DAMAGE_DEALT',function(_,e)
        if e.data.source=='bolt' then
            child=hit(c,'pure',10,{source='echo',category='proc'})
            assert(child.parentId==e.id and child.depth==1)
        end
    end)
    local root=hit(c,'magical',75,nil,200)
    assert(child and child.chainId==root.chainId and child.id~=root.id)
    local x=hit(c,'physical',50,{attacker=8,owner=1,category='attack',source='wolf',tags={'summon'}})
    assert(c.stats.actors[8]==nil and c.stats.actors[1].sources.wolf.summon==50)
    local reflect=hit(c,'pure',5,{category='item',source='mirror',tags={'reflected','periodic'}})
    assert(reflect.reflected and reflect.periodic and not reflect.rules.proc)
    hit(c,'loss',20,{source='cost'})
    local p=c.stats.actors[1].total
    assert(p.damage==140 and p.item==5 and p.proc==10 and p.attack==50 and p.ability==75 and p.reflected==5)
    assert(events.ON_DAMAGE_DEALT==3 and events.ON_DAMAGE_TAKEN==4 and events.ON_HP_LOSS==1)
    assert(events.ON_MAGICAL_DAMAGE==1 and events.ON_PURE_DAMAGE==2 and events.ON_PHYSICAL_DAMAGE==1 and events.ON_LOW_HEALTH==1)
    c.rules.poison={stats=false,defense=false,crit=false}
    c:add(2,'damageReduction','ward',0.5)
    assert(hit(c,'physical',80,{tags={'poison'},allowCrit=true,forcedCrit=true,source='toxin'}).actual==80)
    assert(p.damage==140)
end
do
    local c,b,e,r=new(),0,0,0
    c.bus:on('ON_SHIELD_BREAK',function() b=b+1 end)
    c.bus:on('ON_SHIELD_EXPIRE',function() e=e+1 end)
    c.bus:on('ON_SHIELD_REMOVE',function() r=r+1 end)
    c:gain(2,'all',30,8)
    c:gain(2,'magic',10,4,10,{'magical'})
    c:gain(2,'magic',5,5)
    assert(hit(c,'loss',10).actual==10)
    assert(hit(c,'magical',20).absorbed==20 and b==1)
    assert(hit(c,'physical',40).actual==15 and b==2)
    c:gain(2,'temp',7,3)
    c:tick(3)
    c:gain(2,'other',6,6)
    c:removeShield(2,'other')
    assert(hit(c,'pure',5).actual==5 and b==2 and e==1 and r==1)
    assert(c.stats.actors[2].total.absorbed==45 and c.stats.actors[2].sources.magic.absorbed==15)
    c:gain(2,'pure',8,10,1,{'pure'})
    assert(hit(c,'physical',8).actual==8 and hit(c,'pure',8).actual==0)
end

do
    local c,leeched,heals=new(),0,0
    c.bus:on('ON_HEAL',function(_,e) heals=heals+e.data.amount end)
    c:add(1,'healAmp','rank',0.5)
    c:add(2,'healReduction','curse',0.25)
    assert(c:healing(1,2,'regen',80)==90)
    c:healed(1,2,'regen',80,90,60)
    local t=c.stats.actors[1].total
    assert(t.requested==80 and t.healed==60 and t.overheal==30 and t.blocked==30 and heals==60)
    c:healed(1,2,'tick',80,90,0)
    assert(t.healed==60 and t.overheal==120 and c.stats.actors[2].total.received==60)
    c.leech=function(_,actor,n) assert(actor==1); leeched=leeched+n end
    c:add(1,'lifesteal','fang',0.25)
    c:add(1,'spellLifesteal','fang',0.5)
    c:gain(2,'ward',20,1)
    hit(c,'physical',80,{category='attack'})
    assert(leeched==15)
    hit(c,'pure',100,nil,30)
    hit(c,'magical',30,{tags={'reflected'}})
    assert(leeched==30 and t.damage==120)
end
do
    local c,other=new(),new(8)
    c:tick(20)
    c:attack(1,2,'start'); c:attack(1,2,'attack'); c:attack(1,2,'miss'); c:attack(1,2,'dodge')
    local t=c.stats.actors[1].total
    assert(t.attacks==1 and t.hits==0 and t.misses==1 and c.stats.actors[2].total.dodges==1)
    c:attack(1,2,'start'); c:attack(1,2,'landed')
    c:cast(1,'fire'); c:mana(1,8)
    assert(t.attacks==2 and t.hits==1 and c.stats.actors[1].sources.fire.casts==1 and t.mana==8)
    c:add(1,'armor','buff',10)
    c:tick(22.5); c:finish(); c:tick(24)
    assert(c.stats.duration==2.5 and c:value(1,'armor',0)==0 and other.stats.actors[1]==nil)
end

do
    local c,d,l=new(),0,0
    c.bus:on('ON_DEATH',function() d=d+1 end)
    c.bus:on('ON_LETHAL_DAMAGE',function() l=l+1 end)
    c:protect(10,function(_,x) if x.source=='bolt' then return 5 end end)
    local x=hit(c,'pure',120,nil,50)
    assert(x.actual==45 and x.prevented==75 and l==1 and c:state(2)=='prevented')
    assert(c.stats.actors[2].total.prevented==75 and not c:pending(2))
    c:hold(2,'continuing',3); assert(c:pending(2)); c:tick(3); assert(not c:pending(2))
    local y=hit(c,'loss',80,{source='cost'},20)
    assert(y.actual==20 and y.overkill==60 and l==2)
    c:death(2); c:death(2); assert(d==1 and c:state(2)=='dead')
    c:hold(2,'resurrecting',6); assert(c:pending(2))
    c:revive(2); assert(not c:pending(2) and c:state(2)=='alive')
    local z=c:prepare({attacker=1,target=2,source='p',category='proc',kind='pure',raw=50},50,40)
    assert(c:pending(2)); c:finish(); c:commit(z,40,0,500)
    assert(not c:pending(2) and c.stats.actors[1].total.damage==45)
end
do
    local c,n=new(),0
    c.bus:on('ON_DEATH',function() n=n+1 end)
    c:hold(2,'continuing',4); c:death(2); c:tick(4)
    assert(n==1 and c:state(2)=='dead')
    c:hold(2,'resurrecting',8); c:tick(8)
    assert(n==1 and c:state(2)=='dead')
end
do
    local mod=require('og.combat_core_stats')
    local new=require('lualib_bundle').__TS__New
    local book=new(mod.MatchStats)
    for round=1,2 do
        local s=new(mod.CombatStatistics,1,round)
        s:count(80+round,'arc','damage',11)
        s:count(80+round,'arc','procs',1)
        book:archive(s,0,80+round)
        book:archive(s,0,80+round)
        book:archive(s,1,90)
    end
    assert(book.players[0].total.damage==22 and book.players[0].sources.arc.procs==2)
    assert(book.duels['1:1'][0].total.damage==11 and book.players[1].total.damage==0)
end
print('combat_core PASS')
