"""Street furniture, trees, parked cars, signs, lights and road markings."""
import math, random
from collections import defaultdict
import numpy as np, shapely
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union, substring
from geo import polys, lines
from net import offset_line, heading
from place import rect, VIC, SEMI, SHOP, PUB
import traffic
from roads import style_at

rnd = random.Random(5150)
# name: (radius on the ground, height, solid for cars)
KINDS = ['lamp', 'hwlamp', 'tree', 'bigtree', 'conifer', 'car', 'postbox', 'bin', 'bench', 'busstop', 'bikes', 'phone', 'bollard', 'signal', 'give', 'stopsign', 'speed', 'noentry', 'oneway', 'plate', 'beacon', 'stall', 'bush', 'reeds', 'gravestone', 'roundsign', 'skip', 'cone', 'picnic', 'charger', 'cabinet', 'palm', 'parasol', 'hut', 'kiosk', 'billboard']
K = {k: i for i, k in enumerate(KINDS)}
RAD = dict(lamp=.12, hwlamp=.2, tree=1.9, bigtree=3.4, conifer=1.9, postbox=.3, bin=.32, phone=.55, bollard=.12, signal=.14, give=.06, stopsign=.06, speed=.06, noentry=.06, oneway=.06, plate=.1, beacon=.08, bush=.7, reeds=.5, gravestone=.4, roundsign=.5, cone=.2, charger=.25, cabinet=.45, palm=1.6, parasol=1.1, hut=1.6, kiosk=1.5, billboard=.5)

