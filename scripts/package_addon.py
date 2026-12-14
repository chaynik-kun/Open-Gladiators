import argparse
import os
import re
import shutil
import struct
import sys
import tempfile
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PREFIX = 'open_gladiators/'
RUNTIME = (
    'game/addoninfo.txt',
    'game/scripts/custom_net_tables.txt',
    'game/scripts/npc/npc_abilities_custom.txt',
    'game/scripts/npc/npc_units_custom.txt',
    'game/scripts/vscripts/addon_game_mode.lua',
    'game/scripts/vscripts/GameMode.lua',
    'game/scripts/vscripts/lualib_bundle.lua',
    'game/scripts/vscripts/lib/timers.lua',
    'game/scripts/vscripts/lib/tstl-utils.lua',
    'game/scripts/vscripts/og/catalog.lua',
    'game/scripts/vscripts/og/schools.lua',
    'game/scripts/vscripts/og/elements.lua',
    'game/scripts/vscripts/og/combat.lua',
    'game/scripts/vscripts/og/combat_core.lua',
    'game/scripts/vscripts/og/combat_core_rules.lua',
    'game/scripts/vscripts/og/combat_core_stats.lua',
    'game/scripts/vscripts/og/combat_engine_modifier.lua',
    'game/scripts/vscripts/og/combat_engine.lua',
    'game/scripts/vscripts/og/combat_events.lua',
    'game/scripts/vscripts/og/match.lua',
    'game/scripts/vscripts/og/pve.lua',
    'game/scripts/vscripts/og/wire.lua',
    'game/resource/addon_english.txt',
    'game/resource/addon_russian.txt',
    'LICENSE',
)
COMPILER_OUTPUT = (
    'game/maps/open_gladiators_arena.vpk',
    'game/panorama/layout/custom_game/custom_ui_manifest.vxml_c',
    'game/panorama/layout/custom_game/hud.vxml_c',
    'game/panorama/styles/custom_game/hud.vcss_c',
    'game/panorama/scripts/custom_game/hud.vjs_c',
)
SOURCES = (
    'README.md', 'package.json', 'package-lock.json',
    'content/maps/open_gladiators_arena.vmap', 'mapspec/generate_arena.py',
    'content/panorama/layout/custom_game/custom_ui_manifest.xml',
    'content/panorama/layout/custom_game/hud.xml',
    'content/panorama/styles/custom_game/hud.css',
    'content/panorama/scripts/custom_game/hud.js',
    'src/vscripts/GameMode.ts', 'src/vscripts/addon_game_mode.ts', 'src/vscripts/tsconfig.json',
    'src/panorama/hud.ts', 'src/panorama/tsconfig.json', 'src/common/og.d.ts',
)


def checked_file(root, name):
    path = root / name
    if path.resolve() != path or not path.is_file() or path.stat().st_size == 0:
        raise ValueError(f'Missing, empty or symbolic input: {name}')
    return path


def check_compiler_outputs(root):
    arena = checked_file(root, COMPILER_OUTPUT[0])
    with arena.open('rb') as f:
        raw = f.read(12)
    if len(raw) != 12:
        raise ValueError('Compiled arena has a truncated VPK header')
    magic, version, tree = struct.unpack('<III', raw)
    if magic != 0x55AA1234 or version not in (1, 2) or not 1 <= tree <= arena.stat().st_size - (12 if version == 1 else 28):
        raise ValueError('Compiled arena has an invalid VPK index')
    for name in COMPILER_OUTPUT[1:]:
        path = checked_file(root, name)
        with path.open('rb') as f:
            raw = f.read(16)
        if len(raw) != 16:
            raise ValueError(f'Truncated Source 2 resource: {name}')
        file_size, header, _, offset, count = struct.unpack('<IHHII', raw)
        if header != 12 or not 16 <= file_size <= path.stat().st_size or offset < 8 or count < 1 or 8 + offset + count * 12 > file_size:
            raise ValueError(f'Invalid Source 2 resource directory: {name}')


def package(root, out, workshop):
    if out.exists() or out.is_symlink():
        raise ValueError(f'Not overwriting {out}')
    names: set[str] = set(RUNTIME)
    names.update(('workshop/cover.svg','workshop/cover.png','workshop/listing.md'))

    if workshop:
        outputs = [name for name in COMPILER_OUTPUT if not (root/name).is_file()]
        if outputs:
            raise ValueError('Workshop requires engine-built resources: '+ ', '.join(outputs))
        check_compiler_outputs(root)
        names.update(COMPILER_OUTPUT)
    else:
        names.update(SOURCES)
        for sub, suffixes in [('src/vscripts/og', {'.ts'}),('src/vscripts/lib',{'.ts','.lua'}),('tests',{'.lua','.cjs'}),('mapspec',{'.json','.md'}),('content/maps',{'.vmap'})]:
            names.update(p.relative_to(root).as_posix() for p in (root/sub).glob('*') if p.suffix in suffixes)
    inputs = {n:checked_file(root,n) for n in sorted(names)}
    if not workshop:
        inputs['package_addon.py'] = Path(__file__).resolve()
    mode = inputs['game/addoninfo.txt'].read_text(encoding='utf-8-sig')
    if not re.search(r'DefaultMap\s*=\s*"open_gladiators_arena"',mode) or '3147450491' in mode:
        raise ValueError('Unexpected addon identity or map config')
    if any(n.endswith(('.txt','.lua','.js','.xml','.css','.ts','.json')) and re.search(rb"(?:['\"]|\s)(?:/home/|/mnt/|[A-Za-z]:\\\\Users\\\\)",p.read_bytes()) for n,p in inputs.items()):
        raise ValueError('Local absolute path found in package input')
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        path = Path(tmp)/'staged.zip'
        with zipfile.ZipFile(path, 'w', compression=zipfile.ZIP_DEFLATED) as z:
            for name, source in inputs.items():
                info = zipfile.ZipInfo(PREFIX+name)
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                with source.open('rb') as src, z.open(info,'w') as dst:
                    shutil.copyfileobj(src,dst)
        with zipfile.ZipFile(path) as z:
            if z.testzip() is not None:
                raise ValueError('CRC verification failed')
        os.link(path, out)
    print(f'{len(inputs)} files: {out} ({"Workshop candidate" if workshop else "development handoff; not a Workshop build"})')


def main():
    parser = argparse.ArgumentParser(description='Package only independent Open Gladiators files')
    parser.add_argument('--addon',type=Path,default=ROOT/'addon')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--workshop',action='store_true')
    args = parser.parse_args()
    try:
        package(args.addon.resolve(strict=True),args.output.absolute(),args.workshop)
    except (ValueError,OSError) as exc:
        print(exc,file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())