import type { SimConfig } from '../types/cm1';
import type { PrecompiledCM1Profile } from '../types/os';

export interface ParsedCM1Namelist {
  nx: number;
  ny: number;
  nz: number;
  dxMeters: number;
  dyMeters: number;
  dzMeters: number;
  stretchZ: number;
  zTopMeters: number;
  dzBotMeters: number;
  dzTopMeters: number;
  dtlSec: number;
  timaxSec: number;
  tapfrqSec: number;
  isnd: number;
  iwnd: number;
  iinit: number;
  imoist: number;
  ptype: number;
  pertThetaK: number;
  radXKm: number;
  radZKm: number;
  umove: number;
  vmove: number;
  outputFormat: number;
  outputDbz: number;
  warnings: string[];
}

function extractNum(body: string, key: string, fallback: number): number {
  const re = new RegExp(`(?:^|[\\s,])${key}\\s*=\\s*([-+]?\\d*\\.?\\d+(?:[eEdD][-+]?\\d+)?)`, 'im');
  const m = body.match(re);
  if (!m) return fallback;
  const val = Number(m[1].replace(/[dD]/, 'e'));
  return Number.isFinite(val) ? val : fallback;
}

/**
 * Parses real Fortran CM1 namelist.input (&param0, &param1, &param2, &param9, &param11, etc.)
 * and extracts grid, microphysics, initiation, and output settings.
 */
export function parseCM1Namelist(text: string): ParsedCM1Namelist {
  const cleaned = text
    .split(/\r?\n/)
    .map((line) => {
      const bang = line.indexOf('!');
      return bang >= 0 ? line.slice(0, bang) : line;
    })
    .join('\n');

  const nx = Math.max(24, Math.round(extractNum(cleaned, 'nx', 96)));
  const ny = Math.max(24, Math.round(extractNum(cleaned, 'ny', 96)));
  const nz = Math.max(20, Math.round(extractNum(cleaned, 'nz', 50)));

  const dxMeters = Math.max(50, extractNum(cleaned, 'dx', 300));
  const dyMeters = Math.max(50, extractNum(cleaned, 'dy', dxMeters));
  const dzMeters = Math.max(40, extractNum(cleaned, 'dz', 300));

  const stretchZ = Math.round(extractNum(cleaned, 'stretch_z', 1));
  const zTopMeters = Math.max(6000, extractNum(cleaned, 'ztop', 18000));
  const dzBotMeters = Math.max(30, extractNum(cleaned, 'dz_bot', 140));
  const dzTopMeters = Math.max(dzBotMeters, extractNum(cleaned, 'dz_top', 500));

  const dtlSec = Math.max(0.25, extractNum(cleaned, 'dtl', 2.0));
  const timaxSec = Math.max(180, extractNum(cleaned, 'timax', 1800));
  const tapfrqSec = Math.max(60, extractNum(cleaned, 'tapfrq', 180));

  const isnd = Math.round(extractNum(cleaned, 'isnd', 5));
  const iwnd = Math.round(extractNum(cleaned, 'iwnd', 2));
  const iinit = Math.round(extractNum(cleaned, 'iinit', 1));
  const imoist = Math.round(extractNum(cleaned, 'imoist', 1));
  const ptype = Math.round(extractNum(cleaned, 'ptype', 5));

  const pertThetaK = extractNum(
    cleaned,
    'pert_theta',
    extractNum(cleaned, 'b_tpt', 2.2)
  );
  const radXKm =
    extractNum(cleaned, 'rad_x', extractNum(cleaned, 'b_rad', 5000)) /
    (extractNum(cleaned, 'rad_x', 5000) > 100 ? 1000 : 1);
  const radZKm =
    extractNum(cleaned, 'rad_z', 1400) /
    (extractNum(cleaned, 'rad_z', 1400) > 100 ? 1000 : 1);

  const umove = extractNum(cleaned, 'umove', 0);
  const vmove = extractNum(cleaned, 'vmove', 0);
  const outputFormat = Math.round(extractNum(cleaned, 'output_format', 2));
  const outputDbz = Math.round(extractNum(cleaned, 'output_dbz', 1));

  const warnings: string[] = [];
  if (!/&param0/i.test(cleaned)) warnings.push('Missing &param0 block');
  if (!/&param1/i.test(cleaned)) warnings.push('Missing &param1 block');
  if (!/&param2/i.test(cleaned)) warnings.push('Missing &param2 block');

  return {
    nx,
    ny,
    nz,
    dxMeters,
    dyMeters,
    dzMeters,
    stretchZ,
    zTopMeters,
    dzBotMeters,
    dzTopMeters,
    dtlSec,
    timaxSec,
    tapfrqSec,
    isnd,
    iwnd,
    iinit,
    imoist,
    ptype,
    pertThetaK,
    radXKm: Math.max(1.5, Math.min(12, radXKm)),
    radZKm: Math.max(0.6, Math.min(4, radZKm)),
    umove,
    vmove,
    outputFormat,
    outputDbz,
    warnings,
  };
}

