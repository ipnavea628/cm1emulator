import { useEffect, useRef, useState } from 'react';
import { Box, Play, Square, Trash2 } from 'lucide-react';
import type { PrecompiledCM1Profile, VFileEntry } from '../../types/os';
import {
  CM1_DOWNLOADS,
  CM1_OUT,
  CM1_ROOT,
  CM1_RUN,
  CM1_SRC,
} from '../../lib/cm1Workspace';

export interface ShellLogLine {
  id: string;
  text: string;
  tone: 'normal' | 'cmd' | 'info' | 'warn' | 'err' | 'ok';
}

interface StormShellAppProps {
  logs: ShellLogLine[];
  simRunning: boolean;
  simProgress: number;
  simFileCount: number;
  simStatsText: string;
  precompiled: PrecompiledCM1Profile;
  entries: VFileEntry[];
  hasSimOutput: boolean;
  onAppendLog: (text: string, tone?: ShellLogLine['tone']) => void;
  onClearLogs: () => void;
  onStartSim: () => void;
  onAbortSim: () => void;
  onOpenVisitorLatest: () => void;
  onOpenSharpVue: () => void;
  onOpenEditor: () => void;
}

const HOME_DIR = 'C:/Users/Researcher';
const CM1_BASE = 'C:/CM1';

const VALID_DIRS = new Set([
  HOME_DIR,
  'C:/Users',
  'C:/',
  CM1_BASE,
  CM1_ROOT,
  CM1_RUN,
  CM1_OUT,
  CM1_SRC,
  CM1_DOWNLOADS,
]);

function normalizeCdTarget(rawTarget: string, currentCwd: string): string | null {
  const cleaned = rawTarget.trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/');
  if (!cleaned || cleaned === '~') return HOME_DIR;
  if (cleaned === '.') return currentCwd;

  // Handle drive-relative or full paths case-insensitively against known directories
  const resolveCanonical = (candidate: string): string | null => {
    const trimmed = candidate.replace(/\/+$/, '') || 'C:/';
    const lower = trimmed.toLowerCase();
    for (const d of VALID_DIRS) {
      if (d.toLowerCase() === lower) return d;
    }
    return null;
  };

  if (cleaned === '..') {
    if (currentCwd === 'C:/') return 'C:/';
    const idx = currentCwd.lastIndexOf('/');
    const parent = idx <= 2 ? 'C:/' : currentCwd.slice(0, idx);
    return resolveCanonical(parent);
  }

  if (/^[a-z]:/i.test(cleaned)) {
    return resolveCanonical(cleaned);
  }

  if (cleaned.startsWith('/')) {
    return resolveCanonical(`C:${cleaned}`);
  }

  // Relative segment(s), e.g. "run", "cm1\cm1r21.1\run", "../src"
  const baseParts = currentCwd === 'C:/' ? ['C:'] : currentCwd.split('/');
  const relParts = cleaned.split('/').filter(Boolean);
  const stack = [...baseParts];
  for (const part of relParts) {
    if (part === '.') continue;
    if (part === '..') {
      if (stack.length > 1) stack.pop();
    } else {
      stack.push(part);
    }
  }
  const joined = stack.length === 1 ? 'C:/' : stack.join('/');
  const direct = resolveCanonical(joined);
  if (direct) return direct;

  // Allow convenient `cd cm1\cm1r21.1\run` from anywhere inside C:\Users\Researcher
  if (currentCwd === HOME_DIR && relParts[0]?.toLowerCase() === 'cm1') {
    return resolveCanonical(`C:/${relParts.join('/')}`);
  }

  return null;
}

