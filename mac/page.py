# Puts an app's page together, as its Windows program does when it starts: page.py <app folder> <where to>
import base64, pathlib, re, sys

def notes(page):
    """The site's Notes and this app's own part, all in one file: on a Mac the page can't ask the app for files."""
    def put(mark, text):
        nonlocal page
        assert page.count(mark) == 1, mark
        page = page.replace(mark, text)
    for name in ('tool-look.css', 'notes.css'): put(f'<link rel="stylesheet" href="/{name}">', '<style>' + pathlib.Path(name).read_text() + '</style>')
    put('/neo-pixel-8.ttf', 'data:font/ttf;base64,' + base64.b64encode((app / 'src/neo-pixel-8.ttf').read_bytes()).decode())
    core = re.sub(r'^export ', '', pathlib.Path('notes-core.js').read_text(), flags=re.M)
    code, found = re.subn(r"^import \{([^}]*)\} from '/notes-core\.js[^']*';", lambda m: f'const {{{m[1]}}} = (() => {{\n{core}\nreturn {{{m[1]}}};\n}})();', pathlib.Path('notes.js').read_text(), flags=re.M)
    assert found == 1
    put('<script type="module" src="/notes.js"></script>', '<script type="module">' + code.replace('</script', '<\\/script') + '</script>')
    put('<script type="module" src="/neo-notes-app.js"></script>', '<script type="module">' + (app / 'ui/app.js').read_text().replace('</script', '<\\/script') + '</script>')
    return page

app, to = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
page = (app / 'ui/index.html').read_text()
parts = {
    '/*APP*/': 'ui/app.js', '/*STRINGS*/': 'ui/strings.js', '/*PIN*/': 'ui/pin.txt', '/*MACRO*/': 'ui/macro.js',
}
for mark, file in parts.items():
    if mark in page: page = page.replace(mark, (app / file).read_text(), 1)
page = page.replace('/*FONT*/', base64.b64encode((app / 'src/neo-pixel-8.ttf').read_bytes()).decode(), 1)
if app.name == 'neo-notes': page = notes(page)
(to / 'page.html').write_text(page)
