import argparse
import hashlib
import os
import re
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
import zipfile
import zlib
from contextlib import contextmanager
from pathlib import Path, PurePosixPath

from scripts.package_addon import (COMPILER_OUTPUT, LOCALIZATION, ROOT, RUNTIME, SOURCES, checked_file,
                                   check_compiler_outputs, runtime_files)


ADDON = 'open_gladiators'
PREFIX = ADDON + '/game/'
LAB_MARKER = 'scripts/vscripts/og_local_lab.txt'
ARENA = 'maps/open_gladiators_arena'
SCHOOLS = ('ember','stone','storm','tide')


def digest(root):
    return {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(root.rglob('*')) if p.is_file()}


def verify_embedded_vpk(raw):
    if len(raw)<28:
        raise ValueError('Arena VPK header truncated')
    magic, version, tree, data, _, _, _ = struct.unpack_from('<7I', raw)
    start = 28+tree
    if magic!=0x55AA1234 or version!=2 or start+data>len(raw):
        raise ValueError('Arena VPK layout invalid')
    pos=28
    paths=set()

    def read_name():
        nonlocal pos
        end=raw.find(b'\x00',pos,start)
        if end<0:
            raise ValueError('Malformed arena VPK filename')
        name=raw[pos:end].decode('utf-8')
        pos=end+1
        return name

    while ext:=read_name():
        while directory:=read_name():
            while name:=read_name():
                if pos+18>start:
                    raise ValueError('Truncated arena VPK directory')
                crc, preload, archive, offset, length, terminator = struct.unpack_from('<IHHIIH',raw,pos)
                pos+=18
                if archive!=0x7fff or terminator!=0xffff or pos+preload>start or offset+length>data:
                    raise ValueError('Arena VPK is incomplete or not self-contained')
                path=f'{directory}/{name}.{ext}'
                if path in paths:
                    raise ValueError(f'Duplicate arena entry: {path}')
                paths.add(path)
                if zlib.crc32(raw[start+offset:start+offset+length], zlib.crc32(raw[pos:pos+preload]))!=crc:
                    raise ValueError(f'Arena VPK CRC mismatch: {path}')
                pos+=preload
    if pos!=start:
        raise ValueError('Arena VPK directory length mismatch')
    return paths


def reject_temp_namespace(raw, label):
    if re.search(rb'dota_addons[/\\]og_stage_', raw.lower()):
        raise ValueError(f'Temporary resource namespace in {label}')


def verify_runtime(stage):
    check_compiler_outputs(stage.parent)
    for resource in sorted(stage.rglob('*')):
        if resource.is_file() and (resource.name.endswith('_c') or resource.suffix=='.vpk'):
            reject_temp_namespace(resource.read_bytes(),resource.name)
    entries=verify_embedded_vpk((stage / f'{ARENA}.vpk').read_bytes())
    expected={f'{ARENA}.vmap_c',f'{ARENA}.gnv',f'{ARENA}/world_physics.vmdl_c',f'{ARENA}/entities/default_ents.vents_c'}
    if not expected <= entries:
        raise ValueError(f'Incomplete arena VPK: {sorted(expected - entries)}')
    for school in SCHOOLS:
        checked_file(stage, f'panorama/images/custom_game/{school}.vsvg_c')
    files = set(RUNTIME) | set(runtime_files(ROOT / 'addon'))
    for name in sorted(files):
        if name.startswith('game/'):
            checked_file(stage.parent, name)
    for target, source in LOCALIZATION.items():
        if checked_file(stage.parent, target).read_bytes() != checked_file(stage.parent, source).read_bytes():
            raise ValueError(f'Localization mismatch: {target}')


