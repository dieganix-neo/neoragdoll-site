"""Writes the finished city to ../game-city/data: one small file per 256 m square, plus the shared files."""
import gzip, json, math, os, pathlib, struct
import people
from multiprocessing import Pool
import numpy as np, shapely, mapbox_earcut
from shapely.geometry import box, Polygon, LineString
from shapely.ops import unary_union
from geo import polys, lines
from props import K, KINDS
from roads import HALF
import place

OUT = pathlib.Path(__file__).parent.parent / 'game-city' / 'data'
N = 24; CH = 256; CELL = 64; Q = 128           # squares across, square size, height grid, steps per metre
HILLS = [(1900, -2150, 88, 640), (-2450, -2050, 58, 560), (2300, 900, 14, 600), (-2050, 1000, 9, 500), (700, -2350, 44, 500), (300, 1200, 8, 450), (-300, -1500, 6, 400)]
def height(x, z): return sum(a * math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s)) for cx, cz, a, s in HILLS)
MATS = ['road', 'bus', 'pave', 'kerb', 'garden', 'park', 'yard', 'path', 'plaza', 'water', 'lake', 'runway', 'meadow', 'verge', 'ballast', 'marsh', 'sand', 'shoreline']

def cut(items, b):
    """Clip a list of (tag, geometry) to a square."""
    out = []
    for m, g in items:
        x0, z0, x1, z1 = g.bounds
        if x0 >= b[0] and z0 >= b[1] and x1 <= b[2] and z1 <= b[3]: out.append((m, g)); continue
        if x1 <= b[0] or x0 >= b[2] or z1 <= b[1] or z0 >= b[3]: continue
        h = shapely.intersection(g, box(*b))
        if not h.is_empty: out.append((m, h))
    return out

def chunk(args):
    ci, cj, ground, segs = args; x0, z0 = -HALF + ci * CH, -HALF + cj * CH; V = {}; I = {}
    for a in range(4):
        for c in range(4):
            bx = (x0 + a * CELL, z0 + c * CELL, x0 + (a + 1) * CELL, z0 + (c + 1) * CELL); sub = cut(ground, bx)
            if not sub: continue
            tris = [Polygon([(bx[0], bx[1]), (bx[2], bx[1]), (bx[0], bx[3])]), Polygon([(bx[2], bx[3]), (bx[0], bx[3]), (bx[2], bx[1])])]
            for m, g in sub:
                for t in tris:
                    for p in polys(shapely.set_precision(shapely.intersection(g, t), 1 / Q)):
                        rs = [np.array(r.coords)[:-1] for r in [p.exterior, *p.interiors]]; vs = np.vstack(rs); ends = np.cumsum([len(r) for r in rs]).astype(np.uint32)
                        idx = mapbox_earcut.triangulate_float64(vs, ends).reshape(-1, 3)
                        if not len(idx): continue
                        A, B, C = vs[idx[:, 0]], vs[idx[:, 1]], vs[idx[:, 2]]; cr = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (B[:, 1] - A[:, 1]) * (C[:, 0] - A[:, 0])
                        idx = idx[abs(cr) > 1e-4]; cr = cr[abs(cr) > 1e-4]; idx[cr > 0] = idx[cr > 0][:, [0, 2, 1]]     # face up
                        vv = V.setdefault(m, []); n = sum(map(len, vv)); vv.append(np.round((vs - (x0, z0)) * Q).astype(np.uint16)); I.setdefault(m, []).append(idx + n)
    secs = {}
    for m in V: secs['g%d' % m] = np.vstack(V[m]); secs['i%d' % m] = np.vstack(I[m]).astype(np.uint16 if sum(map(len, V[m])) < 65536 else np.uint32)
    L = {}
    for k, l in segs:
        for q in lines(l) if l.geom_type != 'LineString' else [l]:
            for a in range(4):
                for c in range(4):
                    r = q.intersection(box(x0 + a * CELL, z0 + c * CELL, x0 + (a + 1) * CELL, z0 + (c + 1) * CELL))
                    for w in lines(r):
                        c_ = np.round((np.array(w.coords) - (x0, z0)) * Q).astype(int); L.setdefault(k, []).append(np.hstack([c_[:-1], c_[1:]]))
    for k in L: a = np.vstack(L[k]); secs['l_' + k] = a[(a[:, 0] != a[:, 2]) | (a[:, 1] != a[:, 3])].astype(np.uint16)
    return ci, cj, secs

