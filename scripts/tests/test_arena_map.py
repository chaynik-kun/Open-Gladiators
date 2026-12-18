import json
from pathlib import Path
import re
import subprocess
import sys
import unittest


ADDON = Path(__file__).resolve().parents[2] / 'addon'
SPEC = json.loads((ADDON / 'mapspec/arena.json').read_text())
SOURCE = ADDON / 'content/maps' / f'{SPEC["map"]}.vmap'
GENERATOR = ADDON / 'mapspec/generate_arena.py'


def entities(source):
    for match in re.finditer(r'^\t\t\t"CMapEntity"\s*\{(.*?)^\t\t\t\}', source, re.M | re.S):
        block = match[1]
        yield (re.search(r'"origin" "vector3" "([^"]+)"', block)[1],
               dict(re.findall(r'^\t{5}"([^"]+)" "string" "([^"]*)"', block, re.M)))


def meshes_with_geometry(source):
    for mesh in re.findall(r'^\t\t\t"CMapMesh"\s*\{(.*?)^\t\t\t\}', source, re.M | re.S):
        stream = re.search(r'"semanticName" "string" "position".*?"data" "vector3_array" \[([^\]]*)\]', mesh, re.S)
        assert stream is not None, 'Every mesh needs a position stream'
        positions = [tuple(map(int, v.split())) for v in re.findall(r'"([^"]*)"', stream[1])]
        bound = (min(v[0] for v in positions), min(v[1] for v in positions),
                 max(v[0] for v in positions), max(v[1] for v in positions))
        yield mesh, bound, max(v[2] for v in positions)


