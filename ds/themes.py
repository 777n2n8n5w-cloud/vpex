# VPEX Design System 3: every theme, as data.
#
# Three collections:
#   essentials  everyone. VPEX (the house look, dark), VPEX Light, High contrast. Auto follows the phone.
#   floor       everyone (reps and admins). Eight complete worlds.
#   places, sports, seasons, styles   everyone. 33 more, built on shared scene engines (ds/env_more.js) tuned per theme (eo).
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
    'Silkscreen': ('silkscreen.woff2', '400', 'normal', None),
    'VT323': ('vt323.woff2', '400', 'normal', None),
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

# ---------------------------------------------------------------- Places (everyone)
BR = "'Bricolage Grotesque', " + SANS
t(id='nightshift', col='places', name='Night Shift', mode='dark',
  desc='A city after dark through a long lens: soft street and window lights drifting behind the app, more of them as you get going.',
  g='#070A14', p='#0E1322', l='#161C30', ink='#F2F4FA', dim='#AEB5CC', faint='#8A92AB',
  a='#FFB547', a2='#6BD1FF', on='#1A1000', call='linear-gradient(180deg, #FFC566 0%, #F2A12E 100%)', callInk='#1A1000',
  disp="'Sora', " + SANS, num="'Sora', " + SANS, env='bokeh', mo='glide', r=14, dispWeight=700, fonts=['Sora'],
  eo=dict(colors=['#FFB547', '#FF7A6B', '#6BD1FF', '#FFE2A8'], decor=['skyline']))
t(id='neonnoir', col='places', name='Neon Noir', mode='dark',
  desc='Rain on the glass and neon in the street: pink and cyan signs blur behind the work.',
  g='#0A0612', p='#140C1F', l='#1E1330', ink='#FBF2FF', dim='#C9B4DA', faint='#A48DB8',
  a='#FF4FB3', a2='#2DE2E6', on='#1A0010', call='linear-gradient(180deg, #FF6EC2 0%, #F03A9C 100%)', callInk='#1A0010',
  disp="'Unbounded', " + SANS, num="'Unbounded', " + SANS, env='bokeh', mo='glide', r=12, dispWeight=700, fonts=['Unbounded'],
  eo=dict(colors=['#FF3DAA', '#2DE2E6', '#9D5CFF', '#FF8A3D'], rain=True))
t(id='ocean', col='places', name='Ocean', mode='dark',
  desc='Open water at night: swells roll under the moon, the sea rises as you get busier, and every call sends a wave through it.',
  g='#03141C', p='#072330', l='#0C2F40', ink='#EAFBFF', dim='#A6CFD9', faint='#7FAAB6',
  a='#3EE0D0', a2='#FFD58A', on='#022421', call='linear-gradient(180deg, #5BEDDD 0%, #24C6B6 100%)', callInk='#022421',
  disp="'Sora', " + SANS, num="'Sora', " + SANS, env='waves', mo='glide', r=16, dispWeight=700, fonts=['Sora'],
  eo=dict(colors=['#021118', '#04303D', '#07505E', '#0E7A84', '#2AB3BF'], top=0.56, decor=['moon']))
t(id='aurora', col='places', name='Aurora', mode='dark',
  desc='The northern lights over a snowfield: curtains of green and violet that burn brighter as the calls come.',
  g='#040A12', p='#0A1622', l='#112130', ink='#EEF8FF', dim='#A9C3D6', faint='#84A0B6',
  a='#5BF5B5', a2='#A884FF', on='#032015', call='linear-gradient(180deg, #7DFFCB 0%, #3BD99B 100%)', callInk='#032015',
  disp="'Lexend', " + SANS, num="'Lexend', " + SANS, env='aurora', mo='silk', r=18, dispWeight=600, fonts=['Lexend'],
  eo=dict(colors=['#3DFFB0', '#43C6FF', '#B06BFF'], decor=['stars', 'snowfield']))
