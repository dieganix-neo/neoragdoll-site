#!/usr/bin/env python3
"""Builds build/neo-sortitems.jar with the plain Java 25 compiler: python3 build.py
Minecraft ships unobfuscated since 26.1, so no Gradle or mappings are needed.
Downloads are kept in .cache and checked against the hashes below."""
import hashlib, os, pathlib, shutil, subprocess, urllib.request, zipfile

HERE = pathlib.Path(__file__).resolve().parent
CACHE = HERE / '.cache'
BUILD = HERE / 'build'

# name: (url, sha256)
DOWNLOADS = {
    'server.jar': ('https://piston-data.mojang.com/v1/objects/61082a6d523bb729ae1e775a0c3c74bdee576c27/server.jar', '1b7108022d738aa558ae4834cc361f9fc0082f63b9d4962f21b191866e62465d'),
    'fabric-api.jar': ('https://cdn.modrinth.com/data/P7dR8mSH/versions/ePTbzLyF/fabric-api-0.170.0%2B26.4.1.jar', '649df19056da119fea75615b92ec2d33998c3cec23c519c0c7c7feb1a30b9af1'),
    'fabric-loader.jar': ('https://maven.fabricmc.net/net/fabricmc/fabric-loader/0.20.1/fabric-loader-0.20.1.jar', 'd0c5a082e07410aaff9de7ab196aa6b4236002870f9ba3ad5c1260fcce5110ad'),
    # The part for players' own games is compiled against these two.
    'client.jar': ('https://piston-data.mojang.com/v1/objects/4c2bf9e253762186ec9d85a4583ace96caa2a82e/client.jar', '14299f656b8cd21c26192296a43617c345479f7223e7e58b5383c90e3c459bb3'),
    'modmenu.jar': ('https://cdn.modrinth.com/data/mOgUt4GM/versions/YGfRZrvk/modmenu-22.0.0-rc.3.jar', '307fbd469c5072cc7ed3dd72e3d392b7f625197272d92266cddea78d40adffc2'),
    # Only test.py needs the rest.
    'asm.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm/9.10.1/asm-9.10.1.jar', 'ed825d10ab1399c8c0cb669e688cf0c8c82629b4c8399b58352b68e92ca10fcb'),
    'asm-analysis.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm-analysis/9.10.1/asm-analysis-9.10.1.jar', 'dede75a21306b65974ecd8f87114ff6970f09fb794157a4ca09ab25c888c2bfc'),
    'asm-commons.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm-commons/9.10.1/asm-commons-9.10.1.jar', '6d0abefb7cbf972ea16edb37ec14835372505063a45f976ab7ea889ed9497895'),
    'asm-tree.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm-tree/9.10.1/asm-tree-9.10.1.jar', '3dfb0d5b6a106cd40b5b250e39935fbf2f927f4477546a5369a3ac609cf0506b'),
    'asm-util.jar': ('https://maven.fabricmc.net/org/ow2/asm/asm-util/9.10.1/asm-util-9.10.1.jar', '1bb99d091fba2597dc6d51193e9bbcf0d8447e7ed96bd8f0198b18152f09655c'),
    'sponge-mixin.jar': ('https://maven.fabricmc.net/net/fabricmc/sponge-mixin/0.17.5+mixin.0.8.7/sponge-mixin-0.17.5+mixin.0.8.7.jar', '03f0065023bfc3045d71bfb99872451d9ad5a0800a5a0dac34ab8c7d5c134f5d'),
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


def compile_java(sources, classpath, target):
    subprocess.run(['javac', '--release', '25', '-proc:none', '-cp', os.pathsep.join(map(str, classpath)), '-d', str(target), *map(str, sources)], check=True)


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
    shutil.copy(download('fabric-loader.jar'), libs)

    # The server part is compiled without the client jar, so it can't use anything a server doesn't have.
    sources = sorted((HERE / 'src').rglob('*.java'))
    for_client = [p for p in sources if p.parent.name == 'client']
    compile_java([p for p in sources if p not in for_client], [f'{libs}/*'], classes)
    compile_java(for_client, [classes, download('client.jar'), download('modmenu.jar'), f'{libs}/*'], classes)

    jar = BUILD / 'neo-sortitems.jar'
    with zipfile.ZipFile(jar, 'w', zipfile.ZIP_DEFLATED) as z:
        for root in (HERE / 'resources', classes):
            for p in sorted(root.rglob('*')):
                if p.is_file():
                    info = zipfile.ZipInfo(p.relative_to(root).as_posix())   # fixed date: same source, same jar
                    z.writestr(info, p.read_bytes(), zipfile.ZIP_DEFLATED)
    print(jar)


if __name__ == '__main__':
    main()
