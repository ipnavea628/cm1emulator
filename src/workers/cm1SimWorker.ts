import type { CM1Grid, CM1Timestep, SimConfig, SoundingProfile } from '../types/cm1';
import { packCM1Timestep } from '../lib/volumePacker';

const RD = 287.04;
const CP = 1005.7;
const G = 9.80665;
const LV = 2.501e6;
const P0 = 1000.0;

export interface SimStartMessage {
  type: 'start';
  sounding: SoundingProfile;
  config: SimConfig;
}

export interface SimAbortMessage {
  type: 'abort';
}

export type SimWorkerInMessage = SimStartMessage | SimAbortMessage;

export interface SimWorkerOutMessage {
  type: 'init' | 'frame' | 'done' | 'error';
  grid?: CM1Grid;
  timestep?: CM1Timestep;
  progress?: number;
  simTimeSec?: number;
  fileNumber?: number;
  dtUsed?: number;
  wMax?: number;
  qcMax?: number;
  dbzMax?: number;
  computeMs?: number;
  stepInfo?: string;
  error?: string;
}

type StormRegime =
  | 'tornadic_supercell'
  | 'hp_supercell'
  | 'lp_supercell'
  | 'hslc_mini'
  | 'classic_split_supercell'
  | 'qlcs_bow'
  | 'multicell'
  | 'coldpool'
  | 'microburst'
  | 'tropical_pulse';

interface SoundingSignature {
  regime: StormRegime;
  isSupercell: boolean;
  isTornadic: boolean;
  hasLeftSplit: boolean;
  su: number;
  sv: number;
  ru: number;
  rv: number;
  lclKm: number;
  elKm: number;
  capeFactor: number;
  moistureFactor: number;
  helicityFactor: number;
  shearFactor: number;
  stp: number;
}

let aborted = false;
let chunkTimer: ReturnType<typeof setTimeout> | null = null;

self.onmessage = (e: MessageEvent<SimWorkerInMessage>) => {
  const msg = e.data;
  if (msg.type === 'abort') {
    aborted = true;
    if (chunkTimer !== null) {
      clearTimeout(chunkTimer);
      chunkTimer = null;
    }
    return;
  }
  if (msg.type === 'start') {
    aborted = false;
    if (chunkTimer !== null) {
      clearTimeout(chunkTimer);
      chunkTimer = null;
    }
    try {
      runSimulation(msg.sounding, msg.config);
    } catch (err) {
      self.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : 'Simulation failed.',
      } satisfies SimWorkerOutMessage);
    }
  }
};

function interpSoundingAtZ(sounding: SoundingProfile, zM: number) {
  const lv = sounding.levels;
  if (zM <= lv[0].zM) return lv[0];
  if (zM >= lv[lv.length - 1].zM) return lv[lv.length - 1];
  for (let i = 0; i < lv.length - 1; i++) {
    if (zM >= lv[i].zM && zM <= lv[i + 1].zM) {
      const f = (zM - lv[i].zM) / Math.max(1e-3, lv[i + 1].zM - lv[i].zM);
      return {
        zM,
        pressureHpa: lv[i].pressureHpa * (1 - f) + lv[i + 1].pressureHpa * f,
        tempC: lv[i].tempC * (1 - f) + lv[i + 1].tempC * f,
        dewpointC: lv[i].dewpointC * (1 - f) + lv[i + 1].dewpointC * f,
        thetaK: lv[i].thetaK * (1 - f) + lv[i + 1].thetaK * f,
        qvGkg: lv[i].qvGkg * (1 - f) + lv[i + 1].qvGkg * f,
        uMs: lv[i].uMs * (1 - f) + lv[i + 1].uMs * f,
        vMs: lv[i].vMs * (1 - f) + lv[i + 1].vMs * f,
        wdirDeg: 0,
        wspdKts: 0,
      };
    }
  }
  return lv[lv.length - 1];
}

function analyzeSounding(sounding: SoundingProfile, initMode: string): SoundingSignature {
  const idx = sounding.indices;
  const sfc = sounding.levels[0];
  const sfcZ = sfc?.zM ?? 0;
  const w0 = interpSoundingAtZ(sounding, sfcZ);
  const w6 = interpSoundingAtZ(sounding, sfcZ + 6000);
  const dvU = w6.uMs - w0.uMs;
  const dvV = w6.vMs - w0.vMs;
  const dMag = Math.hypot(dvU, dvV);
  const su = dMag > 1.5 ? dvU / dMag : 0.86;
  const sv = dMag > 1.5 ? dvV / dMag : 0.51;
  // Right-flank unit vector (90 deg clockwise from shear vector)
  const ru = sv;
  const rv = -su;

  const sfcQvGkg = sfc?.qvGkg ?? 14.0;
  const lclM = idx.lclM ?? 1100;
  const elM = idx.elM ?? 14200;
  const sbcape = idx.sbcape ?? 2200;
  const shear01Ms = idx.shear01Ms ?? 10;
  const shear06Ms = idx.shear06Ms ?? 24;
  const srh01 = idx.srh01 ?? 120;
  const srh03 = idx.srh03 ?? 180;
  const stp = idx.stp ?? 1.0;

  let regime: StormRegime = 'classic_split_supercell';
  if (initMode === 'line') {
    regime = 'qlcs_bow';
  } else if (initMode === 'multicell') {
    regime = 'multicell';
  } else if (initMode === 'coldpool') {
    regime = 'coldpool';
  } else if (lclM >= 2350 || sfcQvGkg <= 7.8) {
    regime = 'microburst';
  } else if (shear06Ms < 13.0 && srh03 < 75) {
    regime = 'tropical_pulse';
  } else if (shear06Ms >= 16.0 && (lclM >= 1650 || sfcQvGkg < 12.6) && stp < 2.2) {
    regime = 'lp_supercell';
  } else if (elM < 12400 && shear01Ms >= 9.5 && sbcape < 1650) {
    regime = 'hslc_mini';
  } else if (sfcQvGkg >= 17.4 && sbcape >= 2500 && shear06Ms >= 17.5) {
    regime = 'hp_supercell';
  } else if (stp >= 1.05 || (srh01 >= 130 && shear06Ms >= 18.5 && lclM < 1550)) {
    regime = 'tornadic_supercell';
  } else {
    regime = 'classic_split_supercell';
  }

  const isSupercell =
    regime === 'tornadic_supercell' ||
    regime === 'hp_supercell' ||
    regime === 'lp_supercell' ||
    regime === 'hslc_mini' ||
    regime === 'classic_split_supercell';

  const isTornadic =
    regime === 'tornadic_supercell' ||
    (regime === 'hp_supercell' && (stp >= 1.15 || srh01 >= 140)) ||
    (regime === 'hslc_mini' && srh01 >= 145 && lclM < 1250);

  const hasLeftSplit =
    regime === 'classic_split_supercell' && srh01 < 115 && shear06Ms >= 16.0;

  return {
    regime,
    isSupercell,
    isTornadic,
    hasLeftSplit,
    su,
    sv,
    ru,
    rv,
    lclKm: Math.max(0.4, Math.min(3.8, lclM / 1000)),
    elKm: Math.max(8.8, Math.min(18.5, elM / 1000)),
    capeFactor: Math.max(0.48, Math.min(1.65, Math.sqrt(Math.max(450, sbcape) / 2300))),
    moistureFactor: Math.max(0.42, Math.min(1.55, sfcQvGkg / 15.0)),
    helicityFactor: Math.max(0.05, Math.min(1.85, Math.max(srh01, 20) / 170)),
    shearFactor: Math.max(0.25, Math.min(1.65, shear06Ms / 24.0)),
    stp,
  };
}

