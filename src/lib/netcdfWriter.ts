import type { CM1Dataset } from '../types/cm1';

/**
 * Writes a standards-compliant NetCDF-3 Classic (.nc) binary buffer
 * containing CM1 scalar coordinates (xh, yh, zh, time) and 4D fields
 * (qc, qi, dbz, uinterp, vinterp, winterp) so runs can be shared or opened
 * in VisIt, VAPOR, Python xarray, or mobile browsers.
 */
export function exportCM1ToNetCDF3(
  dataset: CM1Dataset,
  timestepIndices?: number[]
): Uint8Array {
  const { grid, timesteps } = dataset;
  const indices =
    timestepIndices && timestepIndices.length > 0
      ? timestepIndices
      : [timesteps.length - 1];
  const nt = indices.length;
  const { nx, ny, nz } = grid;
  const volSize = nx * ny * nz;

  const dims = [
    { name: 'time', size: 0 }, // unlimited record dim
    { name: 'nk', size: nz },
    { name: 'nj', size: ny },
    { name: 'ni', size: nx },
  ];

  interface VarSpec {
    name: string;
    dimIds: number[];
    attrs: { name: string; val: string }[];
    isRecord: boolean;
    elemCount: number;
  }

  const vars: VarSpec[] = [
    {
      name: 'xh',
      dimIds: [3],
      attrs: [
        { name: 'long_name', val: 'west-east location of scalar grid points' },
        { name: 'units', val: 'km' },
      ],
      isRecord: false,
      elemCount: nx,
    },
    {
      name: 'yh',
      dimIds: [2],
      attrs: [
        { name: 'long_name', val: 'south-north location of scalar grid points' },
        { name: 'units', val: 'km' },
      ],
      isRecord: false,
      elemCount: ny,
    },
    {
      name: 'zh',
      dimIds: [1],
      attrs: [
        { name: 'long_name', val: 'nominal height of scalar grid points' },
        { name: 'units', val: 'km' },
      ],
      isRecord: false,
      elemCount: nz,
    },
    {
      name: 'time',
      dimIds: [0],
      attrs: [
        { name: 'long_name', val: 'time since beginning of simulation' },
        { name: 'units', val: 's' },
      ],
      isRecord: true,
      elemCount: 1,
    },
    {
      name: 'qc',
      dimIds: [0, 1, 2, 3],
      attrs: [
        { name: 'long_name', val: 'cloud water mixing ratio' },
        { name: 'units', val: 'kg/kg' },
      ],
      isRecord: true,
      elemCount: volSize,
    },
    {
      name: 'qi',
      dimIds: [0, 1, 2, 3],
      attrs: [
        { name: 'long_name', val: 'cloud ice mixing ratio' },
        { name: 'units', val: 'kg/kg' },
      ],
      isRecord: true,
      elemCount: volSize,
    },
    {
      name: 'dbz',
      dimIds: [0, 1, 2, 3],
      attrs: [
        { name: 'long_name', val: 'radar reflectivity factor' },
        { name: 'units', val: 'dBZ' },
      ],
      isRecord: true,
      elemCount: volSize,
    },
    {
      name: 'uinterp',
      dimIds: [0, 1, 2, 3],
      attrs: [
        { name: 'long_name', val: 'u interpolated to scalar points' },
        { name: 'units', val: 'm/s' },
      ],
      isRecord: true,
      elemCount: volSize,
    },
    {
      name: 'vinterp',
      dimIds: [0, 1, 2, 3],
      attrs: [
        { name: 'long_name', val: 'v interpolated to scalar points' },
        { name: 'units', val: 'm/s' },
      ],
      isRecord: true,
      elemCount: volSize,
    },
    {
      name: 'winterp',
      dimIds: [0, 1, 2, 3],
      attrs: [
        { name: 'long_name', val: 'w interpolated to scalar points' },
        { name: 'units', val: 'm/s' },
      ],
      isRecord: true,
      elemCount: volSize,
    },
  ];

  const enc = new TextEncoder();
  const strPaddedLen = (s: string) => {
    const len = enc.encode(s).length;
    return 4 + len + ((4 - (len % 4)) % 4);
  };

  const attrBytes = (name: string, val: string) =>
    strPaddedLen(name) + 4 + strPaddedLen(val);

  // Compute header size
  let headerSize = 8; // 'CDF\x01' + numrecs
  // dim_list
  headerSize += 8; // NC_DIMENSION + ndims
  for (const d of dims) {
    headerSize += strPaddedLen(d.name) + 4;
  }
  // global attrs
  const gTitle = `CM1 Emulator export: ${dataset.name}`;
  headerSize += 8 + attrBytes('Conventions', 'CF-1.6') + attrBytes('title', gTitle);

  // var_list
  headerSize += 8; // NC_VARIABLE + nvars
  for (const v of vars) {
    headerSize += strPaddedLen(v.name) + 4 + v.dimIds.length * 4;
    // attrs
    headerSize += 8;
    for (const a of v.attrs) {
      headerSize += attrBytes(a.name, a.val);
    }
    headerSize += 12; // nc_type (4) + vsize (4) + begin (4)
  }

  let fixedDataSize = 0;
  let recSize = 0;
  for (const v of vars) {
    const bytes = v.elemCount * 4;
    if (v.isRecord) recSize += bytes;
    else fixedDataSize += bytes;
  }

  const totalSize = headerSize + fixedDataSize + recSize * nt;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  let pos = 0;

  const writeU32 = (val: number) => {
    view.setUint32(pos, val, false);
    pos += 4;
  };
  const writeF32 = (val: number) => {
    view.setFloat32(pos, val, false);
    pos += 4;
  };
  const writeStr = (s: string) => {
    const bytes = enc.encode(s);
    writeU32(bytes.length);
    out.set(bytes, pos);
    pos += bytes.length;
    const pad = (4 - (bytes.length % 4)) % 4;
    pos += pad;
  };

  // Magic + numrecs
  out[0] = 0x43;
  out[1] = 0x44;
  out[2] = 0x46;
  out[3] = 0x01;
  pos = 4;
  writeU32(nt);

  // Dimensions
  writeU32(0x0000000a);
  writeU32(dims.length);
  for (const d of dims) {
    writeStr(d.name);
    writeU32(d.size);
  }

  // Global attributes
  writeU32(0x0000000c);
  writeU32(2);
  writeStr('Conventions');
  writeU32(2); // NC_CHAR
  writeStr('CF-1.6');
  writeStr('title');
  writeU32(2);
  writeStr(gTitle);

  // Variables
  writeU32(0x0000000b);
  writeU32(vars.length);

  let nextFixedBegin = headerSize;
  let nextRecBegin = headerSize + fixedDataSize;

  for (const v of vars) {
    writeStr(v.name);
    writeU32(v.dimIds.length);
    for (const did of v.dimIds) writeU32(did);

    writeU32(0x0000000c);
    writeU32(v.attrs.length);
    for (const a of v.attrs) {
      writeStr(a.name);
      writeU32(2); // NC_CHAR
      writeStr(a.val);
    }

    writeU32(5); // NC_FLOAT
    const vsize = v.elemCount * 4;
    writeU32(vsize);
    if (v.isRecord) {
      writeU32(nextRecBegin);
      nextRecBegin += vsize;
    } else {
      writeU32(nextFixedBegin);
      nextFixedBegin += vsize;
    }
  }

  // Write fixed coordinate arrays
  for (let i = 0; i < nx; i++) writeF32(grid.xh[i]);
  for (let i = 0; i < ny; i++) writeF32(grid.yh[i]);
  for (let i = 0; i < nz; i++) writeF32(grid.zh[i]);

  // Write record steps (convert qc+qi back to kg/kg split roughly by temperature/height)
  for (const tIdx of indices) {
    const ts = timesteps[tIdx];
    writeF32(ts.timeSec);
    // qc (kg/kg)
    for (let k = 0; k < nz; k++) {
      const iceFrac = Math.min(1, Math.max(0, (grid.zh[k] - 4.5) / 5.0));
      const sliceOffset = k * ny * nx;
      for (let ij = 0; ij < ny * nx; ij++) {
        writeF32((ts.qcqi[sliceOffset + ij] * (1 - iceFrac)) * 0.001);
      }
    }
    // qi (kg/kg)
    for (let k = 0; k < nz; k++) {
      const iceFrac = Math.min(1, Math.max(0, (grid.zh[k] - 4.5) / 5.0));
      const sliceOffset = k * ny * nx;
      for (let ij = 0; ij < ny * nx; ij++) {
        writeF32((ts.qcqi[sliceOffset + ij] * iceFrac) * 0.001);
      }
    }
    // dbz
    for (let idx = 0; idx < volSize; idx++) writeF32(ts.dbz[idx]);
    // uinterp, vinterp, winterp
    for (let idx = 0; idx < volSize; idx++) writeF32(ts.uinterp[idx]);
    for (let idx = 0; idx < volSize; idx++) writeF32(ts.vinterp[idx]);
    for (let idx = 0; idx < volSize; idx++) writeF32(ts.winterp[idx]);
  }

  return out;
}
