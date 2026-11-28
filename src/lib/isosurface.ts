import * as THREE from 'three';
import type { CM1Dataset, CM1Grid, CM1Timestep } from '../types/cm1';
import type {
  ClipOperatorParams,
  ElevationOperatorParams,
  VisItVariable,
} from '../types/visit';

export function computeZvortField(
  ts: CM1Timestep,
  grid: CM1Grid
): Float32Array {
  const { nx, ny, nz, dxMeters, dyMeters } = grid;
  const inv2Dx = 1 / Math.max(100, 2 * dxMeters);
  const inv2Dy = 1 / Math.max(100, 2 * dyMeters);
  const out = new Float32Array(nx * ny * nz);

  for (let k = 0; k < nz; k++) {
    const kOff = k * ny * nx;
    for (let j = 0; j < ny; j++) {
      const jm = Math.max(0, j - 1);
      const jp = Math.min(ny - 1, j + 1);
      const jOff = kOff + j * nx;
      const jmOff = kOff + jm * nx;
      const jpOff = kOff + jp * nx;
      const dyScale = jm === jp ? 0 : (jp - jm === 2 ? inv2Dy : inv2Dy * 2);

      for (let i = 0; i < nx; i++) {
        const im = Math.max(0, i - 1);
        const ip = Math.min(nx - 1, i + 1);
        const dxScale = im === ip ? 0 : (ip - im === 2 ? inv2Dx : inv2Dx * 2);
        const dvdx = (ts.vinterp[jOff + ip] - ts.vinterp[jOff + im]) * dxScale;
        const dudy = (ts.uinterp[jpOff + i] - ts.uinterp[jmOff + i]) * dyScale;
        out[jOff + i] = dvdx - dudy;
      }
    }
  }
  return out;
}

export function computeHelicityField(
  ts: CM1Timestep,
  grid: CM1Grid
): Float32Array {
  const zv = computeZvortField(ts, grid);
  const out = new Float32Array(zv.length);
  for (let i = 0; i < zv.length; i++) {
    out[i] = ts.winterp[i] * zv[i];
  }
  return out;
}

export function computeDerivedDiagnosticsPacked(
  ts: CM1Timestep,
  grid: CM1Grid
): Uint8Array {
  const zv = computeZvortField(ts, grid);
  const n = zv.length;
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const zNorm = Math.max(0, Math.min(1, (zv[i] + 0.06) / 0.12));
    const hel = ts.winterp[i] * zv[i];
    const hNorm = Math.max(0, Math.min(1, (hel + 1.5) / 3.0));
    const o = i * 4;
    out[o] = Math.round(zNorm * 255);
    out[o + 1] = Math.round(hNorm * 255);
    out[o + 2] = 128;
    out[o + 3] = 255;
  }
  return out;
}

export function smoothField3D(
  field: Float32Array,
  nx: number,
  ny: number,
  nz: number,
  passes: number
): Float32Array {
  if (passes <= 0) return field;
  let src = new Float32Array(field);
  let dst = new Float32Array(field.length);
  const iters = Math.min(3, Math.round(passes));
  for (let p = 0; p < iters; p++) {
    for (let k = 0; k < nz; k++) {
      const km = Math.max(0, k - 1);
      const kp = Math.min(nz - 1, k + 1);
      for (let j = 0; j < ny; j++) {
        const jm = Math.max(0, j - 1);
        const jp = Math.min(ny - 1, j + 1);
        for (let i = 0; i < nx; i++) {
          const im = Math.max(0, i - 1);
          const ip = Math.min(nx - 1, i + 1);
          const idx = k * ny * nx + j * nx + i;
          const sumNeighbors =
            src[k * ny * nx + j * nx + im] +
            src[k * ny * nx + j * nx + ip] +
            src[k * ny * nx + jm * nx + i] +
            src[k * ny * nx + jp * nx + i] +
            src[km * ny * nx + j * nx + i] +
            src[kp * ny * nx + j * nx + i];
          dst[idx] = src[idx] * 0.4 + (sumNeighbors / 6) * 0.6;
        }
      }
    }
    const tmp = src;
    src = dst;
    dst = tmp;
  }
  return src;
}

export function getVariableField(
  ts: CM1Timestep,
  variable: VisItVariable,
  grid?: CM1Grid
): Float32Array {
  switch (variable) {
    case 'qcqi':
      return ts.qcqi;
    case 'dbz':
      return ts.dbz;
    case 'vinterp':
      return ts.vinterp;
    case 'uinterp':
      return ts.uinterp;
    case 'winterp':
      return ts.winterp;
    case 'windmag': {
      const n = ts.uinterp.length;
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        out[i] = Math.hypot(ts.uinterp[i], ts.vinterp[i], ts.winterp[i]);
      }
      return out;
    }
    case 'zvort':
      return grid ? computeZvortField(ts, grid) : new Float32Array(ts.uinterp.length);
    case 'helicity':
      return grid ? computeHelicityField(ts, grid) : new Float32Array(ts.uinterp.length);
  }
}