def furnish(R, G, W, lanes, C):
    net = R['net']; sp = W['space']; P = W['props']; carr = G['carr']; shapely.prepare(carr); road = G['road']; shapely.prepare(road)
    blocked = unary_union([G['water'], G['hole'].buffer(.8), G['solid'].buffer(.8)] + W['lakes']); shapely.prepare(blocked)
    rail = R['rail'].buffer(7); shapely.prepare(rail); W['cars'] = []; W['zebra'] = zeb = traffic.zebras(net); zs = defaultdict(list)
    for id, d in zeb: zs[id].append(d)
    deck = G['deckzone'].buffer(2); shapely.prepare(deck)
    def put(kind, x, z, ang=0, var=None, foot=None, gap=0.05, onroad=False):
        r = RAD.get(kind, .5); f = foot or Point(x, z).buffer(r, quad_segs=3); trunk = Point(x, z).buffer(.35 if 'tree' in kind or kind in ('conifer', 'palm') else min(r, .5))
        if not onroad and carr.intersects(trunk.buffer(.12)): return False
        if blocked.intersects(trunk) or not sp.free(f, ('body', 'prop'), gap): return False
        if ('tree' in kind or kind in ('conifer', 'palm', 'lamp', 'hwlamp')) and (rail.intersects(f) or deck.intersects(f)): return False
        P.append((kind, x, z, ang, rnd.randrange(256) if var is None else var)); sp.add(f, 'prop'); return True
    def along(e, off, d):
        """A point beside the road, and the direction facing the road."""
        p = e.line.interpolate(d); a = e.line.interpolate(max(0, d - .5)); b = e.line.interpolate(min(e.line.length, d + .5)); (dx, dz) = heading((a.x, a.y), (b.x, b.y))
        s = 1 if off > 0 else -1; return p.x + dz * off, p.y - dx * off, math.atan2(dx * s, -dz * s), (dx, dz)
    order = sorted(net.edges.values(), key=lambda e: e.id)
    at = {n: [net.edges[i] for i in net.adj[n]] for n in net.nodes}
    # signals, signs and stop lines first: they have to be exactly where they are
    W['signals'] = []
    for n, nd in net.nodes.items():
        for e in at[n]:
            inbound = any(l[1] > 0 for l in e.c['lanes']) if e.b == n else any(l[1] < 0 for l in e.c['lanes'])
            outbound = any(l[1] < 0 for l in e.c['lanes']) if e.b == n else any(l[1] > 0 for l in e.c['lanes'])
            if e.tag in ('ring', 'hw') : continue
            L = e.line.length; t = e.tb if e.b == n else e.ta; w = e.c['w'] / 2; side = 1 if e.b == n else -1       # left of the driver arriving
            at_ = lambda back, off: along(e, off * side, L - t - back if e.b == n else t + back)
            ctl = nd['ctl'].get(e.id)
            if ctl == 'signal' and inbound:
                for off, var in ((w + .55, 0), (-(w + .55), 1)):
                    x, z, a, d = at_(5.0, off); drv = math.atan2(-d[1] * side, -d[0] * side)
                    for shift in (0, .5, 1, 1.5, 2.2):
                        x, z, a, d = at_(5.0 + shift, off + (.0 if off > 0 else 0))
                        if put('signal', x, z, drv, var): W['signals'].append((len(P) - 1, n, e.id)); break
                    else: raise AssertionError(('no room for a signal', n, e.name))
            if ctl in ('give', 'stop') and inbound and e.cls != 'slip':
                for sh in (.4, 1.2, 2.4, 4):
                    x, z, a, d = at_(sh, w + .5)
                    if put('give' if ctl == 'give' else 'stopsign', x, z, math.atan2(-d[1] * side, -d[0] * side)): break
            if e.cls == 'O' and nd['kind'] != 'bend':
                if not inbound: pass
                kind = 'noentry' if not outbound else 'oneway'
                if kind == 'noentry':              # seen by drivers in the side road's mouth, both sides
                    for off in (w + .5, -(w + .5)):
                        x, z, a, d = at_(2.2, off); put('noentry', x, z, math.atan2(d[1] * side, d[0] * side))
                else:
                    x, z, a, d = at_(2.2, w + .5); put('oneway', x, z, math.atan2(d[1] * side, d[0] * side))
            if nd['kind'] in ('tee', 'cross', 'signal') and e.cls in ('L', 'O', 'S') and L > 40:
                x, z, a, d = at_(3.2, -(w + e.c['pave'] - .25)); put('plate', x, z, a, 0)
    # bus stops, both ways, about every 380 m on main roads
    stops = []
    for e in order:
        if e.cls not in ('A', 'B') or e.tag != 'main': continue
        room = e.line.length - e.ta - e.tb
        if room < 40: continue
        for s in (1, -1):
            d = e.ta + room * (.3 if s > 0 else .7)
            if any(abs(d - q) < 14 for q in zs[e.id]): continue
            x, z, a, _ = along(e, s * (e.c['w'] / 2 + 1.35), d)
            if any(q[2] == s and math.hypot(q[0] - x, q[1] - z) < 330 for q in stops): continue
            f = rect(x, z, a, -1.9, 1.9, -.75, .45)
            if not deck.intersects(f) and put('busstop', x, z, a, None, f): stops.append((x, z, s, e.id, d))
    W['stops'] = stops
    # lamp posts and street trees
    for e in order:
        L = e.line.length; w = e.c['w'] / 2
        if e.tag == 'hw':
            continue
        gap = 30 if e.cls in ('A', 'B') else 34; d = e.ta + 5; k = e.id
        while d < L - e.tb - 3:
            s = 1 if k % 2 else -1; off = w + (.55 if e.c['pave'] else 1.3)
            ok = False
            if e.tag == 'ring': s = 1
            for dd in (0, 2, -2, 4):
                x, z, a, _ = along(e, s * off, min(L - .6, d + dd))
                if all(abs(d + dd - q) > 4 for q in zs[e.id]) and put('lamp', x, z, a, 1 if e.cls in ('A', 'B', 'slip', 'ring2') else 0, gap=.15): ok = True; break
            d += gap / (1 if e.cls not in ('A',) else 1.4); k += 1
        if e.c['pave'] and e.tag != 'ring':
            sty = style_at(e.line.interpolate(.5, normalized=True))[0]; palms = sty in ('downtown', 'midtown', 'suburb') and (e.cls != 'L' or e.id % 3 == 0) or e.name in ('Strand Parade', 'Airport Way'); prob = dict(A=.8, B=.55).get(e.cls, .42 if (e.id * 7919) % 5 else .85); step = 13 if e.cls == 'A' else 17
            for s in (1, -1):
                d = e.ta + 9 + rnd.random() * 6
                while d < L - e.tb - 8:
                    if rnd.random() < prob and all(abs(d - q) > 9 for q in zs[e.id]):
                        x, z, a, _ = along(e, s * (w + (.95 if e.cls == 'A' else .75)), d); put('palm' if palms else 'tree', x, z, a, gap=.1)
                    d += step + rnd.random() * 5
    # small things on the pavement
    boxes = []
    for e in order:
        if not e.c['pave'] or e.tag == 'ring': continue
        L = e.line.length; w = e.c['w'] / 2; hs = e.cls in ('A', 'B')
        for s in (1, -1):
            d = e.ta + 6
            while d < L - e.tb - 5:
                r = rnd.random(); x, z, a, _ = along(e, s * (w + .7), d); nearz = any(abs(d - q) < 5 for q in zs[e.id])
                if not nearz:
                    if r < .2:
                        if all(math.hypot(x - q[0], z - q[1]) > 260 for q in boxes) and put('postbox', x, z, a): boxes.append((x, z))
                    elif hs and r < .42: put('bin', x, z, a)
                    elif hs and e.cls == 'A' and r < .58: put('bikes', x, z, a, None, rect(x, z, a, -1.6, 1.6, -.5, .5) if e.cls == 'A' else None)
                    elif hs and r < .63: put('phone', x, z, a)
                    elif hs and r < .72: put('cabinet', x, z, a)
                    elif not hs and r < .25: put('charger', x, z, a)
                    elif hs and e.cls == 'A' and r < .8: put('bench', x, z, a, None, rect(x, z, a, -.9, .9, -.35, .35))
                d += 11 + rnd.random() * 9
    # parked cars in the bays
    for e in order:
        if 'park' not in e.c: continue
        L = e.line.length; dens = .5 + .45 * (((e.id * 2654435761) >> 7) % 100) / 100
        for off in e.c['park']:
            d = e.ta + 9.5
            while d < L - e.tb - 9.5:
                if rnd.random() < dens and all(abs(d - q) > 9 for q in zs[e.id]):
                    x, z, a, dr = along(e, off + (rnd.random() - .5) * .12, d); an = math.atan2(dr[1], dr[0]) + (rnd.random() - .5) * .025
                    fwd = off > 0 or e.cls == 'O'
                    if not fwd: an += math.pi
                    f = rect(x, z, an, -.93, .93, -2.35, 2.35)
                    if sp.free(f, ('body', 'prop', 'car'), .12):
                        look = rnd.randrange(65536)
                        if e.ta + 13 <= d <= L - e.tb - 13: W['cars'].append((x, z, an, look)); sp.add(f, 'car')      # none right where cars come out of a turn
                d += 5.5 + rnd.random() * .9
    # belisha beacons at zebras
    for id, d in zeb:
        e = net.edges[id]
        for s in (1, -1): x, z, a, _ = along(e, s * (e.c['w'] / 2 + .45), d + s * 2.1); put('beacon', x, z, a)
    # highway lamps in the verge; signs before each roundabout
    for hw in (R['cross'], R['wend']):
        d = 90
        while d < hw.L - 90:
            for s in (1, -1):
                for l in (16.2, 21.5, 25):
                    x, z = hw.pt(d, s * l)
                    if W['noroad'].distance(Point(x, z)) > .5 and put('hwlamp', x, z, math.atan2(-s * -hw.frame(d)[1][0], -s * hw.frame(d)[1][1])): break
            d += 42
    for r in R['rings']:
        for k in range(6):
            a = k * math.pi / 3 + .4; q = r['R'] - (9 if r['R'] > 30 else 6.2); x, z = r['x'] + q * math.cos(a), r['z'] + q * math.sin(a); put('roundsign', x, z, a, foot=rect(x, z, a, -1, 1, -.2, .2))
        if r['R'] < 30: put('bigtree', r['x'], r['z'])
        else:
            for k in range(26): a = rnd.random() * 6.283; q = rnd.random() ** .5 * (r['R'] - 13); put(rnd.choice(['tree', 'bush', 'bush', 'conifer']), r['x'] + q * math.cos(a), r['z'] + q * math.sin(a), gap=.6)
    # trees and benches in green places, and in back gardens
    dens = dict(park=1 / 210, garden=1 / 330, meadow=1 / 420, verge=1 / 260, marsh=1 / 110, plaza=1 / 520, yard=1 / 1500)
    hill = [l for l in W['land'] if l['kind'] == 'hill'][0]
    pitches = unary_union([rect(l['x'], l['z'], l['ang'], -l['w'] / 2 - 2, l['w'] / 2 + 2, -l['d'] / 2 - 2, l['d'] / 2 + 2) for l in W['land'] if l['kind'] in ('pitch', 'allot')]); shapely.prepare(pitches)
    aero = box(900, 2160, 2760, 2520)
    for m, g in W['ground']:
        if m not in dens: continue
        for p in polys(g):
            x0, z0, x1, z1 = p.bounds; n = p.area * dens[m]; n = int(n) + (rnd.random() < n % 1)
            if n == 0: continue
            shapely.prepare(p); xs = np.array([x0 + rnd.random() * (x1 - x0) for _ in range(int(n * (x1 - x0) * (z1 - z0) / p.area) + 1)]); zs_ = np.array([z0 + rnd.random() * (z1 - z0) for _ in xs]); ok = shapely.contains_xy(p, xs, zs_)
            for x, z in zip(xs[ok], zs_[ok]):
                x, z = float(x), float(z); pt = Point(x, z)
                if m == 'park' and aero.contains(pt) or pitches.intersects(pt.buffer(2)): continue
                r = rnd.random()
                if math.hypot(x - hill['x'], z - hill['z']) < hill['r'] + 4: continue
                warm = style_at(pt)[0] in ('downtown', 'midtown', 'suburb', 'villas'); k = 'palm' if warm and r < (.8 if m in ('plaza', 'yard') else .3) else 'reeds' if m == 'marsh' and r < .8 else 'tree' if m in ('plaza', 'yard') else ('bigtree' if r < .5 else 'tree' if r < .75 else 'conifer' if r < .85 else 'bush') if m in ('park', 'meadow') else 'tree' if r < .55 else 'bush'
                f = Point(x, z).buffer(RAD[k], quad_segs=3)
                if not sp.free(f, ('body', 'prop', 'car') + (('plot',) if m != 'garden' else ()), .4) or road.intersects(pt.buffer(.8)): continue
                if m == 'garden' and not sp.free(pt.buffer(RAD[k] * .6), ('plot',)): continue       # house gardens grow their own
                put(k, x, z, rnd.random() * 6.28, gap=.4)
    # the beach: parasols on the sand, lifeguard huts, kiosks and palms along the promenade
    for i in range(130):
        x, z = -400 + rnd.random() * 1240, 2284 + rnd.random() * 130
        if abs(x - 210) > 16: put('parasol', x, z, rnd.random() * 6.28, gap=2.4)
    for x in range(-340, 860, 170): put('hut', x, 2404, math.pi / 2, gap=1)
    for i, x in enumerate(range(-425, 870, 14)):
        if i % 9 == 4: put('kiosk', x, 2266, -math.pi / 2, gap=.5)
        elif i % 9 == 7: put('bench', x, 2269, math.pi / 2, None, rect(x, 2269, math.pi / 2, -.9, .9, -.35, .35))
        else: put('palm', x, 2268.5, rnd.random() * 6.28)
    for path in [g for m, g in W['ground'] if m == 'path']:
        for p in polys(path):
            if p.area < 60: continue
            ext = p.exterior; d = 8
            while d < ext.length:
                q = ext.interpolate(d); a = ext.interpolate(max(0, d - .5)); b = ext.interpolate(min(ext.length, d + .5)); t = heading((a.x, a.y), (b.x, b.y)); o = (-t[1], t[0]); s = 1 if not p.contains(Point(q.x + o[0] * .3, q.y + o[1] * .3)) else -1
                x, z = q.x + o[0] * s * .75, q.y + o[1] * s * .75; an = math.atan2(-o[1] * s, -o[0] * s); k = rnd.random()
                if not road.intersects(Point(x, z).buffer(1)) and sp.free(Point(x, z).buffer(1), ('plot',)):
                    if k < .45: put('lamp', x, z, an, 2)
                    elif k < .8: put('bench', x, z, an, None, rect(x, z, an, -.9, .9, -.35, .35))
                    else: put('bin', x, z, an)
                d += 24
    ch = [l for l in W['land'] if l['kind'] == 'church'][0]
    for i in range(70): x, z = ch['x'] - 60 + rnd.random() * 45, ch['z'] - 50 + i % 7 * 14 + rnd.random(); put('gravestone', x, z, 0, gap=.8)

