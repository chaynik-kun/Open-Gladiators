# Linux compiler investigation

Status: **BLOCKED — Workshop Tools depot requires a licensed Steam account.**

The user authorized isolated official tools and own local add-on installation. Native Steam/Dota files were exposed read-only to all test processes by Bubblewrap. No add-on sources, Steam compatibility settings, login state or native game files were changed. No credentials were requested or retrieved. Third-party repository scripts were downloaded for inspection only; no third-party compiler executable or downloader was executed.

## Actual results

| Check | Result | Evidence |
|---|---|---|
| Registered libraries | One: `/home/chaynik/.local/share/Steam`; native Dota build `27331355`; no `resourcecompiler.exe` found | `steamapps/libraryfolders.vdf`, native app manifest, filesystem scan |
| Official local Proton | `1796831738 experimental-11.0-20261209-x86_64`; copied into `tools/linux-compiler/proton-official` | copied `version` file |
| Valve bundled Wine | `wine-11.0`, exit 0 | `setup_linux_tools.sh wine-version` |
| Direct bundled Wine console | **PASS**, output `OPEN_GLADIATORS_WINE_OK`, exit 0 | `logs/linux-compiler/wine-smoke.log` |
| Proton launcher, native location | Exit 1: read-only `dist.lock`; native write prevented | `logs/linux-compiler/proton-smoke.log` |
| Proton launcher, isolated copy | Exit 3, including after read-only Steam library path supplied: `unable to load native steamclient library`, assertion in `lsteamclient` | `logs/linux-compiler/proton-smoke-isolated.log`, `proton-smoke-steamclient.log`, `steam-0-first.log`, `steam-0.log` |
| DLC metadata | App `313250`, DLC parent `570`, `oslist windows` | `logs/linux-compiler/app-info.log` |
| Anonymous Windows app install | **PASS**, `Success! App '570' fully installed.`, exit 0; only runtime depots `373302` and `373303`, no compiler EXE | `logs/linux-compiler/acquire-anonymous.log`, isolated app manifest |
| Anonymous depot `373303` | **PASS**, manifest `8441733394436608006`, exit 0; contains `resourcecompiler.dll`, no EXE | `logs/linux-compiler/depot-anonymous.log` |
| Anonymous Workshop Tools depot `381450` | **BLOCKED**, `Depot download failed : missing license for depot (No subscription)`, exit 14 | `logs/linux-compiler/depot-381450-anonymous.log` |
| Resource compilation | **BLOCKED**, wrapper exits 3 on absent official EXE; no compiled assets produced | `logs/linux-compiler/compile-gate.log` |
| Script syntax | **PASS**, `bash -n` for both wrappers | executed locally |

Anonymous `app_update 570` reported success but installed only 827669384 bytes of Windows runtime, not the full client or Tools. Its manifests are `373302:8394202397459802149` and `373303:8441733394436608006`. This successful install is not evidence of compiler availability.

The direct Wine smoke uses Wine distributed by Valve inside Proton, a separate `wine-prefix`, no network, and a filesystem sandbox. It establishes console execution only. The Proton path additionally logged unavailable graphical/Vulkan initialization; GUI/Hammer support was not verified. The `lsteamclient` failure is not the `STEAMUGC_INTERFACE_VERSION019` report and must not be conflated with it.

## Inspected sources

- [Dota-Modding-Community/workshoptools](https://github.com/Dota-Modding-Community/workshoptools/tree/8daacc72a839c99f0bc6b26409709c347dee9727): `download.sh` uses third-party DepotDownloader and Steam account login for depots `373301 373303 381450`. Its release workflow repackages those files as a GitHub ZIP; this is not an official Valve delivery origin. Neither the ZIP nor DepotDownloader was run. README references the differently named `resourcecompiler` repository; the inspected tree was `workshoptools`.
- [h6rd/Compiler](https://github.com/h6rd/Compiler/tree/e2308af68ae9339e406a0c1bd65c8b8785c2e664): Python wrapper invoking installed `resourcecompiler.exe` through `wine` on Linux, extracting portable dependencies from a Windows Tools installation. Its guide switches native Dota compatibility settings to download DLC; that approach was not used here.
- [13k/dota2-tools-proton](https://github.com/13k/dota2-tools-proton/tree/6047213c966ed5d24f36b9fc22d4598fd0d87f3a): runner creates a game drive in a Proton prefix and calls compiler with `-game`, `-i` or `-filelist`. It assumes existing Windows Tools, rather than solving licensed acquisition.
- [Valve Proton issue 318](https://github.com/ValveSoftware/Proton/issues/318): historical 2022 Arch/Proton 7 launch success reports do not establish current compatibility. [Later report](https://github.com/ValveSoftware/Proton/issues/318#issuecomment-5744684623) says `dota2cfg.exe -steam -dx11` exits and logs `Don't recognize interface name: STEAMUGC_INTERFACE_VERSION019`, tested with Proton 9/10/Experimental/GE. That is an upstream user report; it was not reproduced here because compiler/Tools acquisition stopped at the license boundary.

Source responses and inspected source files are saved under ignored `tools/linux-compiler/`. Valve SteamCMD bootstrap was obtained directly from `https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz`; its script was inspected before execution. SteamCMD self-updated inside the sandbox, client version `1794537082`.

## Commands and next gate

```sh
bash scripts/setup_linux_tools.sh wine-version
bash scripts/setup_linux_tools.sh wine-smoke
bash scripts/setup_linux_tools.sh app-info
bash scripts/setup_linux_tools.sh acquire-anonymous
bash scripts/setup_linux_tools.sh depot-anonymous 373303
bash scripts/setup_linux_tools.sh depot-anonymous 381450
bash scripts/compile_resources_linux.sh content/probe.xml
```

The last two commands currently fail with exit 14 and 3 respectively. Do not repeat anonymous attempts expecting them to grant a DLC license. Acquisition now needs an ordinary user-controlled authenticated Steam session with Workshop Tools entitlement, or an official Tools installation supplied through that session. No password or token should be sent in chat or placed in these scripts. After acquisition, merge the official Tools and required base depots into `tools/linux-compiler/windows-dota`; preserve the compiler's adjacent DLLs and game/content directory structure. The current anonymous runtime is incomplete, so merely adding one EXE is insufficient.

The compile wrapper is prepared to invoke the official EXE through the working bundled Wine, accepting only inputs under the isolated workspace's `content/` directory. Compiler invocation and dependency sufficiency remain **unverified** until the EXE is acquired. Compile original Panorama and VMAP resources, inspect resulting `_c` files and logs, then perform a separate in-engine match/Hammer gate. Own add-on installation was authorized but was not needed for this acquisition investigation and was not performed.

## Process handles

All completed, none left running:

- `proc_07ed6eb1517e`: app-info, exit 0.
- `proc_d054f407aff4`: native-location Proton read-only probe, exit 1.
- `proc_cb4fd531c9bf`: isolated Proton probe, exit 3.
- `proc_cf0b606a8e06`: Proton with read-only native library path, exit 3.
- `proc_936141fae961`: anonymous Windows runtime install, exit 0.
- `proc_51112ca7cb81`: anonymous depot 373303, exit 0.
- `proc_98a753e48d2f`: direct bundled Wine smoke, exit 0.
- `proc_00c913dfe19b`: anonymous depot 381450, exit 14.
