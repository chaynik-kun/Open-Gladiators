import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / 'workspace.py'


def run(*args, check=True):
    return subprocess.run(args, text=True, capture_output=True, check=check)


class DownloadTest(unittest.TestCase):
    def test_github_checks_out_only_requested_branch_and_preserves_existing_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            remote = root / 'remote'
            remote.mkdir()
            run('git', '-C', remote, 'init', '-b', 'auto-gladiators')
            (remote / 'probe.txt').write_text('branch data\n')
            run('git', '-C', remote, 'add', 'probe.txt')
            run('git', '-C', remote, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'fixture')
            run('git', '-C', remote, 'branch', 'other')
            p = root / 'project'
            p.mkdir()
            args = (sys.executable, SCRIPT, '--workspace', p, 'github', '--remote', remote)
            result = run(*args, check=False)
            self.assertEqual(result.returncode, 0, result.stderr)
            target = p / 'reference/github/dota2-customs'
            self.assertEqual((target / 'probe.txt').read_text(), 'branch data\n')
            refs = run('git', '-C', target, 'for-each-ref', '--format=%(refname)', 'refs/remotes').stdout
            self.assertIn('refs/remotes/origin/auto-gladiators', refs)
            self.assertNotIn('refs/remotes/origin/other', refs)
            (target / 'probe.txt').write_text('keep my copy\n')
            refused = run(*args, check=False)
            self.assertNotEqual(refused.returncode, 0)
            self.assertEqual((target / 'probe.txt').read_text(), 'keep my copy\n')


if __name__ == '__main__':
    unittest.main()
