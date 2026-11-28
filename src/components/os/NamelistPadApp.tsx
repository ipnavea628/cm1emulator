import { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Cpu,
  FileCode2,
  FileText,
  Play,
  Sliders,
} from 'lucide-react';
import type { PrecompiledCM1Profile } from '../../types/os';
import {
  initModeLabel,
  parseCM1Namelist,
  ptypeLabel,
} from '../../lib/cm1Namelist';
import { parseSoundingFile } from '../../lib/soundingParser';

export type EditorTabId =
  | 'namelist'
  | 'sounding'
  | 'sharppy'
  | 'makefile'
  | 'paramf'
  | 'binary';

interface NamelistPadAppProps {
  activeTab: EditorTabId;
  onSelectTab: (tab: EditorTabId) => void;
  namelistText: string;
  onChangeNamelist: (text: string) => void;
  soundingText: string;
  onChangeSounding: (text: string) => void;
  sharppyText: string;
  onChangeSharppy: (text: string) => void;
  makefileText: string;
  onChangeMakefile: (text: string) => void;
  paramFText: string;
  onChangeParamF: (text: string) => void;
  precompiled: PrecompiledCM1Profile;
  onChangePrecompiled: (next: PrecompiledCM1Profile) => void;
  onConvertSharppyToInputSounding: () => { ok: boolean; msg: string };
  onOpenSharpVue: () => void;
  onRunInShell: () => void;
}

const TABS: { id: EditorTabId; label: string; kind: string }[] = [
  { id: 'namelist', label: 'namelist.input', kind: 'text' },
  { id: 'sounding', label: 'input_sounding', kind: 'sounding' },
  { id: 'sharppy', label: 'sharppy_obs.txt', kind: 'sharppy' },
  { id: 'binary', label: 'cm1.exe (Binary)', kind: 'binary' },
  { id: 'makefile', label: 'Makefile', kind: 'code' },
  { id: 'paramf', label: 'src/param.F', kind: 'code' },
];