t(id='monsoon', col='places', name='Monsoon', mode='dark',
  desc='A storm over the city: rain sweeps across the screen, harder as you speed up, and lightning when you log a call.',
  g='#0B1014', p='#131A20', l='#1B242C', ink='#EEF3F6', dim='#AFBCC6', faint='#8B99A5',
  a='#7CC4FF', a2='#C9F06B', on='#04121F', call='linear-gradient(180deg, #96D3FF 0%, #5AAEF0 100%)', callInk='#04121F',
  disp="'Sora', " + SANS, num="'Sora', " + SANS, env='drift', mo='snap', r=12, dispWeight=700, fonts=['Sora'],
  eo=dict(shape='streak', colors=['#BFD8EE', '#9FB8CE'], dir='down', wind=0.22, speed=[9, 15], size=[1.4, 2.4], n=120, heatGain=1.4, flash=True, burst=0, decor=['clouds']))
t(id='dune', col='places', name='Dune', mode='light',
  desc='Desert at midday: warm sand ridges, a white sun and grains of sand carried across on the wind.',
  g='#F3E7D3', p='#FFF9EF', l='#FBF1E2', ink='#2A1A0C', dim='#5E4731', faint='#6E5640',
  a='#B4501A', a2='#E8A54B', on='#FFFFFF', call='linear-gradient(180deg, #B3511A 0%, #9E4413 100%)', callInk='#FFFFFF',
  disp=BR, num=BR, env='drift', mo='glide', r=16, dispStretch='88%', dispWeight=760, fonts=['Bricolage Grotesque'],
  eo=dict(shape='dot', colors=['#C99A5B', '#B88746', '#E0B77A'], dir='right', speed=[0.25, 0.6], size=[0.6, 1.4], n=70, alpha=0.7, decor=['sun', 'dunes']), tintInk='#873A10')
t(id='sakura', col='places', name='Sakura', mode='light',
  desc='Cherry blossom season in Kyoto: petals drifting down past soft hills, ink-dark type and a deep plum accent.',
  g='#FBEFF2', p='#FFFFFF', l='#FFF6F8', ink='#2B1420', dim='#634656', faint='#6F5262',
  a='#C2185B', a2='#F48FB1', on='#FFFFFF', call='linear-gradient(180deg, #D81B60 0%, #AD1457 100%)', callInk='#FFFFFF',
  disp="'Young Serif', Georgia, serif", num=SANS, env='drift', mo='silk', r=18, dispWeight=400, fonts=['Young Serif'],
  eo=dict(shape='petal', colors=['#F8BBD0', '#F48FB1', '#F9D2DE', '#EC91AE'], dir='down', wind=0.45, speed=[0.5, 1.1], size=[4, 7], sway=0.6, spin=1, n=34, decor=['hills', 'branch']), tintInk='#9C1048')
t(id='riviera', col='places', name='Riviera', mode='light',
  desc='The Mediterranean in summer: white light, a blue sea rolling in below and a warm gold sun.',
  g='#EAF4FA', p='#FFFFFF', l='#F4F9FC', ink='#0B2233', dim='#3C5568', faint='#4A6375',
  a='#0A5FA8', a2='#F2B84B', on='#FFFFFF', call='linear-gradient(180deg, #0B6CBF 0%, #08528F 100%)', callInk='#FFFFFF',
  disp="'Newsreader', Georgia, serif", num=SANS, env='waves', mo='silk', r=16, dispWeight=500, fonts=['Newsreader', 'Newsreader Italic'],
  eo=dict(colors=['#0A4F7A', '#1677A8', '#2D9AC8', '#5CC0E0', '#A8E3F2'], top=0.66, decor=['sun']), tintInk='#084A85')
