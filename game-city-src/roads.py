"""Eastmere's roads: hand-placed highways and main roads, then local streets filled in by district.
Every local street is tried against junction rules first (net.try_add) and left out if it breaks one."""
import math, random
from collections import defaultdict
import numpy as np
from shapely.geometry import LineString, Point, Polygon, MultiPolygon, box
from shapely.ops import polygonize, unary_union, substring
from shapely import affinity
from net import Net, CLASSES, bezier, offset_line, heading

HALF = 3072
rnd = random.Random(1907)
CAR_CLEAR = 7.4            # height of a flyover above the road it crosses
RAMP = 175

def spline(pts, tans=None, step=6):
    """Smooth curve through points (Hermite). tans: {index: (dx,dz) unit direction}."""
    P = [np.array(p, float) for p in pts]; n = len(P); T = []
    for i in range(n):
        if tans and i in tans: t = np.array(tans[i], float)
        elif i == 0: t = P[1] - P[0]
        elif i == n - 1: t = P[-1] - P[-2]
        else: t = P[i + 1] - P[i - 1]
        T.append(t / np.linalg.norm(t))
    out = [tuple(P[0])]
    for i in range(n - 1):
        d = np.linalg.norm(P[i + 1] - P[i]); m = max(2, int(d / step))
        for k in range(1, m + 1):
            t = k / m; h = (2*t**3 - 3*t*t + 1, t**3 - 2*t*t + t, -2*t**3 + 3*t*t, t**3 - t*t)
            out.append(tuple(h[0]*P[i] + h[1]*d*T[i] + h[2]*P[i+1] + h[3]*d*T[i+1]))
    return LineString(out)

# ---------- highways ----------
Zc = lambda x: 110 * (math.cos((x + 700) / 700) - 1)
Xw = lambda z: -700 + 80 * (1 - math.cos(z / 600))

class Highway:
    def __init__(s, name, pts, marks):
        s.name = name; s.line = LineString(pts); s.L = s.line.length; s.up = []; s.down = []
        s.at = {k: s.line.project(Point(p)) for k, p in marks.items()}
    def frame(s, d):
        p = s.line.interpolate(d); a = s.line.interpolate(max(0, d - 2)); b = s.line.interpolate(min(s.L, d + 2))
        h = heading((a.x, a.y), (b.x, b.y)); return (p.x, p.y), h
    def pt(s, d, left):
        """Point `left` metres to the left of the highway (looking along it) at distance d."""
        (x, z), (dx, dz) = s.frame(d); return (x + dz * left, z - dx * left)
    def y(s, d):
        def ramp(e, top):                      # e = metres beyond the flat top
            if e <= 0: return top
            if e >= RAMP: return 0.0
            b = 55.0; m = top / (RAMP - b)     # eased at both ends, straight in the middle
            if e < b: return top - m * e * e / (2 * b)
            if e > RAMP - b: r = RAMP - e; return m * r * r / (2 * b)
            return top - m * (e - b / 2)
        for c, half, top in s.up:
            if abs(d - c) < half + RAMP: return ramp(abs(d - c) - half, top)
        return 0.0
    def strip(s, l0, l1, d0, d1, step=6):
        n = max(1, int((d1 - d0) / step)); ds = np.linspace(d0, d1, n + 1)
        return Polygon([s.pt(d, l0) for d in ds] + [s.pt(d, l1) for d in ds[::-1]])

