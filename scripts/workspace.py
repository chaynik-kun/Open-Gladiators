import argparse
import os
import re
import subprocess
import sys
from pathlib import Path


WORKSPACE = Path(__file__).resolve().parents[1]
GITHUB_REMOTE = 'https://github.com/kq7v/dota2-customs.git'
BRANCH = 'auto-gladiators'


def fetch_github(workspace, remote):
    target = workspace / 'reference/github/dota2-customs'
    if target.resolve() != target or target.exists():
        raise ValueError(f'Not overwriting {target}')
    target.parent.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, 'GIT_TERMINAL_PROMPT': '0', 'GIT_LFS_SKIP_SMUDGE': '1'}
    git = ['git', '-c', 'credential.helper=', '-c', 'core.hooksPath=/dev/null']
    observed = subprocess.check_output(
        [*git, 'ls-remote', '--exit-code', '--heads', '--', remote, BRANCH], env=env, text=True
    ).strip()
    match = re.fullmatch(r'([a-f0-9]{40}|[a-f0-9]{64})\s+refs/heads/auto-gladiators', observed)
    if not match:
        raise ValueError(f'Unexpected branch ref: {observed!r}')
    subprocess.run([*git, 'clone', '--single-branch', '-b', BRANCH, '--', remote, target], env=env, check=True)
    pinned = subprocess.check_output([*git, '-C', target, 'rev-parse', 'HEAD'], env=env, text=True).strip()
    if pinned != match[1]:
        raise ValueError(f'Remote advanced during clone: {match[1]} -> {pinned}; preserved {target}')
    subprocess.run([*git, '-C', target, 'log', '-1', '--format=%H%n%aI%n%cI%n%s'], env=env, check=True)


def main():
    parser = argparse.ArgumentParser(description='Collect Dota 2 Workshop research copies without touching Steam.')
    parser.add_argument('--workspace', type=Path, default=WORKSPACE)
    sub = parser.add_subparsers(dest='command', required=True)
    github = sub.add_parser('github', help='Fetch the exact Auto Gladiators branch into a new directory.')
    github.add_argument('--remote', default=GITHUB_REMOTE)
    unpack = sub.add_parser('extract', help='Extract and decompile VPKs, including nested archives, using bubblewrap.')
    unpack.add_argument('snapshot')
    unpack.add_argument('--viewer', type=Path)
    unpack.add_argument('--game', type=Path)
    unpack.add_argument('--workers', type=int, default=4)
    unpack.add_argument('--nested-only', action='store_true', help='CRC-check existing root extraction, then process only its nested VPKs.')
    args = parser.parse_args()
    try:
        workspace = args.workspace.resolve(strict=True)
        if args.command == 'extract':
            from unpack import extract

            viewer = args.viewer or workspace / 'tools/source2viewer-21.2/Source2Viewer-CLI'
            return extract(workspace, args.snapshot, viewer, args.game, args.workers, args.nested_only)
        fetch_github(workspace, args.remote)
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
