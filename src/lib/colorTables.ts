import type { ColorTable, OpacityControlPoint, VisItVariable } from '../types/visit';

const STORAGE_KEY = 'vortexcm1_custom_color_tables_v1';

const defaultLinearOpacity: OpacityControlPoint[] = [
  { id: 'op0', pos: 0.0, alpha: 0.0 },
  { id: 'op1', pos: 0.25, alpha: 0.25 },
  { id: 'op2', pos: 0.65, alpha: 0.65 },
  { id: 'op3', pos: 1.0, alpha: 1.0 },
];

export const BUILTIN_COLOR_TABLES: ColorTable[] = [
  {
    id: 'cloud_ice',
    name: 'Cloud Condensate (qc+qi)',
    isBuiltIn: true,
    mode: 'continuous',
    discreteSteps: 12,
    points: [
      { id: 'c0', pos: 0.0, color: '#bcc6d4' },
      { id: 'c1', pos: 0.35, color: '#d8e0eb' },
      { id: 'c2', pos: 0.7, color: '#eef3f9' },
      { id: 'c3', pos: 1.0, color: '#ffffff' },
    ],
    opacityPoints: [
      { id: 'o0', pos: 0.0, alpha: 0.0 },
      { id: 'o1', pos: 0.12, alpha: 0.38 },
      { id: 'o2', pos: 0.55, alpha: 0.85 },
      { id: 'o3', pos: 1.0, alpha: 1.0 },
    ],
  },
  {
    id: 'nexrad',
    name: 'NWS / NEXRAD WSR-88D dBZ',
    isBuiltIn: true,
    mode: 'continuous',
    discreteSteps: 16,
    points: [
      { id: 'n0', pos: 0.0, color: '#04e9e7' },
      { id: 'n1', pos: 0.14, color: '#019ff4' },
      { id: 'n2', pos: 0.25, color: '#0300f4' },
      { id: 'n3', pos: 0.36, color: '#02fd02' },
      { id: 'n4', pos: 0.45, color: '#01c501' },
      { id: 'n5', pos: 0.54, color: '#008e00' },
      { id: 'n6', pos: 0.62, color: '#fdf802' },
      { id: 'n7', pos: 0.70, color: '#e5bc00' },
      { id: 'n8', pos: 0.77, color: '#fd9500' },
      { id: 'n9', pos: 0.83, color: '#fd0000' },
      { id: 'n10', pos: 0.89, color: '#bc0000' },
      { id: 'n11', pos: 0.94, color: '#f800fd' },
      { id: 'n12', pos: 0.97, color: '#9854c6' },
      { id: 'n13', pos: 1.0, color: '#ffffff' },
    ],
    opacityPoints: [
      { id: 'no0', pos: 0.0, alpha: 0.06 },
      { id: 'no1', pos: 0.28, alpha: 0.38 },
      { id: 'no2', pos: 0.68, alpha: 0.84 },
      { id: 'no3', pos: 1.0, alpha: 1.0 },
    ],
  },
  {
    id: 'rdbu',
    name: 'VisItor RdBu (Velocity)',
    isBuiltIn: true,
    mode: 'continuous',
    discreteSteps: 16,
    points: [
      { id: 'r0', pos: 0.0, color: '#0015e8' },
      { id: 'r1', pos: 0.25, color: '#5c8dff' },
      { id: 'r2', pos: 0.5, color: '#f8fafc' },
      { id: 'r3', pos: 0.75, color: '#ff7066' },
      { id: 'r4', pos: 1.0, color: '#e60000' },
    ],
    opacityPoints: [
      { id: 'ro0', pos: 0.0, alpha: 0.95 },
      { id: 'ro1', pos: 0.38, alpha: 0.25 },
      { id: 'ro2', pos: 0.5, alpha: 0.02 },
      { id: 'ro3', pos: 0.62, alpha: 0.25 },
      { id: 'ro4', pos: 1.0, alpha: 0.95 },
    ],
  },
  {
    id: 'hot',
    name: 'VisItor hot',
    isBuiltIn: true,
    mode: 'continuous',
    discreteSteps: 12,
    points: [
      { id: 'h0', pos: 0.0, color: '#0000ff' },
      { id: 'h1', pos: 0.33, color: '#00ffff' },
      { id: 'h2', pos: 0.55, color: '#00ff00' },
      { id: 'h3', pos: 0.78, color: '#ffff00' },
      { id: 'h4', pos: 1.0, color: '#ff0000' },
    ],
    opacityPoints: defaultLinearOpacity,
  },
  {
    id: 'hot_desaturated',
    name: 'VisItor hot_desaturated',
    isBuiltIn: true,
    mode: 'continuous',
    discreteSteps: 12,
    points: [
      { id: 'hd0', pos: 0.0, color: '#4747db' },
      { id: 'hd1', pos: 0.25, color: '#47dbdb' },
      { id: 'hd2', pos: 0.5, color: '#47db47' },
      { id: 'hd3', pos: 0.75, color: '#dbdb47' },
      { id: 'hd4', pos: 1.0, color: '#db4747' },
    ],
    opacityPoints: defaultLinearOpacity,
  },
  {
    id: 'viridis',
    name: 'Viridis',
    isBuiltIn: true,
    mode: 'continuous',
    discreteSteps: 12,
    points: [
      { id: 'v0', pos: 0.0, color: '#440154' },
      { id: 'v1', pos: 0.25, color: '#3b528b' },
      { id: 'v2', pos: 0.5, color: '#21918c' },
      { id: 'v3', pos: 0.75, color: '#5ec962' },
      { id: 'v4', pos: 1.0, color: '#fde725' },
    ],
    opacityPoints: defaultLinearOpacity,
  },
  {
    id: 'plasma',
    name: 'Plasma',
    isBuiltIn: true,
    mode: 'continuous',
    discreteSteps: 12,
    points: [
      { id: 'p0', pos: 0.0, color: '#0d0887' },
      { id: 'p1', pos: 0.33, color: '#7e03a8' },
      { id: 'p2', pos: 0.66, color: '#cc4778' },
      { id: 'p3', pos: 0.86, color: '#f89540' },
      { id: 'p4', pos: 1.0, color: '#f0f921' },
    ],
    opacityPoints: defaultLinearOpacity,
  },
  {
    id: 'vorticity_orf',
    name: 'Orf ZVort Core (Cyclonic)',
    isBuiltIn: true,
    mode: 'continuous',
    discreteSteps: 14,
    points: [
      { id: 'vo0', pos: 0.0, color: '#1e1b4b' },
      { id: 'vo1', pos: 0.25, color: '#b45309' },
      { id: 'vo2', pos: 0.55, color: '#ef4444' },
      { id: 'vo3', pos: 0.82, color: '#facc15' },
      { id: 'vo4', pos: 1.0, color: '#ffffff' },
    ],
    opacityPoints: [
      { id: 'voo0', pos: 0.0, alpha: 0.0 },
      { id: 'voo1', pos: 0.18, alpha: 0.28 },
      { id: 'voo2', pos: 0.6, alpha: 0.78 },
      { id: 'voo3', pos: 1.0, alpha: 0.98 },
    ],
  },
  {
    id: 'grayscale',
    name: 'Grayscale',
    isBuiltIn: true,
    mode: 'continuous',
    discreteSteps: 12,
    points: [
      { id: 'g0', pos: 0.0, color: '#0f172a' },
      { id: 'g1', pos: 1.0, color: '#f8fafc' },
    ],
    opacityPoints: defaultLinearOpacity,
  },
];

