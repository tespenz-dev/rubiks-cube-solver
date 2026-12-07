// Two-phase Rubik's Cube solver (Herbert Kociemba's algorithm, implemented here
// from the algorithm's published description).
//
// Idea: split the solve into two phases. Phase 1 moves the cube into the subgroup
// H = <U, D, R2, F2, L2, B2> (corners and edges oriented, UD-slice edges in the
// UD slice). Phase 2 solves inside H using only H's moves (U, U2, U', R2, F2, D,
// D2, D', L2, B2). Both phases are searched with iterative-deepening DFS guided
// by exact pruning tables, so the phase-2 result for a given phase-1 prefix is
// optimal within H and the driver below keeps the shortest total it can find
// inside a fixed node budget (deterministic: nodes are counted, never the clock).
//
// Coordinates (Kociemba's):
//   twist  0..2186  corner orientation (3^7)
//   flip   0..2047  edge orientation (2^11)
//   slice  0..494   which 4 of the 12 edge slots hold the UD-slice edges
//   slice2 0..23    permutation of those 4 slice edges
//   cp6    0..20159 permutation of corners URF..DLF (URFtoDLF)
//   ep6    0..20159 permutation of edges UR..DF (URtoDF)
//   ep3a/ep3b 0..1319 permutations of edges UR..UL / UB..DF (merged to ep6)
//   parity 0..1     corner permutation parity
//
// The cube model (cube.mjs) is the competition's own shared definition, also
// used by its generator and checker; it is MIT licensed, see NOTICE-kit.

import { BASIC, Cube } from './cube.mjs';

// ------------------------------------------------------------------ helpers

const factorial = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};

const binom = (n, k) => {
  if (n < k || k < 0) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i > n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};

const rotLeft = (a, l, r) => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};
const rotRight = (a, l, r) => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

/**
 * Index of the permutation of the cubies `start..end` (corners or edges) among
 * all cubie slots: index = combination * (maxOur+1)! + permutation, where the
 * combination says which slots hold those cubies and the permutation (a Lehmer
 * code built with rotations) says in which order. `fromEnd` counts the
 * combination from the last slot instead of the first (used for FR..BR).
 */
