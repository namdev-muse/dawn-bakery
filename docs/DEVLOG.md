# The Dawn Bakery — devlog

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