def unpack_runtime(archive, stage):
    with zipfile.ZipFile(archive) as handle:
        names = set()
        for entry in handle.infolist():
            member = entry.filename
            if not member.startswith(PREFIX):
                raise ValueError(f'Unsafe archive entry: {member}')
            relative = member[len(PREFIX):]
            parts = PurePosixPath(relative).parts
            if (not parts or relative != '/'.join(parts) or
                    any(c in relative for c in ('\\', ':')) or '..' in parts or
                    entry.is_dir() or stat.S_ISLNK(entry.external_attr >> 16) or
                    any(part.rstrip('. ') != part or (hasattr(os.path, 'isreserved') and os.path.isreserved(part)) for part in parts) or
                    relative.casefold() in names):
                raise ValueError(f'Unsafe archive entry: {member}')
            names.add(relative.casefold())
        stage.mkdir(parents=True, exist_ok=False)
        for entry in handle.infolist():
            target = stage / entry.filename[len(PREFIX):]
            target.parent.mkdir(parents=True, exist_ok=True)
            with handle.open(entry) as src, target.open('xb') as dst:
                shutil.copyfileobj(src, dst)


def install(dota_game, stage, name=ADDON):
    if name not in (ADDON, 'open_gladiators_dev'):
        raise ValueError('Invalid addon installation name')
    target = dota_game / 'dota_addons' / name
    if target.exists() or target.is_symlink():
        raise ValueError(f'Refusing existing installation: {target}')
    verify_runtime(stage)
    if (stage / LAB_MARKER).is_file() != (name == 'open_gladiators_dev'):
        raise ValueError('Diagnostic bundle requires a separate --lab installation')
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.install-og-', dir=target.parent) as tmp:
        trial = Path(tmp) / 'game'
        shutil.copytree(stage, trial)
        if digest(trial) != digest(stage):
            raise ValueError('Install staging checksum mismatch')
        trial.rename(target)
    if digest(target) != digest(stage):
        raise ValueError('Installed checksum mismatch')
    print(f'Installed and verified: {target}')


def compile_sources(dota, stage, content_stage, game_stage, game_info, log):
    addon = ROOT / 'addon'
    relative = [Path(name).relative_to('content') for name in SOURCES if name.startswith('content/')]
    relative += sorted(p.relative_to(addon / 'content') for p in
                       (addon / 'content/panorama/images/custom_game').glob('*.svg'))
    for path in relative:
        target = content_stage / path
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(checked_file(addon, 'content/' + path.as_posix()), target)
    tools = dota / 'game/bin/win64'
    arena = relative[0]
    if arena.suffix != '.vmap':
        raise ValueError('Arena source must be first')
    binary = stage / arena.name
    converter = tools / 'dmxconvert.exe'
    compiler = tools / 'resourcecompiler.exe'
    with log.open('wb') as output:
        def execute(tool, args):
            output.write((str(tool) + ' ' + str(args) + '\n').encode())
            output.flush()
            result = subprocess.run([tool, *args], cwd=tools, stdout=output, stderr=subprocess.STDOUT, timeout=360)
            if result.returncode:
                raise ValueError(f'{tool.name} failed ({result.returncode}); see {log}')

        source = content_stage / arena
        execute(converter, ['-allowdebug', '-i', source, '-o', binary, '-oe', 'binary', '-of', 'vmap'])
        shutil.copyfile(binary, source)
        for path in sorted(relative, key=lambda p: (p.name == 'custom_ui_manifest.xml', p.suffix == '.vmap', str(p))):
            execute(compiler, ['-nop4', '-fshallow', '-game', game_info, '-i', content_stage / path])
    for name in COMPILER_OUTPUT:
        checked_file(game_stage.parent, game_stage.name + '/' + Path(name).relative_to('game').as_posix())
    for path in game_stage.rglob('*'):
        if path.is_file() and (path.name.endswith('_c') or path.suffix == '.vpk'):
            target = stage / 'game' / path.relative_to(game_stage)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)


@contextmanager
def dependency_links(source, mirror):
    links=[]
    try:
        for name in ('dota','core','dota_core'):
            target=source / name
            if not target.is_dir():
                continue
            link=mirror / name
            if any(char in str(link) + str(target) for char in '"&|<>^%!\r\n'):
                raise ValueError('Unsafe characters in junction path')
            subprocess.run(['cmd.exe','/d','/c','mklink','/J',str(link),str(target)],
                           check=True,stdout=subprocess.DEVNULL,timeout=10)
            links.append(link)
        yield
    finally:
        for link in reversed(links):
            link.rmdir()