def build():
    net = Net(); N = {}
    cross = Highway('Crossmere Flyway', [(x, Zc(x)) for x in range(-2790, 2791, 6)],
                    dict(B=(-2050, Zc(-2050)), C=(-1480, Zc(-1480)), W=(-700, 0), D=(-25, Zc(-25)), E=(650, Zc(650)), F=(1350, Zc(1350)), G=(2050, Zc(2050))))
    wend = Highway('Wendway', [(Xw(z), z) for z in range(-2780, 2051, 6)],
                   {'2': (Xw(-2250), -2250), '3': (Xw(-1500), -1500), '4': (Xw(-800), -800), 'X': (Xw(0), 0), '5': (Xw(1350), 1350)})
    for k in 'BCDEFG': cross.up.append((cross.at[k], 62, CAR_CLEAR))
    cross.up.append((cross.at['W'], 80, CAR_CLEAR))
    for k in '2345': wend.up.append((wend.at[k], 62, CAR_CLEAR))
    wend.up.append((wend.at['X'], 140, -CAR_CLEAR)); wend.tunnel = (wend.at['X'] - 140, wend.at['X'] + 140)
    cross.tunnel = None
    rings = []

    def ring(cx, cz, R, cls, name, kind='ring'):
        rings.append(dict(x=cx, z=cz, R=R, cls=cls, name=name, arms=[])); return rings[-1]
    def ring_node(r, ang):
        n = net.node(r['x'] + r['R'] * math.cos(ang), r['z'] + r['R'] * math.sin(ang), 'ring', ring=len(rings) - 1)
        r['arms'].append((ang % (2 * math.pi), n)); return n
    def close_ring(r):
        arms = sorted(r['arms'])
        for (a, n), (b, m) in zip(arms, arms[1:] + [(arms[0][0] + 2 * math.pi, arms[0][1])]):
            k = max(3, int((b - a) * r['R'] / 2.5))
            net.edge(n, m, r['cls'], LineString([(r['x'] + r['R'] * math.cos(a + (b - a) * i / k), r['z'] + r['R'] * math.sin(a + (b - a) * i / k)) for i in range(k + 1)]), name=r['name'], tag='ring')

    # ---------- interchanges: a roundabout at ground level, the highway over (or under) it, four slip roads each way ----------
    slipnodes = defaultdict(list)       # (highway, side) -> [(dist, kind, node)]
    slip_lines = []
    def interchange(hw, key, r, ang, reach):
        c = hw.at[key]; R = r['R']
        for d in (1, -1):                         # travel direction along the highway
            f = lambda u, l: hw.pt(c + d * u, d * l)
            Lr = R * math.sin(ang); uq = R * math.cos(ang)
            def path(sign):                       # from the highway to the ring (sign -1: before it, +1: after it)
                pts = []; u0, u1 = reach, uq + 34
                for i in range(41):
                    t = i / 40; u = u0 + (u1 - u0) * t; q = min(1, max(0, (t - .1) / .9)); q = q * q * (3 - 2 * q)
                    pts.append(f(sign * u, 16.6 + (Lr + 2 - 16.6) * q))
                Q = f(sign * uq, Lr); h = heading(pts[-2], pts[-1]); C = (r['x'], r['z']); to = heading(Q, C)
                e = (h[0] * .55 + to[0] * .45, h[1] * .55 + to[1] * .45); m = math.hypot(*e)
                return pts[:-1] + bezier(pts[-1], h, Q, (e[0] / m, e[1] / m), n=12), Q
            for sign, kind in ((-1, 'diverge'), (1, 'merge')):
                pts, Q = path(sign); a = math.atan2(Q[1] - r['z'], Q[0] - r['x']); rn = ring_node(r, a)
                p = f(sign * (reach + 40), 7.5); hn = net.node(p[0], p[1], kind, trim={}, y=0)
                ln = LineString(pts if sign < 0 else pts[::-1]); slip_lines.append(ln)
                e = net.edge(hn, rn, 'slip', ln, name=hw.name + ' slip', tag='slip') if sign < 0 else net.edge(rn, hn, 'slip', ln, name=hw.name + ' slip', tag='slip')
                slipnodes[(hw.name, d)].append((c + d * sign * (reach + 40), kind, hn))
    R0 = 50
    IC = {}
    for hw, k, nm in ((cross, 'B', 'Globe Cross'), (cross, 'E', 'Wendgate Cross'), (cross, 'G', 'Fallow Cross'), (wend, '3', 'Hackmarsh Cross'), (wend, '5', 'Limekiln Cross')):
        (x, z), h = hw.frame(hw.at[k]); r = ring(x, z, R0, 'ring2', nm); IC[(hw.name, k)] = r
        interchange(hw, k, r, math.radians(34), 62 + RAMP + 8); r['normal'] = (h[1], -h[0])
    r = ring(-700, 0, 64, 'ring2', 'Mere Cross'); IC['stack'] = r
    interchange(cross, 'W', r, math.radians(22), 80 + RAMP + 8); interchange(wend, 'X', r, math.radians(22), 140 + RAMP + 8)
    # terminals
    TR = 52; T = {}
    for hw, end, nm in ((cross, 0, 'Westering Circus'), (cross, 1, 'Eastering Circus'), (wend, 0, 'Northing Circus'), (wend, 1, 'Docklands Circus')):
        (x, z), h = hw.frame(hw.L * end); s = 1 if end else -1; cx, cz = x + h[0] * s * TR * .0, z + h[1] * s * TR * .0
        r = ring(cx, cz, TR, 'ring2', nm); r['normal'] = (h[1], -h[0]); T[(hw.name, end)] = r
    # highway carriageways, split at every merge and diverge
    for hw in (cross, wend):
        for d in (1, -1):
            stops = sorted(slipnodes[(hw.name, d)], key=lambda t: t[0] * d)
            r0, r1 = T[(hw.name, 0)], T[(hw.name, 1)]
            fl = 18.0
            def lane_pts(a, b):                    # a, b distances along hw, in travel order; flares apart near the terminal rings
                n = max(2, int(abs(b - a) / 6)); out = []
                for i in range(n + 1):
                    s = a + (b - a) * i / n; e = min(s, hw.L - s); q = min(1, max(0, (120 - e) / 70)); q = q * q * (3 - 2 * q)
                    out.append(hw.pt(s, d * (7.5 + (fl - 7.5) * q)))
                return out
            ua = math.sqrt(TR * TR - fl * fl)
            sa, sb = (ua, hw.L - ua) if d > 0 else (hw.L - ua, ua)
            pa, pb = lane_pts(sa, sb)[0], lane_pts(sa, sb)[-1]
            ra, rb = (r0, r1) if d > 0 else (r1, r0)
            na = ring_node(ra, math.atan2(pa[1] - ra['z'], pa[0] - ra['x'])); nb = ring_node(rb, math.atan2(pb[1] - rb['z'], pb[0] - rb['x']))
            seq = [(sa, 'ring', na)] + stops + [(sb, 'ring', nb)]
            for (s0, k0, n0), (s1, k1, n1) in zip(seq, seq[1:]):
                e = net.edge(n0, n1, 'hw', LineString(lane_pts(s0, s1)), name=hw.name, tag='hw'); e.y = (hw.name, s0, s1)
                if k0 in ('merge', 'diverge'): net.nodes[n0]['trim'][e.id] = 40 if k0 == 'diverge' else 0
                if k1 in ('merge', 'diverge'): net.nodes[n1]['trim'][e.id] = 40 if k1 == 'merge' else 0
    # ---------- main roads ----------
    X = dict(A=-2780, B=-2050, C=-1480, D=-25, E=650, F=1350, G=2050, H=2780)
    Z = {'1': -2780, '2': -2250, '3': -1500, '4': -800, '45': 330, '47': 985, '5': 1350, '6': 2030}
    wob = {'A1': (0, 0), 'A2': (30, 20), 'A3': (-20, -40), 'A4': (30, 30), 'A5': (20, 40), 'A6': (40, -20), 'A47': (-10, 20), 'A45': (0, 10),
           'B1': (40, 10), 'B2': (-60, 50), 'B3': (30, -30), 'B4': (-40, 30), 'B45': (-20, 30), 'B47': (40, -30), 'B5': (-50, 50), 'B6': (30, 0),
           'C1': (-20, 0), 'C2': (30, -40), 'C3': (-50, 20), 'C4': (20, -30), 'C45': (-30, -10), 'C47': (10, 30), 'C5': (-60, -40), 'C6': (20, 30),
           'D1': (60, 20), 'D2': (-50, 60), 'D3': (40, -40), 'D4': (-60, 20), 'D45': (40, 40), 'D47': (-40, -30), 'D5': (30, 40), 'D6': (-40, -30),
           'E1': (-30, 0), 'E2': (50, -60), 'E3': (-40, 40), 'E4': (30, -20), 'E45': (-30, -30), 'E47': (30, 30), 'E5': (-30, -20), 'E6': (30, 0),
           'F1': (20, 10), 'F2': (-60, 40), 'F3': (50, -50), 'F4': (-20, 40), 'F45': (30, 30), 'F47': (-50, -20), 'F5': (40, 30), 'F6': (-20, -20),
           'G1': (-20, 0), 'G2': (60, -30), 'G3': (-50, 30), 'G4': (40, -30), 'G45': (-40, -20), 'G47': (40, 30), 'G5': (-40, -30), 'G6': (20, 0),
           'H1': (0, 0), 'H2': (-30, 30), 'H3': (20, -30), 'H4': (-40, 20), 'H45': (0, 20), 'H47': (-30, 10), 'H5': (10, 20), 'H6': (-30, -20)}
    pos = {c + k: (X[c] + wob[c + k][0], Z[k] + wob[c + k][1]) for c in X for k in Z}
    small = {'B4': 'Tallow Circus', 'F5': 'Penny Circus', 'C3': 'Lantern Circus', 'G2': 'Orchard Circus', 'D2': 'Farrier Circus', 'E47': 'Copper Circus', 'G4': 'Parkgate Circus'}
    colname = dict(A='Westering Road', B='Globe Road East', C='Tallow Lane', D='Wendgate High Street', E='Forest Row', F='Larkspur Road', G='Fallow Road', H='Eastering Road')
    rowname = {'1': 'Northing Road', '2': 'Orchard Road', '3': 'Hackmarsh Road', '4': 'Parkgate Road', '45': 'Station Road', '47': 'Copperfield Road', '5': 'Limekiln Road', '6': 'Docks Road'}
    colcls = dict(A='B', B='A', C='B', D='A', E='A', F='B', G='A', H='B')
    rowcls = {'1': 'B', '2': 'B', '3': 'A', '4': 'B', '45': 'B', '47': 'B', '5': 'A', '6': 'B'}
    rad = {}
    for k, nm in small.items(): rad[k] = ring(*pos[k], 21, 'ring1', nm)
    def end_at(line, r, first):
        """Cuts the end of a road at the ring and joins it there."""
        c = Point(r['x'], r['z']).buffer(r['R'], 64).exterior; hit = line.intersection(c)
        ps = [hit] if hit.geom_type == 'Point' else list(hit.geoms); ds = sorted(line.project(p) for p in ps)
        d = ds[-1] if first else ds[0]; p = line.interpolate(d)
        n = ring_node(r, math.atan2(p.y - r['z'], p.x - r['x']))
        seg = substring(line, d, line.length) if first else substring(line, 0, d); co = list(seg.coords)
        co[0 if first else -1] = (net.nodes[n]['x'], net.nodes[n]['z']); return LineString(co), n
    def road(stops, cls, name):
        """stops: list of (point, 'node'|'via'|ring, key, tangent)."""
        line = spline([s[0] for s in stops], {i: s[3] for i, s in enumerate(stops) if s[3]})
        idx = [i for i, s in enumerate(stops) if s[1] != 'via']
        for i, j in zip(idx, idx[1:]):
            a, b = stops[i], stops[j]
            if (a[2], b[2]) in skip: continue
            seg = substring(line, line.project(Point(a[0])), line.project(Point(b[0])))
            ends = []
            for q, first in ((a, True), (b, False)):
                if q[1] == 'node':
                    if q[2] not in N: N[q[2]] = net.node(q[0][0], q[0][1], 'signal')
                    ends.append(N[q[2]])
                else: seg, n = end_at(seg, q[1], first); ends.append(n)
            co = list(seg.coords); co[0] = (net.nodes[ends[0]]['x'], net.nodes[ends[0]]['z']); co[-1] = (net.nodes[ends[1]]['x'], net.nodes[ends[1]]['z'])
            net.edge(ends[0], ends[1], cls, LineString(co), name=name, tag='main')
    skip = {('F3', 'F4')}
    def stop(k, tan=None): return (pos[k], rad.get(k, 'node'), k, tan)
    for c in X:
        S = []
        if c in 'AH':
            r = T[(cross.name, 0 if c == 'A' else 1)]
        for k in ('1', '2', '3', '4', 'X', '45', '47', '5', '6'):
            if k != 'X': S.append(stop(c + k)); continue
            if c in 'AH': n = r['normal']; S.append(((r['x'], r['z']), r, c + 'X', (-n[0], -n[1]) if n[1] < 0 else n))
            elif c in 'BEG': r = IC[(cross.name, c)]; n = r['normal']; S.append(((r['x'], r['z']), r, c + 'X', (-n[0], -n[1]) if n[1] < 0 else n))
            else: p, h = cross.frame(cross.at[c]); S.append((p, 'via', '', (-h[1], h[0])))
        road(S, colcls[c], colname[c])
    for k in Z:
        if k in ('45', '47'):
            road([stop(c + k) for c in 'ABC'], rowcls[k], rowname[k] + ' West'); road([stop(c + k) for c in 'DEFGH'], rowcls[k], rowname[k]); continue
        S = [stop(c + k) for c in 'ABC']
        if k in '16': r = T[(wend.name, 0 if k == '1' else 1)]
        elif k in '35': r = IC[(wend.name, k)]
        else: r = None
        if r: n = r['normal']; S.append(((r['x'], r['z']), r, 'W' + k, n if n[0] > 0 else (-n[0], -n[1])))
        else: p, h = wend.frame(wend.at[k]); t = (h[1], -h[0]); S.append((p, 'via', '', t if t[0] > 0 else (-t[0], -t[1])))
        S += [stop(c + k) for c in 'DEFGH']
        road(S, rowcls[k], rowname[k])
    # roads placed by hand: stadium, docks and airport
    dock = T[(wend.name, 1)]
    dn = ring_node(dock, math.pi / 2); p = net.nodes[dn]
    def link(a, b, via, cls, name, ta=None, tb=None):
        A, B = net.nodes[a], net.nodes[b]; t = {0: ta} if ta else {}
        if tb: t[len(via) + 1] = tb
        net.edge(a, b, cls, spline([(A['x'], A['z'])] + via + [(B['x'], B['z'])], t), name=name, tag='main')
    link(dn, N['E6'], [(-520, 2180), (-440, 2235), (-100, 2240), (350, 2235), (600, 2200), (665, 2130)], 'B', 'Strand Parade', (0, 1), (0, -1))
    link(N['A6'], N['C6'], [(-2735, 2200), (-2640, 2330), (-2450, 2375), (-2000, 2370), (-1650, 2375), (-1500, 2300), (-1458, 2180)], 'B', 'Tidewater Road', (0, 1), (0, -1))
    link(N['F6'], N['G6'], [(1335, 2090), (1420, 2135), (1700, 2145), (1960, 2135), (2060, 2095)], 'B', 'Airport Way', (0, 1), (0, -1))
    for r in rings: close_ring(r)
    for n in net.nodes.values():               # corners with only two roads are bends, not junctions
        pass
    for id, n in net.nodes.items():
        if n['kind'] == 'signal' and len(net.adj[id]) < 3: n['kind'] = 'bend'
    # ---------- water and rail ----------
    river = spline([(-1290, -3300), (-1230, -2700), (-1090, -2200), (-1190, -1500), (-1010, -800), (-1165, -60), (-1040, 650), (-1180, 1350), (-1020, 2060), (-960, 2700)], step=12)
    canal = spline([(-1080, -395), (-1300, -440), (-1480, -465), (-1760, -395), (-2050, -440), (-2500, -400), (-3300, -470)], step=12)
    rail = LineString([(x, 650 + 60 * math.sin(x / 800)) for x in range(-3072, 3073, 8)])
    hwland = [cross.line.buffer(18.5, cap_style='flat'), wend.line.buffer(18.5, cap_style='flat')] + [l.buffer(3 + 4.5) for l in slip_lines]
    for r in rings:
        if r['cls'] == 'ring2': hwland.append(Point(r['x'], r['z']).buffer(r['R'] + 8.5))
    for e in net.edges.values():
        if e.cls == 'hw': hwland.append(e.line.buffer(6 + 4.5, cap_style='flat'))
    hwland = unary_union(hwland).buffer(12).buffer(-12)
    return dict(net=net, cross=cross, wend=wend, rings=rings, river=river, canal=canal, rail=rail, hwland=hwland, slips=slip_lines, pos=pos, N=N, T=T, IC=IC)

