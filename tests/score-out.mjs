// Score an output directory with the kit's own checker, like the real scorer.
import { readFileSync } from 'node:fs';
import { points } from '/tmp/makefun-kit/rubiks-cube-solver-01-run-20261206-kit/program/scorer/checker/check.mjs';

const outDir = process.argv[2];
const K = '/tmp/makefun-kit/rubiks-cube-solver-01-run-20261206-kit';
const manifest = JSON.parse(readFileSync(`${K}/practice/reference/manifest.json`, 'utf8'));
let total = 0;
for (const inst of manifest.instances) {
  const files = { 'cube.txt': readFileSync(`${K}/practice/input/${inst.id}/cube.txt`, 'utf8') };
  const outputs = { 'solution.txt': readFileSync(`${outDir}/${inst.id}/solution.txt`, 'utf8') };
  const r = points(files, inst.key, outputs);
  total += r.points;
  console.log(`${inst.id}: ${r.points.toFixed(1)} pts | ${r.detail}`);
}
console.log(`MEAN ${ (total / 10).toFixed(1) } | TOTAL SCORE ${ Math.round(total * 100) }`);
