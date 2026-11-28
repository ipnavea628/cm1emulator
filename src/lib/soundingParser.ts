import type { SoundingIndices, SoundingLevel, SoundingProfile } from '../types/cm1';

const RD = 287.04;
const RV = 461.5;
const CP = 1005.7;
const G = 9.80665;
const LV = 2.501e6;
const P0 = 1000.0;
const EPS = RD / RV;

/** Bolton (1980) saturation vapor pressure in hPa for T in Celsius */
export function satVaporPressureHpa(tempC: number): number {
  return 6.112 * Math.exp((17.67 * tempC) / (tempC + 243.5));
}

/** Mixing ratio in g/kg from vapor pressure e (hPa) and total pressure p (hPa) */
export function mixingRatioGkg(eHpa: number, pHpa: number): number {
  const denom = Math.max(1.0, pHpa - eHpa);
  return 1000.0 * EPS * (eHpa / denom);
}

/** Dewpoint (C) from mixing ratio qv (g/kg) and pressure p (hPa) */
export function dewpointFromQv(qvGkg: number, pHpa: number): number {
  const w = Math.max(1e-6, qvGkg * 0.001);
  const e = Math.max(1e-4, (w * pHpa) / (EPS + w));
  const lnRatio = Math.log(e / 6.112);
  return (243.5 * lnRatio) / (17.67 - lnRatio);
}

/** Temperature (C) from potential temperature theta (K) and pressure (hPa) */
export function tempCFromTheta(thetaK: number, pHpa: number): number {
  return thetaK * Math.pow(pHpa / P0, RD / CP) - 273.15;
}

/** Potential temperature (K) from T (C) and pressure (hPa) */
export function thetaFromTempC(tempC: number, pHpa: number): number {
  return (tempC + 273.15) * Math.pow(P0 / pHpa, RD / CP);
}

function windFromUV(u: number, v: number): { wdirDeg: number; wspdKts: number } {
  const spdMs = Math.sqrt(u * u + v * v);
  const wspdKts = spdMs * 1.94384;
  let dir = (Math.atan2(-u, -v) * 180) / Math.PI;
  if (dir < 0) dir += 360;
  return { wdirDeg: dir, wspdKts };
}

function uvFromWind(wdirDeg: number, wspdKts: number): { uMs: number; vMs: number } {
  const spdMs = wspdKts / 1.94384;
  const rad = (wdirDeg * Math.PI) / 180;
  return {
    uMs: -spdMs * Math.sin(rad),
    vMs: -spdMs * Math.cos(rad),
  };
}

/**
 * Computes CAPE, CIN, LCL, LFC, EL, Bulk Shear, Bunkers SRH, and STP
 */