export function loadCustomColorTables(): ColorTable[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomColorTables(tables: ColorTable[]): void {
  try {
    const customOnly = tables.filter((t) => !t.isBuiltIn);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(customOnly));
  } catch {
    // ignore storage errors
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [255, 255, 255];
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function sampleColorTableAt(
  table: ColorTable,
  tInput: number,
  invert = false
): [number, number, number, number] {
  let t = Math.max(0, Math.min(1, tInput));
  if (table.mode === 'discrete' && table.discreteSteps > 1) {
    const step = Math.floor(t * table.discreteSteps) / (table.discreteSteps - 1);
    t = Math.max(0, Math.min(1, step));
  }
  const tc = invert ? 1 - t : t;

  const pts = [...table.points].sort((a, b) => a.pos - b.pos);
  let r = 255;
  let g = 255;
  let b = 255;
  if (pts.length === 1) {
    [r, g, b] = hexToRgb(pts[0].color);
  } else if (pts.length >= 2) {
    if (tc <= pts[0].pos) {
      [r, g, b] = hexToRgb(pts[0].color);
    } else if (tc >= pts[pts.length - 1].pos) {
      [r, g, b] = hexToRgb(pts[pts.length - 1].color);
    } else {
      for (let i = 0; i < pts.length - 1; i++) {
        if (tc >= pts[i].pos && tc <= pts[i + 1].pos) {
          const span = Math.max(1e-5, pts[i + 1].pos - pts[i].pos);
          const f = (tc - pts[i].pos) / span;
          const [r0, g0, b0] = hexToRgb(pts[i].color);
          const [r1, g1, b1] = hexToRgb(pts[i + 1].color);
          r = Math.round(r0 + (r1 - r0) * f);
          g = Math.round(g0 + (g1 - g0) * f);
          b = Math.round(b0 + (b1 - b0) * f);
          break;
        }
      }
    }
  }

  // Opacity curve is NOT inverted when color table is inverted (just like VisIt)
  const opts = [...(table.opacityPoints ?? defaultLinearOpacity)].sort(
    (a, b) => a.pos - b.pos
  );
  let a = 1.0;
  if (opts.length === 1) {
    a = opts[0].alpha;
  } else if (opts.length >= 2) {
    if (t <= opts[0].pos) a = opts[0].alpha;
    else if (t >= opts[opts.length - 1].pos) a = opts[opts.length - 1].alpha;
    else {
      for (let i = 0; i < opts.length - 1; i++) {
        if (t >= opts[i].pos && t <= opts[i + 1].pos) {
          const span = Math.max(1e-5, opts[i + 1].pos - opts[i].pos);
          const f = (t - opts[i].pos) / span;
          a = opts[i].alpha + (opts[i + 1].alpha - opts[i].alpha) * f;
          break;
        }
      }
    }
  }

  return [r, g, b, Math.round(Math.max(0, Math.min(1, a)) * 255)];
}

/**
 * Rasterizes any VisIt ColorTable into a 256x1 RGBA8 array for WebGL2 sampler2D LUT.
 */
export function rasterizeColorTable(
  table: ColorTable,
  invert = false,
  width = 256
): Uint8Array {
  const out = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const t = i / (width - 1);
    const [r, g, b, a] = sampleColorTableAt(table, t, invert);
    const o = i * 4;
    out[o] = r;
    out[o + 1] = g;
    out[o + 2] = b;
    out[o + 3] = a;
  }
  return out;
}

export function colorTableToCssGradient(table: ColorTable, invert = false): string {
  const stops: string[] = [];
  const samples = table.mode === 'discrete' ? Math.min(24, table.discreteSteps * 2) : 16;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const [r, g, b] = sampleColorTableAt(table, t, invert);
    stops.push(`rgb(${r},${g},${b}) ${Math.round(t * 100)}%`);
  }
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

export const VARIABLE_META: Record<
  VisItVariable,
  { label: string; units: string; defaultMin: number; defaultMax: number; defaultColorTable: string }
> = {
  qcqi: {
    label: 'qc + qi',
    units: 'g/kg',
    defaultMin: 0.14,
    defaultMax: 3.8,
    defaultColorTable: 'cloud_ice',
  },
  dbz: {
    label: 'dbz',
    units: 'dBZ',
    defaultMin: 18,
    defaultMax: 72,
    defaultColorTable: 'nexrad',
  },
  vinterp: {
    label: 'vinterp',
    units: 'm/s',
    defaultMin: -35,
    defaultMax: 35,
    defaultColorTable: 'rdbu',
  },
  uinterp: {
    label: 'uinterp',
    units: 'm/s',
    defaultMin: -40,
    defaultMax: 40,
    defaultColorTable: 'rdbu',
  },
  winterp: {
    label: 'winterp',
    units: 'm/s',
    defaultMin: -25,
    defaultMax: 35,
    defaultColorTable: 'rdbu',
  },
  windmag: {
    label: '|V|',
    units: 'm/s',
    defaultMin: 0,
    defaultMax: 48,
    defaultColorTable: 'viridis',
  },
  zvort: {
    label: 'zvort',
    units: 's^-1',
    defaultMin: 0.004,
    defaultMax: 0.045,
    defaultColorTable: 'vorticity_orf',
  },
  helicity: {
    label: 'w*zvort',
    units: 'm/s^2',
    defaultMin: -0.6,
    defaultMax: 1.4,
    defaultColorTable: 'rdbu',
  },
};
