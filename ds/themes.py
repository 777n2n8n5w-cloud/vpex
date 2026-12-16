# VPEX Design System 3: every theme, as data.
#
# Three collections:
#   essentials  everyone. VPEX (the house look, dark), VPEX Light, High contrast. Auto follows the phone.
#   floor       everyone (reps and admins). Eight complete worlds.
#   sig         the owner's login only (isOwnerMaster). Six, built in sig.css, never listed to anyone else.
#
# Each theme gives a palette and a few choices; ds/build.py derives every token the app uses from them
# (the legacy names the app's CSS reads: --bg, --surface, --accent, --call-bg...; and the ds-* names the
# system layer reads: plates, lifts, hairlines, highlights, tints, glows, motion).
#
#   g        ground (page)          p   plate (panels, rows)      l   lift (raised controls, fields)
#   ink      text                   dim secondary text            faint  tertiary text
#   a        accent (one primary action per screen, active marks)  a2  second light color (environment, charts)
#   on       text on the accent
#   call     Call button fill (any CSS background)   callInk  its text
#   disp     display face (headings, names)   num  figures (counts, money, phone numbers, clock)
#   env      the moving environment behind the app (ds/env.js)
#   mo       motion personality: silk (luxury), glide (everyday), snap (energy), still (minimal)
#   glass    panels are frosted glass over the environment (backdrop blur) instead of solid plates
#   r        corner radius of panels (controls derive from it)

FONTS = {
    # family: (file, weight range, style)
    'Bricolage Grotesque': ('bricolage.woff2', '400 800', 'normal', '75% 100%'),
    'Sora': ('sora.woff2', '100 800', 'normal', None),
    'Oxanium': ('oxanium.woff2', '200 800', 'normal', None),
    'Gloock': ('gloock.woff2', '400', 'normal', None),
    'Young Serif': ('youngserif.woff2', '400', 'normal', None),
    'Anton': ('anton.woff2', '400', 'normal', None),
    'Saira': ('saira.woff2', '500 900', 'normal', '50% 100%'),
    'Newsreader': ('newsreader.woff2', '400 700', 'normal', None),
    'Newsreader Italic': ('newsreader-italic.woff2', '400 600', 'italic', None),
    'Lexend': ('lexend.woff2', '100 900', 'normal', None),
    'Cormorant Garamond': ('cormorant.woff2', '300 700', 'normal', None),
    'Cormorant Garamond Italic': ('cormorant-italic.woff2', '300 700', 'italic', None),
    'Cinzel': ('cinzel.woff2', '400 900', 'normal', None),
    'Michroma': ('michroma.woff2', '400', 'normal', None),
    'Unbounded': ('unbounded.woff2', '200 900', 'normal', None),
    'Libre Caslon Display': ('caslondisplay.woff2', '400', 'normal', None),
}

SANS = "'VPEX Sans', system-ui, -apple-system, sans-serif"

T = []
def t(**k): T.append(k)

# ---------------------------------------------------------------- Essentials
t(id='flow', col='essentials', name='VPEX', mode='dark',
  desc='The house look, reborn: deep navy lit from within, gold that glows when it matters, and light that follows your day.',
  g='#060A1E', p='#0C1230', l='#141C44', ink='#F3F5FB', dim='#AEB6D9', faint='#8790BA',
  a='#ECC15F', a2='#4F6BFF', on='#0A0F2A', call='linear-gradient(180deg, #F6D47E 0%, #E6B54A 55%, #D9A238 100%)', callInk='#0A0F2A',
  disp=SANS, num=SANS, env='meridian', mo='silk', r=14, dispStretch='122%', dispWeight=800)
t(id='flowlight', col='essentials', name='VPEX Light', mode='light',
  desc='Daylight VPEX: porcelain white, navy ink, and a gold signal that never shouts.',
  g='#EEF0F7', p='#FFFFFF', l='#F5F6FB', ink='#0C1230', dim='#46507A', faint='#535C82',
  a='#1C2A86', a2='#D9A93A', on='#FFFFFF', call='linear-gradient(180deg, #24339A 0%, #121B5C 100%)', callInk='#FFFFFF',
  disp=SANS, num=SANS, env='daylight', mo='silk', r=14, dispStretch='122%', dispWeight=800, gold='#8A6410')
t(id='contrast', col='essentials', name='High contrast', mode='dark',
  desc='Black, white and one yellow. The easiest to read in bright light or for tired eyes. No movement behind the app.',
  g='#000000', p='#0A0A0A', l='#161616', ink='#FFFFFF', dim='#E6E6E6', faint='#CFCFCF',
  a='#FFE14D', a2='#FFE14D', on='#000000', call='#FFE14D', callInk='#000000',
  disp=SANS, num=SANS, env='none', mo='still', r=10, dispStretch='118%', dispWeight=850, line='#FFFFFF', flat=True,
  status=dict(interested='#5CF29A', notinterested='#FF7A8A', voicemail='#FFC24D', noanswer='#D6D6D6', badnum='#FF9A57', callback='#8CC2FF'))

