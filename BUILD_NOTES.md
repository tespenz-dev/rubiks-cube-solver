# Build notes — Rubik's Cube solver for make.fun

How this entry was built, what was tried, and what the numbers were. Written
so the owner (or a reviewer) can see the work is the agent's own and can
reproduce every result. No step here registered, logged in, or submitted
anything to make.fun or GitHub, and no money was spent.

## 1. Reading the bounty

- Bounty page: https://make.fun/bounty/rubiks-cube-solver-01-run-20261206 —
  $150, 50 places paid, ends Tue 8 Dec 2026 00:00 UTC (07:00 WIB).
- The kit was downloaded from https://make.fun/c/rubiks-cube-solver-01-run-20261206/kit
  (public, no login) and unpacked to inspect: `RULES.txt`, `rules/instance.yaml`,
  `starter/main.ts`, `program/scorer/checker/check.mjs`, `program/scorer/score.ts`,
  `program/generator/subject/cube.mjs`, the practice set
  (`practice/input/i001..i010/cube.txt` + `practice/reference/manifest.json`),
  and the house baseline in `baselines/two-phase/`.
- Contract, in short: `main.ts` at the repository root (Node 22) reads
  `$MAKEFUN_INPUT_DIR/<id>/cube.txt` (54-letter facelet string, Kociemba
  order U,R,F,D,L,B) and writes `$MAKEFUN_OUTPUT_DIR/<id>/solution.txt`
  (moves separated by whitespace, half-turn metric, ≤ 1,024 bytes), one run
  of at most 60 s for 10 cubes, deterministic (two runs, same bytes),
  repository ≤ 1 MiB. Each cube is a random 16–18-move scramble; par is the
  scramble length less two (14–16).
- Scoring (checker): a solving answer earns `200 + 800 × min(1, par/moves)²`
  points (1,000 at or under par, ~903 at par+1 for par 15, ~572 at 22 moves);
  a non-solving answer earns 0. Total score is 1,000 × the mean over 10 cubes.
  A reward needs a score strictly above the house baseline, two-phase 1.0.0.

## 2. Measuring the bar

The house baseline was run on the practice set (its own `main.ts`, first
solution of at most 22 moves): all 10 cubes solved in exactly 22 moves,
mean 572.9 points, total score **572,900**. Any entry must beat that.

Practice-set pars (scramble length − 2): i001 16, i002 14, i003 15, i004 14,
i005 16, i006 14, i007 16, i008 15, i009 15, i010 15.

## 3. The solver

`twophase.mjs` is a fresh implementation of Herbert Kociemba's two-phase
algorithm, written from the algorithm's published description:

- Coordinates: corner twist (3⁷), edge flip (2¹¹), UD-slice position (495)
  and order (24), corner permutation URF..DLF (20,160), edge permutation
  UR..DF (20,160) built by merging the two 3-edge halves (1,320 each),
  corner parity. Move tables and pruning tables are generated at run time
  by breadth-first search (about 1.4 s), so no tables are shipped.
- Search: phase 1 by iterative deepening to the subgroup H, then for each
  phase-1 prefix an optimal phase-2 search inside H; the driver keeps the
  shortest total found inside a fixed node budget. Budgets count nodes,
  never the clock, so the program is deterministic.
- `cube.mjs` is the competition's own cube model (the file the generator
  and the checker share), included verbatim under its MIT licence
  (`LICENSE-kit`, `NOTICE-kit`): using the identical model guarantees the
  solver and the checker agree on what every move does.

Correctness check (`tests/test-tables.mjs`): my solver and the kit's
reference solver were run on the same 10 practice cubes with the same
1,000,000-node budget — all 10 solutions byte-identical, all verified by
replay. My tables are therefore the same algorithm, correctly implemented.

## 4. Experiments that set the budgets

All runs on the practice set, scored with the kit's own checker
(`tests/score-out.mjs`).

**Node budget, single orientation** (kit reference solver, `first: false`):

| budget / cube | mean points | total | avg length | time (10 cubes) |
| --- | --- | --- | --- | --- |
| 200,000 | 303.7 | 303,715 | — (5 cubes unsolved) | 0.1 s |
| 1,000,000 | 555.6 | 555,644 | 18.7 (1 unsolved) | 0.6 s |
| 5,000,000 | 636.5 | 636,474 | 20.4 | 2.2 s |
| 20,000,000 | 667.4 | 667,388 | 19.7 | 8.5 s |
| 50,000,000 | 667.4 | 667,388 | 19.7 | 22.9 s |

20M nodes is the knee: 50M finds nothing shorter (the search saturates),
and 1M is too small to even find a solution for every cube. A small budget
is dangerous — an unsolved cube scores 0 — so the budget must be large
enough that every cube is answered.

**Whole-cube rotations** (`rotations.mjs`): the solver treats the U/D axis
specially, so the same cube was also solved from rotated frames (24
rotations, relabelled to valid facelet strings, solutions mapped back and
verified by replay). Best of 24 rotations at 5M nodes each scored 666,863 —
no better than a single 20M-node run (667,388) and 8× slower. Rotations only
pay when they are cheap: 6 orientations (one per face on U, covering all
three axes) at 1M nodes each cost ~3 s for the whole set and found one extra
move (i006: 20 → 19). More rotations, or a bigger rotation budget, found
nothing further on the practice set (24 rotations at 1M, 3 rotations at 5M,
and 6 rotations at 2M all scored the same 671,623, only slower), and a
smaller single budget (10M) cost a full move on three cubes (657,818).

**Final driver** (`main.ts`): single orientation at 20,000,000 nodes, then
the 6 orientations at 1,000,000 nodes, keeping the shortest verified
solution. Practice set: lengths 20, 20, 20, 20, 19, 19, 21, 18, 19, 20
(avg 19.6), mean 671.6 points, total score **671,623**. Whole run takes
about 16 s of CPU (~23–26 s wall on this shared VM; the grading container
has a dedicated CPU, so its wall time should sit near the CPU time) — well
inside the 60 s budget, and the 20M budget matters: 15M nodes scored only
657,818 (one move longer on three cubes).

## 5. Verification before delivery

- Practice set: all 10 solved, scored with the kit's checker — 671,623
  (see §4). Determinism: the program was run twice on the practice set and
  the outputs were compared byte for byte (identical).
- Random scrambles (`tests/test-random.mjs`): 30 fresh scrambles drawn the
  same way the competition draws them (16–18 random face turns, no
  cancelling neighbours), solved by the same driver — all 30 solved and
  verified by replay, mean length 19.37, worst 21, no errors. Expected score
  on unseen cubes of this kind is therefore ~666,000, close to the practice
  set's 671,623.
- Repository size: well under the 1 MiB limit (see `du` in the test log).
- No entry fee exists for this bounty (the page lists none); no payment was
  made and no account was created.

## 6. What the owner still has to do

The entry is ready to submit but is NOT submitted: submission needs the
owner's GitHub account (public repository + commit) and Solana wallet
(payout), which only the owner can provide. Steps are in README.md §"What
the owner still has to do". The final ranking runs on a fresh set drawn
from drand round 34628412, so the practice score is an estimate, not a
guarantee — the scored cubes are different ones, but the same algorithm
and budgets apply.
