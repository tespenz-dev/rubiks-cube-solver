// Tune the driver: single-orientation budget + rotation stage, on the practice set.
import { readFileSync } from 'node:fs';
import { Cube } from '../cube.mjs';
import { initTables, solve } from '../twophase.mjs';
import { rotationMatrices, prepareRotation, rotateRelabel, unmapMove, FACES } from '../rotations.mjs';
import { points } from '/tmp/makefun-kit/rubiks-cube-solver-01-run-20261206-kit/program/scorer/checker/check.mjs';

const K = '/tmp/makefun-kit/rubiks-cube-solver-01-run-20261206-kit';
const manifest = JSON.parse(readFileSync(`${K}/practice/reference/manifest.json`, 'utf8'));
const cubes = manifest.instances.map((inst) => ({
  id: inst.id, key: inst.key,
  facelets: readFileSync(`${K}/practice/input/${inst.id}/cube.txt`, 'utf8').trim(),
}));
initTables();
const rots = rotationMatrices().map(prepareRotation);
// Which face does each rotation put on U? (faceMap[0] = where U goes)
console.log('rotation -> U goes to:', rots.map((r, i) => `${i}:${FACES[r.faceMap[0]]}`).join(' '));

function runCube(facelets, rotIdxs, singleNodes, rotNodes) {
  const cube = Cube.fromFacelets(facelets);
  let best = null;
  const consider = (moves) => {
    if (moves === null) return;
    if (best !== null && moves.length >= best.length) return;
    if (!Cube.fromFacelets(facelets).apply(moves).isSolved()) return;
    best = moves;
  };
  consider(solve(cube, { maxLength: 22, nodes: singleNodes, first: false }).moves);
  for (const ri of rotIdxs) {
    const rot = rots[ri];
    const turned = Cube.fromFacelets(rotateRelabel(facelets, rot));
    const found = solve(turned, { maxLength: 22, nodes: rotNodes, first: false }).moves;
    if (found) consider(found.map((m) => unmapMove(m, rot)));
  }
  return best;
}

function scoreAlloc(name, singleNodes, rotIdxs, rotNodes) {
  const t0 = Date.now();
  let total = 0;
  const lens = [];
  for (const c of cubes) {
    const best = runCube(c.facelets, rotIdxs, singleNodes, rotNodes);
    const len = best ? best.length : -1;
    lens.push(len);
    const r = points({ 'cube.txt': c.facelets }, c.key, { 'solution.txt': best ? best.map((m) => 'URFDLB'[(m / 3) | 0] + ['', '2', "'"][m % 3]).join(' ') : '' });
    total += r.points;
  }
  console.log(`${name}: lens=[${lens.join(',')}] mean=${(total / 10).toFixed(1)} total=${Math.round(total * 100)} ms=${Date.now() - t0}`);
  return total;
}

const all24 = Array.from({ length: 24 }, (_, i) => i);
// 3 rotations, one per U/D axis: pick rotations whose U goes to U, R, F
const axis3 = [0];
for (const target of ['R', 'F']) {
  axis3.push(rots.findIndex((r) => FACES[r.faceMap[0]] === target));
}
console.log('axis3 rotation indices:', axis3);
// 6 rotations: U goes to each of the 6 faces
const six = [];
for (const target of ['U', 'R', 'F', 'D', 'L', 'B']) six.push(rots.findIndex((r) => FACES[r.faceMap[0]] === target));
console.log('six rotation indices:', six);

scoreAlloc('A single 20M', 20000000, [], 0);
scoreAlloc('B single 20M + 6rot x 1M', 20000000, six, 1000000);
scoreAlloc('C single 20M + 3rot x 5M', 20000000, axis3, 5000000);
scoreAlloc('D single 20M + 24rot x 1M', 20000000, all24, 1000000);

scoreAlloc('E single 10M + 6rot x 1M', 10000000, six, 1000000);
scoreAlloc('F single 20M + 6rot x 2M', 20000000, six, 2000000);
scoreAlloc('G single 30M + 6rot x 1M', 30000000, six, 1000000);