def markings(R, G, W, lanes, C):
    """White and yellow paint. Every piece is trimmed to its own stretch of road, so none runs into a junction."""
    net = R['net']; M = []; red = []; zs = defaultdict(list)
    for id, d in W['zebra']: zs[id].append(d)
    def quad(e, d0, d1, o0, o1, col='w'):
        a = offset_line(e.line, o0, d0, d1, 1e9); b = offset_line(e.line, o1, d0, d1, 1e9); M.append((col, [a[0], a[-1], b[-1], b[0]]))
    def run(e, off, w, d0, d1, dash=None, col='w'):
        d = d0
        if dash is None: dash = (12, 0)
        while d < d1 - .2:
            q = min(d1, d + dash[0]); mid = (d + q) / 2
            if all(q < z - 6 or d > z + 6 for z in zs[e.id]) or (dash[1] == 0 and all(q < z - 1.9 or d > z + 1.9 for z in zs[e.id])): quad(e, d, q, off - w / 2, off + w / 2, col)
            d += dash[0] + dash[1]
    for e in sorted(net.edges.values(), key=lambda e: e.id):
        L = e.line.length; a, b = e.ta, L - e.tb; w = e.c['w'] / 2; na, nb = net.nodes[e.a], net.nodes[e.b]
        if e.tag == 'hw': continue                                   # drawn with the highway itself
        if b - a < 2: continue
        ca, cb = na['ctl'].get(e.id), nb['ctl'].get(e.id); a2 = a + (5 if ca == 'signal' else 0); b2 = b - (5 if cb == 'signal' else 0)
        if e.cls == 'A':
            run(e, 0, .12, a2, b2, (4, 2)); run(e, .0, .12, a2, b2, (4, 2)) if False else None
            for s in (1, -1):
                run(e, s * 3.3, .2, a2 + 1, b2 - 1); run(e, s * (w - .3), .09, a, b, None, 'y'); run(e, s * (w - .52), .09, a, b, None, 'y')
                if b2 - a2 > 16:
                    pts = offset_line(e.line, s * 3.4, a2 + 1, b2 - 1, 8); pt2 = offset_line(e.line, s * (w - .62), a2 + 1, b2 - 1, 8); red.append(Polygon(pts + pt2[::-1]))
        elif e.cls == 'B': run(e, 0, .11, a2, b2, (4, 2)); [run(e, s * (w - .3), .09, a, b, None, 'y') for s in (1, -1)]
        elif e.cls in ('L', 'S'): run(e, 0, .1, a, b, (2, 4))
        elif e.cls == 'ring2': run(e, 0, .11, a * 0 + .5, L - .5, (2, 3))
        elif e.cls == 'slip': [run(e, s * (w - .35), .12, a, b) for s in (1, -1)]
        if 'park' in e.c:
            for off in e.c['park']:
                s = 1 if off > 0 else -1; run(e, s * (w - 2.12), .08, a + 7, b - 7, (1.2, 4.2)); quad(e, a + 7, a + 7.1, s * (w - 2.1), s * (w - .1)); quad(e, b - 7.1, b - 7, s * (w - 2.1), s * (w - .1))
        for end, ctl, ins in ((e.b, cb, [l for l in e.c['lanes'] if l[1] > 0]), (e.a, ca, [l for l in e.c['lanes'] if l[1] < 0])):
            if not ins: continue
            atb = end == e.b; f = (lambda t: b - t) if atb else (lambda t: a + t); sgn = 1 if atb else -1
            lo, hi = (0, w - .15) if len(set(l[1] for l in e.c['lanes'])) == 2 else (-w + .15, w - .15)
            def bar(t0, t1, o0, o1): x, y = sorted((f(t0), f(t1))); quad(e, x, y, sgn * o0, sgn * o1)
            if ctl == 'signal':
                bar(4.6, 5.0, lo + .06, hi)
                for k in np.arange(-w + .3, w - .5, 1.0): bar(1.2, 1.32, k, k + .5); bar(3.7, 3.82, k, k + .5)     # studs of the crossing
            elif ctl == 'stop': bar(.2, .6, lo + .06, hi)
            elif ctl in ('give', 'ring'):
                for r in (.2, .62):
                    for k in np.arange(lo + .1, hi - .5, .9): bar(r, r + .2, k, k + .6)
                if ctl == 'give' and b - a > 12:           # the triangle
                    m = sum(l[0] * l[1] for l in ins) / len(ins); ok = offset_line(e.line, 0, *sorted((f(2.2), f(5.6))), 1e9)
                    for (o0, t0), (o1, t1) in (((-.55, 5.4), (.55, 5.4)), ((-.55, 5.4), (0, 2.4)), ((.55, 5.4), (0, 2.4))):
                        pa = offset_line(e.line, sgn * (m + o0), f(t0), f(t0) + .01)[0]; pb = offset_line(e.line, sgn * (m + o1), f(t1), f(t1) + .01)[0]; M.append(('w', list(LineString([pa, pb]).buffer(.07, cap_style='flat').exterior.coords)[:4]))
        for z in zs[e.id]:
            for k in np.arange(-w + .1, w - .3, 1.0): quad(e, z - 1.4, z + 1.4, k, min(w - .05, k + .5))
            for s in (-1, 1):
                for k in np.arange(-w + .2, w - .4, .9): quad(e, z + s * 2.2 - .08, z + s * 2.2 + .08, k, k + .45)
                for off in (0,) if e.cls != 'A' else (-3.3, 0, 3.3):
                    q0, q1 = sorted((z + s * 2.4, z + s * 6))
                    if q0 > a and q1 < b: quad(e, q0, q1, off - .05, off + .05)
    W['marks'] = M; carr = G['carr']; W['red'] = unary_union(red).intersection(carr)
    zb = unary_union([Polygon(offset_line(net.edges[i].line, -7, d - 2.4, d + 2.4, 9) + offset_line(net.edges[i].line, 7, d - 2.4, d + 2.4, 9)[::-1]) for i, d in W['zebra']]); W['red'] = W['red'].difference(zb)
