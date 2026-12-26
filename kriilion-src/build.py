#!/usr/bin/env python3
"""Builds /functions/_lib/kriilion-bank.js: every prompt, its answers and how common each one really is.

How common an answer is comes from measured data, never from a guess:
  - Google Books "English One Million" n-grams, books printed since 1980, case-sensitive, so that
    Turkey the country is not turkey the bird (https://storage.googleapis.com/books/ngrams/books/datasetsv2.html, CC BY 3.0)
  - wordfreq by Robyn Speer: Wikipedia, subtitles, news, books, the web, Twitter and Reddit
    (https://pypi.org/project/wordfreq/, data CC BY-SA 4.0)
Which answers count comes from lists.txt (written for this game), WordNet 3.1, the npm packages world-countries,
pokemon and periodic-table, and the word list an-array-of-english-words.

  - GloVe word vectors (public domain), from the npm package wink-embeddings-sg-100d

Usage: python3 build.py <folder of n-gram totals> <folder of unpacked npm packages> <vec.npz: w = words, v = vectors>
An n-gram file has one "words<tab>count" line per n-gram; one file per part, named 1-*.tsv and 2-*.tsv."""
import sys, json, re, glob, math, unicodedata, pathlib, collections
import numpy as np
from wordfreq import zipf_frequency

grams_dir, npm = sys.argv[1], sys.argv[2]
here = pathlib.Path(__file__).parent
pkg = lambda name: glob.glob(f'{npm}/{name}-*/package')[0]

def key(s):
    s = unicodedata.normalize('NFKD', s.lower()).encode('ascii', 'ignore').decode()
    s = s.replace('&', ' and ')
    s = re.sub(r"['.]", '', s)
    s = re.sub(r'[^a-z0-9]+', ' ', s).strip()
    return re.sub(r'^(the|a|an) (?=.)', '', s)

# ---------- how common ----------
wanted_later = {}
one, two = {}, {}
print('reading n-grams', file=sys.stderr)
for f in glob.glob(f'{grams_dir}/1-*.tsv'):
    for line in open(f, encoding='ascii', errors='ignore'):
        w, n = line.rsplit('\t', 1); one[w] = int(n)
for f in glob.glob(f'{grams_dir}/2-*.tsv'):
    for line in open(f, encoding='ascii', errors='ignore'):
        w, n = line.rsplit('\t', 1); two[w] = int(n)
TOTAL = sum(one.values())
zipf = lambda count: math.log10(count / TOTAL * 1e9) if count else 0

def books(words, proper):
    """The scale is Zipf: 3 is once per million words, 6 is once per thousand."""
    forms = [' '.join(words)] if proper else {' '.join(words), ' '.join(w.lower() for w in words)}
    best = 0
    for form in forms:
        ws = form.split(' ')
        if len(ws) == 1: n = one.get(ws[0], 0)
        else: n = min(two.get(f'{a} {b}', 0) for a, b in zip(ws, ws[1:]))
        best = max(best, zipf(n))
    return best

def common(name, proper, person=False):
    name = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode()
    words = re.sub(r"[^A-Za-z' .-]", ' ', name).replace('-', ' ').split()
    if not words: return 0
    b = books(words, proper)
    if len(words) > 1:
        # The books stop in 2008. A newer name is about as common as its rarest word, if that word is itself a name (Sheeran).
        rarest = min(words, key=lambda w: zipf_frequency(w.lower(), 'en'))
        if proper and one.get(rarest, 0) >= one.get(rarest.lower(), 0): b = max(b, 2.2 + (zipf_frequency(rarest.lower(), 'en') - 3) * (.5 if person else .3))
        return b
    w = words[0]
    modern = zipf_frequency(w.lower(), 'en')
    if not proper: return (b + modern) / 2 if b else max(0, modern - .5)
    # Everyday words hide names ("rose", "trump"): only what is left after the everyday use counts.
    everyday = zipf(one.get(w.lower(), 0))
    if modern < everyday + .5: return b
    name = math.log10(10 ** modern - 10 ** everyday) if everyday else modern
    return max((b + name) / 2, name - .5)

