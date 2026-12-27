"""Turns the map around Bow Roundabout into blocks, 1 block = 1 metre. Writes ../city/bow.bin
and prints what is in it. See README.md. Usage: python3 build.py [x0 y0 width height name]  (British National Grid)"""
import gzip, json, math, os, struct, sys
import numpy as np, pyarrow.parquet as pq, shapely
from PIL import Image, ImageDraw
from pyproj import Transformer
from scipy import ndimage as nd
from ground import heights, CACHE

X0, Y0, W, D = map(int, sys.argv[1:5]) if len(sys.argv) > 4 else (537500, 182752, 768, 640)
NAME = sys.argv[5] if len(sys.argv) > 5 else 'bow'
H, SEA = 128, 10                       # blocks up; index 10 is sea level
to_m = Transformer.from_crs(4326, 27700, always_xy=True)
to_deg = Transformer.from_crs(27700, 4326, always_xy=True)

# Block numbers. ../city/blocks.js draws them in the same order.
B = {n: i for i, n in enumerate('''air dirt grass path asphalt line paving water concrete rail
wall_yellow win_yellow wall_red win_red wall_brown win_brown wall_white win_white wall_grey win_grey
wall_glass win_glass wall_metal roof_tile roof_slate roof_flat roof_green leaves leaves2 trunk
pole lamp signal deck barrier stone win_stone shop cycle mud steps'''.split())}

rng = np.random.default_rng(1856)
P = (W, D)
def rows(theme):
    box = shapely.box(-40, -40, W + 40, D + 40)
    out = []
    for r in pq.read_table(f'{CACHE}/{theme}.parquet').to_pylist():
        g = shapely.from_wkb(r['geometry'])
        # x to the east, z to the south
        g = shapely.transform(g, lambda c: np.c_[(lambda e, n: (e - X0, Y0 + D - n))(*to_m.transform(c[:, 0], c[:, 1]))])
        if g.intersects(box): r['g'] = g; out.append(r)
    return out
def draw(geoms):
    im = Image.new('1', P); d = ImageDraw.Draw(im)
    for g in geoms:
        for p in getattr(g, 'geoms', [g]):
            if p.geom_type != 'Polygon' or p.is_empty: continue
            t = Image.new('1', P); td = ImageDraw.Draw(t)
            td.polygon([(x - .5, y - .5) for x, y in p.exterior.coords], fill=1)
            for h in p.interiors: td.polygon([(x - .5, y - .5) for x, y in h.coords], fill=0)
            im.paste(1, mask=t)
    return np.asarray(im)              # [z, x]

zz, xx = np.mgrid[0:D, 0:W]
lon, lat = to_deg.transform(X0 + xx + .5, Y0 + D - zz - .5)
dtm = nd.gaussian_filter(heights(lon, lat), 1)
ground = np.rint(dtm).astype(int) + SEA
top = np.full((D, W), B['paving'], np.uint8)

# --- What covers the ground
use, land, water = rows('land_use'), rows('land'), rows('water')
def cover(rs, classes, block):
    m = draw([r['g'] for r in rs if r['class'] in classes]); top[m] = B[block]; return m
cover(use, {'residential', 'school', 'college', 'recreation_ground', 'religious'}, 'grass')
cover(use, {'industrial', 'commercial', 'retail', 'railway'}, 'concrete')
cover(use, {'construction', 'brownfield'}, 'mud')
green = cover(use, {'grass', 'park', 'garden', 'grave_yard', 'pitch'}, 'grass')
cover(use, {'pedestrian', 'playground'}, 'paving')
woods = cover(land, {'scrub', 'wood', 'wetland'}, 'grass')
wet = cover(water, {'river', 'canal', 'water'}, 'water')

# --- Roads and rails
WIDE = dict(trunk=8, primary=8, secondary=8, tertiary=8, residential=6, unclassified=6, living_street=5, service=4,
            pedestrian=5, footway=2, path=2, cycleway=2, steps=2)
