"""Puts every building, tree, lamp post and parked car down. Each one is only placed if its footprint is free, so nothing can overlap."""
import math, random
from collections import defaultdict
import numpy as np, shapely
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely import affinity
from roads import ZONES, EDGE, HALF, style_at, spline
from geo import polys, lines
from net import CLASSES

rnd = random.Random(20261228)
VIC, SEMI, SHOP, PUB, SLAB, TOWER, FLATS, OFFICE, SHED, POSTWAR, GARAGE, BUNGALOW, VILLA, SKY, DECO = range(15)
STOREY = {VIC: 3.0, SEMI: 2.8, SHOP: 3.3, PUB: 3.6, SLAB: 2.8, TOWER: 2.8, FLATS: 3.0, OFFICE: 3.9, SHED: 7.0, POSTWAR: 2.7, GARAGE: 2.5, BUNGALOW: 3.2, VILLA: 3.3, SKY: 3.9, DECO: 3.4}

SCHOOLS = 'Alder Kestrel Lantern Mallow Osprey Quarry Linden Heron Saffron Tidewell Rowan Bluebell Copperfield Lapwing Marlow Juniper Skylark Bramble Fernhill Kingfisher Larkspur Thistle Orchard Willowmere Hazel Primrose Starling Foxglove Cobbler Wren Meadowsweet Chandler'.split()

SHORE0, SHORE1 = 2430, 2500           # where the beach starts to slope, and where it meets the sea

def rect(x, z, ang, x0, x1, y0, y1):
    """Rectangle in a building's own frame: x to its right as you face the front, y outwards from the front wall."""
    ox, oz = math.cos(ang), math.sin(ang); rx, rz = -oz, ox      # out of the front, and along it
    return Polygon([(x + rx * a + ox * b, z + rz * a + oz * b) for a, b in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))])