export function StormShellApp({
  logs,
  simRunning,
  simProgress: _simProgress,
  simFileCount,
  simStatsText,
  precompiled,
  entries,
  hasSimOutput,
  onAppendLog,
  onClearLogs,
  onStartSim,
  onAbortSim,
  onOpenVisitorLatest,
  onOpenSharpVue,
  onOpenEditor,
}: StormShellAppProps) {
  const [cwd, setCwd] = useState<string>(HOME_DIR);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([
    'cd C:\\CM1\\cm1r21.1\\run',
    '.\\cm1.exe',
  ]);
  const [histIdx, setHistIdx] = useState(-1);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [logs.length]);

  const winCwd = cwd.replace(/\//g, '\\');
  const inRunDir = cwd === CM1_RUN;

  const listDirectory = (dir: string) => {
    if (dir === HOME_DIR) {
      return [
        'd-----                  Desktop',
        'd-----                  Documents',
        'd-----                  Downloads',
        'l-----  -> C:\\CM1       CM1',
      ];
    }
    if (dir === 'C:/Users') {
      return ['d-----                  Researcher'];
    }
    if (dir === 'C:/') {
      return [
        'd-----                  CM1',
        'd-----                  Users',
      ];
    }
    if (dir === CM1_BASE) {
      return ['d-----                  cm1r21.1'];
    }
    const children = entries.filter((e) => e.parentPath === dir);
    if (children.length === 0) return ['(empty directory)'];
    return children.map(
      (e) =>
        `${e.kind === 'folder' ? 'd-----' : '-a----'}  ${e.sizeLabel.padEnd(20)}  ${e.name}`
    );
  };

  const tryLaunchCM1 = () => {
    if (!inRunDir) {
      onAppendLog(
        `Error: cm1.exe is not in ${winCwd}. Enter "cd C:\\CM1\\cm1r21.1\\run" first before running .\\cm1.exe.`,
        'err'
      );
      return;
    }
    if (simRunning) {
      onAppendLog('cm1.exe is already running. Press Ctrl+C or click Stop Sim first.', 'warn');
      return;
    }
    onStartSim();
  };

  const runCommand = (raw: string) => {
    const cmd = raw.trim();
    onAppendLog(`PS ${winCwd}> ${cmd}`, 'cmd');
    if (!cmd) return;

    setHistory((prev) => [cmd, ...prev.slice(0, 30)]);
    setHistIdx(-1);

    const lower = cmd.toLowerCase();

    if (lower === 'clear' || lower === 'cls') {
      onClearLogs();
      return;
    }

    if (lower === 'pwd') {
      onAppendLog(winCwd, 'normal');
      return;
    }

    if (lower === 'help') {
      onAppendLog(
        [
          'StormShell (PowerShell) CM1 Commands:',
          '  cd C:\\CM1\\cm1r21.1\\run   Navigate to the CM1 run folder (required first)',
          '  .\\cm1.exe                 Run CM1 using namelist.input & input_sounding',
          '  mpirun -np 8 .\\cm1.exe     Launch MPI multi-rank CM1 simulation',
          '  stop                       Stop active simulation (or press Ctrl+C)',
          '  ls / dir                   List files in current directory',
          '  pwd                        Print current working directory',
          '  cat <file>                 Print contents of namelist.input or sounding',
          '  visitor                    Open VisItor 3D',
          '  sharpvue                   Open SHARPvue Skew-T workbench',
          '  edit                       Open NamelistPad',
          '  clear                      Clear terminal buffer',
        ].join('\n'),
        'info'
      );
      return;
    }

    if (lower === 'stop' || lower === 'kill') {
      if (simRunning) {
        onAbortSim();
      } else {
        onAppendLog('No active cm1.exe process is currently running.', 'warn');
      }
      return;
    }

    if (
      lower === '.\\cm1.exe' ||
      lower === './cm1.exe' ||
      lower === 'cm1.exe' ||
      lower.startsWith('mpirun') ||
      lower.startsWith('mpiexec')
    ) {
      tryLaunchCM1();
      return;
    }

    if (lower === 'ls' || lower === 'dir') {
      onAppendLog(listDirectory(cwd).join('\n'), 'normal');
      return;
    }

    if (lower === 'cd' || lower.startsWith('cd ') || lower.startsWith('set-location ')) {
      const target = cmd.replace(/^(cd|set-location)\s*/i, '');
      if (!target) {
        onAppendLog(winCwd, 'normal');
        return;
      }
      const next = normalizeCdTarget(target, cwd);
      if (!next) {
        onAppendLog(
          `cd : Cannot find path '${target}'. Try: cd C:\\CM1\\cm1r21.1\\run`,
          'err'
        );
        return;
      }
      setCwd(next);
      return;
    }

    if (lower.startsWith('cat ') || lower.startsWith('type ') || lower.startsWith('head ')) {
      const fileArg = cmd.split(/\s+/).slice(1).join(' ').replace(/^\.\\/, '');
      const match = entries.find(
        (e) => e.parentPath === cwd && e.name.toLowerCase() === fileArg.toLowerCase()
      );
      if (!match) {
        onAppendLog(`Cannot find file '${fileArg}' in ${winCwd}.`, 'err');
        return;
      }
      if (match.content) {
        onAppendLog(match.content.split('\n').slice(0, 28).join('\n'), 'normal');
      } else {
        onAppendLog(`[Binary/NetCDF file: ${match.name} (${match.sizeLabel})]`, 'info');
      }
      return;
    }

    if (lower.startsWith('visitor')) {
      onOpenVisitorLatest();
      onAppendLog('Launching VisItor 3D...', 'ok');
      return;
    }

    if (lower === 'sharpvue') {
      onOpenSharpVue();
      return;
    }

    if (lower === 'edit' || lower === 'namelistpad') {
      onOpenEditor();
      return;
    }

    onAppendLog(
      `'${cmd}' is not recognized. Type 'cd C:\\CM1\\cm1r21.1\\run' or 'help'.`,
      'err'
    );
  };

  return (
    <div
      className="h-full flex flex-col bg-[#012456] text-zinc-100"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && simRunning) {
          e.preventDefault();
          onAbortSim();
        }
      }}
    >
      {/* PowerShell Control Strip */}
      <div className="px-3 py-2 border-b border-white/15 bg-[#1B1E24] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs font-mono text-zinc-200 min-w-0">
          <span className="font-semibold text-white">Windows PowerShell (StormShell)</span>
          <span className="text-zinc-500 hidden sm:inline">·</span>
          <span className="text-zinc-300 truncate hidden sm:inline">
            {simRunning
              ? `Endless .nc stream active (${simFileCount} files) · Close or Stop to halt`
              : inRunDir
                ? `Ready in run\\ (${precompiled.compiler} · ${precompiled.mpiRanks} ranks)`
                : `Enter: cd C:\\CM1\\cm1r21.1\\run`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!simRunning ? (
            <button
              onClick={tryLaunchCM1}
              title={
                inRunDir
                  ? 'Run .\\cm1.exe in C:\\CM1\\cm1r21.1\\run'
                  : 'First cd into C:\\CM1\\cm1r21.1\\run'
              }
              className={`min-h-[34px] px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                inRunDir
                  ? 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                  : 'bg-[#2D323C] text-zinc-300 hover:bg-[#3A404D]'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              <span>{inRunDir ? 'Run .\\cm1.exe' : 'cd to run\\ first'}</span>
            </button>
          ) : (
            <button
              onClick={onAbortSim}
              className="min-h-[34px] px-3 py-1 rounded bg-[#C42B1C] hover:bg-[#DC2626] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Sim (Ctrl+C)</span>
            </button>
          )}

          {hasSimOutput && (
            <button
              onClick={onOpenVisitorLatest}
              title="Open VisItor 3D (load your .nc files manually)"
              className="min-h-[34px] px-2.5 py-1 rounded bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Box className="w-3.5 h-3.5" />
              <span>Open VisItor 3D</span>
            </button>
          )}

          <button
            onClick={onClearLogs}
            className="min-h-[34px] px-2 py-1 rounded bg-[#2D323C] hover:bg-[#3A404D] text-zinc-300 text-xs flex items-center gap-1"
            title="Clear console"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Endless Simulation Output Status */}
      {(simRunning || simStatsText) && (
        <div className="px-3 py-1.5 border-b border-white/10 bg-[#011C45] flex items-center justify-between gap-3 text-[11px] font-mono shrink-0">
          <div className="truncate text-sky-200">{simStatsText || 'Ready'}</div>
          <div className="flex items-center gap-2 shrink-0">
            {simRunning ? (
              <span className="text-emerald-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>STREAMING · {simFileCount} .nc</span>
              </span>
            ) : (
              <span className="text-zinc-400">
                HALTED · {simFileCount} .nc saved
              </span>
            )}
          </div>
        </div>
      )}

      {/* Terminal Output Stream */}
      <div
        onClick={() => inputRef.current?.focus()}
        className="flex-1 min-h-0 overflow-y-auto sci-scroll p-3 font-mono text-xs leading-relaxed space-y-1 cursor-text select-text"
      >
        {logs.map((line) => (
          <pre
            key={line.id}
            className={`whitespace-pre-wrap break-words font-mono ${
              line.tone === 'cmd'
                ? 'text-amber-300 font-semibold'
                : line.tone === 'ok'
                  ? 'text-emerald-300'
                  : line.tone === 'warn'
                    ? 'text-amber-200'
                    : line.tone === 'err'
                      ? 'text-rose-400'
                      : line.tone === 'info'
                        ? 'text-sky-300'
                        : 'text-slate-200'
            }`}
          >
            {line.text}
          </pre>
        ))}
        <div ref={endRef} />
      </div>

      {/* PowerShell Prompt Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const val = input;
          setInput('');
          runCommand(val);
        }}
        className="px-3 py-2 border-t border-slate-800 bg-[#030B1A] flex items-center gap-2 font-mono text-xs shrink-0"
      >
        <span className="text-sky-300 whitespace-nowrap shrink-0">
          PS {winCwd}&gt;
        </span>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && history.length > 0) {
              e.preventDefault();
              const nextIdx = Math.min(history.length - 1, histIdx + 1);
              setHistIdx(nextIdx);
              setInput(history[nextIdx]);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              const nextIdx = histIdx - 1;
              if (nextIdx < 0) {
                setHistIdx(-1);
                setInput('');
              } else {
                setHistIdx(nextIdx);
                setInput(history[nextIdx]);
              }
            }
          }}
          placeholder={
            inRunDir
              ? 'Enter .\\cm1.exe or mpirun -np 8 .\\cm1.exe'
              : 'Enter: cd C:\\CM1\\cm1r21.1\\run'
          }
          className="flex-1 bg-transparent text-slate-100 placeholder:text-slate-500 focus:outline-none min-w-0"
        />
      </form>
    </div>
  );
}
