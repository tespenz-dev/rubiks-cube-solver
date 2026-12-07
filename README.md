[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![make.fun rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/tespenz-dev/rubiks-cube-solver/rank.svg)htt)ttps://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![make.fun reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/tespenz-dev/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

# Rubik's Cube Solver — make.fun bounty entry

Solver for the make.fun bounty **"Build the best Rubik's Cube solver, 6 December 2026"**
($150, ends 8 Dec 2026 07:00 WIB). One program answers 10 scrambled 3×3×3
cubes as shortly as it can in the half-turn metric.

## How it works

**Kociemba two-phase algorithm** (`twophase.mjs`, implemented here from the
algorithm's published description). Phase 1 moves the cube into the subgroup
H = ⟨U, D, R2, F2, L2, B2⟩ (corners and edges oriented, UD-slice edges in
place); phase 2 solves inside H with H's moves only. Both phases use
iterative-deepening DFS guided by exact pruning tables (twist/flip/slice and
corner/edge-permutation coordinates), rebuilt from scratch on every run in
about a second, so the repository ships no tables and stays far under the
1 MiB limit. The search keeps the shortest solution it finds inside a fixed
**node budget** (never the clock), so two runs write identical bytes.

**Whole-cube rotations** (`rotations.mjs`). The solver treats the U/D axis
specially, so the same cube can get a shorter answer when turned so a
different axis is U/D. The driver also solves the cube from 6 orientations
(one per face on U, covering all three axes) with a smaller budget and keeps
the shortest answer.

**Verification.** Every candidate solution is replayed on the original cube
before it is accepted; a solution that does not leave the cube solved is
never written.

## Running it

```sh
# practice set (from the competition kit)
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

The harness runs `node main.ts` with the set mounted at `/input` and expects
answers at `/output/<id>/solution.txt`. No dependencies, no install step,
no network: Node 22 only, plain JavaScript in a `.ts` file (no TypeScript-only
syntax). Whole set takes about 16 s of CPU (~25 s wall on a shared machine),
inside the 60 s budget.

## Files

| file | what it is |
| --- | --- |
| `main.ts` | entry point: reads the cubes, drives the search, verifies, writes `solution.txt` |
| `twophase.mjs` | the two-phase solver (coordinates, tables, search) |
| `rotations.mjs` | the 24 whole-cube rotations and the facelet relabelling |
| `cube.mjs` | the cube model: the competition's own shared definition (generator and checker use the same file), MIT — see `NOTICE-kit` |
| `README.md` | this file |
| `BUILD_NOTES.md` | how this entry was built, and the experiments behind its budgets |
| `LICENSE` | MIT licence for the code written here |
| `LICENSE-kit`, `NOTICE-kit` | licence/attribution of the competition kit's cube model |
| `tests/` | verification scripts (table check, scorer, tuning, random-scramble test) |

## Score on the kit's practice set

| solver | mean points | total score (max 1,000,000) | avg. length |
| --- | --- | --- | --- |
| house baseline (two-phase 1.0.0, first solution ≤ 22) | 572.9 | 572,900 | 22.0 |
| this entry | 671.6 | **671,623** | 19.6 |

All 10 practice cubes solved and verified by the kit's own checker
(`tests/score-out.mjs`). Random-scramble test: 30 fresh 16–18-move scrambles,
all solved, mean length 19.4 (see `tests/test-random.mjs`).

## What the owner still has to do to enter (not done here)

1. Create a public GitHub repository, commit this directory, push it.
2. Have a Solana wallet on the make.fun account (the payout wallet).
3. From inside the unpacked competition kit, submit with the kit CLI
   (`node cli/makefun.mjs submit …`), before 8 Dec 2026 00:00 UTC.
4. Optionally attach the transcript bundle of the sessions that built this
   entry (`node cli/makefun.mjs bundle`); this competition does not require
   transcripts, but they are good practice.

Nothing here was registered, logged in, or submitted anywhere, and no money
was spent. Built by an AI agent for Moh. Muhtar Zainudin (Zhain Muchtar).
