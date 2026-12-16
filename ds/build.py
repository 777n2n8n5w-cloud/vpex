#!/usr/bin/env python3
"""Builds VPEX Design System 3 into the app.

  ds/themes.py        every theme as data (palette, faces, environment, motion, collection)
  ds/system.css       the shared component language
  ds/themes/<id>.css  each theme's own identity and environment styles (@T = that theme)
  ds/env.js           the environment engine and the public scenes
  ds/sig/<id>.css     Signature identities (owner only) -> sig.css
  ds/sig.js           Signature scenes -> sig.js

Writes into index.html: the THEMES list, token blocks (DS:TOKENS), fonts + system + public identities (DS:CSS),
the engine (DS:JS), the environment layer (DS:HTML), and the Signature list in the head (VPEX_SIG).
Run `python3 ds/build.py` after editing, then `python3 vx/build.py` (it reads THEMES). `--check` exits 1 if stale.
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from themes import T, BY, FONTS, RETIRED  # noqa: E402

INDEX = os.path.join(ROOT, 'index.html')
html = open(INDEX, encoding='utf-8').read()

def hx(c):
    c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
def rgba(c, a):
    if c.startswith('rgba') or c.startswith('rgb'):
        return 'color-mix(in srgb, %s %d%%, transparent)' % (c, round(a * 100))
    r, g, b = hx(c); return 'rgba(%d,%d,%d,%s)' % (r, g, b, ('%.3f' % a).rstrip('0').rstrip('.'))
def mix(a, p, b='transparent'): return 'color-mix(in srgb, %s %s%%, %s)' % (a, p, b)
def solid(c, fb):
    return c if c.startswith('#') else fb

DARK_STATUS = dict(interested='#3FD68F', notinterested='#F56E84', voicemail='#F0A944', noanswer='#8F97BC', badnum='#F28B4E', callback='#7FAEFF')
LIGHT_STATUS = dict(interested='#0B7A4D', notinterested='#B02643', voicemail='#8C5A00', noanswer='#5A6385', badnum='#AE4A20', callback='#2D55C8')

def tokens(t):
    dark = t['mode'] == 'dark'; g = t['g']; p = t['p']; l = t['l']; ink = t['ink']; a = t['a']; a2 = t.get('a2', a)
    ps = t.get('pSolid', solid(p, g)); ls = solid(l, ps)
    st = dict(DARK_STATUS if dark else LIGHT_STATUS); st.update(t.get('status', {}))
    glass = t.get('glass'); flat = t.get('flat')
    v = {}
    # the names the app's own CSS reads
    v['--bg'] = g; v['--surface'] = ps; v['--surface-raised'] = ls
    v['--border'] = t.get('line') or rgba(ink, .075 if dark else .09)   # hairlines: depth comes from light, not outlines
    v['--text'] = ink; v['--text-dim'] = t['dim']; v['--text-faint'] = t['faint']
    v['--accent'] = a; v['--accent-fill'] = a; v['--accent-dim'] = mix(a, 70, g); v['--accent-text'] = t['on']
    for k, c in st.items(): v['--' + k] = c
    v['--danger'] = st['notinterested']
    v['--gold'] = t.get('gold', a); v['--ink-num'] = t.get('numInk', a if dark else ink); v['--rule'] = a
    v['--call-bg'] = t['call']; v['--call-text'] = t['callInk']; v['--call-shadow'] = 'none'
    v['--tab-active-bg'] = 'transparent'; v['--tab-active-text'] = ink
    v['--card-shadow'] = 'none'; v['--card-bg'] = 'linear-gradient(%s, %s)' % (p, p); v['--card-frame'] = 'linear-gradient(transparent, transparent)'
    v['--header-bg'] = mix(g, 74); v['--header-blur'] = 'none'; v['--bg-image'] = 'none'
    v['--font-body'] = "'VPEX Sans', system-ui, -apple-system, sans-serif"; v['--font-display'] = t['disp']; v['--font-num'] = t['num']
    v['--radius-l'] = '%dpx' % t['r']; v['--radius-m'] = '%dpx' % max(2, round(t['r'] * .64)); v['--radius-s'] = '%dpx' % max(2, round(t['r'] * .42))
    v['--track-fill'] = a
    # the system's own
    v['--ds-g'] = g; v['--ds-plate'] = p; v['--ds-plate-img'] = 'linear-gradient(%s, %s)' % (p, p); v['--ds-lift'] = l
    v['--ds-plate-hover'] = mix(ink, 4, p) if not p.startswith('rgba') else p
    v['--ds-r'] = '%dpx' % t['r']
    v['--ds-line'] = t.get('line') or rgba(ink, .09 if dark else .1)
    v['--ds-hi'] = 'transparent' if flat else ('rgba(255,255,255,.07)' if dark else 'rgba(255,255,255,.95)')
    sc = 'rgba(0,0,0,.6)' if dark else rgba(ink, .16)
    v['--ds-shadow-c'] = sc
    if flat:
        for i in range(5): v['--ds-e%d' % i] = '0 0 0 1px %s' % (t.get('line') or ink)
    elif dark:
        v['--ds-e0'] = '0 1px 2px rgba(0,0,0,.28)'
        v['--ds-e1'] = '0 10px 28px -16px rgba(0,0,0,.7), 0 1px 2px rgba(0,0,0,.3)'
        v['--ds-e2'] = '0 18px 40px -18px rgba(0,0,0,.75), 0 2px 6px rgba(0,0,0,.3)'
        v['--ds-e3'] = '0 34px 80px -34px rgba(0,0,0,.9), 0 12px 30px -16px rgba(0,0,0,.55)'
        v['--ds-e4'] = '0 50px 120px -30px rgba(0,0,0,.85), 0 18px 40px -20px rgba(0,0,0,.6)'
    else:
        v['--ds-e0'] = '0 1px 2px %s' % rgba(ink, .06)
        v['--ds-e1'] = '0 12px 30px -18px %s, 0 1px 2px %s' % (rgba(ink, .18), rgba(ink, .06))
        v['--ds-e2'] = '0 20px 44px -20px %s, 0 2px 6px %s' % (rgba(ink, .22), rgba(ink, .06))
        v['--ds-e3'] = '0 36px 80px -36px %s, 0 10px 26px -16px %s' % (rgba(ink, .32), rgba(ink, .12))
        v['--ds-e4'] = '0 50px 120px -34px %s, 0 16px 36px -20px %s' % (rgba(ink, .34), rgba(ink, .14))
    v['--ds-tone'] = mix(ink, 7 if dark else 5) if not flat else mix(ink, 12)
    v['--ds-tone-2'] = mix(ink, 12 if dark else 9) if not flat else mix(ink, 20)
    # text that sits straight on the environment gets a soft halo of the ground, so a bright sun or a slab behind it
    # never takes its contrast away; chips get a base of the plate under their tone for the same reason
    gs = solid(g, '#000000' if dark else '#FFFFFF')
    v['--ds-halo'] = 'none' if flat else '0 0 1px %s, 0 0 8px %s, 0 0 18px %s' % (rgba(gs, .9), rgba(gs, .8), rgba(gs, .55))
    v['--ds-chip-base'] = ps if flat else rgba(ps, .84)
    v['--ds-tint'] = mix(a, 17 if dark else 11); v['--ds-tint-ink'] = t.get('tintInk', a); v['--ds-tint-line'] = mix(a, 30)
    v['--ds-glow'] = 'transparent' if flat else mix(t.get('glowC', a), 55 if dark else 32)
    v['--ds-key'] = mix(t.get('keyC', a2 if dark else a), 16 if dark else 9)
    v['--ds-field'] = mix(ink, 5, ps) if dark else (ls if not glass else 'rgba(255,255,255,.8)')
    v['--ds-field-line'] = mix(ink, 15 if dark else 18); v['--ds-field-in'] = 'rgba(0,0,0,.22)' if dark else rgba(ink, .05)
    v['--ds-scrim'] = rgba(g, .6) if not g.startswith('rgba') and dark else (rgba(ink, .26) if not dark else 'rgba(0,0,0,.6)')
    v['--ds-blur'] = 'saturate(1.35) blur(18px)' if glass else 'none'
    v['--ds-sheet'] = (mix(ps, 86) if glass else ps)
    v['--ds-sheet-blur'] = 'saturate(1.4) blur(26px)' if glass else 'none'
    v['--ds-toast'] = mix(ls, 90)
    v['--ds-bar'] = mix(g, 70 if dark else 84)
    v['--ds-disp'] = t['disp']; v['--ds-num'] = t['num']
    if t.get('dispStretch'): v['--ds-disp-stretch'] = t['dispStretch']
    v['--ds-disp-weight'] = str(t.get('dispWeight', 800))
    if t.get('upper'): v['--ds-upper'] = 'uppercase'
    v['--ds-count'] = t.get('countC', a if dark else ink)
    v['--ds-num-glow'] = 'none' if (flat or not dark) else '0 0 22px %s' % mix(a, 45)
    v['--ds-phone'] = t.get('phoneC', a if dark else t.get('gold', a))
    # the Experience layer: grain and vignette sized to the theme
    v['--vx-grain'] = '0' if flat else ('.04' if dark else '.028'); v['--vx-vig'] = '0' if flat else ('.32' if dark else '.06')
    v['--vx-amb'] = '0'
    v['color-scheme'] = 'dark' if dark else 'light'
    return v

def block(sel, v): return '%s {\n  %s\n}' % (sel, '\n  '.join('%s: %s;' % kv for kv in v.items()))

PUBLIC = [x for x in T if x['col'] != 'sig']
SIG = [x for x in T if x['col'] == 'sig']

def font_faces(families):
    out = []
    for f in families:
        file, wght, style, stretch = FONTS[f]
        fam = f.replace(' Italic', '')
        out.append('@font-face { font-family: "%s"; src: url("fonts/ds/%s") format("woff2"); font-weight: %s; font-style: %s;%s font-display: swap; }' % (
            fam, file, wght, style, (' font-stretch: %s;' % stretch) if stretch else ''))
    return '\n'.join(out)

def theme_css(path, tid):
    if not os.path.exists(path): return ''
    s = open(path, encoding='utf-8').read()
    return s.replace('@T', ':root[data-ds="%s"]' % tid).strip()

# ---------- public: tokens, fonts, system, identities ----------
tok = ['/* DS:TOKENS:BEGIN (generated by ds/build.py from ds/themes.py; edit that, then rebuild) */']
for x in PUBLIC:
    sel = ':root[data-theme="%s"]' % x['id']
    if x['id'] == 'flow': sel = ':root:not([data-theme]), :root[data-theme="flow"]'
    tok.append(block(sel, tokens(x)))
    if x['id'] == 'flowlight':
        tok.append('@media (prefers-color-scheme: light) {\n' + block(':root:not([data-theme])', tokens(x)) + '\n}')
tok.append('/* DS:TOKENS:END */')
TOK = '\n'.join(tok)

pub_fonts = sorted({f for x in PUBLIC for f in x.get('fonts', [])})
css = ['/* DS:CSS:BEGIN (generated by ds/build.py from ds/system.css and ds/themes/*.css; edit those, then rebuild) */', font_faces(pub_fonts),
       open(os.path.join(HERE, 'system.css'), encoding='utf-8').read().strip(), open(os.path.join(HERE, 'picker.css'), encoding='utf-8').read().strip(),
       open(os.path.join(HERE, 'scenes.css'), encoding='utf-8').read().strip()]
for x in PUBLIC:
    c = theme_css(os.path.join(HERE, 'themes', x['id'] + '.css'), x['id'])
    if c: css.append('/* ---- %s ---- */\n%s' % (x['name'], c))
css.append('/* DS:CSS:END */')
CSS = '\n'.join(css)

# ---------- the THEMES list the app reads ----------
def entry(x):
    return {'id': x['id'], 'name': x['name'], 'desc': x['desc'], 'mode': x['mode'], 'col': x['col'], 'cat': x['col'],
            'bg': x['g'], 'surface': x.get('pSolid', solid(x['p'], x['g'])), 'border': x.get('line') or rgba(x['ink'], .14), 'text': x['ink'], 'dim': x['dim'],
            'accent': x['a'], 'a2': x.get('a2', x['a']), 'callBg': x['call'], 'callInk': x['callInk'], 'font': x['disp'], 'weight': x.get('dispWeight', 800),
            'stretch': x.get('dispStretch', ''), 'upper': bool(x.get('upper')), 'env': x['env'], 'mo': x['mo'], 'glass': bool(x.get('glass')), 'r': x['r'],
            'dots': [DARK_STATUS['interested'] if x['mode'] == 'dark' else LIGHT_STATUS['interested'], x['a'], x.get('a2', x['a'])], 'gf': '',
            **({'eo': x['eo']} if x.get('eo') else {})}
THEMES_LINE = '  var THEMES = %s;' % json.dumps([entry(x) for x in PUBLIC], ensure_ascii=False)
RETIRED_LINE = '  var THEME_RETIRED = %s;' % json.dumps(RETIRED, separators=(',', ':'))

JS = ('/* DS:JS:BEGIN (generated by ds/build.py from ds/env.js + ds/env_more.js) */\n' + RETIRED_LINE + '\n' + open(os.path.join(HERE, 'env.js'), encoding='utf-8').read().rstrip()
      + '\n' + open(os.path.join(HERE, 'env_more.js'), encoding='utf-8').read().rstrip() + '\n/* DS:JS:END */')
HTML_ENV = '<!-- DS:HTML --><div id="dsEnv" aria-hidden="true"></div><!-- /DS:HTML -->'

# ---------- Signature: sig.css, sig.js and the list in the head ----------
sig_css = ['/* Signature themes: the VPEX owner\'s own six. Generated by ds/build.py from ds/sig/*.css and ds/themes.py. Only the owner\'s login loads this file. */',
           font_faces(sorted({f for x in SIG for f in x.get('fonts', [])}))]
for x in SIG:
    sig_css.append(block(':root[data-theme="%s"]' % x['id'], tokens(x)))
    c = theme_css(os.path.join(HERE, 'sig', x['id'].replace('sig-', '') + '.css'), x['id'])
    if c: sig_css.append('/* ---- %s ---- */\n%s' % (x['name'], c))
SIGCSS = '\n'.join(sig_css) + '\n'
SIGJS = open(os.path.join(HERE, 'sig.js'), encoding='utf-8').read() if os.path.exists(os.path.join(HERE, 'sig.js')) else ''
sig_list = [{'id': x['id'], 'name': x['name'], 'mode': x['mode'], 'kind': 'Dark' if x['mode'] == 'dark' else 'Light', 'desc': x['desc'], 'gf': '',
             'bg': x['g'], 'surface': x.get('pSolid', solid(x['p'], x['g'])), 'text': x['ink'], 'dim': x['dim'], 'accent': x['a'], 'a2': x.get('a2', x['a']),
             'callBg': x['call'], 'font': x['disp'], 'weight': x.get('dispWeight', 800), 'env': x['env'], 'mo': x['mo'], 'glass': bool(x.get('glass')), 'r': x['r']} for x in SIG]
SIG_HEAD = 'window.VPEX_SIG = %s;' % json.dumps(sig_list, ensure_ascii=False, indent=None) + ' window.VPEX_DS_IDS = %s;' % json.dumps([x['id'] for x in PUBLIC])

new = html
new = re.sub(r'^  var THEMES = \[.*\];$', lambda m: THEMES_LINE, new, count=1, flags=re.M)
new = re.sub(r'window\.VPEX_SIG = \[\n.*?\n\];', lambda m: SIG_HEAD, new, count=1, flags=re.S)   # an old multi-line list only
new = re.sub(r'window\.VPEX_SIG = \[.*?\];(?: window\.VPEX_DS_IDS = \[.*?\];)?(?=\n)', lambda m: SIG_HEAD, new, count=1)
def put(new, begin, end, content, anchor_fn):
    if begin in new:
        return re.sub(re.escape(begin) + r'.*?' + re.escape(end), lambda m: content, new, count=1, flags=re.S)
    return anchor_fn(new)
new = put(new, '/* DS:TOKENS:BEGIN', '/* DS:TOKENS:END */', TOK, lambda s: s.replace('  /* Named themes, explicitly chosen */', TOK + '\n  /* Named themes, explicitly chosen */', 1))
new = put(new, '/* DS:CSS:BEGIN', '/* DS:CSS:END */', CSS, lambda s: s.replace('/* ID:CSS:END */', '/* ID:CSS:END */\n' + CSS, 1))
new = put(new, '/* DS:JS:BEGIN', '/* DS:JS:END */', JS, lambda s: s.replace('/* VX:JS:END */', '/* VX:JS:END */\n' + JS, 1))
new = put(new, '<!-- DS:HTML -->', '<!-- /DS:HTML -->', HTML_ENV, lambda s: s.replace('<!-- VX:HTML -->', HTML_ENV + '\n<!-- VX:HTML -->', 1))

outs = {INDEX: (html, new), os.path.join(ROOT, 'sig.css'): (None, SIGCSS), os.path.join(ROOT, 'sig.js'): (None, SIGJS)}
stale = []
for path, (old, content) in outs.items():
    if path != INDEX and not content: continue
    cur = old if old is not None else (open(path, encoding='utf-8').read() if os.path.exists(path) else '')
    if cur != content: stale.append(path)
if '--check' in sys.argv:
    if stale: sys.exit('out of date: %s (run python3 ds/build.py)' % ', '.join(os.path.relpath(p, ROOT) for p in stale))
    print('ds up to date'); sys.exit(0)
for path in stale:
    open(path, 'w', encoding='utf-8').write(outs[path][1])
print('ds built: %d public themes, %d Signature, %d bytes CSS, %d bytes JS, sig.css %d bytes' % (len(PUBLIC), len(SIG), len(CSS) + len(TOK), len(JS), len(SIGCSS)))
