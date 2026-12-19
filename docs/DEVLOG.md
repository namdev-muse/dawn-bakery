# The Dawn Bakery — devlog

## v1.0.0 — Release (M6)

The dawn bell rings on the full order book: twelve orders across
three mornings, proofing, the glaze economy and the oven schedule
bound into the flip, and the dressed pre-dawn bakery from v0.5.0
unchanged. Release-only bump — no gameplay, feel or UI changes
from the playtested v0.5.0 build. Final gate: visual scorecard
2.7 average, no category below 2, and a final live playthrough
of the Festival Bell served at par before the v1.0.0 tag.

## v0.5.0 — The bakery dressed (M5, PEAK presentation)

The pre-dawn bakery gets its authored surfaces: plaster-and-
wainscot wall, a chalkboard menu chalked per district with
hanging utensils under it, a brick oven with offset courses,
arch stones, soot, ember bed and logs under a mantel of pots,
sage curtains and a herb pot at the dawn window (birds and
chimney smoke once the sky lightens), labelled shelf jars,
tied flour sacks with a wheat emblem, wood grain and front
panels on the counter. Served orders pin their ticket along
the counter front with its wax-seal rank; the peel preview
names its cut ("flip 4 loaves"); budget pips ring the par;
coins arc into the jar on a serve and the wax seal stamps in.
Portrait gets a real layout instead of a stretched one: string
lights, the chalkboard and shelf rehung, floorboards, a
braided rug and the bakery cat asleep below the counter.
No sim changes — pars, proofing, glaze and oven schedule are
exactly as v0.4.0 certified them.

## v0.4.0 — The systems bind (M4, depth)

Proofing, the glaze economy and the oven schedule stop being
sealed chips and start deciding orders. From order 4 the board
loaf proofs with every flip — pips on the crust, fissures at the
limit, a fourth proof cracks the loaf and restarts the order
free. Coins spend on the ticket: a sesame glaze (🪙3, click the
loaf) that never cracks, a second peel (🪙4) that spares one
flip its proof, both persistent across restarts of that order.
The oven door opens on telegraphed flips (order 7 flip 4, order
9 flip 3, order 12 flips 4 and 9) — the door cracks open the
flip before, then heat proofs the top loaf. Pars re-certified
as fewest flips serving *without cracking* (bounded BFS):
village 5/7/5/4/6/6, market 7/8/4, festival 7/8/9. The
proof-blind solver line cracks on orders 5–8 and 10–12;
purchases cut par back (order 7 glaze 7→5, order 12 either
purchase 9→8). Orders 6 and 10 were restacked so the bound par
and the 0/500 random-bot gate both hold. Random, always-bottom
and always-second bots still fail all twelve.

## v0.3.0 — Three mornings (M3, twelve orders)

The order book grows to twelve across three mornings. Village Dawn
(orders 1–6) is joined by Market Morning (7–9) and Festival Dawn
(10–12), each shifting the scene: a striped stall awning and
crates of marigolds for market, bunting garlands and paper
lanterns for the festival, and the window lightening district by
district. Two new loaves join the ticket — marigold (orange, petal
scoring) for market, anise (pale mauve, star score) for the
festival — and the menu chalkboard now heads each morning's
tickets, all twelve cards fitting the board at 1280×720. Pars
sawtooth 5/7/4 then climb 6/7/8 to the Festival Bell; every par is
solver-certified and the random-flip bot still serves 0/500 on all
twelve orders.

## v0.2.0 — Twins at the counter (M2, six orders)

Orders 4–6 bring duplicate loaf types: wheat and seeded twins for
the Alvarez Twins (par 4, the teaching order), rye twins to park
together for Sister Anselm (par 6, the spike), and Mrs.
Bellweather's Poppy Crown — brioche twins below, poppy twins
above (par 5, the rest). Twins are interchangeable, so the ticket
now numbers every line from the bottom: position, not crust, tells
identical loaves apart, and each line ticks off on its own. All six
pars are solver-certified and the random-flip bot still serves
0/500 on every order — that gate is why the twin orders stay six
loaves deep (a five-loaf twin stack was searched exhaustively and
luck serves it a few times in five hundred). M1 defects fixed:
Pause and Sound are labelled in words instead of font-dependent
glyphs, the empty coin jar got a cork lid, glass highlight and a
paper "coins" label, and the wax seal gained its stamped rings and
wax drips.

## v0.1.0 — First light (M1 core)

Three orders before dawn. The tickets are pinned, the oven is lit,
and every stack comes off the peel in the wrong order: click a
loaf to flip it and everything above it until the stack matches
the ticket, bottom to top. Pars are certified by an exact BFS
solver (5 / 7 / 5 flips); random-flip (0/500 seeded),
always-bottom and always-second bots fail every order — the
stacks are six and seven loaves deep precisely so luck cannot
serve breakfast. The three depth systems — proofing, the glaze
economy, the oven schedule — are defined and unit-tested in the
sim, sealed on the ticket until later orders bind them. Pre-dawn
bakery in plum, oven amber and flour cream: chalkboard menu over
the live bench, pinned paper tickets, wax-seal rank stamps, a
coin jar that fills and a window that lightens toward dawn.