# ---------------------------------------------------------------- Floor collection (everyone)
t(id='afterglow', col='floor', name='Afterglow', mode='dark',
  desc='The last minutes of a desert sunset: coral and violet light along a horizon that brightens with every call.',
  g='#120A1B', p='#1B1127', l='#261833', ink='#FFF1EE', dim='#D4B8CB', faint='#B399AE',
  a='#FF8A66', a2='#A77BFF', on='#22060D', call='linear-gradient(100deg, #FF6F7D 0%, #FF8A66 45%, #FFB86B 100%)', callInk='#2A0710',
  disp="'Bricolage Grotesque', " + SANS, num="'Bricolage Grotesque', " + SANS, env='horizon', mo='glide', r=18, dispStretch='88%', dispWeight=780,
  fonts=['Bricolage Grotesque'])
t(id='glacier', col='floor', name='Glacier', mode='light',
  desc='Ice, light and depth: frosted glass slabs over slow refractions, with a cold-water blue for what matters.',
  g='#E4EEF5', p='rgba(255,255,255,.66)', pSolid='#F6FAFD', l='#FFFFFF', ink='#0A1C2B', dim='#3A5264', faint='#465F71',
  a='#0A68A0', a2='#5FD3E6', on='#FFFFFF', call='linear-gradient(180deg, #0B74B4 0%, #085A8E 100%)', callInk='#FFFFFF',
  disp="'Sora', " + SANS, num="'Sora', " + SANS, env='facets', mo='glide', r=20, glass=True, dispWeight=700, fonts=['Sora'], tintInk='#085A8E')
t(id='voltage', col='floor', name='Voltage', mode='dark',
  desc='A live circuit: current runs along the traces behind the app, and every call you log sends a pulse through it.',
  g='#04060E', p='#0A0F1F', l='#111A33', ink='#EAF2FF', dim='#93A6CB', faint='#8094B8',
  a='#4F8BFF', a2='#7DF2FF', on='#020615', call='linear-gradient(180deg, #6EA0FF 0%, #3D74F2 100%)', callInk='#020615',
  disp="'Oxanium', " + SANS, num="'Oxanium', " + SANS, env='circuit', mo='snap', r=8, dispWeight=700, fonts=['Oxanium'], tintInk='#8DB4FF')
t(id='ember', col='floor', name='Ember', mode='dark',
  desc='A forge at night: charcoal, copper and sparks that rise faster as your calls heat up.',
  g='#0F0B09', p='#18120E', l='#231A15', ink='#F7EEE6', dim='#C7B09C', faint='#A8927F',
  a='#FF8A3D', a2='#FFC56B', on='#1A0A02', call='linear-gradient(180deg, #FFB25E 0%, #FF7A2E 60%, #E25A1C 100%)', callInk='#1A0A02',
  disp="'Gloock', Georgia, serif", num=SANS, env='embers', mo='glide', r=12, dispWeight=400, fonts=['Gloock'])
t(id='grove', col='floor', name='Grove', mode='dark',
  desc='Under a forest canopy: deep green shade, dappled sunlight drifting across the app, and a calm that lasts all day.',
  g='#07120D', p='#0E1B14', l='#15261C', ink='#EDF5EE', dim='#A9C1AE', faint='#8BA592',
  a='#F2CE7E', a2='#79D9A0', on='#14200F', call='linear-gradient(180deg, #F7DA94 0%, #E8BE62 100%)', callInk='#14200F',
  disp="'Young Serif', Georgia, serif", num=SANS, env='canopy', mo='glide', r=22, dispWeight=400, fonts=['Young Serif'])
t(id='arena', col='floor', name='Arena', mode='dark',
  desc='Game night under the lights: floodlights sweep the stands and your numbers read like the scoreboard.',
  g='#090C11', p='#10151E', l='#18202D', ink='#F3F6FB', dim='#AAB5C8', faint='#8592A8',
  a='#FF5B2E', a2='#FFFFFF', on='#160500', call='linear-gradient(180deg, #FF7449 0%, #F2421A 100%)', callInk='#160500',
  disp="'Anton', Impact, sans-serif", num="'Saira', " + SANS, env='floodlights', mo='snap', r=10, dispWeight=400, upper=True, fonts=['Anton', 'Saira'], tintInk='#FF8A66')
