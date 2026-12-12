import json
import re
import subprocess
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path


SIGNATURE = b'\x34\x12\xaa\x55'
ENTRY = re.compile(r'(.+) CRC:([0-9a-fA-F]+) size:([0-9]+)')
CHUNK = re.compile(r'(.+)_\d{3}\.vpk', re.IGNORECASE)


def archives(directory):
    found = {p for p in directory.rglob('*') if p.suffix.lower() == '.vpk' and p.is_file()}
    for path in sorted(found):
        if path.resolve() != path:
            raise ValueError(f'Symbolic archive path: {path}')
        part = CHUNK.fullmatch(path.name)
        if part and any(path.with_name(part[1] + suffix) in found for suffix in ('.vpk', '_dir.vpk')):
            with path.open('rb') as stream:
                if stream.read(4) != SIGNATURE:
                    continue
        yield path


def viewer_args(viewer, archive, out=None):
    cmd = ['bwrap', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--unshare-net']
    if out is not None:
        cmd += ['--bind', out, out]
    return [*cmd, '--', viewer, '-i', archive]


def manifest(text):
    result = {}
    for line in text.splitlines():
        m = ENTRY.fullmatch(line)
        if not m:
            raise ValueError(f'Cannot parse VPK list line: {line!r}')
        name = m[1]
        if {'', '.', '..'} & set(name.split('/')) or '\\' in name or ':' in name or name in result:
            raise ValueError(f'Ambiguous VPK path: {name!r}')
        result[name] = (int(m[2], 16), int(m[3]))
    if not result:
        raise ValueError('Empty VPK index')
    return result


def verify_tree(raw, expected):
    actual = {p.relative_to(raw).as_posix(): p for p in raw.rglob('*') if p.is_file()}
    missing = sorted(expected.keys() - actual.keys())
    extra = sorted(actual.keys() - expected.keys())
    mismatches = []
    for name in sorted(expected.keys() & actual.keys()):
        path = actual[name]
        if path.resolve() != path:
            raise ValueError(f'Symbolic extracted path: {path}')
        crc = 0
        with path.open('rb') as stream:
            for block in iter(lambda: stream.read(1024 * 1024), b''):
                crc = zlib.crc32(block, crc)
        if (crc, path.stat().st_size) != expected[name]:
            mismatches.append(name)
    return {
        'expected_files': len(expected),
        'raw_files': len(actual),
        'raw_bytes': sum(p.stat().st_size for p in actual.values()),
        'missing': missing,
        'extra': extra,
        'checksum_or_size_mismatch': mismatches,
        'raw_ok': not (missing or extra or mismatches),
    }


def extract(workspace, snapshot, viewer, game=None, workers=4, nested_only=False):
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*', snapshot):
        raise ValueError('Expected a snapshot directory name under reference/original/')
    if not 1 <= workers <= 16:
        raise ValueError('Expected 1–16 concurrent archives')
    origin = workspace / 'reference/original' / snapshot
    raw_root = workspace / 'reference/extracted' / snapshot
    doc_root = workspace / 'reference/decompiled' / snapshot
    log_root = workspace / 'logs' / ('extract-' + snapshot + ('-nested' if nested_only else ''))
    for p in (origin, raw_root, doc_root, log_root):
        if p.resolve() != p:
            raise ValueError(f'Symbolic workspace path: {p}')
    if not origin.is_dir():
        raise ValueError(f'Original snapshot not found: {origin}')
    protected = (raw_root / 'nested', doc_root / 'nested') if nested_only else (raw_root, doc_root)
    for p in (*protected, log_root):
        if p.exists():
            raise ValueError(f'Not overwriting {p}')
    root_jobs = [(p, Path('root') / p.relative_to(origin), nested_only) for p in archives(origin)]
    if not root_jobs:
        raise ValueError(f'No VPK indices found under {origin}')
    viewer = viewer.resolve(strict=True)
    game = game.resolve(strict=True) if game else None
    log_root.mkdir(parents=True)

    def process(job):
        archive, key, reuse = job
        raw = raw_root / key
        editable = doc_root / key
        log = log_root / key
        log.mkdir(parents=True, exist_ok=True)
        record = {'archive': str(key), 'source': str(archive.relative_to(workspace)), 'raw_ok': False}
        children = []
        try:
            listed = subprocess.run([*viewer_args(viewer, archive), '--vpk_list'], capture_output=True, check=False)
            (log / 'index.txt').write_bytes(listed.stdout)
            if listed.stderr:
                (log / 'index-stderr.txt').write_bytes(listed.stderr)
            listed.check_returncode()
            expected = manifest(listed.stdout.decode('utf-8'))
            if not reuse:
                raw.mkdir(parents=True)
                with (log / 'raw.log').open('wb') as stream:
                    subprocess.run([*viewer_args(viewer, archive, raw), '-o', raw, '-q'], stdout=stream, stderr=subprocess.STDOUT, check=True)
            record.update(verify_tree(raw, expected))
            if not record['raw_ok']:
                return record, children
            children = [(p, Path('nested') / key / p.relative_to(raw), False) for p in archives(raw)]
            if not reuse:
                editable.mkdir(parents=True)
                args = [*viewer_args(viewer, archive, editable), '-o', editable, '-d']
                if game:
                    args += ['--game', game]
                with (log / 'decompile.log').open('wb') as stream:
                    record['decompile_exit'] = subprocess.run(args, stdout=stream, stderr=subprocess.STDOUT, check=False).returncode
                record['decompiled_files'] = sum(p.is_file() for p in editable.rglob('*'))
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            record['error'] = str(error)
        return record, children

    jobs = root_jobs
    records = []
    with ThreadPoolExecutor(max_workers=workers) as pool, (log_root / 'summary.jsonl').open('x') as summary:
        while jobs:
            print(f'Processing {len(jobs)} archive(s)', flush=True)
            next_jobs = []
            for record, children in pool.map(process, jobs):
                records.append(record)
                next_jobs.extend(children)
                summary.write(json.dumps(record, ensure_ascii=False) + '\n')
                summary.flush()
                if len(records) % 100 == 0:
                    print(f'{len(records)} archives checked', flush=True)
            jobs = next_jobs
    failures = [r for r in records if 'error' in r or not r['raw_ok'] or r.get('decompile_exit', 0) != 0 or r.get('decompiled_files', 1) == 0]
    print(f'{len(records)} archives checked; {len(failures)} incomplete. See {log_root / "summary.jsonl"}')
    return 1 if failures else 0
