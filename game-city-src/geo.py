"""Turns the road network into exact shapes: road surface, kerbs, pavements, water, structures. No two ground shapes overlap."""
import math
import numpy as np, shapely
from shapely.geometry import LineString, Point, Polygon, box, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity
from net import offset_line
from roads import HALF, RAMP, ZONES, water_polys, spline, rnd, EDGE

WATER_Y = -2.6
ROUND = dict(quad_segs=5)
def polys(g): return [p for p in ([g] if g.geom_type == 'Polygon' else getattr(g, 'geoms', [])) if p.geom_type == 'Polygon' and p.area > .02]
def lines(g): return [p for p in ([g] if g.geom_type == 'LineString' else getattr(g, 'geoms', [])) if p.geom_type == 'LineString' and p.length > .3]

def ground(R, C):
    net = R['net']; river, canal, shore = water_polys(R); world = box(-HALF, -HALF, HALF, HALF)
    wide, pave = [], []
    for e in net.edges.values():
        w = e.c['w'] / 2
        if e.cls != 'hw': wide.append(e.line.buffer(w, cap_style='flat'))
        else:                                           # only the flared ends; the rest comes from the ribbon below
            wide.append(e.line.intersection(unary_union([Point(r['x'], r['z']).buffer(190) for r in R['rings'] if r['R'] == 52])).buffer(w, cap_style='flat'))
        if e.c['pave']: pave.append(e.line.buffer(w + e.c['pave'], cap_style='flat'))
        elif e.tag == 'ring': pave.append(e.line.buffer(w + 3, cap_style='flat', single_sided=False))
    for n, d in net.nodes.items():
        es = [net.edges[i] for i in net.adj[n]]
        if d['kind'] == 'dead': wide.append(Point(d['x'], d['z']).buffer(8.6, quad_segs=10)); pave.append(Point(d['x'], d['z']).buffer(10.6, quad_segs=10))
        elif d['kind'] not in ('merge', 'diverge'):
            r = min(e.c['w'] for e in es) / 2; wide.append(Point(d['x'], d['z']).buffer(r)); pave.append(Point(d['x'], d['z']).buffer(r + 2))
    wide += [c['line'].buffer(1.6, cap_style='flat') for c in C if net.nodes[c['n']]['kind'] not in ('merge', 'diverge')]        # room for a car to swing through every turn
    up, holes = [], []
    for hw in (R['cross'], R['wend']):
        ds = [0.0]
        for c, half, top in sorted(hw.up):
            a, b = c - half - RAMP, c + half + RAMP; wide.append(hw.strip(-13.5, 13.5, ds[-1], a)); ds.append(b); (up if top > 0 else holes).append((hw, a, b, top))
        wide.append(hw.strip(-13.5, 13.5, ds[-1], hw.L))
    # slip roads widen out from the highway over 40 m
    for e in net.edges.values():
        if e.cls == 'slip':
            m = e.a if net.nodes[e.a]['kind'] == 'diverge' else e.b; N = net.nodes[m]; pt = e.line.coords[0 if m == e.a else -1]
            hw = R['cross'] if e.name.startswith('Crossmere') else R['wend']; s0 = hw.line.project(Point(N['x'], N['z'])); s1 = hw.line.project(Point(pt)); (px, pz), (dx, dz) = hw.frame(s1)
            side = 1 if ((pt[0] - px) * dz - (pt[1] - pz) * dx) > 0 else -1
            wide.append(Polygon([hw.pt(s0, side * 13), hw.pt(s0, side * 13.6), hw.pt(s0 + (s1 - s0) * .75, side * 19.5), hw.pt(s1, side * 19.6), hw.pt(s1, side * 13)]))
    carr = unary_union(wide).buffer(6, **ROUND).buffer(-6, **ROUND).buffer(-.6).buffer(.6).simplify(.04)
    hole = unary_union([hw.strip(-14, 14, a, hw.at['X'] - 140) for hw, a, b, _ in holes] + [hw.strip(-14, 14, hw.at['X'] + 140, b) for hw, a, b, _ in holes])
    carr = carr.difference(hole.buffer(.0)); deckzone = unary_union([hw.strip(-14, 14, a, b) for hw, a, b, _ in up])
    solidramp = []                                       # where a flyover is too low to pass under it stands on solid walls
    for hw, a, b, top in up:
        ds = np.arange(a, b + .1, 1.0); low = [d for d in ds if hw.y(d) < 5.2]; mid = (a + b) / 2
        solidramp += [hw.strip(-14, 14, a, max(d for d in low if d < mid)), hw.strip(-14, 14, min(d for d in low if d > mid), b)]
    solidramp = unary_union(solidramp)
    # the rounding may fill a few square metres of the gore beside a ramp; more than that is a real clash
    bad = [p for p in polys(carr.intersection(solidramp.buffer(-.8))) if p.area > 5]
    assert not bad, ('road runs into a ramp', [p.bounds for p in bad])
    carr = carr.difference(solidramp)
    pavement = unary_union(pave).buffer(4, **ROUND).buffer(-4, **ROUND).simplify(.04).difference(unary_union([carr, hole, solidramp]))
    pavement = unary_union([p for p in polys(pavement) if p.area > 3])
    road = unary_union([carr, pavement])
    water = unary_union([river, canal, shore]).intersection(world); wet = water.difference(road)
    kerb = carr.buffer(.16, **ROUND).difference(unary_union([carr, hole, solidramp]))
    pavement = pavement.difference(kerb)
    return dict(world=world, carr=carr, pave=pavement, kerb=kerb, hole=hole, solid=solidramp, water=water, wet=wet, up=up, holes=holes, road=unary_union([road, kerb]), deckzone=deckzone, river=river, canal=canal, shore=shore)

