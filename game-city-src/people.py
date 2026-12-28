"""Where people walk: a loop of pavement round every block, clear of every lamp post, bin and tree, and the crossings that join the loops."""
import math
import numpy as np, shapely
from shapely import STRtree
from shapely.geometry import Point, LineString, Polygon
from net import offset_line
from geo import polys
R0 = dict(bin=.32, postbox=.3, phone=.55, cabinet=.45, tree=.3, bigtree=.4, conifer=.3, lamp=.12, hwlamp=.2, bench=.95, bikes=1.0, busstop=1.85, charger=.2, signal=.24, stall=1.7)
ROOM = .34                                       # from the middle of a person to anything solid

def people(R, G, W):
    net = R['net']; carr = G['carr']; shapely.prepare(carr); solid = [Point(x, z).buffer(R0.get(k, .1) + ROOM, quad_segs=2) for k, x, z, a, v in W['props']]; T = STRtree(solid)
    bods = [Polygon(f) for l in W['land'] for f in l['foot']]; BT = STRtree(bods); avoid = shapely.unary_union([G['hole'], G['solid'], G['water']]).buffer(ROOM); shapely.prepare(avoid)
    loops = []; lost = 0
    for B, style in W['blocks']:
        if B.area < 500: continue
        best = None
        for d in (1.0, .75, 1.3, .5):
            q = B.buffer(d, join_style='round', quad_segs=3)
            for i in T.query(q.exterior, 'intersects'):
                s = solid[i]; q = q.difference(s) if B.distance(s.centroid) > d * .55 else q.union(s)
            q = max(polys(q), key=lambda p: p.area, default=None) if q.geom_type != 'Polygon' else q
            ln = q.exterior.simplify(.04)
            if carr.distance(ln) > .3 and not avoid.intersects(ln) and not len(BT.query(ln, 'intersects')) and not any(solid[i].buffer(-.06).intersects(ln) for i in T.query(ln, 'intersects')): best = ln; break
        if best is None: lost += 1; continue
        loops.append(best)
    # round and through the places people come to see
    house = STRtree([Polygon([(x + math.cos(a) * v - math.sin(a) * u, z + math.sin(a) * v + math.cos(a) * u) for u, v in ((-w / 2, 0), (w / 2, 0), (w / 2, -d), (-w / 2, -d))]).buffer(ROOM) for _, x, z, a, w, d, *_r in W['b']]); wall = STRtree([LineString(l) for _, l in W['walls']]); extra = 0
    want = dict(market=(-20, -17.5, -15, -12.5, -10, -7.5, -5, -2.5, 2, 5, 9), stadium=(3, 6, 10, 15, 21, 27), bandstand=(2, 4, 7), cafe=(2, 4), church=(2, 5), wheel=(3, 7), station=(2,), warehouse=(3,), terminal=(3, 6))
    for l in W['land']:
        for d in want.get(l['kind'], ()):
            q = Polygon(l['foot'][0]).buffer(d, join_style='round', quad_segs=4)
            if q.is_empty or q.geom_type != 'Polygon' or q.area < 20: continue
            for i in T.query(q.exterior, 'intersects'): s = solid[i]; q = q.difference(s) if d < 0 or l['kind'] != 'market' else q.union(s)
            q = max(polys(q), key=lambda p: p.area); ln = q.exterior.simplify(.04); me = [Polygon(f) for f in l['foot']]
            if carr.distance(ln) < .3 or avoid.intersects(ln) or len(house.query(ln, 'intersects')) or len(wall.query(ln, 'dwithin', distance=ROOM)) or any(solid[i].buffer(-.06).intersects(ln) for i in T.query(ln, 'intersects')): continue
            if any(not (l['kind'] == 'market' and any(bods[i].equals(m) for m in me)) for i in BT.query(ln, 'intersects')) or any(x.distance(ln) < .8 for x in loops[-extra:] if extra): continue
            loops.append(ln); extra += 1
    print('walks round landmarks', extra)
    LT = STRtree(loops); links = []
    def join(e, d, kind, id):
        w = e.c['w'] / 2; ends = []
        for s in (1, -1):
            p = Point(offset_line(e.line, s * (w + .5), d, d + .01)[0]); i = int(LT.nearest(p))
            if loops[i].distance(p) > 3.2: return
            at = loops[i].project(p); hop = LineString([p, loops[i].interpolate(at)])
            if len(T.query(hop, 'intersects')): return
            ends += [i, at]
        if ends[0] != ends[2]: links.append((*ends, kind, id))
    for i, (id, d) in enumerate(W['zebra']): join(net.edges[id], d, 0, i)
    nl = sorted(net.nodes); k = 0
    for n in nl:
        if net.nodes[n]['kind'] != 'signal': continue
        for i in net.adj[n]: e = net.edges[i]; join(e, e.line.length - e.tb - 2.5 if e.b == n else e.ta + 2.5, 1, k)
        k += 1
    print('walks', len(loops), 'no room', lost, 'km', round(sum(l.length for l in loops) / 1000), 'crossings', len(links), 'of', len(W['zebra']) + sum(len(net.adj[n]) for n in nl if net.nodes[n]['kind'] == 'signal'))
    return dict(loop_n=np.array([len(l.coords) for l in loops], np.uint16), loop_p=np.array([p for l in loops for p in l.coords], np.float32), link=np.array(links, np.float32))
