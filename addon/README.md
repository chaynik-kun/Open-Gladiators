# Open Gladiators — addon source

Independent development build, **not an engine-tested Workshop release**. No original Auto Gladiators content, account systems, external API or paid progression are shipped.

```sh
npm ci --ignore-scripts
npm run build
npm test
```

The build compiles VScripts and Panorama JS. Tests require LuaJIT and Node.js; they exercise the compiled code outside the game, including a VScript engine test double and a Panorama test double. `npm ci` does not install or launch the addon in Steam.

- `src/vscripts/og/` — match rules, content, validation, combat adapter.
- `src/vscripts/GameMode.ts` — Steam/Dota match-authoritative bridge.
- `src/panorama/`, `content/panorama/`, `game/resource/` — HUD and RU/EN text.
- `mapspec/ARENA.md` — required original map and placement contract. A compiled Hammer map and compiled Panorama resources are not included in the development handoff.
- `workshop/` — original cover and draft listing, no publication performed.

From the developer ZIP, after compiling the required map and Panorama in Workshop Tools and copying the compiled files back to `game/`, use `python package_addon.py --addon . --workshop --output ../open-gladiators-workshop.zip`. The script refuses incomplete inputs; a successful archive still requires in-engine testing and owner approval before publishing.

Template and included libraries retain the existing notices in `LICENSE` and source files. Dota models are referenced from the installed game only; no model binaries are included.