export function computeSoundingIndices(levels: SoundingLevel[]): SoundingIndices {
  if (levels.length < 3) {
    return {
      sbcape: 0,
      sbcin: 0,
      lclM: 0,
      lfcM: null,
      elM: null,
      shear06Ms: 0,
      shear01Ms: 0,
      srh01: 0,
      srh03: 0,
      stp: 0,
      bunkersRightU: 10,
      bunkersRightV: 5,
    };
  }

  const sfc = levels[0];
  const zSfc = sfc.zM;
  const tSfcK = sfc.tempC + 273.15;
  const tdSfcK = sfc.dewpointC + 273.15;

  // Bolton (1980) LCL temperature
  const tLclK =
    1 / (1 / (tdSfcK - 56) + Math.log(tSfcK / tdSfcK) / 800) + 56;
  const pLcl = sfc.pressureHpa * Math.pow(tLclK / tSfcK, CP / RD);
  const lclM = Math.max(50, ((tSfcK - tLclK) / 0.00976));

  // Surface parcel ascent interpolated every 100 m AGL up to top
  const maxZ = levels[levels.length - 1].zM;
  const dz = 100;
  let tParcelK = tSfcK;
  let pParcel = sfc.pressureHpa;
  const qvSfc = sfc.qvGkg * 0.001;

  let sbcape = 0;
  let sbcin = 0;
  let lfcM: number | null = null;
  let elM: number | null = null;

  const interpEnv = (zTarget: number) => {
    for (let i = 0; i < levels.length - 1; i++) {
      if (zTarget >= levels[i].zM && zTarget <= levels[i + 1].zM) {
        const f =
          (zTarget - levels[i].zM) / Math.max(1e-3, levels[i + 1].zM - levels[i].zM);
        return {
          p: levels[i].pressureHpa * (1 - f) + levels[i + 1].pressureHpa * f,
          tC: levels[i].tempC * (1 - f) + levels[i + 1].tempC * f,
          qv: (levels[i].qvGkg * (1 - f) + levels[i + 1].qvGkg * f) * 0.001,
          u: levels[i].uMs * (1 - f) + levels[i + 1].uMs * f,
          v: levels[i].vMs * (1 - f) + levels[i + 1].vMs * f,
        };
      }
    }
    const last = levels[levels.length - 1];
    return {
      p: last.pressureHpa,
      tC: last.tempC,
      qv: last.qvGkg * 0.001,
      u: last.uMs,
      v: last.vMs,
    };
  };

  for (let z = zSfc + dz; z <= Math.min(maxZ, zSfc + 17000); z += dz) {
    const env = interpEnv(z);
    pParcel = env.p;
    const zAgl = z - zSfc;

    let qvParcel = qvSfc;
    if (zAgl <= lclM) {
      tParcelK = tSfcK - (G / CP) * zAgl;
    } else {
      // Moist adiabatic step
      const es = satVaporPressureHpa(tParcelK - 273.15);
      const rs = EPS * (es / Math.max(10, pParcel - es));
      qvParcel = Math.min(qvSfc, rs);
      const gammaM =
        (G / CP) *
        ((1 + (LV * rs) / (RD * tParcelK)) /
          (1 + (LV * LV * rs * EPS) / (CP * RD * tParcelK * tParcelK)));
      tParcelK -= gammaM * dz;
    }

    const tvParcel = tParcelK * (1 + 0.61 * qvParcel);
    const tvEnv = (env.tC + 273.15) * (1 + 0.61 * env.qv);
    const buoy = (G * (tvParcel - tvEnv)) / tvEnv;

    if (buoy > 0) {
      sbcape += buoy * dz;
      if (lfcM === null && zAgl >= lclM * 0.8) lfcM = zAgl;
      elM = zAgl;
    } else if (lfcM === null && zAgl < 6000) {
      sbcin += buoy * dz; // negative
    }
  }

  // Wind shear & Bunkers right-mover storm motion
  const windAtAgl = (agl: number) => {
    const e = interpEnv(zSfc + agl);
    return { u: e.u, v: e.v };
  };

  const w0 = windAtAgl(10);
  const w1 = windAtAgl(1000);
  const w6 = windAtAgl(6000);

  const shear06Ms = Math.hypot(w6.u - w0.u, w6.v - w0.v);
  const shear01Ms = Math.hypot(w1.u - w0.u, w1.v - w0.v);

  // 0-6 km mean wind
  let meanU = 0;
  let meanV = 0;
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const w = windAtAgl((i / steps) * 6000);
    meanU += w.u;
    meanV += w.v;
  }
  meanU /= steps + 1;
  meanV /= steps + 1;

  // Bunkers 7.5 m/s perpendicular to 0-6 km shear vector (right mover)
  const su = w6.u - w0.u;
  const sv = w6.v - w0.v;
  const smag = Math.max(0.1, Math.hypot(su, sv));
  const bunkersRightU = meanU + (7.5 * sv) / smag;
  const bunkersRightV = meanV - (7.5 * su) / smag;

  // SRH integration
  const computeSrh = (topAgl: number) => {
    let srh = 0;
    const n = 20;
    let prev = windAtAgl(0);
    for (let i = 1; i <= n; i++) {
      const curr = windAtAgl((i / n) * topAgl);
      const u1 = prev.u - bunkersRightU;
      const v1 = prev.v - bunkersRightV;
      const u2 = curr.u - bunkersRightU;
      const v2 = curr.v - bunkersRightV;
      srh += u2 * v1 - u1 * v2;
      prev = curr;
    }
    return srh;
  };

  const srh01 = computeSrh(1000);
  const srh03 = computeSrh(3000);

  const capeTerm = sbcape / 1500;
  const lclTerm = Math.max(0, Math.min(1, (2000 - lclM) / 1000));
  const srhTerm = Math.max(0, srh01 / 150);
  const shearTerm = Math.min(1.5, Math.max(0, shear06Ms / 20));
  const cinTerm = sbcin > -50 ? 1 : Math.max(0, (200 + sbcin) / 150);
  const stp = Math.max(0, capeTerm * lclTerm * srhTerm * shearTerm * cinTerm);

  return {
    sbcape: Math.round(sbcape),
    sbcin: Math.round(sbcin),
    lclM: Math.round(lclM),
    lfcM: lfcM !== null ? Math.round(lfcM) : null,
    elM: elM !== null ? Math.round(elM) : null,
    shear06Ms: Number(shear06Ms.toFixed(1)),
    shear01Ms: Number(shear01Ms.toFixed(1)),
    srh01: Math.round(srh01),
    srh03: Math.round(srh03),
    stp: Number(stp.toFixed(2)),
    bunkersRightU,
    bunkersRightV,
  };
}