function permIndex(isCorner, start, end, fromEnd = false) {
  const nOur = end - start; // our cubies are start..end, count nOur+1
  const maxB = factorial(nOur + 1);
  const nAll = isCorner ? 7 : 11;
  const field = isCorner ? 'cp' : 'ep';
  const our = new Array(nOur + 1).fill(0);
  return {
    // Write the cubie arrangement named by `index` into `cube`.
    set(cube, index) {
      for (let i = 0; i <= nOur; i++) our[i] = i + start;
      let b = index % maxB;
      let a = (index / maxB) | 0;
      const perm = cube[field];
      for (let i = 0; i <= nAll; i++) perm[i] = -1;
      for (let j = 1; j <= nOur; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotRight(our, 0, j);
          k--;
        }
      }
      let x = nOur;
      if (fromEnd) {
        for (let j = 0; j <= nAll; j++) {
          const c = binom(nAll - j, x + 1);
          if (a >= c) {
            perm[j] = our[nOur - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = nAll; j >= 0; j--) {
          const c = binom(j, x + 1);
          if (a >= c) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    // Read the index of `cube`'s arrangement of cubies start..end.
    get(cube) {
      const perm = cube[field];
      for (let i = 0; i <= nOur; i++) our[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = nAll; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += binom(nAll - j, x + 1);
            our[nOur - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= nAll; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += binom(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = nOur; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) {
          rotLeft(our, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

const COORD = {
  twist: {
    set(cube, v) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const o = v % 3;
        v = (v / 3) | 0;
        cube.co[i] = o;
        parity += o;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  flip: {
    set(cube, v) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const o = v % 2;
        v = (v / 2) | 0;
        cube.eo[i] = o;
        parity += o;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  cp6: permIndex(true, 0, 5), // URF..DLF
  ep6: permIndex(false, 0, 5), // UR..DF
  ep3a: permIndex(false, 0, 2), // UR..UL
  ep3b: permIndex(false, 3, 5), // UB..DF
  slice4: permIndex(false, 8, 11, true), // FR..BR (11880 = 495 slice * 24 order)
};

const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--)
    for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

// ------------------------------------------------------------------ tables

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_SLICE2 = 24;
const N_CP6 = 20160;
const N_EP6 = 20160;
const N_EP3 = 1320;
const N_SLICE4 = 11880;

// Phase 2 moves: U, U2, U', R2, F2, D, D2, D', L2, B2 (move numbers).
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

// Parity flips under each of the 18 moves (parity of the corner permutation).
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// Moves allowed after a move of face `last` (6 = start): never the same face
// twice running, and opposite faces only in the order U-then-D, R-then-L,
// F-then-B, so no sequence is tried twice with its commuting pair swapped.
function allowedMoves(moves, last) {
  const out = [];
  for (const m of moves) {
    const face = (m / 3) | 0;
    if (last !== 6 && (face === last || face === last - 3)) continue;
    out.push(m);
  }
  return Int8Array.from(out);
}
const NEXT1 = Array.from({ length: 7 }, (_, last) =>
  allowedMoves(Array.from({ length: 18 }, (_, m) => m), last),
);
const NEXT2 = Array.from({ length: 7 }, (_, last) => allowedMoves(MOVES2, last));

const T = {};

/** Move table of one coordinate: table[coord * 18 + move] = new coord. */
function buildMoveTable(isCorner, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = isCorner ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let face = 0; face < 6; face++) {
      for (let p = 0; p < 3; p++) {
        cube[apply](BASIC[face]);
        table[i * 18 + face * 3 + p] = COORD[coord].get(cube);
      }
      cube[apply](BASIC[face]); // fourth quarter turn restores the cube
    }
  }
  return table;
}

/** Pruning table by breadth-first search from coordinate 0. */
function buildPruneTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let done = 1;
  for (let depth = 0; done < size; depth++) {
    for (let i = 0; i < size; i++) {
      if (table[i] !== depth) continue;
      for (const m of moves) {
        const j = next(i, m);
        if (table[j] === 255) {
          table[j] = depth + 1;
          done++;
        }
      }
    }
  }
  return table;
}

/** Build every table once. Takes about a second; the tables are small enough
 *  to rebuild on every run instead of shipping them (repo limit is 1 MiB). */
export function initTables() {
  if (T.ready) return;
  T.twist = buildMoveTable(true, 'twist', N_TWIST);
  T.flip = buildMoveTable(false, 'flip', N_FLIP);
  T.slice4 = buildMoveTable(false, 'slice4', N_SLICE4);
  T.cp6 = buildMoveTable(true, 'cp6', N_CP6);
  T.ep6 = buildMoveTable(false, 'ep6', N_EP6);
  T.ep3a = buildMoveTable(false, 'ep3a', N_EP3);
  T.ep3b = buildMoveTable(false, 'ep3b', N_EP3);
  // Merge ep3a and ep3b into ep6: -1 where the two halves overlap.
  T.merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.ep3a.set(a, x);
      COORD.ep3b.set(b, y);
      let v = 0;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            v = -1;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      T.merge[x * 336 + y] = v === -1 ? -1 : COORD.ep6.get(b);
    }
  }
  const all18 = Array.from({ length: 18 }, (_, m) => m);
  // Phase-1 pruning: (twist, slice) and (flip, slice) distances to H.
  // slice4 index = slice * 24 + slice2, so slice = (slice4 / 24) | 0.
  T.sliceTwist = buildPruneTable(N_SLICE * N_TWIST, all18, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return T.twist[twist * 18 + m] * N_SLICE + ((T.slice4[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = buildPruneTable(N_SLICE * N_FLIP, all18, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return T.flip[flip * 18 + m] * N_SLICE + ((T.slice4[slice * 24 * 18 + m] / 24) | 0);
  });
  // Phase-2 pruning: (cp6, slice2, parity) and (ep6, slice2, parity) distances
  // to solved, using only phase-2 moves.
  T.sliceCp6Parity = buildPruneTable(N_SLICE2 * N_CP6 * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice2 = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.cp6[c * 18 + m] * N_SLICE2 + T.slice4[slice2 * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceEp6Parity = buildPruneTable(N_SLICE2 * N_EP6 * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice2 = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.ep6[c * 18 + m] * N_SLICE2 + T.slice4[slice2 * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.ready = true;
}

// ------------------------------------------------------------------ search

/**
 * Shortest solution of `cube` found within `maxLength` moves and `nodes`
 * search nodes. With `first` it stops at the first solution; otherwise it
 * keeps searching for shorter ones until the node budget is spent, so a
 * bigger budget means a shorter answer. Deterministic: the budget counts
 * nodes, never the clock, so two runs write the same moves.
 * Returns { moves: number[] | null, nodes: number }.
 */
export function solve(cube, { maxLength = 22, nodes = Infinity, first = false } = {}) {
  initTables();
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const slice40 = COORD.slice4.get(cube);
  const slice0 = (slice40 / 24) | 0;
  const parity0 = cornerParity(cube);
  const cp60 = COORD.cp6.get(cube);
  const ep3a0 = COORD.ep3a.get(cube);
  const ep3b0 = COORD.ep3b.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  // Lower bounds on the moves still needed: phase 1 to H, phase 2 to solved.
  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[N_SLICE * flip + slice], T.sliceTwist[N_SLICE * twist + slice]);
  const dist2 = (ep6, cp6, slice4, parity) =>
    Math.max(
      T.sliceEp6Parity[(N_SLICE2 * ep6 + slice4) * 2 + parity],
      T.sliceCp6Parity[(N_SLICE2 * cp6 + slice4) * 2 + parity],
    );

  // Phase 2: optimal search inside H from the state left by phase 1.
  function phase2(depth, togo, ep6, cp6, slice4, parity, last) {
    if (++spent > nodes) {
      stop = true;
      return false;
    }
    if (togo === 0) return dist2(ep6, cp6, slice4, parity) === 0;
    if (dist2(ep6, cp6, slice4, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          togo - 1,
          T.ep6[ep6 * 18 + m],
          T.cp6[cp6 * 18 + m],
          T.slice4[slice4 * 18 + m],
          PARITY_MOVE[parity][m],
          (m / 3) | 0,
        )
      )
        return true;
      if (stop) return false;
    }
    return false;
  }

  // For one phase-1 prefix of length d1, try phase 2 at every depth that can
  // still beat the best solution so far.
  function startPhase2(d1) {
    let cp6 = cp60;
    let slice4 = slice40;
    let parity = parity0;
    let ep3a = ep3a0;
    let ep3b = ep3b0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      cp6 = T.cp6[cp6 * 18 + m];
      slice4 = T.slice4[slice4 * 18 + m];
      parity = PARITY_MOVE[parity][m];
      ep3a = T.ep3a[ep3a * 18 + m];
      ep3b = T.ep3b[ep3b * 18 + m];
    }
    const ep6 = T.merge[ep3a * 336 + ep3b];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(ep6, cp6, slice4, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, ep6, cp6, slice4, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  // Phase 1: iterative deepening to H, enumerating every prefix of depth d1.
  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) {
      stop = true;
      return;
    }
    if (togo === 0) {
      // In H, and the last phase-1 move is not itself a phase-2 move (that
      // prefix would be found again with one fewer phase-1 move).
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]]))
        startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(
        depth + 1,
        togo - 1,
        T.flip[flip * 18 + m],
        T.twist[twist * 18 + m],
        (T.slice4[slice * 24 * 18 + m] / 24) | 0,
        (m / 3) | 0,
      );
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}
