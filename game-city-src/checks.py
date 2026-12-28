"""Checks the finished city from the files the game loads (not from the plans they were made from).

A bot drives a car along every lane and through every turn; every solid thing is compared with everything near it.
Exits with an error if anything is wrong.   python3 checks.py"""
import gzip, json, math, pathlib, struct, sys, time
from collections import Counter, defaultdict
from multiprocessing import Pool
import numpy as np, shapely
from shapely import STRtree
from shapely.geometry import Point, Polygon, LineString, box
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

D = pathlib.Path(__file__).parent.parent / 'game-city' / 'data'; H = 3072; N = 24
RAD = dict(lamp=.12, hwlamp=.2, postbox=.3, bin=.32, phone=.5, bollard=.12, signal=.14, give=.06, stopsign=.06, speed=.06, noentry=.06, oneway=.06, plate=.1, beacon=.08, charger=.2, cabinet=.4, tree=.25, bigtree=.35, conifer=.25)
CROWN = dict(tree=1.9, bigtree=3.4, conifer=1.9)
def load(f):
    b = gzip.decompress((D / f).read_bytes()); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); o = 4 + n
    return {k: np.frombuffer(b, '<' + t, c, o + a) for k, (t, a, c) in h.items()}
def rects(x, z, ang, x0, x1, y0, y1):
    """Many rectangles at once: x along the front, y out of it."""
    ox, oz = np.cos(ang), np.sin(ang); rx, rz = -oz, ox
    P = np.stack([np.stack([x + rx * a + ox * b, z + rz * a + oz * b], -1) for a, b in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], 1); return P
def solids(ci, cj, kinds):
    c = load('%d_%d.bin' % (ci, cj)); o = np.array([-H + ci * 256, -H + cj * 256]); g, lab, crown = [], [], []
    if 'b_pos' in c:
        p = c['b_pos'].reshape(-1, 2) / 128 + o; a = c['b_a'].reshape(-1, 5); w, d = a[:, 1] / 100, a[:, 2] / 100
        P = rects(p[:, 0], p[:, 1], a[:, 0] / 65536 * 2 * np.pi, -w / 2 + .02, w / 2 - .02, -d + .02, 0 * d - .02); g += list(shapely.polygons(P)); lab += ['building'] * len(P)
    if 'c_pos' in c:
        p = c['c_pos'].reshape(-1, 2) / 128 + o; a = c['c_a'].reshape(-1, 2); P = rects(p[:, 0], p[:, 1], a[:, 0] / 65536 * 2 * np.pi, -.91, .91, -2.28, 2.28); g += list(shapely.polygons(P)); lab += ['parked car'] * len(P)
    if 'p_pos' in c:
        p = c['p_pos'].reshape(-1, 2) / 128 + o
        for (x, z), (k, a, v) in zip(p, c['p_k'].reshape(-1, 3)):
            k = kinds[k]; r = RAD.get(k)
            if k == 'busstop': g.append(Polygon(rects(np.array([x]), np.array([z]), np.array([a / 256 * 2 * math.pi]), -1.8, 1.8, -.7, .4)[0])); lab.append(k)
            elif k in ('bikes', 'bench'): g.append(Polygon(rects(np.array([x]), np.array([z]), np.array([a / 256 * 2 * math.pi]), -.9, .9, -.35, .35)[0])); lab.append(k)
            elif r: g.append(Point(x, z).buffer(r, quad_segs=3)); lab.append(k)
            if k in CROWN: crown.append((x, z, CROWN[k]))
    for k in ('l_brick', 'l_hedge', 'l_palisade', 'l_rail'):
        if k in c:
            for a in c[k].reshape(-1, 4) / 128: g.append(LineString([(a[0] + o[0], a[1] + o[1]), (a[2] + o[0], a[3] + o[1])]).buffer(.1, cap_style='flat')); lab.append('wall')
    return g, lab, crown