# ---------- how much an answer belongs to its question ----------
# "Orange" and "Jordan" are common words, but not because people talk about fruit or shoes. GloVe word vectors,
# made from Wikipedia and news text, say how close a word is to the others on its list; words used mostly for
# something else count as rarer answers. Lists marked n (places, names, Pokemon)
# and f (full names of people) don't need it.
PULL = 5
glove = np.load(sys.argv[3])
VEC = glove['v'] / np.linalg.norm(glove['v'], axis=1, keepdims=True)
AT = {w: i for i, w in enumerate(glove['w'].tolist())}
def vector(name):
    at = [AT[w] for w in re.findall('[a-z]+', key(name)) if w in AT and w not in ('of', 'the', 'and', 'a', 'in', 'to')]
    if not at: return None
    v = VEC[at].sum(0); return v / np.linalg.norm(v)

# ---------- where answers come from ----------
def wordnet():
    S = {}
    for l in open(pkg('wordnet-db') + '/dict/data.noun', encoding='latin1'):
        if l[0] == ' ': continue
        p = l.partition('|')[0].split(); n = int(p[3], 16); i = 4 + 2 * n
        words = [p[4 + 2 * j].replace('_', ' ') for j in range(n)]
        S[p[0]] = (words, [p[i + 2 + 4 * j] for j in range(int(p[i])) if p[i + 1 + 4 * j] in ('~', '~i')])
    return S
WN = wordnet()
def below(root):
    out, todo, seen = [], list(WN[root][1]), set()
    while todo:
        x = todo.pop()
        if x in seen: continue
        seen.add(x); words, kids = WN[x]; todo += kids
        # Latin names of whole families ("genus Canis", "Canidae") are not answers anyone means
        words = [w for w in words if not re.match(r'(genus|family|order|class|suborder|superfamily|subfamily|phylum|subclass|division) ', w) and not re.search(r'(idae|inae|iformes|aceae)$', w)]
        latin = [w for w in words if ' ' in w and w[0].isupper() and w.split()[1].islower() and len(w.split()) == 2 and w.split()[1].endswith(('us', 'a', 'is', 'um', 'i', 'ae', 'ens', 'or', 'ix', 'ex', 'es', 'e', 'on', 'os'))]
        words = [w for w in words if w not in latin and not re.search(r'[()\d]', w)]
        if words: out.append(words)
    return out
COUNTRIES = json.load(open(pkg('world-countries') + '/countries.json'))
EXTRA = {'United Kingdom': 'UK=Great Britain=Britain=England', 'United States': 'USA=America=US=United States of America', 'United Arab Emirates': 'UAE=Emirates', 'Netherlands': 'Holland=The Netherlands', 'Czechia': 'Czech Republic', 'Myanmar': 'Burma', 'DR Congo': 'Democratic Republic of the Congo=DRC=Congo Kinshasa', 'Republic of the Congo': 'Congo=Congo Brazzaville', 'Turkey': 'Turkiye', 'Eswatini': 'Swaziland', 'Cape Verde': 'Cabo Verde', 'North Macedonia': 'Macedonia', 'Timor-Leste': 'East Timor', 'Vatican City': 'Vatican', 'Bosnia and Herzegovina': 'Bosnia', 'Saint Vincent and the Grenadines': 'St Vincent and the Grenadines=St Vincent', 'Saint Kitts and Nevis': 'St Kitts and Nevis=St Kitts', 'Saint Lucia': 'St Lucia', 'Trinidad and Tobago': 'Trinidad', 'Antigua and Barbuda': 'Antigua', 'Ivory Coast': "Cote d'Ivoire", 'Micronesia': 'Federated States of Micronesia', 'Papua New Guinea': 'PNG', 'New Zealand': 'NZ', 'Saudi Arabia': 'KSA'}
OLD_SPELLING = {'Kyiv': 'Kiev', 'Astana': 'Nur-Sultan', "N'Djamena": 'Ndjamena', 'Washington D.C.': 'Washington DC=Washington', 'City of San Marino': 'San Marino', 'Yangon': 'Rangoon', 'Ulan Bator': 'Ulaanbaatar', "St. George's": "Saint George's", "Saint John's": "St John's"}
def countries(rule):
    out = []
    for c in COUNTRIES:
        name = c['name']['common']
        if not (c['independent'] or name in ('Palestine', 'Taiwan', 'Kosovo')): continue
        names = [name] + EXTRA.get(name, '').split('=')
        letters = re.sub('[^a-z]', '', name.lower())
        if rule in ('', c['region']) or rule == 'landlocked' and c['landlocked'] or rule == 'island' and not c['borders'] and name not in ('Australia', 'Bahrain') or rule == 'Europe' and name in ('Turkey', 'Russia', 'Cyprus', 'Georgia'): ok = True
        elif rule[0] == '^' or rule[-1] == '$': ok = bool(re.search(rule, letters))
        else: ok = False
        if ok: out.append([n for n in names if n and (rule[:1] != '^' or re.search(rule, re.sub('[^a-z]', '', n.lower())) or n == name)])
    return out
