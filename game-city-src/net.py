"""The road network: nodes, edges, lanes and turns. Everything is in flat metres, x east, z south.

Traffic keeps left. An edge runs a -> b; a lane's `off` is metres to the LEFT of that direction."""
import math
from collections import defaultdict
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring

# width of carriageway, pavement, lanes (offset, direction, kind), speed mph, rank (higher goes first), kerb radius
CLASSES = {
    'hw':    dict(w=12.0, pave=0, lanes=[(3.6, 1, 'g'), (0, 1, 'g'), (-3.6, 1, 'g')], mph=50, rank=9, r=0),
    'slip':  dict(w=6.0, pave=0, lanes=[(0, 1, 'g')], mph=40, rank=5, r=8),
    'ring2': dict(w=9.0, pave=0, lanes=[(2.1, 1, 'g'), (-2.1, 1, 'g')], mph=25, rank=8, r=8),
    'ring1': dict(w=7.0, pave=0, lanes=[(0.4, 1, 'g')], mph=20, rank=8, r=6),
    'A':     dict(w=13.2, pave=4.0, lanes=[(4.95, 1, 'bus'), (1.65, 1, 'g'), (-1.65, -1, 'g'), (-4.95, -1, 'bus')], mph=30, rank=6, r=8),
    'B':     dict(w=7.6, pave=3.0, lanes=[(1.9, 1, 'g'), (-1.9, -1, 'g')], mph=30, rank=4, r=7),
    'L':     dict(w=9.6, pave=2.2, lanes=[(1.35, 1, 'g'), (-1.35, -1, 'g')], mph=20, rank=2, r=5, park=(3.8, -3.8)),
    'O':     dict(w=7.8, pave=2.2, lanes=[(0, 1, 'g')], mph=20, rank=2, r=5, park=(2.9, -2.9)),
    'S':     dict(w=6.4, pave=2.0, lanes=[(1.6, 1, 'g'), (-1.6, -1, 'g')], mph=20, rank=1, r=6),
}

class Edge:
    __slots__ = ('id', 'a', 'b', 'cls', 'line', 'name', 'y', 'ta', 'tb', 'lanes', 'tag', 'face')
    def __init__(s, id, a, b, cls, line, name=None, y=None, tag=''):
        s.id, s.a, s.b, s.cls, s.line, s.name, s.y, s.tag = id, a, b, cls, line, name, y, tag
        s.ta = s.tb = 0.0; s.lanes = []; s.face = -1
    @property
    def c(s): return CLASSES[s.cls]
    def dir_at(s, node):
        """Unit direction leaving `node` along the edge (averaged over the first metres)."""
        L = s.line.length; d = min(6, L * .4)
        p, q = (s.line.interpolate(0), s.line.interpolate(d)) if node == s.a else (s.line.interpolate(L), s.line.interpolate(L - d))
        n = math.hypot(q.x - p.x, q.y - p.y); return ((q.x - p.x) / n, (q.y - p.y) / n)

def offset_line(line, off, s0, s1, step=4.0):
    """Points at `off` metres to the left of the line, from s0 to s1."""
    L = line.length; n = max(1, int(math.ceil((s1 - s0) / step)))
    ss = set(np.linspace(s0, s1, n + 1).tolist())
    out = []
    for s in sorted(ss):
        p = line.interpolate(s); a = line.interpolate(max(0, s - .6)); b = line.interpolate(min(L, s + .6))
        dx, dz = b.x - a.x, b.y - a.y; n = math.hypot(dx, dz) or 1
        out.append((p.x + dz / n * off, p.y - dx / n * off))
    return out

