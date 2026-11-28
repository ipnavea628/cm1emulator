import type { CM1Dataset, CM1Grid, CM1Timestep } from '../types/cm1';
import { packCM1Timestep } from './volumePacker';

/**
 * Builds a stretched vertical grid (like CM1 stretch_z) + uniform horizontal grid.
 */
function buildCM1Grid(
  nx: number,
  ny: number,
  nz: number,
  domainKmX: number,
  domainKmY: number,
  domainKmZ: number
): CM1Grid {
  const xh = new Float32Array(nx);
  const yh = new Float32Array(ny);
  const zh = new Float32Array(nz);

  const dxKm = domainKmX / nx;
  const dyKm = domainKmY / ny;
  for (let i = 0; i < nx; i++) xh[i] = (i + 0.5 - nx * 0.5) * dxKm;
  for (let j = 0; j < ny; j++) yh[j] = (j + 0.5 - ny * 0.5) * dyKm;

  for (let k = 0; k < nz; k++) {
    const s = (k + 0.5) / nz;
    zh[k] = domainKmZ * (0.48 * s + 0.52 * s * s);
  }

  return {
    nx,
    ny,
    nz,
    xh,
    yh,
    zh,
    dxMeters: Math.round(dxKm * 1000),
    dyMeters: Math.round(dyKm * 1000),
    dzMinMeters: Math.round((zh[1] - zh[0]) * 1000),
    dzMaxMeters: Math.round((zh[nz - 1] - zh[nz - 2]) * 1000),
  };
}

