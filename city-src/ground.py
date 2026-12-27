"""Ground heights from the open terrain tiles on AWS (in London: Environment Agency LIDAR, 2 m, bare ground)."""
import io, os, math, urllib.request, functools
import numpy as np
from PIL import Image
Z = 15
CACHE = os.environ.get('CITY_CACHE', '/tmp/city')

@functools.lru_cache(None)
def tile(x, y):
    path = f'{CACHE}/t-{Z}-{x}-{y}.png'
    if not os.path.exists(path):
        url = f'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{Z}/{x}/{y}.png'
        with urllib.request.urlopen(url) as r: open(path, 'wb').write(r.read())
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

def heights(lon, lat):
    """Metres above sea level at arrays of points, smoothly between the samples."""
    n = 256 * 2 ** Z
    px = (lon + 180) / 360 * n - .5
    r = np.radians(lat)
    py = (1 - np.arcsinh(np.tan(r)) / math.pi) / 2 * n - .5
    x0, y0 = int(px.min()) // 256, int(py.min()) // 256
    x1, y1 = (int(px.max()) + 1) // 256, (int(py.max()) + 1) // 256
    big = np.block([[tile(x, y) for x in range(x0, x1 + 1)] for y in range(y0, y1 + 1)])
    px, py = px - x0 * 256, py - y0 * 256
    i, j = np.floor(px).astype(int), np.floor(py).astype(int)
    a, b = px - i, py - j
    return (big[j, i] * (1 - a) + big[j, i + 1] * a) * (1 - b) + (big[j + 1, i] * (1 - a) + big[j + 1, i + 1] * a) * b