/**
 * Parses either a SHARPpy (%TITLE% / %RAW% / %END%) sounding file
 * OR a CM1 input_sounding file (sfc_p sfc_theta sfc_qv + z theta qv u v).
 */
export function parseSoundingFile(text: string, fileName = 'sounding'): SoundingProfile {
  const trimmed = text.trim();
  const upper = trimmed.toUpperCase();

  if (upper.includes('%RAW%') || upper.includes('HGHT') || upper.includes('DWPT')) {
    return parseSharppySounding(trimmed, fileName);
  }
  return parseCM1Sounding(trimmed, fileName);
}

function parseSharppySounding(text: string, fileName: string): SoundingProfile {
  const lines = text.split(/\r?\n/);
  let title = fileName;
  let inRaw = false;
  let sawRawTag = false;
  const levels: SoundingLevel[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.toUpperCase().startsWith('%TITLE%')) {
      const nextLine = lines[i + 1]?.trim();
      if (nextLine && !nextLine.startsWith('%')) title = nextLine;
      continue;
    }
    if (line.toUpperCase().startsWith('%RAW%')) {
      inRaw = true;
      sawRawTag = true;
      continue;
    }
    if (line.toUpperCase().startsWith('%END%')) {
      inRaw = false;
      continue;
    }
    if (sawRawTag && !inRaw) continue;
    if (line.startsWith('-') || /^[a-zA-Z%]/.test(line)) continue;

    const parts = line
      .replace(/,/g, ' ')
      .trim()
      .split(/\s+/)
      .map(Number);
    if (parts.length < 6 || parts.some((n) => !Number.isFinite(n))) continue;

    const [pRaw, zM, tempC, dwptC, wdirDeg, wspdKts] = parts;
    if (tempC < -200 || dwptC < -200 || zM < -500) continue;

    const pHpa = pRaw > 0 && pRaw < 1100 ? pRaw : 1000 * Math.exp(-zM / 8400);
    const e = satVaporPressureHpa(Math.min(dwptC, tempC));
    const qvGkg = mixingRatioGkg(e, pHpa);
    const thetaK = thetaFromTempC(tempC, pHpa);
    const { uMs, vMs } =
      wdirDeg >= 0 && wspdKts >= 0 && wspdKts < 400
        ? uvFromWind(wdirDeg, wspdKts)
        : { uMs: 0, vMs: 0 };

    levels.push({
      zM,
      pressureHpa: pHpa,
      tempC,
      dewpointC: Math.min(dwptC, tempC),
      thetaK,
      qvGkg,
      uMs,
      vMs,
      wdirDeg: wdirDeg >= 0 ? wdirDeg : 0,
      wspdKts: wspdKts >= 0 ? wspdKts : 0,
    });
  }

  if (levels.length < 3) {
    throw new Error('Could not parse valid sounding levels from SHARPpy text file.');
  }

  // Normalize height to AGL if needed and sort ascending by zM
  levels.sort((a, b) => a.zM - b.zM);
  const z0 = levels[0].zM;
  if (z0 > 5) {
    for (const lv of levels) lv.zM -= z0;
  }

  const sfc = levels[0];
  return {
    id: `snd_${Date.now()}`,
    title,
    format: 'sharppy',
    sfcPressureHpa: sfc.pressureHpa,
    sfcThetaK: sfc.thetaK,
    sfcQvGkg: sfc.qvGkg,
    levels,
    indices: computeSoundingIndices(levels),
  };
}