class Net:
    def __init__(s):
        s.nodes = {}; s.edges = {}; s.adj = defaultdict(list); s._n = 0; s._e = 0; s.grid = defaultdict(set)
    def node(s, x, z, kind='', **kw):
        s._n += 1; s.nodes[s._n] = dict(x=x, z=z, kind=kind, **kw); return s._n
    def _cells(s, line):
        x0, z0, x1, z1 = line.bounds
        for i in range(int(x0 // 100), int(x1 // 100) + 1):
            for j in range(int(z0 // 100), int(z1 // 100) + 1): yield i, j
    def edge(s, a, b, cls, line=None, **kw):
        if line is None: line = LineString([(s.nodes[a]['x'], s.nodes[a]['z']), (s.nodes[b]['x'], s.nodes[b]['z'])])
        s._e += 1; e = Edge(s._e, a, b, cls, line, **kw); s.edges[e.id] = e
        s.adj[a].append(e.id); s.adj[b].append(e.id)
        for c in s._cells(line): s.grid[c].add(e.id)
        return e
    def remove(s, id):
        e = s.edges.pop(id); s.adj[e.a].remove(id); s.adj[e.b].remove(id)
        for c in s._cells(e.line): s.grid[c].discard(id)
        return e
    def near(s, geom, d=0):
        x0, z0, x1, z1 = geom.bounds; ids = set()
        for i in range(int((x0 - d) // 100), int((x1 + d) // 100) + 1):
            for j in range(int((z0 - d) // 100), int((z1 + d) // 100) + 1): ids |= s.grid[(i, j)]
        return [s.edges[i] for i in sorted(ids) if s.edges[i].line.distance(geom) <= d]
    def split(s, id, dist, kind=''):
        e = s.remove(id); p = e.line.interpolate(dist); n = s.node(p.x, p.y, kind)
        for a, b, l in ((e.a, n, substring(e.line, 0, dist)), (n, e.b, substring(e.line, dist, e.line.length))):
            f = s.edge(a, b, e.cls, l, name=e.name, y=e.y, tag=e.tag); f.face = e.face
        return n

    # ---- adding a local street, only if it makes good junctions ----
    def try_add(s, line, cls, gap=34, tag='', min_angle=62, attach=(True, True), name=None, face=-1, stub=34):
        """Adds `line`, crossing or meeting what is there. Returns False and changes nothing if any junction would be bad."""
        line = LineString(line); L = line.length
        if L < 40: return False
        if getattr(s, 'rail', None) is not None and line.intersection(s.rail).length > 24: return False      # only straight across under the railway
        cuts = []            # (dist along line, edge id, dist along that edge)
        ends = [Point(line.coords[0]), Point(line.coords[-1])]
        for e in s.near(line, 0.5):
            if e.tag in ('hw', 'slip', 'ring', 'noattach'): return False
            hits = e.line.intersection(line)
            pts = [hits] if hits.geom_type == 'Point' else [g for g in getattr(hits, 'geoms', []) if g.geom_type == 'Point']
            if hits.is_empty:
                for k, p in enumerate(ends):
                    if e.line.distance(p) < 1.5: pts.append(e.line.interpolate(e.line.project(p)))
            elif not pts: return False
            for p in pts:
                a = line.project(p); b = e.line.project(p); w = 3
                la, lb = line.interpolate(max(0, a - w)), line.interpolate(min(L, a + w))
                ea, eb = e.line.interpolate(max(0, b - w)), e.line.interpolate(min(e.line.length, b + w))
                v1 = (lb.x - la.x, lb.y - la.y); v2 = (eb.x - ea.x, eb.y - ea.y)
                co = abs(v1[0] * v2[0] + v1[1] * v2[1]) / (math.hypot(*v1) * math.hypot(*v2) + 1e-9)
                if math.degrees(math.acos(min(1, co))) < min_angle: return False
                cuts.append((a, e.id, b))
        cuts.sort()
        # room between junctions on the new street
        ds = [c[0] for c in cuts]
        if any(b - a < gap for a, b in zip(ds, ds[1:])): return False
        joined = [bool(ds) and ds[0] < 2, bool(ds) and ds[-1] > L - 2]
        if not (joined[0] or joined[1]) and len(ds) == 0: return False
        if ds and not joined[0] and ds[0] < stub: return False
        if ds and not joined[1] and L - ds[-1] < stub: return False
        # room between junctions on the streets it meets; bigger junctions need more
        for a, id, b in cuts:
            e = s.edges[id]
            for end, d in ((e.a, b), (e.b, e.line.length - b)):
                need = {'signal': 52, 'ring': 40, 'dead': 30}.get(s.nodes[end]['kind'], gap)
                if d < need: return False
        # nothing else may run too close alongside
        for e in s.near(line, 30):
            if any(c[1] == e.id for c in cuts):
                continue
            return False
        for a, id, b in cuts:       # the streets it meets must also leave quickly
            e = s.edges[id]; far = line.difference(line.interpolate(a).buffer(26))
            if not far.is_empty and e.line.distance(far) < 12: return False
        by = defaultdict(list)
        for a, id, b in cuts: by[id].append((b, a))
        if any(len(v) > 1 for v in by.values()): return False
        s.street = getattr(s, 'street', 0) + 1; name = name or '#%d' % s.street
        if getattr(s, 'rail', None) is not None and (any(line.interpolate(c[0]).distance(s.rail) < 8 for c in cuts) or any(p.distance(s.rail) < 16 for p in ends)): return False
        nodes = []
        for a, id, b in cuts: nodes.append((a, s.split(id, b, 'cross' if 2 < a < L - 2 else 'tee')))
        if not joined[0]: p = ends[0]; nodes.insert(0, (0, s.node(p.x, p.y, 'dead')))
        if not joined[1]: p = ends[1]; nodes.append((L, s.node(p.x, p.y, 'dead')))
        for (a, n1), (b, n2) in zip(nodes, nodes[1:]):
            seg = substring(line, a, b); co = list(seg.coords)
            co[0] = (s.nodes[n1]['x'], s.nodes[n1]['z']); co[-1] = (s.nodes[n2]['x'], s.nodes[n2]['z'])
            s.edge(n1, n2, cls, LineString(co), tag=tag, name=name).face = face
        return True

    # ---- where each road stops short of its junctions ----
    def trims(s):
        for n, ids in s.adj.items():
            es = [s.edges[i] for i in ids]; nd = s.nodes[n]
            for e in es:
                if nd['kind'] in ('merge', 'diverge'): t = nd['trim'].get(e.id, 0)
                elif nd['kind'] == 'dead' and len(es) == 1: t = 9.0
                elif len(es) == 1: t = 0.0
                else:
                    t = 0.5; d = e.dir_at(n); he = e.c['w'] / 2
                    for f in es:
                        if f is e: continue
                        g = f.dir_at(n); co = d[0] * g[0] + d[1] * g[1]; ang = math.degrees(math.acos(max(-1, min(1, co))))
                        if ang > 152: t = max(t, 2.0 if len(es) == 2 else t); continue
                        si = max(.25, math.sin(math.radians(ang))); r = max(e.c['r'], f.c['r'])
                        t = max(t, (f.c['w'] / 2 + he * co) / si + r / math.tan(math.radians(max(ang, 35)) / 2) * .8)
                if n == e.a: e.ta = t
                else: e.tb = t

    # ---- lanes and turns ----
    def lanes(s):
        L = []; ins = defaultdict(list); outs = defaultdict(list)
        for e in sorted(s.edges.values(), key=lambda e: e.id):
            e.lanes = []
            for off, d, kind in e.c['lanes']:
                pts = offset_line(e.line, off, e.ta, e.line.length - e.tb)
                if d < 0: pts = pts[::-1]
                a, b = (e.a, e.b) if d > 0 else (e.b, e.a)
                ln = dict(id=len(L), edge=e.id, dir=d, off=off, kind=kind, pts=pts, a=a, b=b)
                L.append(ln); e.lanes.append(ln['id']); outs[a].append(ln); ins[b].append(ln)
        return L, ins, outs

def heading(p, q):
    n = math.hypot(q[0] - p[0], q[1] - p[1]) or 1; return ((q[0] - p[0]) / n, (q[1] - p[1]) / n)

def bezier(p, d, q, e, n=None, k=None):
    D = math.hypot(q[0] - p[0], q[1] - p[1]); co = d[0] * e[0] + d[1] * e[1]
    if k is None: k = D * (.36 + .2 * (1 - co) / 2 * 1.0)
    a, b = (p[0] + d[0] * k, p[1] + d[1] * k), (q[0] - e[0] * k, q[1] - e[1] * k)
    n = n or max(4, int(D / 1.6)); out = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        out.append(tuple(u**3 * p[j] + 3 * u * u * t * a[j] + 3 * u * t * t * b[j] + t**3 * q[j] for j in (0, 1)))
    return out