def capitals(rule):
    out = []
    for c in COUNTRIES:
        name = c['name']['common']
        if not (c['independent'] or name in ('Palestine', 'Taiwan', 'Kosovo')) or rule not in ('', c['region']): continue
        for cap in c['capital']: out.append([cap] + [x for x in OLD_SPELLING.get(cap, '').split('=') if x])
    return out
ALSO = {'Aluminum': 'Aluminium', 'Cesium': 'Caesium', 'Sulfur': 'Sulphur', 'Mercury': 'Quicksilver'}
def elements():
    rows = json.load(open(pkg('periodic-table') + '/data.json'))
    rows = rows if isinstance(rows, list) else list(rows.values())
    names = [r['name'].strip() for r in rows]
    late = ['Nihonium', 'Flerovium', 'Moscovium', 'Livermorium', 'Tennessine', 'Oganesson']
    return [[n] + ([ALSO[n]] if n in ALSO else []) for n in names if not n.startswith('Unun') and n not in late] + [[n] for n in late]
def source(spec):
    kind, _, rest = spec.partition(':')
    if kind == 'wn': return [g for o in rest.split(',') for g in below(o.replace('wn:', ''))]
    if kind == 'countries': return countries(rest)
    if kind == 'capitals': return capitals(rest)
    if kind == 'elements': return elements()
    if kind == 'pokemon': return [[n] for n in json.load(open(pkg('pokemon') + '/data/en.json'))]
    sys.exit('unknown source ' + spec)

# ---------- prompts ----------
SWEARS = set(re.findall(r"'([a-z0-9 ]+)'", open(pkg('badwords-list') + '/dist/array.js').read())) | {'negro', 'negroes', 'coon', 'coons', 'gook', 'gooks', 'kike', 'kikes', 'dyke', 'dykes', 'rape', 'raped', 'raping', 'rapes', 'rapist', 'chink', 'chinks', 'spic', 'spics', 'wog', 'wogs', 'darky', 'darkies', 'paki', 'pakis', 'tranny', 'whitey', 'halfbreed', 'jap', 'japs'}
SWEARS |= {w + 's' for w in SWEARS}
clean = lambda s: not any(w in SWEARS for w in key(s).split()) or key(s) in ('cock', 'ass', 'nipple', 'breast', 'butt', 'tit', 'hell', 'booby', 'willy', 'god', 'sex')
prompts = []
def add(text, answers):
    prompts.append((text, answers, None))

def merge(groups, kind, own):
    """groups: lists of names for one answer, best name first; the first `own` are from lists.txt.
    A name belongs to the first group that has it."""
    middle = None
    if kind in 'cp':
        near = [v for g in groups[:own] for v in [vector(g[0])] if v is not None]
        if len(near) >= 12: middle = np.mean(near, 0); middle /= np.linalg.norm(middle)
        fits = lambda n: None if vector(n) is None else float(vector(n) @ middle)
        usual = np.median([float(v @ middle) for v in near]) if middle is not None else 0
    owner, out = {}, []
    for at, names in enumerate(groups):
        names = [n.strip() for n in names if n.strip()]
        names = [n for n in names if clean(n) and key(n)]
        if not names: continue
        ks = list(dict.fromkeys(key(n) for n in names))
        if at >= own and middle is not None and ks[0] not in owner and (fits(names[0]) or 0) < usual - .15: continue   # WordNet's side meanings
        hit = owner.get(ks[0])
        if hit is None: hit = len(out); out.append([names[0], [], 0.0]); 
        for k in ks:
            if k not in owner: owner[k] = hit; out[hit][1].append(k)
        for n in names:
            if kind == 'f' and n is not names[0] and ' ' not in n: continue   # Ford, Brown and May are mostly not the politicians
            z = common(n, kind != 'c', kind == 'f')
            if middle is not None: z += PULL * ((fits(n) if fits(n) is not None else usual - .1) - usual)
            out[hit][2] = max(out[hit][2], z)
    return out