function parseCM1Sounding(text: string, fileName: string): SoundingProfile {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('!'));

  if (lines.length < 4) {
    throw new Error('CM1 input_sounding requires a surface header line and >= 3 vertical levels.');
  }

  const headerNums = lines[0].split(/\s+/).map(Number);
  if (headerNums.length < 3 || headerNums.some((n) => !Number.isFinite(n))) {
    throw new Error('Invalid CM1 input_sounding header line (expected: sfc_p sfc_theta sfc_qv).');
  }
  const [sfcP, sfcTheta, sfcQv] = headerNums;

  const rawRows: { zM: number; thetaK: number; qvGkg: number; uMs: number; vMs: number }[] = [];
  for (let i = 1; i < lines.length; i++) {
    const nums = lines[i].split(/\s+/).map(Number);
    if (nums.length < 5 || nums.some((n) => !Number.isFinite(n))) continue;
    rawRows.push({
      zM: nums[0],
      thetaK: nums[1],
      qvGkg: nums[2],
      uMs: nums[3],
      vMs: nums[4],
    });
  }

  if (rawRows.length < 3) {
    throw new Error('Not enough valid vertical levels in CM1 input_sounding.');
  }
  rawRows.sort((a, b) => a.zM - b.zM);

  // Hydrostatic Exner integration from surface pressure upward
  const levels: SoundingLevel[] = [];
  let piPrev = Math.pow(sfcP / P0, RD / CP);
  let zPrev = 0;
  let thetaPrev = sfcTheta;
  let qvPrev = sfcQv;

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    const dz = Math.max(0, r.zM - zPrev);
    const thetaVAvg =
      0.5 * (thetaPrev * (1 + 0.00061 * qvPrev) + r.thetaK * (1 + 0.00061 * r.qvGkg));
    const pi = piPrev - (G * dz) / (CP * thetaVAvg);
    const pHpa = P0 * Math.pow(Math.max(0.05, pi), CP / RD);
    const tempC = tempCFromTheta(r.thetaK, pHpa);
    const dewpointC = Math.min(tempC, dewpointFromQv(r.qvGkg, pHpa));
    const { wdirDeg, wspdKts } = windFromUV(r.uMs, r.vMs);

    levels.push({
      zM: r.zM,
      pressureHpa: pHpa,
      tempC,
      dewpointC,
      thetaK: r.thetaK,
      qvGkg: r.qvGkg,
      uMs: r.uMs,
      vMs: r.vMs,
      wdirDeg,
      wspdKts,
    });

    piPrev = pi;
    zPrev = r.zM;
    thetaPrev = r.thetaK;
    qvPrev = r.qvGkg;
  }

  return {
    id: `cm1snd_${Date.now()}`,
    title: fileName,
    format: 'cm1',
    sfcPressureHpa: sfcP,
    sfcThetaK: sfcTheta,
    sfcQvGkg: sfcQv,
    levels,
    indices: computeSoundingIndices(levels),
  };
}

/** Converts any SoundingProfile back to CM1 input_sounding text format */
export function exportToCM1InputSounding(profile: SoundingProfile): string {
  const header = `${profile.sfcPressureHpa.toFixed(2).padStart(9)} ${profile.sfcThetaK
    .toFixed(2)
    .padStart(9)} ${profile.sfcQvGkg.toFixed(3).padStart(9)}`;
  const rows = profile.levels.map(
    (lv) =>
      `${lv.zM.toFixed(1).padStart(9)} ${lv.thetaK.toFixed(2).padStart(9)} ${lv.qvGkg
        .toFixed(3)
        .padStart(9)} ${lv.uMs.toFixed(2).padStart(9)} ${lv.vMs.toFixed(2).padStart(9)}`
  );
  return [header, ...rows].join('\n');
}