class Space:
    """What is already standing where."""
    def __init__(s): s.g = defaultdict(list); s.n = 0
    def cells(s, b): return ((i, j) for i in range(int(b[0] // 24), int(b[2] // 24) + 1) for j in range(int(b[1] // 24), int(b[3] // 24) + 1))
    def add(s, p, kind='body'):
        for c in s.cells(p.bounds): s.g[c].append((p, kind))
        s.n += 1
    def free(s, p, kinds=None, gap=0.0):
        q = p.buffer(gap) if gap > 0 else p; b = q.bounds
        for c in s.cells(b):
            for o, k in s.g[c]:
                if kinds and k not in kinds: continue
                ob = o.bounds
                if ob[0] < b[2] and ob[2] > b[0] and ob[1] < b[3] and ob[3] > b[1] and q.intersects(o) and q.intersection(o).area > .004: return False
        return True

def place(R, G, solids):
    net = R['net']; sp = Space(); W = dict(b=[], props=[], walls=[], marks=[], ground=[], land=[], trees=[])
    road, water = G['road'], G['water']
    for k, p, y0, y1 in solids: sp.add(p, 'body')
    rail = R['rail']; railband = rail.buffer(6.2, cap_style='flat'); sp.add_line = None
    noroad = unary_union([road, G['solid'], G['hole']]); shapely.prepare(noroad)
    elev = unary_union([G['deckzone'].buffer(1.0)])
    def body(p, gap=0): return sp.free(p, ('body',), gap)

    # ---------- the big places ----------
    def mat(m, poly): W['ground'].append([m, poly])
    def land(kind, x, z, ang=0, foot=None, name=None, **k):
        W['land'].append(dict(kind=kind, x=round(x, 2), z=round(z, 2), ang=round(ang, 4), name=name, **k))
        W['land'][-1]['foot'] = [[[round(a, 2), round(b, 2)] for a, b in list(f.exterior.coords)[:-1]] for f in (foot or [])]
        for f in (foot or []):
            assert not noroad.intersects(f), ('landmark on a road', kind, name); assert body(f), ('landmark overlaps', kind, name); sp.add(f, 'body')
    def disc(x, z, r): return Point(x, z).buffer(r, quad_segs=12)
    zone = {k: z.difference(unary_union([noroad.buffer(1.5), R['hwland']])) for k, z in ZONES.items()}
    zone = {k: max(polys(z), key=lambda p: p.area) for k, z in zone.items()}
    ell = lambda x, z, a, b, n=64: Polygon([(x + a * math.cos(2 * math.pi * i / n), z + b * math.sin(2 * math.pi * i / n)) for i in range(n)])
    # stadium
    sx, sz = -345, -430; foot = ell(sx, sz, 104, 126); land('stadium', sx, sz, 0, [foot], 'Mere Stadium', a=104, b=126, h=38)
    plaza = ell(sx, sz, 150, 172).intersection(zone['stadium']); mat('plaza', plaza); mat('park', zone['stadium'].difference(plaza))
    # the big park: lake, hill, bandstand, cafe, paths
    lake = spline([(980, -1180), (1080, -1290), (1230, -1260), (1330, -1310), (1440, -1200), (1370, -1080), (1210, -1070), (1120, -1010), (1000, -1050), (980, -1180)], step=8); lake = Polygon(lake.coords).buffer(4).buffer(-4).simplify(.05)
    P = zone['park']; hill = dict(x=1740, z=-1150, r=135, h=24)
    ring = lake.buffer(9).buffer(-.1); paths = [lake.buffer(11).difference(lake.buffer(7.5))]
    for pts in ([(705, -1140), (850, -1120), (975, -1130)], [(1445, -1190), (1560, -1210), (1600, -1290), (1760, -1320), (1900, -1290), (1992, -1200)], [(1210, -1062), (1215, -950), (1190, -838)], [(1230, -1268), (1210, -1360), (1240, -1442)],
                [(1190, -900), (1450, -950), (1580, -990), (1740, -985), (1890, -1030), (1935, -1150), (1900, -1290)], [(705, -900), (900, -930), (1100, -990)], [(720, -1430), (850, -1300), (985, -1200)]):
        paths.append(LineString(spline(pts).coords).buffer(1.8))
    pathp = unary_union(paths).difference(lake.buffer(.5)).intersection(P)
    mat('water', lake); W['lakes'] = [lake]; mat('path', pathp); mat('park', P.difference(unary_union([lake, pathp]))); sp.add(lake, 'body')
    land('hill', **{k: hill[k] for k in ('x', 'z')}, r=hill['r'], h=hill['h'], name='Lookout Hill'); sp.add(disc(hill['x'], hill['z'], hill['r'] * .985), 'hill')
    land('bandstand', 850, -1010, 0, [disc(850, -1010, 5.5)], 'Fallow Park Bandstand'); land('cafe', 1262, -1012, .2, [rect(1262, -1012, .2, -9, 9, -7, 0)], 'Lakeside Cafe')
    # the port: cranes on the quay, containers and warehouses
    D = zone['docks'].union(ZONES['docks'].difference(unary_union([noroad.buffer(1.5), R['hwland']]))); D = unary_union([p for p in polys(D)]).difference(water); mat('yard', D)
    for i, x in enumerate((-860, -780, -700, -620, -540)): land('crane', x, 2487, 0, [rect(x, 2487, math.pi / 2, -7, 7, -5, 5)], 'Mere Port' if i == 2 else None)
    for gx in range(-880, -470, 34):
        for gz in range(2300, 2470, 24):
            f = rect(gx + 12, gz + 6, 0, -10, 10, -12.4, 0)
            if rnd.random() < .5 and D.contains(f.buffer(2)) and body(f, 1): land('containers', gx + 12, gz + 6, 0, [f], None, seed=rnd.randrange(999))
    # the beach: a promenade, flat sand, then a slope into the sea; the pier; the big wheel
    BZ = ZONES['beach'].difference(unary_union([noroad, R['hwland']])).difference(water); wet = box(-440, SHORE1, 880, 2620)
    prom, flat, slope = BZ.intersection(box(-440, 2085, 880, 2272)), BZ.intersection(box(-440, 2272, 880, SHORE0)), box(-440, SHORE0, 880, SHORE1)
    wheel_pad = box(560, 2272, 680, 2330); mat('plaza', prom.union(wheel_pad)); mat('sand', flat.difference(wheel_pad)); mat('shoreline', slope); W['wet'] = wet
    land('wheel', 620, 2301, 0, [rect(620, 2301, 0, -22, 22, -8, 8)], 'Eastmere Wheel', r=52)
    land('pier', 210, 2425, 0, None, 'Strand Pier', w=26, d=190); land('beach', -120, 2340, 0, None, 'Strand Beach'); land('beach', 420, 2350, 0, None, None)
    # airport
    A = zone['airport'].difference(G['water']); run = box(1010, 2368, 2700, 2412); taxi = unary_union([box(1060, 2322, 2650, 2338), box(1060, 2322, 1080, 2370), box(2630, 2322, 2650, 2370), box(1840, 2322, 1860, 2370)]); apron = box(1330, 2205, 2180, 2322)
    hard = unary_union([taxi, apron]).difference(run); mat('runway', run); mat('yard', hard.intersection(A)); mat('park', A.difference(unary_union([run, hard]))); sp.add(run, 'body'); sp.add(taxi, 'body')
    land('runway', 1855, 2390, 0, None, None, w=1690, d=44); land('terminal', 1700, 2228, math.pi / 2, [rect(1700, 2228, math.pi / 2, -95, 95, -46, 0)], 'Eastmere City Airport')
    land('atc', 1885, 2215, 0, [disc(1885, 2215, 7)], 'Control tower')
    for x in (1980, 2050, 2120): land('hangar', x, 2240, math.pi / 2, [rect(x, 2240, math.pi / 2, -28, 28, -44, 0)], None)
    for x in (1625, 1675, 1725, 1775): land('plane', x, 2262, -math.pi / 2, [rect(x, 2262, -math.pi / 2, -19, 19, -20, 20)], None, seed=rnd.randrange(99))
    # market, church green, gasholders, common, marsh
    M = zone['market']; mat('plaza', M); land('market', 320, 180, -math.pi / 2, [rect(320, 180, -math.pi / 2, -46, 46, -22, 22)], 'Wendgate Market')
    for i in range(22):
        for r, z in enumerate((118, 244)):
            x = 192 + i * 12; f = rect(x, z, -math.pi / 2, -1.7, 1.7, -1.3, 1.3)
            if M.contains(f.buffer(2)): W['props'].append(('stall', x, z, -math.pi / 2, rnd.randrange(250))); sp.add(f, 'body')
    g = zone['green']; p1 = unary_union([LineString([(-2560, 1510), (-2230, 1510)]).buffer(1.6), LineString([(-2395, 1400), (-2395, 1620)]).buffer(1.6), disc(-2395, 1510, 26)]).intersection(g); mat('path', p1); mat('park', g.difference(p1))
    land('church', -2395, 1510, math.pi, [rect(-2395, 1510, math.pi, -8, 8, -17, 17)], "St Orrin's Church")
    g = zone['gasworks']; mat('yard', g)
    for x, z, r in ((-1350, -690, 28), (-1270, -640, 32), (-1340, -585, 24)): land('gasholder', x, z, 0, [disc(x, z, r + 1.5)], 'Tallow Gasholders' if r == 32 else None, r=r, h=r * 1.25)
    g = zone['common']; pond = ell(1700, 490, 42, 24, 32); W['lakes'].append(pond); mat('water', pond); p1 = unary_union([LineString([(1420, 470), (1640, 445), (1960, 480)]).buffer(1.6), pond.buffer(6).difference(pond.buffer(3))]).intersection(g).difference(pond); mat('path', p1); mat('park', g.difference(unary_union([pond, p1]))); sp.add(pond, 'body')
    g = zone['marsh']; ponds = unary_union([ell(-790, -2010, 60, 44, 32), ell(-745, -1850, 48, 70, 32), ell(-800, -1720, 52, 38, 32)]); W['lakes'] += polys(ponds); boards = LineString(spline([(-890, -2120), (-850, -1930), (-835, -1800), (-705, -1740), (-660, -1650)]).coords).buffer(1.5).intersection(g).difference(ponds)
    mat('water', ponds.intersection(g)); mat('path', boards); mat('marsh', g.difference(unary_union([ponds, boards]))); sp.add(ponds, 'body')
    W['lakes'] = [l.intersection(ZONES['marsh']) if ZONES['marsh'].intersects(l) else l for l in W['lakes']]
    # stations stand beside the viaduct at three main roads
    stations = []
    for col, nm in (('B', 'Globe Cross'), ('D', 'Wendgate'), ('G', 'Fallow Lane')):
        cand = [e for e in net.edges.values() if e.tag == 'main' and e.cls == 'A' and e.line.intersects(rail) and abs(e.line.intersection(rail).x - R['pos'][col + '45'][0]) < 160]
        p = cand[0].line.intersection(rail); s = rail.project(p); done = False
        for off in (34, -34, 40, -40, 48, -48):
            for side in (1, -1):
                q = rail.interpolate(s + off); a = rail.interpolate(s + off - 1); b = rail.interpolate(s + off + 1); th = math.atan2(b.y - a.y, b.x - a.x); an = th + side * math.pi / 2
                x, z = q.x + math.cos(an) * 19.5, q.y + math.sin(an) * 19.5; f = rect(x, z, an, -11, 11, -11, 0)
                if not done and not noroad.intersects(f.buffer(.5)) and body(f): land('station', x, z, an, [f], nm + ' Station'); done = True
        assert done, nm
        mid = s + (95 if off > 0 else -95); q = rail.interpolate(mid); a = rail.interpolate(mid - 1); b = rail.interpolate(mid + 1)
        stations.append(mid); land('platform', q.x, q.y, math.atan2(b.y - a.y, b.x - a.x), None, None, s=round(mid, 1), len=130)
    R['stations'] = stations

    # ---------- blocks between the streets ----------
    river_walk = unary_union([G['river'].buffer(6), G['canal'].buffer(4.5)]).difference(unary_union([G['water'], noroad])).intersection(box(-EDGE, -EDGE, EDGE, 2470))
    used = [road, G['solid'], G['hole'], R['hwland'], water, railband, river_walk] + [m[1] for m in W['ground']]
    city = box(-EDGE, -EDGE, EDGE, EDGE).difference(unary_union(used)); blocks = [p for p in polys(city.buffer(-1).buffer(1))]
    W['walk'] = river_walk; front_kinds = defaultdict(int); blockinfo = []
    edge_near = lambda p, d: min(((e.line.distance(p), e.id) for e in net.near(p, d)), default=(99, None))
    def add_b(kind, x, z, ang, w, d, st, seed, run, garden=0, f=0, flags=0):
        W['b'].append((kind, x, z, ang, w, d, st, seed, run, garden, f, flags)); sp.add(rect(x, z, ang, -w / 2, w / 2, -d, 0), 'body')
        front_kinds[kind] += 1
    runid = [0]
    edgewall = Polygon([(-EDGE, -EDGE), (EDGE, -EDGE), (EDGE, EDGE), (-EDGE, EDGE)])
    towers_left = [('needle', 'The Needle', 21, 262), ('twist', 'Corkscrew Tower', 20, 188), ('steps', 'The Ledger', 24, 214), ('twin', 'Gemini House', 17, 150), ('drum', 'Drum Point', 21, 128)]
    outer = []
    for bi, B in enumerate(sorted(blocks, key=lambda p: (round(p.centroid.x), round(p.centroid.y)))):
        if B.area < 60: mat('garden', B); continue
        c = B.representative_point()
        if B.area > 900000 or max(abs(B.bounds[0]), abs(B.bounds[1]), abs(B.bounds[2]), abs(B.bounds[3])) >= EDGE - 1: mat('meadow', B); outer.append(B); continue
        blocks_whole = B; style = style_at(c)[0]; shapely.prepare(B); inner = B.buffer(-.3); shapely.prepare(inner)
        if B.area < 900: mat('park', B); blockinfo.append((B, 'pocket')); continue
        roll = rnd.random()
        # some blocks are something else entirely
        if style in ('terrace', 'semis', 'estate', 'suburb') and 4500 < B.area < 16000 and roll < .05:
            path = LineString([B.centroid, B.exterior.interpolate(0)]).buffer(1.4).intersection(B); mat('path', path); mat('park', B.difference(path)); blockinfo.append((B, 'park')); continue
        if style in ('terrace', 'estate', 'suburb') and 7000 < B.area and roll > .965:
            mr = B.minimum_rotated_rectangle; co = list(mr.exterior.coords); a = max(((math.dist(co[i], co[i + 1]), i) for i in range(2)))[1]; th = math.atan2(co[a + 1][1] - co[a][1], co[a + 1][0] - co[a][0])
            cp = B.centroid; f = rect(cp.x, cp.y, th + math.pi / 2, -24, 24, -9, 9)
            if inner.buffer(-3).contains(f) and body(f, 2):
                land('school', cp.x, cp.y, th + math.pi / 2, [f], SCHOOLS[sum(l['kind'] == 'school' for l in W['land']) % len(SCHOOLS)] + ' Community Hall' if rnd.choice('abcdef') else '', w=48, d=18); mat('yard', B); blockinfo.append((B, 'school')); W['walls'].append(('rail', [tuple(p) for p in B.buffer(-.4).exterior.simplify(.1).coords])); continue
        ext = B.exterior.simplify(.22); pts = list(ext.coords)
        if ext.is_ccw: pts = pts[::-1]                # now the inside is always on the same hand
        segs = []
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            L = math.hypot(x1 - x0, z1 - z0)
            if L < 5: continue
            t = ((x1 - x0) / L, (z1 - z0) / L); out = (-t[1], t[0]); m = Point((x0 + x1) / 2 + out[0] * 2, (z0 + z1) / 2 + out[1] * 2)
            if B.contains(m): out = (t[1], -t[0]); m = Point((x0 + x1) / 2 + out[0] * 2, (z0 + z1) / 2 + out[1] * 2)
            dist, id = edge_near(m, 16); cls = net.edges[id].cls if id else None
            if cls in ('hw', 'slip', 'ring2', 'ring1'): cls = None
            if id and dist > net.edges[id].c['w'] / 2 + net.edges[id].c['pave'] + 3: cls = None
            segs.append(dict(p=(x0, z0), t=t, out=out, L=L, cls=cls, ang=math.atan2(out[1], out[0])))
        plots = []
        def try_house(g, s, w, d, f, kind, st, run, flags, gardens, seedless=False, gap=0.0):
            x = g['p'][0] + g['t'][0] * (s + w / 2) - g['out'][0] * f; z = g['p'][1] + g['t'][1] * (s + w / 2) - g['out'][1] * f; a = g['ang']
            bd = rect(x, z, a, -w / 2 + .02, w / 2 - .02, -d, 0); whole = rect(x, z, a, -w / 2 + .05, w / 2 - .05, -d, f - .35 if f > .4 else -.05)
            if not inner.contains(whole) and not B.buffer(.05).contains(whole): return False
            if not sp.free(whole if f > .4 else bd, ('body', 'plot'), gap) : return False
            gd = 0
            for q in gardens:
                r = rect(x, z, a, -w / 2 + .05, w / 2 - .05, -d - q, -d - .05)
                if B.contains(r) and sp.free(r, ('body', 'plot')): gd = q; break
            add_b(kind, x, z, a, w, d, st, rnd.randrange(65536), run, gd, f, flags)
            if gd: sp.add(rect(x, z, a, -w / 2 + .05, w / 2 - .05, -d - gd, -d - .05), 'plot')
            if f > .4: sp.add(rect(x, z, a, -w / 2 + .05, w / 2 - .05, .02, f), 'plot')
            plots.append(rect(x, z, a, -w / 2 - .06, w / 2 + .06, -d, f + 1)); return True
        def row(g, kind, wf, d, f, stf, gardens, runlen, gapf, corner=False, gap=0.0):
            """A line of buildings along one side of a block."""
            s = .5 if kind == SHOP else 1.0; n = 0; left = 0; run = None; prev = False
            while s < g['L'] - 3:
                if left == 0: left = runlen(); runid[0] += 1; run = runid[0]; st = stf(); prev = False; kk = kind
                w = wf(run); use, uw, ud, ust = kind, w, d, st
                if corner and (s < 3 or s > g['L'] - 2 * w - 1) and kind in (VIC, POSTWAR):
                    r = rnd.random()
                    if r < .2 : use, uw, ud, ust = SHOP, 6.2, 9.5, 2
                    elif r < .27: use, uw, ud, ust = PUB, 10.5, 11, 3
                uf = f if use == kind else 0.0
                if try_house(g, s, uw, ud, uf, use, ust, run, 1 if prev else 0, gardens, gap=gap):
                    if prev:
                        o = W['b'][-2]; W['b'][-2] = o[:11] + (o[11] | 2,)
                    s += uw; n += 1; prev = True; left -= 1
                    if left == 0: s += gapf()
                else: s += 1.0; prev = False; left = left if left else 0
            return n
        G1 = (13, 11, 9, 7.5, 6, 4.5, 3)
        segs.sort(key=lambda g: ({'A': 0, 'B': 1}.get(g['cls'], 2), -g['L']))
        ground_m = 'garden'; wallkind = 'brick'
        if style in ('terrace', 'semis', 'mixed', 'estate', 'newbuild', 'suburb'):
            for g in segs:
                if g['cls'] == 'A' and rnd.random() < .78 or g['cls'] == 'B' and rnd.random() < .26 or style == 'mixed' and g['cls'] and rnd.random() < .5:
                    row(g, SHOP, lambda r: 5.6 + (r * 37 % 10) * .13, 11, 0, lambda: 3 if rnd.random() < .75 else 2, (6, 4, 2.5), lambda: rnd.randint(6, 14), lambda: rnd.choice([1.6, 2.4, 3.4])); g['done'] = True
        if style in ('terrace', 'mixed'):
            post = rnd.random() < .13
            for g in segs:
                if g.get('done') or g['cls'] is None: continue
                if post: row(g, POSTWAR, lambda r: 5.4, 8.2, 3.4, lambda: rnd.choice([2, 2, 3]), G1, lambda: rnd.randint(5, 9), lambda: rnd.uniform(1.6, 5), True)
                else: row(g, VIC, lambda r: 4.7 + (r * 53 % 10) * .07, 8.6, 2.3, lambda: 3 if rnd.random() < .16 else 2, G1, lambda: rnd.randint(8, 18), lambda: rnd.choice([1.3, 1.3, 2.6]), True)
        elif style == 'semis':
            for g in segs:
                if g.get('done') or g['cls'] is None: continue
                row(g, SEMI, lambda r: 6.4, 8.8, 5.6, lambda: 2, G1 + (2,), lambda: 2, lambda: 2.9)
        elif style in ('suburb', 'villas'):
            wallkind = 'hedge' if style == 'villas' or rnd.random() < .4 else None
            for g in segs:
                if g.get('done') or g['cls'] is None: continue
                if style == 'villas': row(g, VILLA, lambda r: 13.5 + r % 4, 11, 7.0, lambda: 2, (14, 11, 8, 5, 3), lambda: 1, lambda: rnd.uniform(4, 8))
                else: row(g, BUNGALOW, lambda r: 9.5 + r % 4 * .8, 9.5, 5.6, lambda: 1 if rnd.random() < .72 else 2, (13, 10, 7, 5, 3), lambda: 1, lambda: rnd.uniform(2.6, 4.4))
        elif style in ('estate', 'newbuild', 'industrial', 'downtown', 'midtown'):
            mr = B.minimum_rotated_rectangle; co = list(mr.exterior.coords); a = max(((math.dist(co[i], co[i + 1]), i) for i in range(2)))[1]; th = math.atan2(co[a + 1][1] - co[a][1], co[a + 1][0] - co[a][0]); cp = B.centroid
            R2 = B.length / 2
            def scatter(kind, w, d, stf, margin, gap, tries, most, turn=0):
                n = 0
                for _ in range(tries):
                    if n >= most: break
                    u, v = (rnd.random() - .5) * R2, (rnd.random() - .5) * R2 * .7; x = cp.x + u * math.cos(th) - v * math.sin(th); z = cp.y + u * math.sin(th) + v * math.cos(th); an = th + math.pi / 2 * (1 + 2 * rnd.randint(0, 1)) + (math.pi / 2 if rnd.random() < turn else 0)
                    f = rect(x, z, an, -w / 2, w / 2, -d, 0)
                    if B.contains(f.buffer(margin)) and sp.free(f.buffer(gap), ('body', 'plot')): runid[0] += 1; add_b(kind, x, z, an, w, d, stf(), rnd.randrange(65536), runid[0], 0, margin); plots.append(f); n += 1
                return n
            if style == 'estate':
                ground_m = 'park'; wallkind = None
                scatter(TOWER, 21, 21, lambda: rnd.randint(12, 21), 7, 15, 30, 1 if rnd.random() < .5 else 0)
                for w in (58, 44, 32): scatter(SLAB, w, 11, lambda: rnd.randint(4, 6), 5, 13, 45, 4, .35)
                scatter(GARAGE, 15, 5.5, lambda: 1, 2.5, 5, 14, 2, .5)
            elif style == 'newbuild':
                ground_m = 'park'; wallkind = 'hedge'
                for g in segs:
                    if g.get('done'): continue
                    if g['L'] > 24: row(g, FLATS, lambda r: 21 + r % 4 * 3, 13.5, 3.5, lambda: rnd.randint(5, 9), (0,), lambda: 1, lambda: rnd.uniform(6, 10), gap=5.0)
                scatter(FLATS, 24, 14, lambda: rnd.randint(4, 7), 5, 13, 25, 2, .4)
            elif style == 'industrial':
                ground_m = 'yard'; wallkind = 'palisade'
                for w, d in ((44, 34), (32, 26), (24, 18)): scatter(SHED, w, d, lambda: 1, 6, 9, 45, 3, .4)
            else:
                ground_m = 'plaza'; wallkind = None
                for k, (kd, nm, r, h) in enumerate(towers_left):
                    x, z = cp.x, cp.y; f = rect(x, z, th, -r, r, -r, r)
                    if B.contains(f.buffer(5)) and body(f, 6): land(kd, x, z, th, [f], nm, r=r, h=h); plots.append(f); towers_left.pop(k); break
                # the closer to the middle, the taller
                near = 1 - min(1, math.hypot(cp.x - 640, cp.y - 1560) / 820) if style == 'downtown' else 0
                tall = lambda: int(8 + near * 40 * (.35 + .65 * rnd.random() ** .7) + rnd.randint(0, 6))
                if style == 'downtown':
                    for w, d in ((36, 32), (30, 28), (26, 24)): scatter(SKY, w, d, tall, 3.5, 7, 60, 4, .3)
                    for g in segs:
                        if g['cls'] and g['L'] > 26: row(g, SKY if near > .3 and rnd.random() < .5 else DECO, lambda r: 20 + r % 6 * 2, 18, 1.2, lambda: rnd.randint(4, 9) if near < .3 or rnd.random() < .6 else tall(), (0,), lambda: 1, lambda: rnd.uniform(3, 7), gap=2.5)
                else:
                    scatter(SKY, 26, 24, lambda: rnd.randint(9, 17), 4, 9, 30, 1, .4)
                    for g in segs:
                        if g['cls'] and g['L'] > 20: row(g, DECO if rnd.random() < .8 else OFFICE, lambda r: 16 + r % 6 * 2, 15, .8, lambda: rnd.randint(2, 6), (0,), lambda: rnd.randint(1, 3), lambda: rnd.uniform(3, 7), gap=0)
        # what is left behind the houses, if it is big, becomes a playing field, allotments or a green
        if ground_m == 'garden' and B.area > 9000:
            hollow = B.buffer(-5).difference(unary_union(plots).buffer(16) if plots else Point(0, 0)).buffer(-13).buffer(13)
            for hb in polys(hollow):
                if hb.area < 2600: continue
                mr = hb.minimum_rotated_rectangle; co = list(mr.exterior.coords); a = max(((math.dist(co[i], co[i + 1]), i) for i in range(2)))[1]; th = math.atan2(co[a + 1][1] - co[a][1], co[a + 1][0] - co[a][0]); cp = hb.representative_point(); cc = hb.centroid
                for w, d, k in ((96, 60, 'pitch'), (70, 44, 'pitch'), (46, 30, 'allot'), (30, 20, 'allot')):
                    ok = False
                    for q in (cc, cp):
                        f = rect(q.x, q.y, th + math.pi / 2, -w / 2, w / 2, -d / 2, d / 2)
                        if hb.contains(f) and sp.free(f, ('body', 'plot'), .5): land(k, q.x, q.y, th + math.pi / 2, None, None, w=w, d=d, seed=rnd.randrange(999)); sp.add(f, 'plot'); ok = True; break
                    if ok: break
                mat('park', hb); B0 = B; B = B.difference(hb)
        mat(ground_m, B); B = B if B.geom_type == 'Polygon' else max(polys(B), key=lambda p: p.area); blockinfo.append((B, style))
        B = blocks_whole
        # walls along the pavement wherever there is no building
        if wallkind and plots:
            line = B.buffer(-.22, join_style='mitre'); line = (max(polys(line), key=lambda p: p.area) if polys(line) else B).exterior.simplify(.05)
            for l in lines(line.difference(unary_union(plots).buffer(.02))):
                if l.length < 1.6: continue
                q = l.buffer(.13, cap_style='flat')
                if body(q): W['walls'].append((wallkind, [tuple(p) for p in l.coords])); sp.add(q, 'body')
    assert not towers_left, towers_left
    W['blocks'] = blockinfo; W['outer'] = outer
    mat('verge', R['hwland'].difference(unary_union([road, G['solid'], G['hole']]))); mat('path', river_walk.difference(unary_union([m[1] for m in W['ground'] if m[1].intersects(river_walk)] or [Point(0, 0)])).difference(R['hwland']).difference(railband))
    mat('ballast', railband.difference(unary_union([road, G['solid'], G['hole'], water, R['hwland']] + [m[1] for m in W['ground'] if m[0] != 'path' and m[1].intersects(railband)])))
    # nothing may be left without a surface
    rest = G['world'].difference(unary_union([road, G['solid'], G['hole'], water] + [m[1] for m in W['ground']]))
    mat('meadow', unary_union([p for p in polys(rest)]))
    W['space'] = sp; W['noroad'] = noroad; W['counts'] = dict(front_kinds)
    return W
