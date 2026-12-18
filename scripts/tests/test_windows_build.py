import struct
import tempfile
import zlib
import unittest
import zipfile
from pathlib import Path

from scripts.build_windows import install, unpack_runtime, verify_embedded_vpk, reject_temp_namespace


class WindowsBuildTest(unittest.TestCase):
    def test_rejects_compiled_resources_for_temporary_addon(self):
        with self.assertRaisesRegex(ValueError, 'namespace'):
            reject_temp_namespace(b'REDI\x00dota_addons/og_stage_tmp\x00', 'hud.vxml_c')
        reject_temp_namespace(b'REDI\x00dota_addons/open_gladiators\x00', 'hud.vxml_c')

    def test_validates_embedded_vpk_crc(self):
        data = b'payload'
        tree = b'gnv\x00maps\x00arena\x00' + struct.pack('<IHHIIH', zlib.crc32(data), 0, 0x7fff, 0, len(data), 0xffff) + b'\x00'*3
        header = struct.pack('<7I', 0x55AA1234, 2, len(tree), len(data), 0, 0, 0)
        self.assertEqual(verify_embedded_vpk(header + tree + data), {'maps/arena.gnv'})
        with self.assertRaisesRegex(ValueError, 'CRC'):
            verify_embedded_vpk(header + tree + b'corrupt')

    def test_refuses_existing_install(self):
        with tempfile.TemporaryDirectory() as work:
            game = Path(work)
            target = game / 'dota_addons/open_gladiators'
            target.mkdir(parents=True)
            marker = target / 'user-owned.txt'
            marker.write_bytes(b'keep')
            with self.assertRaisesRegex(ValueError, 'existing'):
                install(game, target)
            self.assertEqual(marker.read_bytes(), b'keep')

    def test_rejects_archive_entries_outside_addon(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            archive = root / 'bad.zip'
            with zipfile.ZipFile(archive, 'w') as handle:
                handle.writestr('open_gladiators/game/../other.txt', 'no')
            with self.assertRaisesRegex(ValueError, 'Unsafe'):
                unpack_runtime(archive, root / 'stage')

    def test_rejects_invalid_bundle_before_install(self):
        with tempfile.TemporaryDirectory() as work:
            game = Path(work)
            with self.assertRaisesRegex(ValueError, 'arena'):
                install(game, game / 'missing')
            self.assertFalse((game / 'dota_addons/open_gladiators').exists())