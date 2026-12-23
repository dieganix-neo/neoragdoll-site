#!/usr/bin/env python3
"""Builds build/neo-villager-jobs.jar with the plain Java 25 compiler: python3 build.py
Minecraft ships unobfuscated since 26.1, so no Gradle or mappings are needed.
Downloads are kept in .cache and checked against the hashes below."""
import hashlib, pathlib, shutil, subprocess, urllib.request, zipfile

HERE = pathlib.Path(__file__).resolve().parent
CACHE = HERE / '.cache'
BUILD = HERE / 'build'

# name: (url, sha256)
DOWNLOADS = {
    'server.jar': ('https://piston-data.mojang.com/v1/objects/61082a6d523bb729ae1e775a0c3c74bdee576c27/server.jar', '1b7108022d738aa558ae4834cc361f9fc0082f63b9d4962f21b191866e62465d'),
    'fabric-api.jar': ('https://cdn.modrinth.com/data/P7dR8mSH/versions/ePTbzLyF/fabric-api-0.170.0%2B26.4.1.jar', '649df19056da119fea75615b92ec2d33998c3cec23c519c0c7c7feb1a30b9af1'),
    'fabric-loader.jar': ('https://maven.fabricmc.net/net/fabricmc/fabric-loader/0.20.1/fabric-loader-0.20.1.jar', 'd0c5a082e07410aaff9de7ab196aa6b4236002870f9ba3ad5c1260fcce5110ad'),
    'sponge-mixin.jar': ('https://maven.fabricmc.net/net/fabricmc/sponge-mixin/0.17.5+mixin.0.8.7/sponge-mixin-0.17.5+mixin.0.8.7.jar', '03f0065023bfc3045d71bfb99872451d9ad5a0800a5a0dac34ab8c7d5c134f5d'),
    # Only test.py needs the rest.
    'asm.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm/9.10.1/asm-9.10.1.jar', 'ed825d10ab1399c8c0cb669e688cf0c8c82629b4c8399b58352b68e92ca10fcb'),
    'asm-analysis.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm-analysis/9.10.1/asm-analysis-9.10.1.jar', 'dede75a21306b65974ecd8f87114ff6970f09fb794157a4ca09ab25c888c2bfc'),
    'asm-commons.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm-commons/9.10.1/asm-commons-9.10.1.jar', '6d0abefb7cbf972ea16edb37ec14835372505063a45f976ab7ea889ed9497895'),
    'asm-tree.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm-tree/9.10.1/asm-tree-9.10.1.jar', '3dfb0d5b6a106cd40b5b250e39935fbf2f927f4477546a5369a3ac609cf0506b'),
    'asm-util.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm-util/9.10.1/asm-util-9.10.1.jar', '1bb99d091fba2597dc6d51193e9bbcf0d8447e7ed96bd8f0198b18152f09655c'),
}


def download(name):
    url, sha256 = DOWNLOADS[name]
    path = CACHE / name
    if not path.exists():
        CACHE.mkdir(exist_ok=True)
        with urllib.request.urlopen(url) as r:
            path.write_bytes(r.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha256:
        path.unlink()
        raise SystemExit(f'{name} is not the expected file, so it was deleted. Run this again.')
    return path


def main():
    shutil.rmtree(BUILD, ignore_errors=True)
    libs, classes = BUILD / 'libs', BUILD / 'classes'
    classes.mkdir(parents=True)
    libs.mkdir()
    # The Minecraft and Fabric API jars both hold the real jars inside them.
    for name in ('server.jar', 'fabric-api.jar'):
        with zipfile.ZipFile(download(name)) as z:
            for entry in z.namelist():
                if entry.endswith('.jar'):
                    (libs / entry.rsplit('/', 1)[-1]).write_bytes(z.read(entry))
    for name in ('fabric-loader.jar', 'sponge-mixin.jar'):
        shutil.copy(download(name), libs)

    sources = [str(p) for p in sorted((HERE / 'src').rglob('*.java'))]
    subprocess.run(['javac', '--release', '25', '-proc:none', '-cp', f'{libs}/*', '-d', str(classes), *sources], check=True)

    jar = BUILD / 'neo-villager-jobs.jar'
    with zipfile.ZipFile(jar, 'w', zipfile.ZIP_DEFLATED) as z:
        for root in (HERE / 'resources', classes):
            for p in sorted(root.rglob('*')):
                if p.is_file():
                    info = zipfile.ZipInfo(p.relative_to(root).as_posix())   # fixed date: same source, same jar
                    z.writestr(info, p.read_bytes(), zipfile.ZIP_DEFLATED)
    print(jar)


if __name__ == '__main__':
    main()
