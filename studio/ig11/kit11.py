# VPEX social, Metricool batch (Mon Dec 7 - Wed Dec 16, 2026): 11 feed posts and 11 stories added around the founding-offer
# posts already queued in Metricool, staying inside the daily ceilings (2 feed posts, 3 stories, New York time).
# Leans on what the learn runs showed: save-able reference carousels and brush-offs ("Send this") at 19:00, remote floors,
# price math with the $29 founding price (first 25 offices). Real VPEX screens from demo offices only (fictional leads, 555 numbers).
import os, importlib.util
D = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("kit10", D + "/../ig10/kit10.py"); k10 = importlib.util.module_from_spec(spec); spec.loader.exec_module(k10)
for n in ("NIGHT", "GOLD", "GOLDINK", "PAPER", "INK", "SLATE", "MIST", "ARCH", "BIGS", "UNB", "RED", "RED_D", "RULE_L", "RULE_D",
          "at", "board", "headline", "para", "wordmark", "foot_dark", "foot_light", "zoom", "stack", "big", "small", "story_foot",
          "kicker", "demo_tag", "checks", "numbered", "table", "LEGAL"):
    globals()[n] = getattr(k10, n)
LEGAL = "Based on published state rules as of November 2026. Not legal advice."
B = []
def post(stem, title, bg, inner): B.append((stem, title, 1080, 1350, board(1080, 1350, bg, inner)))
def story(stem, title, bg, inner): B.append((stem, title, 1080, 1920, board(1080, 1920, bg, inner)))
C = {
 "re_number": ("rb_re_number", 8, 611, 374, 145), "auto_price": ("rb_auto_price", 8, 479, 374, 171), "ins_kids": ("rb_ins_kids", 8, 636, 374, 120),
 "mca_partner": ("rb_mca_partner", 8, 636, 374, 120), "sol_notint": ("rb_sol_notint", 8, 636, 374, 120), "mca_list": ("rb_mca_list", 8, 360, 374, 400),
 "mca_info": ("rb_mca_info", 8, 532, 374, 171), "roi_mca": ("roi_mca", 8, 515, 374, 290),
 "trk_live": ("track_live", 8, 385, 374, 400), "trk_needs": ("track_needs", 8, 330, 374, 440), "cal": ("cal_month", 16, 160, 358, 440),
 "fu_xmas": ("fu_xmas", 8, 330, 374, 510), "xmas_pill": ("xmas_thu", 8, 190, 374, 62), "cb_later": ("cb_sheet", 8, 100, 374, 300),
 "sun_pa": ("sun_pa", 16, 460, 358, 215),
}
def crop(key, y, s, x=None, dark=False): n, sx, sy, sw, sh = C[key]; return zoom(n, sx, sy, sw, sh, x, y, s, dark)
def eyebrow(text, dark=True): return at(88, 84, para(text, 36, GOLD if dark else GOLDINK, "font-weight: 800; letter-spacing: .04em"))

# ===== F1 Mon 12/7 11:00 image: Two reps. One lead. =====
post("W11-TwoReps", "Post: Two reps. One lead.", NIGHT,
    eyebrow("Shared list") +
    at(84, 150, headline("Two reps. One lead. Same minute.", 120, PAPER), w=920) +
    at(88, 640, para("The lead hears two pitches. Your floor looks like it doesn’t talk to itself.", 46, MIST), w=880) +
    at(88, 880, checks(["One shared list for the whole floor", "No two reps dial the same lead"], True, 46)) +
    at(88, 1160, para("Send this to your manager.", 34, PAPER, "font-weight: 700")) + foot_dark(1262))

# ===== F2 Mon 12/7 19:00 carousel: the last 3 weeks of 2026 =====
post("W11-Dec-1", "Last 3 weeks of 2026 (cover)", NIGHT,
    eyebrow("December 2026 · floor checklist") +
    at(84, 150, headline("3 weeks left in 2026. Don’t lose a lead to the holidays.", 104, PAPER), w=920) +
    at(88, 690, numbered(["Know the two no-call Fridays", "Put “after the holidays” on a date", "Keep follow-ups off Christmas"], True, 46)) +
    foot_dark(1262, "Swipe"))