t(id='lagoon', col='places', name='Lagoon', mode='light',
  desc='A tropical lagoon: turquoise water, coral light and a palm leaning in at the edge.',
  g='#E6F7F3', p='#FFFFFF', l='#F2FBF9', ink='#062A24', dim='#2F5A52', faint='#3E675F',
  a='#00796B', a2='#FF8A65', on='#FFFFFF', call='linear-gradient(180deg, #007A6D 0%, #00695C 100%)', callInk='#FFFFFF',
  disp="'Lexend', " + SANS, num="'Lexend', " + SANS, env='waves', mo='glide', r=20, dispWeight=600, fonts=['Lexend'],
  eo=dict(colors=['#00695C', '#00897B', '#26A69A', '#4DD0C1', '#B2F2E8'], top=0.64, decor=['sun', 'palm']))

# ---------------------------------------------------------------- Sports (everyone; no real teams, leagues or logos, tintInk='#005A50')
AN = "'Anton', Impact, sans-serif"
SA = "'Saira', " + SANS
t(id='pitch', col='sports', name='Pitch', mode='dark',
  desc='Under the lights at a football ground: a striped pitch below, the stands flashing, and the ball flying on every call.',
  g='#07120B', p='#0E1D14', l='#15281C', ink='#F1F8F2', dim='#AFC7B5', faint='#8BA592',
  a='#8BE36B', a2='#FFFFFF', on='#0A1A05', call='linear-gradient(180deg, #A2EC84 0%, #6FCF50 100%)', callInk='#0A1A05',
  disp=AN, num=SA, env='field', mo='snap', r=10, dispWeight=400, upper=True, fonts=['Anton', 'Saira'],
  eo=dict(kind='pitch', night=True, surface=['#164F27', '#1F6B32']), tintInk='#A8F08E')
t(id='hardwood', col='sports', name='Hardwood', mode='dark',
  desc='Courtside: polished maple, a packed arena and an orange that means business.',
  g='#120C07', p='#1D140C', l='#281C12', ink='#FFF6EC', dim='#D6BFA6', faint='#B09A82',
  a='#FF7A1A', a2='#FFD08A', on='#1A0A00', call='linear-gradient(180deg, #FF8E3A 0%, #F06A0A 100%)', callInk='#1A0A00',
  disp=AN, num=SA, env='field', mo='snap', r=10, dispWeight=400, upper=True, fonts=['Anton', 'Saira'],
  eo=dict(kind='hardwood', night=True, surface=['#7A4E24', '#B57B3E'], lines='rgba(255,240,220,.55)', horizon=0.4), tintInk='#FFA060')
t(id='rink', col='sports', name='Rink', mode='light',
  desc='Fresh ice before the puck drops: white and cold blue, red and blue lines, and sharp condensed numbers.',
  g='#EEF4F8', p='#FFFFFF', l='#F5F9FC', ink='#0A1A2A', dim='#3A4E62', faint='#475B6F',
  a='#0B3D91', a2='#C8102E', on='#FFFFFF', call='linear-gradient(180deg, #1A4FB0 0%, #0B3D91 100%)', callInk='#FFFFFF',
  disp=SA, num=SA, env='field', mo='snap', r=8, dispStretch='72%', dispWeight=800, upper=True, fonts=['Saira'],
  eo=dict(kind='rink', surface=['#D7E6F0', '#F7FBFE'], horizon=0.42))
t(id='gridiron', col='sports', name='Gridiron', mode='dark',
  desc='Friday night football: yard lines under the lights, flashbulbs in the stands and a gold that reads from the back row.',
  g='#0A0F0A', p='#121A13', l='#1A241B', ink='#F4F7F0', dim='#B9C4B3', faint='#95A38E',
  a='#F2C230', a2='#FFFFFF', on='#1A1400', call='linear-gradient(180deg, #F8D257 0%, #E6B31C 100%)', callInk='#1A1400',
  disp=AN, num=SA, env='field', mo='snap', r=10, dispWeight=400, upper=True, fonts=['Anton', 'Saira'],
  eo=dict(kind='gridiron', night=True, surface=['#1B5A27', '#24702F']), tintInk='#F7D257')
