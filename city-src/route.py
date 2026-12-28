"""Builds the whole model, York Road (E7) to Mile End Park, as 256 metre tiles in ../city/tiles. See README.md.
Every position is a whole number of 1/32 metre blocks. Usage: python3 route.py [tile tile ...]   e.g. python3 route.py 7_8"""
import collections, gzip, json, math, os, struct, sys, zlib
from multiprocessing import Pool
import cv2, mapbox_earcut, numpy as np, pyarrow.parquet as pq, shapely, shapely.ops
from pyproj import Transformer
from scipy import ndimage as nd
from shapely import STRtree
from shapely.geometry import LineString, Point, box
import landmarks
from ground import heights as open_heights, CACHE

U, T, PX = 32, 256, 8                                    # blocks a metre, metres a tile, ground pixels a metre
X0, Y1 = 535552, 185344                                  # north west corner (British National Grid)
ROUTE = LineString([(540058, 184730), (539760, 184715), (539260, 184500), (539000, 184440), (538790, 184200), (538400, 183670), (538100, 183280),
                    (537900, 183070), (537600, 182900), (536900, 182690), (536440, 182500)])
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'city', 'tiles')
to_m, to_deg = Transformer.from_crs(4326, 27700, always_xy=True), Transformer.from_crs(27700, 4326, always_xy=True)
here = lambda g: shapely.transform(g, lambda c: np.c_[c[:, 0] - X0, Y1 - c[:, 1]])     # x east, z south
AREA = here(ROUTE.buffer(850))

# ---------------------------------------------------------------- map data
def load(theme, area):
    out = []
    for r in pq.read_table(f'{CACHE}/{theme}.parquet').to_pylist():
        g = shapely.from_wkb(r['geometry'])
        g = shapely.transform(g, lambda c: np.c_[(lambda e, n: (e - X0, Y1 - n))(*to_m.transform(c[:, 0], c[:, 1]))])
        if not g.intersects(area): continue
        r['g'] = g if g.is_valid else g.buffer(0); r['geometry'] = r['bbox'] = None
        r['tags'] = dict(r.get('source_tags') or []); r['name'] = (r.get('names') or {}).get('primary') or ''; out.append(r)
    return out

class Ground:
    """Bare ground and, where the 1 metre scan is there, what stands on it."""
    def __init__(s):
        s.x0, s.z0, s.w, s.d = -700, -700, 6900, 5200
        dsm, dtm = f'{CACHE}/dsm.tif', f'{CACHE}/dtm.tif'
        s.above = None
        zz, xx = np.mgrid[0:s.d:1, 0:s.w:1]
        cache = f'{CACHE}/ground2.npy'
        if os.path.exists(cache): s.h = np.load(cache)
        else:
            lon, lat = to_deg.transform(xx + s.x0 + X0 + .0, Y1 - (zz + s.z0) + .0)
            s.h = nd.gaussian_filter(open_heights(lon, lat), 1).astype(np.float32); np.save(cache, s.h)
        if all(os.path.exists(p) and open(p, 'rb').read(2) in (b'II', b'MM') for p in (dsm, dtm)):
            import tifffile
            a, b = tifffile.imread(dsm).astype(np.float32), tifffile.imread(dtm).astype(np.float32)
            s.above = np.where((a > -50) & (b > -50), a - b, 0); s.ax, s.az = 535700 - X0, Y1 - 185300
    def at(s, x, z):
        x = np.clip(np.asarray(x, float) - s.x0, 0, s.w - 1.01); z = np.clip(np.asarray(z, float) - s.z0, 0, s.d - 1.01)
        i, j = x.astype(int), z.astype(int); a, b = x - i, z - j
        return (s.h[j, i] * (1 - a) + s.h[j, i + 1] * a) * (1 - b) + (s.h[j + 1, i] * (1 - a) + s.h[j + 1, i + 1] * a) * b

# ---------------------------------------------------------------- what the ground is made of, in the order city/app/ground.js colours it
G = {n: i for i, n in enumerate('''paving asphalt path grass garden water concrete ballast rail sleeper white yellow red cycle
redroad tactile kerb site pitch track woods yard hole setts sand parking steps buff island flowers'''.split())}
# ---------------------------------------------------------------- how a surface is drawn, in the order city/app/shaders.js handles it
M = {n: i for i, n in enumerate('''plain brick house front flats render glass strip metal shop shopflats stone tile slate flat green
metalroof railing wood mesh hoarding hedge road track paved concrete crash sign glassroof blank panel cycledeck palisade'''.split())}
PAL = dict(stock='#b99c6c', stock2='#a88a5c', red='#9c5140', red2='#8a4537', brown='#7a5a47', dark='#5a4a42', white='#e4e0d6', cream='#d9ccae', grey='#8b9199', pale='#b9bcbf',
           black='#33363c', blue='#5d7f98', green='#6f8a72', teal='#4f8a86', copper='#a8714c', yellow='#d2ac4a', concrete='#a5a39d', tile='#94513c', tile2='#7d4a3a', slate='#5b636e', slate2='#6b6f77',
           flat='#90918f', flat2='#a7a7a4', greenroof='#7d8b55', metalr='#a9b2b9', iron='#23262b', steel='#8f979e', wood='#8d6b4a', wood2='#a5835c', hedge='#4a6e34', hoard='#3f6f9c', navy='#243a5e', orange='#c8683a', pink='#c98f86', lime='#9dbf4a', ygreen='#c9c23c')
COL = {n: i for i, n in enumerate(PAL)}

class Mesh:
    def __init__(s): s.v = []; s.i = []; s.n = 0
    def add(s, pts, uv, idx, normal, mat, col, size=(0, 0), seed=0):
        n = [int(round(max(-1, min(1, c)) * 127)) for c in normal]
        for (x, y, z), (u, v) in zip(pts, uv):
            s.v.append((round(x * U), round(y * U), round(z * U), M[mat], COL[col], min(max(round(u * U), 0), 65535), min(max(round(v * U), 0), 65535),
                        min(round(size[0] * U), 65535), min(round(size[1] * U), 65535), *n, seed & 255))
        s.i += [s.n + k for k in idx]; s.n += len(pts)
    def quad(s, a, b, c, d, mat, col, seed=0, uv=None, size=None):
        """a b along the bottom, c d above them (c over a)."""
        a, b, c, d = map(np.asarray, (a, b, c, d)); l = float(np.linalg.norm(b - a)); h = float(max(np.linalg.norm(c - a), np.linalg.norm(d - b)))
        n = np.cross(b - a, c - a); k = np.linalg.norm(n)
        if k < 1e-6: n = np.cross(b - a, d - a); k = np.linalg.norm(n)
        if k < 1e-6: return
        s.add([a, b, c, d], uv or [(0, 0), (l, 0), (0, c[1] - a[1]), (l, d[1] - b[1])], (0, 1, 3, 0, 3, 2), n / k, mat, col, size or (l, h), seed)
    def bytes(s):
        dt = np.dtype([('p', '<i2', 3), ('m', 'u1', 2), ('uv', '<u2', 2), ('s', '<u2', 2), ('n', 'i1', 3), ('q', 'u1')])
        a = np.zeros(s.n, dt)
        if s.n:
            r = np.array(s.v, np.int64); a['p'] = np.clip(r[:, :3], -32768, 32767); a['m'] = r[:, 3:5]; a['uv'] = r[:, 5:7]; a['s'] = r[:, 7:9]; a['n'] = r[:, 9:12]; a['q'] = r[:, 12]
        return a.tobytes(), np.array(s.i, np.uint32).tobytes()