post("W11-Dec-2", "December: two no-call Fridays", PAPER,
    kicker("1 · Fri Dec 25 and Fri Jan 1") + at(84, 130, headline("Four states: no sales calls on those holidays.", 84, INK), w=910) +
    at(88, 470, para("Alabama, Louisiana, Pennsylvania and Rhode Island.", 44, INK, "font-weight: 800"), w=900) +
    crop("xmas_pill", 640, 2.4) +
    at(88, 860, para("VPEX warns your reps the Thursday before, and holds those leads on the day.", 40, SLATE), w=900) +
    demo_tag(1120) + small(LEGAL, 1170, False) + foot_light(1262, "Swipe"))
post("W11-Dec-3", "December: call me after the holidays", PAPER,
    kicker("2 · “Call me after the holidays.”") + at(84, 130, headline("Give it a date, not a sticky note.", 88, INK), w=910) +
    crop("cb_later", 400, 1.95) +
    at(88, 1010, para("One tap: In 30, 60 or 90 days, on the right rep’s Tasks.", 38, SLATE), w=900) + demo_tag(1130) + foot_light(1262, "Swipe"))
post("W11-Dec-4", "December: follow-ups skip Christmas", PAPER,
    kicker("3 · Follow-ups skip Christmas") + at(84, 130, headline("Nobody calls a lead on Christmas morning.", 76, INK), w=910) +
    crop("fu_xmas", 410, 1.45) + demo_tag(1180) + foot_light(1262, "Swipe"))
post("W11-Dec-5", "December (end)", NIGHT,
    stack(88, 110, 900, [headline("Finish 2026 with every lead on a date.", 110, PAPER), para("Keep this for your December huddles.", 44, MIST)], 34) +
    at(88, 760, big("SAVE THIS", 128, GOLD, UNB)) + small(LEGAL, 1170, True) + foot_dark(1262))

# ===== F3 Tue 12/8 19:00 carousel: 5 brush-offs, 5 floors =====
post("W11-Brush-1", "5 brush-offs, 5 floors (cover)", NIGHT,
    eyebrow("Brush-offs · every floor") +
    at(84, 150, headline("5 brush-offs. 5 floors. The answer, mid-call.", 110, PAPER), w=920) +
    at(88, 700, checks(["Real estate", "Auto sales", "Solar", "Insurance", "Business funding"], True, 42, "→")) + foot_dark(1262, "Swipe"))
def brush(n, floor, q, key, y, s, note):
    post("W11-Brush-%d" % n, "Brush-off: " + floor, PAPER,
        kicker(floor) + at(84, 130, headline(q, 92, INK), w=910) + crop(key, y, s) +
        at(88, y + round(C[key][4] * s) + 60, para(note, 40, INK, "font-weight: 700"), w=900) + demo_tag(1150) + foot_light(1262, "Swipe"))
brush(2, "Real estate", "“How did you get my number?”", "re_number", 470, 2.3, "Say where the lead came from, plainly, then ask one question.")
brush(3, "Auto sales", "“Just send me your best price.”", "auto_price", 470, 2.3, "Price is a conversation. Invite them in for it.")
brush(4, "Solar", "“Not interested.”", "sol_notint", 430, 2.3, "One question splits a hard no from a timing no.")
brush(5, "Insurance", "“I’ll ask my kids first.”", "ins_kids", 470, 2.3, "Get the kids on the next call.")
brush(6, "Business funding", "“I need to talk to my partner.”", "mca_partner", 470, 2.3, "Get both owners on a quick call.")
post("W11-Brush-7", "Brush-offs (end)", NIGHT,
    stack(88, 110, 900, [headline("Every rep, the same answer, one tap away.", 104, PAPER), para("Admins edit the answers; every rep’s app updates.", 44, MIST)], 34) +
    at(88, 800, big("SEND THIS", 112, PAPER, UNB)) + at(88, 930, big("TO YOUR FLOOR", 72, GOLD, UNB)) + foot_dark(1262))