def pack(secs):
    head, body, off = {}, [], 0
    for k, a in secs.items():
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); head[k] = [dict(uint8='u1', uint16='u2', uint32='u4', int16='i2', float32='f4', int32='i4')[a.dtype.name], off, a.size]; body.append(b); off += len(b)
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    return gzip.compress(struct.pack('<I', len(h)) + h + b''.join(body), 9, mtime=0)

def bake(R, G, S, W, lanes, C, solids):
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob('*'): f.unlink()
    net = R['net']; lake = unary_union([l for l in W['lakes']]); deep = unary_union([l for l in W['lakes'] if l.bounds[1] > 2250])
    items = [(0, G['carr'].difference(W['red'])), (1, W['red']), (2, G['pave']), (3, G['kerb']), (9, G['wet'])]
    for m, g in W['ground']: items.append((9 if m == 'water' and g.bounds[1] > 2250 else 10 if m == 'water' else MATS.index(m), g))
    items = [(m, p) for m, g in items for p in polys(g)]
    edges_ = unary_union([G['hole'], G['solid']]).buffer(.05)
    segs = [('kerb', G['carr'].boundary.difference(edges_)), ('quay', unary_union([G['wet'], deep]).boundary.difference(unary_union([G['road'].buffer(.05), box(-440.2, 2499, 880.2, 2501), box(-HALF + .1, -HALF + .1, HALF - .1, HALF - .1).exterior.buffer(.3)]))),
            ('lake', unary_union([l for l in W['lakes'] if l.bounds[1] < 2250]).boundary), ('bridge', G['road'].boundary.intersection(G['water'].buffer(-.02)))]
    for k in ('brick', 'hedge', 'palisade', 'rail'): segs.append((k, shapely.multilinestrings([shapely.linestrings(l) for kd, l in W['walls'] if kd == k])))
    # hand each square its share, halving the area each time
    jobs = []
    def split(items, segs, i0, j0, n):
        b = (-HALF + i0 * CH, -HALF + j0 * CH, -HALF + (i0 + n) * CH, -HALF + (j0 + n) * CH); it = cut(items, b); sg = cut(segs, b)
        if n == 1: jobs.append((i0, j0, it, sg)); return
        h = n // 2 if n != 3 else 1; st = [0, h] if n != 3 else [0, 1, 2]
        for a in st:
            for c in st: split(it, sg, i0 + a, j0 + c, h)
    split(items, segs, 0, 0, N)
    q = lambda v: np.round(np.array(v) * Q).astype(np.uint16)
    ang = lambda a, n: np.floor((np.array(a) % (2 * math.pi)) / (2 * math.pi) * n + .5).astype(int) % n
    where = lambda x, z: (int((x + HALF) // CH), int((z + HALF) // CH)); B, P, V, M = {}, {}, {}, {}
    for b in W['b']: B.setdefault(where(b[1], b[2]), []).append(b)
    for i, p in enumerate(W['props']): P.setdefault(where(p[1], p[2]), []).append(p)
    for c in W['cars']: V.setdefault(where(c[0], c[1]), []).append(c)
    for col, pts in W['marks']: x = sum(p[0] for p in pts) / 4; z = sum(p[1] for p in pts) / 4; M.setdefault(where(x, z), []).append((col, pts))
    total = 0; index = []
    with Pool(4) as pool:
        for ci, cj, s in pool.imap_unordered(chunk, jobs, 4):
            o = np.array([-HALF + ci * CH, -HALF + cj * CH]); key = (ci, cj)
            b = B.get(key, []); 
            if b:
                s['b_pos'] = q([(r[1] - o[0], r[2] - o[1]) for r in b]); s['b_a'] = np.array([(ang(r[3], 65536), round(r[4] * 100), round(r[5] * 100), r[7], r[8] & 65535) for r in b]).astype(np.uint16)
                s['b_k'] = np.array([(r[0], r[6], r[11], round(r[9] * 10), round(r[10] * 10)) for r in b]).astype(np.uint8)
            p = P.get(key, [])
            if p: s['p_pos'] = q([(r[1] - o[0], r[2] - o[1]) for r in p]); s['p_k'] = np.array([(K[r[0]], ang(r[3], 256), r[4]) for r in p]).astype(np.uint8)
            c = V.get(key, [])
            if c: s['c_pos'] = q([(r[0] - o[0], r[1] - o[1]) for r in c]); s['c_a'] = np.array([(ang(r[2], 65536), r[3]) for r in c]).astype(np.uint16)
            for col in 'wy':
                m = [pts for cc, pts in M.get(key, []) if cc == col]
                if m: s['m_' + col] = np.round((np.array(m) - o) * Q).clip(-32768, 32767).astype(np.int16) if False else np.round((np.array(m) - o) * 100).astype(np.int16)
            s = {k: s[k] for k in sorted(s)}
            d = pack(s); total += len(d); (OUT / ('%d_%d.bin' % (ci, cj))).write_bytes(d); index.append(len(d))
    # traffic: lanes, turns, junctions
    ed = sorted(net.edges.values(), key=lambda e: e.id); ei = {e.id: i for i, e in enumerate(ed)}; nl = sorted(net.nodes); ni = {n: i for i, n in enumerate(nl)}; nm = sorted({e.name for e in ed}); T = {}
    cl = list(__import__('net').CLASSES); lp = [p for l in lanes for p in l['pts']]
    T['lane_p'] = np.array(lp, np.float32); T['lane_n'] = np.array([len(l['pts']) for l in lanes], np.uint16)
    T['lane_i'] = np.array([(ei[l['edge']], ni[l['a']], ni[l['b']], 1 if l['kind'] == 'bus' else 0) for l in lanes], np.uint16)
    T['turn_i'] = np.array([(c['a'], c['b'], ni[c['n']], 'slru'.index(c['t']), ['free', 'signal', 'give', 'stop', 'ring'].index(c['ctl']), c['p']) for c in C], np.uint16)
    T['turn_p'] = np.array([[v for p in c['bz'] for v in p] if 'bz' in c else [0] * 8 for c in C], np.float32)
    us = [c for c in C if 'bz' not in c]; T['uturn_n'] = np.array([len(c['pts']) for c in us], np.uint16); T['uturn_p'] = np.array([p for c in us for p in c['pts']], np.float32)
    T['cross_n'] = np.array([len(c['x']) for c in C], np.uint16); T['cross_i'] = np.array([x for c in C for x in c['x']], np.uint16)
    T['edge_i'] = np.array([(ni[e.a], ni[e.b], cl.index(e.cls), nm.index(e.name), e.c['mph']) for e in ed], np.uint16); T['edge_n'] = np.array([len(e.line.coords) for e in ed], np.uint16); T['edge_p'] = np.array([p for e in ed for p in e.line.simplify(.1).coords] if False else [p for e in ed for p in e.line.coords], np.float32)
    T['node_p'] = np.array([(net.nodes[n]['x'], net.nodes[n]['z']) for n in nl], np.float32)
    kinds = sorted({n['kind'] for n in net.nodes.values()}); T['node_k'] = np.array([kinds.index(net.nodes[n]['kind']) for n in nl], np.uint8)
    (OUT / 'traffic.bin').write_bytes(pack(T)); (OUT / 'people.bin').write_bytes(pack(people.people(R, G, W)))
    sig = [dict(n=ni[n], ph={str(ei[i]): p for i, p in net.nodes[n]['phase'].items()}, walk=net.nodes[n]['walk'], cy=net.nodes[n]['cycle'], sh=net.nodes[n]['shift']) for n in nl if net.nodes[n]['kind'] == 'signal']
    H = [[round(height(-HALF + i * CELL, -HALF + j * CELL), 3) for i in range(97)] for j in range(97)]
    rail = R['rail']; r3 = lambda v: [round(float(t), 3) for t in v]
    st = [dict(s, sec=[r3(q) for q in s['sec']], piers=[r3(q) for q in s['piers']]) if s['kind'] != 'rail' else dict(s, piers=[r3(q) for q in s['piers']], gaps=r3(s['gaps'])) for s in S]
    si = {}
    for k, n, e in W['signals']: x, z = W['props'][k][1:3]; si['%.1f,%.1f' % (round((x + HALF) % CH * Q) / Q + (x + HALF) // CH * CH - HALF, round((z + HALF) % CH * Q) / Q + (z + HALF) // CH * CH - HALF)] = [ni[n], ei[e]]
    meta = dict(name='Eastmere', half=HALF, H=H, mats=MATS, kinds=KINDS, names=nm, classes=cl, nodekinds=kinds, signals=sig, sigprops=si, structures=st, land=W['land'], zebra=[[ei[i], round(d, 2)] for i, d in W['zebra']],
                stops=[[round(x, 1), round(z, 1), s, ei[e], round(d, 1)] for x, z, s, e, d in W['stops']], rings=[dict(x=round(r['x'], 1), z=round(r['z'], 1), R=r['R'], name=r['name']) for r in R['rings']],
                rail=[r3(p) for p in rail.simplify(.02).coords], stations=[round(s, 1) for s in R['stations']], tunnel=dict(x=-700, z=0),
                hw=[dict(name=h.name, line=[r3((*h.line.interpolate(d).coords[0], h.y(d))) for d in np.linspace(0, h.L, int(h.L / 8) + 1)]) for h in (R['cross'], R['wend'])])
    (OUT / 'city.json').write_text(json.dumps(meta, separators=(',', ':')))
    print('squares', len(index), 'total MB', round(total / 1e6, 2), 'largest KB', max(index) // 1000, 'traffic KB', (OUT / 'traffic.bin').stat().st_size // 1000, 'meta KB', (OUT / 'city.json').stat().st_size // 1000)

def painter(im):
    """Fills shapes on a picture at one pixel a metre, leaving their holes alone."""
    from PIL import Image, ImageDraw
    d = ImageDraw.Draw(im); T = lambda c, a=0, b=0: [(x + HALF - a, z + HALF - b) for x, z in c]
    def P(g, c):
        for p in sorted(polys(g), key=lambda p: -p.area):
            if not len(p.interiors): d.polygon(T(p.exterior.coords), fill=c); continue
            x0, z0, x1, z1 = p.bounds; a, b = int(x0 + HALF), int(z0 + HALF); m = Image.new('L', (int(x1 - x0) + 3, int(z1 - z0) + 3), 0); q = ImageDraw.Draw(m); q.polygon(T(p.exterior.coords, a, b), fill=255)
            for h in p.interiors: q.polygon(T(h.coords, a, b), fill=0)
            im.paste(Image.new('RGB', m.size, c), (a, b), m)
    return P

def street_map(R, G, W):
    """The map you open in the game."""
    from PIL import Image, ImageDraw
    im = Image.new('RGB', (HALF * 2, HALF * 2), (226, 232, 206)); d = ImageDraw.Draw(im); P = painter(im); T = lambda c: [(x + HALF, z + HALF) for x, z in c]; wet = (150, 201, 226); green = (190, 220, 158)
    col = dict(garden=(236, 232, 222), park=green, yard=(226, 222, 214), path=(238, 228, 200), plaza=(240, 232, 216), water=wet, runway=(176, 180, 190), meadow=(214, 226, 184), verge=(206, 222, 174), ballast=(214, 208, 200), marsh=(200, 218, 178), sand=(246, 230, 188), shoreline=(240, 220, 172)); P(G['water'], wet)
    for m, g in sorted(W['ground'], key=lambda m: -m[1].area): P(g, col[m])
    for b in W['b']: P(place.rect(b[1], b[2], b[3], -b[4] / 2, b[4] / 2, -b[5], 0), (232, 206, 178) if b[0] in (2, 3) else (214, 206, 196))
    for l in W['land']:
        for f in l['foot']:
            if l['kind'] not in ('runway', 'hill'): P(Polygon(f), (196, 178, 208))
    paint = {'hw': (240, 140, 92), 'slip': (240, 140, 92), 'ring2': (240, 140, 92), 'ring1': (255, 214, 104), 'A': (255, 214, 104), 'B': (255, 238, 170)}; order = ['S', 'O', 'L', 'B', 'A', 'ring1', 'slip', 'ring2', 'hw']; E = sorted(R['net'].edges.values(), key=lambda e: order.index(e.cls))
    for e in E: P(e.line.buffer(max(e.c['w'] / 2, 4) + 1.6), (176, 170, 164))
    for n in R['net'].nodes.values():
        if n['kind'] == 'dead': d.ellipse((n['x'] + HALF - 9, n['z'] + HALF - 9, n['x'] + HALF + 9, n['z'] + HALF + 9), fill=(255, 255, 255))
    for e in E: P(e.line.buffer(max(e.c['w'] / 2, 4)), paint.get(e.cls, (255, 255, 255)))
    L = T(R['rail'].coords); d.line(L, fill=(110, 110, 120), width=7)
    for k in np.arange(0, R['rail'].length, 24): d.line(T(list(R['rail'].interpolate(t).coords)[0] for t in (k, k + 11)), fill=(250, 250, 250), width=4)
    im = im.resize((HALF * 4 // 3, HALF * 4 // 3), Image.LANCZOS); im.save(OUT / 'map.webp', quality=82, method=6); print('map KB', (OUT / 'map.webp').stat().st_size // 1000, im.size)

def overview(R, G, W):
    from PIL import Image, ImageDraw
    S_ = 6144; im = Image.new('RGB', (S_, S_), (120, 140, 86)); d = ImageDraw.Draw(im); T = lambda c: [(x + HALF, z + HALF) for x, z in c]
    col = dict(garden=(112, 132, 84), park=(98, 138, 72), yard=(150, 147, 138), path=(172, 160, 130), plaza=(170, 164, 154), water=(62, 92, 110), runway=(78, 80, 84), meadow=(118, 140, 82), verge=(108, 134, 78), ballast=(112, 102, 92), marsh=(116, 126, 76), sand=(206, 184, 136), shoreline=(190, 168, 124))
    P = painter(im)
    P(G['water'], (62, 92, 110))
    for m, g in sorted(W['ground'], key=lambda m: -m[1].area):
        P(g, col[m])
    for e in R['net'].edges.values(): P(e.line.buffer(e.c['w'] / 2 + e.c['pave']), (158, 154, 147))
    for n in R['net'].nodes.values():
        if n['kind'] == 'dead': d.ellipse((n['x'] + HALF - 10, n['z'] + HALF - 10, n['x'] + HALF + 10, n['z'] + HALF + 10), fill=(84, 85, 88))
    for e in R['net'].edges.values(): P(e.line.buffer(e.c['w'] / 2 + (.8 if e.cls == 'hw' else 0)), (84, 85, 88))
    roof = {0: (92, 88, 92), 1: (134, 82, 64), 2: (98, 92, 90), 3: (104, 84, 74), 4: (120, 118, 114), 5: (128, 128, 128), 6: (134, 130, 124), 7: (110, 122, 132), 8: (140, 146, 150), 9: (112, 96, 84), 10: (110, 106, 100), 11: (150, 96, 74), 12: (176, 172, 164), 13: (120, 130, 140), 14: (150, 146, 138)}
    for b in W['b']: P(place.rect(b[1], b[2], b[3], -b[4] / 2, b[4] / 2, -b[5], 0), roof[b[0]])
    for l in W['land']:
        for f in l['foot']:
            if l['kind'] not in ('runway', 'hill'): P(Polygon(f), (170, 172, 176))
    d.line(T(R['rail'].coords), fill=(96, 76, 66), width=9)
    im = im.resize((3072, 3072), Image.LANCZOS); im.save(OUT / 'overview.webp', quality=76, method=6); print('overview KB', (OUT / 'overview.webp').stat().st_size // 1000)

def stamp():
    """A version for the data, from its contents, so browsers keep the city until it really changes."""
    import hashlib
    h = hashlib.sha1()
    for f in sorted(OUT.iterdir()):
        if f.name != 'city.json': h.update(f.name.encode() + f.read_bytes())
    m = json.loads((OUT / 'city.json').read_text()); m.pop('v', None); h.update(json.dumps(m).encode()); m['v'] = h.hexdigest()[:10]; (OUT / 'city.json').write_text(json.dumps(m, separators=(',', ':'))); print('version', m['v'])
