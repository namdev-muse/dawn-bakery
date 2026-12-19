# The Dawn Bakery

A 2D stack-flipping bakery puzzle. The morning orders come in as
tickets and the loaves come off the peel in the wrong order: slide
the peel under any loaf, flip everything above it, and match the
ticket — bottom to top — before the dawn bell.

**Play:** https://namdev-muse.github.io/dawn-bakery/

![Chalkboard menu over the pre-dawn bakery](docs/screenshots/menu-1280x720.png)
![Flipping the stack to match Widow Hart's ticket](docs/screenshots/gameplay-1280x720.png)
![The Festival Bell, order 12, oven schedule on the ticket](docs/screenshots/order12-1280x720.png)

## How to play

- **Click a loaf** (or press its number, or ↑↓ + Space) to slide
  the peel under it and flip it and everything above it, reversing
  their order. The dashed line previews where the peel would cut —
  never what the flip would do.
- Match the **order ticket** bottom to top within the flip budget.
  Loaves already in their ticket place tick themselves off.
- Flipping only the top loaf changes nothing, and the baker says
  so — denials are named and cost nothing. **U** undoes one flip,
  **Backspace** restarts the order free, **P** pauses, **M** mutes.
- Fewest flips earns rank **S** at par; spare budget flips bank as
  **coins** in the jar (once per order).
- From order 4, **proofing** binds: the board loaf proofs with
  every flip (pips on the crust), and a fourth proof cracks it
  and restarts the order — big flips spread the proof, parking a
  loaf under the whole order concentrates it. Spend banked coins
  on the ticket: a **sesame glaze** (🪙3, then click a loaf)
  keeps one loaf from ever cracking, a **second peel** (🪙4)
  makes one flip proof nothing; both survive restarts of that
  order. On marked orders the **oven schedule** opens the door
  on a telegraphed flip (orders 7, 9 and 12) and the heat proofs
  the top loaf — mind which loaf is up there when it fires.

## Orders (v1.0.0) — three mornings, systems bound

1. **First Light** — Widow Hart, six loaves (par 5).
2. **The Miller's Order** — Old Tomas, seven loaves (par 7).
3. **Seven for the Ferry** — Ferryman Jo, seven loaves (par 5).
4. **Twins at the Counter** — the Alvarez Twins, six loaves with
   wheat and seeded twins (par 4); proofing starts here. Twin loaves are interchangeable:
   either one fills its ticket line, so tell them apart by position
   (the ticket numbers every line from the bottom), not by crust.
5. **The Chapel Breakfast** — Sister Anselm, rye twins to park
   together at the bottom (par 6 under proofing).
6. **A Poppy Crown** — Mrs. Bellweather, brioche twins below and
   poppy twins above (par 6; a glaze or second peel cuts it to 5).

*Market Morning* — the awning goes up, crates of marigolds by the
bench, and a new loaf joins the ticket: marigold, orange with petal
scoring.

7. **The Market Stall** — Priya the Stallholder (par 7; the oven
   door opens on flip 4).
8. **Marigolds for the Square** — Marta the Flower Seller;
   marigold and wheat alternate up the stack (par 8).
9. **A Quiet Stall** — the Basket Weaver, six loaves and a slow
   hour (par 4; oven door on flip 3).

*Festival Dawn* — bunting over the bakery, paper lanterns by the
oven, and the pale mauve anise loaf with its star score.

10. **Festival Eve** — the Lantern Maker (par 7).
11. **The Bunting Order** — the Dance Troupe; brioche and anise
    alternate like flags (par 8).
12. **The Festival Bell** — Mayor Corin; every loaf in the bakery
    on one ticket, oven door on flips 4 and 9 (par 9).

Pars are the fewest flips that serve *without cracking*, certified
by an exact bounded BFS solver in the test suite, never by formula.
The proof-blind solver line cracks on every late order — the
systems are load-bearing, and purchases measurably cut par. Random-flip (0/500 seeded), always-bottom and
always-second bots fail every order.

## Tech

- Vanilla Canvas 2D, no build step, static files on GitHub Pages.
  Desktop-first; portrait never clips.
- `physics.js` is a pure deterministic sim (no DOM, no canvas, no
  `Math.random`): flip rules, named free denials, the exact
  solver, and the three depth systems (proofing, glaze economy,
  oven schedule) defined and unit-tested, sealed in the UI until
  they bind.
- `game.js` is the scene: a pre-dawn bakery (dawn window that
  lightens as orders are served, brick oven with firelight,
  shelves, flour sacks, coin jar), authored loaves with scored
  crusts and chalk initials, peel-line preview, flip arcs with
  flour-dust bursts, steam, and a pinned-ticket / chalkboard /
  wax-seal UI kit custom-authored for this game. Web Audio synth:
  peel whoosh, board thump, serving bell.
- Accessibility: reduce-shake and reduce-flashing toggles, volume,
  mute. Progress, ranks and settings persist in `localStorage`.

## Develop

```sh
npm run serve          # http://localhost:8981
node tests/smoke.js    # sim rules, denials, solver pars, depth seeds
node tests/bot.js      # random / one-strategy bots must fail
node tests/render-check.js  # headless playthrough + size sweep
node tests/tail-check.js    # version strings, files, README
```

Playtest deep links (not in the player UI): `?level=N&unlock=1`.

## License

MIT — see [LICENSE](LICENSE).