# ===== F4 Wed 12/9 19:00 image: floor math, small offices =====
post("W11-Math", "Post: Floor math, small offices", PAPER,
    eyebrow("Floor math · founding price", False) +
    at(84, 150, headline("A 5-rep office. A full power dialer.", 92, INK), w=910) +
    at(70, 400, big("$145", 230, GOLDINK)) + at(88, 640, para("a month for 5 reps at $29 a rep. All in.", 46, INK, "font-weight: 800"), w=900) +
    at(88, 760, table([("5 reps", "$145 a month", ""), ("10 reps", "$290 a month", ""), ("25 reps", "$725 a month", "")], False, 42, 190)) +
    at(88, 1030, para("No lines or minutes to buy on top. Founding price for the first 25 offices, then $49 a rep.", 34, SLATE, "font-weight: 600"), w=900) +
    at(88, 1160, para("DM FOUNDING to claim a spot.", 34, INK, "font-weight: 700")) + foot_light(1262))

# ===== F5 Thu 12/10 19:00 carousel: built for business funding =====
post("W11-MCA-1", "Built for business funding (cover)", NIGHT,
    eyebrow("Built for your floor · Business funding") +
    at(84, 150, headline("A power dialer for business funding floors.", 104, PAPER), w=920) +
    at(88, 700, checks(["Answers to the MCA brush-offs", "“Send me some info,” handled", "Which lead lists produce merchants"], True, 44)) + foot_dark(1262, "Swipe"))
post("W11-MCA-2", "MCA: the brush-offs", PAPER,
    kicker("1 · The brush-offs, one tap") + at(84, 130, headline("Every MCA brush-off, answered.", 88, INK), w=910) +
    crop("mca_list", 370, 1.6) + demo_tag(1100) + at(88, 1140, para("Business funding demo office. Admins edit the answers.", 30, SLATE), w=900) + foot_light(1262, "Swipe"))
post("W11-MCA-3", "MCA: send me info", PAPER,
    kicker("2 · “Just send me some info.”") + at(84, 130, headline("Send it. And book the next call.", 88, INK), w=910) +
    crop("mca_info", 450, 2.3) + demo_tag(1130) + foot_light(1262, "Swipe"))
post("W11-MCA-4", "MCA: the numbers", PAPER,
    kicker("3 · List ROI") + at(84, 130, headline("Which lead lists actually fund.", 92, INK), w=910) +
    crop("roi_mca", 420, 2.3) + demo_tag(1130) + foot_light(1262, "Swipe"))
post("W11-MCA-5", "Built for business funding (end)", NIGHT,
    stack(88, 110, 900, [headline("Open the business funding demo office.", 104, PAPER), para("No sign-up. Sample merchants, real VPEX.", 44, MIST)], 34) +
    at(88, 740, big("SEND THIS", 112, PAPER, UNB)) + at(88, 870, big("TO YOUR FLOOR MANAGER", 52, GOLD, UNB)) + foot_dark(1262))

# ===== F6 Fri 12/11 19:00 image: Friday 4:55 PM =====
post("W11-Friday", "Post: Friday, 4:55 PM. Who's still dialing?", NIGHT,
    eyebrow("Manager’s view") +
    at(84, 150, headline("Friday, 4:55 PM. Who’s still dialing?", 86, PAPER), w=920) +
    crop("trk_live", 440, 1.5, dark=True) +
    at(88, 1080, para("Dialing, idle or offline, live, from your phone.", 36, MIST), w=900) + small("Demo office, sample reps.", 1150, True) + foot_dark(1262))

# ===== F7 Sat 12/12 11:00 image: myth, remote reps =====
post("W11-Myth", "Post: Myth: you can't coach reps you can't see.", PAPER,
    at(88, 84, para("Myth", 40, RED, "font-weight: 800; letter-spacing: .06em")) +
    at(84, 150, headline("“You can’t coach reps you can’t see.”", 80, INK), w=910) +
    crop("trk_needs", 440, 1.35) +
    at(88, 1110, para("Idle too long, late follow-ups: the reps who need you, sorted to the top.", 34, SLATE), w=900) +
    demo_tag(1200) + foot_light(1262))