class ArenaMapTests(unittest.TestCase):
    def test_checked_in_source_is_reproducible_and_matches_vscript_markers(self):
        self.assertTrue(SOURCE.is_file(), f'Missing editable map source: {SOURCE}')
        generated = subprocess.check_output([sys.executable, GENERATOR])
        self.assertEqual(SOURCE.read_bytes(), generated, 'Regenerate the VMAP from arena.json')
        source = generated.decode()
        self.assertTrue(source.startswith('<!-- dmx encoding keyvalues2 1 format vmap 29 -->'))
        self.assertIn('"classname" "string" "worldspawn"', source)
        markers = [SPEC['lobby']] + [arena[side] for arena in SPEC['arenas'] for side in ('a', 'b')]
        expected = sorted((m['targetname'], tuple(m['origin'])) for m in markers)
        actual = sorted((p['targetname'], tuple(map(int, origin.split())))
                        for origin, p in entities(source) if p['classname'] == 'info_target')
        self.assertEqual(actual, expected)

    def test_all_supported_teams_have_one_spawn_on_the_lobby_platform(self):
        spawns = [(int(props['teamnumber']), tuple(map(int, origin.split())))
                  for origin, props in entities(SOURCE.read_text())
                  if props['classname'] == 'info_player_start_dota']
        self.assertEqual(sorted(team for team, _ in spawns), list(range(2, 4)) + list(range(6, 12)))
        self.assertEqual(len({pos for _, pos in spawns}), len(spawns))
        for _, (x, y, z) in spawns:
            self.assertTrue(-896 < x < 896 and 3644 < y < 4956 and z == 128)
            self.assertNotEqual((x, y, z), tuple(SPEC['lobby']['origin']))

    def test_map_provides_required_game_events(self):
        classes = [props['classname'] for _, props in entities(SOURCE.read_text())]
        self.assertEqual(classes.count('ent_dota_game_events'), 1)

    def test_temple_has_light_and_inlaid_nonblocking_boundary_bands(self):
        source = SOURCE.read_text()
        light = next(props for _, props in entities(source) if props['classname'] == 'env_global_light')
        self.assertGreater(float(light['ambientscale1']), 1)
        floor_inlays = [(mesh, bounds) for mesh, bounds, height in meshes_with_geometry(source) if height == 100]
        self.assertGreaterEqual(len(floor_inlays), 9 * 4)
        for mesh, (x, y, X, Y) in floor_inlays:
            self.assertIn('"physicsType" "string" "none"', mesh)
            self.assertLessEqual(min(X-x, Y-y), 48, 'Inlays frame the deck; they do not fill its center')
        self.assertTrue(any('fountain' in props.get('model','') for _,props in entities(source)))
        self.assertTrue(any('/props_tree/' in props.get('model','') for _,props in entities(source)))

    def test_map_provides_dota_global_light(self):
        lights = [props for _, props in entities(SOURCE.read_text())
                  if props['classname'] == 'env_global_light']
        self.assertEqual(len(lights), 1)
        self.assertGreater(float(lights[0]['lightscale']), 0)

    def test_colosseum_props_do_not_create_colliders(self):
        props = [p for _,p in entities(SOURCE.read_text()) if p['classname'] == 'prop_dynamic']
        self.assertEqual(len([p for p in props if 'colosseum_column' in p['model']]), 80)
        self.assertEqual(len([p for p in props if 'banner' in p['model']]), 18)
        self.assertTrue(all(p['solid'] == '0' for p in props))
        floors = [mesh for mesh, bound, _ in meshes_with_geometry(SOURCE.read_text())
                  if 'stone_tile005simple.vmat' in mesh and '"physicsType" "string" "none"' in mesh]
        self.assertEqual(len(floors), 9)
        self.assertTrue(all('"physicsType" "string" "none"' in floor for floor in floors))

    def test_surroundings_remove_the_void_and_block_walking_off_the_platform(self):
        source = SOURCE.read_text()
        surround = [mesh for mesh, bound, _ in meshes_with_geometry(source)
                    if bound == (-9100, -7300, 9100, 7900) and 'wall_bricks001.vmat' in mesh]
        self.assertEqual(len(surround), 1, 'One stone surround covers every platform edge')
        self.assertNotIn('"physicsType" "string" "none"', surround[0],
                         'The stone surround must keep its collision so fighters cannot leave the arena')
        heights = {height for mesh, _, height in meshes_with_geometry(source) if 'wall_stones001.vmat' in mesh}
        rims = [bound for _, bound, height in meshes_with_geometry(source) if height == 720]
        self.assertEqual(len(rims), 4, 'A tall stone rim hides the world horizon on all four sides')
        lx, ly, _ = SPEC['lobby']['origin']
        platforms = [a['bounds'] for a in SPEC['arenas']] + [(lx-960, ly-720, lx+960, ly+720)]
        for left, bottom, right, top in platforms:
            for x, y, X, Y in rims:
                self.assertTrue(right+64 <= x or X <= left-64 or top+64 <= y or Y <= bottom-64,
                                f'Outer wall intersects platform and its retaining walls: {(x,y,X,Y)}')
        self.assertTrue(all(bound[1] == -7300 or bound[3] == 7900 or bound[0] == -9100 or bound[2] == 9100
                            for bound in rims))
        for height in (438, 588, 738):
            self.assertIn(height, heights, f'Missing tier at {height}')

    def test_only_platform_top_faces_use_the_walkable_material(self):
        source = SOURCE.read_text()
        meshes = re.findall(r'^\t\t\t"CMapMesh"\s*\{(.*?)^\t\t\t\}', source, re.M | re.S)
        floor_count = 0
        for mesh in meshes:
            materials = re.findall(r'"([^"]*\.vmat)"', mesh)

            mat_ids = re.search(r'"semanticName" "string" "materialindex".*?"data" "int_array" \[([^\]]*)\]',
                                mesh, re.S)[1]
            applied = [materials[int(i)] for i in re.findall(r'"(\d+)"', mat_ids)]
            if 'materials/dev/reflectivity_50.vmat' in applied:
                floor_count += 1
                self.assertEqual(applied.count('materials/dev/reflectivity_50.vmat'), 1)
                normals = re.search(r'"semanticName" "string" "normal".*?"data" "vector3_array" \[([^\]]*)\]',
                                    mesh, re.S)[1]
                normals = re.findall(r'"([^"]+)"', normals)
                faces = re.search(r'"edgeFaceIndices" "int_array" \[([^\]]*)\]', mesh)[1]
                for face, normal in zip(re.findall(r'"(\d+)"', faces), normals, strict=True):
                    walkable = applied[int(face)] == 'materials/dev/reflectivity_50.vmat'
                    self.assertEqual(walkable, normal == '0 0 1')
        self.assertEqual(floor_count, 9)

    def test_platforms_are_enclosed_closed_meshes_with_disjoint_footprints(self):
        source = SOURCE.read_text()
        meshes = re.findall(r'^\t\t\t"CMapMesh"\s*\{(.*?)^\t\t\t\}', source, re.M | re.S)
        self.assertGreaterEqual(len(meshes), 107 + 9 * 4)
        bounds = set()
        for mesh in meshes:
            def array(key, kind):
                values = re.search(fr'"{key}" "{kind}" \[([^\]]*)\]', mesh)[1]
                return re.findall(r'"([^"]*)"', values)

            positions = [tuple(map(int, v.split())) for v in array('data', 'vector3_array')]
            self.assertEqual(len(set(positions)), 8)
            bound = tuple(tuple(fn(axis) for axis in zip(*positions)) for fn in (min, max))
            bounds.add(bound)
            dest, twin, next_edge, face, starts = (
                list(map(int, array(key, 'int_array'))) for key in (
                    'edgeVertexIndices', 'edgeOppositeIndices', 'edgeNextIndices',
                    'edgeFaceIndices', 'faceEdgeIndices'))
            self.assertEqual(len(starts), 6)
            self.assertEqual(len(dest), 24)
            visited = set()
            normal_stream = re.search(
                r'"semanticName" "string" "normal".*?"data" "vector3_array" \[([^\]]*)\]', mesh, re.S)
            assert normal_stream is not None
            normals = [tuple(map(int, v.split())) for v in re.findall(r'"([^"]+)"', normal_stream[1])]
            for i, start in enumerate(starts):
                edge = start
                a, b, c = (positions[dest[e]] for e in (start, next_edge[start], next_edge[next_edge[start]]))
                u = tuple(y - x for x, y in zip(a, b))
                v = tuple(y - x for x, y in zip(a, c))
                cross = tuple(u[(j + 1) % 3] * v[(j + 2) % 3] - u[(j + 2) % 3] * v[(j + 1) % 3]
                              for j in range(3))
                self.assertGreater(sum(n * d for n, d in zip(normals[start], cross)), 0,
                                   f'Face {i} of {bound} winds opposite its outward normal')
                for _ in range(4):
                    self.assertNotIn(edge, visited)
                    visited.add(edge)
                    self.assertEqual(face[edge], i)
                    self.assertEqual(twin[twin[edge]], edge)
                    self.assertNotEqual(face[twin[edge]], i)
                    self.assertEqual(dest[edge], dest[twin[next_edge[edge]]])
                    edge = next_edge[edge]
                self.assertEqual(edge, start)

        regions = [a['bounds'] for a in SPEC['arenas']] + [[-960, 3580, 960, 5020]]
        expected = set()
        for x, y, X, Y in regions:
            expected.update((((x, y, 64), (X, Y, 96)),
                             ((x-64, y-64, 64), (x, Y+64, 352)),
                             ((X, y-64, 64), (X+64, Y+64, 352)),
                             ((x, y-64, 64), (X, y, 160)),
                             ((x, Y, 64), (X, Y+64, 352))))
        self.assertTrue(expected <= bounds, f'Missing structural bounds: {expected-bounds}')
        for i, (x, y, X, Y) in enumerate(regions):
            for ox, oy, oX, oY in regions[i+1:]:
                self.assertTrue(X+128 < ox or oX+128 < x or Y+128 < oy or oY+128 < y)
