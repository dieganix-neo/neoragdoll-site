"""Who may go where, and when: one-way streets, turns, give ways, stop signs, lights, zebra crossings, names, bus routes."""
import math, random
from collections import defaultdict
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely.geometry import LineString, Point
from shapely import STRtree
from net import CLASSES, bezier, heading, offset_line

rnd = random.Random(77)
A1 = 'Alder Amber Anchor Apple Ash Bakers Barley Beacon Birch Bishops Blackthorn Bramble Brewers Bridle Brook Candle Carver Cedar Chandler Cherry Clover Cobble Coopers Copper Corder Cotton Cradle Crane Crescent Dapple Derby Dove Drapers Dyers Elder Elm Ember Falcon Fennel Fern Ferry Finch Fletcher Flint Foundry Foxglove Garnet Gilder Glover Gorse Granary Harbour Harrow Hawthorn Hazel Heron Holly Hopper Ivory Ivy Jasmine Juniper Kestrel Kiln Lacey Larch Laurel Lavender Linden Linnet Loom Lyric Magpie Mallow Maple Marlin Marten Mason Meadow Millers Mint Moss Mulberry Myrtle Nettle Nightingale Oak Olive Osprey Otter Paper Pearl Pepper Pilgrim Pine Plover Poplar Potter Primrose Quarry Quill Raven Reed Ribbon Robin Rosemary Rowan Ruby Rush Saddler Saffron Sage Sailmaker Sandpiper Sexton Shepherd Silver Skylark Slate Smithy Sorrel Sparrow Spindle Starling Stone Swallow Swan Sycamore Tanner Teal Thatcher Thimble Thistle Tiller Tinker Topaz Turner Velvet Vine Violet Walnut Weaver Wharf Wheelwright Willow Winter Wren Yarrow Yew'.split()
SUF = dict(terrace=['Road', 'Street', 'Street', 'Road', 'Grove', 'Terrace'], semis=['Avenue', 'Gardens', 'Drive', 'Way', 'Crescent'], estate=['Street', 'Road', 'Walk', 'Way'],
           newbuild=['Wharf', 'Lane', 'Way', 'Street'], industrial=['Works Road', 'Way', 'Industrial Way', 'Yard Road'], downtown=['Street', 'Place', 'Row', 'Exchange'], mixed=['Street', 'Row', 'Lane'], midtown=['Street', 'Row', 'Plaza'], villas=['Drive', 'Heights', 'View', 'Rise'], suburb=['Avenue', 'Drive', 'Street', 'Way'])

def names(net, style_at):
    by = defaultdict(list)
    for e in net.edges.values():
        if e.name and e.name[0] == '#': by[e.name].append(e)
    used = set(); order = A1[:]; rnd.shuffle(order); k = 0
    for key in sorted(by, key=lambda s: int(s[1:])):
        es = by[key]; st = style_at(es[0].line.interpolate(.5, normalized=True))[0]
        ends = [n for e in es for n in (e.a, e.b) if net.nodes[n]['kind'] == 'dead']; L = sum(e.line.length for e in es)
        suf = ['Close', 'Court', 'Mews'] if ends and L < 160 else SUF[st]
        while True:
            nm = order[k % len(order)] + ' ' + rnd.choice(suf); k += 1
            if nm not in used: break
        used.add(nm)
        for e in es: e.name = nm

def strong(net):
    ids = {n: i for i, n in enumerate(net.nodes)}; r, c = [], []
    for e in net.edges.values():
        r.append(ids[e.a]); c.append(ids[e.b])
        if any(l[1] < 0 for l in e.c['lanes']): r.append(ids[e.b]); c.append(ids[e.a])
    return connected_components(coo_matrix((np.ones(len(r)), (r, c)), shape=(len(ids),) * 2), connection='strong')[0]

def one_ways(net):
    by = defaultdict(list)
    for e in net.edges.values():
        if e.tag == 'local': by[e.name].append(e)
    done = 0; d = 1; base = strong(net); assert base == 1, base
    for nm in sorted(by):
        es = by[nm]
        if len(es) < 2 or any(net.nodes[n]['kind'] == 'dead' for e in es for n in (e.a, e.b)) or rnd.random() > .42: continue
        was = [(e, e.a, e.b, e.line) for e in es]; d = -d
        for e in es:
            if d < 0: e.a, e.b, e.line = e.b, e.a, LineString(list(e.line.coords)[::-1])
            e.cls = 'O'
        if strong(net) != 1:
            for e, a, b, l in was: e.a, e.b, e.line, e.cls = a, b, l, 'L'
        else: done += 1
    return done