export interface CM1NormSample {
  i: number;
  j: number;
  k: number;
  xKm: number;
  yKm: number;
  zKm: number;
  qcqi: number;
  dbz: number;
  uinterp: number;
  vinterp: number;
  winterp: number;
  windSpeed: number;
  zvort: number;
  helicity: number;
  uNorm: number;
  vNorm: number;
  wNorm: number;
}

export function sampleCM1AtNorm(
  dataset: CM1Dataset,
  timestepIndex: number,
  u: number,
  v: number,
  w: number
): CM1NormSample | null {
  const ts = dataset.timesteps[Math.min(dataset.timesteps.length - 1, Math.max(0, timestepIndex))];
  if (!ts) return null;
  const { nx, ny, nz, xh, yh, zh, dxMeters, dyMeters } = dataset.grid;
  const uClamped = Math.max(0, Math.min(1, u));
  const vClamped = Math.max(0, Math.min(1, v));
  const wClamped = Math.max(0, Math.min(1, w));

  const i = Math.min(nx - 1, Math.max(0, Math.round(uClamped * (nx - 1))));
  const j = Math.min(ny - 1, Math.max(0, Math.round(vClamped * (ny - 1))));
  const k = Math.min(nz - 1, Math.max(0, Math.round(wClamped * (nz - 1))));
  const idx = k * ny * nx + j * nx + i;
  const ui = ts.uinterp[idx] ?? 0;
  const vi = ts.vinterp[idx] ?? 0;
  const wi = ts.winterp[idx] ?? 0;

  const im = Math.max(0, i - 1);
  const ip = Math.min(nx - 1, i + 1);
  const jm = Math.max(0, j - 1);
  const jp = Math.min(ny - 1, j + 1);
  const dxSpan = Math.max(100, (ip - im) * dxMeters);
  const dySpan = Math.max(100, (jp - jm) * dyMeters);
  const dvdx = ((ts.vinterp[k * ny * nx + j * nx + ip] ?? 0) - (ts.vinterp[k * ny * nx + j * nx + im] ?? 0)) / dxSpan;
  const dudy = ((ts.uinterp[k * ny * nx + jp * nx + i] ?? 0) - (ts.uinterp[k * ny * nx + jm * nx + i] ?? 0)) / dySpan;
  const zvort = dvdx - dudy;
  const helicity = wi * zvort;

  return {
    i,
    j,
    k,
    xKm: xh[i] ?? 0,
    yKm: yh[j] ?? 0,
    zKm: zh[k] ?? 0,
    qcqi: ts.qcqi[idx] ?? 0,
    dbz: ts.dbz[idx] ?? 0,
    uinterp: ui,
    vinterp: vi,
    winterp: wi,
    windSpeed: Math.hypot(ui, vi, wi),
    zvort,
    helicity,
    uNorm: uClamped,
    vNorm: vClamped,
    wNorm: wClamped,
  };
}

export function getSampleVariableValue(sample: CM1NormSample, variable: VisItVariable): number {
  switch (variable) {
    case 'qcqi':
      return sample.qcqi;
    case 'dbz':
      return sample.dbz;
    case 'uinterp':
      return sample.uinterp;
    case 'vinterp':
      return sample.vinterp;
    case 'winterp':
      return sample.winterp;
    case 'windmag':
      return sample.windSpeed;
    case 'zvort':
      return sample.zvort;
    case 'helicity':
      return sample.helicity;
  }
}

const TETRAHEDRA: [number, number, number, number][] = [
  [0, 5, 1, 6],
  [0, 1, 2, 6],
  [0, 2, 3, 6],
  [0, 3, 7, 6],
  [0, 7, 4, 6],
  [0, 4, 5, 6],
];

const CUBE_CORNERS: [number, number, number][] = [
  [0, 0, 0], // 0
  [1, 0, 0], // 1
  [1, 1, 0], // 2
  [0, 1, 0], // 3
  [0, 0, 1], // 4
  [1, 0, 1], // 5
  [1, 1, 1], // 6
  [0, 1, 1], // 7
];

/**
 * Generates a high-detail, consistently wound 3D BufferGeometry isosurface for a VisIt Contour plot
 * using Marching Tetrahedra + central-difference gradient normals + volumetric self-shadowing AO.
 */