t(id='gallery', col='floor', name='Gallery', mode='light',
  desc='A white gallery wall with daylight moving across it through a tall window. Ink-black type and one deep blue.',
  g='#F1F1EF', p='#FFFFFF', l='#F7F7F5', ink='#101010', dim='#4A4A4A', faint='#595959',
  a='#1F3BD6', a2='#1F3BD6', on='#FFFFFF', call='#101010', callInk='#FFFFFF',
  disp="'Newsreader', Georgia, serif", num=SANS, env='window', mo='still', r=4, dispWeight=500, fonts=['Newsreader', 'Newsreader Italic'])
t(id='daybreak', col='floor', name='Daybreak', mode='light',
  desc='A sky that keeps your hours: dawn rose in the morning, clear blue at noon, lilac at dusk, with clouds drifting past.',
  g='#EEE8F6', p='rgba(255,255,255,.72)', pSolid='#FBF9FE', l='#FFFFFF', ink='#1C1838', dim='#4A436B', faint='#57507C',
  a='#5A48D8', a2='#FFB347', on='#FFFFFF', call='linear-gradient(180deg, #6C5BEA 0%, #4D3BC7 100%)', callInk='#FFFFFF',
  disp="'Lexend', " + SANS, num="'Lexend', " + SANS, env='sky', mo='glide', r=22, glass=True, dispWeight=600, fonts=['Lexend'], tintInk='#4535B8')

# ---------------------------------------------------------------- Signature (owner only; sig.css)
t(id='sig-penthouse', col='sig', name='Penthouse', mode='dark',
  desc='Sixty floors above Manhattan at night. The city glitters behind glass, and the skyline lights up window by window as you work toward your goal.',
  g='#05060A', p='rgba(18,20,28,.70)', pSolid='#11131B', l='rgba(34,36,46,.72)', ink='#F5F0E6', dim='#C2B9A8', faint='#968D7E',
  a='#E6CB91', a2='#8FB0FF', on='#130F07', call='linear-gradient(180deg, #F1DCA8 0%, #D8B66E 100%)', callInk='#130F07',
  disp="'Cormorant Garamond', Georgia, serif", num=SANS, env='skyline', mo='silk', r=16, glass=True, dispWeight=600, fonts=['Cormorant Garamond', 'Cormorant Garamond Italic'])
t(id='sig-strongroom', col='sig', name='Strongroom', mode='dark',
  desc='A private bank vault: gunmetal, engraved steel and bullion gold. The Call button is the vault dial; your goal swings the door open.',
  g='#0A0B0C', p='#141618', l='#1D2023', ink='#EEEAE2', dim='#B5AEA2', faint='#9A948A',
  a='#D9B35F', a2='#9AA3AD', on='#161005', call='linear-gradient(180deg, #ECCC85 0%, #C99A3F 100%)', callInk='#161005',
  disp="'Cinzel', Georgia, serif", num=SANS, env='vault', mo='silk', r=10, dispWeight=600, fonts=['Cinzel'])
t(id='sig-orbit', col='sig', name='Orbit', mode='dark',
  desc='Mission control in deep space: a satellite circles your lead for every call today, and radar sweeps the Call button.',
  g='#020309', p='rgba(10,14,30,.72)', pSolid='#0A0E1E', l='rgba(20,28,56,.74)', ink='#E8F1FF', dim='#93A8CE', faint='#7E93B8',
  a='#62E6FF', a2='#FFB347', on='#00141B', call='linear-gradient(180deg, #8AF0FF 0%, #3FC9EE 100%)', callInk='#00141B',
  disp="'Michroma', " + SANS, num="'Michroma', " + SANS, env='orbit', mo='snap', r=12, glass=True, dispWeight=400, fonts=['Michroma'])
t(id='sig-monolith', col='sig', name='Monolith', mode='light',
  desc='Polished concrete and one beam of sunlight crossing it slowly through the day. Silent, architectural, enormous type.',
  g='#D7D5D0', p='#E9E7E2', l='#F3F1EC', ink='#121212', dim='#42403D', faint='#504D49',
  a='#121212', a2='#F2B23C', on='#F3F1EC', call='#121212', callInk='#F3F1EC',
  disp=SANS, num=SANS, env='beam', mo='still', r=2, dispStretch='125%', dispWeight=850, gold='#8A5A00')
t(id='sig-mercury', col='sig', name='Mercury', mode='dark',
  desc='Liquid metal: chrome pools drift and merge behind smoked glass, and every edge catches an oil-slick shimmer.',
  g='#08080A', p='rgba(20,20,24,.68)', pSolid='#141418', l='rgba(36,36,42,.72)', ink='#F2F3F7', dim='#B4B7C2', faint='#9A9DA8',
  a='#C7D2E6', a2='#B79CFF', on='#0B0B0E', call='linear-gradient(180deg, #FBFCFF 0%, #C9CFDA 38%, #8B92A1 62%, #E7EBF2 100%)', callInk='#0B0B0E',
  disp="'Unbounded', " + SANS, num="'Unbounded', " + SANS, env='mercury', mo='silk', r=24, glass=True, dispWeight=600, fonts=['Unbounded'])