# ===== F8 Sun 12/13 19:00 image: Sunday rules =====
post("W11-Sunday", "Post: It's Sunday. Six states say no sales calls.", NIGHT,
    eyebrow("Calling hours · Sundays") +
    at(84, 150, headline("It’s Sunday. Six states say no sales calls today.", 96, PAPER), w=920) +
    at(88, 560, table([("AL", "No Sundays", ""), ("LA", "No Sundays", ""), ("MS", "No Sundays", ""), ("PA", "No Sundays", ""), ("RI", "No Sundays", ""), ("SD", "No Sundays", ""), ("TX", "Noon–9 PM", "on Sundays")], True, 40, 120)) +
    at(88, 1080, para("VPEX checks the lead’s state before every dial.", 34, PAPER, "font-weight: 700"), w=900) +
    small(LEGAL, 1180, True) + foot_dark(1262))

# ===== F9 Mon 12/14 19:00 image: December on one screen =====
post("W11-Calendar", "Post: The rest of December, on one screen.", PAPER,
    eyebrow("Calendar tab", False) +
    at(84, 150, headline("The rest of December, on one screen.", 80, INK), w=910) +
    crop("cal", 420, 1.55) +
    at(88, 1130, para("Follow-ups and appointments per day. Tap a day for its agenda.", 32, SLATE), w=900) + demo_tag(1190) + foot_light(1262))

# ===== F10 Tue 12/15 19:00 carousel: 5 questions before you pick a dialer =====
post("W11-Qs-1", "5 questions before you pick a dialer (cover)", NIGHT,
    eyebrow("Picking a dialer for 2027?") +
    at(84, 150, headline("Ask these 5 first.", 130, PAPER), w=920) +
    at(88, 420, numbered(["Do my reps need new phone lines?", "Can two reps call the same lead?", "Does it know each lead’s calling hours?", "What does my floor cost a month, all in?", "Can I try it on my floor without a card?"], True, 40)) +
    foot_dark(1262, "Swipe"))
post("W11-Qs-2", "How VPEX answers", PAPER,
    kicker("How VPEX answers") + at(84, 130, headline("Five straight answers.", 100, INK), w=910) +
    at(88, 330, numbered(["No. Reps call from their own phones.", "No. One shared list for the floor.", "Yes. It asks before an out-of-hours dial.", "$29 a rep at the founding price. No minutes.", "Yes. 7 days free, no card."], False, 40)) +
    foot_light(1262, "Swipe"))
post("W11-Qs-3", "5 questions (end)", NIGHT,
    stack(88, 110, 900, [headline("Ask every dialer the same 5.", 112, PAPER), para("Founding price for the first 25 offices. DM FOUNDING.", 44, MIST)], 34) +
    at(88, 760, big("SAVE THIS", 128, GOLD, UNB)) + foot_dark(1262))

# ===== F11 Wed 12/16 19:00 image: founding offer =====
post("W11-Founding", "Post: Founding spots, first 25 offices.", NIGHT,
    eyebrow("Founding offices") +
    at(84, 150, headline("First 25 offices.", 120, PAPER), w=920) +
    at(70, 470, big("$29", 260, GOLD)) +
    at(420, 560, para('<s style="text-decoration-thickness: 5px">$49</s> a rep a month', 54, MIST, "font-weight: 800"), w=600) +
    at(88, 790, checks(["7 days free, no card", "Reps dial from their own phones", "No lines, minutes or contracts"], True, 44)) +
    at(88, 1160, para("DM FOUNDING to claim a spot.", 36, PAPER, "font-weight: 700")) + foot_dark(1262))

# ===== original stories =====
story("W11-Story-Call10", "Story: Call me at 10.", NIGHT,
    stack(84, 300, 900, [headline("“Call me at 10.”", 150, PAPER), para("VPEX brings the lead back at 10, one tap to call. In their time zone.", 52, MIST)], 44) +
    at(88, 1300, para("DM FOUNDING · $29 a rep, first 25 offices", 40, GOLD, "font-weight: 800"), w=900) + story_foot(True))
story("W11-Story-FridayRule", "Story: Friday rule", PAPER,
    stack(84, 300, 900, [para("Friday rule", 44, GOLDINK, "font-weight: 800; letter-spacing: .04em"), headline("No lead goes into the weekend without a next step.", 120, INK)], 36) +
    at(88, 1300, para("Send this to your floor.", 44, INK, "font-weight: 700"), w=900) + story_foot(False))

if __name__ == "__main__":
    for b in B: print(b[0], b[1])
    print(len(B), "boards")