def polys(g):
    if g.is_empty: return []
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > .05]
def lines(g): return [p for p in getattr(g, 'geoms', [g]) if p.geom_type in ('LineString', 'LinearRing') and p.length > .1]
def triangles(p):
    rings = [np.array(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
    v = np.concatenate(rings); return v, mapbox_earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype(np.uint32))

# ---------------------------------------------------------------- roads
WIDTH = dict(trunk=7.3, primary=7, secondary=8, tertiary=7.5, residential=7, unclassified=6.5, living_street=5, service=3.6, track=3, pedestrian=5, footway=2, path=1.8, cycleway=2.6, steps=2.2, unknown=3.6)
CARS = {'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service', 'unknown'}
BIG = {'trunk', 'primary', 'secondary', 'tertiary'}
A12 = 'Blackwall Tunnel Northern Approach'
def cut(r):
    g = r['g']
    if g.geom_type != 'LineString': return []
    lv, fl = r['level_rules'] or [], r['road_flags'] or r['rail_flags'] or []
    at = {0., 1.}
    for q in lv + fl: at |= set(q['between'] or ())
    at = sorted(at); out = []
    for a, b in zip(at, at[1:]):
        m = (a + b) / 2; on = lambda q: not q['between'] or q['between'][0] <= m <= q['between'][1]
        s = shapely.ops.substring(g, a, b, normalized=True)
        if s.length > .4: out.append((s, next((q['value'] for q in lv if on(q)), 0), {v for q in fl if on(q) for v in q['values'] or ()}))
    return out
class Way: pass
def oneway(r): return any((a.get('when') or {}).get('heading') == 'backward' and not (a['when'].get('mode')) and a['access_type'] == 'denied' for a in r['access_restrictions'] or [])
def split_roads(roads):
    top, deck, under = [], [], []
    for r in roads:
        k = r['class'] or 'unknown'; rail = r['subtype'] == 'rail'
        if rail and k == 'unknown' or r['subtype'] == 'water': continue
        if not rail and k not in WIDTH: k = 'service'
        for g, level, fl in cut(r):
            w = Way(); w.g, w.rail, w.k, w.name, w.one, w.level = g, rail, k, r['name'], oneway(r), level
            w.w = 3.4 if rail else WIDTH[k]
            if k == 'primary' and not w.one: w.w = 10.5
            if k == 'trunk' and w.name == A12: w.w = 10.6
            if w.name == 'Bow Flyover': w.w = 7.6
            w.ref = next((q.get('ref') for q in r['routes'] or [] if (q.get('ref') or '').startswith('A')), '')
            if w.name == 'Bow Flyover' or 'is_bridge' in fl: deck.append(w)
            elif 'is_tunnel' in fl:
                if not rail: under.append(w)
            elif rail and level < 0 or 'is_abandoned' in fl: continue
            elif not rail and level < 0 and k in ('footway', 'steps', 'pedestrian'): continue     # subways
            else: top.append(w)
    return top, deck, under

# ---------------------------------------------------------------- buildings
KNOWN = {   # metres, estimated by hand, where the map gives no height
    'Stratford Centre': 11, 'Morgan House': 38, 'Dennison Point': 64, 'London Aquatics Centre': 27, 'ABBA Arena': 25, 'Bow Bus Garage': 10, 'Tesco': 9, 'Main Shed': 13,
    'Kesslers International': 10, 'Stratford Centre Car Park': 16, "Queens' Building": 17, 'Stratford Bus Station': 9, 'Market Village': 8, 'Unite Students - Angel Lane': 60, 'Takara Belmont': 9,
}
def height(b, ground):
    f, h, g, k = b['num_floors'], b['height'], b['g'], b.get('class')
    if b['name'] in KNOWN: return KNOWN[b['name']], 'known'
    each = 3.7 if k in ('office', 'commercial', 'university', 'hospital', 'government') else 3.9 if k in ('train_station', 'supermarket', 'industrial') else 3.05
    guess = f * each + .6 if f else 0
    if ground.above is not None:                          # the roof as the laser saw it, unless the map says something taller was built since
        x1, z1, x2, z2 = g.bounds; i1, j1, i2, j2 = (int(v) for v in (x1 - ground.ax, z1 - ground.az, x2 - ground.ax + 1, z2 - ground.az + 1))
        if i1 >= 0 and j1 >= 0 and j2 < ground.above.shape[0] and i2 < ground.above.shape[1]:
            zz, xx = np.mgrid[j1:j2, i1:i2]; inside = shapely.contains_xy(g.buffer(-.6), xx + ground.ax + .5, zz + ground.az + .5)
            if inside.sum() >= 4:
                q = float(np.percentile(ground.above[j1:j2, i1:i2][inside], 80))
                if q > 2.2 and not (guess and guess > q * 1.45 + 4): return q, 'scan'
    if f: return guess, 'storeys'
    if h and h > 2: return h, 'height'
    if k in ('garages', 'garage', 'shed', 'service', 'hut', 'kiosk'): return 2.7, 'guess'
    if k in ('house', 'terrace', 'detached', 'semidetached_house'): return 6.7, 'guess'
    if k in ('church', 'mosque', 'temple'): return 10, 'guess'
    if k in ('roof', 'canopy'): return 4, 'guess'
    a = g.area
    return (12.8 if k in ('apartments', 'residential') else 9 if k in ('school', 'university', 'retail', 'industrial') else 8 if a > 400 else 6.2 if a > 60 else 3), 'guess'
def buildings(area, ground):
    whole, parts = load('building', area), load('building_part', area)
    by = collections.defaultdict(list)
    for p in parts: by[p['building_id']].append(p)
    out = []
    for b in whole:
        ps = by.pop(b['id'], [])
        if b.get('is_underground'): continue
        g = b['g']
        for p in ps:
            for k in ('class', 'facade_color', 'facade_material', 'roof_shape', 'roof_color', 'name'):
                if not p.get(k): p[k] = b.get(k)
            if not p['num_floors'] and not p['height']: p['num_floors'], p['height'] = b['num_floors'], b['height']
            p['part'] = True; out.append(p)
        if ps:                                            # keep whatever the parts leave uncovered
            g = g.difference(shapely.union_all([p['g'] for p in ps]).buffer(.05))
            lows = [p['num_floors'] for p in ps if p['num_floors']]
            if g.area < 8: continue
            if b['num_floors'] and lows and b['num_floors'] >= max(lows) and b['num_floors'] > 8: b['num_floors'] = min(lows)     # the tower is one of the parts
        for q in polys(g): c = dict(b); c['g'] = q; out.append(c)
    keep = []
    for b in out:
        for q in polys(b['g']):
            c = dict(b); c['g'] = shapely.geometry.polygon.orient(q.simplify(.06), 1); c['h'], c['src'] = height(c, ground)
            c['low'] = b.get('min_height') or (b.get('min_floor') or 0) * 3.05
            if c['low'] >= c['h']: c['low'] = 0
            c['ground'] = float(np.min(ground.at(*np.array(c['g'].exterior.coords).T))); keep.append(c)
    return keep

def look(b, group, near_shop, main):
    """Colours and window style: what the map says, otherwise a steady guess for the whole terrace or block."""
    s = zlib.crc32(str(group).encode()); k = b.get('class'); h = b['h']; f = (b['facade_material'] or '').lower(); c = (b['facade_color'] or '').lstrip('#')
    house = k in ('house', 'terrace', 'detached', 'semidetached_house') or (k in (None, 'residential') and b['g'].area < 110 and h < 10)
    col = None
    if len(c) == 6:
        q = [int(c[i:i + 2], 16) for i in (0, 2, 4)]
        col = min(('stock', 'red', 'brown', 'dark', 'white', 'cream', 'grey', 'pale', 'black', 'blue', 'green', 'teal', 'copper', 'yellow', 'orange', 'pink'), key=lambda n: sum((a - int(PAL[n][i:i + 2], 16)) ** 2 for a, i in zip(q, (1, 3, 5))))
    pick = lambda *o: o[s % len(o)]
    if k in ('church', 'chapel', 'cathedral'): return col or 'cream', 'stone', house
    if k in ('industrial', 'warehouse', 'hangar', 'train_station') or b['name'] in ('Main Shed', 'Kesslers International', 'Bow Bus Garage'): return col or pick('pale', 'grey', 'steel', 'blue'), 'metal', house
    if b['name'] in ('London Aquatics Centre',): return 'pale', 'glass', house
    if k in ('garage', 'garages', 'shed', 'service', 'roof', 'canopy', 'hut'): return col or pick('stock', 'brown', 'pale'), 'blank' if k in ('roof', 'canopy') else 'brick', house
    if house: return col or pick('stock', 'stock', 'stock2', 'red', 'brown', 'stock2'), 'shop' if near_shop else 'house', house
    if near_shop and h < 17: return col or pick('stock', 'red', 'brown', 'stock2', 'white', 'cream'), 'shop', house
    if k in ('office', 'commercial', 'government', 'university', 'college', 'hospital'):
        return col or pick('white', 'grey', 'pale', 'blue', 'brown', 'stock'), pick('strip', 'glass', 'strip', 'flats') if h > 9 else pick('strip', 'flats'), house
    if k in ('school', 'kindergarten', 'civic', 'public', 'library'): return col or pick('stock', 'red', 'brown'), 'flats', house
    if h > 45: return col or pick('white', 'pale', 'grey', 'blue', 'cream', 'copper'), pick('panel', 'panel', 'glass'), house
    if k in ('apartments', 'residential', 'dormitory', None):
        if near_shop: return col or pick('white', 'stock', 'brown', 'grey'), 'shopflats', house
        return col or ('brown' if 'brick' in f and s % 2 else pick('stock', 'red', 'brown', 'stock2', 'red2', 'white', 'pale', 'stock')), 'flats', house
    return col or pick('stock', 'red', 'pale', 'white'), 'flats', house
def ridge(b, party):
    """Which way the ridge runs: across the shared walls of a terrace, else along the longer side."""
    if party:
        a = max(party, key=lambda q: q[0]); return a[1]
    c = np.array(b['g'].minimum_rotated_rectangle.exterior.coords); e = [c[1] - c[0], c[2] - c[1]]
    d = max(e, key=lambda q: np.hypot(*q)); return d / max(np.hypot(*d), 1e-6)

SHAPES = {'ArcelorMittal Orbit': landmarks.orbit, 'London Aquatics Centre': landmarks.aquatics}
def shape_of(b): return SHAPES.get(b['name']) or (landmarks.stadium if b.get('class') == 'stadium' and b['g'].area > 40000 else None)
def build_house(m, b, W, tx, tz, inst):
    if shape_of(b): return shape_of(b)(m, b['g'], b['ground'], np.array([tx, tz]))
    g, h, y0 = b['g'], b['h'], b['ground']; seed = zlib.crc32(b['id'].encode())
    near = [W.b[i] for i in W.btree.query(g.buffer(.4)) if W.b[i] is not b]
    main = W.near_road(g.centroid)
    col, style, house = look(b, W.group[b['key']], b.get('shops'), main)
    rings = [np.array(r.coords) for r in (g.exterior, *g.interiors)]
    walls, party = [], []
    for ring in rings:
        for p, q in zip(ring, ring[1:]):
            d = q - p; l = np.hypot(*d)
            if l < .05: continue
            n = np.array([d[1], -d[0]]) / l                # outwards, for rings that run anticlockwise (z points south)
            hid = 0
            if near:
                spots = shapely.points([p + d * t + n * .35 for t in (.15, .5, .85)])
                for o in near:
                    if o['h'] + o['ground'] > y0 + 2 and shapely.contains(o['g'], spots).sum() >= 2: hid = max(hid, o['h'] + o['ground'] - y0)
            walls.append((p, q, l, n, hid))
            if hid and l > 3: party.append((l, n))
    shape = (b['roof_shape'] or '').lower()
    pitched = (house and g.area < 260 and shape not in ('flat',)) or shape in ('gabled', 'hipped', 'pitched', 'gambrel', 'half-hipped') and g.area < 1500 or style == 'stone'
    if b.get('part') and not shape: pitched = pitched and b['h'] < 9
    along = ridge(b, party) if pitched else None
    if pitched:
        c = np.array(g.centroid.coords[0]); side = np.array([-along[1], along[0]])
        e = (np.array(g.exterior.coords) - c) @ side; mid = (e.max() + e.min()) / 2; half = max((e.max() - e.min()) / 2, .5)
        rise = min(half * (1.1 if style == 'stone' else .75), 9 if style == 'stone' else 3.4)
        eave = h - rise * (.5 if b['src'] == 'scan' else 0) if house else h
        eave = max(eave, 2.2)
        top = lambda p: eave + rise * max(0, 1 - abs((np.asarray(p) - c) @ side - mid) / half)
    else: eave = h; top = lambda p: h
    y = lambda v: y0 + v
    B = lambda p, v: (p[0] - tx, y(v), p[1] - tz)
    low = b['low']; para = 0 if pitched or h < 3.5 else .5
    street = b.get('street')
    for p, q, l, n, hid in walls:
        if hid >= h - .3 and not pitched: continue
        kind = style; colour = col
        if hid > 2 or l < 1.2: kind = {'metal': 'metal', 'stone': 'stone', 'glass': 'glass'}.get(style, 'blank' if style in ('panel', 'render') or col in ('white', 'pale', 'grey', 'blue', 'cream', 'copper') else 'brick')
        front = street is not None and n @ street > .75
        if style == 'house' and front and kind == 'house': kind = 'front'
        if style in ('shop', 'shopflats') and not front and kind == style: kind = 'house' if style == 'shop' else 'flats'
        a = low if low else -min(3, y0 - min(W.gh(*p), W.gh(*q)) + .3 if min(W.gh(*p), W.gh(*q)) < y0 else .3)
        # windows are counted from the building's own floor, so v starts at the ground line
        cuts = [p]
        if pitched:
            sp, sq = (p - c) @ side - mid, (q - c) @ side - mid
            if sp * sq < 0: cuts.append(p + (q - p) * (sp / (sp - sq)))
        cuts.append(q)
        s0 = 0
        body = eave if pitched else h + para
        P, Q = B(p, a), B(q, a)
        m.add([P, Q, B(p, body), B(q, body)], [(0, max(a, 0)), (l, max(a, 0)), (0, body), (l, body)], (0, 1, 3, 0, 3, 2), (n[0], 0, n[1]), kind, colour, (l, h), seed)
        if pitched:                                        # the triangle under the roof
            for p2, q2 in zip(cuts, cuts[1:]):
                t1, t2 = top(p2), top(q2)
                if max(t1, t2) - eave > .05: m.add([B(p2, eave), B(q2, eave), B(p2, t1), B(q2, t2)], [(0, 0), (l, 0), (0, t1 - eave), (l, t2 - eave)], (0, 1, 3, 0, 3, 2), (n[0], 0, n[1]), 'stone' if style == 'stone' else 'brick', colour, (l, 1), seed)
        elif para:                                         # back of the parapet
            i1, i2 = p - n * .25, q - n * .25
            m.quad(B(i2, h), B(i1, h), B(i2, h + para), B(i1, h + para), 'blank', 'flat2', seed)
            m.quad(B(p, h + para), B(q, h + para), B(i1, h + para), B(i2, h + para), 'concrete', 'pale', seed)
        if front and kind == 'front' and W.bays[W.group[b['key']] % len(W.bays)] and 3.8 < l < 9 and h > 5 and b.get('gap', 0) > 1.2:   # a bay window
            u = (q - p) / l; bw, bd = 2.3, .7; o = p + u * (l - bw - .35); f = o + n * bd
            tall = 2.75 if (W.group[b['key']] // 7) % 2 else 5.4
            for a1, a2, mat in ((o, f + u * .45, 'blank'), (f + u * .45, f + u * (bw - .45), 'house'), (f + u * (bw - .45), o + u * bw, 'blank')):
                e = np.hypot(*(a2 - a1)); m.quad(B(a1, -.3), B(a2, -.3), B(a1, tall), B(a2, tall), mat, 'cream', seed, uv=[(0, 0), (e, 0), (0, tall), (e, tall)], size=(e, tall))
            m.add([B(o, tall), B(f + u * .45, tall), B(f + u * (bw - .45), tall), B(o + u * bw, tall)], [(0, 0)] * 4, (0, 1, 2, 0, 2, 3), (0, 1, 0), 'plain', 'slate', (1, 1), seed)
    # roof
    rs = W.group[b['key']] if house else seed
    rc = (b['roof_color'] or '').lstrip('#')
    if pitched:
        cut_line = LineString([c + side * mid - along * 200, c + side * mid + along * 200]); kind = 'slate' if rs % 3 or style == 'stone' else 'tile'
        colour = ('slate', 'slate2')[rs % 2] if kind == 'slate' else ('tile', 'tile2')[rs % 2]
        for part in polys(shapely.ops.split(g, cut_line)) if g.geom_type == 'Polygon' else []:
            v, idx = triangles(part); hs = [top(p) for p in v]
            sg = np.sign((np.array(part.representative_point().coords[0]) - c) @ side - mid) or 1
            k = rise / half; n3 = np.array([side[0] * sg * k, 1, side[1] * sg * k]); n3 = n3 / np.linalg.norm(n3)
            m.add([B(p, t) for p, t in zip(v, hs)], [((p - c) @ along + 300, abs((p - c) @ side - mid) * math.hypot(1, k)) for p in v], idx[::-1].tolist(), n3, kind, colour, (1, 1), rs)
        if house and party:
            for l, n in party[:1]:
                e = c + side * mid; reach = (np.array(g.exterior.coords) - e) @ n; q = e + n * (reach.max() - .3); inst(5, q[0], y(eave + rise - .5), q[1], along)
    else:
        for part in polys(g.buffer(-.02) if para else g):
            v, idx = triangles(part)
            kind = 'green' if rc.lower().startswith(('00', '7c', '9a', 'ad')) else 'metalroof' if style == 'metal' else 'glassroof' if b.get('class') in ('roof',) and seed % 3 == 0 else 'flat'
            m.add([B(p, h) for p in v], [(p[0] % 512, p[1] % 512) for p in v], idx[::-1].tolist(), (0, 1, 0), kind, {'green': 'greenroof', 'metalroof': 'metalr'}.get(kind, ('flat', 'flat2')[seed % 2]), (1, 1), seed)
            if low or b.get('class') in ('roof', 'canopy'): m.add([B(p, max(low, h - .3)) for p in v], [(0, 0)] * len(v), idx.tolist(), (0, -1, 0), 'plain', 'pale', (1, 1), seed)
        if h > 7 and g.area > 120 and not low:             # plant on the roof
            r = np.random.default_rng(seed)
            for _ in range(min(int(g.area / 160), 9)):
                x1, z1, x2, z2 = g.bounds; q = Point(r.uniform(x1, x2), r.uniform(z1, z2))
                if g.buffer(-2.2).contains(q): inst(6, q.x, y(h), q.y, walls[0][3], scale=.8 + r.random() * .8)

def towers(m, b, tx, tz):
    """Church towers the map only mentions: place and size estimated."""
    spec = {"St Mary's Church": (5.6, 20, 3.5, 'west'), "St John's Church": (6, 24, 22, 'west'), 'St John the Evangelist': (6, 24, 22, 'west')}.get(b['name'])
    if not spec or not b.get('tower'): return
    wide, tall, spire, _ = spec; c = np.array(b['g'].minimum_rotated_rectangle.exterior.coords); e = max((c[1] - c[0], c[2] - c[1]), key=lambda q: np.hypot(*q)); e = e / np.hypot(*e); e = -e if e[0] > 0 else e
    k = np.array(b['g'].centroid.coords[0]); far = ((np.array(b['g'].exterior.coords) - k) @ e).max(); p = k + e * (far - wide / 2 + .3) - (tx, tz); n = np.array([-e[1], e[0]]); y = b['ground']; h = wide / 2
    q = [p - e * h + n * h, p + e * h + n * h, p + e * h - n * h, p - e * h - n * h]
    if (q[1] - q[0])[0] * (q[2] - q[1])[1] - (q[1] - q[0])[1] * (q[2] - q[1])[0] > 0: q = q[::-1]
    for i in range(4):
        a, z = q[i], q[(i + 1) % 4]; m.quad((a[0], y - .5, a[1]), (z[0], y - .5, z[1]), (a[0], y + tall, a[1]), (z[0], y + tall, z[1]), 'stone', 'cream', 9)
        for j in range(3): t = a + (z - a) * (j / 3); t2 = a + (z - a) * (j / 3 + .18); m.quad((t[0], y + tall, t[1]), (t2[0], y + tall, t2[1]), (t[0], y + tall + .9, t[1]), (t2[0], y + tall + .9, t2[1]), 'blank', 'cream'); m.quad((t2[0], y + tall, t2[1]), (t[0], y + tall, t[1]), (t2[0], y + tall + .9, t2[1]), (t[0], y + tall + .9, t[1]), 'blank', 'cream')
        s1, s2 = (p + (v - p) * .8 for v in (a, z)); m.quad((s1[0], y + tall, s1[1]), (s2[0], y + tall, s2[1]), (p[0], y + tall + spire, p[1]), (p[0] + .01, y + tall + spire, p[1]), 'slate', 'slate')
    m.add([(v[0], y + tall, v[1]) for v in q], [(0, 0)] * 4, (0, 2, 1, 0, 3, 2), (0, 1, 0), 'flat', 'flat', (1, 1)); m.add([(v[0], y + tall, v[1]) for v in q], [(0, 0)] * 4, (0, 1, 2, 0, 2, 3), (0, 1, 0), 'flat', 'flat', (1, 1))

# ---------------------------------------------------------------- the world the tiles are cut from
class World:
    def __init__(W):
        W.ground = Ground(); W.gh = lambda x, z: float(W.ground.at(x, z)); area = AREA.buffer(60)
        W.use, W.land, W.water, W.infra = (load(t, area) for t in ('land_use', 'land', 'water', 'infrastructure'))
        W.top, W.deck, W.under = split_roads(load('segment', area))
        W.b = buildings(area, W.ground); W.btree = STRtree([b['g'] for b in W.b]); W.barea = shapely.prepared.prep(shapely.union_all([b['g'].buffer(.01) for b in W.b]))
        for i, b in enumerate(W.b): b['key'] = i
        for n in {b['name'] for b in W.b if b.get('class') == 'church' and b['name']}: max((b for b in W.b if b['name'] == n), key=lambda b: b['g'].area)['tower'] = True
        cars = [w for w in W.top + W.deck if w.k in CARS and w.k not in ('service', 'unknown') and not w.rail]; W.cars = cars; W.ctree = STRtree([w.g for w in cars])
        # Dual carriageways are as wide as the space between their two lines allows
        for i, w in enumerate(cars):
            if not (w.one and w.k in BIG and w.g.length > 12) or w.name in (A12, 'Bow Flyover'): continue
            gaps = []
            for s in np.arange(5, w.g.length, 10):
                p, q = w.g.interpolate(s), w.g.interpolate(s + .5); f = np.array([q.x - p.x, q.y - p.y]); f /= np.hypot(*f) or 1; r = np.array([-f[1], f[0]])
                ray = LineString([(p.x + r[0] * 3, p.y + r[1] * 3), (p.x + r[0] * 18, p.y + r[1] * 18)]); hit = [ray.intersection(cars[j].g).distance(p) for j in W.ctree.query(ray) if cars[j].one and cars[j].name == w.name and cars[j].g.intersects(ray)]
                if hit: gaps.append(min(hit))
            if len(gaps) * 10 > w.g.length * .5: w.w = float(np.clip(np.median(gaps) - 1.4, 6.6, 10.4))
        # terraces: houses that touch share a look
        up = list(range(len(W.b)))
        def root(i):
            while up[i] != i: up[i] = up[up[i]]; i = up[i]
            return i
        for i, b in enumerate(W.b):
            if b['g'].area < 260 and b['h'] < 14:
                for j in W.btree.query(b['g'].buffer(.3)):
                    o = W.b[j]
                    if j > i and o['g'].area < 260 and abs(o['h'] - b['h']) < 2.5: up[root(i)] = root(j)
        W.group = [root(i) for i in range(len(W.b))]
        rnd = np.random.default_rng(7); W.bays = rnd.random(997) < .6
        for b in W.b:                                      # which way is the street
            c = b['g'].centroid; i = W.ctree.query_nearest(c, max_distance=60, all_matches=False)
            if len(i): w = cars[i[0]]; q = w.g.interpolate(w.g.project(c)); d = np.array([q.x - c.x, q.y - c.y]); l = np.hypot(*d); b['street'] = d / max(l, .1); b['gap'] = b['g'].distance(w.g) - w.w / 2 - 2
        # shops, from the places map
        skip = {'atm', 'parking', 'school', 'place_of_worship', 'park', 'bus_stop', 'train_station'}
        kinds = ('shopping', 'food_and_drink', 'retail', 'personal_service', 'beauty', 'financial', 'pharmacy', 'convenience', 'grocery', 'bank', 'restaurant', 'cafe', 'store', 'shop', 'salon', 'barber', 'pub', 'bar', 'takeaway', 'supermarket')
        W.signs = collections.defaultdict(list)
        for p in load('place', area):
            t = ' '.join((p.get('taxonomy') or {}).get('hierarchy') or []) + ' ' + str(p.get('basic_category'))
            if (p['confidence'] or 0) < .6 or p['operating_status'] not in (None, 'open') or not any(k in t for k in kinds): continue
            i = W.btree.query_nearest(p['g'], max_distance=9, all_matches=False)
            if len(i):
                b = W.b[i[0]]
                if b['h'] < 3 or b.get('gap', 99) > 14 or b['low'] or b.get('class') in ('garage', 'garages', 'shed'): continue
                n = p['name']
                if b.get('class') in ('house', 'detached', 'semidetached_house', 'apartments') and p['confidence'] < .9 and not any(w.k in BIG for w in [cars[j] for j in W.ctree.query(b['g'].buffer(16))]): continue
                b['shops'] = True; W.signs[i[0]].append((p['confidence'], n, p['g']))
        W.furniture(); W.carve(); W.stree = STRtree([w.g for w in W.top]); W.dtree = STRtree([w.g for w in W.deck])
        W.trees_(); W.itree = STRtree([r['g'] for r in W.infra])
    def near_road(W, p): return None
    def facing(W, p, reach=25):
        """Unit vector from a point towards the nearest road, and that road."""
        i = W.ctree.query_nearest(p, max_distance=reach, all_matches=False)
        if not len(i): return np.array([0., 1.]), None
        w = W.cars[i[0]]; q = w.g.interpolate(w.g.project(p)); d = np.array([q.x - p.x, q.y - p.y]); l = np.hypot(*d)
        if l < .3:
            a = w.g.interpolate(max(w.g.project(p) - 1, 0)); b = w.g.interpolate(w.g.project(p) + 1); t = np.array([b.x - a.x, b.y - a.y]); d = np.array([-t[1], t[0]]); l = np.hypot(*d) or 1
        return d / l, w
    def furniture(W):
        W.inst = []
        put = lambda kind, x, z, d=(0, 1), dy=0, scale=1., tint=0: W.inst.append((kind, x, z, d, dy, scale, tint))
        W.stops = []
        for r in W.infra:
            g, k, t = r['g'], r['class'], r['tags']
            if g.geom_type != 'Point' or t.get('level', '0') not in ('0', '0;1') and k != 'bus_stop': continue
            x, z = g.x, g.y; d, w = W.facing(g)
            def kerbside(inset=.6):                        # beside the road rather than in the middle of it
                if w is None: return x, z
                q = w.g.interpolate(w.g.project(g)); far = w.w / 2 + inset
                if np.hypot(q.x - x, q.y - z) < far: return q.x - d[0] * far, q.y - d[1] * far
                return x, z
            if k == 'street_lamp': put(0, *kerbside(), d, tint=1 if t.get('light:count') == '2' else 0)
            elif k == 'traffic_signals' and w is not None:
                a, b = w.g.interpolate(max(w.g.project(g) - 1, 0)), w.g.interpolate(w.g.project(g) + 1); f = np.array([b.x - a.x, b.y - a.y]); f = f / (np.hypot(*f) or 1)
                if t.get('traffic_signals:direction') == 'backward': f = -f
                side = np.array([f[1], -f[0]])             # drive on the left
                put(1, x + side[0] * (w.w / 2 + .5), z + side[1] * (w.w / 2 + .5), -f)
                if w.one: put(1, x - side[0] * (w.w / 2 + .5), z - side[1] * (w.w / 2 + .5), -f)
            elif k == 'bus_stop':
                x, z = kerbside(1.1); put(2, x, z, d); W.stops.append((x, z, d, w, t))
                if t.get('shelter') == 'yes': u = np.array([-d[1], d[0]]); put(3, x + u[0] * 3.6 - d[0] * 1.1, z + u[1] * 3.6 - d[1] * 1.1, d)
                if t.get('bin') == 'yes': u = np.array([-d[1], d[0]]); put(9, x - u[0] * 1.6, z - u[1] * 1.6, d)
            elif k == 'bollard': put(7, x, z, d)
            elif k == 'bench': put(8, x, z, d, tint=1 if t.get('backrest') == 'no' else 0)
            elif k in ('waste_basket',): put(9, x, z, d)
            elif k == 'post_box': put(10, x, z, d)
            elif k == 'bicycle_parking':
                n = min(int(t.get('capacity', '6').split(';')[0]) if t.get('capacity', '6').isdigit() else 6, 24) // 2; u = np.array([-d[1], d[0]])
                for i in range(max(n, 1)): put(11, x + u[0] * (i - n / 2) * 1., z + u[1] * (i - n / 2) * 1., d)
            elif k == 'information': put(12 if t.get('brand') == 'Legible London' or t.get('information') == 'map' else 13, x, z, d)
            elif k in ('recycling', 'waste_disposal'): put(14, x, z, d)
            elif k == 'charging_station': put(15, x, z, d)
            elif k == 'cycle_barrier': put(16, x, z, d)
            elif k in ('crossing',) and (t.get('crossing_ref') == 'zebra' or t.get('crossing:markings') == 'zebra') and w is not None:
                for s in (1, -1): q = w.g.interpolate(w.g.project(g)); put(17, q.x + d[0] * s * (w.w / 2 + .5), q.y + d[1] * s * (w.w / 2 + .5), d)
            elif k == 'artwork': put(18, x, z, d)
            elif k in ('gate', 'lift_gate', 'swing_gate'): pass
            elif k in ('utility_pole', 'communication_pole'): put(19, x, z, d)
            elif k == 'lighting': put(0, x, z, d, scale=1.9)
            elif k in ('communication_tower', 'mobile_phone_tower') and not W.barea.contains(g): put(19, x, z, d, scale=2.4)
            elif k == 'bicycle_rental':
                u = np.array([-d[1], d[0]])
                for i in range(-8, 9): put(20, x + u[0] * i * .75, z + u[1] * i * .75, d)
        # Roads the map has no lamps for get them where London puts them: every 30 m, staggered. Marked as added in the README.
        lit = STRtree([Point(i[1], i[2]) for i in W.inst if i[0] == 0] or [Point(-999, -999)])
        for w in W.cars:
            if w.k == 'living_street' or w.level < 0: continue
            s, side = 12., 1
            while s < w.g.length:
                p, q = w.g.interpolate(s), w.g.interpolate(min(s + .5, w.g.length)); f = np.array([q.x - p.x, q.y - p.y]); f = f / (np.hypot(*f) or 1); n = np.array([f[1], -f[0]]) * (1 if w.one else side)
                c = Point(p.x + n[0] * (w.w / 2 + .55), p.y + n[1] * (w.w / 2 + .55))
                if not len(lit.query(c.buffer(24), 'intersects')): put(0 if w.k in BIG else 21, c.x, c.y, -n, dy=1 if w in W.deck else 0)
                s += 32; side = -side
        # Overhead line masts on the electric railway
        for w in W.top + W.deck:
            if w.rail and w.k == 'standard_gauge':
                for s in np.arange(20, w.g.length, 48):
                    p, q = w.g.interpolate(s - .5), w.g.interpolate(s + .5); f = np.array([q.x - p.x, q.y - p.y]); f = f / (np.hypot(*f) or 1); put(22, p.x - f[1] * 2.6, p.y + f[0] * 2.6, (f[1], -f[0]), dy=1 if w in W.deck else 0)
    def trees_(W):
        free = lambda x, z, r: not W.barea.intersects(Point(x, z).buffer(r)); W.trees = []; rnd = np.random.default_rng(1856)
        for r in W.land:
            if r['class'] == 'tree' and r['g'].geom_type == 'Point':
                h = r['tags'].get('height', ''); s = float(h) / 9 if h.replace('.', '').isdigit() and h else .75 + rnd.random() * .5
                W.trees.append((r['g'].x, r['g'].y, min(max(s, .4), 1.9), 1))
            elif r['class'] == 'tree_row':
                for s in np.arange(2, r['g'].length, 7): p = r['g'].interpolate(s); W.trees.append((p.x, p.y, .8 + rnd.random() * .4, 1))
        real = STRtree([Point(t[0], t[1]) for t in W.trees]); W.real = len(W.trees)
        roads = STRtree([w.g.buffer(w.w / 2 + .6) for w in W.top + W.deck])
        for rs, every, lo, hi in (([r for r in W.land if r['class'] in ('wood', 'forest')], 45, .7, 1.3), ([r for r in W.land if r['class'] == 'scrub'], 30, .25, .5), ([r for r in W.use if r['class'] in ('allotments', 'garden', 'cemetery', 'grave_yard')], 260, .3, .7)):
            for r in rs:
                for p in polys(r['g']):
                    x1, z1, x2, z2 = p.bounds; n = min(int(p.area / every), 900)
                    if not n: continue
                    q = shapely.points(rnd.uniform(x1, x2, n * 2), rnd.uniform(z1, z2, n * 2)); q = q[shapely.contains(p, q)][:n]
                    for c in q:
                        if len(real.query(c.buffer(4), 'intersects')) or len(roads.query(c, 'intersects')) or not free(c.x, c.y, 1.4): continue
                        W.trees.append((c.x, c.y, rnd.uniform(lo, hi), 0))
    def carve(W):
        """The A12: its cutting comes from the scan, and the ground is opened where it dives under the roundabout."""
        W.tubes = []; W.cuts = []; W.holes = []
        for w in W.under:
            if w.k not in ('trunk', 'primary') or w.g.length < 25: continue
            g = w.g; near = [v for v in W.top if v.name == w.name and v.k == w.k]
            def low(p, d):                                 # lowest ground on the road just outside the portal
                return min(((W.gh(p[0] + d[0] * s, p[1] + d[1] * s)), s) for s in np.arange(1, 26, 1.))
            c = np.array(g.coords); L = g.length; a, b = c[0], c[-1]; da = np.array([c[0] - np.array(g.interpolate(4).coords[0])])[0]; db = c[-1] - np.array(g.interpolate(L - 4).coords[0]); da, db = da / np.hypot(*da), db / np.hypot(*db)
            (ya, sa), (yb, sb) = low(a, da), low(b, db)
            line = LineString([a + da * sa, *c, b + db * sb]); w.y = (ya - .3, yb - .3)
            W.tubes.append((line, w.w + 1, ya - .3, yb - .3, sa, line.length - sb)); W.cuts.append((LineString([a + da * sa, a]), w.w + 1.6, ya - .3)); W.cuts.append((LineString([b, b + db * sb]), w.w + 1.6, yb - .3))
            W.holes.append((LineString([a - da * 2.6, a + da * .6]).buffer((w.w + 1) / 2, cap_style='flat'))); W.holes.append(LineString([b - db * 2.6, b + db * .6]).buffer((w.w + 1) / 2, cap_style='flat'))
    def terrain(W, tx, tz):
        zz, xx = np.mgrid[0:T + 1, 0:T + 1]; h = W.ground.at(xx + tx, zz + tz)
        for g, wide, y in W.cuts:
            if g.distance(box(tx, tz, tx + T, tz + T)) < 20:
                pts = shapely.points(xx + tx, zz + tz); k = np.clip((shapely.distance(pts, g) - wide / 2) / 1.6, 0, 1); h = np.where(k < 1, np.minimum(h, y * (1 - k) + h * k), h)
        for line, wide, ya, yb, s1, s2 in W.tubes:         # flat lid over the tunnel
            if line.distance(box(tx, tz, tx + T, tz + T)) < 20:
                pts = shapely.points(xx + tx, zz + tz); s = shapely.line_locate_point(line, pts); near = (shapely.distance(pts, line) <= wide / 2 + 1) & (s > s1 + .5) & (s < s2 - .5)
                yy = ya + (yb - ya) * s / line.length + 5.9; h = np.where(near, np.maximum(h, yy), h)
        for r in W.water:
            if r['class'] in ('river', 'canal', 'water', 'pond', 'lake', 'dock') and r['g'].geom_type != 'LineString' and r['g'].intersects(box(tx, tz, tx + T, tz + T)):
                y = W.level(r); inside = shapely.contains_xy(r['g'], xx + tx, zz + tz); h = np.where(inside, y, h)
        return h
    def deck_height(W, w, s):
        if w.name == 'Bow Flyover': p = w.g.interpolate(s); e = p.x + X0 - 537500; return float(np.interp(e, *FLY)) if 217 < e < 535 else W.gh(p.x, p.y) + .06
        L = w.g.length
        if not hasattr(w, 'ends'):
            c = np.array(w.g.coords); a, b = c[0], c[-1]; da = a - np.array(w.g.interpolate(min(4, L)).coords[0]); db = b - np.array(w.g.interpolate(max(L - 4, 0)).coords[0])
            da, db = da / (np.hypot(*da) or 1), db / (np.hypot(*db) or 1); w.ends = [max(W.gh(*(p + d * r)) for r in (2, 5)) for p, d in ((a, da), (b, db))]
        return w.ends[0] + (w.ends[1] - w.ends[0]) * s / L + .08
    def level(W, r):
        if 'y' not in r:
            p = polys(r['g']); c = np.concatenate([np.array(q.exterior.coords) for q in p]) if p else np.zeros((1, 2)); r['y'] = float(np.percentile(W.ground.at(c[:, 0], c[:, 1]), 12)) - .4
        return r['y']

# ---------------------------------------------------------------- one tile
def paint(W, tx, tz):
    n = T * PX; im = np.full((n, n), G['paving'], np.uint8); here_ = box(tx, tz, tx + T, tz + T); SH = 4
    def fill(gs, c):
        for g in gs:
            for p in polys(g):
                rings = [np.round((np.array(r.coords)[:, :2] - (tx, tz)) * PX * 16 - 8).astype(np.int32) for r in (p.exterior, *p.interiors)]
                cv2.fillPoly(im, rings, c, cv2.LINE_4, SH)
    def dash(g, on, off, wide, c, start=0.):
        if g.geom_type == 'MultiLineString':
            for q in g.geoms: dash(q, on, off, wide, c, start)
            return
        if g.geom_type != 'LineString': return
        s = start; out = []
        while s < g.length:
            q = shapely.ops.substring(g, s, min(s + on, g.length)); s += on + off
            if q.geom_type == 'LineString' and q.length > .05: out.append(q.buffer(wide / 2, cap_style='flat'))
        fill(out, c)
    pick = lambda rs, ks: [r['g'] for r in rs if r['class'] in ks and r['g'].intersects(here_)]
    near = here_.buffer(14)
    fill(pick(W.use, {'residential'}), G['yard']); fill(pick(W.use, {'industrial', 'commercial', 'retail'}), G['concrete']); fill(pick(W.use, {'railway'}), G['ballast'])
    fill(pick(W.use, {'school', 'college', 'university', 'hospital', 'religious', 'kindergarten', 'schoolyard'}), G['path'])
    fill(pick(W.use, {'construction', 'brownfield'}), G['site'])
    # Back gardens, where homes are and the map has no detail: grass more than 7 m from any road
    ways = [W.top[i] for i in W.stree.query(near)]; homes = pick(W.use, {'residential'})
    roads = [w for w in ways if w.k in CARS and not w.rail]
    if homes:
        hard = shapely.union_all([w.g.buffer(w.w / 2 + (6.5 if w.k not in ('service', 'unknown') else 1.5)) for w in roads] or [Point(0, 0)])
        fill([shapely.union_all(homes).intersection(here_.buffer(2)).difference(hard)], G['garden'])
    fill(pick(W.use, {'recreation_ground', 'park', 'grass', 'garden', 'cemetery', 'grave_yard', 'village_green', 'meadow', 'nature_reserve', 'orchard', 'dog_park', 'wilderness_area'}) + pick(W.land, {'grass', 'grassland'}), G['grass'])
    fill(pick(W.use, {'allotments', 'greenhouse_horticulture'}), G['garden']); fill(pick(W.land, {'wood', 'forest', 'scrub', 'wetland'}), G['woods']); fill(pick(W.use, {'flowerbed'}), G['flowers'])
    fill(pick(W.use, {'pedestrian', 'plaza'}), G['paving']); fill(pick(W.use, {'playground'}), G['track'])
    fill(pick(W.infra, {'parking', 'motorcycle_parking'}), G['parking'])
    for r in W.use:
        if r['class'] in ('pitch', 'track') and r['g'].intersects(here_):
            surf = r['tags'].get('surface', ''); fill([r['g']], G['track'] if r['class'] == 'track' or surf in ('tartan', 'rubber') else G['grass'] if surf == 'grass' else G['pitch'])
            if r['g'].geom_type == 'Polygon': fill([r['g'].exterior.buffer(-0.0 + .06)], G['white'])
    fill([r['g'] for r in W.water if r['class'] in ('river', 'canal', 'water', 'pond', 'lake', 'dock') and r['g'].geom_type != 'LineString' and r['g'].intersects(here_)], G['water'])
    body = lambda k, extra=0: [w.g.buffer(w.w / 2 + extra, cap_style='round', quad_segs=6) for w in ways if (w.rail if k == 'rail' else not w.rail and w.k == k)]
    main = [w for w in roads if w.k not in ('service', 'unknown')]
    fill([w.g.buffer(w.w / 2 + (3.6 if w.k in BIG else 2.2), quad_segs=6) for w in main if w.level >= 0 and w.name != A12], G['paving'])
    for k, c in (('path', 'path'), ('footway', 'path'), ('pedestrian', 'paving'), ('steps', 'steps')): fill(body(k), G[c])
    # Kerbs go round the outside of all the roads together, so junctions stay open
    for k in ('service', 'unknown'): fill(body(k), G['asphalt'])
    whole = shapely.union_all([w.g.buffer(w.w / 2, quad_segs=8) for w in main]) if main else Point(0, 0).buffer(0)
    whole = whole.intersection(here_.buffer(4)); fill([whole.buffer(.2)], G['kerb'])
    fill([w.g.buffer(w.w / 2, quad_segs=8) for w in main if w.k != 'living_street'], G['asphalt']); fill([w.g.buffer(w.w / 2 - .1) for w in main if w.k == 'living_street'], G['setts'])
    for k in ('service', 'unknown'): fill([g.intersection(whole) for g in body(k)], G['asphalt'])
    # Cycle tracks: blue beside the A11 and A118 (Cycle Superhighway 2), plain elsewhere
    blue = [w.g for w in ways if w.ref in ('A11', 'A118') and w.k in BIG]; blue = shapely.union_all(blue).buffer(16) if blue else None
    for w in ways:
        if w.k == 'cycleway':
            on = blue is not None and w.g.intersection(blue).length > w.g.length * .5
            fill([w.g.buffer(w.w / 2 - .2 + .2, cap_style='flat')], G['kerb']) if on else None
            t = w.g.buffer(w.w / 2 - .2, cap_style='flat'); fill([t if on else t.difference(whole)], G['cycle' if on else 'path'])
    # Lines
    joins = collections.Counter(tuple(np.round(p, 1)) for w in main for p in (w.g.coords[0], w.g.coords[-1]))
    for w in main:
        if w.k == 'living_street': continue
        big = w.k in BIG; clear = [Point(p) for p in (w.g.coords[0], w.g.coords[-1]) if joins[tuple(np.round(p, 1))] > 2]
        g = w.g
        for p in clear: g = g.difference(p.buffer(7 if big else 5))
        for q in lines(g):
            q = LineString(q.coords)
            if big and w.w > 6: dash(q, 2, 4, .11, G['white']) if w.one or w.w < 9 else dash(q, 4, 2, .11, G['white'])
            if w.name == A12:
                for o in (-1.75, 1.75): dash(q.parallel_offset(abs(o), 'left' if o > 0 else 'right') if o else q, 2, 7, .11, G['white']) if q.length > 4 else None
            if (big or w.ref) and q.length > 3 and w.name != A12:
                edge = G['red'] if w.ref in ('A11', 'A12', 'A118') and w.k in ('trunk', 'primary') and q.centroid.x < 3060 else G['yellow']
                for off in (.25, .5):
                    for hand in ('left', 'right'): fill([x.intersection(whole).buffer(.045, cap_style='flat') for x in lines(q.parallel_offset(w.w / 2 - off, hand))], edge)
    side = lambda w, p: (lambda s: (lambda a, b: np.array([b.x - a.x, b.y - a.y]) / (np.hypot(b.x - a.x, b.y - a.y) or 1))(w.g.interpolate(max(s - .7, 0)), w.g.interpolate(s + .7)))(w.g.project(p))
    def bar(c, f, across, deep):                           # a rectangle: centre, direction of travel, width across, depth along
        n = np.array([-f[1], f[0]]); c = np.asarray(c); a, d = n * across / 2, f * deep / 2; return shapely.Polygon([c - a - d, c + a - d, c + a + d, c - a + d])
    for i in W.itree.query(near):
        r = W.infra[i]; g, k, t = r['g'], r['class'], r['tags']
        if g.geom_type != 'Point' or k not in ('crossing', 'traffic_signals', 'give_way'): continue
        j = W.ctree.query_nearest(g, max_distance=6, all_matches=False)
        if not len(j): continue
        w = W.cars[j[0]]; f = side(w, g); n = np.array([-f[1], f[0]]); c = np.array(w.g.interpolate(w.g.project(g)).coords[0])
        if k == 'crossing':
            zebra = t.get('crossing_ref') == 'zebra' or t.get('crossing:markings') == 'zebra'; lit = 'traffic_signals' in (t.get('crossing', ''),) or t.get('crossing:signals') == 'yes'
            if t.get('traffic_calming') == 'table': fill([bar(c, f, w.w, 4.6)], G['redroad'] if not lit else G['asphalt'])
            if zebra:
                fill([bar(c, f, w.w, 2.8)], G['asphalt'])
                for o in np.arange(-w.w / 2 + .3, w.w / 2 - .2, 1.2): fill([bar(c + n * (o + .3), f, .6, 2.6)], G['white'])
                for s in (1, -1): dash(LineString([c + f * s * 2.4 - n * w.w / 2, c + f * s * 2.4 + n * w.w / 2]), .5, .3, .2, G['white'])
            elif lit or t.get('crossing:markings') == 'dots':
                for s in (1, -1): dash(LineString([c + f * s * 1.4 - n * w.w / 2, c + f * s * 1.4 + n * w.w / 2]), .12, .3, .12, G['white'])
                if w.one: fill([bar(c - f * 2.9, f, w.w - .4, .3)], G['white'])
                else: fill([bar(c - f * 2.9 + np.array([f[1], -f[0]]) * w.w / 4, f, w.w / 2 - .3, .3), bar(c + f * 2.9 - np.array([f[1], -f[0]]) * w.w / 4, f, w.w / 2 - .3, .3)], G['white'])
            if t.get('tactile_paving') == 'yes':
                for s in (1, -1): fill([bar(c + n * s * (w.w / 2 + .75), f, 1.2, 2.4)], G['tactile' if lit else 'buff'])
        else:
            if t.get('traffic_signals:direction') == 'backward': f = -f
            left = np.array([f[1], -f[0]]); wide = w.w if w.one else w.w / 2; m = c + (0 if w.one else left * w.w / 4)
            if k == 'traffic_signals': fill([bar(m, f, wide - .3, .3)], G['white'])
            else:
                for o in (0, .4): q = m + f * o; e = np.array([-f[1], f[0]]) * wide / 2; dash(LineString([q - e, q + e]), .6, .3, .2, G['white'])
    for x, z, d, w, t in W.stops:                          # the yellow box where the bus stops
        if w is None or not here_.buffer(20).contains(Point(x, z)): continue
        u = np.array([-d[1], d[0]]); p = np.array([x, z]); far = w.g.distance(Point(x, z)) - w.w / 2
        a = p + d * (far + .35); q = [a - u * 9, a + u * 14, a + u * 14 + d * 2.6, a - u * 9 + d * 2.6]
        for s, e, on, off, wide in ((q[3], q[2], 1.2, .8, .2), (q[0], q[3], 5, 1, .2), (q[1], q[2], 5, 1, .2)): dash(LineString([s, e]), on, off, wide, G['yellow'])
        word = np.zeros((64, 420), np.uint8); cv2.putText(word, 'BUS STOP', (4, 52), cv2.FONT_HERSHEY_DUPLEX, 2.1, 255, 5, cv2.LINE_4)
        c = (a + d * 1.3 + u * 2.5 - (tx, tz)) * PX; ex, ey = u * PX * 9 / 420, d * PX * 1.6 / 64
        A = np.array([[ex[0], -ey[0], c[0] - ex[0] * 210 + ey[0] * 32], [ex[1], -ey[1], c[1] - ex[1] * 210 + ey[1] * 32]]); im[cv2.warpAffine(word, A, im.shape, flags=cv2.INTER_NEAREST) > 0] = G['yellow']
    fill([w.g.buffer(1.9, cap_style='flat') for w in ways if w.rail], G['ballast'])
    for w in ways:
        if w.rail and w.g.distance(here_) < 2:
            dash(w.g, .25, .4, 2.5, G['sleeper']); [fill([w.g.parallel_offset(.72, s).buffer(.06, cap_style='flat')], G['rail']) for s in ('left', 'right') if w.g.length > 2]
    fill([r['g'] for r in W.infra if r['class'] == 'platform' and r['g'].geom_type == 'Polygon' and r['g'].intersects(here_) and r['tags'].get('level', '0') in ('0', '1')], G['buff'])
    for r in W.infra:
        if r['class'] == 'kerb' and r['g'].geom_type in ('Polygon', 'MultiPolygon') and r['g'].intersects(here_): fill([r['g'].buffer(.15)], G['kerb']); fill([r['g']], G['island'])
    fill([h for h in W.holes if h.intersects(here_)], G['hole'])
    return im

def ribbon(m, W, w, hf, kind, thick, tx, tz, wide, parapet=None, col='concrete', piers=False):
    """A bridge: a strip that follows the line, with sides, underside and rails."""
    g = w.g; s = np.unique(np.r_[np.arange(0, g.length, 3.), [g.project(Point(p)) for p in g.coords], g.length]); s = s[np.r_[True, np.diff(s) > .05]]
    P = np.array([g.interpolate(q).coords[0][:2] for q in s])
    if len(P) < 2: return
    d = np.gradient(P, axis=0); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; n = np.c_[d[:, 1], -d[:, 0]]; y = np.array([hf(q) for q in s])
    L, R = P + n * wide / 2, P - n * wide / 2; V = lambda p, h: (p[0] - tx, h, p[1] - tz)
    for i in range(len(P) - 1):
        a, b = i, i + 1; mid = (P[a] + P[b]) / 2
        if not (tx <= mid[0] < tx + T and tz <= mid[1] < tz + T): continue
        u1, u2 = s[a] % 1500, s[a] % 1500 + s[b] - s[a]
        m.add([V(R[a], y[a]), V(R[b], y[b]), V(L[a], y[a]), V(L[b], y[b])], [(u1, 0), (u2, 0), (u1, wide), (u2, wide)], (0, 1, 3, 0, 3, 2), (0, 1, 0), kind, col, (wide, 1), 1 if w.one else 0)
        m.add([V(R[a], y[a] - thick), V(R[b], y[b] - thick), V(L[a], y[a] - thick), V(L[b], y[b] - thick)], [(u1, 0), (u2, 0), (u1, wide), (u2, wide)], (0, 3, 1, 0, 2, 3), (0, -1, 0), 'concrete', col, (wide, 1))
        for E, f, sg in ((L, 1, 1), (R, -1, -1)):
            p, q = E[a], E[b]; nn = n[a] * sg
            m.add([V(p, y[a] - thick), V(q, y[b] - thick), V(p, y[a] + .15), V(q, y[b] + .15)], [(u1, 0), (u2, 0), (u1, thick), (u2, thick)], (0, 1, 3, 0, 3, 2), (nn[0], 0, nn[1]), 'concrete', col, (3, thick))
            if parapet:
                e1, e2 = E[a] - nn * .12, E[b] - nn * .12; ph = 1.1
                m.add([V(e1, y[a]), V(e2, y[b]), V(e1, y[a] + ph), V(e2, y[b] + ph)], [(u1, 0), (u2, 0), (u1, ph), (u2, ph)], (0, 1, 3, 0, 3, 2), (nn[0], 0, nn[1]), parapet[0], parapet[1], (u2, ph))
    if piers:
        for q in np.arange(11, g.length, 22):
            p = np.array(g.interpolate(q).coords[0]); h = hf(q) - thick; gy = W.gh(*p)
            if h - gy > 1.6 and tx <= p[0] < tx + T and tz <= p[1] < tz + T:
                t = np.array(g.interpolate(q + .5).coords[0]) - p; t = t / (np.hypot(*t) or 1); k = np.array([-t[1], t[0]])
                pillar(m, p - (tx, tz), t, k, .6, wide * .34, gy - 6.5 if any(o.contains(Point(p)) for o in W.lids) else gy - .5, h)
def pillar(m, p, t, k, a, b, y1, y2, mat='concrete', col='concrete'):
    c = [p - t * a - k * b, p + t * a - k * b, p + t * a + k * b, p - t * a + k * b]
    for i in range(4):
        q, r = c[i], c[(i + 1) % 4]; m.quad((q[0], y1, q[1]), (r[0], y1, r[1]), (q[0], y2, q[1]), (r[0], y2, r[1]), mat, col)
FLY = ([217, 265, 330, 410, 460, 535], [9.2, 10.6, 14, 14, 12, 6.1])      # height of the Bow Flyover's road by east position in the first preview's grid (537500); crest estimated
def fence_like(m, W, r, tx, tz):
    g, k, t = r['g'], r['class'], r['tags']
    if t.get('level', '0') not in ('0',) and k != 'retaining_wall': return
    num = lambda v, d: float(v) if v and v.replace('.', '', 1).isdigit() else d
    ft = (t.get('fence_type') or t.get('material') or '').lower()
    if k == 'fence':
        h = num(t.get('height'), 1.8 if ft.startswith('wood') else 1.2 if ft in ('railing', 'bars') else 1.8)
        kind, col = ('wood', 'wood') if 'wood' in ft else ('mesh', 'steel') if ft in ('wire', 'chain_link', 'mesh') else ('hoarding', 'concrete') if 'concrete' in ft else ('railing', 'iron')
        if t.get('colour') == 'blue': col = 'hoard'
        if t.get('leisure') == 'pitch' or h > 2.6: kind, col = 'mesh', 'green'
        elif kind == 'railing' and ft == 'metal' and h >= 2: kind, col = 'palisade', 'steel'
        solid = 0
    elif k in ('guard_rail', 'jersey_barrier'): h, kind, col, solid = .75, 'crash', 'steel', 0
    elif k == 'hedge': h, kind, col, solid = num(t.get('height'), 1.4), 'hedge', 'hedge', .8
    elif k in ('wall', 'retaining_wall'):
        h = num(t.get('height'), 1.6 if k == 'wall' else .7); c = (t.get('material') or t.get('wall') or 'brick'); kind = 'brick' if 'brick' in c or c == 'yes' else 'concrete'
        col = {'red': 'red', 'white': 'white', 'tan': 'stock'}.get(t.get('colour'), 'stock2' if kind == 'brick' else 'concrete'); solid = .3
    elif k == 'bollard': 
        return
    else: return
    for l in ([LineString(q.exterior.coords) for q in polys(g)] if 'Polygon' in g.geom_type else lines(g)):
        c = np.array(l.segmentize(6).coords)[:, :2]; s = 0
        for p, q in zip(c, c[1:]):
            d = q - p; ln = np.hypot(*d)
            if ln < .05: continue
            mid = (p + q) / 2; u = s % 1500; s += ln
            if not (tx <= mid[0] < tx + T and tz <= mid[1] < tz + T): continue
            n = np.array([d[1], -d[0]]) / ln; y1, y2 = W.gh(*p), W.gh(*q); A, B_ = p - (tx, tz), q - (tx, tz)
            def face(a, b, ya, yb, nn, lo=0.): m.add([(a[0], ya + lo, a[1]), (b[0], yb + lo, b[1]), (a[0], ya + h, a[1]), (b[0], yb + h, b[1])], [(u, 0), (u + ln, 0), (u, h - lo), (u + ln, h - lo)], (0, 1, 3, 0, 3, 2), (nn[0], 0, nn[1]), kind, col, (ln, h), 3)
            if not solid: face(A, B_, y1, y2, n); continue
            o = n * solid / 2; face(A + o, B_ + o, y1 - .2, y2 - .2, n); face(B_ - o, A - o, y2 - .2, y1 - .2, -n)
            m.quad((A[0] + o[0], y1 + h - .2, A[1] + o[1]), (B_[0] + o[0], y2 + h - .2, B_[1] + o[1]), (A[0] - o[0], y1 + h - .2, A[1] - o[1]), (B_[0] - o[0], y2 + h - .2, B_[1] - o[1]), 'hedge' if kind == 'hedge' else 'concrete', 'hedge' if kind == 'hedge' else 'pale')
            for e, yy, f in ((A, y1, -d / ln), (B_, y2, d / ln)): m.quad((e[0] - o[0], yy - .2, e[1] - o[1]), (e[0] + o[0], yy - .2, e[1] + o[1]), (e[0] - o[0], yy + h - .2, e[1] - o[1]), (e[0] + o[0], yy + h - .2, e[1] + o[1]), kind, col)

W = None
def tile(key):
    X, Z = key; tx, tz = X * T, Z * T; here_ = box(tx, tz, tx + T, tz + T)
    im = paint(W, tx, tz); h = W.terrain(tx, tz)
    far, near = Mesh(), Mesh(); inst = []
    def put(kind, x, y, z, d, scale=1., tint=0): inst.append((kind, x - tx, y, z - tz, math.atan2(d[0], d[1]), scale, tint))
    count = collections.Counter()
    for i in W.btree.query(here_):
        b = W.b[i]; c = b['g'].representative_point()
        if tx <= c.x < tx + T and tz <= c.y < tz + T: build_house(far, b, W, tx, tz, put); towers(far, b, tx, tz); count[b['src']] += 1; W.sign(near, i, tx, tz)
    # Bridges
    for i in W.dtree.query(here_.buffer(12)):
        w = W.deck[i]; L = w.g.length
        hf = lambda s, w=w: W.deck_height(w, s)
        if w.name == 'Bow Flyover':
            ribbon(far, W, w, hf, 'road', 1.1, tx, tz, w.w + 1, ('crash', 'steel'), piers=True)
            for q in np.arange(1, L, 6.):                  # solid ramps at both ends
                p = w.g.interpolate(q); e = p.x + X0 - 537500; hh = hf(q); gy = W.gh(p.x, p.y)
                if (e < 240 or e > 462) and hh - gy > .4 and tx <= p.x < tx + T and tz <= p.y < tz + T:
                    r = w.g.interpolate(q + .5); t = np.array([r.x - p.x, r.y - p.y]); t = t / (np.hypot(*t) or 1); pillar(far, np.array([p.x - tx, p.y - tz]), t, np.array([-t[1], t[0]]), 3.05, w.w / 2 + .45, gy - .5, hh - .9)
            continue
        kind = 'track' if w.rail else 'road' if w.k in CARS else 'cycledeck' if w.k == 'cycleway' else 'paved'
        ribbon(far, W, w, hf, kind, .9 if w.rail or w.k in CARS else .4, tx, tz, w.w + (.9 if w.k in CARS else .4), None if w.rail else ('railing', 'steel'))
    # Tunnels
    for line, wide, ya, yb, s1, s2 in W.tubes:
        if line.distance(here_) > 5: continue
        v = Way(); v.g, v.one = line, True; hf = lambda s: ya + (yb - ya) * s / line.length + .05
        ss = np.arange(s1 - 3, s2 + 3, 4.)
        for q in ss:
            p, r = (np.array(line.interpolate(min(max(k, 0), line.length)).coords[0]) for k in (q, q + 4.02)); mid = (p + r) / 2
            if not (tx <= mid[0] < tx + T and tz <= mid[1] < tz + T): continue
            t = (r - p) / (np.hypot(*(r - p)) or 1); n = np.array([t[1], -t[0]]) * wide / 2; o = np.array([tx, tz]); y1, y2 = hf(q), hf(q + 4)
            V = lambda e, y: (e[0] - o[0], y, e[1] - o[1]); u = q % 1500
            far.add([V(p - n, y1), V(r - n, y2), V(p + n, y1), V(r + n, y2)], [(u, 0), (u + 4, 0), (u, wide), (u + 4, wide)], (0, 1, 3, 0, 3, 2), (0, 1, 0), 'road', 'concrete', (wide, 1), 1)
            inside = s1 - .6 < q + 2 < s2 + .6; top = 5.3
            for e, sg in ((n, -1), (-n, 1)):
                a, b = (p + e, r + e) if sg > 0 else (r + e, p + e); ya_, yb_ = (y1, y2) if sg > 0 else (y2, y1)
                far.quad(V(a, ya_ - .2), V(b, yb_ - .2), V(a, ya_ + (top if inside else 3.2)), V(b, yb_ + (top if inside else 3.2)), 'concrete', 'pale')
            if inside:
                far.add([V(p - n, y1 + top), V(r - n, y2 + top), V(p + n, y1 + top), V(r + n, y2 + top)], [(u, 0), (u + 4, 0), (u, wide), (u + 4, wide)], (0, 3, 1, 0, 2, 3), (0, -1, 0), 'concrete', 'grey', (wide, 1))
        for q, sg in ((s1, -1), (s2, 1)):                  # the lintel and lid at each mouth
            p = np.array(line.interpolate(q).coords[0]); r = np.array(line.interpolate(q - sg * 3).coords[0])
            if not (tx <= p[0] < tx + T and tz <= p[1] < tz + T): continue
            t = (r - p) / (np.hypot(*(r - p)) or 1); n = np.array([t[1], -t[0]]) * (wide / 2 + .4); y = hf(q); up = max(W.gh(*(r + t * 1.5)), y + 5.9) + .05; o = np.array([tx, tz]); V = lambda e, yy: (e[0] - o[0], yy, e[1] - o[1])
            far.quad(V(p + n, y + 5.2), V(p - n, y + 5.2), V(p + n, up + .5), V(p - n, up + .5), 'concrete', 'pale'); far.quad(V(p - n, y + 5.2), V(p + n, y + 5.2), V(p - n, up + .5), V(p + n, up + .5), 'concrete', 'pale')
            far.add([V(p - n, up), V(p + n, up), V(r - n, up), V(r + n, up)], [(0, 0), (4, 0), (0, 3), (4, 3)], (0, 1, 3, 0, 3, 2), (0, 1, 0), 'paved', 'pale', (3, 3))
            far.add([V(p - n, up), V(p + n, up), V(r - n, up), V(r + n, up)], [(0, 0), (4, 0), (0, 3), (4, 3)], (0, 3, 1, 0, 2, 3), (0, 1, 0), 'paved', 'pale', (3, 3))
    for i in W.itree.query(here_):
        r = W.infra[i]; fence_like(near, W, r, tx, tz)
        if r['class'] in ('storage_tank', 'minaret') and r['g'].geom_type == 'Polygon' and here_.contains(r['g'].centroid):
            c = r['g'].centroid; (landmarks.minaret if r['class'] == 'minaret' else landmarks.gasholder)(far, r['g'], W.gh(c.x, c.y), np.array([tx, tz]), **({} if r['class'] == 'minaret' or 'Gasholder' in r['name'] else {'h': 6.}))
        if r['class'] == 'bollard' and r['g'].geom_type == 'LineString':
            for s in np.arange(0, r['g'].length, 1.5): p = r['g'].interpolate(s); put(7, p.x, W.gh(p.x, p.y), p.y, (0, 1)) if here_.contains(p) else None
        if r['class'] == 'bench' and r['g'].geom_type == 'LineString':
            p = r['g'].interpolate(.5, normalized=True); c = np.array(r['g'].coords); d = c[-1] - c[0]; put(8, p.x, W.gh(p.x, p.y), p.y, (-d[1], d[0])) if here_.contains(p) else None
        if r['class'] == 'gate' and r['g'].geom_type == 'Point' and here_.contains(r['g']):
            j = [W.infra[k] for k in W.itree.query(r['g'].buffer(.4)) if W.infra[k]['class'] in ('fence', 'wall') and W.infra[k]['g'].geom_type == 'LineString']
            if j: l = j[0]['g']; s = l.project(r['g']); a, b = l.interpolate(max(s - .5, 0)), l.interpolate(s + .5); put(23, r['g'].x, W.gh(r['g'].x, r['g'].y), r['g'].y, (-(b.y - a.y), b.x - a.x))
    for kind, x, z, d, dy, sc, tint in W.inst:
        if tx <= x < tx + T and tz <= z < tz + T:
            y = W.gh(x, z)
            if dy:
                e = x + X0 - 537500; k = W.dtree.query_nearest(Point(x, z), max_distance=9, all_matches=False)
                if len(k) and W.deck[k[0]].name == 'Bow Flyover' and 217 < e < 535: y = float(np.interp(e, *FLY))
            if kind in (0, 21, 19) and W.barea.contains(Point(x, z)): continue
            put(kind, x, y, z, d, sc, tint)
    for n, (x, z, s, real) in enumerate(W.trees):
        if tx <= x < tx + T and tz <= z < tz + T and not W.barea.contains(Point(x, z)): put(24 if s >= .55 else 25, x, W.gh(x, z), z, (math.sin(n), math.cos(n)), s if s >= .55 else s * 2, n % 4); count['tree' if real else 'added tree'] += 1
    # Shade next to walls, one value a metre
    mask = np.zeros((T + 32, T + 32), np.uint8); hh = 0
    for i in W.btree.query(here_.buffer(16)):
        b = W.b[i]
        for p in polys(b['g']): cv2.fillPoly(mask, [np.round(np.array(p.exterior.coords) - (tx - 16, tz - 16)).astype(np.int32)], 255) if b['h'] > 3 and not b['low'] else None
    ao = 255 - cv2.GaussianBlur(mask, (0, 0), 2.6)[16:-16, 16:-16] // 2
    hi = np.clip(np.round(h * U), -32000, 32000).astype(np.int16)
    def pack(head, *parts):
        head['sizes'] = [len(p) for p in parts]; j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        return gzip.compress(struct.pack('<I', len(j)) + j + b''.join(p + b'\0' * (-len(p) % 4) for p in parts), 9, mtime=0)
    fv, fi = far.bytes(); nv, ni = near.bytes()
    small = cv2.resize(im[PX // 2::PX, PX // 2::PX], (T, T), interpolation=cv2.INTER_NEAREST)       # one pixel a metre, for far away
    solid = np.zeros((T, T), np.uint8)                     # roof height above the lowest ground, in half metres
    base = float(h.min())
    for i in sorted(W.btree.query(here_), key=lambda i: W.b[i]['h'] + W.b[i]['ground']):
        b = W.b[i]
        if not b['low'] and b.get('class') not in ('roof', 'canopy'): cv2.fillPoly(solid, [np.floor(np.array(b['g'].exterior.coords) - (tx, tz)).astype(np.int32)], int(min(max((b['h'] + b['ground'] - base) * 2, 1), 255)))
    walk = np.zeros((T, T), np.uint8)                      # height of the bridge above the same base, in quarter metres
    zz, xx = np.mgrid[0:T, 0:T]; pts = shapely.points(xx + tx + .5, zz + tz + .5)
    for i in W.dtree.query(here_.buffer(6)):
        w = W.deck[i]
        if w.rail: continue
        x1, z1, x2, z2 = w.g.bounds; r = w.w / 2 + 1; sl = (slice(max(int(z1 - tz - r), 0), max(int(z2 - tz + r) + 1, 0)), slice(max(int(x1 - tx - r), 0), max(int(x2 - tx + r) + 1, 0))); q = pts[sl]
        if not q.size: continue
        on = shapely.distance(q, w.g) < w.w / 2 + .3; k = shapely.line_locate_point(w.g, q); c = np.array(w.g.coords); L = w.g.length
        for a, b in zip(*np.nonzero(on)): walk[sl][a, b] = max(walk[sl][a, b], min(max(round((W.deck_height(w, k[a, b]) - base) * 4), 1), 255))
    def things(q):
        a = np.zeros(len(q), np.dtype([('p', '<i2', 3), ('k', 'u1'), ('t', 'u1'), ('a', '<u2'), ('s', '<u2')]))
        for n, (k, x, y, z, r, s, t) in enumerate(sorted(q, key=lambda q: q[0])): a[n] = ((round(x * U), round(y * U), round(z * U)), k, t, round((r % (2 * math.pi)) / (2 * math.pi) * 65535), round(s * 256))
        return a.tobytes()
    wide_ = [q for q in inst if q[0] in (5, 6, 24, 25)]; close = [q for q in inst if q[0] not in (5, 6, 24, 25)]
    os.makedirs(OUT, exist_ok=True); name = f'{X}_{Z}'
    A = pack(dict(v=far.n, i=len(far.i), n=len(wide_), base=round(base, 2)), hi[::8, ::8].tobytes(), small.tobytes(), fv, fi, things(wide_), solid.tobytes(), walk.tobytes())
    flat = np.diff(hi.astype(np.int32), axis=1, prepend=0).astype(np.int16)
    B = pack(dict(v=near.n, i=len(near.i), n=len(close)), flat.tobytes(), im.tobytes(), ao.tobytes(), nv, ni, things(close))
    open(f'{OUT}/{name}a.bin', 'wb').write(A); open(f'{OUT}/{name}b.bin', 'wb').write(B)
    return name, len(A), len(B), far.n, near.n, len(inst), count, float(h.min()), float((np.array(far.v)[:, 1].max() / U) if far.v else h.max())

# Shop signs: the names, drawn in the site's own 8 pixel font, sit in one picture
def sign_sheet(W):
    from PIL import Image, ImageDraw, ImageFont
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    font = os.path.join(CACHE, 'neo.ttf')
    if not os.path.exists(font):
        from fontTools.ttLib import TTFont
        f = TTFont(os.path.join(root, 'font', 'neo-pixel-8.woff2')); f.flavor = None; f.save(font)
    f = ImageFont.truetype(font, 8); wide = 1024; im = Image.new('1', (wide, 2048)); d = ImageDraw.Draw(im); d.fontmode = '1'
    x = y = 0; W.words = {}
    for n in sorted({s[1][:26] for v in W.signs.values() for s in v}):
        n2 = ''.join(ch if ord(ch) < 383 else ' ' for ch in n).upper().strip(); w = int(d.textlength(n2, font=f)) + 2
        if not n2 or w > wide: continue
        if x + w > wide: x = 0; y += 11
        d.text((x + 1, y + 1), n2, 1, font=f); W.words[n] = (x, y, w, 10); x += w
    im = im.crop((0, 0, wide, 1024 if y < 1010 else 2048)); return im
def sign(W, m, i, tx, tz):
    b = W.b[i]; names = W.signs.get(i)
    if not names or b.get('street') is None: return
    ring = np.array(b['g'].exterior.coords); best = None
    for p, q in zip(ring, ring[1:]):
        d = q - p; l = np.hypot(*d)
        if l < 2.4: continue
        n = np.array([d[1], -d[0]]) / l; k = (n @ b['street']) * min(l, 14)
        if n @ b['street'] > .6 and (best is None or k > best[0]): best = (k, p, q, l, n)
    if not best: return
    _, p, q, l, n = best; u = (q - p) / l; names = sorted(names, key=lambda s: -s[0]); seen = []; names = [s for s in names if s[1][:26] in W.words and not (s[1].lower() in seen or seen.append(s[1].lower()))]
    slots = max(1, min(int(l // 4.2), len(names))); names = sorted(names[:slots], key=lambda s: (np.array(s[2].coords[0]) - p) @ u); each = l / slots
    for j, s in enumerate(names):
        x, y, w, h = W.words[s[1][:26]]; big = max(1, min(3, int((each - .5) * U // w))); wide, tall = w * big / U, h * big / U
        if wide > each: k = each / wide * .97; wide *= k; tall *= k
        c = p + u * (each * (j + .5)) + n * .1; a, e = c + u * wide / 2, c - u * wide / 2; y0 = b['ground'] + 3.02 - tall / 2; col = ('navy', 'red', 'black', 'green', 'orange', 'teal', 'black', 'hoard')[zlib.crc32(s[1].encode()) % 8]
        fa, fe = p + u * (each * j + .12) + n * .07, p + u * (each * (j + 1) - .12) + n * .07; f1, f2 = b['ground'] + 2.68, b['ground'] + 3.4; V = lambda g, yy: (g[0] - tx, yy, g[1] - tz)
        m.quad(V(fa, f1), V(fe, f1), V(fa, f2), V(fe, f2), 'plain', col)
        m.quad(V(fa, f2), V(fe, f2), V(fa - n * .1, f2), V(fe - n * .1, f2), 'plain', col); m.quad(V(fa - n * .1, f1), V(fe - n * .1, f1), V(fa, f1), V(fe, f1), 'plain', 'black')
        m.add([V(a, y0), V(e, y0), V(a, y0 + tall), V(e, y0 + tall)], [(x / U, (y + h) / U), ((x + w) / U, (y + h) / U), (x / U, y / U), ((x + w) / U, y / U)], (0, 1, 3, 0, 3, 2), (n[0], 0, n[1]), 'sign', 'white', (1, 1))
World.sign = sign

if __name__ == '__main__':
    W = World(); W.lids = [l.buffer(wd / 2 + 1) for l, wd, *_ in W.tubes]
    os.makedirs(OUT, exist_ok=True); sheet = sign_sheet(W); sheet.save(os.path.join(OUT, 'signs.png'))
    keys = [(x, z) for x in range(-1, 22) for z in range(-1, 18) if box(x * T, z * T, x * T + T, z * T + T).buffer(-20).intersects(AREA)]
    only = [tuple(map(int, a.split('_'))) for a in sys.argv[1:]]
    with Pool(4) as pool: done = pool.map(tile, only or keys, chunksize=2)
    total = collections.Counter()
    for d in done: total.update(d[6])
    print('tiles', len(done), 'far', sum(d[1] for d in done), 'near', sum(d[2] for d in done), 'most near', max(d[2] for d in done), 'corners', sum(d[3] for d in done), sum(d[4] for d in done), 'things', sum(d[5] for d in done))
    print(dict(total), 'tallest', max(d[8] for d in done), 'signs', len(W.words), sheet.size, 'mapped trees', W.real)
    if not only:
        json.dump(dict(size=T, tiles=[[*map(int, d[0].split('_')), d[7], d[8]] for d in done], palette=list(PAL.values()), route=[[round(x, 1), round(z, 1)] for x, z in here(ROUTE).coords]), open(f'{OUT}/index.json', 'w'), separators=(',', ':'))
