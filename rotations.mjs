// Whole-cube rotations, for solving the same cube from several orientations.
//
// The two-phase solver treats the U/D axis specially (its subgroup H is built
// on it), so the same cube can get a shorter answer when it is turned so a
// different axis is U/D. A rotation is a 3x3 signed permutation matrix
// (determinant +1); there are 24. Each facelet is located by its 3D position
// (a corner, an edge midpoint or a face centre) and its outward normal, both
// read off the cube model's facelet tables, so a matrix maps every facelet to
// exactly one other facelet.
//
// Rotating a cube permutes its facelet string, which breaks the string's
// convention (each face's centre must name that face), so the colours are
// relabelled at the same time: the stickers of the face that moved to face B
// are renamed to B's letter. The result is a valid facelet string naming the
// same physical cube seen from a rotated frame. A solution found for it maps
// back by the inverse face map (a move on face F in the rotated frame is a
// move on the face that moved to F, same power) and is verified by replay
// before it is used.

export const FACES = 'URFDLB';

const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
// 3D positions: x right, y up, z towards the viewer (F). Corners URF..DRB,
// edges UR..BR, in the cube model's numbering.
const CORNER_POS = [[1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1], [1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1]];
const EDGE_POS = [[1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1], [1, -1, 0], [0, -1, 1], [-1, -1, 0], [0, -1, -1], [1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1]];
const FACE_NORMAL = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]]; // U R F D L B

const POS = new Array(54);
const NORMAL = new Array(54);
for (let i = 0; i < 8; i++)
  for (const idx of CORNER_FACELET[i]) {
    POS[idx] = CORNER_POS[i];
    NORMAL[idx] = FACE_NORMAL[(idx / 9) | 0];
  }
for (let i = 0; i < 12; i++)
  for (const idx of EDGE_FACELET[i]) {
    POS[idx] = EDGE_POS[i];
    NORMAL[idx] = FACE_NORMAL[(idx / 9) | 0];
  }
for (let face = 0; face < 6; face++) {
  POS[face * 9 + 4] = FACE_NORMAL[face];
  NORMAL[face * 9 + 4] = FACE_NORMAL[face];
}

const key = (v) => v.join(',');
const byPosNormal = new Map();
for (let i = 0; i < 54; i++) byPosNormal.set(key(POS[i]) + '|' + key(NORMAL[i]), i);

const matVec = (M, v) => [
  M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
  M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
  M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];
const det3 = (M) =>
  M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
  M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
  M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);

function* permutations(arr) {
  if (arr.length <= 1) {
    yield arr.slice();
    return;
  }
  for (let i = 0; i < arr.length; i++) {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const p of permutations(rest)) yield [arr[i], ...p];
  }
}

/** The 24 rotation matrices (signed permutation matrices, determinant +1). */
export function rotationMatrices() {
  const out = [];
  for (const perm of permutations([0, 1, 2])) {
    for (const sx of [1, -1])
      for (const sy of [1, -1])
        for (const sz of [1, -1]) {
          const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
          const s = [sx, sy, sz];
          for (let r = 0; r < 3; r++) M[r][perm[r]] = s[r];
          if (det3(M) === 1) out.push(M);
        }
  }
  return out;
}

/** Facelet permutation of M: image[i] is the index the facelet at i moves to. */
export function faceletPerm(M) {
  const image = new Array(54);
  for (let i = 0; i < 54; i++) {
    const j = byPosNormal.get(key(matVec(M, POS[i])) + '|' + key(matVec(M, NORMAL[i])));
    if (j === undefined) throw new Error('rotation maps a facelet nowhere');
    image[i] = j;
  }
  return image;
}

/** Face map of M: face f (normal n) moves to the face whose normal is M*n. */
export function faceMap(M) {
  const out = new Array(6);
  for (let face = 0; face < 6; face++) {
    const n2 = matVec(M, FACE_NORMAL[face]);
    out[face] = FACE_NORMAL.findIndex((n) => n[0] === n2[0] && n[1] === n2[1] && n[2] === n2[2]);
  }
  return out;
}

/** Inverse of a rotation matrix (for rotations, the transpose). */
export function invertMatrix(M) {
  return [
    [M[0][0], M[1][0], M[2][0]],
    [M[0][1], M[1][1], M[2][1]],
    [M[0][2], M[1][2], M[2][2]],
  ];
}

function rotateString(s, image) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[image[i]] = s[i];
  return out.join('');
}

/**
 * The cube `s` rotated by M and relabelled to a valid facelet string.
 * The rotation is precomputed as { image, faceMap } by prepareRotation().
 */
export function rotateRelabel(s, rot) {
  const rotated = rotateString(s, rot.image);
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[i] = FACES[rot.faceMap[FACES.indexOf(rotated[i])]];
  return out.join('');
}

/** Precompute a rotation's permutation and face map once. */
export function prepareRotation(M) {
  return { matrix: M, image: faceletPerm(M), faceMap: faceMap(M) };
}

/**
 * Map a move found on the rotated cube back to the original cube: a move on
 * face F in the rotated frame is a move on the face that moved to F, same
 * power. `m` is a move number (face * 3 + power).
 */
export function unmapMove(m, rot) {
  const face = (m / 3) | 0;
  return rot.faceMap.indexOf(face) * 3 + (m % 3);
}