EDGE = 2905            # outside this square is open country
def water_polys(R):
    river = R['river'].buffer(23, cap_style='flat'); canal = R['canal'].buffer(8, cap_style='flat')
    shore = Polygon([(-3300, 2500), (-2200, 2470), (-1300, 2520), (-960, 2495), (-440, 2500), (880, 2500), (1500, 2520), (2400, 2505), (3300, 2530), (3300, 3400), (-3300, 3400)])
    return river, canal, shore

ZONES = {   # places drawn by hand; local streets keep out
    'stadium': box(-610, -745, -100, -120), 'park': box(700, -1445, 1995, -835), 'docks': box(-900, 2085, -440, 2520), 'beach': box(-440, 2085, 880, 2520),
    'airport': box(900, 2160, 2760, 2470), 'market': box(170, 95, 470, 270), 'green': box(-2560, 1400, -2230, 1620), 'gasworks': box(-1420, -760, -1130, -500),
    'common': box(1420, 420, 1960, 560), 'marsh': box(-900, -2130, -640, -1640),
}
STYLE = [   # (box, style, spacing between streets, spacing of cross streets, warp)
    (box(-60, 700, 1400, 2160), 'downtown', 112, 150, 0), (box(-60, -800, 680, -100), 'midtown', 104, 150, 0), (box(-60, 0, 1400, 700), 'midtown', 92, 150, 0),
    (box(-2900, 1350, -1100, 2520), 'industrial', 118, 210, 0), (box(-1100, -2900, -650, 2500), 'newbuild', 84, 170, 0),
    (box(-2100, 0, -1400, 1000), 'estate', 92, 170, 0), (box(1400, 0, 2070, 1000), 'estate', 92, 180, 0),
    (box(300, -2900, 2900, -1500), 'villas', 84, 210, 16), (box(2050, -1500, 2900, 1350), 'semis', 72, 200, 16), (box(-2900, -2900, -2000, -1500), 'villas', 84, 200, 14),
    (box(-2900, -1500, -1100, 1000), 'terrace', 62, 190, 0), (box(-3000, -3000, 3000, 3000), 'suburb', 72, 190, 6),
]
def style_at(p):
    for b, *s in STYLE:
        if b.contains(p): return s
    return STYLE[-1][1:]

