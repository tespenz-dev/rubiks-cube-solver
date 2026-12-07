// Random-scramble test: 30 fresh cubes drawn exactly the way the competition
// draws them (the kit's own generator: 16-18 random face turns, no cancelling
// neighbours), solved by the same driver main.ts uses. Every solution is
// verified by replay on the original cube.
import { Cube } from '../cube.mjs';
import { initTables, solve } from '../twophase.mjs';
import { rotationMatrices, prepareRotation, rotateRelabel, unmapMove } from '../rotations.mjs';
import { generate } from '/tmp/makefun-kit/rubiks-cube-solver-01-run-20261206-kit/program/generator/subject/generate.mjs';

// Deterministic seeded RNG (mulberry32) so the test is reproducible.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261207);
const rng = { int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)) };

const NODES_SINGLE = 20000000;
const NODES_ROTATED = 1000000;
initTables();
const allRotations = rotationMatrices().map(prepareRotation);
const rotations = [];
for (const face of [0, 1, 2, 3, 4, 5]) {
  const rot = allRotations.find((r) => r.faceMap[0] === face);
  if (rot) rotations.push(rot);
}

let solved = 0, totalLen = 0, totalMs = 0, worst = 0;
for (let n = 1; n <= 30; n++) {
  const { files, key } = generate(rng);
  const facelets = files['cube.txt'].trim();
  const t0 = Date.now();
  let best = null;
  const consider = (moves) => {
    if (moves === null) return;
    if (best !== null && moves.length >= best.length) return;
    if (!Cube.fromFacelets(facelets).apply(moves).isSolved()) return;
    best = moves;
  };
  consider(solve(Cube.fromFacelets(facelets), { maxLength: 22, nodes: NODES_SINGLE, first: false }).moves);
  for (const rot of rotations) {
    const turned = Cube.fromFacelets(rotateRelabel(facelets, rot));
    const found = solve(turned, { maxLength: 22, nodes: NODES_ROTATED, first: false }).moves;
    if (found) consider(found.map((m) => unmapMove(m, rot)));
  }
  const ms = Date.now() - t0;
  totalMs += ms;
  const len = best ? best.length : -1;
  const ok = best !== null && Cube.fromFacelets(facelets).apply(best).isSolved();
  if (ok) { solved++; totalLen += len; }
  if (len > worst) worst = len;
  console.log(`scramble ${String(n).padStart(2, '0')}: L=${key.L} par=${key.par} solved_len=${len} verified=${ok} ms=${ms}`);
}
console.log(`SOLVED ${solved}/30 | mean length ${(totalLen / solved).toFixed(2)} | worst ${worst} | total ms ${totalMs} | mean ms/cube ${(totalMs / 30).toFixed(0)}`);
