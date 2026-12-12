import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / 'scripts/workspace.py'
VIEWER = Path(os.environ.get('SOURCE2VIEWER_CLI', ROOT / 'tools/source2viewer-21.2/Source2Viewer-CLI'))
FIXTURE = ROOT / 'tools/fixtures/small_map_with_material.vpk'


@unittest.skipUnless(VIEWER.is_file() and FIXTURE.is_file() and shutil.which('bwrap'), 'Install VRF fixture and bwrap to exercise this integration test')
class ExtractionTest(unittest.TestCase):
    def test_split_package_with_nested_vpk_preserves_archive_and_builds_two_trees(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            payload = work / 'payload'
            payload.mkdir()
            shutil.copyfile(FIXTURE, payload / 'level.vpk')
            (payload / 'readme.txt').write_text('known payload\n')
            (payload / 'large.bin').write_bytes(b'A' * (2 * 1024 * 1024))
            origin = work / 'reference/original/fixture'
            origin.mkdir(parents=True)
            entry = origin / 'outer_dir.vpk'
            subprocess.run([VIEWER, '-i', payload, '--vpk_create', entry, '--vpk_create_chunk_size', '1'], check=True, capture_output=True)
            original = {f.name: f.read_bytes() for f in origin.iterdir()}
            self.assertTrue(any(f.endswith('_000.vpk') for f in original), original.keys())
            args = [sys.executable, SCRIPT, '--workspace', work, 'extract', 'fixture', '--viewer', VIEWER, '--workers', '2']
            result = subprocess.run(args, text=True, capture_output=True)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            base = Path('fixture/root/outer_dir.vpk')
            self.assertEqual((work / 'reference/extracted' / base / 'readme.txt').read_text(), 'known payload\n')
            nested = Path('fixture/nested/root/outer_dir.vpk/level.vpk')
            self.assertTrue((work / 'reference/extracted' / nested / 'maps/ui/nametag.vmap_c').is_file())
            self.assertTrue((work / 'reference/decompiled' / nested / 'maps/ui/nametag.vmap').is_file())
            self.assertEqual({f.name: f.read_bytes() for f in origin.iterdir()}, original)
            self.assertNotEqual(subprocess.run(args, capture_output=True).returncode, 0)


if __name__ == '__main__':
    unittest.main()