def fill(R):
    net = R['net']; river, canal, shore = water_polys(R)
    lines = [e.line for e in net.edges.values() if e.tag == 'main'] + [R['hwland'].exterior] + [LineString(i) for i in R['hwland'].interiors]
    faces = [f for f in polygonize(unary_union(lines)) if not R['hwland'].buffer(-1).contains(f.representative_point())]
    zones = unary_union([z.buffer(6) for z in ZONES.values()])
    keep = unary_union([R['hwland'].buffer(11), river.buffer(16), canal.buffer(15), shore.buffer(12), zones])
    net.rail = R['rail'].buffer(9)
    stats = defaultdict(int); R['faces'] = []
    for fi, f in enumerate(sorted(faces, key=lambda f: (round(f.centroid.x), round(f.centroid.y)))):
        if f.area < 6000: continue
        free = f.difference(keep); parts = [free] if free.geom_type == 'Polygon' else list(free.geoms)
        R['faces'].append(f)
        queue = [p for p in parts if p.area > 5000]
        while queue:
            part = queue.pop(0)
            part = part.buffer(-4).buffer(4) if part.area < 30000 else part
            if part.is_empty or part.geom_type != 'Polygon': continue
            style, gapv, gapu, warp = style_at(part.representative_point())
            mr = part.minimum_rotated_rectangle; c = list(mr.exterior.coords); s1 = math.dist(c[0], c[1]); s2 = math.dist(c[1], c[2])
            q = (c[0], c[1]) if s1 >= s2 else (c[1], c[2]); th = math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0])
            reach = f.difference(keep.buffer(9))
            mains = [e for e in net.near(f.buffer(2)) if e.tag in ('main', 'spine') and e.line.distance(f) < 1]
            mainl = unary_union([e.line for e in mains]) if mains else None
            # a big area is first cut in two by a bending road, so the city isn't one grid
            if part.area > 105000 * (1.6 if style in ('estate', 'industrial', 'downtown', 'midtown') else 1):
                done = False
                for _ in range(26):
                    t = .5 + (rnd.random() - .5) * .3; ca, sa = math.cos(th), math.sin(th); lo, hi = max(s1, s2), min(s1, s2); O = mr.centroid
                    tilt = (rnd.random() - .5) * .9; bend = (rnd.random() - .5) * .36 * hi
                    pts = []
                    for v in np.linspace(-hi * .8, hi * .8, 40):
                        u = (t - .5) * lo + math.tan(tilt) * v + bend * math.cos(v / hi * math.pi); pts.append((O.x + u * ca - v * sa, O.y + u * sa + v * ca))
                    cut = LineString(pts).intersection(reach.intersection(part.buffer(30)))
                    gs = [cut] if cut.geom_type == 'LineString' else [g for g in getattr(cut, 'geoms', []) if g.geom_type == 'LineString']
                    if not gs: continue
                    g = max(gs, key=lambda g: g.length); on = [mainl is not None and mainl.distance(Point(g.coords[i])) < 1.5 for i in (0, -1)]
                    if not any(on): continue
                    if not all(on): g = substring(g, 0 if on[0] else 14, g.length - (0 if on[1] else 14))
                    if g.length > 90 and net.try_add(g, 'L', tag='spine', min_angle=66, face=len(R['faces']) - 1):
                        cut = part.difference(LineString(pts).buffer(.05)); bits = [p for p in getattr(cut, 'geoms', [cut]) if p.area > 5000]
                        stats['spines'] += 1
                        if len(bits) > 1: queue += bits; done = True
                        break
                if done: continue
            if min(s1, s2) > .75 * max(s1, s2) and rnd.random() < .5: th += math.pi / 2
            th += (rnd.random() - .5) * .3 * (0 if style in ('downtown', 'midtown', 'industrial') else 1)
            ca, sa = math.cos(th), math.sin(th); O = part.centroid
            uv = lambda x, z: ((x - O.x) * ca + (z - O.y) * sa, -(x - O.x) * sa + (z - O.y) * ca)
            ph = rnd.random() * 6; wp = warp * (.6 + rnd.random() * .6) if warp else (rnd.random() - .5) * 9
            def xy(u, v):
                v = v + wp * math.sin(u / 74 + ph); return (O.x + u * ca - v * sa, O.y + u * sa + v * ca)
            P = [uv(*p) for p in part.exterior.coords]; u0, u1 = min(p[0] for p in P), max(p[0] for p in P); v0, v1 = min(p[1] for p in P), max(p[1] for p in P)
            here = reach.intersection(part.buffer(2.5, join_style='mitre'))
            def pieces(raw):
                cut = LineString(raw).intersection(here); gs = [cut] if cut.geom_type == 'LineString' else [g for g in getattr(cut, 'geoms', []) if g.geom_type == 'LineString']
                out = []
                for g in gs:                       # stop exactly on the road it meets
                    if mainl is not None:
                        hit = g.intersection(mainl); ds = sorted(g.project(p) for p in getattr(hit, 'geoms', [hit]) if p.geom_type == 'Point' and not p.is_empty)
                        lo, hi = 0, g.length
                        for d in ds:
                            if d < 6: lo = d
                            elif d > g.length - 6: hi = min(hi, d)
                        g = substring(g, lo, hi)
                    if g.length > 45: out.append(g)
                return out
            def add(fn, kind, slack):
                best = None
                for sh in (0, 9, -9, 16, -16):
                    if abs(sh) > slack: continue
                    full = True; n = 0
                    for g in pieces(fn(sh)):
                        if g.length < 60: continue
                        on = [mainl is not None and mainl.distance(Point(g.coords[i])) < 1.5 for i in (0, -1)]
                        g2 = substring(g, 0 if on[0] else 14, g.length - (0 if on[1] else 14))
                        if net.try_add(g2, 'L', tag='local', face=len(R['faces']) - 1): stats[kind] += 1; n += 1
                    if n: return
                for g in pieces(fn(0)):
                    L = g.length; on = [mainl is not None and mainl.distance(Point(g.coords[i])) < 1.5 for i in (0, -1)]
                    a1, b1 = (0 if on[0] else 14), (L if on[1] else L - 14)
                    for a, b in ((a1, L - 31), (31, b1), (31, L - 31), (a1, L * .55), (L * .45, b1)):
                        if b - a > 45 and net.try_add(substring(g, a, b), 'L', tag='local', face=len(R['faces']) - 1): stats[kind] += 1; break
                    else: stats['skipped'] += 1
            nv = max(1, round((v1 - v0) / gapv)); step = (v1 - v0) / nv; us = np.arange(u0 - 20, u1 + 26, 6.0)
            for k in range(nv): add(lambda sh: [xy(u, v0 + (k + .5) * step + sh) for u in us], 'streets', 16)
            nu = max(1, round((u1 - u0) / gapu)); stu = (u1 - u0) / nu
            for k in range(0 if nv > 2 else 1, nu):
                u = u0 + (k + (.5 if nu < 3 else .0) + (rnd.random() - .5) * .25) * stu
                if u < u0 + 30: continue
                add(lambda sh: [xy(u + sh, v) for v in np.arange(v0 - 20, v1 + 26, 6.0)], 'crosses', 16)
    # second look: any block still too deep gets one more street through it
    for _ in range(4):
        cells = [f for f in polygonize(unary_union([e.line for e in net.edges.values()] + [R['hwland'].exterior])) if f.area > 26000]
        more = 0
        for f in sorted(cells, key=lambda f: (round(f.centroid.x), round(f.centroid.y))):
            core = f.difference(keep).buffer(-50)
            core = max((p for p in ([core] if core.geom_type == 'Polygon' else core.geoms)), key=lambda p: p.area, default=None) if not core.is_empty else None
            if core is None or core.area < 60: continue
            if style_at(core.representative_point())[0] in ('estate', 'industrial', 'downtown', 'midtown') and core.area < 4000: continue
            mr = f.minimum_rotated_rectangle; c = list(mr.exterior.coords); th = math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0]); mainl = unary_union([e.line for e in net.near(f, 1)])
            free = f.difference(keep.buffer(9)).buffer(2.5, join_style='mitre')
            for _t in range(22):
                a = th + rnd.randint(0, 1) * math.pi / 2 + (rnd.random() - .5) * .5; x0, z0, x1, z1 = core.bounds; p = Point(x0 + (x1 - x0) * rnd.random(), z0 + (z1 - z0) * rnd.random())
                if not core.contains(p): continue
                g = LineString([(p.x + math.cos(a) * d, p.y + math.sin(a) * d) for d in range(-1500, 1501, 25)]).intersection(free)
                g = [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'LineString' and q.distance(p) < 1]
                if not g: continue
                g = g[0]; o = g.project(p); hit = g.intersection(mainl); ds = [g.project(q) for q in getattr(hit, 'geoms', [hit]) if q.geom_type == 'Point' and not q.is_empty]
                lo, hi = max([d for d in ds if d < o], default=None), min([d for d in ds if d > o], default=None)
                if lo is None and hi is None: continue
                g = substring(g, 14 if lo is None else lo, g.length - 14 if hi is None else hi)
                if g.length > 60 and net.try_add(g, 'L', tag='local'): more += 1; break
        stats['second look'] += more
        if not more: break
    # throw away anything not joined to the main roads
    seen = set(); st = [next(iter(R['N'].values()))]
    while st:
        n = st.pop()
        if n in seen: continue
        seen.add(n)
        for i in net.adj[n]: e = net.edges[i]; st += [e.a, e.b]
    for id in [i for i, e in net.edges.items() if e.a not in seen]: net.remove(id); stats['unjoined'] += 1
    for id in list(net.nodes):
        if not net.adj[id]: del net.nodes[id]
    # a crossroads or T that lost arms becomes a bend or a dead end
    for id, n in net.nodes.items():
        k = len(net.adj[id])
        if n['kind'] in ('cross', 'tee', 'dead'): n['kind'] = {1: 'dead', 2: 'bend', 3: 'tee'}.get(k, 'cross')
    return stats

