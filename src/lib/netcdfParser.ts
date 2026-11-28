import { NetCDFReader } from 'netcdfjs';
import type {
  CM1Dataset,
  CM1Grid,
  CM1Timestep,
  NetCDFVarMeta,
  VariableMapping,
} from '../types/cm1';
import { packCM1Timestep, resample3DField } from './volumePacker';

interface ParsedRawNetCDF {
  format: 'netcdf3' | 'netcdf4' | 'cdf5';
  dimensions: Record<string, number>;
  variables: NetCDFVarMeta[];
  readVariable: (name: string) => Promise<{
    data: Float32Array;
    shape: number[];
    attrs: Record<string, unknown>;
  }>;
  close?: () => void;
}

function detectFormat(buffer: ArrayBuffer): 'netcdf3' | 'cdf5' | 'netcdf4' {
  const bytes = new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength));
  if (bytes[0] === 0x43 && bytes[1] === 0x44 && bytes[2] === 0x46) {
    if (bytes[3] === 0x05) return 'cdf5';
    return 'netcdf3';
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x48 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return 'netcdf4';
  }
  throw new Error(
    'Unrecognized file signature. Expected NetCDF-3 (CDF1/CDF2/CDF5) or NetCDF-4 / HDF5 (.nc).'
  );
}

/**
 * Lightweight CDF-5 (64-bit data) NetCDF parser for large CM1 outputs.
 */
function parseCDF5(buffer: ArrayBuffer): ParsedRawNetCDF {
  const view = new DataView(buffer);
  let pos = 4; // skip 'CDF\x05'
  const readU64 = (): number => {
    const hi = view.getUint32(pos, false);
    const lo = view.getUint32(pos + 4, false);
    pos += 8;
    return hi * 4294967296 + lo;
  };
  const readU32 = (): number => {
    const v = view.getUint32(pos, false);
    pos += 4;
    return v;
  };
  const readString = (): string => {
    const len = readU64();
    const bytes = new Uint8Array(buffer, pos, len);
    const str = new TextDecoder().decode(bytes);
    const pad = (4 - (len % 4)) % 4;
    pos += len + pad;
    return str;
  };

  const numrecs = readU64();
  const dimensions: Record<string, number> = {};
  const dimList: { name: string; size: number; isRec: boolean }[] = [];

  const dimTag = readU32();
  if (dimTag === 0x0000000a) {
    const ndims = readU64();
    for (let i = 0; i < ndims; i++) {
      const name = readString();
      const size = readU64();
      const isRec = size === 0;
      const actual = isRec ? Math.max(1, numrecs) : size;
      dimensions[name] = actual;
      dimList.push({ name, size: actual, isRec });
    }
  } else {
    readU64();
  }

  const skipAttrs = () => {
    const tag = readU32();
    const count = readU64();
    const attrs: Record<string, unknown> = {};
    if (tag !== 0x0000000c) return attrs;
    const typeSizes: Record<number, number> = {
      1: 1,
      2: 1,
      3: 2,
      4: 4,
      5: 4,
      6: 8,
      7: 1,
      8: 2,
      9: 4,
      10: 8,
      11: 8,
    };
    for (let i = 0; i < count; i++) {
      const name = readString();
      const ncType = readU32();
      const nelems = readU64();
      const sz = (typeSizes[ncType] ?? 4) * nelems;
      const pad = (4 - (sz % 4)) % 4;
      if (ncType === 2) {
        attrs[name] = new TextDecoder()
          .decode(new Uint8Array(buffer, pos, nelems))
          .replace(/\0+$/, '');
      } else if (ncType === 5 && nelems >= 1) {
        attrs[name] = view.getFloat32(pos, false);
      } else if (ncType === 6 && nelems >= 1) {
        attrs[name] = view.getFloat64(pos, false);
      } else if (ncType === 4 && nelems >= 1) {
        attrs[name] = view.getInt32(pos, false);
      }
      pos += sz + pad;
    }
    return attrs;
  };

  skipAttrs();

  interface Cdf5Var {
    name: string;
    dimIds: number[];
    shape: number[];
    dimensions: string[];
    ncType: number;
    vsize: number;
    begin: number;
    isRec: boolean;
    attrs: Record<string, unknown>;
  }
  const vars: Record<string, Cdf5Var> = {};
  const varList: NetCDFVarMeta[] = [];

  const varTag = readU32();
  let recSize = 0;
  if (varTag === 0x0000000b) {
    const nvars = readU64();
    for (let i = 0; i < nvars; i++) {
      const name = readString();
      const nd = readU64();
      const dimIds: number[] = [];
      const shape: number[] = [];
      const dimNames: string[] = [];
      let isRec = false;
      for (let d = 0; d < nd; d++) {
        const id = readU64();
        dimIds.push(id);
        const dm = dimList[id];
        if (dm) {
          shape.push(dm.size);
          dimNames.push(dm.name);
          if (dm.isRec) isRec = true;
        }
      }
      const attrs = skipAttrs();
      const ncType = readU32();
      const vsize = readU64();
      const begin = readU64();
      if (isRec) recSize += vsize;
      vars[name] = {
        name,
        dimIds,
        shape,
        dimensions: dimNames,
        ncType,
        vsize,
        begin,
        isRec,
        attrs,
      };
      varList.push({
        name,
        shape,
        dimensions: dimNames,
        units: typeof attrs.units === 'string' ? attrs.units : undefined,
        longName: typeof attrs.long_name === 'string' ? attrs.long_name : undefined,
      });
    }
  }

  return {
    format: 'cdf5',
    dimensions,
    variables: varList,
    readVariable: async (name: string) => {
      const v = vars[name];
      if (!v) throw new Error(`Variable ${name} not found`);
      const total = v.shape.reduce((a, b) => a * b, 1);
      const out = new Float32Array(total);
      const typeSizes: Record<number, number> = {
        1: 1,
        2: 1,
        3: 2,
        4: 4,
        5: 4,
        6: 8,
      };
      const elemSize = typeSizes[v.ncType] ?? 4;

      const readElem = (offset: number): number => {
        switch (v.ncType) {
          case 5:
            return view.getFloat32(offset, false);
          case 6:
            return view.getFloat64(offset, false);
          case 4:
            return view.getInt32(offset, false);
          case 3:
            return view.getInt16(offset, false);
          case 1:
            return view.getInt8(offset);
          default:
            return view.getFloat32(offset, false);
        }
      };

      if (!v.isRec) {
        for (let i = 0; i < total; i++) {
          out[i] = readElem(v.begin + i * elemSize);
        }
      } else {
        const recs = Math.max(1, v.shape[0]);
        const perRec = Math.floor(total / recs);
        for (let r = 0; r < recs; r++) {
          const base = v.begin + r * recSize;
          for (let i = 0; i < perRec; i++) {
            out[r * perRec + i] = readElem(base + i * elemSize);
          }
        }
      }
      return { data: out, shape: v.shape, attrs: v.attrs };
    },
  };
}