t(id='clay', col='sports', name='Clay', mode='light',
  desc='A clay court in the afternoon sun: terracotta, chalk-white lines and a fresh green.',
  g='#F6EADF', p='#FFFAF5', l='#FBF1E8', ink='#2A140A', dim='#5F4334', faint='#6D4F3F',
  a='#B5431C', a2='#2E7D32', on='#FFFFFF', call='linear-gradient(180deg, #C44D22 0%, #9C3A16 100%)', callInk='#FFFFFF',
  disp=BR, num=BR, env='field', mo='glide', r=14, dispStretch='90%', dispWeight=760, fonts=['Bricolage Grotesque'],
  eo=dict(kind='clay', surface=['#C8693A', '#D9804F'], horizon=0.5), tintInk='#8A3012')
t(id='fairway', col='sports', name='Fairway', mode='light',
  desc='The first tee on a spring morning: striped fairway, the flag on the green and a quiet club green.',
  g='#EEF5EA', p='#FFFFFF', l='#F6FAF3', ink='#10240F', dim='#3F5A3D', faint='#4D684A',
  a='#1E6B2A', a2='#E8433A', on='#FFFFFF', call='linear-gradient(180deg, #23803A 0%, #185E28 100%)', callInk='#FFFFFF',
  disp="'Newsreader', Georgia, serif", num=SANS, env='field', mo='silk', r=16, dispWeight=500, fonts=['Newsreader', 'Newsreader Italic'],
  eo=dict(kind='fairway', surface=['#7CC468', '#4E9A3E'], horizon=0.46, decor=['clouds']), tintInk='#16521F')
t(id='pitlane', col='sports', name='Pit Lane', mode='dark',
  desc='Race night: asphalt, a checkered line and lane markings rushing toward you, faster as you pick up the pace.',
  g='#0C0C0E', p='#151518', l='#1E1E23', ink='#F5F5F7', dim='#B9B9C2', faint='#95959F',
  a='#E10600', a2='#FFD400', on='#FFFFFF', call='linear-gradient(180deg, #E2140A 0%, #B80400 100%)', callInk='#FFFFFF',
  disp=SA, num=SA, env='field', mo='snap', r=6, dispStretch='62%', dispWeight=900, upper=True, fonts=['Saira'], tintInk='#FF6A5E',
  eo=dict(kind='track', night=True, surface=['#232328', '#3A3A41'], horizon=0.4))

# ---------------------------------------------------------------- Seasons (everyone)
YS = "'Young Serif', Georgia, serif"
t(id='winter', col='seasons', name='Winter', mode='light',
  desc='First snow: flakes falling over a blue morning and pine hills, a little heavier as you get going.',
  g='#E6EEF7', p='#FFFFFF', l='#F4F8FC', ink='#0D1B2E', dim='#3E5068', faint='#4B5D75',
  a='#2357C7', a2='#8FC3FF', on='#FFFFFF', call='linear-gradient(180deg, #2D62D6 0%, #1C47A8 100%)', callInk='#FFFFFF',
  disp=YS, num=SANS, env='drift', mo='silk', r=18, dispWeight=400, fonts=['Young Serif'],
  eo=dict(shape='snow', colors=['#FFFFFF', '#F3F8FF'], dir='down', wind=0.15, speed=[0.5, 1.3], size=[1.2, 3.4], sway=0.35, n=70, decor=['pines']), tintInk='#1A44A0')
t(id='christmas', col='seasons', name='Holiday', mode='dark',
  desc='Christmas Eve: evergreen and berry red, a string of lights along the top and snow falling past the window.',
  g='#0B1410', p='#121F18', l='#1A2B21', ink='#FFF8EE', dim='#D6CBB8', faint='#B2A794',
  a='#FF6B72', a2='#F4C95D', on='#1A0003', call='linear-gradient(180deg, #F7D570 0%, #E8B53C 100%)', callInk='#1A1000',
  disp=YS, num=SANS, env='drift', mo='silk', r=16, dispWeight=400, fonts=['Young Serif'],
  eo=dict(shape='snow', colors=['#FFFFFF', '#FFF3D6'], dir='down', wind=0.1, speed=[0.5, 1.2], size=[1, 3], sway=0.3, n=60, decor=['lights']), tintInk='#FF8A90')
