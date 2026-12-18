import itertools
import json
from pathlib import Path
import sys
import uuid


SPEC = Path(__file__).with_name('arena.json')
HEADER = '<!-- dmx encoding keyvalues2 1 format vmap 29 -->'
WALKABLE = 'materials/dev/reflectivity_50.vmat'
WALL = 'materials/dev/dev_measuregeneric01b.vmat'
STONE = 'materials/models/props_stone/colosseum_wall/wall_stones001.vmat'
STONE_TILE = 'materials/models/props_stone/colosseum_wall/wall_bricks001.vmat'
DECK = 'materials/stone/stone_tile005simple.vmat'
TRIM = 'materials/stone/tile_stone_000_50.vmat'
IVORY = (255, 242, 219, 255)
BRASS = (223, 173, 101, 255)
LAPIS = (110, 165, 217, 255)
OUTER_RIM_HEIGHT = 720
TEMPLE = 'maps/jungle_assets/temple'
GARDEN = 'models/props_garden'
STRUCTURES = 'models/props_structures'

COLUMN = 'models/props_stone/column/colosseum_column001.vmdl'
SURROUND = (-9100, -7300, 9100, 7900)


def quote(value):
    if isinstance(value, tuple):
        value = ' '.join(map(str, value))
    return json.dumps(str(value))


def render(element, indent=0, key=None):
    name, identity, fields = element
    prefix = '\t' * indent
    label = quote(name) if key is None else f'{quote(key)} {quote(name)}'
    yield prefix + label
    yield prefix + '{'
    child = prefix + '\t'
    yield f'{child}"id" "elementid" "{uuid.UUID(int=identity)}"'
    for key, kind, value in fields:
        if kind == 'element':
            yield from render(value, indent + 1, key)
        elif kind == 'element_array':
            yield f'{child}{quote(key)} "element_array"'
            yield child + '['
            for i, item in enumerate(value):
                lines = list(render(item, indent + 2))
                if i < len(value) - 1:
                    lines[-1] += ','
                yield from lines
            yield child + ']'
        elif kind.endswith('_array'):
            items = ', '.join(map(quote, value))
            yield f'{child}{quote(key)} {quote(kind)} [{items}]'
        else:
            yield f'{child}{quote(key)} {quote(kind)} {quote(value)}'
    yield prefix + '}'