export function buildContourGeometry(
  dataset: CM1Dataset,
  ts: CM1Timestep,
  variable: VisItVariable,
  isoValue: number,
  boxSize: THREE.Vector3,
  baseColorRgb: [number, number, number],
  clip?: ClipOperatorParams,
  smoothPasses = 0,
  elevation?: ElevationOperatorParams,
  zScale = 1.0
): THREE.BufferGeometry {
  const { nx, ny, nz, zh } = dataset.grid;
  let field = getVariableField(ts, variable, dataset.grid);
  if (smoothPasses > 0) {
    field = smoothField3D(field, nx, ny, nz, smoothPasses);
  }

  // Use full voxel resolution up to 150x150x84 so cloud striations & anvil ripples stay sharp
  const strideX = nx > 150 ? 2 : 1;
  const strideY = ny > 150 ? 2 : 1;
  const strideZ = nz > 84 ? 2 : 1;

  const iStart = clip?.enabled ? Math.max(0, Math.floor(clip.xMin * (nx - 1))) : 0;
  const iEnd = clip?.enabled
    ? Math.min(nx - 1 - strideX, Math.ceil(clip.xMax * (nx - 1)))
    : nx - 1 - strideX;
  const jStart = clip?.enabled ? Math.max(0, Math.floor(clip.yMin * (ny - 1))) : 0;
  const jEnd = clip?.enabled
    ? Math.min(ny - 1 - strideY, Math.ceil(clip.yMax * (ny - 1)))
    : ny - 1 - strideY;

  const zTopKm = Math.max(0.5, zh[nz - 1] ?? 20);
  const elevMinNorm = elevation?.enabled ? Math.max(0, elevation.minKm / zTopKm) : 0;
  const elevMaxNorm = elevation?.enabled ? Math.min(1, elevation.maxKm / zTopKm) : 1;
  const zMinNorm = Math.max(clip?.enabled ? clip.zMin : 0, elevMinNorm);
  const zMaxNorm = Math.min(clip?.enabled ? clip.zMax : 1, elevMaxNorm);

  const kStart = Math.max(0, Math.floor(zMinNorm * (nz - 1)));
  const kEnd = Math.min(nz - 1 - strideZ, Math.ceil(zMaxNorm * (nz - 1)));

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const valAt = (i: number, j: number, k: number) =>
    field[k * ny * nx + j * nx + i];

  // Computes outward surface normal (-grad) + upward/cavity occlusion factor for sculpted cloud shading
  const sampleVertexProps = (
    i: number,
    j: number,
    k: number
  ): { normal: [number, number, number]; shade: number } => {
    const im = Math.max(0, i - 1);
    const ip = Math.min(nx - 1, i + 1);
    const jm = Math.max(0, j - 1);
    const jp = Math.min(ny - 1, j + 1);
    const km = Math.max(0, k - 1);
    const kp = Math.min(nz - 1, k + 1);

    const gx = -(valAt(ip, j, k) - valAt(im, j, k));
    const gy = -(valAt(i, j, kp) - valAt(i, j, km));
    const gz = -(valAt(i, jp, k) - valAt(i, jm, k));
    const len = Math.hypot(gx, gy, gz);
    const nX = len > 1e-6 ? gx / len : 0;
    const nY = len > 1e-6 ? gy / len : 1;
    const nZ = len > 1e-6 ? gz / len : 0;

    // Sample overhead density along +Z (up) and side cavity occlusion for dramatic anvil undersides
    let occ = 0;
    const kUp1 = Math.min(nz - 1, k + 2);
    const kUp2 = Math.min(nz - 1, k + 5);
    const kUp3 = Math.min(nz - 1, k + 9);
    if (k + 2 < nz && valAt(i, j, kUp1) > isoValue) occ += 0.34;
    if (k + 5 < nz && valAt(i, j, kUp2) > isoValue) occ += 0.28;
    if (k + 9 < nz && valAt(i, j, kUp3) > isoValue) occ += 0.2;

    // Downward facing surfaces (anvil bottom) darken like real thick cloud bases
    const downFactor = Math.max(0, -nY);
    const skyLight = Math.max(0.24, 1.0 - occ * 0.72 - downFactor * 0.34);
    return { normal: [nX, nY, nZ], shade: skyLight };
  };

  const toWorld = (i: number, j: number, k: number): [number, number, number] => [
    (i / Math.max(1, nx - 1) - 0.5) * boxSize.x,
    (k / Math.max(1, nz - 1)) * boxSize.y * zScale,
    (j / Math.max(1, ny - 1) - 0.5) * boxSize.z,
  ];

  const cornerPos: [number, number, number][] = new Array(8);
  const cornerVal = new Float32Array(8);
  const cornerNorm: [number, number, number][] = new Array(8);
  const cornerShade = new Float32Array(8);

  const rBase = baseColorRgb[0] / 255;
  const gBase = baseColorRgb[1] / 255;
  const bBase = baseColorRgb[2] / 255;

  const interpEdge = (a: number, b: number) => {
    const va = cornerVal[a];
    const vb = cornerVal[b];
    const t = Math.abs(vb - va) > 1e-6 ? (isoValue - va) / (vb - va) : 0.5;
    const pa = cornerPos[a];
    const pb = cornerPos[b];
    const na = cornerNorm[a];
    const nb = cornerNorm[b];

    const px = pa[0] + (pb[0] - pa[0]) * t;
    const py = pa[1] + (pb[1] - pa[1]) * t;
    const pz = pa[2] + (pb[2] - pa[2]) * t;

    const nxV = na[0] + (nb[0] - na[0]) * t;
    const nyV = na[1] + (nb[1] - na[1]) * t;
    const nzV = na[2] + (nb[2] - na[2]) * t;
    const nLen = Math.hypot(nxV, nyV, nzV) || 1;
    const sh = cornerShade[a] + (cornerShade[b] - cornerShade[a]) * t;

    return {
      p: [px, py, pz] as [number, number, number],
      n: [nxV / nLen, nyV / nLen, nzV / nLen] as [number, number, number],
      s: sh,
    };
  };

  const pushTri = (
    v0: ReturnType<typeof interpEdge>,
    v1: ReturnType<typeof interpEdge>,
    v2: ReturnType<typeof interpEdge>
  ) => {
    // Enforce consistent outward CCW winding against average gradient normal so DoubleSide doesn't flip lighting
    const e1x = v1.p[0] - v0.p[0];
    const e1y = v1.p[1] - v0.p[1];
    const e1z = v1.p[2] - v0.p[2];
    const e2x = v2.p[0] - v0.p[0];
    const e2y = v2.p[1] - v0.p[1];
    const e2z = v2.p[2] - v0.p[2];
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;

    const avgNx = v0.n[0] + v1.n[0] + v2.n[0];
    const avgNy = v0.n[1] + v1.n[1] + v2.n[1];
    const avgNz = v0.n[2] + v1.n[2] + v2.n[2];
    const flip = cx * avgNx + cy * avgNy + cz * avgNz < 0;

    const verts = flip ? [v0, v2, v1] : [v0, v1, v2];
    for (const v of verts) {
      positions.push(v.p[0], v.p[1], v.p[2]);
      normals.push(v.n[0], v.n[1], v.n[2]);
      colors.push(rBase * v.s, gBase * v.s, bBase * v.s);
    }
  };

  for (let k = kStart; k <= kEnd; k += strideZ) {
    const k1 = Math.min(nz - 1, k + strideZ);
    for (let j = jStart; j <= jEnd; j += strideY) {
      const j1 = Math.min(ny - 1, j + strideY);
      for (let i = iStart; i <= iEnd; i += strideX) {
        const i1 = Math.min(nx - 1, i + strideX);

        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const ci = CUBE_CORNERS[c][0] ? i1 : i;
          const cj = CUBE_CORNERS[c][1] ? j1 : j;
          const ck = CUBE_CORNERS[c][2] ? k1 : k;
          const v = valAt(ci, cj, ck);
          cornerVal[c] = v;
          if (v >= isoValue) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        for (let c = 0; c < 8; c++) {
          const ci = CUBE_CORNERS[c][0] ? i1 : i;
          const cj = CUBE_CORNERS[c][1] ? j1 : j;
          const ck = CUBE_CORNERS[c][2] ? k1 : k;
          cornerPos[c] = toWorld(ci, cj, ck);
          const props = sampleVertexProps(ci, cj, ck);
          cornerNorm[c] = props.normal;
          cornerShade[c] = props.shade;
        }

        for (let tIdx = 0; tIdx < 6; tIdx++) {
          const tet = TETRAHEDRA[tIdx];
          const inside: number[] = [];
          const outside: number[] = [];
          for (let m = 0; m < 4; m++) {
            const idx = tet[m];
            if (cornerVal[idx] >= isoValue) inside.push(idx);
            else outside.push(idx);
          }

          if (inside.length === 0 || inside.length === 4) continue;

          if (inside.length === 1) {
            const a = inside[0];
            pushTri(
              interpEdge(a, outside[0]),
              interpEdge(a, outside[1]),
              interpEdge(a, outside[2])
            );
          } else if (inside.length === 3) {
            const a = outside[0];
            pushTri(
              interpEdge(a, inside[0]),
              interpEdge(a, inside[1]),
              interpEdge(a, inside[2])
            );
          } else {
            const [iA, iB] = inside;
            const [oA, oB] = outside;
            const e0 = interpEdge(iA, oA);
            const e1 = interpEdge(iA, oB);
            const e2 = interpEdge(iB, oA);
            const e3 = interpEdge(iB, oB);
            pushTri(e0, e1, e2);
            pushTri(e1, e3, e2);
          }
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}