export function namelistToSimConfig(
  parsed: ParsedCM1Namelist,
  profile: PrecompiledCM1Profile
): SimConfig {
  const domainKmX = Math.max(80, Math.min(320, (parsed.nx * parsed.dxMeters) / 1000));
  const domainKmY = Math.max(80, Math.min(320, (parsed.ny * parsed.dyMeters) / 1000));
  const domainKmZ = Math.max(12, Math.min(26, parsed.zTopMeters / 1000));

  let initMode: SimConfig['initMode'] = 'bubble';
  if (parsed.iinit === 2) initMode = 'coldpool';
  else if (parsed.iinit === 3) initMode = 'line';
  else if (parsed.iinit === 4) initMode = 'multicell';

  const dzMin = parsed.stretchZ > 0 ? parsed.dzBotMeters : parsed.dzMeters;
  const dzMax = parsed.stretchZ > 0 ? parsed.dzTopMeters : parsed.dzMeters;

  return {
    resolutionPreset: 'custom',
    dxMeters: parsed.dxMeters,
    dzMinMeters: dzMin,
    dzMaxMeters: dzMax,
    domainKmX,
    domainKmY,
    domainKmZ,
    durationSec: parsed.timaxSec,
    outputIntervalSec: parsed.tapfrqSec,
    bubbleDeltaTheta: parsed.pertThetaK,
    bubbleRadiusKm: parsed.radXKm,
    stormMotionSubtract: parsed.umove === 0 && parsed.vmove === 0,
    initMode,
    ptype: parsed.ptype,
    umove: parsed.umove,
    vmove: parsed.vmove,
    timeAccel: profile.timeAccel,
  };
}

export function ptypeLabel(ptype: number): string {
  switch (ptype) {
    case 1:
      return 'Kessler (1-moment warm rain)';
    case 2:
      return 'NASA-Goddard LFO (3-class ice)';
    case 3:
      return 'Thompson (double-moment rain/ice)';
    case 5:
      return 'Morrison (double-moment 6-class)';
    case 6:
      return 'NSSL (double-moment + hail/graupel)';
    default:
      return `CM1 ptype=${ptype}`;
  }
}

export function initModeLabel(iinit: number): string {
  switch (iinit) {
    case 1:
      return 'Warm Thermal Bubble';
    case 2:
      return 'Cold Pool Density Current';
    case 3:
      return 'Linear Thermal Line (QLCS)';
    case 4:
      return 'Multi-Cell Perturbation Array';
    default:
      return `iinit=${iinit}`;
  }
}

export const DEFAULT_PRECOMPILED_PROFILE: PrecompiledCM1Profile = {
  version: 'cm1r21.1',
  compiler: 'ifx',
  optFlags: '-O3 -march=native -fp-model fast=1 -qopenmp',
  precision: 'single32',
  mpiRanks: 8,
  ompThreads: 4,
  netcdfFormat: 'netcdf4-classic',
  timeAccel: 1.5,
};

export const DEFAULT_NAMELIST_INPUT = `!----------------------------------------------------------------------
!  CM1 Numerical Model (cm1r21.1) - Classic Supercell Configuration
!  Edit parameters below and execute .\\cm1.exe inside StormShell
!----------------------------------------------------------------------
 &param0
   nx           = 400,
   ny           = 400,
   nz           = 58,
   ppnode       = 8,
 /

 &param1
   dx           = 450.0,    ! 180 km x 180 km extra-wide domain
   dy           = 450.0,
   dz           = 350.0,
   dtl          = 2.25,
   timax        = 3600.0,
   tapfrq       = 150.0,
   rstfrq       = -900.0,
   statfrq      = 60.0,
 /

 &param2
   cm1setup     = 2,
   testcase     = 0,
   adapt_dt     = 1,
   irst         = 0,
   isnd         = 5,       ! 5 = read external input_sounding
   iwnd         = 2,       ! 2 = wind profile from input_sounding
   itern        = 0,
   iinit        = 1,       ! 1 = warm bubble, 2 = cold pool, 3 = squall line, 4 = multicell
   imoist       = 1,
   ptype        = 5,       ! 5 = Morrison 2-moment, 2 = Goddard LFO, 1 = Kessler
   coriolis     = 0,
   pert_theta   = 2.35,    ! initial thermal amplitude (K)
   rad_x        = 4200.0,  ! localized horizontal bubble radius (m)
   rad_z        = 1400.0,  ! vertical bubble radius (m)
   umove        = 0.0,     ! 0 = auto Bunkers storm-motion subtraction
   vmove        = 0.0,
 /

 &param9
   output_format   = 2,    ! 2 = NetCDF
   output_filetype = 2,    ! 2 = one file per tapfrq (cm1out_000001.nc...)
   output_dbz      = 1,
   output_qc       = 1,
   output_qi       = 1,
   output_uinterp  = 1,
   output_vinterp  = 1,
   output_winterp  = 1,
   output_zvort    = 1,
 /

 &param11
   stretch_z    = 1,
   ztop         = 22000.0,
   str_bot      = 0.0,
   str_top      = 14000.0,
   dz_bot       = 140.0,
   dz_top       = 520.0,
 /
`;