text, spec = None, None
for line in (here / 'lists.txt').read_text().splitlines() + ['#end']:
    if line.startswith('#'):
        if text:
            groups = [a.split('=') for a in ' '.join(body).split(',') if a.strip()]
            own = len(groups)
            for s in spec[1:]:
                groups += source(s)
            add(text, merge(groups, spec[0], own))
        if line == '#end': break
        text, *spec = [x.strip() for x in line[1:].split('|')]; body = []
    else: body.append(line)

# Word prompts: anything in the dictionary that people actually write
words = [w for w in json.load(open(pkg('an-array-of-english-words') + '/index.json')) if w.isalpha() and 2 < len(w) < 16 and w not in SWEARS]
freq = {w: common(w, False) for w in words}
words = [w for w in words if freq[w] >= 1]
have = set(words)
# The same rules, by the same names, are in functions/_lib/kriilion.js
RULES = {
    'palindrome': lambda w: w == w[::-1],
    'sorted': lambda w: len(w) > 3 and list(w) == sorted(w),
    'unique': lambda w: len(w) > 7 and len(set(w)) == len(w),
    'reversed': lambda w: w[::-1] in have and w != w[::-1],
    'beheaded': lambda w: len(w) > 4 and w[1:] in have,
}
def wordy(text, rule):
    test = RULES.get(rule) or (lambda w, c=re.compile(rule): bool(c.search(w)))
    prompts.append((text, [[w, [w], freq[w]] for w in words if test(w)], rule))
for end in 'tion ness ology ight ment able ful less ing ish ous ship hood ward ock ump ack eet unch atch ound ark ice ox ex ism ist ible cious phobia graph ette ade oom oon ory ity ify ize dom ling ooze uck ast arm'.split():
    wordy(f'Name a word that ends in -{end}', end + '$')
for start in 'un under over out inter anti micro mega sub trans auto tri photo hyper fore mis psy kn wr gn ph sw squ bl gl thr str spl scr qu x z v j k y'.split():
    wordy(f'Name a word that starts with {start.upper() if len(start) == 1 else start + "-"}', '^' + start)
for bit in 'cat dog man ant eye ear hat pan car war one ten egg bee cow rat pig sun ice tea pie arm leg pen key bus owl king ring love hand ball rock star fire wood gold iron'.split():
    wordy(f'Name a word with “{bit}” hidden in it', f'^(?!{bit}s?$).*{bit}')
for d in 'bb cc dd ff gg mm nn oo pp rr tt zz aa uu kk vv'.split():
    wordy(f'Name a word with a double {d[0].upper()}', d)
for l in 'abcdefghijklmnoprstuvwy':
    wordy(f'Name a five-letter word starting with {l.upper()}', f'^{l}.{{4}}$')
for l in 'abcdefghklmnoprsty':
    wordy(f'Name a five-letter word ending in {l.upper()}', f'^.{{4}}{l}$')
for n, name in ((3, 'three'), (4, 'four'), (6, 'six'), (7, 'seven'), (8, 'eight'), (10, 'ten')):
    wordy(f'Name a {name}-letter word' if n != 8 else 'Name an eight-letter word', f'^.{{{n}}}$')
for text_, r in {'Name a word with a Q in it': 'q', 'Name a word with an X in it': 'x', 'Name a word with a Z in it': 'z', 'Name a word with a J in it': 'j', 'Name a word with a Q but no U after it': 'q(?!u)', 'Name a word with no A, E, I, O or U': '^[^aeiou]+$', 'Name a word with a silent K at the start': '^kn', 'Name a word with a silent B at the end': 'mb$', 'Name a word with three of the same letter': r'(.).*\1.*\1', 'Name a word that starts and ends with the same letter': r'^(.).*\1$', 'Name a word with two sets of double letters': r'(.)\1.*(.)\2', 'Name a word with three vowels in a row': '[aeiou]{3}', 'Name a word with four consonants in a row': '[bcdfghjklmnpqrstvwxz]{4}', 'Name a word ending in a double letter': r'(.)\1$', 'Name a word that starts with a vowel and ends with a vowel': '^[aeiou].*[aeiou]$', 'Name a word ending in O': 'o$', 'Name a word ending in I': 'i$', 'Name a word ending in U': 'u$', 'Name a word ending in C': 'c$', 'Name a word ending in P': 'p$', 'Name a word ending in F': 'f$', 'Name a word where the only vowel is O': '^[^aeiuy]*o[^aeiuy]*$', 'Name a word where the only vowel is U': '^[^aeioy]*u[^aeioy]*$'}.items():
    wordy(text_, r)
