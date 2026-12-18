package.path='./game/scripts/vscripts/?.lua;'..package.path
DOTA_TEAM_GOODGUYS, DOTA_TEAM_BADGUYS=2,3
for i=1,6 do _G['DOTA_TEAM_CUSTOM_'..i]=i+5 end
local commands={}
function IsInToolsMode() return false end
Convars={RegisterCommand=function(_,name,fn) commands[name]=fn end}
local combat={clear=function(self) self.duels=nil end,validateMap=function() return true end}
function combat:begin(duels,seat,round)
    self.duels,self.seat,self.round=duels,seat,round
    return true
end
local cls=require('lualib_bundle').__TS__Class()
cls.prototype.____constructor=function() end
cls.prototype.begin=combat.begin
cls.prototype.clear=combat.clear
cls.prototype.step=function() end
cls.validateMap=function() return true end
package.loaded['og.combat']={Combat=cls}
package.loaded['og.combat_engine']={EngineDuel={install=function() end}}
GameRules={SetHeroSelectionTime=function() end,SetPreGameTime=function() end,GetGameTime=function() return 0 end, GetGameModeEntity=function() return {SetThink=function() end,SetCustomGameForceHero=function() end,SetContextThink=function() end} end}
local api=dofile('dev/addon_game_mode.lua')
Activate();assert(next(commands)==nil,'normal match must not register lab')
function IsInToolsMode() return true end
Activate()
local cmd=assert(commands.og_lab)
cmd('og_lab','hero','0','axe')
cmd('og_lab','card','0','cinder','4')
cmd('og_lab','card','0','cinder','999')
cmd('og_lab','gear','0','gear_plumb_spear')
cmd('og_lab','artifact','0','art_mint')
assert(api.state().seats[1].build.cinder==4)
cmd('og_lab','threshold','0','ember','40')
assert(api.state().seats[1].progression.levels.ember==40)
assert(#api.state().seats[1].gear==1 and #api.state().seats[1].artifacts==1)
cmd('og_lab','run','20')
assert(api.state().combat.round==20 and api.state().combat.duels[1].b==nil)
cmd('og_lab','restart')
assert(api.state().combat.round==20)
print('p6 lab PASS')