t(id='sig-atelier', col='sig', name='Atelier', mode='light',
  desc="A tailor's atelier: grey chalk-stripe suiting, hand stitching, an oxblood silk lining, and a tape measure that runs to your goal.",
  g='#E4E2DE', p='#F1EFEB', l='#F8F6F2', ink='#1C1B1A', dim='#47433F', faint='#57524D',
  a='#7A1F2E', a2='#2B2A29', on='#FFF8F3', call='linear-gradient(180deg, #8E2738 0%, #6A1826 100%)', callInk='#FFF8F3',
  disp="'Libre Caslon Display', Georgia, serif", num=SANS, env='atelier', mo='silk', r=6, dispWeight=400, fonts=['Libre Caslon Display'])

BY = {x['id']: x for x in T}

# Themes that existed before (107 public, 6 Signature). Anyone on one moves to the nearest new theme on their next open.
RETIRED = {
    'midnight': 'flow', 'daylight': 'flowlight', 'slate': 'voltage', 'forest': 'grove', 'sunset': 'afterglow', 'emerald': 'grove', 'ocean': 'glacier',
    'rosegold': 'afterglow', 'arctic': 'glacier', 'graphite': 'ember', 'sand': 'daybreak', 'wallstreet': 'grove', 'ivory': 'gallery', 'royal': 'flow',
    'terminal': 'voltage', 'oldmoney': 'gallery', 'oxblood': 'ember', 'tickertape': 'ember', 'nantucket': 'glacier', 'gilded': 'flowlight', 'blackcard': 'flow',
    'privatejet': 'flow', 'monaco': 'glacier', 'bullion': 'flow', 'chairman': 'flow', 'oceandrive': 'afterglow', 'kingpin': 'flow', 'neonnoir': 'afterglow',
    'synthwave': 'afterglow', 'highroller': 'flow', 'velvet': 'afterglow', 'afterparty': 'afterglow', 'aurora': 'grove', 'deepsea': 'voltage', 'sakura': 'daybreak',
    'desertdusk': 'afterglow', 'rainforest': 'grove', 'cybergrid': 'voltage', 'chrome': 'voltage', 'missioncontrol': 'voltage',
    'gameday': 'arena', 'courtside': 'arena', 'diamond': 'arena', 'centerice': 'arena', 'thepitch': 'arena', 'fairway': 'grove', 'poleposition': 'arena',
    'ringside': 'arena', 'grandslam': 'arena', 'trackfield': 'arena', 'arcade': 'voltage', 'bossfight': 'voltage', 'starfighter': 'voltage', 'loadout': 'arena',
    'pocketlcd': 'grove', 'cozyvillage': 'daybreak', 'ethereal': 'daybreak', 'bohemian': 'afterglow', 'victorian': 'flow', 'cyberpunk': 'voltage', 'wabisabi': 'gallery',
    'claymorphism': 'daybreak', 'cybercore': 'voltage', 'neobrutalism': 'gallery', 'scrapbook': 'daybreak', 'surrealism': 'afterglow', 'y2k': 'glacier',
    'pixelart': 'voltage', 'glassmorphism': 'glacier', 'neumorphism': 'flowlight', 'bentogrid': 'flowlight', 'editorial': 'gallery', 'swiss': 'gallery',
    'minimalism': 'gallery', 'maximalism': 'afterglow', 'luxurytype': 'flow', 'sketch': 'gallery',
    'christmas': 'grove', 'winter': 'glacier', 'newyears': 'flow', 'valentine': 'afterglow', 'july4': 'arena', 'halloween': 'ember', 'harvest': 'ember', 'stpatricks': 'grove',
    'hd_mlk': 'flow', 'hd_lunar': 'ember', 'hd_pres': 'flow', 'hd_mardi': 'afterglow', 'hd_easter': 'daybreak', 'hd_passover': 'flowlight', 'hd_eid': 'grove',
    'hd_cinco': 'afterglow', 'hd_mom': 'daybreak', 'hd_memorial': 'flow', 'hd_dad': 'flow', 'hd_june': 'afterglow', 'hd_labor': 'arena', 'hd_rosh': 'flowlight',
    'hd_diwali': 'ember', 'hd_veterans': 'flow', 'hd_hanukkah': 'glacier', 'hd_kwanzaa': 'ember', 'hd_earth': 'grove',
    # the old Signature six (owner only) move to the new Signature collection
    'sig-horologe': 'sig-monolith', 'sig-urushi': 'sig-strongroom', 'sig-premiere': 'sig-penthouse', 'sig-blueprint': 'sig-orbit', 'sig-prism': 'sig-mercury', 'sig-amalfi': 'sig-atelier',
}