def pieces(r):
    """The line cut where its level changes: (line, level, bridge or tunnel)."""
    g = r['g']
    if g.geom_type != 'LineString': return []
    lv = r['level_rules'] or []
    fl = r['road_flags'] or r['rail_flags'] or []
    cut = {0., 1.}
    for q in lv + fl: cut |= set(q['between'] or ())
    cut = sorted(cut); out = []
    for a, b in zip(cut, cut[1:]):
        m = (a + b) / 2; on = lambda q: not q['between'] or q['between'][0] <= m <= q['between'][1]
        level = next((q['value'] for q in lv if on(q)), 0)
        flags = {v for q in fl if on(q) for v in q['values'] or ()}
        out.append((shapely.ops.substring(g, a, b, normalized=True), level, flags))
    return out
import shapely.ops
def fill(line, width): return draw([line.buffer(width / 2, cap_style='flat')])
def at(p):
    x, z = min(max(int(p.x), 0), W - 1), min(max(int(p.y), 0), D - 1); return float(dtm[z, x])

roads = rows('segment'); decks = []; tunnels = []; surface = []; stats = dict(roads=0, bridges=0, tunnels=0, rails=0)
CARS = {k for k, v in WIDE.items() if v >= 4 and k != 'pedestrian'}
FLY = ([217, 265, 330, 410, 460, 535], [9.2, 10.6, 14, 14, 12, 6.1])      # Bow Flyover: height of the road (m) by east position; crest estimated
for r in roads:
    rail = r['subtype'] == 'rail'; name = (r['names'] or {}).get('primary')
    kind = r['class']
    if rail and kind in ('unknown',): continue
    if not rail and kind not in WIDE: kind = 'service'
    width = 3 if rail else WIDE[kind]
    if name == 'Blackwall Tunnel Northern Approach': width = 10
    stats['rails' if rail else 'roads'] += 1
    for g, level, flags in pieces(r):
        if g.length < .5: continue
        if name == 'Bow Flyover': decks.append((g, 9, 'fly', kind)); continue
        if rail and level < 0: continue                                   # deep Tube and Elizabeth line tunnels
        if 'is_tunnel' in flags: tunnels.append((g, width, kind)); stats['tunnels'] += 1
        elif 'is_bridge' in flags: decks.append((g, width, 'rail' if rail else 'bridge', kind)); stats['bridges'] += 1
        else: surface.append((g, width, 'rail' if rail else kind))
car = np.zeros((D, W), bool)
order = ['footway', 'path', 'steps', 'cycleway', 'pedestrian', 'service', 'living_street', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'rail']
masks = {k: draw([g.buffer(w / 2, cap_style='round') for g, w, kk in surface if kk == k]) for k in order}
main = np.logical_or.reduce([masks[k] for k in ('residential', 'unclassified', 'tertiary', 'secondary', 'primary')])
walk = nd.binary_dilation(main, iterations=2) & (top != B['water']); top[walk] = B['paving']
for k in order:
    b = {'rail': 'rail', 'cycleway': 'cycle', 'steps': 'steps'}.get(k, 'asphalt' if k in CARS else 'path')
    top[masks[k]] = B[b]
def dashes(g, on=3, off=4):
    out = []; s = 0
    while s < g.length: out.append(shapely.ops.substring(g, s, min(s + on, g.length))); s += on + off
    return out
def stripe(lines):
    im = Image.new('1', P); d = ImageDraw.Draw(im)
    for l in lines:
        for p in getattr(l, 'geoms', [l]):
            if p.geom_type == 'LineString' and p.length: d.line([(x - .5, y - .5) for x, y in p.coords], fill=1)
    return np.asarray(im)
paint = stripe([x for g, w, k in surface if k in ('trunk', 'primary', 'secondary', 'tertiary') for x in dashes(g)])
top[paint & (top == B['asphalt'])] = B['line']