def structures(meta):
    """Solid parts of flyovers and the railway: piers and ramps; and the road strips up in the air or down in the cut."""
    g, lab, strips = [], [], []
    for s in meta['structures']:
        if s['kind'] == 'rail': P = np.array(s['piers']); R = rects(P[:, 0], P[:, 1], np.arctan2(P[:, 3], P[:, 2]), -4.7, 4.7, -.9, .9); g += list(shapely.polygons(R)); lab += ['rail pier'] * len(R); continue
        for x, z, dx, dz, y in s['piers']:
            for l in (-8, 8): g.append(Point(x + dz * l, z - dx * l).buffer(.85)); lab.append('pier')
        sec = s['sec']
        for a, b in zip(sec, sec[1:]): strips.append((Polygon([(a[0] + a[3] * 13.5, a[1] - a[2] * 13.5), (b[0] + b[3] * 13.5, b[1] - b[2] * 13.5), (b[0] - b[3] * 13.5, b[1] + b[2] * 13.5), (a[0] - a[3] * 13.5, a[1] + a[2] * 13.5)]), a[4], b[4]))
    for l in meta['land']:
        for f in l['foot']: g.append(Polygon(f)); lab.append(l['kind'])
    return g, lab, strips

def square(a):
    """One square: ground covers it exactly once; nothing solid overlaps; the bot's car fits everywhere it goes."""
    ci, cj, paths = a; meta = json.loads((D / 'city.json').read_text()); bad = []; x0, z0 = -H + ci * 256, -H + cj * 256; me = box(x0, z0, x0 + 256, z0 + 256)
    c = load('%d_%d.bin' % (ci, cj)); SG, SL, strips = structures(meta); near = [i for i, p in enumerate(SG) if p.intersects(me.buffer(40))]; area = 0; n = 0
    for k in c:
        if k[0] == 'g': v = c[k].reshape(-1, 2) / 128; t = v[c['i' + k[1:]].reshape(-1, 3)]; p, q_ = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; area += abs(p[:, 0] * q_[:, 1] - p[:, 1] * q_[:, 0]).sum() / 2
    wide = shapely.unary_union([Polygon([(s[0].exterior.coords[i]) for i in range(4)]).buffer(.5, join_style='mitre') for s in strips if s[0].intersects(me)] or [Point(0, 0)]) if area < 65535 else None
    if area > 65536 + 12: bad.append(('ground overlaps itself', ci, cj, round(area - 65536, 1)))
    if area < 65536 - 12:
        miss = 65536 - area; can = wide.intersection(me).area if wide else 0
        if miss > can * 1.04 + 40: bad.append(('hole in the ground', ci, cj, round(miss - can, 1)))
    g, lab, crowns = solids(ci, cj, meta['kinds']); own = len(g)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            if (di or dj) and 0 <= ci + di < N and 0 <= cj + dj < N:
                g2, l2, c2 = solids(ci + di, cj + dj, meta['kinds'])
                for p, l in zip(g2, l2):
                    if p.distance(me) < 32: g.append(p); lab.append(l)
    g += [SG[i] for i in near]; lab += [SL[i] for i in near]; tree = STRtree(g)
    # 1. solid against solid
    q = tree.query(g[:own], 'intersects') if own else np.zeros((2, 0), int)
    for i, j in q.T:
        if i == j or (j < own and j < i) or (lab[i] == lab[j] == 'wall'): continue
        ar = g[i].intersection(g[j]).area
        if ar > (.06 if 'wall' in (lab[i], lab[j]) else .03): bad.append(('overlap', lab[i], lab[j], round(g[i].centroid.x, 1), round(g[i].centroid.y, 1), round(ar, 2)))
    n += own
    for x, z, r in crowns:
        for j in tree.query(Point(x, z).buffer(r - .15)):
            if lab[j] == 'building' and g[j].distance(Point(x, z)) < r - .15: bad.append(('tree inside a building', round(x, 1), round(z, 1)))
    # 2. the bot
    tri = [];
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            if 0 <= ci + di < N and 0 <= cj + dj < N:
                e = load('%d_%d.bin' % (ci + di, cj + dj))
                for m in (0, 1):
                    if 'g%d' % m in e: v = e['g%d' % m].reshape(-1, 2) / 128 + [-H + (ci + di) * 256, -H + (cj + dj) * 256]; t = v[e['i%d' % m].reshape(-1, 3)]; t = t[(t[:, :, 0].min(1) < x0 + 262) & (t[:, :, 0].max(1) > x0 - 6) & (t[:, :, 1].min(1) < z0 + 262) & (t[:, :, 1].max(1) > z0 - 6)]; tri.append(t)
    surf = list(shapely.polygons(np.vstack(tri))) if tri else []; surf += [s[0] for s in strips if s[0].intersects(me.buffer(8))]; st = STRtree(surf)
    m = 0
    if len(paths):
        P = np.array([p[:2] for p in paths]); A = np.array([p[2] for p in paths]); raised = np.array([p[4] for p in paths]); R = rects(P[:, 0], P[:, 1], A, -.95, .95, -2.25, 2.25); m = len(P)
        pts = np.concatenate([R, (R + np.roll(R, 1, 1)) / 2], 1).reshape(-1, 2); hit = np.zeros(len(pts), bool); hit[st.query(shapely.points(pts), 'dwithin', distance=.12)[0]] = True
        for i in np.unique(np.where(~hit)[0] // 8): bad.append(('car leaves the road', paths[i][3], round(P[i][0], 1), round(P[i][1], 1)))
        cars = shapely.polygons(R)
        for i, j in tree.query(cars, 'intersects').T:
            if raised[i]: continue        # up on a flyover or down in the tunnel, where nothing on the ground can reach
            bad.append(('car hits', lab[j], paths[i][3], round(P[i][0], 1), round(P[i][1], 1)))
    return bad, n, m

def main():
    t0 = time.time(); meta = json.loads((D / 'city.json').read_text()); T = load('traffic.bin'); bad = []
    li = T['lane_i'].reshape(-1, 4); off = np.concatenate([[0], np.cumsum(T['lane_n'])]).astype(int); LP = T['lane_p'].reshape(-1, 2); lanes = [LP[off[i]:off[i + 1]] for i in range(len(li))]
    ti = T['turn_i'].reshape(-1, 6); tp = T['turn_p'].reshape(-1, 4, 2); edges = T['edge_i'].reshape(-1, 5); uo = np.concatenate([[0], np.cumsum(T['uturn_n'])]).astype(int); UP = T['uturn_p'].reshape(-1, 2); turns = []; u = 0
    for i in range(len(ti)):
        if ti[i, 3] == 3: turns.append(UP[uo[u]:uo[u + 1]]); u += 1
        else: s = np.linspace(0, 1, 15)[:, None]; b = tp[i]; turns.append((1 - s) ** 3 * b[0] + 3 * (1 - s) ** 2 * s * b[1] + 3 * (1 - s) * s * s * b[2] + s ** 3 * b[3])
    # every lane can be reached from every other lane
    r, c = list(ti[:, 0]), list(ti[:, 1]); by = defaultdict(list)
    for i, l in enumerate(li): by[(l[0], l[1])].append(i)
    for v in by.values():
        for i in v:
            for j in v:
                if i != j: r.append(i); c.append(j)
    n, lab = connected_components(coo_matrix((np.ones(len(r)), (r, c)), shape=(len(li),) * 2), connection='strong'); print('lanes', len(li), 'turns', len(ti), 'separate networks', n)
    if n != 1: bad.append(('unreachable lanes', len(li) - Counter(lab).most_common(1)[0][1]))
    for i, x in enumerate(ti):
        if math.dist(turns[i][0], lanes[x[0]][-1]) > .05 or math.dist(turns[i][-1], lanes[x[1]][0]) > .05: bad.append(('turn does not meet its lanes', i))
    # heights along the highways
    prof = [(LineString([p[:2] for p in h['line']]), [p[2] for p in h['line']]) for h in meta['hw']]; hw = meta['classes'].index('hw')
    for h in meta['hw']:
        L = h['line']; g = max(abs(b[2] - a[2]) / math.dist(a[:2], b[:2]) for a, b in zip(L, L[1:])); print(h['name'], 'steepest', round(g * 100, 1), '%')
        if g > .08: bad.append(('too steep', h['name'], g))
    # the bot's stops: every 1.5 m along every lane and turn
    jobs = defaultdict(list); km = 0; tight = 99
    names = meta['names']
    for kind, paths in (('lane', lanes), ('turn', turns)):
        for i, p in enumerate(paths):
            d = np.hypot(*np.diff(p, axis=0).T); s = np.concatenate([[0], np.cumsum(d)]); km += s[-1] / 1000
            if s[-1] < .3: continue
            q = np.linspace(0, s[-1], max(2, int(s[-1] / 1.5) + 1)); x, z = np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])
            a = np.arctan2(np.interp(q + .4, s, p[:, 1]) - np.interp(q - .4, s, p[:, 1]), np.interp(q + .4, s, p[:, 0]) - np.interp(q - .4, s, p[:, 0])); e = edges[li[i][0] if kind == 'lane' else li[ti[i][0]][0]]
            if kind == 'turn' and len(q) > 4: k = np.abs((np.diff(np.unwrap(a))) / np.diff(q)).max(); tight = min(tight, 1 / max(k, 1e-6)); 
            if kind == 'turn' and len(q) > 4 and 1 / max(k, 1e-6) < 3.6: bad.append(('turn too tight', round(1 / k, 1), names[e[3]], round(x[0], 1), round(z[0], 1)))
            up = [False] * len(x)
            if e[2] == hw and kind == 'lane': up = [abs(np.interp(l.project(Point(X, Z)), np.arange(len(y)) * (l.length / (len(y) - 1)), y)) > .3 for l, y in prof[:1] for X, Z in zip(x, z)] if names[e[3]] == meta['hw'][0]['name'] else [abs(np.interp(l.project(Point(X, Z)), np.arange(len(y)) * (l.length / (len(y) - 1)), y)) > .3 for l, y in prof[1:] for X, Z in zip(x, z)]
            for X, Z, A, r_ in zip(x, z, a, up): jobs[(int((X + H) // 256), int((Z + H) // 256))].append((X, Z, A, names[e[3]] + ' (' + kind + ' %d)' % i, r_))
    print('bot route', round(km), 'km, tightest turn radius', round(tight, 1), 'm', round(time.time() - t0), 's')
    # headroom: whatever passes under a flyover or the railway
    for l in meta['structures']:
        if l['kind'] == 'fly': top = max(s[4] for s in l['sec']); 
        if l['kind'] == 'fly' and top - 1.25 < 5.3: bad.append(('low bridge', l['name'], top))
    # lights: two streams that cross never have green together
    cn = np.concatenate([[0], np.cumsum(T['cross_n'])]).astype(int); ph = {s['n']: s for s in meta['signals']}; pairs = 0
    for i, x in enumerate(ti):
        if int(x[2]) not in ph: continue
        s = ph[int(x[2])]
        for j in T['cross_i'][cn[i]:cn[i + 1]]:
            a, b = s['ph'][str(li[x[0]][0])], s['ph'][str(li[ti[j][0]][0])]; pairs += 1
            if li[x[0]][0] != li[ti[j][0]][0] and a[0] < b[1] + 3 and b[0] < a[1] + 3: bad.append(('greens clash', int(x[2])))
        if s['walk'][0] < max(p[1] for p in s['ph'].values()) + 3: bad.append(('people walk into traffic', int(x[2])))
    print('light-controlled junctions', len(ph), 'crossing pairs checked', pairs)
    n = m = 0; keys = [(i, j, jobs.get((i, j), [])) for i in range(N) for j in range(N)]; keys.sort(key=lambda k: -len(k[2]))
    with Pool(4) as pool:
        for b, a, c_ in pool.imap_unordered(square, keys): bad += b; n += a; m += c_
    print('solid things checked', n, 'bot positions', m, round(time.time() - t0), 's'); kinds = Counter(b[0] if b[0] not in ('overlap', 'car hits') else b[:3] if b[0] == 'overlap' else b[:2] for b in bad)
    print('PROBLEMS' if bad else 'NO PROBLEMS', len(bad)); [print(' ', k, v) for k, v in kinds.most_common(40)]
    seen = Counter()
    for b in bad:
        k = b[0] if b[0] != 'overlap' else b[:3]; seen[k] += 1
        if seen[k] <= 5: print('   ', b)
    return 1 if bad else 0
if __name__ == '__main__': sys.exit(main())