t(id='halloween', col='seasons', name='Halloween', mode='dark',
  desc='Hallows’ eve: a huge moon, fog on the hills, bats crossing the sky and a pumpkin orange.',
  g='#0E0814', p='#18101F', l='#22162C', ink='#FFF4E8', dim='#D6C2B4', faint='#B09C8E',
  a='#FF7A1A', a2='#9B5CFF', on='#1A0900', call='linear-gradient(180deg, #FF8E33 0%, #F2650A 100%)', callInk='#1A0900',
  disp="'Gloock', Georgia, serif", num=SANS, env='drift', mo='glide', r=12, dispWeight=400, fonts=['Gloock'],
  eo=dict(shape='bat', colors=['#05030A', '#0B0612'], dir='right', speed=[0.25, 0.55], size=[5, 9], sway=0.6, n=10, alpha=1, decor=['moon', 'fog', 'hills']))
t(id='july4', col='seasons', name='Independence', mode='dark',
  desc='The Fourth of July: navy night sky, fireworks going up more often as you get going, and one launched for every call.',
  g='#070B1E', p='#0E1430', l='#161E42', ink='#F4F6FF', dim='#B5BCDD', faint='#8F97BD',
  a='#FF5A69', a2='#5FA8FF', on='#20000A', call='linear-gradient(180deg, #FF6B79 0%, #E83A4C 100%)', callInk='#20000A',
  disp=SA, num=SA, env='fireworks', mo='snap', r=12, dispStretch='80%', dispWeight=800, fonts=['Saira'],
  eo=dict(colors=['#FF4B5C', '#FFFFFF', '#5FA8FF', '#FFD166']))
t(id='newyears', col='seasons', name='New Year', mode='dark',
  desc='The last minutes of the year: black tie, gold and fireworks over the skyline.',
  g='#07070A', p='#101015', l='#18181F', ink='#FAF7EE', dim='#CFC7B2', faint='#A9A18D',
  a='#E9C46A', a2='#F1F1F1', on='#1A1300', call='linear-gradient(180deg, #F3D27E 0%, #DDB04A 100%)', callInk='#1A1300',
  disp="'Cinzel', Georgia, serif", num=SANS, env='fireworks', mo='silk', r=12, dispWeight=600, fonts=['Cinzel'],
  eo=dict(colors=['#E9C46A', '#FFFFFF', '#F7E3A1', '#C9A0FF'], rate=0.8, decor=['skyline']))
t(id='harvest', col='seasons', name='Harvest', mode='dark',
  desc='Late October: maple leaves tumbling down through warm dark air, in rust, amber and gold.',
  g='#170E07', p='#22150B', l='#2D1D10', ink='#FFF3E2', dim='#DCC2A2', faint='#B69C7E',
  a='#F08A24', a2='#C9452B', on='#1C0B00', call='linear-gradient(180deg, #F7A24A 0%, #E07A14 100%)', callInk='#1C0B00',
  disp="'Gloock', Georgia, serif", num=SANS, env='drift', mo='glide', r=14, dispWeight=400, fonts=['Gloock'],
  eo=dict(shape='leaf', colors=['#E8742A', '#C9452B', '#E8B04A', '#9E4A22'], dir='down', wind=0.55, speed=[0.6, 1.3], size=[5, 9], sway=0.8, spin=1.2, n=26))
