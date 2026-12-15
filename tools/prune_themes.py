#!/usr/bin/env python3
"""Remove the CSS of retired themes from index.html (Design System 3).

Every selector that only applies under a retired theme id (ds/themes.py RETIRED) is dropped; members of :is()/:where()
lists that name a retired theme are dropped from the list; a rule left with no selectors goes, and so does an @media
block left empty, and any @keyframes nothing refers to any more. Selectors inside :not() are left alone.
Run from the repo root:  python3 tools/prune_themes.py [--check]
"""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'ds'))
from themes import RETIRED  # noqa: E402

THEME_RE = re.compile(r'data-theme="([^"]+)"')


def split_top(s, sep=','):
    out, depth, q, cur, i = [], 0, None, '', 0
    while i < len(s):
        c = s[i]
        if q:
            cur += c
            if c == '\\' and i + 1 < len(s): cur += s[i + 1]; i += 2; continue
            if c == q: q = None
        elif c in '"\'': q = c; cur += c
        elif c in '([': depth += 1; cur += c
        elif c in ')]': depth -= 1; cur += c
        elif c == sep and depth == 0: out.append(cur); cur = ''
        else: cur += c
        i += 1
    out.append(cur)
    return out


def retired_outside_not(sel):
    """True if sel names a retired theme anywhere except inside :not(...)."""
    s, i, depth_not, out = sel, 0, [], ''
    # blank out :not(...) contents
    res, i = '', 0
    while i < len(s):
        if s.startswith(':not(', i):
            d, j = 1, i + 5
            while j < len(s) and d:
                if s[j] == '(': d += 1
                elif s[j] == ')': d -= 1
                j += 1
            res += ':not()'; i = j; continue
        res += s[i]; i += 1
    return any(m.group(1) in RETIRED for m in THEME_RE.finditer(res))


def prune_lists(sel):
    """Inside :is()/:where() lists, drop members naming a retired theme. Returns None if a list empties."""
    out, i = '', 0
    while i < len(sel):
        m = re.match(r':(is|where)\(', sel[i:])
        if m:
            j, d = i + len(m.group(0)), 1
            k = j
            while k < len(sel) and d:
                if sel[k] == '(': d += 1
                elif sel[k] == ')': d -= 1
                k += 1
            inner = sel[j:k - 1]
            members = [x for x in split_top(inner) if not retired_outside_not(x)]
            if not [x for x in members if x.strip()]: return None
            inner2 = prune_lists(','.join(members))
            if inner2 is None: return None
            out += m.group(0) + inner2 + ')'; i = k; continue
        out += sel[i]; i += 1
    return out


def prune_selector_list(pre):
    keep = []
    for s in split_top(pre):
        if not THEME_RE.search(s): keep.append(s); continue
        s2 = prune_lists(s)
        if s2 is None or retired_outside_not(s2): continue
        keep.append(s2)
    return ','.join(keep) if keep else None


def tokenize(css):
    i, n, out = 0, len(css), []
    while i < n:
        if css.startswith('/*', i):
            j = css.index('*/', i) + 2; out.append(('comment', css[i:j])); i = j; continue
        if css[i].isspace():
            j = i
            while j < n and css[j].isspace(): j += 1
            out.append(('ws', css[i:j])); i = j; continue
        j, depth, q = i, 0, None
        while j < n:
            c = css[j]
            if q:
                if c == '\\': j += 2; continue
                if c == q: q = None
            elif c in '"\'': q = c
            elif css.startswith('/*', j): j = css.index('*/', j) + 2; continue
            elif c == '(': depth += 1
            elif c == ')': depth -= 1
            elif depth == 0 and c in '{;': break
            j += 1
        if j >= n: out.append(('stmt', css[i:])); break
        if css[j] == ';': out.append(('stmt', css[i:j + 1])); i = j + 1; continue
        pre = css[i:j]
        k, d, q = j + 1, 1, None
        while k < n and d:
            c = css[k]
            if q:
                if c == '\\': k += 2; continue
                if c == q: q = None
            elif c in '"\'': q = c
            elif css.startswith('/*', k): k = css.index('*/', k) + 2; continue
            elif c == '{': d += 1
            elif c == '}': d -= 1
            k += 1
        body = css[j + 1:k - 1]
        p = pre.strip()
        if re.match(r'@(media|supports|container|layer|document)\b', p): out.append(('at', pre, tokenize(body)))
        else: out.append(('rule', pre, body))
        i = k
    return out


def emit(items, stats):
    s, pending_ws, skip_ws = '', '', False
    for it in items:
        if it[0] == 'ws':
            if not skip_ws: pending_ws += it[1]
            skip_ws = False; continue
        skip_ws = False
        if it[0] in ('comment', 'stmt'): s += pending_ws + it[1]; pending_ws = ''; continue
        if it[0] == 'rule':
            pre = it[1]
            if pre.lstrip().startswith('@'): s += pending_ws + pre + '{' + it[2] + '}'; pending_ws = ''; continue
            p2 = prune_selector_list(pre) if THEME_RE.search(pre) else pre
            if p2 is None: stats['rules'] += 1; skip_ws = True; continue
            if p2 != pre: stats['trimmed'] += 1
            s += pending_ws + p2 + '{' + it[2] + '}'; pending_ws = ''; continue
        if it[0] == 'at':
            inner = emit(it[2], stats)
            if inner.strip(): s += pending_ws + it[1] + '{' + inner + '}'; pending_ws = ''
            else: stats['media'] += 1
    return s + pending_ws


def drop_unused_keyframes(html, stats):
    names = set(re.findall(r'@keyframes\s+([\w-]+)', html))
    used = set()
    # names referenced in animation / animation-name values, or in script (el.animate / classList with style)
    for m in re.finditer(r'animation(?:-name)?\s*:\s*([^;}]+)', html):
        used.update(re.findall(r'[\w-]+', m.group(1)))
    for m in re.finditer(r'animation(?:Name)?\s*=\s*["\']([^"\']+)', html):
        used.update(re.findall(r'[\w-]+', m.group(1)))
    dead = sorted(n for n in names if n not in used)
    print('unused @keyframes:', ' '.join(dead))
    for n in dead:
        pat = re.compile(r'\n?[ \t]*@keyframes\s+' + re.escape(n) + r'\s*\{')
        while True:
            m = pat.search(html)
            if not m: break
            k, d = m.end(), 1
            while d:
                if html[k] == '{': d += 1
                elif html[k] == '}': d -= 1
                k += 1
            html = html[:m.start()] + html[k:]; stats['keyframes'] += 1
    return html


def main():
    path = os.path.join(ROOT, 'index.html')
    html = open(path, encoding='utf-8').read()
    stats = {'rules': 0, 'trimmed': 0, 'media': 0, 'keyframes': 0}
    def fix(m): return m.group(1) + emit(tokenize(m.group(2)), stats) + m.group(3)
    new = re.sub(r'(<style[^>]*>)(.*?)(</style>)', fix, html, flags=re.S)
    new = drop_unused_keyframes(new, stats)
    left = sorted({m.group(1) for m in THEME_RE.finditer(new) if m.group(1) in RETIRED})
    print('removed %(rules)d rules, trimmed %(trimmed)d selector lists, %(media)d empty @media, %(keyframes)d unused @keyframes' % stats,
          '| %d -> %d bytes' % (len(html), len(new)), '| retired ids still named:', left or 'none')
    if '--check' in sys.argv: sys.exit(1 if new != html else 0)
    open(path, 'w', encoding='utf-8').write(new)


if __name__ == '__main__':
    main()
