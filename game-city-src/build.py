"""Builds the whole city: python3 build.py (about four minutes). Then run checks.py, which reads only the files this writes."""
import pickle, sys, time, tempfile, os
import roads, traffic, geo, place, props, bake

def stage1():
    R = roads.build(); print('streets', dict(roads.fill(R))); net = R['net']
    traffic.names(net, roads.style_at); print('one-way streets', traffic.one_ways(net)); net.trims(); lanes, C = traffic.connect(net)
    G = geo.ground(R, C); S, sol = geo.structures(R, G); return R, G, S, sol, lanes, C
def stage2(w):
    R, G, S, sol, lanes, C = w; W = place.place(R, G, sol); props.furnish(R, G, W, lanes, C); props.markings(R, G, W, lanes, C)
    print('buildings', len(W['b']), 'props', len(W['props']), 'parked', len(W['cars'])); W.pop('space'); return W

if __name__ == '__main__':
    t = time.time(); cache = os.path.join(tempfile.gettempdir(), 'game-city'); os.makedirs(cache, exist_ok=True); at = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    f = [os.path.join(cache, 'stage%d.pkl' % i) for i in (1, 2)]
    if at <= 1: w = stage1(); pickle.dump(w, open(f[0], 'wb'))
    else: w = pickle.load(open(f[0], 'rb'))
    print('roads done', round(time.time() - t))
    if at <= 2: W = stage2(w); pickle.dump((w[0], w[1], W), open(f[1], 'wb')); w = (w[0], w[1], *w[2:])
    else: R, G, W = pickle.load(open(f[1], 'rb')); w = (R, G, *w[2:])
    print('placing done', round(time.time() - t)); R, G, S, sol, lanes, C = w
    bake.bake(R, G, S, W, lanes, C, sol); bake.overview(R, G, W); bake.street_map(R, G, W); bake.stamp(); print('all done', round(time.time() - t))