def structures(R, G):
    """Flyovers, the tunnel and the railway viaduct as cross-sections every few metres, with piers only where the ground is free."""
    busy = unary_union([G['road'].buffer(.5), G['water'], G['hole'].buffer(1), G['solid'].buffer(.5)]); shapely.prepare(busy); out = []
    solids = []
    for hw, a, b, top in G['up'] + G['holes']:
        n = int(round((b - a) / 5)); sec = []
        for d in np.linspace(a, b, n + 1):
            (x, z), (dx, dz) = hw.frame(d); sec.append((x, z, dx, dz, hw.y(d)))
        S = dict(kind='fly' if top > 0 else 'cut', name=hw.name, sec=sec, w=13.5, piers=[])
        if top > 0:
            d = a + 6
            while d < b - 6:
                if hw.y(d) >= 5.2:
                    ps = [Point(hw.pt(d, l)).buffer(.9) for l in (-8, 8)]
                    if not any(busy.intersects(p) for p in ps):
                        (x, z), (dx, dz) = hw.frame(d); S['piers'].append((x, z, dx, dz, hw.y(d))); solids += [('pier', p, 0, hw.y(d) - 1.2) for p in ps]; d += 21; continue
                d += 1.5
        else: S['cover'] = (hw.at['X'] - 140 - a, hw.at['X'] + 140 - a)
        out.append(S)
    rail = R['rail']; busyr = unary_union([G['road'].buffer(.6), G['water'].buffer(.5), G['hole'].buffer(1), R['hwland'].buffer(.5)]); shapely.prepare(busyr)
    ok = []; d = 2.0; L = rail.length
    def fr(d):
        p = rail.interpolate(d); q = rail.interpolate(min(L, d + 1)); o = rail.interpolate(max(0, d - 1)); m = math.hypot(q.x - o.x, q.y - o.y); return p.x, p.y, (q.x - o.x) / m, (q.y - o.y) / m
    def pier(d):
        x, z, dx, dz = fr(d); return affinity.translate(affinity.rotate(box(-.9, -4.7, .9, 4.7), math.degrees(math.atan2(dz, dx)), origin=(0, 0)), x, z)
    while d < L:
        p = pier(d)
        if not busyr.intersects(p): ok.append(d); solids.append(('pier', p, 0, 6)); d += 10.5
        else: d += .5
    out.append(dict(kind='rail', piers=[fr(d) for d in ok], gaps=[b - a for a, b in zip(ok, ok[1:])], y=6.6))
    R['railpiers'] = ok
    return out, solids
