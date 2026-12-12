#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
dota=${DOTA_GAME_DIR:-"$HOME/.local/share/Steam/steamapps/common/dota 2 beta/game"}
target="$dota/dota_addons/open_gladiators"
test -f "$dota/dota/maps/dota.vpk"
if test -e "$target"; then printf 'Refusing existing addon: %s\n' "$target" >&2; exit 1; fi
npm --prefix "$root/addon" run build
mkdir -p "$root/logs"
stage=$(mktemp -d "$root/logs/native-stage.XXXXXX")
cp -a "$root/addon/game/." "$stage/"
cat > "$stage/scripts/vscripts/og_native_probe.lua" <<'LUA'
print('[OG-NATIVE] BOOTSTRAP '..GetMapName())
if GetMapName() == 'dota' then
    local center = Vector(-2000,-2000,256)
    SpawnEntityFromTableSynchronous('info_target',{targetname='og_lobby',origin=center})
    for i=1,8 do
        local x = -4800 + ((i-1)%4)*2600
        local y = -3500 + math.floor((i-1)/4)*6000
        SpawnEntityFromTableSynchronous('info_target',{targetname='og_arena_'..i..'_a',origin=Vector(x,y,256)})
        SpawnEntityFromTableSynchronous('info_target',{targetname='og_arena_'..i..'_b',origin=Vector(x+650,y,256)})
    end
end
local create = CreateUnitByName
CreateUnitByName = function(name,...)
    local unit = create(name,...)
    print('[OG-NATIVE] SPAWN '..name..' '..tostring(unit ~= nil))
    return unit
end
local damage = ApplyDamage
ApplyDamage = function(data)
    local result = damage(data)
    print('[OG-NATIVE] SPELL_DAMAGE '..tostring(result))
    return result
end
local publish = CustomNetTables.SetTableValue
local phase, round
CustomNetTables.SetTableValue = function(self,name,key,value)
    if name == 'og_match' and key == 'state' and (phase ~= value.phase or round ~= value.round) then
        phase, round = value.phase, value.round
        print('[OG-NATIVE] STATE '..tostring(phase)..' ROUND '..tostring(round)..' WINNER '..tostring(value.winner))
    end
    return publish(self,name,key,value)
end
ListenToGameEvent('entity_killed', function(e) print('[OG-NATIVE] KILL '..tostring(e.entindex_killed)) end,nil)
LUA
{ printf 'require("og_native_probe")\n'; cat "$root/addon/game/scripts/vscripts/addon_game_mode.lua"; } > "$stage/scripts/vscripts/addon_game_mode.lua"
luac5.1 -p "$stage/scripts/vscripts/addon_game_mode.lua"
mkdir -p "$dota/dota_addons"
cp -a "$stage" "$target"
printf 'Installed isolated test copy: %s\n' "$target"
