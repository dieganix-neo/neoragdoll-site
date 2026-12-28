"""Buildings that a plain outline and height would get wrong. Positions and heights come from the map, the shapes are by hand."""
import math, numpy as np, shapely
from shapely.geometry import Polygon

def tube(m, pts, r, mat, col):
    """A square pipe through a list of points."""
    pts = np.asarray(pts, float)
    for a, b in zip(pts, pts[1:]):
        d = b - a; l = np.linalg.norm(d)
        if l < .05: continue
        d /= l; u = np.cross(d, (0, 1, 0)); u = np.array([1., 0, 0]) if np.linalg.norm(u) < .1 else u / np.linalg.norm(u); v = np.cross(u, d); c = [u + v, v - u, -u - v, u - v]
        for i in range(4):
            p, q = c[i] * r, c[(i + 1) % 4] * r; m.quad(a + p, a + q, b + p, b + q, mat, col)
def both(m, a, b, c, d, mat, col):
    m.quad(a, b, c, d, mat, col); m.quad(b, a, d, c, mat, col)

def orbit(m, g, y, o):
    c = np.array(g.centroid.coords[0]) - o; top = 114.5
    at = lambda a, r, h: (c[0] + math.cos(a) * r, y + h, c[1] + math.sin(a) * r)
    for i in range(8):                                     # the trunk
        a, b = i / 8 * math.tau, (i + 1) / 8 * math.tau; m.quad(at(b, 3.2, 0), at(a, 3.2, 0), at(b, 3.2, 84), at(a, 3.2, 84), 'metal', 'dark')
        for h1, h2, r1, r2 in ((76, 80, 5, 10.5), (80, 86, 10.5, 10.5), (86, 88, 10.5, 6)): m.quad(at(b, r1, h1), at(a, r1, h1), at(b, r2, h2), at(a, r2, h2), 'glass' if h1 == 80 else 'metal', 'black')
        m.quad(at(b, 6, 88), at(a, 6, 88), at(b, .1, 88.2), at(a, .1, 88.2), 'plain', 'black'); m.quad(at(a, 5, 76), at(b, 5, 76), at(a, 3, 76), at(b, 3, 76), 'plain', 'black')
    n = 150                                                # the red loops around it: eight strands woven along one looping path
    def path(t):
        a = t * math.tau * 2.6; r = 9 + 11 * math.sin(t * math.pi) ** 2 + 5 * math.sin(t * math.tau * 3); h = 4 + (top - 8) * (.5 - .5 * math.cos(t * math.tau)) * (.82 + .18 * math.sin(t * math.tau * 4)); return np.array(at(a, r, min(h, top - 3)))
    P = np.array([path(i / n) for i in range(n + 1)])
    for k in range(4):
        w = k / 4 * math.tau; tube(m, [p + np.array([math.cos(w + i * .22) * 2.1, math.sin(w + i * .22) * 1.6, math.sin(w + i * .22) * 2.1]) for i, p in enumerate(P)], .28, 'plain', 'red')
    for i in range(0, n, 2):
        w = i * .22; e = lambda q: np.array([math.cos(q) * 2.1, math.sin(q) * 1.6, math.sin(q) * 2.1]); tube(m, [P[i] + e(w), P[i] + e(w + math.pi)], .16, 'plain', 'red'); tube(m, [P[i] + e(w), P[i + 1] + e(w + math.pi / 2)], .14, 'plain', 'red')

def rings(g, insets, n=112):
    """The outline drawn in by a few distances, each with the same number of points."""
    c = np.array(g.centroid.coords[0]); out = []
    for d in insets:
        p = g.buffer(-d) if d else g; p = max(getattr(p, 'geoms', [p]), key=lambda q: q.area); e = p.exterior; ray = []
        for i in range(n):
            a = i / n * math.tau; x = shapely.LineString([c, c + np.array([math.cos(a), math.sin(a)]) * 600]).intersection(e); q = max(getattr(x, 'geoms', [x]), key=lambda s: s.centroid.distance(shapely.Point(c))); ray.append(np.array(q.coords[-1]))
        out.append(np.array(ray))
    return out