def build(dota, archive, log, lab=False):
    if archive.exists() or archive.is_symlink():
        raise ValueError(f'Refusing existing bundle: {archive}')
    for path in ('game/dota/gameinfo.gi', 'game/bin/win64/resourcecompiler.exe', 'game/bin/win64/dmxconvert.exe'):
        checked_file(dota, path)
    npm = shutil.which('npm.cmd') or shutil.which('npm')
    if not npm:
        raise ValueError('npm missing')
    subprocess.run([npm, '--prefix', str(ROOT / 'addon'), 'run', 'build'], check=True, cwd=ROOT, timeout=120)
    archive.parent.mkdir(parents=True, exist_ok=True)
    log.parent.mkdir(parents=True, exist_ok=True)
    name='open_gladiators_dev' if lab else ADDON
    with tempfile.TemporaryDirectory(dir=archive.parent, prefix='og_stage_') as tmp:
        stage=Path(tmp).resolve()
        mirror=stage / 'mirror'
        content=mirror / 'content/dota_addons' / name
        game=mirror / 'game/dota_addons' / name
        content.mkdir(parents=True)
        game.mkdir(parents=True)
        with dependency_links(dota / 'game', mirror / 'game'):
            compile_sources(dota, stage, content, game, mirror / 'game/dota', log)
        addon = ROOT / 'addon'
        for path in sorted(set(RUNTIME) | set(runtime_files(addon))):
            if path.startswith('game/'):
                target = stage / path
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(checked_file(addon, path), target)
        for path, source in LOCALIZATION.items():
            target = stage / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(stage / source, target)
        if lab:
            shutil.copyfile(addon / 'dev/addon_game_mode.lua', stage / 'game/scripts/vscripts/addon_game_mode.lua')
            (stage / 'game' / LAB_MARKER).write_text('Tools-only\n', encoding='utf-8')
        verify_runtime(stage / 'game')
        trial = stage / 'trial.zip'
        with zipfile.ZipFile(trial, 'w', compression=zipfile.ZIP_DEFLATED) as handle:
            for name in digest(stage / 'game'):
                info = zipfile.ZipInfo(PREFIX + name)
                info.compress_type = zipfile.ZIP_DEFLATED
                handle.writestr(info, (stage / 'game' / name).read_bytes())
        unpack_runtime(trial, stage / 'roundtrip' / 'game')
        if digest(stage / 'game') != digest(stage / 'roundtrip/game'):
            raise ValueError('Archive checksum mismatch')
        os.link(trial, archive)
    print(f'Local playable bundle: {archive}; SHA-256: {hashlib.sha256(archive.read_bytes()).hexdigest()}')


def main():
    parser = argparse.ArgumentParser(description='Build or install an isolated Open Gladiators runtime without launching Dota')
    parser.add_argument('--dota', required=True, type=Path, help='Path to dota 2 beta, not game/dota')
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--install', action='store_true', help='Install a previously built ZIP without overwriting an addon')
    parser.add_argument('--lab', action='store_true', help='Build or install the separate Tools-only diagnostic addon')
    parser.add_argument('--log', default=ROOT / 'logs/phase6a-compiler.log', type=Path)
    args = parser.parse_args()
    try:
        dota = args.dota.resolve(strict=True)
        if args.install:
            checked_file(dota, 'game/dota/gameinfo.gi')
            with tempfile.TemporaryDirectory(dir=args.output.resolve(strict=True).parent) as tmp:
                stage = Path(tmp).resolve() / 'game'
                unpack_runtime(args.output, stage)
                install(dota / 'game', stage, 'open_gladiators_dev' if args.lab else ADDON)
        else:
            build(dota, args.output.resolve(), args.log.resolve(), args.lab)
    except (ValueError, OSError, subprocess.SubprocessError, zipfile.BadZipFile) as exc:
        print(exc, file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())