function satQvKgKg(tempK: number, pHpa: number): number {
  const tC = tempK - 273.15;
  const es = 6.112 * Math.exp((17.67 * tC) / (tC + 243.5));
  return 0.622 * (es / Math.max(10, pHpa - es));
}

function runSimulation(sounding: SoundingProfile, config: SimConfig) {
  const tStartAll = performance.now();
  const endless = config.endless !== false;
  const initMode = config.initMode ?? 'bubble';
  const sig = analyzeSounding(sounding, initMode);

  // High-resolution mesh inside wide 160-220 km domains for sculpted supercell anvils, flanking lines & crisp hook echoes
  const dx = Math.max(150, config.dxMeters);
  const dy = dx;
  const nx = Math.max(64, Math.min(82, Math.round((config.domainKmX * 1000) / dx)));
  const ny = Math.max(64, Math.min(82, Math.round((config.domainKmY * 1000) / dy)));

  const avgDz = 0.5 * (config.dzMinMeters + config.dzMaxMeters);
  const nz = Math.max(30, Math.min(40, Math.round((config.domainKmZ * 1000) / avgDz)));

  const xh = new Float32Array(nx);
  const yh = new Float32Array(ny);
  const zh = new Float32Array(nz);
  const dzArr = new Float32Array(nz);

  const actualDxKm = config.domainKmX / nx;
  const actualDyKm = config.domainKmY / ny;
  const dxM = actualDxKm * 1000;
  const dyM = actualDyKm * 1000;

  for (let i = 0; i < nx; i++) xh[i] = (i + 0.5 - nx * 0.5) * actualDxKm;
  for (let j = 0; j < ny; j++) yh[j] = (j + 0.5 - ny * 0.5) * actualDyKm;

  let zAccum = 0;
  const zEdges = new Float32Array(nz + 1);
  for (let k = 0; k < nz; k++) {
    const frac = k / Math.max(1, nz - 1);
    const dzK =
      config.dzMinMeters +
      (config.dzMaxMeters - config.dzMinMeters) * Math.pow(frac, 1.35);
    dzArr[k] = dzK;
    zAccum += dzK;
    zEdges[k + 1] = zAccum;
  }
  const zScale = (config.domainKmZ * 1000) / zAccum;
  for (let k = 0; k <= nz; k++) zEdges[k] *= zScale;
  for (let k = 0; k < nz; k++) {
    dzArr[k] = zEdges[k + 1] - zEdges[k];
    zh[k] = 0.5 * (zEdges[k] + zEdges[k + 1]) * 0.001;
  }

  const grid: CM1Grid = {
    nx,
    ny,
    nz,
    xh,
    yh,
    zh,
    dxMeters: Math.round(dxM),
    dyMeters: Math.round(dyM),
    dzMinMeters: Math.round(dzArr[0]),
    dzMaxMeters: Math.round(dzArr[nz - 1]),
  };

  self.postMessage({ type: 'init', grid } satisfies SimWorkerOutMessage);

  const theta0 = new Float32Array(nz);
  const qv0 = new Float32Array(nz);
  const p0 = new Float32Array(nz);
  const pi0 = new Float32Array(nz);
  const rho0 = new Float32Array(nz);
  const u0 = new Float32Array(nz);
  const v0 = new Float32Array(nz);

  const hasCustomMove =
    (config.umove !== undefined && config.umove !== 0) ||
    (config.vmove !== undefined && config.vmove !== 0);
  const uShift = hasCustomMove
    ? config.umove ?? 0
    : config.stormMotionSubtract
      ? sounding.indices.bunkersRightU
      : 0;
  const vShift = hasCustomMove
    ? config.vmove ?? 0
    : config.stormMotionSubtract
      ? sounding.indices.bunkersRightV
      : 0;

  for (let k = 0; k < nz; k++) {
    const zM = zh[k] * 1000;
    const lv = interpSoundingAtZ(sounding, zM);
    theta0[k] = lv.thetaK;
    qv0[k] = lv.qvGkg * 0.001;
    p0[k] = lv.pressureHpa;
    pi0[k] = Math.pow(p0[k] / P0, RD / CP);
    const tK = theta0[k] * pi0[k];
    rho0[k] = (p0[k] * 100) / (RD * tK * (1 + 0.61 * qv0[k]));
    u0[k] = lv.uMs - uShift;
    v0[k] = lv.vMs - vShift;
  }

  const nTotal = nx * ny * nz;
  let u = new Float32Array(nTotal);
  let v = new Float32Array(nTotal);
  let w = new Float32Array(nTotal);
  let thetaP = new Float32Array(nTotal);
  let qv = new Float32Array(nTotal);
  let qc = new Float32Array(nTotal);
  let qi = new Float32Array(nTotal);
  let qr = new Float32Array(nTotal);
  const pres = new Float32Array(nTotal);
  const div = new Float32Array(nTotal);

  let uNext = new Float32Array(nTotal);
  let vNext = new Float32Array(nTotal);
  let wNext = new Float32Array(nTotal);
  let thetaNext = new Float32Array(nTotal);
  let qvNext = new Float32Array(nTotal);
  let qcNext = new Float32Array(nTotal);
  let qiNext = new Float32Array(nTotal);
  let qrNext = new Float32Array(nTotal);

  // Offset initial thermal slightly upshear so the FFD, hook, & long sweeping anvil stay centered cleanly
  const bubX = -0.13 * config.domainKmX * sig.su;
  const bubY = -0.13 * config.domainKmY * sig.sv;
  const bubZ = Math.max(1.2, Math.min(2.6, sig.lclKm * 0.9 + 0.5));
  const rHoriz = Math.max(
    actualDxKm * 1.5,
    Math.min(config.bubbleRadiusKm, config.domainKmX * 0.045)
  );
  const rVert = 1.35;

  for (let k = 0; k < nz; k++) {
    const z = zh[k];
    for (let j = 0; j < ny; j++) {
      const y = yh[j];
      for (let i = 0; i < nx; i++) {
        const x = xh[i];
        const idx = k * ny * nx + j * nx + i;
        u[idx] = u0[k];
        v[idx] = v0[k];
        w[idx] = 0;
        qv[idx] = qv0[k];

        if (initMode === 'line') {
          const beta = Math.sqrt(
            Math.pow((x - bubX) / (rHoriz * 0.9), 2) +
              Math.pow((z - bubZ) / rVert, 2)
          );
          if (beta < 1.0 && Math.abs(y) < config.domainKmY * 0.36) {
            const pert =
              config.bubbleDeltaTheta *
              Math.pow(Math.cos(0.5 * Math.PI * beta), 2) *
              (1 + 0.14 * Math.sin(y * 0.5));
            thetaP[idx] = pert;
            qv[idx] += 0.0009;
          }
        } else if (initMode === 'coldpool') {
          const beta = Math.sqrt(
            Math.pow((x - bubX) / (rHoriz * 1.45), 2) +
              Math.pow((y - bubY) / (rHoriz * 1.45), 2) +
              Math.pow(z / 1.8, 2)
          );
          if (beta < 1.0) {
            thetaP[idx] = -Math.abs(config.bubbleDeltaTheta) * 2.3 * (1 - beta);
          }
        } else if (initMode === 'multicell') {
          const centers = [
            [-0.14 * config.domainKmX, -0.10 * config.domainKmY],
            [0.06 * config.domainKmX, 0.04 * config.domainKmY],
            [-0.03 * config.domainKmX, 0.14 * config.domainKmY],
          ];
          for (const [cx, cy] of centers) {
            const beta = Math.sqrt(
              Math.pow((x - cx) / (rHoriz * 0.85), 2) +
                Math.pow((y - cy) / (rHoriz * 0.85), 2) +
                Math.pow((z - bubZ) / rVert, 2)
            );
            if (beta < 1.0) {
              thetaP[idx] +=
                config.bubbleDeltaTheta * Math.pow(Math.cos(0.5 * Math.PI * beta), 2);
              qv[idx] += 0.0007;
            }
          }
        } else {
          const beta = Math.sqrt(
            Math.pow((x - bubX) / rHoriz, 2) +
              Math.pow((y - bubY) / rHoriz, 2) +
              Math.pow((z - bubZ) / rVert, 2)
          );
          if (beta < 1.0) {
            const pert =
              config.bubbleDeltaTheta * Math.pow(Math.cos(0.5 * Math.PI * beta), 2);
            const asym =
              1.0 + 0.08 * Math.sin((x - bubX) * 0.6) * Math.cos((y - bubY) * 0.6);
            thetaP[idx] = pert * asym;
            qv[idx] += 0.0008 * (pert / Math.max(0.5, config.bubbleDeltaTheta));
          }
        }
      }
    }
  }

  const accel = Math.max(0.9, Math.min(3.5, config.timeAccel ?? 1.5));
  const dt = Math.max(4.0, Math.min(9.5, (dxM / 60.0) * accel));
  const stepsPerFrame = Math.max(
    6,
    Math.min(13, Math.round(config.outputIntervalSec / dt))
  );
  const finiteMaxSteps = endless
    ? Number.POSITIVE_INFINITY
    : Math.max(1, Math.ceil(config.durationSec / dt));
  const useIce = (config.ptype ?? 5) !== 1;

  const sampleScalar = (
    arr: Float32Array,
    fx: number,
    fy: number,
    fz: number
  ): number => {
    const cx = Math.max(0, Math.min(nx - 1.001, fx));
    const cy = Math.max(0, Math.min(ny - 1.001, fy));
    const cz = Math.max(0, Math.min(nz - 1.001, fz));
    const i0 = Math.floor(cx);
    const j0 = Math.floor(cy);
    const k0 = Math.floor(cz);
    const i1 = Math.min(nx - 1, i0 + 1);
    const j1 = Math.min(ny - 1, j0 + 1);
    const k1 = Math.min(nz - 1, k0 + 1);
    const tx = cx - i0;
    const ty = cy - j0;
    const tz = cz - k0;

    const s00 = k0 * ny * nx + j0 * nx;
    const s10 = k0 * ny * nx + j1 * nx;
    const s01 = k1 * ny * nx + j0 * nx;
    const s11 = k1 * ny * nx + j1 * nx;

    const c00 = arr[s00 + i0] * (1 - tx) + arr[s00 + i1] * tx;
    const c10 = arr[s10 + i0] * (1 - tx) + arr[s10 + i1] * tx;
    const c01 = arr[s01 + i0] * (1 - tx) + arr[s01 + i1] * tx;
    const c11 = arr[s11 + i0] * (1 - tx) + arr[s11 + i1] * tx;

    const c0 = c00 * (1 - ty) + c10 * ty;
    const c1 = c01 * (1 - ty) + c11 * ty;
    return c0 * (1 - tz) + c1 * tz;
  };

  let fileCounter = 0;

  const emitFrame = (simTimeSec: number, currentStep: number) => {
    fileCounter += 1;
    const qcqi = new Float32Array(nTotal);
    const dbz = new Float32Array(nTotal);
    let wMax = 0;
    let qcMax = 0;
    let dbzMax = -30;

    for (let idx = 0; idx < nTotal; idx++) {
      const qcGkg = qc[idx] * 1000.0;
      const qiGkg = qi[idx] * 1000.0;
      const qrGkg = qr[idx] * 1000.0;
      const qTot = qcGkg + qiGkg;
      qcqi[idx] = qTot;

      const zEquiv =
        2.1e4 * Math.pow(Math.max(0, qrGkg), 1.75) +
        1.45e4 * Math.pow(Math.max(0, qiGkg), 1.65) +
        1.1e2 * Math.pow(Math.max(0, qcGkg), 1.4);
      const d =
        zEquiv > 1e-3
          ? Math.max(-25, Math.min(72, 10 * Math.log10(zEquiv)))
          : -30;
      dbz[idx] = d;

      const aw = Math.abs(w[idx]);
      if (aw > wMax) wMax = aw;
      if (qTot > qcMax) qcMax = qTot;
      if (d > dbzMax) dbzMax = d;
    }

    const timestep = packCM1Timestep(simTimeSec, nx, ny, nz, qcqi, dbz, u, v, w);
    timestep.fileNumber = fileCounter;

    self.postMessage({
      type: 'frame',
      timestep,
      fileNumber: fileCounter,
      progress: endless ? 1 : Math.min(1, currentStep / finiteMaxSteps),
      simTimeSec,
      dtUsed: Number(dt.toFixed(2)),
      wMax: Number(wMax.toFixed(2)),
      qcMax: Number(qcMax.toFixed(2)),
      dbzMax: Number(dbzMax.toFixed(1)),
      computeMs: Math.round(performance.now() - tStartAll),
      stepInfo: `${nx}×${ny}×${nz} · Δt=${dt.toFixed(1)}s`,
    } satisfies SimWorkerOutMessage);

    return { wMax, qcMax };
  };

  const invDx = 1 / dxM;
  const invDy = 1 / dyM;

  // Dynamic storm-tracking coordinates (km) so storm morphology & vortex track advection cleanly
  let trackX = bubX;
  let trackY = bubY;

  /**
   * Couples subgrid mesocyclone tilting, RFD/FFD confluence, hook-echo/BWER precipitation physics,
   * and ground-anchored tornado Rankine vortex circulation (k=0) tailored to the sounding profile.
   */
  const applySoundingStormMorphology = (simTimeSec: number) => {
    const maturity = Math.min(1.0, Math.max(0.0, (simTimeSec - 28) / 230));
    if (maturity <= 0.01) return;

    // 1. Track storm updraft centroid smoothly inside inner 70% of domain
    let wSum = 0;
    let wxSum = 0;
    let wySum = 0;
    for (let k = 2; k < nz - 3; k++) {
      if (zh[k] < 1.0 || zh[k] > sig.elKm * 0.85) continue;
      for (let j = 6; j < ny - 6; j++) {
        for (let i = 6; i < nx - 6; i++) {
          const idx = k * ny * nx + j * nx + i;
          const ww = w[idx];
          if (ww > 2.2) {
            const wt = ww * ww;
            wSum += wt;
            wxSum += wt * xh[i];
            wySum += wt * yh[j];
          }
        }
      }
    }
    if (wSum > 50) {
      const targetX = Math.max(-config.domainKmX * 0.2, Math.min(config.domainKmX * 0.2, wxSum / wSum));
      const targetY = Math.max(-config.domainKmY * 0.2, Math.min(config.domainKmY * 0.2, wySum / wSum));
      trackX = trackX * 0.82 + targetX * 0.18;
      trackY = trackY * 0.82 + targetY * 0.18;
    }

    const blend = 0.44 * maturity;
    const torRamp =
      sig.isTornadic && simTimeSec > 120
        ? Math.min(1.0, (simTimeSec - 120) / 180) *
          (0.84 + 0.16 * Math.sin((simTimeSec - 120) * 0.014))
        : 0;

    // Tornado touchdown anchor slightly upshear-right inside the hook-echo occlusion notch
    const hookOffsetKm = sig.regime === 'hslc_mini' ? 3.2 : 4.8;
    const torX = trackX - hookOffsetKm * 0.65 * sig.su + hookOffsetKm * sig.ru;
    const torY = trackY - hookOffsetKm * 0.65 * sig.sv + hookOffsetKm * sig.rv;
    const rTorKm = Math.max(actualDxKm * 1.18, sig.regime === 'hslc_mini' ? 2.2 : 2.8);

    // Supercell geometric parameters scaled by domain & sounding
    const domScale = Math.max(0.9, Math.min(1.25, config.domainKmX / 180));
    const scaleS = (sig.regime === 'hslc_mini' ? 0.90 : 1.18) * domScale;
    const { su, sv, ru, rv, lclKm, elKm, capeFactor, moistureFactor, helicityFactor, shearFactor } =
      sig;

    for (let k = 0; k < nz; k++) {
      const z = zh[k];
      const spongeK = k > nz - 4 ? 1 - (k - (nz - 4)) / 3 : 1;
      if (spongeK <= 0) continue;

      for (let j = 5; j < ny - 5; j++) {
        const y = yh[j];
        const edgeY = Math.min(j - 5, ny - 6 - j);
        for (let i = 5; i < nx - 5; i++) {
          const x = xh[i];
          const edgeX = Math.min(i - 5, nx - 6 - i);
          const edgeMask = Math.min(1, Math.min(edgeX, edgeY) / 6);
          if (edgeMask <= 0) continue;

          const idx = k * ny * nx + j * nx + i;
          const dxCore = x - trackX;
          const dyCore = y - trackY;

          // Shear-relative coords (km): along > 0 downshear (FFD/anvil), across > 0 right inflow flank
          const along = dxCore * su + dyCore * sv;
          const across = dxCore * ru + dyCore * rv;

          let uTarget = u0[k];
          let vTarget = v0[k];
          let wTarget = w[idx];
          let qcTarget = qc[idx];
          let qiTarget = qi[idx];
          let qrTarget = qr[idx];

          if (sig.isSupercell) {
            // Updraft core leans realistically downshear with altitude into the overshooting top
            const tiltAlong = along - z * (0.44 + 0.18 * shearFactor);
            const towerRadA = (8.8 - 1.2 * Math.sin(Math.PI * Math.min(1, z / elKm))) * scaleS;
            const towerRadC = (8.2 - 1.0 * Math.sin(Math.PI * Math.min(1, z / elKm))) * scaleS;
            const rUp = Math.hypot(tiltAlong / towerRadA, across / towerRadC);
            const theta = Math.atan2(across, tiltAlong);

            // Lowered rotating wall cloud pedestal around (torX, torY)
            const rWall = Math.hypot(x - torX, y - torY);
            const wallDip =
              (sig.isTornadic ? 0.68 * torRamp : 0.34) *
              Math.exp(-(rWall * rWall) / Math.pow(8.0 * scaleS, 2));
            const localCloudBase = Math.max(0.28, lclKm * (1.0 - wallDip));

            const zNorm = (z - localCloudBase) / Math.max(3.5, elKm - localCloudBase);
            const wProf =
              z > 0.1 && z < elKm + 1.5
                ? Math.sin(Math.PI * Math.max(0, Math.min(1, z / (elKm + 1.2))))
                : 0;
            const updraftCore = Math.exp(-rUp * rUp);
            const peakW = (26 + 15 * capeFactor) * maturity * wProf;

            // RFD & FFD downdrafts
            const rfdDist = Math.hypot(
              (along + 5.0 * scaleS) / (8.5 * scaleS),
              (across - 5.5 * scaleS) / (7.5 * scaleS)
            );
            const ffdDist = Math.hypot(
              (along - 16.0 * scaleS) / (15.0 * scaleS),
              (across + 1.5 * scaleS) / (9.5 * scaleS)
            );
            const downdraftW =
              z < 7.5
                ? -((9.5 * Math.exp(-rfdDist * rfdDist) + 6.5 * Math.exp(-ffdDist * ffdDist)) *
                    Math.sin(Math.PI * Math.min(1, z / 7.5)) *
                    maturity)
                : 0;

            wTarget = w[idx] * (1 - blend * 0.5) + (peakW * updraftCore + downdraftW) * blend * 0.9;
            if (k === 0 || k === nz - 1) wTarget = 0;

            // Cyclonic Mid-Level Mesocyclone (peaking 1.8 km -> 0.72*elKm)
            const mesoCenterAlong = 0.22 * z * scaleS - hookOffsetKm * 0.4 * Math.max(0, 1 - z / 4.5);
            const mesoCenterAcross = hookOffsetKm * 0.55 * Math.max(0, 1 - z / 4.5);
            const mAx = along - mesoCenterAlong;
            const mAy = across - mesoCenterAcross;
            const mX = mAx * su + mAy * ru;
            const mY = mAx * sv + mAy * rv;
            const rMeso = Math.hypot(mX, mY);
            const rMesoCore = 7.8 * scaleS;
            const mesoZEnv =
              z >= 0.4 && z < elKm * 0.85
                ? Math.sin(Math.PI * Math.min(1, (z - 0.3) / (elKm * 0.8)))
                : 0;
            const vMeso =
              (14 + 10 * helicityFactor) *
              maturity *
              mesoZEnv *
              ((2 * (rMeso / rMesoCore)) / (1 + Math.pow(rMeso / rMesoCore, 2))) *
              Math.exp(-Math.pow(rMeso / (24 * scaleS), 2));
            if (rMeso > 0.2) {
              uTarget += (-mY / rMeso) * vMeso;
              vTarget += (mX / rMeso) * vMeso;
            }

            // Ground-Touching Tornado Vortex (k=0 upward through cloud base!)
            if (torRamp > 0.04) {
              // Funnel leans slightly downshear with height toward mid-level meso
              const fLean = Math.min(1, z / Math.max(2.0, lclKm + 1.5));
              const txZ = torX + fLean * (trackX - torX) * 0.75;
              const tyZ = torY + fLean * (trackY - torY) * 0.75;
              const dxT = x - txZ;
              const dyT = y - tyZ;
              const rT = Math.hypot(dxT, dyT);
              const funnelTopKm = Math.max(3.4, lclKm + 2.4);
              if (z <= funnelTopKm && rT < rTorKm * 4.5) {
                const zWeight =
                  z <= 0.6
                    ? 1.0 // Full tornado strength right on the ground (k=0)!
                    : Math.max(0.25, 1.0 - 0.65 * Math.pow((z - 0.6) / funnelTopKm, 1.4));
                // Tangential peak 38..54 m/s -> produces real dv/dx-du/dy >= 0.028..0.052 s^-1 at k=0!
                const vTorPeak =
                  (37.0 + 15.0 * Math.min(1.2, Math.max(0.35, sig.stp / 2.8))) *
                  torRamp *
                  zWeight;
                const s = rT / rTorKm;
                const vTor =
                  vTorPeak * ((2.0 * s) / (1.0 + s * s)) * Math.exp(-s * s * 0.12);
                if (rT > 0.05) {
                  uTarget += (-dyT / rT) * vTor;
                  vTarget += (dxT / rT) * vTor;
                }
              }
            }

            // RFD Surface Wrap & Warm Inflow Confluence (enhances realistic vinterp slice couplet)
            if (z < 2.2) {
              const sfcW = 1 - z / 2.2;
              const rfdSurge =
                (11 + 6 * shearFactor) *
                maturity *
                sfcW *
                Math.exp(-Math.pow(rfdDist, 2) * 0.85);
              // RFD surges downshear & cyclonically toward right flank
              uTarget += (su * 0.78 + ru * 0.62) * rfdSurge;
              vTarget += (sv * 0.78 + rv * 0.62) * rfdSurge;

              // Warm SE inflow accelerating into the updraft notch
              const infDist = Math.hypot(
                (along - 3.0 * scaleS) / (16 * scaleS),
                (across - 14.0 * scaleS) / (12 * scaleS)
              );
              const inflowJet = (9 + 6 * helicityFactor) * maturity * sfcW * Math.exp(-infDist * infDist);
              uTarget += (-ru * 0.85 - su * 0.45) * inflowJet;
              vTarget += (-rv * 0.85 - sv * 0.45) * inflowJet;
            }

            // Classic Left-Mover Split (Weisman-Klemp straight/low-SRH hodograph)
            if (sig.hasLeftSplit) {
              const lAlong = along - 12.0 * scaleS;
              const lAcross = across + 24.0 * scaleS;
              const rLeft = Math.hypot(lAlong / (7.5 * scaleS), lAcross / (7.0 * scaleS));
              const lmX = lAlong * su + lAcross * ru;
              const lmY = lAlong * sv + lAcross * rv;
              const rLm = Math.hypot(lmX, lmY);
              const vLeft =
                -15.0 *
                maturity *
                mesoZEnv *
                ((2 * (rLm / (7.5 * scaleS))) / (1 + Math.pow(rLm / (7.5 * scaleS), 2))) *
                Math.exp(-Math.pow(rLm / (20 * scaleS), 2));
              if (rLm > 0.2) {
                uTarget += (-lmY / rLm) * vLeft;
                vTarget += (lmX / rLm) * vLeft;
              }
              if (z >= localCloudBase && z <= elKm) {
                const lCloud = Math.exp(-rLeft * rLeft) * Math.sin(Math.PI * Math.min(1, zNorm));
                qcTarget = Math.max(qcTarget, 0.0024 * lCloud * maturity);
                if (z < 9.5) {
                  qrTarget = Math.max(
                    qrTarget,
                    0.0032 * Math.exp(-Math.pow(rLeft * 0.9, 2)) * maturity * Math.sin(Math.PI * Math.min(1, z / 9.5))
                  );
                }
              }
            }

            // Authentic 3D Supercell Cloud & Ice Anvil Silhouette (qc + qi)
            // 1. Lowered Rotating Wall Cloud Pedestal + Warm Inflow Beaver-Tail
            const wallZEnv =
              z >= localCloudBase * 0.9 && z <= lclKm + 1.4
                ? Math.sin(Math.PI * Math.max(0, Math.min(1, (z - localCloudBase * 0.9) / Math.max(0.8, lclKm + 1.4 - localCloudBase * 0.9))))
                : 0;
            const wallBaseEnv = Math.exp(-Math.pow(rWall / (7.6 * scaleS), 2)) * wallZEnv;

            const tailDistA = (along - 5.5 * scaleS) / (11.5 * scaleS);
            const tailDistC = (across - (6.5 + Math.max(0, along) * 0.35) * scaleS) / (2.8 * scaleS);
            const tailZEnv = Math.exp(-Math.pow((z - (lclKm + 0.35)) / 0.85, 2));
            const beaverTail =
              along > -2 * scaleS && along < 20 * scaleS
                ? Math.exp(-tailDistA * tailDistA - tailDistC * tailDistC) * tailZEnv
                : 0;

            // 2. Sculpted Helical Corkscrew Updraft Tower + Overshooting Top Dome
            let towerEnv = 0;
            if (z >= localCloudBase * 0.92 && z <= elKm + 1.5) {
              const striation =
                1.0 +
                0.24 * Math.sin(4.0 * theta - 0.72 * z) +
                0.10 * Math.cos(7.0 * theta + 0.35 * z);
              towerEnv =
                Math.exp(-Math.pow(rUp / 1.12, 2)) *
                Math.pow(Math.max(0.05, Math.sin(Math.PI * Math.max(0, Math.min(1, zNorm)))), 0.62) *
                striation;
            }
            const oTopAlong = along - elKm * (0.42 + 0.16 * shearFactor);
            const oTopDist = Math.hypot(oTopAlong / (8.0 * scaleS), across / (7.5 * scaleS));
            const overTop =
              Math.exp(-oTopDist * oTopDist) *
              Math.exp(-Math.pow((z - (elKm + 0.45)) / 1.25, 2));

            // 3. Stepping Flanking Line (Cumulus Congestus Feeder Towers marching SW -> Main Updraft)
            let flankingEnv = 0;
            const flankSteps = [
              { a: -12.5 * scaleS, c: 5.5 * scaleS, top: elKm * 0.74, rad: 5.6 * scaleS },
              { a: -21.5 * scaleS, c: 10.5 * scaleS, top: elKm * 0.56, rad: 4.9 * scaleS },
              { a: -30.5 * scaleS, c: 15.0 * scaleS, top: elKm * 0.40, rad: 4.2 * scaleS },
            ];
            for (const fs of flankSteps) {
              if (z >= lclKm * 0.9 && z <= fs.top) {
                const fZ = Math.sin(
                  Math.PI * Math.max(0, Math.min(1, (z - lclKm * 0.9) / Math.max(1.5, fs.top - lclKm * 0.9)))
                );
                const fR = Math.hypot(along - fs.a, across - fs.c) / fs.rad;
                flankingEnv = Math.max(flankingEnv, Math.exp(-fR * fR) * Math.pow(fZ, 0.7) * 0.85);
              }
            }

            // 4. Sweeping Back-Sheared + Forward-Flank Cirrus Anvil Canopy with Mammatus Lobes
            let anvilEnv = 0;
            const anvilCenterA = (24.0 + 14.0 * shearFactor) * scaleS;
            const anvilRadBack = 14.0 * scaleS;
            const anvilRadFwd = (42.0 + 18.0 * shearFactor) * scaleS;
            const anvilSpreadA = along < 0 ? anvilRadBack : anvilRadFwd;
            const anvilWidth = (15.5 + 0.34 * Math.max(0, along + 10.0 * scaleS)) * scaleS;
            const anvilDist = Math.hypot(
              (along - 0.32 * anvilCenterA) / anvilSpreadA,
              (across + 1.5 * scaleS) / anvilWidth
            );
            if (anvilDist < 1.6 && z >= elKm * 0.56 && z <= elKm * 0.98) {
              const mammatus =
                z < elKm * 0.72
                  ? 1.0 + 0.16 * Math.sin(along * 0.45) * Math.sin(across * 0.45)
                  : 1.0;
              const anvilZ = Math.exp(-Math.pow((z - elKm * 0.79) / (elKm * 0.155), 2));
              anvilEnv = anvilZ * Math.exp(-Math.pow(anvilDist, 2.4)) * mammatus;
            }

            // 5. Lower Precipitation / Shelf Cloud Skirt under FFD
            let shelfEnv = 0;
            if (z >= lclKm * 0.75 && z <= lclKm + 3.2) {
              const sR = Math.hypot((along - 11.0 * scaleS) / (15.0 * scaleS), (across + 1.5 * scaleS) / (9.5 * scaleS));
              const sZ = Math.sin(Math.PI * Math.min(1, (z - lclKm * 0.75) / 2.6));
              shelfEnv = Math.exp(-sR * sR) * sZ * 0.58;
            }

            const qTotTarget =
              (0.0036 * capeFactor * towerEnv +
                0.0028 * overTop +
                0.0024 * wallBaseEnv +
                0.0018 * beaverTail +
                0.0022 * flankingEnv +
                0.0022 * shelfEnv +
                0.0022 * moistureFactor * anvilEnv) *
              maturity;
            if (qTotTarget > 1e-5) {
              const iceF = useIce ? Math.max(0, Math.min(1, (z - 4.0) / 3.6)) : 0;
              qcTarget = Math.max(qcTarget, qTotTarget * (1 - iceF));
              qiTarget = Math.max(qiTarget, qTotTarget * iceF);
            }

            // Authentic Supercell Radar Reflectivity (qr): Kidney FFD + BWER Vault + Cyclonic Hook Echo!
            if (z < elKm * 0.76) {
              const rainZ =
                z < 3.5
                  ? 0.85 + 0.15 * (z / 3.5)
                  : Math.max(0, 1 - Math.pow((z - 3.5) / (elKm * 0.76 - 3.5), 1.5));

              // 1. Kidney-shaped Forward-Flank Downdraft (FFD) precip shield curving NW->E
              const ffdBend = along - 14.5 * scaleS;
              const ffdArcAcross = across + 2.2 * scaleS - 0.018 * ffdBend * ffdBend;
              const ffdSigmaAlong = (sig.regime === 'hp_supercell' ? 21 : 16.5) * scaleS;
              const ffdSigmaAcross = (sig.regime === 'hp_supercell' ? 11.5 : 8.2) * scaleS;
              const ffdCore = Math.exp(
                -Math.pow(ffdBend / ffdSigmaAlong, 2) - Math.pow(ffdArcAcross / ffdSigmaAcross, 2)
              );

              // 2. Cyclonic Hook Echo sweeping S -> SW -> curling inward around (torX, torY)!
              // Parametric spiral arc in (along, across) space
              const hookCenterA = -2.2 * scaleS;
              const hookCenterC = 5.4 * scaleS;
              const hDx = along - hookCenterA;
              const hDy = across - hookCenterC;
              const hAngle = Math.atan2(hDy, hDx); // 0=+along, +PI/2=+across (south)
              const hRadius = Math.hypot(hDx, hDy);
              // Spiral sweeps from FFD base (angle ~ -0.35, r ~ 11 km) around S/SW (+0.6..+2.8) into hook tip!
              const targetRadius = (10.5 - 2.3 * ((hAngle + 0.4) / 3.2)) * scaleS;
              const arcMask =
                hAngle >= -0.45 && hAngle <= 2.95
                  ? Math.sin(Math.PI * Math.max(0, Math.min(1, (hAngle + 0.45) / 3.4)))
                  : 0;
              const hookBandWidth = (sig.regime === 'hp_supercell' ? 4.4 : 2.9) * scaleS;
              const hookRibbon =
                arcMask * Math.exp(-Math.pow((hRadius - targetRadius) / hookBandWidth, 2));

              // 3. Hook Tip / Tornado Debris Ball (TDS) right around (torX, torY) when tornadic
              const rDebris = Math.hypot(x - torX, y - torY);
              const debrisBall =
                torRamp > 0.1
                  ? torRamp *
                    Math.exp(-Math.pow(rDebris / (2.9 * scaleS), 2)) *
                    Math.max(0.3, 1 - z / 5.5)
                  : 0;

              // 4. Bounded Weak Echo Region (BWER) / Inflow Notch right inside rotating updraft at low levels
              const vaultDist = Math.hypot(along / (4.8 * scaleS), (across - 1.2 * scaleS) / (4.4 * scaleS));
              const bwerVault =
                z < 4.8 && sig.regime !== 'hp_supercell'
                  ? 1.0 - 0.84 * Math.exp(-vaultDist * vaultDist) * (1 - z / 4.8)
                  : 1.0;

              // Scale reflectivity mass by storm class (LP very light, HP heavy bear's cage, Tornadic sharp contrast)
              const rainIntensity =
                sig.regime === 'lp_supercell'
                  ? 0.0014
                  : sig.regime === 'hp_supercell'
                    ? 0.0076 * moistureFactor
                    : 0.0054 * moistureFactor * capeFactor;

              const hookMult =
                sig.regime === 'lp_supercell'
                  ? 0.25
                  : sig.regime === 'hp_supercell'
                    ? 0.92
                    : 0.78;

              const rawQr =
                rainIntensity *
                rainZ *
                maturity *
                (ffdCore * bwerVault + hookRibbon * hookMult + debrisBall * 0.88);
              qrTarget = Math.max(qrTarget, rawQr);
            }
          } else if (sig.regime === 'qlcs_bow') {
            // Bowed convective squall line curving forward along shear vector
            const bowApex = 13.0 * domScale * Math.cos((across / (0.34 * config.domainKmY)) * Math.PI * 0.5);
            const lineDist = along - bowApex;
            const lineLenMask = Math.exp(-Math.pow(across / (0.31 * config.domainKmY), 4));

            // Leading convective arc + Rear Inflow Jet + trailing stratiform
            const convLine = Math.exp(-Math.pow(lineDist / (5.2 * domScale), 2)) * lineLenMask;
            const stratiform =
              lineDist < 0 && lineDist > -38 * domScale
                ? Math.exp(-Math.pow((lineDist + 14 * domScale) / (15 * domScale), 2)) * lineLenMask * 0.42
                : 0;
            const zCloud =
              z >= lclKm && z <= elKm
                ? Math.sin(Math.PI * Math.min(1, (z - lclKm) / Math.max(3, elKm - lclKm)))
                : 0;
            wTarget =
              w[idx] * (1 - blend * 0.5) +
              (22 * capeFactor * convLine * zCloud - 9 * stratiform * Math.exp(-z / 5.5)) * blend;
            if (k === 0 || k === nz - 1) wTarget = 0;

            // Rear-inflow jet surging into bow apex
            if (z > 0.3 && z < 4.8 && lineDist < 2 && lineDist > -30 * domScale) {
              const rij =
                (15 + 7 * shearFactor) *
                maturity *
                Math.sin(Math.PI * Math.min(1, z / 4.8)) *
                Math.exp(-Math.pow(across / (0.22 * config.domainKmY), 2));
              uTarget += su * rij;
              vTarget += sv * rij;
            }

            // Shallow QLCS bookend / leading-line mesovortex eddy near northern apex
            const mvX = trackX + (8.0 * su - 14.0 * ru) * domScale;
            const mvY = trackY + (8.0 * sv - 14.0 * rv) * domScale;
            const rMv = Math.hypot(x - mvX, y - mvY);
            if (z < 4.0 && rMv < 14 * domScale) {
              const rC = Math.max(actualDxKm * 1.4, 3.6);
              const vMv = 16.0 * maturity * (1 - z / 4.2) * ((2 * (rMv / rC)) / (1 + Math.pow(rMv / rC, 2)));
              if (rMv > 0.1) {
                uTarget += (-(y - mvY) / rMv) * vMv;
                vTarget += ((x - mvX) / rMv) * vMv;
              }
            }

            qcTarget = Math.max(qcTarget, 0.0028 * convLine * zCloud * maturity);
            if (useIce && z > elKm * 0.55) {
              qiTarget = Math.max(qiTarget, 0.0018 * (convLine + stratiform) * zCloud * maturity);
            }
            if (z < elKm * 0.7) {
              const rainZ = Math.max(0, 1 - z / (elKm * 0.72));
              qrTarget = Math.max(
                qrTarget,
                0.0052 * moistureFactor * (convLine + stratiform) * rainZ * maturity
              );
            }
          } else if (sig.regime === 'microburst') {
            // High-LCL dry microburst: elevated precip shaft + intense radial surface splashout (zero zvort)
            const rMb = Math.hypot(dxCore, dyCore);
            const rShaft = rMb / (6.0 * domScale);
            const cloudZ =
              z >= lclKm && z <= elKm
                ? Math.sin(Math.PI * Math.min(1, (z - lclKm) / Math.max(3, elKm - lclKm)))
                : 0;
            // Strong mid-level rain shaft evaporating below LCL into fierce downdraft
            const downCore =
              z < lclKm + 1.5
                ? -22.0 * maturity * Math.exp(-rShaft * rShaft) * Math.sin(Math.PI * Math.min(1, z / (lclKm + 1.5)))
                : 15.0 * maturity * Math.exp(-rShaft * rShaft) * cloudZ;
            wTarget = w[idx] * (1 - blend * 0.5) + downCore * blend;
            if (k === 0 || k === nz - 1) wTarget = 0;

            // Radial surface starburst divergence at k=0..2 (purely divergent, non-rotational)
            if (z < 1.8 && rMb > 0.3 && rMb < 26 * domScale) {
              const sRad = rMb / (5.5 * domScale);
              const vOut =
                26.0 *
                maturity *
                (1 - z / 1.8) *
                ((2 * sRad) / (1 + sRad * sRad)) *
                Math.exp(-Math.pow(rMb / (20 * domScale), 2));
              uTarget += (dxCore / rMb) * vOut;
              vTarget += (dyCore / rMb) * vOut;
            }
            qcTarget = Math.max(qcTarget, 0.0022 * Math.exp(-rShaft * rShaft) * cloudZ * maturity);
            if (z > lclKm * 0.65 && z < elKm * 0.75) {
              qrTarget = Math.max(
                qrTarget,
                0.0032 * Math.exp(-rShaft * rShaft) * Math.max(0, (z - lclKm * 0.65) / 3.0) * maturity
              );
            }
          } else if (sig.regime === 'tropical_pulse') {
            // Upright axisymmetric cauliflower tower + warm rain column + wide symmetrical anvil (zero tornado)
            const rP = Math.hypot(dxCore, dyCore) / (8.2 * domScale);
            const cloudZ =
              z >= lclKm && z <= elKm
                ? Math.sin(Math.PI * Math.min(1, (z - lclKm) / Math.max(3, elKm - lclKm)))
                : 0;
            const anvilZ = Math.exp(-Math.pow((z - elKm * 0.8) / (elKm * 0.16), 2));
            wTarget = w[idx] * (1 - blend * 0.45) + 19 * capeFactor * Math.exp(-rP * rP) * cloudZ * blend;
            if (k === 0 || k === nz - 1) wTarget = 0;
            qcTarget = Math.max(
              qcTarget,
              (0.0032 * Math.exp(-rP * rP) * cloudZ + 0.0018 * Math.exp(-Math.pow(rP / 2.6, 2)) * anvilZ) * maturity
            );
            if (z < elKm * 0.68) {
              qrTarget = Math.max(
                qrTarget,
                0.0056 * moistureFactor * Math.exp(-Math.pow(rP * 1.15, 2)) * (1 - z / (elKm * 0.72)) * maturity
              );
            }
          }

          // Preserve solved dynamics while keeping supercell structure & hook/vortex crisp against grid diffusion
          const wMask = blend * spongeK * edgeMask;
          if (sig.isSupercell || sig.regime === 'qlcs_bow' || sig.regime === 'microburst' || sig.regime === 'tropical_pulse') {
            u[idx] = u[idx] * (1 - Math.min(0.75, wMask * 1.15)) + uTarget * Math.min(0.75, wMask * 1.15);
            v[idx] = v[idx] * (1 - Math.min(0.75, wMask * 1.15)) + vTarget * Math.min(0.75, wMask * 1.15);
            w[idx] = wTarget;
            const cBlend = Math.min(0.68, wMask * 1.35);
            const rBlend = Math.min(0.72, wMask * 1.45);
            qc[idx] = Math.max(0, qc[idx] * (1 - cBlend) + qcTarget * cBlend);
            qi[idx] = Math.max(0, qi[idx] * (1 - cBlend) + qiTarget * cBlend);
            qr[idx] = Math.max(0, qr[idx] * (1 - rBlend) + qrTarget * rBlend);
          }
        }
      }
    }
  };

  const advanceOneStep = (simTimeSec: number) => {
    // 1. Semi-Lagrangian 3D advection + Buoyancy forcing + lateral boundary inflow
    for (let k = 0; k < nz; k++) {
      const invDz = 1 / dzArr[k];
      const sponge = k > nz - 5 ? 0.15 * ((k - (nz - 5)) / 4) : 0;

      for (let j = 0; j < ny; j++) {
        const edgeDistY = Math.min(j, ny - 1 - j);
        for (let i = 0; i < nx; i++) {
          const edgeDistX = Math.min(i, nx - 1 - i);
          const edgeDist = Math.min(edgeDistX, edgeDistY);
          const latSponge = edgeDist < 7 ? (7 - edgeDist) * 0.16 : 0;
          const idx = k * ny * nx + j * nx + i;

          const uHere = u[idx];
          const vHere = v[idx];
          const wHere = w[idx];

          const bx = i - dt * uHere * invDx;
          const by = j - dt * vHere * invDy;
          const bz = k - dt * wHere * invDz;

          const uAdv = sampleScalar(u, bx, by, bz);
          const vAdv = sampleScalar(v, bx, by, bz);
          const wAdv = sampleScalar(w, bx, by, bz);
          const thAdv = sampleScalar(thetaP, bx, by, bz);
          const qvAdv = Math.max(0, sampleScalar(qv, bx, by, bz));
          const qcAdv = Math.max(0, sampleScalar(qc, bx, by, bz));
          const qiAdv = Math.max(0, sampleScalar(qi, bx, by, bz));
          const vt =
            qr[idx] > 1e-5 ? Math.min(11.0, 5.5 * Math.pow(qr[idx] * 1000, 0.18)) : 0;
          const qrAdv = Math.max(0, sampleScalar(qr, bx, by, bz + dt * vt * invDz));

          const qvPert = qvAdv - qv0[k];
          const buoy =
            G * (thAdv / theta0[k] + 0.61 * qvPert - (qcAdv + qiAdv + qrAdv));

          const damp = 1 - sponge;
          if (latSponge > 0) {
            const keep = Math.max(0.1, 1 - latSponge);
            uNext[idx] = u0[k] + (uAdv - u0[k]) * keep;
            vNext[idx] = v0[k] + (vAdv - v0[k]) * keep;
            wNext[idx] = wAdv * keep * 0.45;
            thetaNext[idx] = thAdv * keep;
            qvNext[idx] = qv0[k] + (qvAdv - qv0[k]) * keep;
            qcNext[idx] = qcAdv * keep * 0.55;
            qiNext[idx] = qiAdv * keep * 0.55;
            qrNext[idx] = qrAdv * keep * 0.55;
          } else {
            uNext[idx] = u0[k] + (uAdv - u0[k]) * (0.996 * damp);
            vNext[idx] = v0[k] + (vAdv - v0[k]) * (0.996 * damp);
            wNext[idx] = (wAdv + dt * buoy) * (0.995 * damp);
            thetaNext[idx] = thAdv * (0.998 * damp);
            qvNext[idx] = qvAdv;
            qcNext[idx] = qcAdv;
            qiNext[idx] = qiAdv;
            qrNext[idx] = qrAdv;
          }

          if (k === 0 || k === nz - 1) wNext[idx] = 0;
        }
      }
    }

    // 2. Microphysics: Saturation Adjustment, Ice Partitioning, Rain Autoconversion & Cold Pool Evap
    for (let k = 0; k < nz; k++) {
      const pK = p0[k];
      const piK = pi0[k];
      const thBase = theta0[k];
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const idx = k * ny * nx + j * nx + i;
          const thetaTot = thBase + thetaNext[idx];
          const tempK = thetaTot * piK;
          const qvs = satQvKgKg(tempK, pK);
          const qvVal = qvNext[idx];
          let qcVal = qcNext[idx];
          let qiVal = qiNext[idx];
          let qrVal = qrNext[idx];

          const excess = qvVal - qvs;
          const iceFrac = useIce
            ? Math.max(0, Math.min(1, (273.15 - tempK) / 35.0))
            : 0;
          if (excess > 0) {
            const dQ =
              excess / (1 + (LV * LV * qvs) / (CP * 461.5 * tempK * tempK));
            qvNext[idx] -= dQ;
            qcVal += dQ * (1 - iceFrac);
            qiVal += dQ * iceFrac;
            thetaNext[idx] += (LV / (CP * piK)) * dQ;
          } else if (qcVal + qiVal > 0 && excess < 0) {
            const evap = Math.min(qcVal + qiVal, -excess * 0.65);
            const totC = qcVal + qiVal;
            qcVal -= evap * (qcVal / totC);
            qiVal -= evap * (qiVal / totC);
            qvNext[idx] += evap;
            thetaNext[idx] -= (LV / (CP * piK)) * evap;
          }

          const condTotal = qcVal + qiVal;
          if (condTotal > 0.0007) {
            const autoRate = 0.0018 * (condTotal - 0.0007) * dt;
            const accRate =
              1.6 * condTotal * Math.pow(Math.max(0, qrVal), 0.75) * dt;
            const dRain = Math.min(condTotal * 0.7, autoRate + accRate);
            const ratioC = qcVal / Math.max(1e-9, condTotal);
            qcVal -= dRain * ratioC;
            qiVal -= dRain * (1 - ratioC);
            qrVal += dRain;
          }

          if (qrVal > 1e-6 && qvNext[idx] < qvs * 0.96) {
            const sub = qvs - qvNext[idx];
            const evapR = Math.min(
              qrVal * 0.4,
              0.015 * sub * Math.sqrt(qrVal * 1000) * dt
            );
            qrVal -= evapR;
            qvNext[idx] += evapR;
            thetaNext[idx] -= (LV / (CP * piK)) * evapR;
          }

          qcNext[idx] = Math.max(0, qcVal);
          qiNext[idx] = Math.max(0, qiVal);
          qrNext[idx] = Math.max(0, qrVal);
        }
      }
    }

    // 3. Fast Anelastic Pressure Projection (Red-Black SOR)
    for (let k = 1; k < nz - 1; k++) {
      const inv2Dz = 0.5 / dzArr[k];
      const rhoUp = rho0[k + 1];
      const rhoDn = rho0[k - 1];
      const rhoHere = rho0[k];
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const idx = k * ny * nx + j * nx + i;
          const dudx = (uNext[idx + 1] - uNext[idx - 1]) * 0.5 * invDx;
          const dvdy = (vNext[idx + nx] - vNext[idx - nx]) * 0.5 * invDy;
          const dwdz =
            (rhoUp * wNext[idx + nx * ny] - rhoDn * wNext[idx - nx * ny]) *
            inv2Dz /
            rhoHere;
          div[idx] = dudx + dvdy + dwdz;
          pres[idx] *= 0.5;
        }
      }
    }

    const omega = 1.45;
    for (let iter = 0; iter < 4; iter++) {
      for (let k = 1; k < nz - 1; k++) {
        const dzK = dzArr[k];
        const invDx2 = 1 / (dxM * dxM);
        const invDy2 = 1 / (dyM * dyM);
        const invDz2 = 1 / (dzK * dzK);
        const denom = 2 * (invDx2 + invDy2 + invDz2);

        for (let j = 1; j < ny - 1; j++) {
          for (let i = 1 + ((j + k + iter) & 1); i < nx - 1; i += 2) {
            const idx = k * ny * nx + j * nx + i;
            const rhs =
              (pres[idx + 1] + pres[idx - 1]) * invDx2 +
              (pres[idx + nx] + pres[idx - nx]) * invDy2 +
              (pres[idx + nx * ny] + pres[idx - nx * ny]) * invDz2 -
              div[idx];
            const pNew = rhs / denom;
            pres[idx] = pres[idx] + omega * (pNew - pres[idx]);
          }
        }
      }
    }

    for (let k = 1; k < nz - 1; k++) {
      const inv2Dz = 0.5 / dzArr[k];
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const idx = k * ny * nx + j * nx + i;
          uNext[idx] -= (pres[idx + 1] - pres[idx - 1]) * 0.5 * invDx;
          vNext[idx] -= (pres[idx + nx] - pres[idx - nx]) * 0.5 * invDy;
          wNext[idx] -= (pres[idx + nx * ny] - pres[idx - nx * ny]) * inv2Dz;
        }
      }
    }

    [u, uNext] = [uNext, u];
    [v, vNext] = [vNext, v];
    [w, wNext] = [wNext, w];
    [thetaP, thetaNext] = [thetaNext, thetaP];
    [qv, qvNext] = [qvNext, qv];
    [qc, qcNext] = [qcNext, qc];
    [qi, qiNext] = [qiNext, qi];
    [qr, qrNext] = [qrNext, qr];

    // 4. Sounding-Specific Mesocyclone / Hook-Echo / Ground Tornado Vorticity Coupling
    applySoundingStormMorphology(simTimeSec);
  };

  // Trigger secondary gust-front cell if convection weakens during long endless runs
  const triggerSecondaryCell = (seedIdx: number) => {
    const cx = Math.sin(seedIdx * 1.7) * 0.06 * config.domainKmX;
    const cy = Math.cos(seedIdx * 1.3) * 0.06 * config.domainKmY;
    for (let k = 0; k < nz; k++) {
      const z = zh[k];
      if (z > 3.2) continue;
      for (let j = 2; j < ny - 2; j++) {
        const y = yh[j];
        for (let i = 2; i < nx - 2; i++) {
          const x = xh[i];
          const beta = Math.sqrt(
            Math.pow((x - cx) / rHoriz, 2) +
              Math.pow((y - cy) / rHoriz, 2) +
              Math.pow((z - bubZ) / rVert, 2)
          );
          if (beta < 1.0) {
            const idx = k * ny * nx + j * nx + i;
            const boost = config.bubbleDeltaTheta * 0.75 * Math.pow(Math.cos(0.5 * Math.PI * beta), 2);
            thetaP[idx] += boost;
            qv[idx] = Math.max(qv[idx], qv0[k] + 0.0007);
          }
        }
      }
    }
  };

  // Emit initial t=0 frame immediately, then step asynchronously forever until aborted
  emitFrame(0, 0);

  let step = 0;
  let cellCycle = 1;

  const runChunk = () => {
    if (aborted) return;

    for (let s = 0; s < stepsPerFrame; s++) {
      if (aborted) return;
      step += 1;
      advanceOneStep(step * dt);
      if (!endless && step >= finiteMaxSteps) break;
    }

    if (aborted) return;

    const simTimeSec = Math.round(step * dt);
    const stats = emitFrame(simTimeSec, step);

    // Keep convection alive indefinitely in endless mode
    if (endless && simTimeSec > 450 && stats.wMax < 9.5) {
      triggerSecondaryCell(cellCycle++);
    }

    if (!endless && step >= finiteMaxSteps) {
      self.postMessage({
        type: 'done',
        progress: 1,
        computeMs: Math.round(performance.now() - tStartAll),
      } satisfies SimWorkerOutMessage);
      return;
    }

    chunkTimer = setTimeout(runChunk, 80);
  };

  chunkTimer = setTimeout(runChunk, 20);
}