# --- Solid ground
vox = np.zeros((D, W, H), np.uint8)
yy = np.arange(H)
soil = yy[None, None] < ground[..., None]
vox[soil] = B['dirt']
rock = yy[None, None] < ground[..., None] - 4; vox[rock] = B['stone']
np.put_along_axis(vox, ground[..., None], top[..., None], 2)
ws = top == B['water']                                                   # flat water, a little below the bank
lab, n = nd.label(ws)
if n:
    lev = nd.median(ground, lab, np.arange(1, n + 1)).astype(int)
    for z, x in zip(*np.nonzero(ws)):
        y = min(int(lev[lab[z, x] - 1]), ground[z, x]); vox[z, x, y:] = 0; vox[z, x, y] = B['water']; vox[z, x, y - 2:y] = B['mud']; ground[z, x] = y

# --- Buildings
parts = rows('building_part'); has = {p['building_id'] for p in parts}
builds = [b for b in rows('building') if b['id'] not in has and b['class'] != 'roof'] + parts
def storeys(b):
    f, h = b['num_floors'], b['height']
    if f and f > 0: return f * 3 + 1, 'floors'
    if h and h > 2: return round(h), 'height'
    k = b.get('class'); area = b['g'].area
    if k in ('garages', 'garage', 'shed', 'service'): return 3, 'guess'
    if k in ('house', 'terrace', 'detached', 'semidetached_house'): return 7, 'guess'
    if k == 'church': return 11, 'guess'
    return (13 if k in ('apartments', 'residential') else 8 if area > 150 else 4), 'guess'