wordy('Name a palindrome (reads the same backwards)', 'palindrome')
wordy('Name a word whose letters are in alphabetical order', 'sorted')
wordy('Name a word with no repeated letters, eight or longer', 'unique')
wordy('Name a word that makes another word backwards', 'reversed')
wordy('Name a word that is still a word without its first letter', 'beheaded')
wordy('Name a word spelt with only the top row of a keyboard', '^[qwertyuiop]{4,}$')
wordy('Name a word spelt with only the middle row of a keyboard', '^[asdfghjkl]{3,}$')
wordy('Name a word using only the musical notes A to G', '^[a-g]+$')

# ---------- write ----------
def ident(s): return re.sub('[^a-z0-9]+', '-', key(s.replace('Name ', '').replace('“', '').replace('”', ''))).strip('-')[:48]
# Five tiers by place in the list, on a log scale: the tenth most common of 50 answers is about as
# "obvious" as the hundredth of 2,000. cuts[t] is how many answers are in tier t or more common.
PLACES = (.4, .6, .8, .97)
def cuts(n): return [max(t + 1, round(n ** p)) for t, p in enumerate(PLACES)]
pack = lambda z: str(round(z * 100))
lists, rules, seen = [], [], set()
for text, answers, rule in prompts:
    if len(answers) < 12: print('skipped, too few answers:', text, len(answers), file=sys.stderr); continue
    answers.sort(key=lambda a: (-a[2], a[0]))
    i = ident(text); assert i not in seen, i; seen.add(i)
    if rule:
        n, c = len(answers), cuts(len(answers))
        shown = lambda at: ' '.join(a[0] for a in answers[at:at + 3])
        hard = next((x for x in range(c[3], n) if round(answers[x][2] * 100) < round(answers[c[3] - 1][2] * 100)), None)
        if hard is None: print('skipped, no rarest answers:', text, file=sys.stderr); continue
        # how common the last word of each tier is, then examples: the most common, some rare and some of the rarest
        rules.append([i, text, rule, n, [round(answers[x - 1][2] * 100) for x in c], shown(0), shown(c[2] + (c[3] - c[2]) // 6), shown(hard)])
    else:
        # name~other names:how common
        lists.append([i, text, '|'.join('~'.join([name] + [k for k in keys if k != key(name)]) + ':' + pack(z) for name, keys, z in answers)])
used = [w for w in words]
used.sort(key=lambda w: (-round(freq[w] * 100), w))
dictionary, last = [], None
for w in used:   # grouped by how common: "523 the of,522 and"
    z = round(freq[w] * 100)
    if z != last: dictionary.append(f'{z} {w}'); last = z
    else: dictionary[-1] += ' ' + w
target = here.parent / 'functions' / '_lib' / 'kriilion-bank.js'
target.parent.mkdir(exist_ok=True)
j = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
target.write_text('// Made by kriilion-src/build.py; do not edit by hand. "How common" is 100 x Zipf: 300 is once per million words.\n'
    '// [id, prompt, "Name~other names:how common|..."], most common first\nexport const LISTS = [\n' + ',\n'.join(map(j, lists)) + '\n];\n'
    '// [id, prompt, rule, number of answers, how common the last word of tiers 0-3 is, common, rare and rarest examples]\nexport const RULES = [\n' + ',\n'.join(map(j, rules)) + '\n];\n'
    '// every word that counts, grouped by how common it is\nexport const WORDS = ' + j(','.join(dictionary)) + ';\n')
print(len(lists), 'lists,', len(rules), 'word rules,', len(used), 'words,', target.stat().st_size // 1024, 'KB')