t(id='bloom', col='seasons', name='Bloom', mode='light',
  desc='Spring: fresh green hills and blossom on the breeze, with a garden green for what matters.',
  g='#F1F7EC', p='#FFFFFF', l='#F7FBF4', ink='#14260F', dim='#43593D', faint='#50664A',
  a='#2E7D32', a2='#F48FB1', on='#FFFFFF', call='linear-gradient(180deg, #2F7D33 0%, #2A6E2E 100%)', callInk='#FFFFFF',
  disp=YS, num=SANS, env='drift', mo='glide', r=20, dispWeight=400, fonts=['Young Serif'],
  eo=dict(shape='petal', colors=['#F8BBD0', '#FFF59D', '#FFFFFF', '#F3C1D6'], dir='down', wind=0.3, speed=[0.4, 0.9], size=[3.5, 6], sway=0.5, n=28, decor=['hills']), tintInk='#1F5E23')
t(id='heatwave', col='seasons', name='Heatwave', mode='light',
  desc='High summer: a big white sun, air that shimmers and a burnt orange that matches the day.',
  g='#FFF1DE', p='#FFFBF5', l='#FFF5E8', ink='#2B1300', dim='#63412A', faint='#704E36',
  a='#C2410C', a2='#FFB703', on='#FFFFFF', call='linear-gradient(180deg, #C4400C 0%, #B23A08 100%)', callInk='#FFFFFF',
  disp=BR, num=BR, env='drift', mo='glide', r=20, dispStretch='85%', dispWeight=780, fonts=['Bricolage Grotesque'],
  eo=dict(shape='mote', colors=['#FFC864', '#FFB347', '#FFE0A0'], dir='float', size=[3, 7], n=26, decor=['sun', 'haze']), tintInk='#9A3208')
t(id='valentine', col='seasons', name='Valentine', mode='dark',
  desc='Roses and late-night pink: hearts drifting up behind the work, a few more with every call.',
  g='#160710', p='#210C18', l='#2C1222', ink='#FFF0F5', dim='#E2BCCB', faint='#BC96A6',
  a='#FF5C96', a2='#FFB3C7', on='#2A0012', call='linear-gradient(180deg, #FF7AAA 0%, #F0457F 100%)', callInk='#2A0012',
  disp="'Cormorant Garamond', Georgia, serif", num=SANS, env='drift', mo='silk', r=18, dispWeight=700, fonts=['Cormorant Garamond'],
  eo=dict(shape='heart', colors=['#FF4D8D', '#FF8FB3', '#FFC2D4'], dir='up', speed=[0.3, 0.7], size=[4, 8], sway=0.4, n=22))

# ---------------------------------------------------------------- Styles (everyone)
t(id='synthwave', col='styles', name='Synthwave', mode='dark',
  desc='Retro future: a neon grid racing toward a striped sunset, faster as you get going.',
  g='#12041F', p='#1C0A2E', l='#26103D', ink='#FFF0FF', dim='#D9B8E6', faint='#B392C2',
  a='#FF4FDC', a2='#29E7FF', on='#1A0018', call='linear-gradient(180deg, #FF6AE3 0%, #E62CC2 100%)', callInk='#1A0018',
  disp="'Unbounded', " + SANS, num="'Unbounded', " + SANS, env='grid', mo='snap', r=10, dispWeight=800, fonts=['Unbounded'],
  eo=dict(line='#FF3DD8', haze='#2A0838', horizon=0.62, decor=['stars', 'sun', 'ridge']))
t(id='arcade', col='styles', name='Arcade', mode='dark',
  desc='An arcade cabinet: pixel stars stream past, invaders march across the top, and every call blasts one.',
  g='#05050C', p='#0D0D1A', l='#151528', ink='#F4F4FF', dim='#C6C6E6', faint='#9C9CC4',
  a='#39FF14', a2='#FF2E97', on='#031400', call='linear-gradient(180deg, #5CFF3A 0%, #25D60A 100%)', callInk='#031400',
  disp="'Silkscreen', 'Oxanium', monospace", num="'Silkscreen', 'Oxanium', monospace", env='pixels', mo='snap', r=0, dispWeight=400, upper=True, fonts=['Silkscreen', 'Oxanium'], tintInk='#7DFF62')