class Map:
    def __init__(self):
        self.ids = itertools.count(1)
        self.node_ids = itertools.count(1)

    def element(self, name, *fields):
        return name, next(self.ids), fields

    def node(self, name, fields, origin=(0, 0, 0), angles=(0, 0, 0), children=()):
        return self.element(name,
                            ('origin', 'vector3', tuple(origin)), ('angles', 'qangle', angles),
                            ('scales', 'vector3', (1, 1, 1)), ('nodeID', 'int', next(self.node_ids)),
                            ('children', 'element_array', children), *fields)

    def entity(self, classname, origin=(0, 0, 0), angles=(0, 0, 0), children=(), **properties):
        kind = 'CMapWorld' if classname == 'worldspawn' else 'CMapEntity'
        props = self.element('EditGameClassProps', ('classname', 'string', classname),
                             *((k, 'string', v) for k, v in properties.items()))
        fields = [('entity_properties', 'element', props), ('connectionsData', 'element_array', ())]
        if kind == 'CMapWorld':
            fields.append(('mapUsageType', 'string', 'standard'))
        return self.node(kind, fields, origin, angles, children)

    def stream_set(self, size, *streams):
        data = [self.element('CDmePolygonMeshDataStream', ('name', 'string', name + ':0'),
                             ('standardAttributeName', 'string', name), ('semanticName', 'string', name),
                             ('semanticIndex', 'int', 0), ('vertexBufferLocation', 'int', 0),
                             ('dataStateFlags', 'int', flags), ('data', kind + '_array', values))
                for name, kind, flags, values in streams]
        return self.element('CDmePolygonMeshDataArray', ('size', 'int', size),
                            ('streams', 'element_array', data))

    def box(self, lo, hi, walkable=False, material=WALL, physics='default', origin=(0, 0, 0), yaw=0, tint=(255, 255, 255, 255)):
        x, y, z = lo
        X, Y, Z = hi
        vertices = [(x,y,z), (X,y,z), (X,Y,z), (x,Y,z), (x,y,Z), (X,y,Z), (X,Y,Z), (x,Y,Z)]
        faces = [(0,3,2,1), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]
        normals = [(0,0,-1), (0,0,1), (0,-1,0), (1,0,0), (0,1,0), (-1,0,0)]
        u_axes = [(1,0,0)] * 3 + [(0,1,0), (-1,0,0), (0,-1,0)]
        v_axes = [(0,1,0), (0,-1,0)] + [(0,0,-1)] * 4
        edge_ids = {}
        for face in faces:
            for a, b in zip(face, face[1:] + face[:1]):
                if (a, b) not in edge_ids:
                    idx = len(edge_ids)
                    edge_ids[a, b], edge_ids[b, a] = idx, idx + 1

        vertex_edges = [-1] * 8
        face_edges = []
        dest, following, edge_face = ([-1] * 24 for _ in range(3))
        for fi, face in enumerate(faces):
            cycle = [edge_ids[a, b] for a, b in zip(face, face[1:] + face[:1])]
            face_edges.append(cycle[0])
            for i, edge in enumerate(cycle):
                a, b = face[i], face[(i+1) % 4]
                vertex_edges[a] = edge
                dest[edge] = b
                following[edge] = cycle[(i+1) % 4]
                edge_face[edge] = fi

        uv = [tuple(sum(p * a for p, a in zip(vertices[b], axis[fi])) / 128
                    for axis in (u_axes, v_axes)) for b, fi in zip(dest, edge_face)]
        mesh = self.element('CDmePolygonMesh', ('name', 'string', 'meshData'),
                            ('vertexEdgeIndices', 'int_array', vertex_edges), ('vertexDataIndices', 'int_array', range(8)),
                            ('edgeVertexIndices', 'int_array', dest), ('edgeOppositeIndices', 'int_array', (i ^ 1 for i in range(24))),
                            ('edgeNextIndices', 'int_array', following), ('edgeFaceIndices', 'int_array', edge_face),
                            ('edgeDataIndices', 'int_array', (i // 2 for i in range(24))),
                            ('edgeVertexDataIndices', 'int_array', range(24)), ('faceEdgeIndices', 'int_array', face_edges),
                            ('faceDataIndices', 'int_array', range(6)),
                            ('materials', 'string_array', (material, WALKABLE) if walkable else (material,)),
                            ('vertexData', 'element', self.stream_set(8, ('position', 'vector3', 3, vertices))),
                            ('edgeData', 'element', self.stream_set(12, ('flags', 'int', 3, [0] * 12))),
                            ('faceVertexData', 'element', self.stream_set(24,
                                ('texcoord', 'vector2', 1, uv),
                                ('normal', 'vector3', 1, [normals[fi] for fi in edge_face]),
                                ('tangent', 'vector4', 1, [(*u_axes[fi], -1) for fi in edge_face]))),
                            ('faceData', 'element', self.stream_set(6,
                                ('materialindex', 'int', 8, (0, int(walkable), 0, 0, 0, 0)),
                                ('flags', 'int', 3, [0] * 6), ('lightmapScaleBias', 'int', 1, [0] * 6),
                                ('textureScale', 'vector2', 0, [(1, 1)] * 6),
                                ('textureAxisU', 'vector4', 0, [(*u, 0) for u in u_axes]),
                                ('textureAxisV', 'vector4', 0, [(*v, 0) for v in v_axes]))),
                            ('subdivisionData', 'element', self.element('CDmePolygonMeshSubdivisionData',
                                ('subdivisionLevels', 'int_array', [0] * 8), ('streams', 'element_array', ()))))
        return self.node('CMapMesh', [('meshData', 'element', mesh), ('physicsType', 'string', physics),
                                     ('bakelighting', 'bool', 1), ('renderAmt', 'int', 255),
                                     ('tintColor', 'color', tint)], origin, (0, yaw, 0))

    def platform(self, bounds):
        x, y, X, Y = bounds
        return [self.box((x,y,64), (X,Y,96), walkable=True),
                self.box((x-64,y-64,64), (x,Y+64,352), material=STONE), self.box((X,y-64,64), (X+64,Y+64,352), material=STONE),
                self.box((x,y-64,64), (X,y,160), material=STONE), self.box((x,Y,64), (X,Y+64,352), material=STONE)]

    def colosseum(self, bounds):
        x, y, X, Y = bounds
        cx, cy = (x+X)//2, (y+Y)//2

        def prop(model, position, yaw=0):
            return self.entity('prop_dynamic', position, (0, yaw, 0), model=model, solid=0)

        detail = [self.box((x,y,96), (X,Y,98), material=DECK, physics='none', tint=IVORY)]
        bands = ((x+50,y+50,X-50,y+86), (x+50,Y-86,X-50,Y-50),
                 (x+50,y+86,x+86,Y-86), (X-86,y+86,X-50,Y-86))
        for a,b,c,d in bands:
            detail.append(self.box((a,b,98),(c,d,100), material=TRIM, physics='none', tint=LAPIS))
        for px in (x+145,X-145):
            detail.append(prop(f'{GARDEN}/good_trim001.vmdl',(px,Y+64,353)))
            detail.append(prop(f'{STRUCTURES}/urn002.vmdl',(px,Y+125,248)))
        detail.append(prop(f'{TEMPLE}/temple_entrance_01.vmdl',(cx,Y+330,64)))
        for n in range(3):
            detail.append(self.box((x-125+n*25,Y+64+n*85,64),
                                   (X+125-n*25,Y+149+n*85,247+n*65), material=DECK, tint=IVORY))
        for px in (x+175,cx-290,cx+290,X-175):
            detail.append(prop(COLUMN,(px,Y+105,249)))
        for px in (x-38,X+38):
            detail.append(prop('models/props_stone/column/colosseum_column003.vmdl',(px,y-38,160)))
        for px in (cx-465,cx+465):
            detail.append(prop('models/props/creep_banners/creep_banner_dire.vmdl',(px,Y+31,352),180))
        for px in (cx-650,cx+650):
            detail.append(prop('models/props_structures/classical_statue001.vmdl',(px,Y+240,380),-90))
        for px in (cx-775,cx+775):
            detail.append(prop('models/props_structures/bad_column_torch.vmdl',(px,Y-14,96),-90))
            detail.append(self.entity('info_particle_system',(px,Y-14,264),
                                      effect_name='particles/world_environmental_fx/fire_torch.vpcf',start_active=1))
        detail.append(self.box((cx-127,Y+90,96), (cx+127,Y+285,413), material=TRIM, tint=BRASS))
        detail.append(prop('models/props_structures/crystal001.vmdl',(cx,Y+178,428)))
        return detail

    def surroundings(self):
        x, y, X, Y = SURROUND
        stone = [self.box((x,y,64), (X,Y,92), material=STONE_TILE)]
        hole = (-6500, -3700, 6500, 5600)
        width = 800
        for step in range(3):
            left, bottom = hole[0]-step*width, hole[1]-step*width
            right, top_edge = hole[2]+step*width, hole[3]+step*width
            peek = 438+step*150
            outer = (left-width, bottom-width, right+width, top_edge+width)
            stone.extend((self.box((max(x,left), max(y,top_edge), 64), (min(X,right), min(Y,top_edge+width), peek), material=STONE),
                          self.box((max(x,left), max(y,bottom-width), 64), (min(X,right), min(Y,bottom), peek), material=STONE),
                          self.box((max(x,left-width), max(y,bottom), 64), (max(x,left), min(Y,top_edge), peek), material=STONE),
                          self.box((min(X,right), max(y,bottom), 64), (min(X,right+width), min(Y,top_edge), peek), material=STONE)))
            for px in range(max(x,outer[0])+700, min(X,outer[2]), 1900):
                stone.append(self.entity('prop_dynamic', (px, max(y,outer[3])-420, peek+256), (0, 180, 0),
                                         model=COLUMN, solid=0))
        for side in (-1,1):
            for py in (-5050,-1150,2650,6460):
                stone.append(self.entity('prop_dynamic',(side*6850,py,94),model='models/props_tree/olive/tree_oldolive.vmdl',solid=0))
                stone.append(self.entity('prop_dynamic',(side*6730,py+190,94),model=f'{GARDEN}/hedges_garden001.vmdl',solid=0))
            stone.append(self.entity('prop_dynamic',(side*1520,4400,94),model=f'{STRUCTURES}/classical_fountain001_ivy.vmdl',solid=0))
            stone.append(self.entity('prop_dynamic',(side*1820,4860,94),model='models/props_nature/flowers001.vmdl',solid=0))
        rim = 2000
        stone.extend((self.box((x,y,64), (X,y+rim,OUTER_RIM_HEIGHT), material=DECK, tint=IVORY),
                      self.box((x,Y-rim,64), (X,Y,OUTER_RIM_HEIGHT), material=DECK, tint=IVORY),
                      self.box((x,y,64), (x+rim,Y,OUTER_RIM_HEIGHT), material=DECK, tint=IVORY),
                      self.box((X-rim,y,64), (X,Y,OUTER_RIM_HEIGHT), material=DECK, tint=IVORY)))
        return stone


def generate(spec):
    doc = Map()
    lx, ly, lz = spec['lobby']['origin']
    lobby_bounds = (lx - 960, ly - 720, lx + 960, ly + 720)
    regions = [a['bounds'] for a in spec['arenas']] + [lobby_bounds]
    markers = [spec['lobby']] + [a[side] for a in spec['arenas'] for side in ('a', 'b')]
    children = [mesh for bounds in regions for mesh in doc.platform(bounds)]
    children.extend(node for bounds in regions for node in doc.colosseum(bounds))
    children.extend(doc.surroundings())
    children.extend(doc.entity('info_target', **marker) for marker in markers)
    children.append(doc.entity('ent_dota_game_events'))
    slots = [(-576, -320), (-192, -320), (192, -320), (576, -320),
             (-576, 320), (-192, 320), (192, 320), (576, 320)]
    for team, (dx, dy) in zip((2, 3, 6, 7, 8, 9, 10, 11), slots, strict=True):
        children.append(doc.entity('info_player_start_dota', (lx + dx, ly + dy, lz),
                                   (0, 90 if dy < 0 else 270, 0), teamnumber=team, team_slot=0, Disabled=0))
    children.append(doc.entity('env_global_light', (lx, ly, 768), (45, 20, 180),
                               color='255 246 230', lightscale=1.36, ambientcolor1='182 195 221',
                               ambientscale1=1.62, enableshadows=1))
    root = doc.element('CMapRootElement', ('isprefab', 'bool', 0),
                       ('editorversion', 'int', 400), ('editorbuild', 'int', 8600),
                       ('world', 'element', doc.entity('worldspawn', children=children)),
                       ('visbility', 'element', doc.node('CVisibilityMgr', [
                           ('nodes', 'element_array', ()), ('hiddenFlags', 'int_array', ())])),
                       ('rootSelectionSet', 'element', doc.element('CMapSelectionSet',
                           ('children', 'element_array', ()), ('setType', 'int', 0),
                           ('selectionSetName', 'string', ''))),
                       ('mapVariables', 'element', doc.element('CMapVariableSet',
                           ('variableNames', 'string_array', ()), ('variableValues', 'string_array', ()))),
                       ('m_ReferencedMeshSnapshots', 'element_array', ()))
    return '\n'.join((HEADER, *render(root), ''))


if __name__ == '__main__':
    sys.stdout.buffer.write(generate(json.loads(SPEC.read_text())).encode('ascii'))