if __name__ == '__main__':
    import time; t = time.time(); R = build(); print('macro', len(R['net'].edges), time.time() - t)
    st = fill(R); net = R['net']; print(dict(st), len(net.edges), len(net.nodes), 'km', sum(e.line.length for e in net.edges.values()) / 1000, time.time() - t)
    from PIL import Image, ImageDraw
    S = 2600; k = S / 6144; im = Image.new('RGB', (S, S), (228, 224, 214)); d = ImageDraw.Draw(im); T = lambda c: [((x + 3072) * k, (z + 3072) * k) for x, z in c]
    ri, ca, sh = water_polys(R)
    for w in (ri, ca, sh): d.polygon(T(w.exterior.coords), fill=(120, 170, 210))
    d.polygon(T(R['hwland'].exterior.coords), fill=(190, 210, 170))
    for z in ZONES.values(): d.polygon(T(z.exterior.coords), fill=(200, 220, 180))
    d.line(T(R['rail'].coords), fill=(90, 60, 60), width=4)
    col = dict(hw=(200, 60, 40), slip=(230, 130, 60), ring2=(160, 40, 160), ring1=(160, 40, 160), A=(230, 170, 30), B=(250, 220, 90), L=(255, 255, 255), O=(255, 255, 255), S=(255, 255, 255))
    for e in net.edges.values(): d.line(T(e.line.coords), fill=(90, 90, 90), width=max(3, int(e.c['w'] * k) + 2))
    for e in net.edges.values(): d.line(T(e.line.coords), fill=col[e.cls], width=max(1, int(e.c['w'] * k)))
    for n in net.nodes.values():
        c = dict(signal=(0, 140, 0), dead=(220, 0, 0)).get(n['kind']); x, z = (n['x'] + 3072) * k, (n['z'] + 3072) * k
        if c: d.ellipse((x - 4, z - 4, x + 4, z + 4), fill=c)
    im.save('/tmp/plan.png')