t(id='terminal', col='styles', name='Terminal', mode='dark',
  desc='Green on black: characters rain down the screen like a server room at 3 a.m., and every call floods a column.',
  g='#020A05', p='#06140B', l='#0B1E12', ink='#D9FFE6', dim='#8FD9A8', faint='#6FBE8A',
  a='#33FF8C', a2='#FFB000', on='#001A0A', call='linear-gradient(180deg, #4DFFA0 0%, #1FD872 100%)', callInk='#001A0A',
  disp="'VT323', ui-monospace, Menlo, monospace", num="'VT323', ui-monospace, Menlo, monospace", env='code', mo='snap', r=2, dispWeight=400, fonts=['VT323'],
  eo=dict(color='#33FF8C'))
t(id='noir', col='styles', name='Noir', mode='dark',
  desc='A detective film: light through venetian blinds, smoke, film grain and a flashbulb on every call.',
  g='#0B0B0B', p='#151515', l='#1F1F1F', ink='#F5F5F5', dim='#BDBDBD', faint='#9A9A9A',
  a='#E8E8E8', a2='#C62828', on='#0B0B0B', call='linear-gradient(180deg, #F2F2F2 0%, #CFCFCF 100%)', callInk='#0B0B0B',
  disp="'Newsreader', Georgia, serif", num=SANS, env='noir', mo='still', r=4, dispWeight=500, fonts=['Newsreader', 'Newsreader Italic'])
t(id='luxe', col='styles', name='Luxe', mode='dark',
  desc='Black marble veined with gold, a slow light across the stone, and a serif made for signatures.',
  g='#070707', p='#111111', l='#1A1A1A', ink='#F8F4EA', dim='#CBC2AE', faint='#A69D8A',
  a='#D8B46A', a2='#EDE6D6', on='#1A1200', call='linear-gradient(180deg, #E8C985 0%, #C9A253 100%)', callInk='#1A1200',
  disp="'Cormorant Garamond', Georgia, serif", num=SANS, env='marble', mo='silk', r=6, dispWeight=600, fonts=['Cormorant Garamond'])
t(id='paper', col='styles', name='Paper', mode='light',
  desc='A sheet of good paper and black ink. Nothing moves until you log a call, and then it blooms like a drop of ink.',
  g='#F5F1E8', p='#FFFDF8', l='#FAF6EE', ink='#1B1A17', dim='#4F4B43', faint='#5E5A51',
  a='#B3261E', a2='#1B1A17', on='#FFFFFF', call='linear-gradient(180deg, #2A2824 0%, #141310 100%)', callInk='#FFFFFF',
  disp="'Libre Caslon Display', Georgia, serif", num=SANS, env='paper', mo='still', r=2, dispWeight=400, fonts=['Libre Caslon Display'])
t(id='pop', col='styles', name='Pop', mode='light',
  desc='A comic-book page: halftone dots, sunburst rays, heavy black lines and a sound effect for every call.',
  g='#FFF4D6', p='#FFFFFF', l='#FFF9EA', ink='#121212', dim='#3D3D3D', faint='#4C4C4C',
  a='#D81F27', a2='#1E5EFF', on='#FFFFFF', call='linear-gradient(180deg, #FFDE2E 0%, #FFC800 100%)', callInk='#121212',
  disp=AN, num=AN, env='halftone', mo='snap', r=6, dispWeight=400, upper=True, fonts=['Anton'], line='#121212', tintInk='#B0141B')