export function NamelistPadApp({
  activeTab,
  onSelectTab,
  namelistText,
  onChangeNamelist,
  soundingText,
  onChangeSounding,
  sharppyText,
  onChangeSharppy,
  makefileText,
  onChangeMakefile,
  paramFText,
  onChangeParamF,
  precompiled,
  onChangePrecompiled,
  onConvertSharppyToInputSounding,
  onOpenSharpVue,
  onRunInShell,
}: NamelistPadAppProps) {
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const parsedNamelist = useMemo(
    () => parseCM1Namelist(namelistText),
    [namelistText]
  );

  const parsedSoundingInfo = useMemo(() => {
    try {
      const txt = activeTab === 'sharppy' ? sharppyText : soundingText;
      const p = parseSoundingFile(txt, activeTab === 'sharppy' ? 'sharppy_obs.txt' : 'input_sounding');
      return {
        ok: true as const,
        title: p.title,
        cape: Math.round(p.indices.sbcape),
        cin: Math.round(p.indices.sbcin),
        shear: p.indices.shear06Ms.toFixed(1),
        srh: Math.round(p.indices.srh03),
        levels: p.levels.length,
      };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : 'Invalid sounding syntax',
      };
    }
  }, [activeTab, soundingText, sharppyText]);

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice(null), 2600);
  };

  const patchNamelistParam = (key: string, val: string) => {
    const re = new RegExp(`(^\\s*${key}\\s*=\\s*)([^,!\\n]+)`, 'im');
    if (re.test(namelistText)) {
      onChangeNamelist(namelistText.replace(re, `$1${val}`));
      showToast(`Updated ${key} = ${val}`);
    } else {
      showToast(`${key} not found in namelist.input`);
    }
  };

  const applyQuickGridPreset = (nx: number, ny: number, nz: number, dx: number, timax: number, tapfrq: number) => {
    let next = namelistText;
    const updates: Record<string, string> = {
      nx: String(nx),
      ny: String(ny),
      nz: String(nz),
      dx: `${dx}.0`,
      dy: `${dx}.0`,
      timax: `${timax}.0`,
      tapfrq: `${tapfrq}.0`,
    };
    Object.entries(updates).forEach(([k, v]) => {
      const re = new RegExp(`(^\\s*${k}\\s*=\\s*)([^,!\\n]+)`, 'im');
      next = next.replace(re, `$1${v}`);
    });
    onChangeNamelist(next);
    showToast(`Applied ${dx}m grid (${nx}×${ny}×${nz})`);
  };

  return (
    <div className="h-full flex flex-col bg-[#1E1E1E] text-zinc-200">
      {/* File Tab Strip */}
      <div className="px-2 pt-2 border-b border-[#2D2D2D] bg-[#252526] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto sci-scroll">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onSelectTab(t.id)}
                className={`px-3 py-1.5 rounded-t text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 border-t border-x transition-colors ${
                  active
                    ? 'bg-[#1E1E1E] text-white border-[#3C3C3C] border-t-[#0078D4] font-semibold'
                    : 'bg-[#2D2D2D]/60 text-zinc-400 border-transparent hover:text-zinc-200 hover:bg-[#333333]'
                }`}
              >
                {t.kind === 'binary' ? (
                  <Cpu className="w-3.5 h-3.5 text-rose-400" />
                ) : t.kind === 'sounding' || t.kind === 'sharppy' ? (
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                ) : t.kind === 'code' ? (
                  <FileCode2 className="w-3.5 h-3.5 text-violet-400" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-sky-400" />
                )}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 pb-1.5 shrink-0">
          {statusNotice && (
            <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-emerald-300 font-mono">
              <Check className="w-3 h-3" />
              {statusNotice}
            </span>
          )}
          <button
            onClick={onOpenSharpVue}
            className="px-2.5 py-1.5 rounded bg-[#333333] hover:bg-[#3E3E42] text-xs text-zinc-100 hidden sm:flex items-center gap-1.5 whitespace-nowrap"
          >
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            <span>SHARPvue</span>
          </button>
          <button
            onClick={onRunInShell}
            className="px-3 py-1.5 rounded bg-[#0078D4] hover:bg-[#106EBE] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run cm1.exe</span>
          </button>
        </div>
      </div>

      {/* Contextual Summary & Quick Helpers Bar */}
      {activeTab === 'namelist' && (
        <div className="px-3 py-2 border-b border-[#2D2D2D] bg-[#252526] flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-zinc-300">
            <span>
              Grid: <strong className="text-sky-300">{parsedNamelist.nx}×{parsedNamelist.ny}×{parsedNamelist.nz}</strong>
            </span>
            <span>dx={parsedNamelist.dxMeters}m ({((parsedNamelist.nx * parsedNamelist.dxMeters) / 1000).toFixed(0)}km)</span>
            <span>{ptypeLabel(parsedNamelist.ptype)}</span>
            <span>{initModeLabel(parsedNamelist.iinit)}</span>
            <span>timax={parsedNamelist.timaxSec}s</span>
            {parsedNamelist.warnings.length > 0 && (
              <span className="text-amber-400">{parsedNamelist.warnings.join(', ')}</span>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            <span className="text-zinc-400 mr-1 whitespace-nowrap">Quick Patch:</span>
            <button
              onClick={() => applyQuickGridPreset(180, 180, 50, 500, 3200, 150)}
              className="px-2 py-1 rounded bg-[#333333] hover:bg-[#444444] text-zinc-200 whitespace-nowrap"
            >
              500m (90km)
            </button>
            <button
              onClick={() => applyQuickGridPreset(280, 280, 56, 300, 3600, 150)}
              className="px-2 py-1 rounded bg-[#333333] hover:bg-[#444444] text-zinc-200 whitespace-nowrap"
            >
              300m (84km)
            </button>
            <button
              onClick={() => applyQuickGridPreset(400, 400, 60, 200, 3600, 120)}
              className="px-2 py-1 rounded bg-[#333333] hover:bg-[#444444] text-zinc-200 whitespace-nowrap"
            >
              200m (80km)
            </button>
            <button
              onClick={() => patchNamelistParam('iinit', parsedNamelist.iinit === 3 ? '1' : '3')}
              className="px-2 py-1 rounded bg-[#333333] hover:bg-[#444444] text-zinc-200 whitespace-nowrap"
            >
              Toggle QLCS (iinit=3)
            </button>
            <button
              onClick={() => patchNamelistParam('ptype', parsedNamelist.ptype === 1 ? '5' : '1')}
              className="px-2 py-1 rounded bg-[#333333] hover:bg-[#444444] text-zinc-200 whitespace-nowrap"
            >
              Toggle Ice (ptype)
            </button>
          </div>
        </div>
      )}

      {(activeTab === 'sounding' || activeTab === 'sharppy') && (
        <div className="px-3 py-2 border-b border-slate-800 bg-[#0D131F] flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          {parsedSoundingInfo.ok ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-slate-300">
              <span className="font-sans font-semibold text-emerald-300">
                {parsedSoundingInfo.title}
              </span>
              <span>{parsedSoundingInfo.levels} levels</span>
              <span>SBCAPE {parsedSoundingInfo.cape} J/kg</span>
              <span>0–6km {parsedSoundingInfo.shear} m/s</span>
              <span>0–3km SRH {parsedSoundingInfo.srh} m²/s²</span>
            </div>
          ) : (
            <span className="text-rose-400 font-mono">{parsedSoundingInfo.error}</span>
          )}

          <div className="flex items-center gap-1.5">
            {activeTab === 'sharppy' && (
              <button
                onClick={() => {
                  const res = onConvertSharppyToInputSounding();
                  showToast(res.msg);
                }}
                className="px-2.5 py-1 rounded bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 text-emerald-200 font-medium whitespace-nowrap"
              >
                Convert &amp; Write to run\input_sounding
              </button>
            )}
            <button
              onClick={onOpenSharpVue}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 whitespace-nowrap"
            >
              Plot Skew-T in SHARPvue
            </button>
          </div>
        </div>
      )}

      {/* Main Editor Body */}
      {activeTab === 'binary' ? (
        <div className="flex-1 overflow-y-auto sci-scroll p-4 md:p-6">
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-rose-400" />
                  Precompiled CM1 Executable Configuration (run\cm1.exe)
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Tune precompiled binary execution parameters, MPI rank decomposition, NetCDF output format, and solver time acceleration without rebuilding from Fortran source.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Fortran Compiler Target</span>
                <select
                  value={precompiled.compiler}
                  onChange={(e) =>
                    onChangePrecompiled({
                      ...precompiled,
                      compiler: e.target.value as PrecompiledCM1Profile['compiler'],
                    })
                  }
                  className="w-full px-3 py-2 rounded bg-[#111826] border border-slate-700 text-xs font-mono text-slate-100"
                >
                  <option value="ifx">ifx (Intel oneAPI Fortran)</option>
                  <option value="gfortran">gfortran 14 (GNU OpenMP)</option>
                  <option value="nvfortran">nvfortran (GPU/CPU Hybrid)</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Working Precision (param.F wp)</span>
                <select
                  value={precompiled.precision}
                  onChange={(e) =>
                    onChangePrecompiled({
                      ...precompiled,
                      precision: e.target.value as PrecompiledCM1Profile['precision'],
                    })
                  }
                  className="w-full px-3 py-2 rounded bg-[#111826] border border-slate-700 text-xs font-mono text-slate-100"
                >
                  <option value="single32">Single Precision (32-bit float · Fast)</option>
                  <option value="double64">Double Precision (64-bit real · Strict)</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">
                  MPI Ranks: <span className="font-mono text-cyan-300">{precompiled.mpiRanks}</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={64}
                  step={1}
                  value={precompiled.mpiRanks}
                  onChange={(e) =>
                    onChangePrecompiled({
                      ...precompiled,
                      mpiRanks: Number(e.target.value),
                    })
                  }
                  className="w-full sci-slider"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">
                  OpenMP Threads / Rank:{' '}
                  <span className="font-mono text-cyan-300">{precompiled.ompThreads}</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={16}
                  step={1}
                  value={precompiled.ompThreads}
                  onChange={(e) =>
                    onChangePrecompiled({
                      ...precompiled,
                      ompThreads: Number(e.target.value),
                    })
                  }
                  className="w-full sci-slider"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">NetCDF Output Format</span>
                <select
                  value={precompiled.netcdfFormat}
                  onChange={(e) =>
                    onChangePrecompiled({
                      ...precompiled,
                      netcdfFormat: e.target.value as PrecompiledCM1Profile['netcdfFormat'],
                    })
                  }
                  className="w-full px-3 py-2 rounded bg-[#111826] border border-slate-700 text-xs font-mono text-slate-100"
                >
                  <option value="netcdf4-classic">NetCDF-4 Classic (zlib compressed)</option>
                  <option value="netcdf3">NetCDF-3 Classic (VisItor universal)</option>
                  <option value="cdf5">NetCDF-5 (64-bit large arrays)</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">
                  Solver Time Acceleration:{' '}
                  <span className="font-mono text-cyan-300">{precompiled.timeAccel.toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.25}
                  value={precompiled.timeAccel}
                  onChange={(e) =>
                    onChangePrecompiled({
                      ...precompiled,
                      timeAccel: Number(e.target.value),
                    })
                  }
                  className="w-full sci-slider"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Compiler Optimization Flags</span>
              <input
                type="text"
                value={precompiled.optFlags}
                onChange={(e) =>
                  onChangePrecompiled({ ...precompiled, optFlags: e.target.value })
                }
                className="w-full px-3 py-2 rounded bg-[#111826] border border-slate-700 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-500"
              />
            </label>

            <div className="p-3.5 rounded bg-[#101622] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300 font-mono">
                Command preview: <span className="text-cyan-300">mpirun -np {precompiled.mpiRanks} .\cm1.exe</span>
              </div>
              <button
                onClick={onRunInShell}
                className="px-3.5 py-2 rounded bg-[#0078D4] hover:bg-[#106EBE] text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Execute in StormShell</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          <textarea
            value={
              activeTab === 'namelist'
                ? namelistText
                : activeTab === 'sounding'
                  ? soundingText
                  : activeTab === 'sharppy'
                    ? sharppyText
                    : activeTab === 'makefile'
                      ? makefileText
                      : paramFText
            }
            onChange={(e) => {
              const v = e.target.value;
              if (activeTab === 'namelist') onChangeNamelist(v);
              else if (activeTab === 'sounding') onChangeSounding(v);
              else if (activeTab === 'sharppy') onChangeSharppy(v);
              else if (activeTab === 'makefile') onChangeMakefile(v);
              else onChangeParamF(v);
            }}
            spellCheck={false}
            aria-label={`Edit ${activeTab}`}
            className="flex-1 w-full h-full resize-none p-4 bg-[#1E1E1E] text-zinc-100 font-mono text-xs leading-relaxed focus:outline-none sci-scroll"
          />
          <div className="px-3 py-1.5 border-t border-[#2D2D2D] bg-[#007ACC] text-[11px] font-mono text-white flex items-center justify-between shrink-0">
            <span>
              Auto-saved to workspace · C:\CM1\cm1r21.1\
              {activeTab === 'namelist'
                ? 'run\\namelist.input'
                : activeTab === 'sounding'
                  ? 'run\\input_sounding'
                  : activeTab === 'sharppy'
                    ? 'run\\sharppy_obs.txt'
                    : activeTab === 'makefile'
                      ? 'Makefile'
                      : 'src\\param.F'}
            </span>
            <span>UTF-8 · LF</span>
          </div>
        </div>
      )}
    </div>
  );
}
