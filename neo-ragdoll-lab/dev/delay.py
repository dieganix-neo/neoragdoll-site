# how late the other one is seen: where he says he is against where he is shown, both with the time
import sys
def read(f): return [tuple(map(float, l.split())) for l in open(f) if len(l.split()) == 5]
def at(rows, t, i):
    import bisect; k = bisect.bisect_left([r[0] for r in rows], t); return None if k == 0 or k >= len(rows) else rows[k][i]
h, j = read(sys.argv[1] + '.host'), read(sys.argv[1] + '.join')
for name, true, seen in (('host', h, j), ('guest', j, h)):
    best = None; times = [r[0] for r in true]
    for ms in range(0, 400, 10):
        e = []
        for r in seen[::6]:
            t = r[0] - ms / 1000
            import bisect; k = bisect.bisect_left(times, t)
            if 0 < k < len(true): e.append(((true[k][1] - r[3]) ** 2 + (true[k][2] - r[4]) ** 2) ** .5)
        if e:
            m = sum(e) / len(e)
            if best is None or m < best[1]: best = (ms, m)
    print(f'DELAY the {name} is seen {best[0]} ms late, {best[1] * 100:.1f} cm off on average')
