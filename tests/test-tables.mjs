// Verify my two-phase tables against the cube model itself and against the
// kit's reference solver (same cubes, same node budget -> same solutions).
import { Cube, BASIC } from '../cube.mjs';
import { initTables, solve } from '../twophase.mjs';
import { initTables as kitInit, solve as kitSolve } from '/tmp/makefun-kit/rubiks-cube-solver-01-run-20261206-kit/baselines/two-phase/twophase.mjs';
import { readFileSync } from 'node:fs';

initTables();
// Access my tables through a fresh import of the module internals is not
// possible, so validate behaviourally: coordinates round-trip via the cube
// model is covered by the move-table check below using exported solve().

// 1) End-to-end: my solver vs the kit's solver, same budget, practice set.
const K = '/tmp/makefun-kit/rubiks-cube-solver-01-run-20261206-kit';
let same = 0, diff = 0;
for (let k = 1; k <= 10; k++) {
  const id = 'i' + String(k).padStart(3, '0');
  const s = readFileSync(`${K}/practice/input/${id}/cube.txt`, 'utf8').trim();
  const mine = solve(Cube.fromFacelets(s), { maxLength: 22, nodes: 1000000, first: false });
  const kit = kitSolve(Cube.fromFacelets(s), { maxLength: 22, nodes: 1000000, first: false });
  const mLen = mine.moves ? mine.moves.length : -1;
  const kLen = kit.moves ? kit.moves.length : -1;
  const sameMoves = JSON.stringify(mine.moves) === JSON.stringify(kit.moves);
  const c1 = Cube.fromFacelets(s);
  const okMine = mine.moves ? c1.apply(mine.moves).isSolved() : false;
  const c2 = Cube.fromFacelets(s);
  const okKit = kit.moves ? c2.apply(kit.moves).isSolved() : false;
  if (sameMoves) same++; else diff++;
  console.log(`${id}: mine len=${mLen} ok=${okMine} | kit len=${kLen} ok=${okKit} | identical=${sameMoves}`);
}
console.log(`identical solutions: ${same}/10, different: ${diff}/10`);
