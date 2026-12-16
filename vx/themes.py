# Identity recipes for every public theme. Each line is one theme's light, material and motion:
#   L    up to three ambient lights as (hex, strength 0-1). Strength is the peak when you're on a roll;
#        at rest the room sits at about two thirds of it, and it warms with each call.
#   P    optional positions for the lights, "x% y%" each (defaults: low left, right side, below).
#   tx   texture from vx/build.py TEX (none when the theme already has its own pattern).
#   txo  texture strength.     g   grain.     vig  vignette.     amb  overall light (0 = no lights).
#   mo   motion personality: silk, glide, snap, bounce, float, step, hard, still.
#   det  card detail: hair (inner hairline), stitch (seam), corners (brackets), foil (sweep on deal-in).
#   f    foil colors (two hex), defaults to the accent and the second light.

R = {}
def r(id, L=(), **k):
    k['L'] = list(L); R[id] = k

# Design System 3 (ds/): every public theme draws its own environment (ds/env.js), so the Experience layer's
# ambient lights stay off (amb=0). What's left here is each theme's motion personality.
r('flow',       [], amb=0, mo='silk')
r('flowlight',  [], amb=0, mo='silk')
r('contrast',   [], amb=0, g=0, vig=0, mo='still')
r('afterglow',  [], amb=0, mo='glide')
r('glacier',    [], amb=0, mo='glide')
r('voltage',    [], amb=0, mo='snap')
r('ember',      [], amb=0, mo='glide')
r('grove',      [], amb=0, mo='float')
r('arena',      [], amb=0, mo='snap')
r('gallery',    [], amb=0, mo='still')
r('daybreak',   [], amb=0, mo='glide')
r('nightshift', [], amb=0, mo='glide')
r('neonnoir',   [], amb=0, mo='glide')
r('ocean',      [], amb=0, mo='glide')
r('aurora',     [], amb=0, mo='silk')
r('monsoon',    [], amb=0, mo='snap')
r('dune',       [], amb=0, mo='glide')
r('sakura',     [], amb=0, mo='silk')
r('riviera',    [], amb=0, mo='silk')
r('lagoon',     [], amb=0, mo='glide')
r('pitch',      [], amb=0, mo='snap')
r('hardwood',   [], amb=0, mo='snap')
r('rink',       [], amb=0, mo='snap')
r('gridiron',   [], amb=0, mo='snap')
r('clay',       [], amb=0, mo='glide')
r('fairway',    [], amb=0, mo='silk')
r('pitlane',    [], amb=0, mo='snap')
r('winter',     [], amb=0, mo='silk')
r('christmas',  [], amb=0, mo='silk')
r('halloween',  [], amb=0, mo='glide')
r('july4',      [], amb=0, mo='snap')
r('newyears',   [], amb=0, mo='silk')
r('harvest',    [], amb=0, mo='glide')
r('bloom',      [], amb=0, mo='glide')
r('heatwave',   [], amb=0, mo='glide')
r('valentine',  [], amb=0, mo='silk')
r('synthwave',  [], amb=0, mo='snap')
r('arcade',     [], amb=0, mo='snap')
r('terminal',   [], amb=0, mo='snap')
r('noir',       [], amb=0, mo='still')
r('luxe',       [], amb=0, mo='silk')
r('paper',      [], amb=0, mo='still')
r('pop',        [], amb=0, mo='snap')
r('vapor',      [], amb=0, mo='glide')
