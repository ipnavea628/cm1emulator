export type ColorSpaceMode = 'continuous' | 'discrete';

export interface ColorControlPoint {
  id: string;
  pos: number; // 0..1
  color: string; // #rrggbb
}

export interface OpacityControlPoint {
  id: string;
  pos: number; // 0..1
  alpha: number; // 0..1
}

export interface ColorTable {
  id: string;
  name: string;
  isBuiltIn: boolean;
  mode: ColorSpaceMode;
  discreteSteps: number;
  points: ColorControlPoint[];
  opacityPoints: OpacityControlPoint[];
}

export type VisItPlotType = 'volume' | 'pseudocolor' | 'contour' | 'vector' | 'mesh';

export type VisItVariable =
  | 'qcqi'
  | 'dbz'
  | 'vinterp'
  | 'uinterp'
  | 'winterp'
  | 'windmag'
  | 'zvort'
  | 'helicity';

export type VisItOperatorType =
  | 'slice'
  | 'isovolume'
  | 'threshold'
  | 'clip'
  | 'elevation'
  | 'transform'
  | 'smooth';

export interface SliceOperatorParams {
  enabled: boolean;
  xyEnabled: boolean;
  xyPos: number; // 0..1
  xzEnabled: boolean;
  xzPos: number; // 0..1
  yzEnabled: boolean;
  yzPos: number; // 0..1
  opacity: number;
}

export interface ThresholdOperatorParams {
  enabled: boolean;
  min: number;
  max: number;
}

export interface ClipOperatorParams {
  enabled: boolean;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export interface ElevationOperatorParams {
  enabled: boolean;
  minKm: number;
  maxKm: number;
}

export interface TransformOperatorParams {
  enabled: boolean;
  zScale: number; // 0.5 .. 2.8 vertical exaggeration
}

export interface SmoothOperatorParams {
  enabled: boolean;
  passes: number; // 1 .. 3 spatial smoothing passes
}

export interface VisItOperator {
  id: string;
  type: VisItOperatorType;
  label: string;
  slice?: SliceOperatorParams;
  isovolume?: ThresholdOperatorParams;
  threshold?: ThresholdOperatorParams;
  clip?: ClipOperatorParams;
  elevation?: ElevationOperatorParams;
  transform?: TransformOperatorParams;
  smooth?: SmoothOperatorParams;
}

export interface VisItViewOptions {
  showBoundingBox: boolean;
  showTriad: boolean;
  showDatabaseInfo: boolean;
  showTimeInfo: boolean;
  showLegends: boolean;
  showAxesTicks: boolean;
  spinMode: boolean;
  orthographic: boolean;
  lockView: boolean;
  ambientLight: number;
  sunAzimuthDeg: number;
  sunElevationDeg: number;
}

export interface VisItExpression {
  id: string;
  name: string;
  definition: string;
  variable: VisItVariable;
  description: string;
}

export interface VisItPlot {
  id: string;
  type: VisItPlotType;
  variable: VisItVariable;
  visible: boolean;
  status: 'new' | 'ready' | 'error';
  colorTableId: string;
  invertColorTable: boolean;
  minVal: number;
  maxVal: number;
  opacity: number;
  // Volume-specific
  densityMultiplier: number;
  // Contour-specific (isosurface)
  contourLevels: number[];
  wireframe: boolean;
  // Vector-specific
  vectorDensity: number;
  vectorScale: number;
  operators: VisItOperator[];
}

export type InteractionTool = 'navigate' | 'pick' | 'lineout' | 'annotate';

export interface VolumeAnnotationMarker {
  id: string;
  label: string;
  color: string;
  uNorm: number; // 0..1 along X
  vNorm: number; // 0..1 along Y
  wNorm: number; // 0..1 along Z
  xKm: number;
  yKm: number;
  zKm: number;
  i: number;
  j: number;
  k: number;
  expanded?: boolean;
  createdAt: number;
}

export interface ProjectedAnnotation {
  id: string;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface PickRecord {
  id: string;
  timestamp: string;
  xKm: number;
  yKm: number;
  zKm: number;
  i: number;
  j: number;
  k: number;
  qcqi: number;
  dbz: number;
  uinterp: number;
  vinterp: number;
  winterp: number;
  windSpeed: number;
  zvort: number;
  helicity: number;
  uNorm?: number;
  vNorm?: number;
  wNorm?: number;
}

export interface LineoutSample {
  distKm: number;
  xKm: number;
  yKm: number;
  zKm: number;
  qcqi: number;
  dbz: number;
  vinterp: number;
  uinterp: number;
  winterp: number;
  windSpeed: number;
  zvort: number;
  helicity: number;
}

export interface LineoutSegment {
  startKm: [number, number, number];
  endKm: [number, number, number];
  startNorm: [number, number, number];
  endNorm: [number, number, number];
  samples: LineoutSample[];
}
