export interface CM1Grid {
  nx: number;
  ny: number;
  nz: number;
  /** X scalar coordinates in km */
  xh: Float32Array;
  /** Y scalar coordinates in km */
  yh: Float32Array;
  /** Z scalar coordinates in km */
  zh: Float32Array;
  dxMeters: number;
  dyMeters: number;
  dzMinMeters: number;
  dzMaxMeters: number;
}

export interface CM1VolumeRanges {
  qcqiMax: number;
  dbzMin: number;
  dbzMax: number;
  vinterpAbsMax: number;
  uinterpAbsMax: number;
  winterpAbsMax: number;
  windSpeedMax: number;
}

export interface CM1Timestep {
  timeSec: number;
  fileNumber?: number;
  /** Packed RGBA8 3D volume texture 1: R=qc+qi, G=dbz, B=vinterp, A=winterp */
  fieldTexData: Uint8Array;
  /** Packed RGBA8 3D volume texture 2: R=uinterp, G=vinterp, B=winterp, A=windMag */
  windTexData: Uint8Array;
  /** Raw float32 slices or downsampled arrays for precise numerical probing */
  qcqi: Float32Array;
  dbz: Float32Array;
  uinterp: Float32Array;
  vinterp: Float32Array;
  winterp: Float32Array;
  ranges: CM1VolumeRanges;
}

export interface NetCDFVarMeta {
  name: string;
  shape: number[];
  dimensions: string[];
  units?: string;
  longName?: string;
}

export interface VariableMapping {
  qcVar: string | null;
  qiVar: string | null;
  dbzVar: string | null;
  uVar: string | null;
  vVar: string | null;
  wVar: string | null;
  xVar: string | null;
  yVar: string | null;
  zVar: string | null;
  timeVar: string | null;
}

export interface CM1Dataset {
  id: string;
  name: string;
  sourceType: 'netcdf3' | 'netcdf4' | 'cdf5' | 'simulation' | 'preset';
  grid: CM1Grid;
  timesteps: CM1Timestep[];
  availableVars: NetCDFVarMeta[];
  mapping: VariableMapping;
  wasDownsampled?: boolean;
  originalShape?: [number, number, number];
  notes?: string;
}

export type SliceVariable =
  | 'qcqi'
  | 'dbz'
  | 'vinterp'
  | 'uinterp'
  | 'winterp'
  | 'windmag'
  | 'zvort'
  | 'helicity';

export interface VisSettings {
  // Cloud (qc + qi)
  showCloud: boolean;
  cloudMin: number; // g/kg threshold
  cloudMax: number; // g/kg saturation
  cloudDensity: number; // extinction multiplier 0.2..4.0

  // Radar Reflectivity (dbz)
  showDbz: boolean;
  dbzMin: number; // dBZ min filter
  dbzMax: number; // dBZ max filter
  dbzOpacity: number; // 0..2.5

  // Velocity (vinterp volumetric & wind vectors)
  showVinterp: boolean;
  vinterpMin: number; // m/s threshold magnitude (abs)
  vinterpMax: number; // m/s scale cap
  vinterpOpacity: number; // 0..2.5

  // 3D Wind Field Streamlines / Advected Vectors
  showWindVectors: boolean;
  windDensity: number; // 0.2..1.0
  windSpeedScale: number; // 0.3..2.5

  // Orthogonal VisIt/VAPOR Cross-Section Slices
  sliceVar: SliceVariable;
  sliceXYEnabled: boolean;
  sliceXYPos: number; // 0..1 normalized Z
  sliceXZEnabled: boolean;
  sliceXZPos: number; // 0..1 normalized Y
  sliceYZEnabled: boolean;
  sliceYZPos: number; // 0..1 normalized X
  sliceOpacity: number;

  // Spatial Sub-volume Clipping Box (0..1)
  clipXMin: number;
  clipXMax: number;
  clipYMin: number;
  clipYMax: number;
  clipZMin: number;
  clipZMax: number;

  // Lighting & Performance
  sunAzimuth: number; // degrees
  sunElevation: number; // degrees
  qualityMode: 'auto' | 'high' | 'mobile';
  showGridCage: boolean;
}

export interface ProbeReadout {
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
}

export interface SoundingLevel {
  zM: number; // height AGL or MSL in meters
  pressureHpa: number;
  tempC: number;
  dewpointC: number;
  thetaK: number;
  qvGkg: number;
  uMs: number;
  vMs: number;
  wdirDeg: number;
  wspdKts: number;
}

export interface SoundingIndices {
  sbcape: number;
  sbcin: number;
  lclM: number;
  lfcM: number | null;
  elM: number | null;
  shear06Ms: number;
  shear01Ms: number;
  srh01: number;
  srh03: number;
  stp: number;
  bunkersRightU: number;
  bunkersRightV: number;
}

export interface SoundingProfile {
  id: string;
  title: string;
  format: 'sharppy' | 'cm1' | 'preset';
  sfcPressureHpa: number;
  sfcThetaK: number;
  sfcQvGkg: number;
  levels: SoundingLevel[];
  indices: SoundingIndices;
}

export interface SimConfig {
  resolutionPreset: 'fast-500m' | 'balanced-300m' | 'highres-175m' | 'custom';
  dxMeters: number;
  dzMinMeters: number;
  dzMaxMeters: number;
  domainKmX: number;
  domainKmY: number;
  domainKmZ: number;
  durationSec: number;
  outputIntervalSec: number;
  bubbleDeltaTheta: number;
  bubbleRadiusKm: number;
  stormMotionSubtract: boolean;
  initMode?: 'bubble' | 'coldpool' | 'line' | 'multicell';
  ptype?: number;
  umove?: number;
  vmove?: number;
  timeAccel?: number;
  endless?: boolean;
}

