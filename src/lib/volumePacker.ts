import type { CM1Timestep, CM1VolumeRanges } from '../types/cm1';

export const VINTERP_PACK_MAX = 60.0; // +/- 60 m/s mapped to [0, 255] with 128 = 0
export const WIND_PACK_MAX = 75.0; // +/- 75 m/s mapped to [0, 255]
export const DBZ_PACK_MIN = -10.0;
export const DBZ_PACK_MAX = 75.0;
export const QCQI_PACK_MAX = 6.0; // g/kg

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Packs 3D CM1 scalar arrays (index order: k * ny * nx + j * nx + i)
 * into two RGBA8 3D textures for WebGL2 hardware trilinear filtering.
 */
export function packCM1Timestep(
  timeSec: number,
  nx: number,
  ny: number,
  nz: number,
  qcqi: Float32Array,
  dbz: Float32Array,
  uinterp: Float32Array,
  vinterp: Float32Array,
  winterp: Float32Array
): CM1Timestep {
  const total = nx * ny * nz;
  const fieldTexData = new Uint8Array(total * 4);
  const windTexData = new Uint8Array(total * 4);

  let qcqiMax = 0;
  let dbzMin = 999;
  let dbzMax = -999;
  let vinterpAbsMax = 0;
  let uinterpAbsMax = 0;
  let winterpAbsMax = 0;
  let windSpeedMax = 0;

  for (let idx = 0; idx < total; idx++) {
    const q = Number.isFinite(qcqi[idx]) ? Math.max(0, qcqi[idx]) : 0;
    const d = Number.isFinite(dbz[idx]) ? dbz[idx] : -30;
    const u = Number.isFinite(uinterp[idx]) ? uinterp[idx] : 0;
    const v = Number.isFinite(vinterp[idx]) ? vinterp[idx] : 0;
    const w = Number.isFinite(winterp[idx]) ? winterp[idx] : 0;
    const spd = Math.sqrt(u * u + v * v + w * w);

    if (q > qcqiMax) qcqiMax = q;
    if (d > -40) {
      if (d < dbzMin) dbzMin = d;
      if (d > dbzMax) dbzMax = d;
    }
    const au = Math.abs(u);
    const av = Math.abs(v);
    const aw = Math.abs(w);
    if (au > uinterpAbsMax) uinterpAbsMax = au;
    if (av > vinterpAbsMax) vinterpAbsMax = av;
    if (aw > winterpAbsMax) winterpAbsMax = aw;
    if (spd > windSpeedMax) windSpeedMax = spd;

    const o = idx * 4;
    // Texture 1: R=qc+qi [0..QCQI_PACK_MAX], G=dbz [-10..75], B=vinterp [-60..60], A=winterp [-60..60]
    fieldTexData[o] = clampByte((q / QCQI_PACK_MAX) * 255);
    fieldTexData[o + 1] = clampByte(((d - DBZ_PACK_MIN) / (DBZ_PACK_MAX - DBZ_PACK_MIN)) * 255);
    fieldTexData[o + 2] = clampByte(((v + VINTERP_PACK_MAX) / (2 * VINTERP_PACK_MAX)) * 255);
    fieldTexData[o + 3] = clampByte(((w + VINTERP_PACK_MAX) / (2 * VINTERP_PACK_MAX)) * 255);

    // Texture 2: R=uinterp, G=vinterp, B=winterp, A=windMag
    windTexData[o] = clampByte(((u + WIND_PACK_MAX) / (2 * WIND_PACK_MAX)) * 255);
    windTexData[o + 1] = clampByte(((v + WIND_PACK_MAX) / (2 * WIND_PACK_MAX)) * 255);
    windTexData[o + 2] = clampByte(((w + WIND_PACK_MAX) / (2 * WIND_PACK_MAX)) * 255);
    windTexData[o + 3] = clampByte((spd / WIND_PACK_MAX) * 255);
  }

  if (dbzMin > dbzMax) {
    dbzMin = -10;
    dbzMax = 0;
  }

  const ranges: CM1VolumeRanges = {
    qcqiMax: Math.max(0.01, qcqiMax),
    dbzMin,
    dbzMax,
    vinterpAbsMax: Math.max(1, vinterpAbsMax),
    uinterpAbsMax: Math.max(1, uinterpAbsMax),
    winterpAbsMax: Math.max(1, winterpAbsMax),
    windSpeedMax: Math.max(1, windSpeedMax),
  };

  return {
    timeSec,
    fieldTexData,
    windTexData,
    qcqi,
    dbz,
    uinterp,
    vinterp,
    winterp,
    ranges,
  };
}

/**
 * Downsamples a 3D scalar field from (srcNx, srcNy, srcNz) to (dstNx, dstNy, dstNz)
 * using trilinear sampling so mobile and desktop GPU budgets stay smooth.
 */
export function resample3DField(
  src: Float32Array,
  srcNx: number,
  srcNy: number,
  srcNz: number,
  dstNx: number,
  dstNy: number,
  dstNz: number,
  preservePeak = false
): Float32Array {
  if (srcNx === dstNx && srcNy === dstNy && srcNz === dstNz) {
    return src;
  }
  const dst = new Float32Array(dstNx * dstNy * dstNz);
  const sx = (srcNx - 1) / Math.max(1, dstNx - 1);
  const sy = (srcNy - 1) / Math.max(1, dstNy - 1);
  const sz = (srcNz - 1) / Math.max(1, dstNz - 1);

  for (let k = 0; k < dstNz; k++) {
    const fz = k * sz;
    const k0 = Math.min(srcNz - 1, Math.floor(fz));
    const k1 = Math.min(srcNz - 1, k0 + 1);
    const tz = fz - k0;

    for (let j = 0; j < dstNy; j++) {
      const fy = j * sy;
      const j0 = Math.min(srcNy - 1, Math.floor(fy));
      const j1 = Math.min(srcNy - 1, j0 + 1);
      const ty = fy - j0;

      for (let i = 0; i < dstNx; i++) {
        const fx = i * sx;
        const i0 = Math.min(srcNx - 1, Math.floor(fx));
        const i1 = Math.min(srcNx - 1, i0 + 1);
        const tx = fx - i0;

        const c000 = src[k0 * srcNy * srcNx + j0 * srcNx + i0];
        const c100 = src[k0 * srcNy * srcNx + j0 * srcNx + i1];
        const c010 = src[k0 * srcNy * srcNx + j1 * srcNx + i0];
        const c110 = src[k0 * srcNy * srcNx + j1 * srcNx + i1];
        const c001 = src[k1 * srcNy * srcNx + j0 * srcNx + i0];
        const c101 = src[k1 * srcNy * srcNx + j0 * srcNx + i1];
        const c011 = src[k1 * srcNy * srcNx + j1 * srcNx + i0];
        const c111 = src[k1 * srcNy * srcNx + j1 * srcNx + i1];

        if (preservePeak) {
          dst[k * dstNy * dstNx + j * dstNx + i] = Math.max(
            c000,
            c100,
            c010,
            c110,
            c001,
            c101,
            c011,
            c111
          );
        } else {
          const c00 = c000 * (1 - tx) + c100 * tx;
          const c10 = c010 * (1 - tx) + c110 * tx;
          const c01 = c001 * (1 - tx) + c101 * tx;
          const c11 = c011 * (1 - tx) + c111 * tx;
          const c0 = c00 * (1 - ty) + c10 * ty;
          const c1 = c01 * (1 - ty) + c11 * ty;
          dst[k * dstNy * dstNx + j * dstNx + i] = c0 * (1 - tz) + c1 * tz;
        }
      }
    }
  }
  return dst;
}