/** Real meteorological sounding presets based on classic severe convective profiles */
export const SOUNDING_PRESETS: { id: string; label: string; summary: string; rawCM1: string }[] = [
  {
    id: 'moore-ef5',
    label: '2013 Moore OK Supercell',
    summary: 'High CAPE ~3600 J/kg · Strong 0–6 km shear & curving hodograph',
    rawCM1: `1000.00   301.80    16.80
      0.0    301.80    16.80     -4.50      6.50
    250.0    301.95    16.40     -1.20      9.80
    500.0    302.10    15.90      2.40     12.50
   1000.0    302.60    14.60      6.50     14.00
   1500.0    304.20    11.50     10.20     12.20
   2000.0    306.80     8.40     13.40      9.50
   3000.0    311.50     4.80     18.50      7.00
   4500.0    317.80     2.50     24.20      6.20
   6000.0    324.20     1.20     29.50      5.80
   8000.0    332.50     0.45     34.00      5.00
  10000.0    341.20     0.15     37.20      4.20
  12000.0    351.00     0.05     35.00      3.00
  14000.0    378.00     0.02     28.00      1.50
  18000.0    445.00     0.01     18.00      0.00`,
  },
  {
    id: 'wk82-classic',
    label: 'Weisman-Klemp Supercell',
    summary: 'Classic CM1 quarter-circle hodograph · 2400 J/kg CAPE',
    rawCM1: `1000.00   300.00    14.00
      0.0    300.00    14.00     -5.00      4.00
    500.0    300.40    13.60      0.00      8.00
   1000.0    301.20    12.80      5.50      9.20
   2000.0    304.50     9.20     12.00      8.00
   3500.0    311.00     4.50     18.00      4.50
   6000.0    321.50     1.50     23.50      2.50
   9000.0    333.00     0.35     26.00      1.50
  12000.0    346.50     0.08     25.00      0.50
  15000.0    392.00     0.02     18.00      0.00
  18000.0    455.00     0.01     12.00      0.00`,
  },
  {
    id: 'qlcs-squall',
    label: 'Midwest Bow Echo (QLCS)',
    summary: 'Strong low-level shear · Steep lapse rates · 2100 J/kg CAPE',
    rawCM1: `1002.00   301.00    14.80
      0.0    301.00    14.80     -2.00      3.00
    500.0    301.40    14.20      6.50      7.50
   1200.0    302.50    12.00     15.00      8.00
   2500.0    306.00     6.80     20.00      6.00
   5000.0    316.00     2.10     24.00      3.50
   8000.0    329.50     0.45     28.00      2.00
  11500.0    344.00     0.08     26.00      1.00
  14500.0    385.00     0.02     20.00      0.00
  18000.0    450.00     0.01     14.00      0.00`,
  },
  {
    id: 'pulse-tropical',
    label: 'Tropical Pulse Convection',
    summary: 'Deep moisture · Weak shear · Tall glaciated anvil',
    rawCM1: `1008.00   302.40    17.50
      0.0    302.40    17.50      1.00      1.50
    500.0    302.80    16.50      2.00      2.00
   1500.0    304.80    13.20      3.20      2.20
   3000.0    310.20     8.20      4.50      1.50
   6000.0    323.00     2.80      5.50      0.50
   9500.0    338.00     0.60      6.00     -1.00
  13500.0    356.00     0.08      4.00     -1.50
  17500.0    428.00     0.01      2.00      0.00`,
  },
];

export function getPresetSounding(id: string): SoundingProfile {
  const found = SOUNDING_PRESETS.find((p) => p.id === id) ?? SOUNDING_PRESETS[0];
  const parsed = parseCM1Sounding(found.rawCM1, found.label);
  return { ...parsed, id: found.id, format: 'preset' };
}
