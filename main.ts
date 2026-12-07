// Entry point: make.fun runs `node /bot/main.ts` (Node 22) on a set of 10
// scrambled cubes. Input: $MAKEFUN_INPUT_DIR/<id>/cube.txt (default /input).
// Output: $MAKEFUN_OUTPUT_DIR/<id>/solution.txt (default /output), one move
// string per cube, at most 1,024 bytes. One run, 60 s wall for the whole set,
// and two runs must write the same bytes, so every budget below counts search
// nodes, never the clock, and the rotation order is fixed.
//
// Method: Kociemba two-phase solver (twophase.mjs), first in the cube's own
// orientation with a large node budget, then from 6 whole-cube orientations
// (rotations.mjs, one per face on U) with a smaller budget, keeping the
// shortest solution that replays to a solved cube. Rotations matter because
// the solver treats the U/D axis specially: turning the cube can put a
// different axis on U/D and the search then finds a shorter answer for the
// same cube.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { rotationMatrices, prepareRotation, rotateRelabel, unmapMove, FACES } from './rotations.mjs';

// Node budgets, tuned on the kit's practice set (see BUILD_NOTES.md):
// single-orientation search 20,000,000 nodes per cube, then 6 orientations
// (one per face on U, covering all three axes) at 1,000,000 nodes each.
// Whole set takes about 16 s of CPU, inside the 60 s budget.
const NODES_SINGLE = 20000000;
const NODES_ROTATED = 1000000;
const MAX_LENGTH = 22;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();
// Six orientations: for each face, the first rotation that puts it on U.
const allRotations = rotationMatrices().map(prepareRotation);
const rotations = [];
for (const face of [0, 1, 2, 3, 4, 5]) {
  const rot = allRotations.find((r) => r.faceMap[0] === face);
  if (rot) rotations.push(rot);
}

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);

  // The solution so far, and a replay check that it really solves the cube.
  let best = null;
  const consider = (moves) => {
    if (moves === null) return;
    if (best !== null && moves.length >= best.length) return;
    if (!Cube.fromFacelets(facelets).apply(moves).isSolved()) return;
    best = moves;
  };

  consider(solve(cube, { maxLength: MAX_LENGTH, nodes: NODES_SINGLE, first: false }).moves);

  for (const rot of rotations) {
    const turned = Cube.fromFacelets(rotateRelabel(facelets, rot));
    const found = solve(turned, { maxLength: MAX_LENGTH, nodes: NODES_ROTATED, first: false }).moves;
    if (found === null) continue;
    consider(found.map((m) => unmapMove(m, rot)));
  }

  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (best ?? []).map(moveName).join(' ') + '\n');
}