LOOK = dict(yellow=(194, 165, 113), red=(168, 87, 63), brown=(131, 96, 74), white=(230, 226, 216), grey=(143, 149, 158))
name_of = lambda r: (r.get('names') or {}).get('primary') or ''
count = dict(floors=0, height=0, guess=0); tallest = 0
bmask = np.zeros((D, W), bool)
for b in sorted(builds, key=lambda b: storeys(b)[0]):
    g = b['g']; h, src = storeys(b); k = b.get('class')
    x1, y1, x2, y2 = (int(math.floor(v)) for v in g.bounds)
    x1, y1, x2, y2 = max(x1 - 1, 0), max(y1 - 1, 0), min(x2 + 2, W), min(y2 + 2, D)
    if x2 <= x1 or y2 <= y1: continue
    m = shapely.contains_xy(g, xx[y1:y2, x1:x2] + .5, zz[y1:y2, x1:x2] + .5)
    if not m.any(): continue
    count[src] += 1; tallest = max(tallest, h)
    bmask[y1:y2, x1:x2] |= m
    base = int(np.median(ground[y1:y2, x1:x2][m])); low = int(ground[y1:y2, x1:x2][m].min())
    h = min(h, H - base - 8)
    seed = int(b['id'].replace('-', '')[:8], 16)
    mat = (b['facade_material'] or '').lower()
    small = h <= 10 and k in ('house', 'terrace', 'detached', 'semidetached_house', None) and g.area < 260
    told = (b['facade_color'] or '').lstrip('#')
    if k == 'church': style = 'stone'
    elif len(told) == 6:                                                 # the map says what colour it is
        c = [int(told[i:i + 2], 16) for i in (0, 2, 4)]
        style = min(LOOK, key=lambda n: sum((a - b) ** 2 for a, b in zip(LOOK[n], c)))
    elif k in ('industrial', 'warehouse') or (k is None and g.area > 900): style = 'metal'
    elif k in ('commercial', 'office') or h > 60: style = ['glass', 'grey', 'glass'][seed % 3]
    elif 'brick' in mat or small: style = ['yellow', 'yellow', 'red', 'brown'][seed // 7 % 4]
    elif h > 22: style = ['white', 'grey', 'brown', 'yellow', 'white', 'glass'][seed % 6]
    else: style = ['yellow', 'red', 'brown', 'yellow', 'white', 'grey'][seed % 6]
    wall = B['stone'] if style == 'stone' else B['wall_' + style]; win = {'metal': wall, 'stone': B['win_stone']}.get(style) or B['win_' + style]
    dist = nd.distance_transform_cdt(np.pad(m, 1), 'chessboard')[1:-1, 1:-1]
    pitched = small or k == 'church' or b['roof_shape'] == 'gabled'
    roof = B[['roof_tile', 'roof_slate'][seed % 2]] if pitched else B['roof_green' if style == 'white' and seed % 5 == 0 else 'roof_flat']
    for z, x in zip(*np.nonzero(m)):
        c = vox[y1 + z, x1 + x]; edge = dist[z, x] == 1
        c[low:base] = wall
        if edge:
            along = (x + z) % 4 if style != 'glass' else 1
            for y in range(h):
                f = y % 3
                opening = win if (along in (1, 2) and f == 1) or (style == 'glass' and f != 0) else wall
                if k in ('retail',) and y in (1, 2): opening = B['shop']
                c[base + y] = opening
            c[base + h] = roof if pitched else wall
        else:
            c[base:base + h] = B['concrete']
            up = min(dist[z, x] - 1, 6 if k == 'church' else 3) if pitched else 0
            c[base + h:base + h + up + 1] = roof
        if not pitched and dist[z, x] == 4 and (x * 7 + z * 13 + seed) % 23 == 0 and h > 8: c[base + h + 1:base + h + 3] = B['wall_metal']
    if name_of(b).startswith("St Mary's") and k == 'church':              # St Mary's has its tower at the west end; size estimated
        z = (y1 + y2) // 2; x = x1 + 3
        zs, xs = np.nonzero(m); lim = xs.min() + 7; z = int(np.median(zs[xs < lim])) + y1; x = xs.min() + x1
        vox[z - 3:z + 4, x:x + 7, base:base + 21] = B['stone']
        for q in (6, 7, 14, 15, 16): vox[z, [x, x + 6], base + q] = B['win_stone']; vox[[z - 3, z + 3], x + 3, base + q] = B['win_stone']
        vox[z - 3:z + 4, x:x + 7, base + 20][1:-1, 1:-1] = 0
        vox[z - 3:z + 4:2, [x, x + 6], base + 21] = B['stone']; vox[[z - 3, z + 3], x:x + 7:2, base + 21] = B['stone']
        vox[z - 1:z + 2, x + 2:x + 5, base + 20:base + 24] = B['wall_white']; vox[z, x + 3, base + 24:base + 27] = B['roof_slate']

# --- Tunnels: a road under the roundabout, cut through the ground
road_h = np.full((D, W), 0)
def along(g, width, height):
    """Every column within the width of a line, with the height at the nearest point of it."""
    x1, y1, x2, y2 = g.bounds; p = width / 2 + 1
    x1, y1, x2, y2 = max(int(x1 - p), 0), max(int(y1 - p), 0), min(int(x2 + p) + 1, W), min(int(y2 + p) + 1, D)
    if x2 <= x1 or y2 <= y1: return
    pts = shapely.points(xx[y1:y2, x1:x2] + .5, zz[y1:y2, x1:x2] + .5)
    near = shapely.distance(pts, g); s = shapely.line_locate_point(g, pts)
    for z, x in zip(*np.nonzero(near <= width / 2)): yield y1 + z, x1 + x, s[z, x], near[z, x], height(s[z, x])
def ends(g, reach=6):
    """Ground height just outside each end of a bridge or tunnel."""
    c = np.array(g.coords); L = g.length
    a, b = g.interpolate(0), g.interpolate(L); a2, b2 = g.interpolate(min(4, L)), g.interpolate(max(L - 4, 0))
    f = lambda p, q: shapely.Point(p.x + (p.x - q.x) / 4 * reach, p.y + (p.y - q.y) / 4 * reach)
    return at(f(a, a2)), at(f(b, b2))
def dig(g, a, b, width, height):
    """A road below ground level from a to b along g: open where the cutting is, roofed where the ground is left whole."""
    for z, x, s, near, h in along(g, width + 2, height):
        if not a <= s <= b: continue
        y = int(round(h)) + SEA; c = vox[z, x]; gy = ground[z, x]
        if gy <= y: continue
        roofed = gy - y >= 5 and tun[0] - 1 <= s <= tun[1] + 1
        if near > width / 2:
            m = c[y:gy]; m[m != 0] = B['concrete']; continue
        c[y] = B['line'] if near < .5 and int(s) % 7 < 3 else B['asphalt']
        if roofed:
            c[y + 1:gy - 1] = 0; c[gy - 1] = B['lamp'] if near < .6 and int(s) % 8 == 0 else B['concrete']
        else: c[y + 1:gy + 1] = 0; ground[z, x] = y
A12 = 'Blackwall Tunnel Northern Approach'
for r in roads:
    if (r['names'] or {}).get('primary') != A12 or not r['level_rules']: continue
    g = r['g']; L = g.length
    low = [q['between'] for q in r['level_rules'] if q['value'] < 0]; roofs = [q['between'] for q in r['road_flags'] or [] if 'is_tunnel' in q['values']]
    if not low or not roofs: continue
    tun = (roofs[0][0] * L, roofs[0][1] * L); a, b = min(q[0] for q in low) * L, max(q[1] for q in low) * L
    ss = np.arange(0, L, 1.); hs = np.array([at(g.interpolate(s)) for s in ss])
    i = max(int(tun[0]) - 25, 0) + int(np.argmin(hs[max(int(tun[0]) - 25, 0):int(tun[0]) + 4])); j = int(tun[1]) - 4 + int(np.argmin(hs[int(tun[1]) - 4:int(tun[1]) + 26]))
    hs[i:j + 1] = np.linspace(hs[i], hs[j], j - i + 1) - np.minimum(1, np.minimum(np.arange(j - i + 1), np.arange(j - i + 1)[::-1]) / 12)
    dig(g, a, b, 10, lambda s: float(np.interp(s, ss, hs)))
for g, width, kind in tunnels:
    if kind == 'trunk': continue
    ea, eb = ends(g); L = g.length; tun = (0, L)
    dig(g, 0, L, width, lambda s: min(ea + (eb - ea) * s / L, at(g.interpolate(s)) - 5))

# --- Bridges
def flyover(g):
    return lambda s: float(np.interp(g.interpolate(s).x, *FLY)) if 217 < g.interpolate(s).x < 535 else at(g.interpolate(s))
for g, width, what, kind in sorted(decks, key=lambda d: d[2] == 'fly'):
    L = g.length
    if what == 'fly': hf = flyover(g)
    else:
        ea, eb = ends(g); hf = lambda s: ea + (eb - ea) * s / L
    for z, x, s, near, h in along(g, width, hf):
        y = int(round(h)) + SEA; c = vox[z, x]; gy = ground[z, x]
        if y < gy - 1 and what != 'fly': continue
        edge = near > width / 2 - 1
        if what == 'fly':
            px = g.interpolate(s).x; solid = px < 235 or px > 462 or y - gy < 3
            if y <= gy: y = gy
            if solid: c[gy:y] = B['concrete']
            elif y - 2 > gy:
                c[y - 1:y] = B['deck']; c[y - 2] = B['deck'] if near < width / 2 - 2 else c[y - 2]
                if int(px) % 22 < 2 and near < 2.2 and c[gy] not in (B['water'],): c[gy + 1:y - 1] = B['concrete']
            c[y + 1:y + 5] = 0
            c[y] = B['line'] if near < .5 and int(s) % 7 < 3 else B['asphalt']
            if edge and y > gy: c[y + 1] = B['barrier']
            continue
        y = max(y, gy); foot = kind not in CARS and what != 'rail'
        c[y] = B['rail'] if what == 'rail' else B['path'] if kind != 'cycleway' and foot else B['cycle'] if foot else B['asphalt']
        if y - 1 > gy: c[y - 1] = B['deck']
        if edge and y - gy > 1 and width > 2: c[y + 1] = B['barrier']

# --- Trees and street furniture
top_now = lambda z, x: int(np.nonzero(vox[z, x])[0].max())
def free(z, x): return top_now(z, x) == ground[z, x]
def tree(z, x, size):
    if not (3 < z < D - 4 and 3 < x < W - 4) or bmask[z - 1:z + 2, x - 1:x + 2].any() or not free(z, x): return False
    if vox[z, x, ground[z, x]] in (B['asphalt'], B['water'], B['line'], B['rail'], B['cycle']): return False
    y = ground[z, x]; trunk = 2 + size // 2; r = 1 + size / 2.2; leaf = B[['leaves', 'leaves2'][(x * 3 + z) % 3 == 0]]
    R = int(r + 1); cy = y + trunk + r
    for dz in range(-R, R + 1):
        for dx in range(-R, R + 1):
            for yy_ in range(int(cy - r), int(cy + r) + 2):
                q = (dz * dz + dx * dx + ((yy_ - cy) * .9) ** 2) ** .5 + rng.random() * .7
                if q <= r + .3 and 0 <= z + dz < D and 0 <= x + dx < W and vox[z + dz, x + dx, yy_] == 0: vox[z + dz, x + dx, yy_] = leaf
    vox[z, x, y + 1:int(cy)] = B['trunk']; return True
real = sum(tree(int(r['g'].y), int(r['g'].x), 4 + int(rng.integers(0, 3))) for r in land if r['class'] == 'tree' and r['g'].geom_type == 'Point' and 0 <= r['g'].x < W and 0 <= r['g'].y < D)
for r in land:
    if r['class'] == 'tree_row':
        for s in np.arange(0, r['g'].length, 7): p = r['g'].interpolate(s); real += 0 <= p.x < W and 0 <= p.y < D and tree(int(p.y), int(p.x), 5)
made = 0
for mask, every, lo, hi in ((woods & ~wet, 34, 3, 6), (green & ~wet, 170, 3, 6), ((top == B['grass']) & ~green & ~woods, 330, 2, 5)):
    zs, xs = np.nonzero(mask); pick = rng.permutation(len(zs))[:len(zs) // every]
    made += sum(tree(int(zs[i]), int(xs[i]), int(rng.integers(lo, hi + 1))) for i in pick)
infra = rows('infrastructure'); lamps = 0
for r in infra:
    if r['g'].geom_type != 'Point': continue
    x, z = int(r['g'].x), int(r['g'].y)
    if not (0 <= x < W and 0 <= z < D) or not free(z, x): continue
    y = ground[z, x]
    if r['class'] == 'street_lamp': vox[z, x, y + 1:y + 7] = B['pole']; vox[z, x, y + 7] = B['lamp']; lamps += 1
    elif r['class'] == 'traffic_signals': vox[z, x, y + 1:y + 3] = B['pole']; vox[z, x, y + 3] = B['signal']

# --- File: 'NEOC', width, depth, height, sea level, then each column as (length, block) pairs, all gzipped
out = bytearray(b'NEOC' + struct.pack('<4H', W, D, H, SEA))
flat = vox.reshape(-1, H)
for c in flat:
    e = np.nonzero(np.diff(c))[0] + 1; s = np.r_[0, e]; l = np.diff(np.r_[s, H])
    out += np.c_[l, c[s]].astype(np.uint8).tobytes()
os.makedirs('../city', exist_ok=True)
data = gzip.compress(bytes(out), 9, mtime=0); open(f'../city/{NAME}.bin', 'wb').write(data)
if os.environ.get('CITY_DEBUG'):
    idx = H - 1 - np.argmax(flat[:, ::-1] != 0, 1); np.save(CACHE + '/vox.npy', vox)
print(json.dumps(dict(size=[W, D, H], gz=len(data), raw=len(out), buildings=count, tallest=tallest, trees_real=int(real), trees_added=made, lamps=lamps, **stats)))
