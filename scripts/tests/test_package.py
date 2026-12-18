import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / 'package_addon.py'
ROOT = SCRIPT.parents[1]


class PackageTest(unittest.TestCase):
    def test_development_only_and_deterministic(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'source.zip'
            one = subprocess.run([sys.executable, SCRIPT, '--output', out], cwd=ROOT, capture_output=True, text=True)
            self.assertEqual(one.returncode, 0, one.stderr)
            first = out.read_bytes()
            with zipfile.ZipFile(out) as z:
                self.assertIsNone(z.testzip())
                self.assertIn('open_gladiators/game/addoninfo.txt', z.namelist())
                for language in ('english', 'russian'):
                    name = f'addon_{language}.txt'
                    resource = z.read(f'open_gladiators/game/resource/{name}')
                    self.assertIn(b'"addon_game_name" "Open Gladiators"', resource)
                    self.assertEqual(z.read(f'open_gladiators/game/panorama/localization/{name}'), resource)
                self.assertIn('open_gladiators/src/vscripts/og/match.ts', z.namelist())
                self.assertIn('open_gladiators/content/panorama/scripts/custom_game/hud.js', z.namelist())
                self.assertIn('open_gladiators/mapspec/generate_arena.py', z.namelist())
                self.assertIn('open_gladiators/dev/addon_game_mode.lua', z.namelist())
                self.assertIn('open_gladiators/content/maps/open_gladiators_arena.vmap', z.namelist())
                self.assertIn('open_gladiators/game/scripts/vscripts/og/pve.lua', z.namelist())
                for name in ('combat_core', 'combat_events', 'combat_engine',
                             'combat_core_stats', 'combat_core_rules', 'combat_engine_modifier',
                             'shop', 'card_pool', 'loadout', 'runes', 'roster', 'loot', 'effects/runtime'):
                    self.assertIn(f'open_gladiators/game/scripts/vscripts/og/{name}.lua', z.namelist())
                self.assertFalse(any('node_modules/' in name or '/reference/' in name or '.git/' in name for name in z.namelist()))
            other = Path(tmp) / 'other.zip'
            subprocess.run([sys.executable, SCRIPT, '--output', other], cwd=ROOT, check=True, capture_output=True)
            self.assertEqual(first, other.read_bytes())
            no_overwrite = subprocess.run([sys.executable, SCRIPT, '--output', out], cwd=ROOT, capture_output=True)
            self.assertNotEqual(no_overwrite.returncode, 0)
            self.assertEqual(out.read_bytes(), first)

    def test_handoff_rejects_an_incomplete_lua_runtime(self):
        with tempfile.TemporaryDirectory() as tmp:
            addon = Path(tmp) / 'addon'
            shutil.copytree(ROOT / 'addon', addon, ignore=shutil.ignore_patterns('node_modules'))
            (addon / 'game/scripts/vscripts/og/combat.lua').unlink()
            out = Path(tmp) / 'dev.zip'
            result = subprocess.run([sys.executable, SCRIPT, '--addon', addon, '--output', out], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('combat.lua', result.stderr)
            self.assertFalse(out.exists())

    def test_workshop_rejects_truncated_vpk_with_valid_magic(self):
        with tempfile.TemporaryDirectory() as tmp:
            addon = Path(tmp) / 'addon'
            shutil.copytree(ROOT / 'addon', addon, ignore=shutil.ignore_patterns('node_modules'))
            for name in ('game/maps/open_gladiators_arena.vpk', 'game/panorama/layout/custom_game/custom_ui_manifest.vxml_c',
                         'game/panorama/layout/custom_game/hud.vxml_c', 'game/panorama/styles/custom_game/hud.vcss_c',
                         'game/panorama/scripts/custom_game/hud.vjs_c'):
                path = addon / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(bytes.fromhex('3412aa55'))
            out = Path(tmp) / 'release.zip'
            result = subprocess.run([sys.executable, SCRIPT, '--addon', addon, '--workshop', '--output', out], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('VPK', result.stderr)
            self.assertFalse(out.exists())

    def test_workshop_rejects_missing_compiled_assets(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'release.zip'
            result = subprocess.run([sys.executable, SCRIPT, '--workshop', '--output', out], cwd=ROOT, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('open_gladiators_arena.vpk', result.stderr)
            self.assertFalse(out.exists())


if __name__ == '__main__':
    unittest.main()
