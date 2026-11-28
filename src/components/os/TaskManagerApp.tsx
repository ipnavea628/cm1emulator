import { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  HardDrive,
  Play,
  Square,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { OSAppId, OSWindowState, PrecompiledCM1Profile } from '../../types/os';

interface TaskManagerAppProps {
  windows: Record<OSAppId, OSWindowState>;
  appLabels: Record<OSAppId, string>;
  simRunning: boolean;
  simFileCount: number;
  visitorLoadedName: string | null;
  precompiled: PrecompiledCM1Profile;
  onChangePrecompiled: (next: PrecompiledCM1Profile) => void;
  onFocusApp: (id: OSAppId) => void;
  onCloseApp: (id: OSAppId) => void;
  onAbortSim: () => void;
  onOpenShell: () => void;
}

type TaskTab = 'processes' | 'performance' | 'mpi';

function SparkGraph({
  values,
  stroke,
  fill,
}: {
  values: number[];
  stroke: string;
  fill: string;
}) {
  const w = 260;
  const h = 74;
  const pts = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * w;
    const y = h - (Math.max(0, Math.min(100, v)) / 100) * (h - 8) - 4;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `0,${h} ${pts.join(' ')} ${w},${h}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[74px] bg-[#0B111C] border border-slate-800 rounded">
      <line x1="0" y1={h * 0.25} x2={w} y2={h * 0.25} stroke="rgba(148,163,184,0.12)" />
      <line x1="0" y1={h * 0.5} x2={w} y2={h * 0.5} stroke="rgba(148,163,184,0.12)" />
      <line x1="0" y1={h * 0.75} x2={w} y2={h * 0.75} stroke="rgba(148,163,184,0.12)" />
      <polygon points={area} fill={fill} />
      <polyline points={pts.join(' ')} fill="none" stroke={stroke} strokeWidth="2" />
    </svg>
  );
}

export function TaskManagerApp({
  windows,
  appLabels,
  simRunning,
  simFileCount,
  visitorLoadedName,
  precompiled,
  onChangePrecompiled,
  onFocusApp,
  onCloseApp,
  onAbortSim,
  onOpenShell,
}: TaskManagerAppProps) {
  const [tab, setTab] = useState<TaskTab>('processes');
  const [cpuSeries, setCpuSeries] = useState<number[]>(() => Array(28).fill(12));
  const [gpuSeries, setGpuSeries] = useState<number[]>(() => Array(28).fill(8));
  const [memSeries, setMemSeries] = useState<number[]>(() => Array(28).fill(31));

  const openWindowCount = Object.values(windows).filter((w) => w.isOpen).length;

  useEffect(() => {
    const timer = window.setInterval(() => {
      const targetCpu = simRunning
        ? Math.min(98, 62 + precompiled.mpiRanks * 2 + (Math.random() * 14 - 7))
        : 6 + openWindowCount * 2.1 + (Math.random() * 4 - 2);
      const targetGpu = visitorLoadedName
        ? 44 + (Math.random() * 14 - 7)
        : 4 + openWindowCount * 1.1 + (Math.random() * 3 - 1.5);
      const targetMem = Math.min(
        92,
        24 + openWindowCount * 3.5 + (simRunning ? 22 : 0) + (visitorLoadedName ? 14 : 0)
      );

      setCpuSeries((prev) => [...prev.slice(1), Math.max(2, Math.min(100, targetCpu))]);
      setGpuSeries((prev) => [...prev.slice(1), Math.max(2, Math.min(100, targetGpu))]);
      setMemSeries((prev) => [...prev.slice(1), Math.max(10, Math.min(100, targetMem))]);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [simRunning, openWindowCount, visitorLoadedName, precompiled.mpiRanks]);

  const currentCpu = cpuSeries[cpuSeries.length - 1];
  const currentGpu = gpuSeries[gpuSeries.length - 1];
  const currentMemPct = memSeries[memSeries.length - 1];
  const currentMemGb = (currentMemPct * 0.64).toFixed(1);
  const totalThreads = precompiled.mpiRanks * precompiled.ompThreads;

  const openApps = (Object.keys(windows) as OSAppId[]).filter(
    (id) => windows[id].isOpen
  );

  return (
    <div className="h-full flex flex-col bg-[#141821] text-slate-100 select-none overflow-hidden">
      {/* Header Tabs */}
      <div className="px-3 py-2 border-b border-slate-800 bg-[#1B212E] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
          {(
            [
              ['processes', 'Processes'],
              ['performance', 'Performance'],
              ['mpi', 'CM1 Solver & MPI'],
            ] as [TaskTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-[#0078D4] text-white font-semibold'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-300">
          <span>CPU {Math.round(currentCpu)}%</span>
          <span className="text-slate-600">·</span>
          <span>RAM {currentMemGb}/64 GB</span>
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto sci-scroll p-3">
        {tab === 'processes' && (
          <div className="border border-slate-800 rounded bg-[#0E131C] overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-[#161C28] text-slate-400">
                  <th className="py-2 px-3 font-medium">Process Name</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium text-right">CPU</th>
                  <th className="py-2 px-3 font-medium text-right">Memory</th>
                  <th className="py-2 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {simRunning && (
                  <tr className="bg-emerald-950/20 hover:bg-emerald-950/35">
                    <td className="py-2 px-3 font-sans font-semibold text-emerald-300">
                      cm1.exe ({precompiled.mpiRanks} MPI ranks)
                    </td>
                    <td className="py-2 px-3 text-emerald-400">
                      Streaming #{simFileCount}.nc
                    </td>
                    <td className="py-2 px-3 text-right text-slate-200">
                      {(currentCpu * 0.78).toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right text-slate-200">12,480 MB</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        onClick={onAbortSim}
                        className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-sans text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        End Sim
                      </button>
                    </td>
                  </tr>
                )}

                {openApps.map((id) => {
                  const isVis = id === 'visitor';
                  const cpuPct =
                    isVis && visitorLoadedName
                      ? '18.4%'
                      : id === 'shell' && simRunning
                        ? '4.2%'
                        : '0.6%';
                  const memMb =
                    isVis && visitorLoadedName
                      ? '3,420 MB'
                      : id === 'discord'
                        ? '412 MB'
                        : id === 'browser'
                          ? '680 MB'
                          : '185 MB';

                  return (
                    <tr key={id} className="hover:bg-white/5">
                      <td className="py-2 px-3 font-sans font-medium text-slate-100">
                        <button
                          onClick={() => onFocusApp(id)}
                          className="hover:text-[#60CDFF] text-left"
                        >
                          {appLabels[id]}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-slate-400 font-sans">
                        {windows[id].isMinimized ? 'Minimized' : 'Running'}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-300">{cpuPct}</td>
                      <td className="py-2 px-3 text-right text-slate-300">{memMb}</td>
                      <td className="py-2 px-3 text-right space-x-1.5">
                        <button
                          onClick={() => onFocusApp(id)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-sans text-[11px]"
                        >
                          Switch To
                        </button>
                        <button
                          onClick={() => onCloseApp(id)}
                          className="px-2 py-1 rounded bg-rose-900/60 hover:bg-rose-600 text-rose-100 font-sans text-[11px] inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3 h-3" />
                          End Task
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'performance' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded bg-[#161C28] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-sky-400" />
                  CPU ({totalThreads} Logical Processors)
                </span>
                <span className="text-sm font-mono font-bold tabular-nums text-sky-300">
                  {Math.round(currentCpu)}%
                </span>
              </div>
              <SparkGraph
                values={cpuSeries}
                stroke="#38bdf8"
                fill="rgba(56, 189, 248, 0.16)"
              />
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400">
                <span>MPI Ranks: {precompiled.mpiRanks}</span>
                <span>OpenMP Threads: {precompiled.ompThreads}</span>
              </div>
            </div>

            <div className="p-3 rounded bg-[#161C28] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  GPU WebGL2 Raymarch Engine
                </span>
                <span className="text-sm font-mono font-bold tabular-nums text-emerald-300">
                  {Math.round(currentGpu)}%
                </span>
              </div>
              <SparkGraph
                values={gpuSeries}
                stroke="#34d399"
                fill="rgba(52, 211, 153, 0.16)"
              />
              <div className="text-[11px] font-mono text-slate-400 truncate">
                Viewport: {visitorLoadedName ?? 'Idle (No database open)'}
              </div>
            </div>

            <div className="p-3 rounded bg-[#161C28] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-amber-400" />
                  Memory (64.0 GB DDR5)
                </span>
                <span className="text-sm font-mono font-bold tabular-nums text-amber-300">
                  {currentMemGb} GB
                </span>
              </div>
              <SparkGraph
                values={memSeries}
                stroke="#f59e0b"
                fill="rgba(245, 158, 11, 0.16)"
              />
            </div>

            <div className="p-3 rounded bg-[#161C28] border border-slate-800 flex flex-col justify-between space-y-2 text-xs">
              <div className="font-semibold text-slate-200">NetCDF Output Stream</div>
              <div className="space-y-1 font-mono tabular-nums text-[11px] text-slate-300">
                <div>Directory: C:\CM1\cm1r21.1\run\cm1out\</div>
                <div>Files Written: {simFileCount} cm1out_*.nc</div>
                <div>Format: {precompiled.netcdfFormat}</div>
              </div>
              <button
                onClick={onOpenShell}
                className="px-3 py-1.5 rounded bg-[#0078D4] hover:bg-[#106EBE] text-white font-semibold flex items-center justify-center gap-1.5"
              >
                <Terminal className="w-3.5 h-3.5" />
                Open StormShell
              </button>
            </div>
          </div>
        )}

        {tab === 'mpi' && (
          <div className="max-w-lg space-y-3">
            <div className="p-3.5 rounded bg-[#161C28] border border-slate-800 space-y-3 text-xs">
              <div className="font-semibold text-slate-100">
                CM1r21.1 Runtime Execution Affinity
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-400 block">MPI Ranks</span>
                  <select
                    value={precompiled.mpiRanks}
                    onChange={(e) =>
                      onChangePrecompiled({
                        ...precompiled,
                        mpiRanks: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#0E131C] border border-slate-700 rounded px-2 py-1.5 font-mono text-slate-100"
                  >
                    {[1, 2, 4, 8, 16].map((n) => (
                      <option key={n} value={n}>
                        {n} ranks
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400 block">OpenMP Threads / Rank</span>
                  <select
                    value={precompiled.ompThreads}
                    onChange={(e) =>
                      onChangePrecompiled({
                        ...precompiled,
                        ompThreads: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#0E131C] border border-slate-700 rounded px-2 py-1.5 font-mono text-slate-100"
                  >
                    {[1, 2, 4, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} threads
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="text-slate-300 font-sans">Time Step Speedup</span>
                  <span className="text-sky-300">{precompiled.timeAccel.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={3.0}
                  step={0.1}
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

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={onOpenShell}
                  className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  Launch in StormShell
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