t(id='vapor', col='styles', name='Vapor', mode='light',
  desc='Pastel vaporwave: a lilac sky, a pink grid and outlined shapes drifting slowly through.',
  g='#F3E9FF', p='#FFFFFF', l='#FAF5FF', ink='#241233', dim='#574568', faint='#654F78',
  a='#7B2FF7', a2='#00B3B8', on='#FFFFFF', call='linear-gradient(180deg, #8B45FF 0%, #6A22E0 100%)', callInk='#FFFFFF',
  disp="'Unbounded', " + SANS, num="'Unbounded', " + SANS, env='drift', mo='glide', r=18, dispWeight=700, fonts=['Unbounded'],
  eo=dict(shape='geo', colors=['#FF71CE', '#01B8E8', '#05C98A', '#B967FF'], dir='float', size=[10, 22], n=18, spin=0.4, decor=['grid', 'sun']))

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
    'midnight': 'flow', 'daylight': 'flowlight', 'slate': 'voltage', 'forest': 'grove', 'sunset': 'afterglow', 'emerald': 'grove',     'rosegold': 'valentine', 'arctic': 'glacier', 'graphite': 'noir', 'sand': 'dune', 'wallstreet': 'grove', 'ivory': 'gallery', 'royal': 'flow',
    'oldmoney': 'gallery', 'oxblood': 'ember', 'tickertape': 'ember', 'nantucket': 'riviera', 'gilded': 'flowlight', 'blackcard': 'luxe',
    'privatejet': 'flow', 'monaco': 'riviera', 'bullion': 'luxe', 'chairman': 'flow', 'oceandrive': 'lagoon', 'kingpin': 'flow',     'highroller': 'flow', 'velvet': 'valentine', 'afterparty': 'neonnoir', 'deepsea': 'ocean',     'desertdusk': 'dune', 'rainforest': 'grove', 'cybergrid': 'synthwave', 'chrome': 'luxe', 'missioncontrol': 'terminal',
    'gameday': 'gridiron', 'courtside': 'hardwood', 'diamond': 'pitch', 'centerice': 'rink', 'thepitch': 'pitch', 'poleposition': 'pitlane',
    'ringside': 'arena', 'grandslam': 'clay', 'trackfield': 'arena', 'bossfight': 'arcade', 'starfighter': 'arcade', 'loadout': 'arcade',
    'pocketlcd': 'arcade', 'cozyvillage': 'daybreak', 'ethereal': 'daybreak', 'bohemian': 'afterglow', 'victorian': 'flow', 'cyberpunk': 'neonnoir', 'wabisabi': 'gallery',
    'claymorphism': 'daybreak', 'cybercore': 'voltage', 'neobrutalism': 'pop', 'scrapbook': 'paper', 'surrealism': 'vapor', 'y2k': 'vapor',
    'pixelart': 'arcade', 'glassmorphism': 'glacier', 'neumorphism': 'flowlight', 'bentogrid': 'flowlight', 'editorial': 'paper', 'swiss': 'paper',
    'minimalism': 'paper', 'maximalism': 'pop', 'luxurytype': 'luxe', 'sketch': 'paper',
    'stpatricks': 'bloom',
    'hd_mlk': 'flow', 'hd_lunar': 'newyears', 'hd_pres': 'flow', 'hd_mardi': 'neonnoir', 'hd_easter': 'bloom', 'hd_passover': 'flowlight', 'hd_eid': 'grove',
    'hd_cinco': 'afterglow', 'hd_mom': 'daybreak', 'hd_memorial': 'july4', 'hd_dad': 'flow', 'hd_june': 'afterglow', 'hd_labor': 'arena', 'hd_rosh': 'flowlight',
    'hd_diwali': 'ember', 'hd_veterans': 'july4', 'hd_hanukkah': 'winter', 'hd_kwanzaa': 'ember', 'hd_earth': 'bloom',
    # the old Signature six (owner only) move to the new Signature collection
    'sig-horologe': 'sig-monolith', 'sig-urushi': 'sig-strongroom', 'sig-premiere': 'sig-penthouse', 'sig-blueprint': 'sig-orbit', 'sig-prism': 'sig-mercury', 'sig-amalfi': 'sig-atelier',
}