function hash3(ix: number, iy: number, iz: number): number {
  let n = (ix * 374761393 + iy * 668265263 + iz * 2147483647) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

function fbm3(x: number, y: number, z: number): number {
  return (
    0.52 * noise3(x, y, z) +
    0.31 * noise3(x * 2.13 + 3.1, y * 2.13 + 1.7, z * 2.13) +
    0.17 * noise3(x * 4.45 + 7.4, y * 4.45 + 5.2, z * 4.45)
  );
}

/**
 * Creates a physically structured CM1-equivalent Classic Supercell dataset
 * with 4 evolutionary timesteps (t = 1870s .. 3070s) featuring a lowered wall cloud,
 * striated mesocyclone updraft, broad spreading anvil, and sharp surface vinterp wind shift.
 */
export function createSampleSupercellDataset(isMobile = false): CM1Dataset {
  const nx = isMobile ? 96 : 124;
  const ny = isMobile ? 96 : 124;
  const nz = isMobile ? 52 : 68;
  const grid = buildCM1Grid(nx, ny, nz, 108, 108, 20);

  const times = [1870, 2270, 2670, 3070];
  const timesteps: CM1Timestep[] = [];

  for (let tIdx = 0; tIdx < times.length; tIdx++) {
    const tSec = times[tIdx];
    const maturity = 0.62 + (tIdx / (times.length - 1)) * 0.38;
    const stormShiftX = (tIdx - 1.8) * 1.8;
    const stormShiftY = (tIdx - 1.8) * 0.6;

    const total = nx * ny * nz;
    const qcqi = new Float32Array(total);
    const dbz = new Float32Array(total);
    const uinterp = new Float32Array(total);
    const vinterp = new Float32Array(total);
    const winterp = new Float32Array(total);

    for (let k = 0; k < nz; k++) {
      const z = grid.zh[k];
      const uEnv = -4 + 34 * Math.min(1, z / 10.5);
      // Warm southerly inflow near surface transitioning aloft
      const vEnv = 22.0 * Math.exp(-z / 3.8) + 6.0;

      for (let j = 0; j < ny; j++) {
        const y = grid.yh[j];
        for (let i = 0; i < nx; i++) {
          const x = grid.xh[i];
          const idx = k * ny * nx + j * nx + i;

          // Updraft core tilted downshear (+X) with height
          const ucX = stormShiftX - 1.5 + z * 0.36;
          const ucY = stormShiftY - 0.8 + z * 0.06;
          const dxU = x - ucX;
          const dyU = y - ucY;
          const rU = Math.hypot(dxU, dyU);
          const angleU = Math.atan2(dyU, dxU);

          // Main rotating updraft (Rankine vortex + vertical profile)
          const zUpProfile =
            z > 0.25 && z < 14.8 * maturity
              ? Math.sin(((z - 0.25) / (14.6 * maturity)) * Math.PI)
              : 0;
          const wUp = 38.0 * maturity * zUpProfile * Math.exp(-(rU * rU) / 20.0);

          // Rear-flank downdraft (RFD) & cold pool outflow surge under wall cloud
          const rfdX = x - (stormShiftX - 5.2);
          const rfdY = y - (stormShiftY - 1.5);
          const rD = Math.hypot(rfdX, rfdY);
          const zDownProfile = z < 7.0 ? Math.sin((z / 7.0) * Math.PI) : 0;
          const wDown = -16.0 * maturity * zDownProfile * Math.exp(-(rD * rD) / 24.0);

          // Mesocyclone tangential rotation (1..7 km)
          const mesoEnv = Math.exp(-Math.pow((z - 3.6) / 3.2, 2));
          const rCore = 3.6;
          const vTangential =
            (32.0 * maturity * mesoEnv * rU) / (rCore * (1 + (rU * rU) / (rCore * rCore)));
          const uRot = -vTangential * Math.sin(angleU);
          const vRot = vTangential * Math.cos(angleU);

          // Low-level RFD northerly surge (strong negative vinterp couplet directly beneath wall cloud)
          const coldPoolZ = Math.exp(-z / 2.2);
          const rfdVSurge =
            -56.0 *
            maturity *
            coldPoolZ *
            Math.exp(-(rfdX * rfdX) / 24.0 - (rfdY * rfdY) / 18.0);
          // FFD outflow lobe
          const ffdOutX = x - (stormShiftX + 6.5);
          const ffdOutY = y - (stormShiftY + 2.5);
          const ffdVSurge =
            -26.0 *
            maturity *
            coldPoolZ *
            Math.exp(-(ffdOutX * ffdOutX) / 55.0 - (ffdOutY * ffdOutY) / 32.0);

          // Anvil divergence aloft
          const divEnv = Math.exp(-Math.pow((z - 10.8) / 2.2, 2));
          const divRad = 18.0 * maturity * divEnv * Math.exp(-(rU * rU) / 150.0);
          const invR = 1 / Math.max(1.2, rU);

          uinterp[idx] = uEnv + uRot + divRad * dxU * invR;
          vinterp[idx] = vEnv + vRot + divRad * dyU * invR + rfdVSurge + ffdVSurge;
          winterp[idx] = wUp + wDown;

          // Multi-scale cloud turbulence & striations
          const turbFine = fbm3(x * 0.34 + tIdx * 0.25, y * 0.34, z * 0.55);
          const turbCoarse = fbm3(x * 0.14 + 5.2, y * 0.14 + 1.8, z * 0.22);

          // Helical striation bands wrapping around the rotating updraft tower
          const striation =
            0.5 +
            0.5 *
              Math.sin(
                angleU * 2.0 + rU * 0.72 - z * 0.9 + (turbFine - 0.5) * 2.4
              );

          // 1. Lowered Wall Cloud & Inflow Tail (z = 0.5..2.4 km)
          const wallX = x - (stormShiftX - 3.6);
          const wallY = y - (stormShiftY - 1.2);
          const wallR = Math.hypot(wallX * 0.85, wallY * 1.15);
          const wallZ = Math.exp(-Math.pow((z - 1.15) / 0.72, 2));
          const wallCloud = wallZ * Math.exp(-(wallR * wallR) / 15.0) * (0.72 + 0.55 * turbFine);

          // Small detached scud / gust front shelf patches (like in the photo)
          const scud1 =
            Math.exp(-Math.pow((z - 0.9) / 0.35, 2)) *
            Math.exp(-(Math.hypot(x - (stormShiftX - 10.5), y - (stormShiftY - 1.8)) ** 2) / 7.5);
          const scud2 =
            Math.exp(-Math.pow((z - 1.1) / 0.4, 2)) *
            Math.exp(-(Math.hypot(x - (stormShiftX + 7.5), y - (stormShiftY - 3.2)) ** 2) / 5.5);

          // 2. Striated Rotating Updraft Column (z = 1.4..10.5 km)
          const towerRadius = 4.8 + 0.42 * z + 1.1 * striation;
          const towerEnv =
            z > 1.1 && z < 12.0 * maturity
              ? Math.exp(-(rU * rU) / (towerRadius * towerRadius)) *
                Math.sin(Math.min(1, (z - 1.0) / (11.5 * maturity)) * Math.PI)
              : 0;
          const tower = towerEnv * (0.62 + 0.48 * striation + 0.35 * turbFine);

          // 3. Broad, Flat-Topped Spreading Supercell Anvil Canopy (z = 7.4..12.6 km)
          const anvilCenterX = stormShiftX + 11.5 + (z - 8.5) * 0.75;
          const anvilCenterY = stormShiftY + 0.8;
          const aDx = x - anvilCenterX;
          const aDy = y - anvilCenterY;
          const anvilRadiusX = 24.5 * maturity;
          const anvilRadiusY = 16.5 * maturity;
          const anvilEll =
            (aDx * aDx) / (anvilRadiusX * anvilRadiusX) +
            (aDy * aDy) / (anvilRadiusY * anvilRadiusY);
          // Sharp flat top around 11.4 km + turbulent mammatus underside around 7.5-8.5 km
          const anvilZMid = 9.4 * maturity + (turbCoarse - 0.5) * 0.55;
          const anvilThick = 1.65 + (turbFine - 0.5) * 0.45;
          const anvilZ = Math.exp(-Math.pow((z - anvilZMid) / anvilThick, 2));
          const anvil = anvilZ * Math.exp(-Math.pow(anvilEll, 1.35)) * (0.72 + 0.52 * turbFine);

          // Secondary lower forward-flank shelf / outflow cirrus deck (z ~ 4.2..5.8 km)
          const midDeckDx = x - (stormShiftX + 10.0);
          const midDeckDy = y - (stormShiftY + 1.0);
          const midDeckEll =
            (midDeckDx * midDeckDx) / (15.0 * 15.0) +
            (midDeckDy * midDeckDy) / (8.5 * 8.5);
          const midDeck =
            Math.exp(-Math.pow((z - 4.7) / 0.85, 2)) *
            Math.exp(-midDeckEll * 1.4) *
            (0.65 + 0.55 * turbFine);

          // Overshooting dome above anvil
          const overshoot =
            z > 10.0 && z < 14.2 * maturity
              ? 0.85 *
                Math.exp(-(rU * rU) / 14.0) *
                Math.exp(-Math.pow((z - 11.6 * maturity) / 1.15, 2))
              : 0;

          const rawCloud =
            wallCloud * 1.45 +
            scud1 * 0.85 +
            scud2 * 0.75 +
            tower * 2.9 +
            anvil * 1.75 +
            midDeck * 1.15 +
            overshoot * 1.9;

          qcqi[idx] = rawCloud > 0.04 ? Math.min(5.8, rawCloud) : 0;

          // 4. Radar Reflectivity (dBZ): FFD core + Hook Echo + BWER notch
          const ffdX = x - (stormShiftX + 4.8 + z * 0.22);
          const ffdY = y - (stormShiftY + 2.4);
          const ffdEll = (ffdX * ffdX) / 56.0 + (ffdY * ffdY) / 28.0;
          const ffdZ = z < 12.2 * maturity ? Math.exp(-Math.pow((z - 3.4) / 4.4, 2)) : 0;

          const hookR = Math.hypot(x - (stormShiftX - 3.2), y - (stormShiftY - 1.5));
          const hookSpiral =
            Math.exp(-Math.pow((hookR - (4.4 - angleU * 0.65)) / 1.75, 2)) *
            (angleU < 0.9 && angleU > -2.5 ? 1 : 0.25) *
            (z < 6.2 ? Math.exp(-z / 4.0) : 0);

          const bwer = z < 6.0 ? 1.0 - 0.68 * Math.exp(-(rU * rU) / 5.2) : 1.0;
          const precipIntensity =
            (Math.exp(-ffdEll) * ffdZ * 1.15 + hookSpiral * 0.95) *
            bwer *
            maturity *
            (0.75 + 0.45 * turbFine);

          const rawDbz =
            precipIntensity > 0.03
              ? -5 + 73 * Math.pow(Math.min(1.1, precipIntensity), 0.55)
              : -30;
          dbz[idx] = Math.max(-30, Math.min(72, rawDbz));
        }
      }
    }

    timesteps.push(
      packCM1Timestep(tSec, nx, ny, nz, qcqi, dbz, uinterp, vinterp, winterp)
    );
  }

  return {
    id: 'preset_supercell',
    name: 'cm1out_supercell.nc',
    sourceType: 'preset',
    grid,
    timesteps,
    availableVars: [
      { name: 'qc', shape: [4, nz, ny, nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'kg/kg' },
      { name: 'qi', shape: [4, nz, ny, nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'kg/kg' },
      { name: 'dbz', shape: [4, nz, ny, nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'dBZ' },
      { name: 'uinterp', shape: [4, nz, ny, nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'm/s' },
      { name: 'vinterp', shape: [4, nz, ny, nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'm/s' },
      { name: 'winterp', shape: [4, nz, ny, nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'm/s' },
    ],
    mapping: {
      qcVar: 'qc',
      qiVar: 'qi',
      dbzVar: 'dbz',
      uVar: 'uinterp',
      vVar: 'vinterp',
      wVar: 'winterp',
      xVar: 'xh',
      yVar: 'yh',
      zVar: 'zh',
      timeVar: 'time',
    },
    notes: 'Analytical CM1 supercell benchmark with lowered wall cloud, striated updraft, spreading anvil, and surface vinterp couplet.',
  };
}