async function openRawNetCDF(buffer: ArrayBuffer, fileName: string): Promise<ParsedRawNetCDF> {
  const format = detectFormat(buffer);

  if (format === 'cdf5') {
    return parseCDF5(buffer);
  }

  if (format === 'netcdf3') {
    const reader = new NetCDFReader(buffer);
    const dimensions: Record<string, number> = {};
    const recLen = Math.max(1, reader.recordDimension?.length ?? 1);
    for (const d of reader.dimensions) {
      dimensions[d.name] = d.size === 0 ? recLen : d.size;
    }
    const variables: NetCDFVarMeta[] = reader.variables.map((v) => {
      const dimNames = v.dimensions.map((idx) => reader.dimensions[idx]?.name ?? `dim_${idx}`);
      const shape = v.dimensions.map((idx) => {
        const d = reader.dimensions[idx];
        if (!d) return 1;
        return d.size === 0 ? recLen : d.size;
      });
      const attrsObj: Record<string, unknown> = {};
      const attrList = v.attributes as unknown as Array<{ name: string; value: unknown }>;
      for (const a of attrList) attrsObj[a.name] = a.value;
      return {
        name: v.name,
        shape,
        dimensions: dimNames,
        units: typeof attrsObj.units === 'string' ? attrsObj.units : undefined,
        longName: typeof attrsObj.long_name === 'string' ? attrsObj.long_name : undefined,
      };
    });

    return {
      format: 'netcdf3',
      dimensions,
      variables,
      readVariable: async (name: string) => {
        const meta = variables.find((v) => v.name === name);
        const varDef = reader.variables.find((v) => v.name === name);
        if (!meta || !varDef) throw new Error(`Variable ${name} not found`);
        const raw = reader.getDataVariable(name);
        const total = meta.shape.reduce((a, b) => a * b, 1);
        const out = new Float32Array(total);
        let ptr = 0;
        for (let i = 0; i < raw.length && ptr < total; i++) {
          const item = raw[i];
          if (Array.isArray(item)) {
            for (let j = 0; j < item.length && ptr < total; j++) {
              out[ptr++] = Number(item[j]);
            }
          } else {
            out[ptr++] = Number(item);
          }
        }
        const attrs: Record<string, unknown> = {};
        const attrList = varDef.attributes as unknown as Array<{ name: string; value: unknown }>;
        for (const a of attrList) attrs[a.name] = a.value;
        return { data: out, shape: meta.shape, attrs };
      },
    };
  }

  // NetCDF-4 / HDF5 via h5wasm
  const h5wasmModule = await import('h5wasm');
  const h5 = h5wasmModule.default;
  const { FS } = await h5.ready;
  const vpath = `/cm1_${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  FS.writeFile(vpath, new Uint8Array(buffer));
  const f = new h5.File(vpath, 'r');

  const keys = f.keys();
  const dimensions: Record<string, number> = {};
  const variables: NetCDFVarMeta[] = [];

  for (const key of keys) {
    const item = f.get(key);
    if (!item || !('shape' in item) || !Array.isArray(item.shape)) continue;
    const shape = item.shape as number[];
    // Skip HDF5 dimension scale metadata datasets if purely empty or reference arrays
    if (shape.length === 0) continue;

    let dimNames: string[] = [];
    const attrsObj: Record<string, unknown> = {};
    if (item.attrs) {
      for (const [ak, av] of Object.entries(item.attrs)) {
        attrsObj[ak] = (av as { value?: unknown })?.value ?? av;
      }
    }
    if (typeof attrsObj.NAME === 'string' && attrsObj.NAME.startsWith('This is a netCDF dimension')) {
      dimensions[key] = shape[0];
    }
    if (Array.isArray(attrsObj.DIMENSION_LIST)) {
      dimNames = shape.map((_, i) => `dim_${i}`);
    } else {
      dimNames = shape.map((_, i) => `dim_${i}`);
    }

    variables.push({
      name: key,
      shape,
      dimensions: dimNames,
      units: typeof attrsObj.units === 'string' ? attrsObj.units : undefined,
      longName: typeof attrsObj.long_name === 'string' ? attrsObj.long_name : undefined,
    });
  }

  return {
    format: 'netcdf4',
    dimensions,
    variables,
    readVariable: async (name: string) => {
      const ds = f.get(name) as {
        value: ArrayLike<number> | Float32Array | Float64Array | Int32Array;
        shape: number[];
        attrs?: Record<string, { value?: unknown }>;
      } | null;
      if (!ds) throw new Error(`Dataset ${name} not found in HDF5/NetCDF-4 file`);
      const val = ds.value;
      const out = val instanceof Float32Array ? val : Float32Array.from(val as ArrayLike<number>);
      const attrs: Record<string, unknown> = {};
      if (ds.attrs) {
        for (const [ak, av] of Object.entries(ds.attrs)) {
          attrs[ak] = av?.value ?? av;
        }
      }
      return { data: out, shape: ds.shape, attrs };
    },
    close: () => {
      try {
        f.close();
        FS.unlink(vpath);
      } catch {
        // ignore cleanup errors
      }
    },
  };
}

function findMatchingVar(
  vars: NetCDFVarMeta[],
  candidates: string[],
  minDims = 1
): string | null {
  const lowerMap = new Map(vars.map((v) => [v.name.toLowerCase(), v]));
  for (const cand of candidates) {
    const found = lowerMap.get(cand.toLowerCase());
    if (found && found.shape.length >= minDims) {
      return found.name;
    }
  }
  return null;
}

export function inferVariableMapping(vars: NetCDFVarMeta[]): VariableMapping {
  return {
    qcVar: findMatchingVar(
      vars,
      ['qc', 'qcloud', 'clw', 'cloud_water', 'qc_mix', 'qcqi', 'cloud', 'condensate', 'qt'],
      3
    ),
    qiVar: findMatchingVar(vars, ['qi', 'qice', 'cli', 'cloud_ice', 'qi_mix'], 3),
    dbzVar: findMatchingVar(
      vars,
      ['dbz', 'cref', 'refl_10cm', 'refl', 'ref', 'zh_dbz', 'radar_dbz', 'dbz_max'],
      3
    ),
    uVar: findMatchingVar(vars, ['uinterp', 'u', 'ua', 'u_wind', 'u10'], 3),
    vVar: findMatchingVar(vars, ['vinterp', 'v', 'va', 'v_wind', 'v10'], 3),
    wVar: findMatchingVar(vars, ['winterp', 'w', 'wa', 'w_wind'], 3),
    xVar: findMatchingVar(vars, ['xh', 'x', 'xf', 'ni', 'lon', 'west_east'], 1),
    yVar: findMatchingVar(vars, ['yh', 'y', 'yf', 'nj', 'lat', 'south_north'], 1),
    zVar: findMatchingVar(vars, ['zh', 'z', 'zf', 'nk', 'znu', 'height', 'lev'], 1),
    timeVar: findMatchingVar(vars, ['time', 'times', 't'], 1),
  };
}

function cleanArray(
  arr: Float32Array,
  attrs: Record<string, unknown>,
  fallbackValue = 0
): Float32Array {
  const fill =
    typeof attrs._FillValue === 'number'
      ? attrs._FillValue
      : typeof attrs.missing_value === 'number'
        ? attrs.missing_value
        : null;
  const scale = typeof attrs.scale_factor === 'number' ? attrs.scale_factor : 1;
  const offset = typeof attrs.add_offset === 'number' ? attrs.add_offset : 0;

  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    let val = arr[i];
    if (!Number.isFinite(val) || Math.abs(val) > 1e15 || (fill !== null && val === fill)) {
      out[i] = fallbackValue;
    } else {
      val = val * scale + offset;
      out[i] = Number.isFinite(val) ? val : fallbackValue;
    }
  }
  return out;
}

/**
 * Extracts a single 3D (nz, ny, nx) slice from either 3D or 4D array,
 * and handles CM1 Arakawa-C staggering (nx+1, ny+1, nz+1) by interpolating to scalar centers.
 */
function extractAndDestagger3D(
  raw: Float32Array,
  shape: number[],
  tIdx: number,
  targetNx: number,
  targetNy: number,
  targetNz: number
): Float32Array {
  let nz: number;
  let ny: number;
  let nx: number;
  let offset = 0;

  if (shape.length === 4) {
    const nt = shape[0];
    const clampedT = Math.min(nt - 1, Math.max(0, tIdx));
    nz = shape[1];
    ny = shape[2];
    nx = shape[3];
    offset = clampedT * nz * ny * nx;
  } else if (shape.length === 3) {
    nz = shape[0];
    ny = shape[1];
    nx = shape[2];
  } else {
    return new Float32Array(targetNx * targetNy * targetNz);
  }

  // Exact scalar grid match
  if (nx === targetNx && ny === targetNy && nz === targetNz) {
    return raw.slice(offset, offset + nz * ny * nx);
  }

  const out = new Float32Array(targetNx * targetNy * targetNz);
  const stagX = nx === targetNx + 1;
  const stagY = ny === targetNy + 1;
  const stagZ = nz === targetNz + 1;

  for (let k = 0; k < targetNz; k++) {
    const sk = Math.min(nz - 1, k);
    const sk1 = stagZ ? Math.min(nz - 1, k + 1) : sk;
    for (let j = 0; j < targetNy; j++) {
      const sj = Math.min(ny - 1, j);
      const sj1 = stagY ? Math.min(ny - 1, j + 1) : sj;
      for (let i = 0; i < targetNx; i++) {
        const si = Math.min(nx - 1, i);
        const si1 = stagX ? Math.min(nx - 1, i + 1) : si;

        let val = 0;
        if (stagX) {
          val =
            0.5 *
            (raw[offset + sk * ny * nx + sj * nx + si] +
              raw[offset + sk * ny * nx + sj * nx + si1]);
        } else if (stagY) {
          val =
            0.5 *
            (raw[offset + sk * ny * nx + sj * nx + si] +
              raw[offset + sk * ny * nx + sj1 * nx + si]);
        } else if (stagZ) {
          val =
            0.5 *
            (raw[offset + sk * ny * nx + sj * nx + si] +
              raw[offset + sk1 * ny * nx + sj * nx + si]);
        } else {
          // Nearest/stride fallback if odd dimensions
          const mappedK = Math.min(nz - 1, Math.floor((k / targetNz) * nz));
          const mappedJ = Math.min(ny - 1, Math.floor((j / targetNy) * ny));
          const mappedI = Math.min(nx - 1, Math.floor((i / targetNx) * nx));
          val = raw[offset + mappedK * ny * nx + mappedJ * nx + mappedI];
        }
        out[k * targetNy * targetNx + j * targetNx + i] = val;
      }
    }
  }
  return out;
}

function makeCoordAxis(
  len: number,
  rawCoord: Float32Array | null,
  defaultStepKm: number
): Float32Array {
  const out = new Float32Array(len);
  if (rawCoord && rawCoord.length >= len) {
    // Detect if coordinates are in meters (CM1 default can be meters or km depending on version)
    let maxAbs = 0;
    for (let i = 0; i < len; i++) {
      const a = Math.abs(rawCoord[i]);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = maxAbs > 300 ? 0.001 : 1.0; // convert meters -> km
    for (let i = 0; i < len; i++) {
      out[i] = rawCoord[i] * scale;
    }
    return out;
  }
  for (let i = 0; i < len; i++) {
    out[i] = (i - (len - 1) * 0.5) * defaultStepKm;
  }
  return out;
}

function resampleAxis(src: Float32Array, dstLen: number): Float32Array {
  if (src.length === dstLen) return src;
  const out = new Float32Array(dstLen);
  const scale = (src.length - 1) / Math.max(1, dstLen - 1);
  for (let i = 0; i < dstLen; i++) {
    const f = i * scale;
    const i0 = Math.floor(f);
    const i1 = Math.min(src.length - 1, i0 + 1);
    const t = f - i0;
    out[i] = src[i0] * (1 - t) + src[i1] * t;
  }
  return out;
}

export interface LoadNetCDFOptions {
  overrideMapping?: Partial<VariableMapping>;
  maxTimesteps?: number;
  isMobile?: boolean;
  onProgress?: (msg: string, pct: number) => void;
}

export async function parseCM1NetCDF(
  buffer: ArrayBuffer,
  fileName: string,
  options: LoadNetCDFOptions = {}
): Promise<CM1Dataset> {
  const { overrideMapping, maxTimesteps = 12, isMobile = false, onProgress } = options;
  onProgress?.('Inspecting NetCDF header & variables...', 10);

  const raw = await openRawNetCDF(buffer, fileName);

  try {
    const inferred = inferVariableMapping(raw.variables);
    const mapping: VariableMapping = {
      ...inferred,
      ...overrideMapping,
    };

    // Determine primary 3D/4D reference variable to establish scalar grid dimensions
    const refVarName =
      mapping.dbzVar ??
      mapping.qcVar ??
      mapping.qiVar ??
      mapping.vVar ??
      mapping.uVar ??
      mapping.wVar ??
      raw.variables.find((v) => v.shape.length >= 3)?.name;

    if (!refVarName) {
      throw new Error(
        'No 3D/4D volumetric meteorological variables (qc, qi, dbz, vinterp, etc.) were found in this NetCDF file.'
      );
    }

    const refMeta = raw.variables.find((v) => v.name === refVarName)!;
    const refShape = refMeta.shape;
    let nt = 1;
    let srcNz: number;
    let srcNy: number;
    let srcNx: number;

    if (refShape.length >= 4) {
      nt = Math.min(refShape[0], maxTimesteps);
      srcNz = refShape[1];
      srcNy = refShape[2];
      srcNx = refShape[3];
    } else if (refShape.length === 3) {
      srcNz = refShape[0];
      srcNy = refShape[1];
      srcNx = refShape[2];
    } else {
      throw new Error(`Reference variable ${refVarName} has unsupported rank ${refShape.length}.`);
    }

    // Read coordinates
    onProgress?.('Reading CM1 spatial coordinates (xh, yh, zh)...', 25);
    const xRaw = mapping.xVar ? (await raw.readVariable(mapping.xVar)).data : null;
    const yRaw = mapping.yVar ? (await raw.readVariable(mapping.yVar)).data : null;
    const zRaw = mapping.zVar ? (await raw.readVariable(mapping.zVar)).data : null;
    const timeRaw = mapping.timeVar ? (await raw.readVariable(mapping.timeVar)).data : null;

    let xh = makeCoordAxis(srcNx, xRaw, 0.5);
    let yh = makeCoordAxis(srcNy, yRaw, 0.5);
    let zh = makeCoordAxis(srcNz, zRaw, 0.25);
    // Ensure zh starts near 0 and increases
    if (zh.length > 1 && zh[0] < 0) {
      const shift = -zh[0];
      for (let i = 0; i < zh.length; i++) zh[i] += shift;
    }

    // Smart GPU grid budget so large CM1 runs never lag or crash mobile WebGL2
    const maxXY = isMobile ? 144 : 224;
    const maxZ = isMobile ? 80 : 120;
    const dstNx = Math.min(srcNx, maxXY);
    const dstNy = Math.min(srcNy, maxXY);
    const dstNz = Math.min(srcNz, maxZ);
    const wasDownsampled = dstNx !== srcNx || dstNy !== srcNy || dstNz !== srcNz;

    if (wasDownsampled) {
      xh = resampleAxis(xh, dstNx);
      yh = resampleAxis(yh, dstNy);
      zh = resampleAxis(zh, dstNz);
    }

    const dxMeters =
      dstNx > 1 ? Math.abs(xh[1] - xh[0]) * 1000 : 500;
    const dyMeters =
      dstNy > 1 ? Math.abs(yh[1] - yh[0]) * 1000 : 500;
    let dzMinMeters = 250;
    let dzMaxMeters = 500;
    if (dstNz > 1) {
      dzMinMeters = Math.abs(zh[1] - zh[0]) * 1000;
      dzMaxMeters = Math.abs(zh[dstNz - 1] - zh[dstNz - 2]) * 1000;
    }

    const grid: CM1Grid = {
      nx: dstNx,
      ny: dstNy,
      nz: dstNz,
      xh,
      yh,
      zh,
      dxMeters,
      dyMeters,
      dzMinMeters,
      dzMaxMeters,
    };

    onProgress?.('Decoding 3D microphysics, reflectivity & wind arrays...', 45);

    const readOptional = async (varName: string | null) => {
      if (!varName) return null;
      const res = await raw.readVariable(varName);
      return {
        data: cleanArray(res.data, res.attrs, 0),
        shape: res.shape,
      };
    };

    const qcRaw = await readOptional(mapping.qcVar);
    const qiRaw = await readOptional(mapping.qiVar);
    const dbzRaw = await readOptional(mapping.dbzVar);
    const uRaw = await readOptional(mapping.uVar);
    const vRaw = await readOptional(mapping.vVar);
    const wRaw = await readOptional(mapping.wVar);

    // Also check qr/qs/qg if dbz is absent so we can derive realistic dBZ!
    const qrVar = findMatchingVar(raw.variables, ['qr', 'qrain'], 3);
    const qgVar = findMatchingVar(raw.variables, ['qg', 'qgraup', 'qhail'], 3);
    const qrRaw = !dbzRaw ? await readOptional(qrVar) : null;
    const qgRaw = !dbzRaw ? await readOptional(qgVar) : null;

    const timesteps: CM1Timestep[] = [];

    for (let t = 0; t < nt; t++) {
      onProgress?.(
        `Packing 3D WebGL textures (frame ${t + 1}/${nt})...`,
        55 + Math.round(((t + 1) / nt) * 40)
      );

      const nTotalSrc = srcNx * srcNy * srcNz;
      const qcSlice = qcRaw
        ? extractAndDestagger3D(qcRaw.data, qcRaw.shape, t, srcNx, srcNy, srcNz)
        : new Float32Array(nTotalSrc);
      const qiSlice = qiRaw
        ? extractAndDestagger3D(qiRaw.data, qiRaw.shape, t, srcNx, srcNy, srcNz)
        : new Float32Array(nTotalSrc);

      // Combine qc + qi and convert kg/kg -> g/kg if values are in SI mixing ratio
      const qcqiSrc = new Float32Array(nTotalSrc);
      let maxQ = 0;
      for (let i = 0; i < nTotalSrc; i++) {
        const s = Math.max(0, qcSlice[i]) + Math.max(0, qiSlice[i]);
        qcqiSrc[i] = s;
        if (s > maxQ) maxQ = s;
      }
      if (maxQ > 0 && maxQ < 0.08) {
        // CM1 outputs mixing ratios in kg/kg (typically 0.0001 - 0.006)
        for (let i = 0; i < nTotalSrc; i++) {
          qcqiSrc[i] *= 1000.0;
        }
      }

      let dbzSrc: Float32Array;
      if (dbzRaw) {
        dbzSrc = extractAndDestagger3D(dbzRaw.data, dbzRaw.shape, t, srcNx, srcNy, srcNz);
      } else {
        // Derive approximate dBZ from qr + qg + qcqi if dbz wasn't saved in the file
        const qrSlice = qrRaw
          ? extractAndDestagger3D(qrRaw.data, qrRaw.shape, t, srcNx, srcNy, srcNz)
          : null;
        const qgSlice = qgRaw
          ? extractAndDestagger3D(qgRaw.data, qgRaw.shape, t, srcNx, srcNy, srcNz)
          : null;
        dbzSrc = new Float32Array(nTotalSrc);
        for (let i = 0; i < nTotalSrc; i++) {
          const qrGkg = qrSlice ? (qrSlice[i] < 0.1 ? qrSlice[i] * 1000 : qrSlice[i]) : 0;
          const qgGkg = qgSlice ? (qgSlice[i] < 0.1 ? qgSlice[i] * 1000 : qgSlice[i]) : 0;
          const hyd = qrGkg + qgGkg * 1.6 + qcqiSrc[i] * 0.08;
          if (hyd > 1e-4) {
            const zLin = 2.0e4 * Math.pow(hyd, 1.75);
            dbzSrc[i] = Math.max(-20, Math.min(75, 10 * Math.log10(zLin)));
          } else {
            dbzSrc[i] = -30;
          }
        }
      }

      const uSrc = uRaw
        ? extractAndDestagger3D(uRaw.data, uRaw.shape, t, srcNx, srcNy, srcNz)
        : new Float32Array(nTotalSrc);
      const vSrc = vRaw
        ? extractAndDestagger3D(vRaw.data, vRaw.shape, t, srcNx, srcNy, srcNz)
        : new Float32Array(nTotalSrc);
      const wSrc = wRaw
        ? extractAndDestagger3D(wRaw.data, wRaw.shape, t, srcNx, srcNy, srcNz)
        : new Float32Array(nTotalSrc);

      const qcqi = wasDownsampled
        ? resample3DField(qcqiSrc, srcNx, srcNy, srcNz, dstNx, dstNy, dstNz, false)
        : qcqiSrc;
      const dbz = wasDownsampled
        ? resample3DField(dbzSrc, srcNx, srcNy, srcNz, dstNx, dstNy, dstNz, true)
        : dbzSrc;
      const uinterp = wasDownsampled
        ? resample3DField(uSrc, srcNx, srcNy, srcNz, dstNx, dstNy, dstNz, false)
        : uSrc;
      const vinterp = wasDownsampled
        ? resample3DField(vSrc, srcNx, srcNy, srcNz, dstNx, dstNy, dstNz, false)
        : vSrc;
      const winterp = wasDownsampled
        ? resample3DField(wSrc, srcNx, srcNy, srcNz, dstNx, dstNy, dstNz, false)
        : wSrc;

      const tSec = timeRaw && t < timeRaw.length ? timeRaw[t] : t * 300;
      timesteps.push(
        packCM1Timestep(tSec, dstNx, dstNy, dstNz, qcqi, dbz, uinterp, vinterp, winterp)
      );
    }

    onProgress?.('Ready', 100);

    return {
      id: `nc_${Date.now()}`,
      name: fileName,
      sourceType: raw.format,
      grid,
      timesteps,
      availableVars: raw.variables,
      mapping,
      wasDownsampled,
      originalShape: [srcNx, srcNy, srcNz],
    };
  } finally {
    raw.close?.();
  }
}