def turn(d, e):
    left = e[0] * d[1] - e[1] * d[0]; dot = d[0] * e[0] + d[1] * e[1]; a = math.degrees(math.atan2(left, dot))
    return ('u' if abs(a) > 150 else 'l' if a > 36 else 'r' if a < -36 else 's'), a

def connect(net):
    """All permitted turns with their paths, and which of them cross each other."""
    lanes, ins, outs = net.lanes(); C = []
    for n, nd in net.nodes.items():
        kind = nd['kind']; I, O = ins[n], outs[n]; arms = net.adj[n]; nd['conn'] = []
        # who gives way: the best-ranked road through the junction goes first
        prio = {}
        if kind in ('tee', 'cross', 'bend'):
            best = None
            for i in arms:
                for j in arms:
                    if i < j:
                        e, f = net.edges[i], net.edges[j]; u, v = e.dir_at(n), f.dir_at(n); st = -(u[0] * v[0] + u[1] * v[1])
                        sc = min(e.c['rank'], f.c['rank']) * 3 + st + (1.0 if e.name == f.name else 0)
                        if st > .5 and (best is None or sc > best[0]): best = (sc, i, j)
            for i in arms: prio[i] = 2 if best and i in best[1:] else 1
        nd['ctl'] = {}
        for i in arms:
            e = net.edges[i]
            if kind == 'signal': nd['ctl'][i] = 'signal'
            elif kind == 'ring': nd['ctl'][i] = 'free' if e.tag == 'ring' else 'ring'
            elif kind in ('tee', 'cross') and prio[i] == 1:
                u = e.dir_at(n); worst = min(abs(math.degrees(math.acos(max(-1, min(1, u[0] * net.edges[j].dir_at(n)[0] + u[1] * net.edges[j].dir_at(n)[1]))))) for j in arms if j != i)
                nd['ctl'][i] = 'stop' if worst < 74 and kind == 'tee' else 'give'
            else: nd['ctl'][i] = 'free'
        for li in I:
            ei = net.edges[li['edge']]; din = heading(li['pts'][-2], li['pts'][-1])
            for lo in O:
                eo = net.edges[lo['edge']]; dout = heading(lo['pts'][0], lo['pts'][1])
                if eo is ei:
                    if kind != 'dead': continue
                    c = (nd['x'], nd['z']); back = (-din[0], -din[1]); L = (din[1], -din[0]); R = 5.4
                    cc = (c[0] + back[0] * .3, c[1] + back[1] * .3)
                    arc = [(cc[0] + R * (L[0] * math.cos(t) + din[0] * math.sin(t)), cc[1] + R * (L[1] * math.cos(t) + din[1] * math.sin(t))) for t in np.linspace(.0, math.pi, 13)]
                    p = li['pts'][-1]; q = lo['pts'][0]
                    pts = bezier(p, din, arc[0], din, 6) + arc[1:-1] + bezier(arc[-1], back, q, dout, 6)
                    C.append(dict(a=li['id'], b=lo['id'], n=n, pts=pts, t='u')); continue
                t, ang = turn(din, dout)
                two_in = len([l for l in I if l['edge'] == ei.id]); two_out = len([l for l in O if l['edge'] == eo.id])
                outer_in = li['off'] * li['dir'] == max(l['off'] * l['dir'] for l in I if l['edge'] == ei.id)
                offs = [l['off'] * l['dir'] for l in O if l['edge'] == eo.id]; outer_out = lo['off'] * lo['dir'] == max(offs); inner_out = lo['off'] * lo['dir'] == min(offs)
                if kind in ('diverge', 'merge'):
                    if ei.cls == 'hw' and eo.cls == 'hw' and li['off'] != lo['off']: continue
                    if ei.cls == 'slip' and lo['off'] != 3.6: continue
                    if eo.cls == 'slip' and li['off'] != 3.6: continue
                    t = 's' if ei.cls == eo.cls else 'l'
                elif kind == 'ring':
                    if ei.tag == 'ring' and eo.tag == 'ring':
                        if li['off'] != lo['off']: continue
                        t = 's'
                    elif eo.tag == 'ring':
                        if two_out == 2:
                            if two_in == 1 and not outer_out: continue
                            if two_in >= 2 and (outer_in != outer_out): continue
                        t = 'l'
                    elif ei.tag == 'ring':
                        if two_in == 2 and not outer_in and (two_out == 1 or not inner_out): continue
                        if two_in == 2 and outer_in and two_out > 1 and inner_out and two_out == 3: continue
                        t = 'l'
                    else: continue
                else:
                    if t == 'u': continue
                    if two_in == 2:
                        if t == 'l' and not outer_in: continue
                        if t == 'r' and outer_in: continue
                        if t == 's':
                            if two_out == 2 and outer_in != outer_out: continue
                            if two_out == 1 and outer_in: 
                                if any(turn(din, heading(l['pts'][0], l['pts'][1]))[0] == 'l' for l in O if l['edge'] != ei.id): continue
                    if two_out == 2 and t in 'rs' and two_in == 1 and outer_out: continue
                p, q = li['pts'][-1], lo['pts'][0]
                D = math.dist(p, q); k = D * (.36 + .1 * (1 - din[0] * dout[0] - din[1] * dout[1])); bz = [p, (p[0] + din[0] * k, p[1] + din[1] * k), (q[0] - dout[0] * k, q[1] - dout[1] * k), q]
                C.append(dict(a=li['id'], b=lo['id'], n=n, pts=bezier(p, din, q, dout, k=k), t=t, bz=bz))
    for i, c in enumerate(C): c['id'] = i; net.nodes[c['n']]['conn'].append(i); c['line'] = LineString(c['pts'])
    lane = {l['id']: l for l in lanes}
    for n, nd in net.nodes.items():
        cs = [C[i] for i in nd['conn']]
        for c in cs:
            e = net.edges[lane[c['a']]['edge']]; ctl = nd['ctl'].get(e.id, 'free')
            if nd['kind'] in ('merge', 'diverge'): ctl = 'give' if e.cls == 'slip' else 'free'
            c['ctl'] = ctl; c['x'] = []
            c['p'] = 3 if ctl in ('free', 'signal') else 1
            if ctl == 'free' and nd['kind'] == 'ring' and not lane[c['a']]['off'] > -1 and net.edges[lane[c['b']]['edge']].tag != 'ring': c['p'] = 2
            if c['t'] == 'r' and ctl in ('free', 'give', 'stop'): c['p'] -= 1
        for i, c in enumerate(cs):
            for d in cs[i + 1:]:
                if c['a'] == d['a']: continue
                if c['b'] == d['b'] or c['line'].distance(d['line']) < 2.3: c['x'].append(d['id']); d['x'].append(c['id'])
    # lights: every arm has its own green, so no two streams that cross ever run together; everyone stops for people on foot
    for n, nd in net.nodes.items():
        if nd['kind'] != 'signal': continue
        arms = sorted(net.adj[n], key=lambda i: math.atan2(*net.edges[i].dir_at(n)[::-1])); t = 0; nd['phase'] = {}
        for i in arms:
            g = 12 if net.edges[i].cls == 'A' else 9
            nd['phase'][i] = (t, t + g); t += g + 3 + 2          # green, 3 s amber, 2 s all red
        nd['walk'] = (t, t + 8); nd['cycle'] = t + 8 + 3
        nd['shift'] = int((nd['x'] * .07 + nd['z'] * .05) % nd['cycle'])
    return lanes, C

def lane_graph_scc(net, lanes, C):
    r = [c['a'] for c in C]; c_ = [c['b'] for c in C]
    for e in net.edges.values():                 # changing lane, same direction, on the same road
        for i in e.lanes:
            for j in e.lanes:
                if i != j and lanes[i]['dir'] == lanes[j]['dir']: r.append(i); c_.append(j)
    return connected_components(coo_matrix((np.ones(len(r)), (r, c_)), shape=(len(lanes),) * 2), connection='strong')

def zebras(net):
    """Zebra crossings on main roads, about one every 300 m, away from junctions and flyovers."""
    out = []; pts = []
    for e in sorted(net.edges.values(), key=lambda e: e.id):
        if e.cls not in ('A', 'B') and not (e.tag == 'spine'): continue
        room = e.line.length - e.ta - e.tb
        if room < 26: continue
        d = e.ta + room / 2; p = e.line.interpolate(d)
        if any(math.hypot(p.x - q[0], p.y - q[1]) < 210 for q in pts): continue
        pts.append((p.x, p.y)); out.append((e.id, d))
    return out
