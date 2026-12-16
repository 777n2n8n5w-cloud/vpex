#!/usr/bin/env python3
"""Run: python3 ds/gen_collections_css.py, then python3 ds/build.py.
Writes ds/themes/<id>.css for the 33 themes of the Places, Sports, Seasons and Styles collections.
Each: the world behind the app (#dsEnv), scenery colors (--dc-*), a few identity touches, and the picker preview."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from themes import BY

OUT = os.path.join(HERE, 'themes')

def css(id, env_bg, dc='', ident='', tile=None, extra=''):
    t = BY[id]
    lines = ['/* %s: %s */' % (t['name'], t['desc'])]
    lines.append('@T #dsEnv { background: %s; }' % env_bg)
    if dc: lines.append('@T { %s }' % dc)
    lines.append(ident)
    if extra: lines.append(extra)
    lines.append('@media (max-width: 520px) { @T .call-btn { white-space: nowrap; letter-spacing: .02em; } }')   # the Call label stays on one line on a phone
    lines.append('.th-tile[data-theme-choice="%s"] .th-env { background: %s; }' % (id, tile or env_bg))
    open(os.path.join(OUT, id + '.css'), 'w').write('\n'.join(x for x in lines if x) + '\n')

def ident(crown, brand=None, num=None, tab=None, call=None, more=''):
    s = ['@T { --ds-crown: %s; }' % crown]
    if brand: s.append('@T .brand .name { %s }' % brand)
    if num: s.append('@T :is(#todayNum, .rh-count strong) { %s }' % num)
    if tab: s.append('@T .view-tab.active::after { %s }' % tab)
    if call: s.append('@T .call-btn { %s }' % call)
    if more: s.append(more)
    return '\n'.join(s)

GRAD_TEXT = '-webkit-background-clip: text; background-clip: text; color: transparent; text-shadow: none;'

# ---------------- Places
css('nightshift', 'linear-gradient(180deg, #05070F 0%, #0B1024 55%, #1A1626 100%)', '--dc-city: #04060C; --dc-window: rgba(255,196,110,.6);',
    ident('linear-gradient(90deg, transparent, #FFB547 30%, #6BD1FF 70%, transparent)', 'color: #FFE2A8; letter-spacing: .02em;', 'color: #FFC566; text-shadow: 0 0 18px rgba(255,181,71,.4);',
          'background: #FFB547; box-shadow: 0 0 12px rgba(255,181,71,.6);'),
    'radial-gradient(10% 12% at 20% 40%, rgba(255,181,71,.6), transparent), radial-gradient(8% 10% at 60% 30%, rgba(107,209,255,.5), transparent), radial-gradient(12% 14% at 80% 55%, rgba(255,122,107,.5), transparent), linear-gradient(180deg, #05070F 0 62%, #04060C 62%)')
css('neonnoir', 'linear-gradient(180deg, #0A0612 0%, #160A22 60%, #22071E 100%)', '',
    ident('linear-gradient(90deg, #FF3DAA, #2DE2E6)', 'color: #FFF; text-shadow: 0 0 8px #FF3DAA, 0 0 20px rgba(255,61,170,.6);', 'color: #2DE2E6; text-shadow: 0 0 14px rgba(45,226,230,.6);',
          'background: #FF3DAA; box-shadow: 0 0 14px #FF3DAA;', 'box-shadow: 0 0 22px rgba(255,79,179,.55) !important;'),
    'radial-gradient(12% 14% at 25% 35%, rgba(255,61,170,.7), transparent), radial-gradient(10% 12% at 70% 45%, rgba(45,226,230,.6), transparent), repeating-linear-gradient(100deg, transparent 0 9px, rgba(200,220,255,.12) 9px 10px), #0A0612')
css('ocean', 'linear-gradient(180deg, #02101A 0%, #052736 55%, #031A24 100%)', '--dc-moon: #EAF6FF;',
    ident('linear-gradient(90deg, transparent, #3EE0D0 40%, #FFD58A 80%, transparent)', 'color: #EAFBFF;', 'color: #3EE0D0;', 'background: #3EE0D0; box-shadow: 0 0 12px rgba(62,224,208,.6);'),
    'radial-gradient(10% 14% at 78% 22%, #EAF6FF, transparent 70%), linear-gradient(180deg, #02101A 0 52%, #0E7A84 52% 60%, #07505E 60% 76%, #04303D 76%)')
css('aurora', 'linear-gradient(180deg, #02060C 0%, #061424 60%, #0B1C2A 100%)', '',
    ident('linear-gradient(90deg, #3DFFB0, #43C6FF 50%, #B06BFF)', 'background: linear-gradient(90deg, #7DFFCB, #8CD8FF 50%, #C9A3FF); ' + GRAD_TEXT, None, 'background: linear-gradient(90deg, #3DFFB0, #B06BFF); box-shadow: 0 0 12px rgba(61,255,176,.5);'),
    'radial-gradient(60% 30% at 40% 35%, rgba(61,255,176,.45), transparent 70%), radial-gradient(50% 26% at 70% 25%, rgba(176,107,255,.4), transparent 70%), linear-gradient(180deg, #02060C, #0B1C2A)')
css('monsoon', 'linear-gradient(180deg, #0A0F14 0%, #121B23 55%, #0B1116 100%)', '--dc-cloud: rgba(120,140,160,.20);',
    ident('linear-gradient(90deg, transparent, #7CC4FF 50%, transparent)', 'color: #EEF3F6;', 'color: #9AD1FF;', 'background: #7CC4FF;'),
    'repeating-linear-gradient(105deg, transparent 0 7px, rgba(190,215,240,.25) 7px 8px), radial-gradient(60% 30% at 50% 10%, rgba(120,140,160,.35), transparent 70%), #0B1014')
css('dune', 'linear-gradient(180deg, #F7EDDD 0%, #F3E2C6 60%, #EBD2AA 100%)', '--dc-sun-x: 76%; --dc-sun-y: 16%; --dc-sun-s: 22vmin;',
    ident('linear-gradient(90deg, #E8A54B, #B4501A)', 'color: #2A1A0C; letter-spacing: -0.02em;', 'color: #B4501A;', 'background: #B4501A;'),
    'radial-gradient(10% 14% at 76% 22%, #FFFDF4, transparent 70%), radial-gradient(80% 40% at 30% 100%, #D8A868 60%, transparent 61%), radial-gradient(70% 34% at 80% 100%, #C9924E 60%, transparent 61%), #F7EDDD')
css('sakura', 'linear-gradient(180deg, #FDF4F6 0%, #FBE9EE 70%, #F6DCE4 100%)', '--dc-hill1: #F2D6DF; --dc-hill2: #EBC8D3; --dc-hill3: #E3BAC8;',
    ident('linear-gradient(90deg, #F48FB1, #C2185B)', 'color: #2B1420;', 'color: #C2185B;', 'background: #C2185B;'),
    'radial-gradient(3px 4px at 20% 30%, #F48FB1, transparent), radial-gradient(3px 4px at 60% 20%, #F8BBD0, transparent), radial-gradient(4px 5px at 75% 55%, #F48FB1, transparent), radial-gradient(3px 4px at 35% 65%, #F8BBD0, transparent), radial-gradient(90% 40% at 70% 110%, #EBC8D3 60%, transparent 61%), #FDF4F6')
css('riviera', 'linear-gradient(180deg, #EAF4FA 0%, #DCEEF8 60%, #CFE7F4 100%)', '--dc-sun-x: 18%; --dc-sun-y: 16%; --dc-sun-s: 20vmin;',
    ident('linear-gradient(90deg, #0A5FA8, #F2B84B)', 'font-family: \'Newsreader\', Georgia, serif; font-style: italic; font-weight: 500; color: #0B2233;', 'color: #0A5FA8;', 'background: #0A5FA8;'),
    'radial-gradient(10% 14% at 20% 22%, #FFF6D8, transparent 70%), linear-gradient(180deg, #EAF4FA 0 60%, #5CC0E0 60% 68%, #2D9AC8 68% 82%, #1677A8 82%)')
css('lagoon', 'linear-gradient(180deg, #E9FAF6 0%, #D8F4EE 60%, #C6EEE6 100%)', '--dc-sun-x: 22%; --dc-sun-y: 14%; --dc-sun-s: 18vmin; --dc-palm: #1F6B5C;',
    ident('linear-gradient(90deg, #26A69A, #FF8A65)', 'color: #062A24;', 'color: #00796B;', 'background: #00796B;'),
    'radial-gradient(30% 16% at 90% 10%, #1F6B5C 60%, transparent 61%), linear-gradient(180deg, #E9FAF6 0 58%, #B2F2E8 58% 66%, #4DD0C1 66% 80%, #26A69A 80%)')

# ---------------- Sports
STAND = 'linear-gradient(180deg, #05080C 0%, #0D141C 40%, #0A0F12 44%)'
def sport_ident(color, call_extra=''):
    return ident('linear-gradient(90deg, %s, #FFFFFF)' % color, 'font-family: \'Anton\', Impact, sans-serif; font-weight: 400; text-transform: uppercase; letter-spacing: .04em; font-size: 22px; transform: skewX(-8deg); display: inline-block;',
                 'font-stretch: 62%%; font-weight: 800; color: %s;' % color, 'height: 3px; background: %s; box-shadow: 0 0 12px %s; transform: skewX(-20deg);' % (color, color),
                 'border-radius: 8px !important; text-transform: uppercase; letter-spacing: .05em;' + call_extra)
css('pitch', STAND, '', sport_ident('#8BE36B'), 'repeating-linear-gradient(180deg, #164F27 0 12px, #1F6B32 12px 24px) 0 55% / 100% 45% no-repeat, linear-gradient(180deg, #05080C, #0D141C)',
    '@T .lead-name { font-size: clamp(32px, 9.6vw, 50px); line-height: .98; }')
css('hardwood', 'linear-gradient(180deg, #080503 0%, #1A1009 38%, #120C07 42%)', '', sport_ident('#FF7A1A'),
    'repeating-linear-gradient(90deg, #8A5A2B 0 9px, #9C6631 9px 18px) 0 100% / 100% 50% no-repeat, linear-gradient(180deg, #080503, #1A1009)', '@T .lead-name { font-size: clamp(32px, 9.6vw, 50px); line-height: .98; }')
css('rink', 'linear-gradient(180deg, #E2ECF4 0%, #EEF4F8 40%, #E6EFF6 44%)', '',
    ident('linear-gradient(90deg, #C8102E 0 33%, #FFFFFF 33% 66%, #0B3D91 66%)', 'font-family: \'Saira\', sans-serif; font-stretch: 70%; font-weight: 900; text-transform: uppercase; letter-spacing: .04em; color: #0B3D91; font-size: 22px;',
          'font-stretch: 62%; font-weight: 800; color: #0B3D91;', 'height: 3px; background: #C8102E;', 'border-radius: 6px !important; text-transform: uppercase; letter-spacing: .06em;'),
    'linear-gradient(180deg, transparent 49%, rgba(200,16,46,.6) 49% 52%, transparent 52%), linear-gradient(180deg, transparent 30%, rgba(11,61,145,.4) 30% 32%, transparent 32% 68%, rgba(11,61,145,.4) 68% 70%, transparent 70%), #F2F7FB')
css('gridiron', STAND, '', sport_ident('#F2C230'), 'repeating-linear-gradient(180deg, #1B5A27 0 10px, #24702F 10px 11px) 0 100% / 100% 50% no-repeat, linear-gradient(180deg, #05080C, #0D141C)',
    '@T .lead-name { font-size: clamp(32px, 9.6vw, 50px); line-height: .98; }')
css('clay', 'linear-gradient(180deg, #CFE6F5 0%, #EAF2F6 46%, #F6EADF 50%)', '',
    ident('linear-gradient(90deg, #B5431C, #2E7D32)', 'color: #2A140A; letter-spacing: -0.02em;', 'color: #B5431C;', 'background: #B5431C;', 'border-radius: 999px !important;'),
    'linear-gradient(180deg, transparent 40%, rgba(255,255,255,.9) 40% 42%, transparent 42%), linear-gradient(90deg, transparent 20%, rgba(255,255,255,.8) 20% 21%, transparent 21% 79%, rgba(255,255,255,.8) 79% 80%, transparent 80%), linear-gradient(180deg, #CFE6F5 0 30%, #C8693A 30%)')
css('fairway', 'linear-gradient(180deg, #CFE5F5 0%, #E8F2F7 42%, #EEF5EA 46%)', '--dc-cloud: rgba(255,255,255,.9);',
    ident('linear-gradient(90deg, #1E6B2A, #E8433A)', 'font-family: \'Newsreader\', Georgia, serif; font-style: italic; font-weight: 500; color: #10240F; font-size: 21px;', 'color: #1E6B2A;', 'background: #1E6B2A;'),
    'radial-gradient(12% 8% at 65% 52%, rgba(160,230,140,.8), transparent 70%), linear-gradient(90deg, transparent 64.5%, #F4F1E6 64.5% 65.5%, transparent 65.5%) 0 0 / 100% 50% no-repeat, repeating-linear-gradient(180deg, #7CC468 0 10px, #6DB85A 10px 20px) 0 100% / 100% 50% no-repeat, #CFE5F5')
css('pitlane', 'linear-gradient(180deg, #050506 0%, #121215 38%, #0C0C0E 42%)', '',
    ident('repeating-linear-gradient(90deg, #F5F5F7 0 8px, #0C0C0E 8px 16px)', 'font-family: \'Saira\', sans-serif; font-stretch: 62%; font-weight: 900; font-style: italic; text-transform: uppercase; letter-spacing: .06em; color: #F5F5F7; font-size: 22px;',
          'font-stretch: 62%; font-weight: 900; color: #FF3B30;', 'height: 3px; background: #E10600; transform: skewX(-20deg);', 'border-radius: 4px !important; text-transform: uppercase; letter-spacing: .08em; font-style: italic;'),
    'linear-gradient(90deg, transparent 48%, #FFD400 48% 52%, transparent 52%) 0 100% / 100% 50% no-repeat, repeating-linear-gradient(90deg, #F2F2F2 0 8px, #111 8px 16px) 0 58% / 100% 6px no-repeat, linear-gradient(180deg, #050506 0 50%, #2A2A30 50%)',
    '@T .lead-phone { color: #FF6A5E; }')

# ---------------- Seasons
css('winter', 'linear-gradient(180deg, #B9CFE6 0%, #D3E1F0 45%, #E9F0F8 100%)', '--dc-pine: #8EA7C2; --dc-pine2: #6E8BAB;',
    ident('linear-gradient(90deg, #8FC3FF, #2357C7)', 'color: #0D1B2E;', 'color: #2357C7;', 'background: #2357C7;'),
    'radial-gradient(2px 2px at 20% 30%, #fff, transparent), radial-gradient(2px 2px at 60% 20%, #fff, transparent), radial-gradient(2.5px 2.5px at 40% 60%, #fff, transparent), radial-gradient(2px 2px at 80% 45%, #fff, transparent), linear-gradient(to top right, transparent 49%, #8EA7C2 50%) 0 100% / 26px 50px repeat-x, linear-gradient(180deg, #B9CFE6, #E9F0F8)')
css('christmas', 'radial-gradient(90% 60% at 50% 0%, #15281D 0%, #0B1410 60%)', '--dc-l1: #FF4D4D; --dc-l2: #FFD24D; --dc-l3: #4DFF88;',
    ident('linear-gradient(90deg, #E53946, #F4C95D 50%, #2E8B57)', 'color: #F4C95D;', 'color: #F4C95D; text-shadow: 0 0 18px rgba(244,201,93,.35);', 'background: #F0464F; box-shadow: 0 0 10px rgba(240,70,79,.6);'),
    'radial-gradient(circle at 15% 14px, #FF4D4D 0 4px, transparent 5px), radial-gradient(circle at 40% 20px, #FFD24D 0 4px, transparent 5px), radial-gradient(circle at 65% 14px, #4DFF88 0 4px, transparent 5px), radial-gradient(circle at 88% 20px, #FF4D4D 0 4px, transparent 5px), radial-gradient(2px 2px at 30% 60%, #fff, transparent), radial-gradient(2px 2px at 70% 70%, #fff, transparent), #0B1410')
css('halloween', 'radial-gradient(70% 55% at 78% 18%, #3A1E52 0%, #1E1030 40%, #0E0814 75%)', '--dc-moon: #FFE9B8; --dc-moon-op: .95; --dc-hill1: #07040B; --dc-hill2: #0B0612; --dc-hill3: #05030A; --dc-fog: rgba(170,140,210,.22);',
    ident('linear-gradient(90deg, #FF7A1A, #9B5CFF)', 'color: #FF8E33; letter-spacing: .02em;', 'color: #FF8E33; text-shadow: 0 0 18px rgba(255,122,26,.4);', 'background: #FF7A1A; box-shadow: 0 0 12px rgba(255,122,26,.6);'),
    'radial-gradient(14% 20% at 72% 30%, #FFE9B8 60%, transparent 62%), radial-gradient(90% 30% at 30% 110%, #07040B 60%, transparent 61%), radial-gradient(70% 55% at 78% 18%, #3A1E52, #0E0814 75%)')
css('july4', 'radial-gradient(90% 60% at 50% 0%, #0E1640 0%, #070B1E 70%)', '',
    ident('linear-gradient(90deg, #FF4B5C 0 33%, #FFFFFF 33% 66%, #5FA8FF 66%)', 'color: #F4F6FF; letter-spacing: .04em;', 'color: #FF6B79;', 'background: linear-gradient(90deg, #FF4B5C, #5FA8FF);'),
    'radial-gradient(circle at 30% 35%, transparent 0 8%, rgba(255,75,92,.8) 9% 10%, transparent 11%), radial-gradient(circle at 70% 30%, transparent 0 6%, rgba(95,168,255,.8) 7% 8%, transparent 9%), radial-gradient(circle at 50% 50%, transparent 0 10%, rgba(255,255,255,.6) 11% 12%, transparent 13%), #070B1E')
css('newyears', 'radial-gradient(90% 60% at 50% 0%, #15131C 0%, #07070A 70%)', '--dc-city: #030305; --dc-window: rgba(233,196,106,.55);',
    ident('linear-gradient(90deg, transparent, #E9C46A 50%, transparent)', 'font-family: \'Cinzel\', Georgia, serif; font-weight: 700; letter-spacing: .24em; font-size: 17px; background: linear-gradient(180deg, #FFF0C2, #E9C46A 55%, #B08A38); ' + GRAD_TEXT,
          'font-family: \'Cinzel\', Georgia, serif; color: #E9C46A;', 'background: #E9C46A; box-shadow: 0 0 12px rgba(233,196,106,.6);', 'font-family: \'Cinzel\', Georgia, serif !important; text-transform: uppercase; letter-spacing: .14em;'),
    'radial-gradient(circle at 35% 35%, transparent 0 8%, rgba(233,196,106,.85) 9% 10%, transparent 11%), radial-gradient(circle at 68% 28%, transparent 0 6%, rgba(255,255,255,.7) 7% 8%, transparent 9%), linear-gradient(180deg, #07070A 0 70%, #030305 70%)',
    '@media (max-width: 520px) { @T .call-btn { letter-spacing: .06em; white-space: nowrap; } }')
css('harvest', 'radial-gradient(100% 70% at 50% 110%, #3A1E0C 0%, #1E1208 50%, #170E07 80%)', '',
    ident('linear-gradient(90deg, #C9452B, #F08A24 50%, #E8B04A)', 'color: #F7A24A;', 'color: #F7A24A;', 'background: #F08A24;'),
    'radial-gradient(5px 8px at 20% 30%, #E8742A, transparent), radial-gradient(6px 9px at 55% 45%, #C9452B, transparent), radial-gradient(5px 8px at 75% 25%, #E8B04A, transparent), radial-gradient(5px 8px at 40% 70%, #9E4A22, transparent), radial-gradient(100% 70% at 50% 110%, #3A1E0C, #170E07 80%)')
css('bloom', 'linear-gradient(180deg, #E9F4FB 0%, #F1F7EC 50%, #EAF4E2 100%)', '--dc-hill1: #D2E8C2; --dc-hill2: #C2DFAE; --dc-hill3: #B0D598;',
    ident('linear-gradient(90deg, #F48FB1, #2E7D32)', 'color: #14260F;', 'color: #2E7D32;', 'background: #2E7D32;'),
    'radial-gradient(3px 3px at 20% 30%, #F48FB1, transparent), radial-gradient(3px 3px at 60% 25%, #FFF59D, transparent), radial-gradient(3px 3px at 40% 50%, #F8BBD0, transparent), radial-gradient(90% 40% at 30% 110%, #C2DFAE 60%, transparent 61%), radial-gradient(90% 40% at 80% 115%, #B0D598 60%, transparent 61%), #EEF6F2')
css('heatwave', 'linear-gradient(180deg, #FFE9C7 0%, #FFF1DE 50%, #FFE4C2 100%)', '--dc-sun-x: 70%; --dc-sun-y: 20%; --dc-sun-s: 40vmin; --dc-sun-bg: radial-gradient(circle, #FFFFFF 0 22%, rgba(255,226,150,.9) 32%, rgba(255,183,3,.3) 55%, transparent 72%);',
    ident('linear-gradient(90deg, #FFB703, #C2410C)', 'color: #2B1300; letter-spacing: -0.02em;', 'color: #C2410C;', 'background: #C2410C;'),
    'radial-gradient(26% 36% at 70% 32%, #FFFFFF 20%, rgba(255,226,150,.9) 32%, rgba(255,183,3,.3) 55%, transparent 72%), repeating-linear-gradient(180deg, transparent 0 8px, rgba(255,255,255,.3) 8px 9px) 0 100% / 100% 35% no-repeat, #FFE9C7')
css('valentine', 'radial-gradient(90% 70% at 50% 110%, #3A0D24 0%, #1E0A15 50%, #160710 80%)', '',
    ident('linear-gradient(90deg, #FFB3C7, #FF4D8D)', 'font-family: \'Cormorant Garamond\', Georgia, serif; font-style: italic; font-weight: 700; font-size: 23px; color: #FF8FB3;', 'color: #FF7AAA;', 'background: #FF4D8D; box-shadow: 0 0 12px rgba(255,77,141,.6);', 'border-radius: 999px !important;'),
    'radial-gradient(circle at 30% 40%, #FF4D8D 0 4px, transparent 5px), radial-gradient(circle at 65% 30%, #FF8FB3 0 5px, transparent 6px), radial-gradient(circle at 50% 65%, #FFC2D4 0 3px, transparent 4px), radial-gradient(90% 70% at 50% 110%, #3A0D24, #160710 80%)')

# ---------------- Styles
css('synthwave', 'linear-gradient(180deg, #0B0118 0%, #1E0636 40%, #4A0B5C 62%, #12041F 62.2%)',
    '--dc-sun-x: 50%; --dc-sun-y: 50%; --dc-sun-s: 38vmin; --dc-sun-bg: linear-gradient(180deg, #FFE96B 0%, #FF9A3D 45%, #FF3DD8 100%); --dc-ridge: #12031F; --dc-hz: 62%;',
    ident('linear-gradient(90deg, #FF3DD8, #29E7FF)', 'background: linear-gradient(180deg, #FFE96B, #FF3DD8 70%); ' + GRAD_TEXT + ' font-style: italic;', 'color: #29E7FF; text-shadow: 0 0 14px rgba(41,231,255,.6);',
          'background: #FF3DD8; box-shadow: 0 0 14px #FF3DD8;'),
    'radial-gradient(22% 30% at 50% 52%, #FF9A3D 60%, transparent 61%), linear-gradient(180deg, #1E0636 0 55%, #12041F 55%), repeating-linear-gradient(90deg, rgba(255,61,216,.5) 0 1px, transparent 1px 16px)',
    '@T .dse-dc-sun { -webkit-mask-image: repeating-linear-gradient(180deg, #000 0 14px, transparent 14px 18px); mask-image: linear-gradient(180deg, #000 55%, transparent 55%), repeating-linear-gradient(180deg, #000 0 12px, transparent 12px 16px); -webkit-mask-composite: source-over; mask-composite: add; margin-top: -24vmin; }')
css('arcade', '#05050C', '',
    ident('repeating-linear-gradient(90deg, #39FF14 0 6px, transparent 6px 10px)', 'font-family: \'Silkscreen\', monospace; font-weight: 400; color: #39FF14; letter-spacing: .06em; text-shadow: 0 0 8px rgba(57,255,20,.6);',
          'font-family: \'Silkscreen\', monospace; color: #FFE600;', 'height: 3px; border-radius: 0; background: #39FF14;', 'border-radius: 0 !important; font-family: \'Silkscreen\', monospace !important; text-transform: uppercase;'),
    'radial-gradient(1.5px 1.5px at 20% 70%, #fff, transparent), radial-gradient(1.5px 1.5px at 70% 80%, #fff, transparent), linear-gradient(90deg, transparent 20%, #39FF14 20% 26%, transparent 26% 40%, #FF2E97 40% 46%, transparent 46% 60%, #00E5FF 60% 66%, transparent 66%) 0 22% / 100% 10px no-repeat, #05050C',
    '@T .lead-name { letter-spacing: .02em; font-size: clamp(22px, 6.4vw, 34px); line-height: 1.1; }\n@media (max-width: 520px) { @T .call-btn { font-size: 13px !important; white-space: nowrap; } }')
css('terminal', '#020A05', '',
    ident('linear-gradient(90deg, #33FF8C, transparent)', 'font-family: \'VT323\', monospace; font-weight: 400; font-size: 26px; color: #33FF8C; text-shadow: 0 0 8px rgba(51,255,140,.6);',
          'font-family: \'VT323\', monospace; color: #33FF8C; text-shadow: 0 0 12px rgba(51,255,140,.5);', 'height: 2px; border-radius: 0; background: #33FF8C;', 'border-radius: 2px !important; font-family: \'VT323\', monospace !important; font-size: 24px !important;'),
    'repeating-linear-gradient(90deg, transparent 0 12px, rgba(51,255,140,.25) 12px 14px, transparent 14px 26px), repeating-linear-gradient(180deg, rgba(0,0,0,.4) 0 2px, transparent 2px 4px), #020A05',
    '@T .lead-name { font-size: clamp(34px, 10vw, 52px); line-height: .95; }\n@T .shell::after { content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 2; background: repeating-linear-gradient(180deg, rgba(0,0,0,.14) 0 1px, transparent 1px 3px); }')
css('noir', 'radial-gradient(80% 70% at 70% 30%, #262626 0%, #121212 55%, #0B0B0B 100%)', '',
    ident('linear-gradient(90deg, #E8E8E8, #E8E8E8)', 'font-family: \'Newsreader\', Georgia, serif; font-style: italic; font-weight: 500; font-size: 22px; color: #F5F5F5;', 'font-family: \'Newsreader\', Georgia, serif; color: #F5F5F5;', 'height: 1px; background: #F5F5F5; box-shadow: none;', 'border-radius: 2px !important;'),
    'repeating-linear-gradient(172deg, transparent 0 9px, rgba(255,246,225,.22) 9px 15px), radial-gradient(70% 60% at 70% 30%, #2A2A2A, #0B0B0B)', '@T #mainArea .card:not(.done-panel) { filter: none; }\n@T .lead-phone { font-family: \'Newsreader\', Georgia, serif; font-style: italic; letter-spacing: 0; }')
css('luxe', '#070707', '',
    ident('linear-gradient(90deg, transparent, #8C6A25 15%, #F3D98E 50%, #8C6A25 85%, transparent)', 'font-family: \'Cormorant Garamond\', Georgia, serif; font-weight: 700; letter-spacing: .28em; font-size: 19px; background: linear-gradient(180deg, #FFF0C2, #D8B46A 55%, #9A7630); ' + GRAD_TEXT,
          'font-family: \'Cormorant Garamond\', Georgia, serif; font-weight: 700; background: linear-gradient(180deg, #FFF0C2, #D8B46A 60%, #9A7630); ' + GRAD_TEXT, 'height: 1px; background: #D8B46A; box-shadow: 0 0 8px rgba(216,180,106,.6);',
          'border-radius: 2px !important; text-transform: uppercase; letter-spacing: .18em; font-weight: 700 !important;'),
    'linear-gradient(130deg, transparent 30%, rgba(216,180,106,.7) 31%, transparent 32.5%), linear-gradient(60deg, transparent 55%, rgba(185,188,196,.25) 56%, transparent 57%), linear-gradient(160deg, transparent 62%, rgba(216,180,106,.5) 63%, transparent 64%), #0B0B0B',
    '@T .lead-name { font-size: clamp(30px, 8.8vw, 46px); letter-spacing: .01em; }\n@media (max-width: 520px) { @T .call-btn { letter-spacing: .08em; white-space: nowrap; } }')
css('paper', '#F5F1E8', '',
    ident('linear-gradient(90deg, #1B1A17, #1B1A17)', 'font-family: \'Libre Caslon Display\', Georgia, serif; font-weight: 400; font-size: 23px; letter-spacing: .02em; color: #1B1A17;', 'font-family: \'Libre Caslon Display\', Georgia, serif; color: #B3261E;', 'height: 1px; background: #1B1A17; box-shadow: none;', 'border-radius: 2px !important;'),
    'repeating-linear-gradient(180deg, transparent 0 15px, rgba(27,26,23,.08) 15px 16px), radial-gradient(14% 16% at 70% 60%, rgba(179,38,30,.25), transparent 70%), #F5F1E8',
    '@T #mainArea .card:not(.done-panel) { box-shadow: 0 1px 0 rgba(27,26,23,.08), 0 18px 30px -24px rgba(27,26,23,.35) !important; }\n@T .lead-name { font-size: clamp(32px, 9.4vw, 48px); line-height: 1; }')
css('pop', '#FFF4D6', '--dc-ray: rgba(255,200,0,.18); --dc-dot: rgba(216,31,39,.20);',
    ident('linear-gradient(90deg, #D81F27, #1E5EFF)', 'font-family: \'Anton\', Impact, sans-serif; font-weight: 400; text-transform: uppercase; font-size: 24px; color: #121212; -webkit-text-stroke: 0; text-shadow: 2px 2px 0 #FFDE2E;',
          'font-family: \'Anton\', Impact, sans-serif; color: #D81F27; text-shadow: 2px 2px 0 #121212;', 'height: 4px; border-radius: 0; background: #121212; box-shadow: none;', 'border-radius: 6px !important; border: 3px solid #121212 !important; box-shadow: 4px 4px 0 #121212 !important; text-transform: uppercase;'),
    'repeating-conic-gradient(from 0deg at 50% 60%, rgba(255,200,0,.35) 0 10deg, transparent 10deg 20deg), radial-gradient(circle, rgba(216,31,39,.35) 0 2px, transparent 2.5px) 0 0 / 9px 9px, #FFF4D6',
    '@T #mainArea .card:not(.done-panel) { box-shadow: 0 0 0 3px #121212, 6px 6px 0 #121212 !important; }\n@T .lead-name { font-size: clamp(34px, 10.4vw, 54px); line-height: .95; }')
css('vapor', 'linear-gradient(180deg, #F3E9FF 0%, #FBE3F3 55%, #E2F4FF 100%)',
    '--dc-sun-x: 50%; --dc-sun-y: 52%; --dc-sun-s: 32vmin; --dc-sun-bg: linear-gradient(180deg, #FFB6E6, #FF71CE 60%, #B967FF); --dc-gridline: rgba(185,103,255,.4);',
    ident('linear-gradient(90deg, #FF71CE, #01B8E8, #B967FF)', 'background: linear-gradient(90deg, #7B2FF7, #FF4FB8); ' + GRAD_TEXT, 'color: #7B2FF7;', 'background: linear-gradient(90deg, #FF71CE, #01B8E8);'),
    'radial-gradient(20% 26% at 50% 50%, #FF71CE 60%, transparent 61%), linear-gradient(90deg, rgba(185,103,255,.4) 1px, transparent 1px) 0 100% / 14px 40% repeat-x, linear-gradient(180deg, #F3E9FF, #E2F4FF)',
    '@T .dse-dc-sun { -webkit-mask-image: repeating-linear-gradient(180deg, #000 0 16px, transparent 16px 20px); mask-image: repeating-linear-gradient(180deg, #000 0 16px, transparent 16px 20px); opacity: .7; }\n@T .dse-dc-grid { opacity: .6; }')
# a dusk veil over the lower screen for scenes with bright ground (fields, sand, hills), so lists and the Floor TV read cleanly
VEIL = {'pitch': '7,18,11', 'hardwood': '18,12,7', 'gridiron': '10,15,10', 'pitlane': '12,12,14', 'clay': '246,234,223', 'fairway': '238,245,234', 'dune': '243,231,211', 'bloom': '241,247,236'}
for id, rgb in VEIL.items():
    path = os.path.join(OUT, id + '.css'); c = open(path).read()
    c += '@T #dsEnv::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, transparent 30%%, rgba(%s,.55) 62%%, rgba(%s,.5) 100%%); }\n' % (rgb, rgb)
    open(path, 'w').write(c)
print('ok')