def stadium(m, g, y, o, top=53.):
    n = 112; A, B, C, D, E = (r - o for r in rings(g.convex_hull, (2, 12, 34, 48, 66), n)); V = lambda p, h: (p[0], y + h, p[1])
    for i in range(n):
        j = (i + 1) % n; q = lambda R1, h1, R2, h2, mat, col: both(m, V(R1[j], h1), V(R1[i], h1), V(R2[j], h2), V(R2[i], h2), mat, col)
        q(A, 0, A, 6, 'strip', 'dark'); q(A, 6, A, 27, 'hoarding', 'pale' if i % 4 else 'white'); q(A, 27, A, 33, 'plain', 'black'); q(A, 33, C, 39, 'metalroof', 'white'); q(B, 26, D, 12, 'plain', 'white' if i % 14 < 2 else 'navy'); q(D, 12, E, 2, 'plain', 'red2'); q(A, 27, B, 26, 'concrete', 'pale')
        if i % 8 == 0:                                     # floodlight triangles leaning over the pitch
            k = (i + 5) % n; mid = (C[i] + C[k]) / 2; tube(m, [V(C[i], 38.5), V(mid + (D[i] - C[i]) * .3, top), V(C[k], 38.5)], .45, 'plain', 'white'); tube(m, [V(C[i], 38.5), V(C[k], 38.5)], .4, 'plain', 'white')
            for s in (.35, .5, .65): e = C[i] + (C[k] - C[i]) * s; tube(m, [V(e, 47), V(e, 50)], .9, 'plain', 'yellow')
        tube(m, [V(A[i], 6), V(A[(i + (4 if i % 8 == 0 else -4)) % n], 33)], .3, 'plain', 'white') if i % 4 == 0 else None
    p = Polygon(E); xy = np.array(p.exterior.coords)[:-1]; k = np.array(p.centroid.coords[0])
    for i in range(n): j = (i + 1) % n; m.add([V(k, 1), V(E[i], 1), V(E[j], 1)], [(0, 0)] * 3, (0, 2, 1), (0, 1, 0), 'plain', 'red2', (1, 1)); s = .62; m.add([V(k, 1.05), V(k + (E[i] - k) * s, 1.05), V(k + (E[j] - k) * s, 1.05)], [(0, 0)] * 3, (0, 2, 1), (0, 1, 0), 'green', 'greenroof', (1, 1))

def aquatics(m, g, y, o):
    box = np.array(g.minimum_rotated_rectangle.exterior.coords)[:4]; e = box[1] - box[0], box[2] - box[1]; i = int(np.hypot(*e[1]) > np.hypot(*e[0])); u, l = e[i], np.hypot(*e[i]); w = e[1 - i]; u = u / l; s = box[i]; w = w * (1 if (Polygon(box).contains(shapely.Point(s + u + w * .1))) else -1)
    n = 40; wide = np.hypot(*w); k = w / wide; V = lambda p, h: (p[0] - o[0], y + h, p[1] - o[1])
    def edge(t):
        half = .5 * (.52 + .48 * math.sin(math.pi * min(max(t * 1.1 - .05, 0), 1)) ** .6); h = 13 + 15 * abs(2 * t - 1) ** 2.2; return s + u * l * t + w * (.5 - half), s + u * l * t + w * (.5 + half), h
    for q in range(n):
        a, b = edge(q / n), edge((q + 1) / n); mid1, mid2 = (a[0] + a[1]) / 2, (b[0] + b[1]) / 2
        for side in (0, 1): both(m, V(a[side], a[2] + 4), V(b[side], b[2] + 4), V(mid1, a[2]), V(mid2, b[2]), 'metalroof', 'pale'); both(m, V(a[side], a[2] + 1.5), V(b[side], b[2] + 1.5), V(a[side], a[2] + 4), V(b[side], b[2] + 4), 'plain', 'pale')
        if 3 < q < n - 4:
            for side, sg in ((0, 1), (1, -1)): p1, p2 = a[side] + k * sg * 5, b[side] + k * sg * 5; both(m, V(p1, -1), V(p2, -1), V(p1, a[2] + 3), V(p2, b[2] + 3), 'glass', 'blue')
    for q in (4, n - 4): a = edge(q / n); both(m, V(a[0] + k * 5, -1), V(a[1] - k * 5, -1), V(a[0] + k * 5, a[2] + 3), V(a[1] - k * 5, a[2] + 3), 'glass', 'blue')

def gasholder(m, g, y, o, h=31.):
    c = np.array(g.centroid.coords[0]) - o; r = math.sqrt(g.area / math.pi); n = 22; at = lambda i, q, s=1.: (c[0] + math.cos(i / n * math.tau) * r * s, y + q, c[1] + math.sin(i / n * math.tau) * r * s)
    for i in range(n):
        tube(m, [at(i, 0), at(i, h)], .38, 'plain', 'iron')
        for q in (h * .36, h * .68, h): tube(m, [at(i, q), at(i + 1, q)], .26, 'plain', 'iron')
        both(m, at(i, -1, .96), at(i + 1, -1, .96), at(i, 4, .96), at(i + 1, 4, .96), 'metal', 'green')
        m.add([(c[0], y + 5.2, c[1]), at(i, 4, .96), at(i + 1, 4, .96)], [(0, 0)] * 3, (0, 2, 1), (0, 1, 0), 'metalroof', 'green', (1, 1))
def minaret(m, g, y, o, h=24.):
    c = np.array(g.centroid.coords[0]) - o; r = max(math.sqrt(g.area / math.pi), 1.); n = 8; at = lambda i, q, s: (c[0] + math.cos(i / n * math.tau) * r * s, y + q, c[1] + math.sin(i / n * math.tau) * r * s)
    for i in range(n):
        for a, s, b, t, col in ((0, 1, h * .7, 1, 'cream'), (h * .7, 1.45, h * .74, 1.45, 'white'), (h * .74, .8, h * .9, .8, 'cream'), (h * .9, .9, h * .95, .7, 'green'), (h * .95, .7, h, .05, 'green')): both(m, at(i, a, s), at(i + 1, a, s), at(i, b, t), at(i + 1, b, t), 'plain', col)
        both(m, at(i, h * .7, .9), at(i + 1, h * .7, .9), at(i, h * .7, 1.45), at(i + 1, h * .7, 1.45), 'plain', 'white')
