#!/usr/bin/env python3
"""Adds a version stamp to every local script, stylesheet and font URL (?v=...), so browsers,
including iOS ones, always load the newest files after a deploy.
Run before committing: python3 stamp.py"""
import re, time, pathlib
v = time.strftime('%Y%m%d%H%M%S')
pat = re.compile(r"""((?:from\s+|import\s*\(\s*|new Worker\(|src=)["'])(/[\w./-]+\.js)(?:\?v=\w+)?(["'])""")
# Stylesheets and the site font, plus the pages outside the top folder. /server/ keeps its own versions.
assets = re.compile(r"""((?:href=|src=|data-worker=)["']|url\(["']?)(/[\w./-]+\.(?:css|woff2|js))(?:\?v=\w+)?""")
extra = [pathlib.Path(f) for f in ('passwords/index.html', '2fa/index.html', '2fa/app.js', 'typetest/index.html', 'typetest/app.js', 'krillion/index.html', 'krillion/style.css', 'krillion/app.js', 'krillion/scene.js', 'city/index.html', 'city/city.js', 'city/mesh-worker.js', 'city/app/index.html', 'city/app/app.js', 'city/app/tile-worker.js', 'functions/v/[id].js', 'font/neo-pixel.css', 'apps/index.html')]
for p in list(pathlib.Path('.').glob('*.html')) + list(pathlib.Path('.').glob('*.js')) + list(pathlib.Path('games').glob('*')) + [p for d in ('flight', 'marrow-lane') for p in pathlib.Path(d).iterdir() if p.suffix in ('.js', '.html', '.css')] + extra:
    if p.suffix == '.bin': continue
    s = p.read_text()
    n = pat.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={v}{m.group(3)}", s)
    n = assets.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={v}", n)
    if n != s:
        p.write_text(n)
        print('stamped', p)
# Files in games/ that the tests load in Node name each other with ./ instead of /games/.
for p in pathlib.Path('games').glob('lives-*.js'):
    s = p.read_text(); n = re.sub(r"(from ')(\./[\w-]+\.js)(?:\?v=\w+)?(')", lambda m: f"{m.group(1)}{m.group(2)}?v={v}{m.group(3)}", s)
    if n != s: p.write_text(n)
# The middleware lets browsers keep a file only under the name of its own version.
pathlib.Path('functions/_lib/stamp.js').write_text(f"// Written by stamp.py: the version of this copy of the site.\nexport const STAMP = '{v}';\n")
