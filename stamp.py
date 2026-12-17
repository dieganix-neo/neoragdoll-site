#!/usr/bin/env python3
"""Adds a version stamp to every local script URL (?v=...), so browsers,
including iOS ones, always load the newest files after a deploy.
Run before committing: python3 stamp.py"""
import re, time, pathlib
v = time.strftime('%Y%m%d%H%M%S')
pat = re.compile(r"""((?:from\s+|import\s*\(\s*|src=)["'])(/[\w./-]+\.js)(?:\?v=\w+)?(["'])""")
for p in list(pathlib.Path('.').glob('*.html')) + list(pathlib.Path('.').glob('*.js')):
    s = p.read_text()
    n = pat.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={v}{m.group(3)}", s)
    if n != s:
        p.write_text(n)
        print('stamped', p)
