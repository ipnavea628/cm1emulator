import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AppWindow,
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Check,
  ChevronRight,
  Cpu,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Monitor,
  Palette,
  Play,
  Replace,
  RotateCcw,
  Search,
  Settings,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { VFileEntry, VFileKind, VirtualDriveInfo } from '../../types/os';
import {
  CM1_DOWNLOADS,
  CM1_OUT,
  CM1_ROOT,
  CM1_RUN,
  DRIVE_C,
  DRIVE_D,
  DRIVE_E,
  PROGRAM_FILES,
  THIS_PC_ROOT,
  USER_DESKTOP,
  USER_DOCS,
  USER_DOWNLOADS,
  formatBytes,
} from '../../lib/cm1Workspace';

interface Cm1ExplorerAppProps {
  entries: VFileEntry[];
  drives: VirtualDriveInfo[];
  requestedDir?: { path: string; nonce: number } | null;
  onOpenFile: (entry: VFileEntry) => void;
  onReplaceWithDownloaded: (entry: VFileEntry) => string;
  onDeleteDownloaded: (downloadedId: string) => void;
  onCreateCustomEntry?: (
    parentPath: string,
    name: string,
    kind: 'folder' | 'text',
    content?: string
  ) => void;
  onUpdateCustomFile?: (customId: string, content: string) => void;
  onDeleteCustomEntry?: (customId: string) => void;
  onImportLocalFile: (file: File) => void;
  onResetWorkspaceFiles: () => void;
  onOpenShell: () => void;
}

const QUICK_ACCESS_LOCATIONS = [
  { label: 'Desktop', path: USER_DESKTOP, icon: Monitor },
  { label: 'Documents', path: USER_DOCS, icon: FileText },
  { label: 'Downloads', path: USER_DOWNLOADS, icon: Download },
  { label: 'CM1 run', path: CM1_RUN, icon: FolderOpen },
  { label: 'cm1out (.nc)', path: CM1_OUT, icon: Box },
  { label: 'StormCord DL', path: CM1_DOWNLOADS, icon: Download },
  { label: 'Program Files', path: PROGRAM_FILES, icon: AppWindow },
];

function iconForKind(kind: VFileKind, size: 'sm' | 'lg' = 'sm') {
  const cls = size === 'lg' ? 'w-8 h-8 shrink-0' : 'w-4 h-4 shrink-0';
  switch (kind) {
    case 'drive':
      return <HardDrive className={`${cls} text-sky-400`} />;
    case 'folder':
      return <Folder className={`${cls} text-amber-400`} />;
    case 'app':
      return <AppWindow className={`${cls} text-sky-400`} />;
    case 'namelist':
      return <FileText className={`${cls} text-sky-400`} />;
    case 'sounding':
    case 'sharppy':
      return <Activity className={`${cls} text-emerald-400`} />;
    case 'palette':
      return <Palette className={`${cls} text-amber-400`} />;
    case 'binary':
      return <Cpu className={`${cls} text-rose-400`} />;
    case 'netcdf':
      return <Box className={`${cls} text-blue-400`} />;
    case 'fortran':
    case 'makefile':
      return <FileCode2 className={`${cls} text-violet-400`} />;
    case 'config':
      return <Settings className={`${cls} text-slate-300`} />;
    case 'image':
      return <ImageIcon className={`${cls} text-pink-400`} />;
    case 'archive':
      return <Archive className={`${cls} text-amber-300`} />;
    default:
      return <FileText className={`${cls} text-zinc-400`} />;
  }
}

function actionLabelForKind(kind: VFileKind, hasApp?: boolean): string {
  if (hasApp) return 'Launch App';
  switch (kind) {
    case 'drive':
    case 'folder':
      return 'Open';
    case 'binary':
      return 'Configure';
    case 'netcdf':
      return 'View in VisItor 3D';
    case 'palette':
      return 'Load into VisItor 3D';
    case 'sharppy':
      return 'Open SHARPvue';
    case 'namelist':
    case 'sounding':
    case 'fortran':
    case 'makefile':
      return 'Edit in NamelistPad';
    default:
      return 'Inspect';
  }
}

function barColorForPct(pct: number): string {
  if (pct >= 90) return 'bg-rose-500';
  if (pct >= 75) return 'bg-amber-500';
  return 'bg-[#0078D4]';
}

function getParentDir(path: string): string {
  if (path === THIS_PC_ROOT) return THIS_PC_ROOT;
  if (path === DRIVE_C || path === DRIVE_D || path === DRIVE_E) return THIS_PC_ROOT;
  const idx = path.lastIndexOf('/');
  if (idx <= 2) {
    // e.g. 'C:/CM1' -> 'C:/'
    return `${path.slice(0, 2)}/`;
  }
  return path.slice(0, idx);
}

type SortKey = 'name' | 'kind' | 'size';

export function Cm1ExplorerApp({
  entries,
  drives,
  requestedDir,
  onOpenFile,
  onReplaceWithDownloaded,
  onDeleteDownloaded,
  onCreateCustomEntry,
  onUpdateCustomFile,
  onDeleteCustomEntry,
  onImportLocalFile,
  onResetWorkspaceFiles,
  onOpenShell,
}: Cm1ExplorerAppProps) {
  const [history, setHistory] = useState<string[]>([THIS_PC_ROOT]);
  const [histIdx, setHistIdx] = useState(0);
  const currentDir = history[histIdx] ?? THIS_PC_ROOT;

  const [selectedPath, setSelectedPath] = useState<string | null>(DRIVE_C);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'details' | 'grid'>('details');
  const [sortBy, setSortBy] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [replaceNotice, setReplaceNotice] = useState<string | null>(null);
  const [createMode, setCreateMode] = useState<'folder' | 'text' | null>(null);
  const [createName, setCreateName] = useState('');
  const [editingCustomContent, setEditingCustomContent] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const navigateTo = (targetDir: string) => {
    setSearch('');
    setCreateMode(null);
    setEditingCustomContent(null);
    if (targetDir === currentDir) return;
    setHistory((prev) => {
      const sliced = prev.slice(0, histIdx + 1);
      return [...sliced, targetDir];
    });
    setHistIdx((prev) => prev + 1);
    setSelectedPath(targetDir === THIS_PC_ROOT ? DRIVE_C : null);
  };

  useEffect(() => {
    if (requestedDir?.path) {
      navigateTo(requestedDir.path);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedDir]);

  const notifyReplace = (msg: string) => {
    setReplaceNotice(msg);
    window.setTimeout(() => setReplaceNotice(null), 2600);
  };

  const dirItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? entries.filter(
          (e) =>
            e.kind !== 'drive' &&
            (e.name.toLowerCase().includes(q) || e.path.toLowerCase().includes(q))
        )
      : entries.filter((e) => e.parentPath === currentDir);

    const priority = (k: VFileKind) => (k === 'drive' ? 0 : k === 'folder' ? 1 : 2);

    return [...list].sort((a, b) => {
      const pa = priority(a.kind);
      const pb = priority(b.kind);
      if (pa !== pb) return pa - pb;

      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'kind') cmp = a.kind.localeCompare(b.kind);
      else cmp = (a.sizeBytes ?? 0) - (b.sizeBytes ?? 0);
      return sortAsc ? cmp : -cmp;
    });
  }, [entries, currentDir, search, sortBy, sortAsc]);

  const selectedEntry =
    entries.find((e) => e.path === selectedPath) ?? dirItems[0] ?? null;

  useEffect(() => {
    if (selectedEntry?.isCustom && selectedEntry.kind !== 'folder') {
      setEditingCustomContent(selectedEntry.content ?? '');
    } else {
      setEditingCustomContent(null);
    }
  }, [selectedEntry?.path, selectedEntry?.isCustom, selectedEntry?.kind, selectedEntry?.content]);

  const breadcrumbs = useMemo(() => {
    if (currentDir === THIS_PC_ROOT) {
      return [{ label: 'This PC', path: THIS_PC_ROOT }];
    }
    const drivePrefix = currentDir.slice(0, 3); // e.g. 'C:/'
    const rest = currentDir.slice(3).split('/').filter(Boolean);
    const crumbs: { label: string; path: string }[] = [
      { label: 'This PC', path: THIS_PC_ROOT },
      { label: drivePrefix.slice(0, 2), path: drivePrefix },
    ];
    let acc = drivePrefix;
    for (const seg of rest) {
      acc = acc.endsWith('/') ? `${acc}${seg}` : `${acc}/${seg}`;
      crumbs.push({ label: seg, path: acc });
    }
    return crumbs;
  }, [currentDir]);

  const goBack = () => {
    if (histIdx > 0) {
      setHistIdx((i) => i - 1);
      setSearch('');
    }
  };

  const goForward = () => {
    if (histIdx < history.length - 1) {
      setHistIdx((i) => i + 1);
      setSearch('');
    }
  };

  const goUp = () => {
    if (currentDir === THIS_PC_ROOT) return;
    navigateTo(getParentDir(currentDir));
  };

  const handleActivate = (entry: VFileEntry) => {
    if (entry.kind === 'folder' || entry.kind === 'drive') {
      navigateTo(entry.path);
      return;
    }
    onOpenFile(entry);
  };

  const handleSort = (key: SortKey) => {
    if (sortBy === key) setSortAsc((v) => !v);
    else {
      setSortBy(key);
      setSortAsc(true);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = createName.trim().replace(/[\\/:"*?<>|]/g, '_');
    if (!trimmed || !createMode || currentDir === THIS_PC_ROOT) return;
    const finalName =
      createMode === 'text' && !trimmed.includes('.') ? `${trimmed}.txt` : trimmed;
    onCreateCustomEntry?.(
      currentDir,
      finalName,
      createMode,
      createMode === 'text' ? `# ${finalName}\nCreated in CM1 Emulator File Explorer\n` : undefined
    );
    setCreateMode(null);
    setCreateName('');
    notifyReplace(`Created ${createMode === 'folder' ? 'folder' : 'file'} "${finalName}"`);
  };

  // Aggregate total hard disk metrics across all drives
  const systemStorage = useMemo(() => {
    const totalBytes = drives.reduce((s, d) => s + d.totalBytes, 0);
    const usedBytes = drives.reduce((s, d) => s + d.usedBytes, 0);
    const freeBytes = Math.max(0, totalBytes - usedBytes);
    const usedPct = totalBytes > 0 ? (usedBytes / totalBytes) * 100 : 0;
    return { totalBytes, usedBytes, freeBytes, usedPct };
  }, [drives]);

  const activeDrive: VirtualDriveInfo = useMemo(() => {
    const letter = currentDir.startsWith('D:/')
      ? 'D:'
      : currentDir.startsWith('E:/')
        ? 'E:'
        : selectedEntry?.driveLetter ?? 'C:';
    return drives.find((d) => d.letter === letter) ?? drives[0];
  }, [currentDir, drives, selectedEntry]);

  const isThisPcView = currentDir === THIS_PC_ROOT && !search.trim();

  const quickFolderCards = useMemo(
    () => [
      { label: 'CM1 Run Config', sub: 'C:\\CM1\\cm1r21.1\\run', path: CM1_RUN, icon: FolderOpen, color: 'text-amber-400' },
      { label: 'cm1out (.nc)', sub: 'NetCDF Simulation Outputs', path: CM1_OUT, icon: Box, color: 'text-sky-400' },
      { label: 'StormCord Downloads', sub: 'Shared Namelists & Palettes', path: CM1_DOWNLOADS, icon: Download, color: 'text-emerald-400' },
      { label: 'Documents & Notes', sub: 'Research Notes & Guides', path: USER_DOCS, icon: FileText, color: 'text-indigo-400' },
      { label: 'Program Files', sub: 'Installed CM1 Emulator Apps', path: PROGRAM_FILES, icon: AppWindow, color: 'text-cyan-400' },
      { label: 'Historical Cases', sub: 'D:\\Historical_Cases', path: 'D:/Historical_Cases', icon: Archive, color: 'text-violet-400' },
    ],
    []
  );

  return (
    <div className="h-full flex flex-col bg-[#191919] text-zinc-200 select-none">
      {/* Top Explorer Navigation & Command Bar */}
      <div className="px-3 py-2 border-b border-[#2C2C2C] bg-[#202020] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 min-w-0 flex-1">
          <button
            onClick={goBack}
            disabled={histIdx <= 0}
            className="min-h-[32px] px-2 rounded bg-[#2B2B2B] hover:bg-[#363636] disabled:opacity-35 text-zinc-200 flex items-center justify-center shrink-0"
            title="Back"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={goForward}
            disabled={histIdx >= history.length - 1}
            className="min-h-[32px] px-2 rounded bg-[#2B2B2B] hover:bg-[#363636] disabled:opacity-35 text-zinc-200 flex items-center justify-center shrink-0"
            title="Forward"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={goUp}
            disabled={currentDir === THIS_PC_ROOT}
            className="min-h-[32px] px-2 rounded bg-[#2B2B2B] hover:bg-[#363636] disabled:opacity-35 text-zinc-200 flex items-center justify-center shrink-0"
            title="Up one level"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>

          {/* Breadcrumb Address Bar */}
          <div className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#141414] border border-[#333333] text-xs font-mono text-zinc-300 overflow-x-auto min-w-0 flex-1">
            {breadcrumbs.map((bc, idx) => (
              <div key={bc.path} className="flex items-center gap-1 shrink-0">
                {idx > 0 && <ChevronRight className="w-3 h-3 text-zinc-500" />}
                <button
                  onClick={() => navigateTo(bc.path)}
                  className={`hover:text-sky-300 transition-colors ${
                    idx === breadcrumbs.length - 1 ? 'text-white font-semibold' : 'text-zinc-400'
                  }`}
                >
                  {bc.label}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <div className="relative hidden sm:block">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all drives..."
              className="w-36 lg:w-44 pl-8 pr-2 py-1.5 rounded bg-[#141414] border border-[#333333] text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-[#0078D4]"
            />
          </div>

          {!isThisPcView && (
            <div className="flex items-center rounded bg-[#2B2B2B] p-0.5 border border-[#383838]">
              <button
                onClick={() => setViewMode('details')}
                className={`p-1 rounded-xs ${
                  viewMode === 'details' ? 'bg-[#0078D4] text-white' : 'text-zinc-400 hover:text-white'
                }`}
                title="Details view"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1 rounded-xs ${
                  viewMode === 'grid' ? 'bg-[#0078D4] text-white' : 'text-zinc-400 hover:text-white'
                }`}
                title="Icon grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {onCreateCustomEntry && currentDir !== THIS_PC_ROOT && (
            <>
              <button
                onClick={() => {
                  setCreateMode('folder');
                  setCreateName('New_Folder');
                }}
                className="min-h-[32px] px-2 py-1 rounded bg-[#2B2B2B] hover:bg-[#383838] text-xs text-zinc-100 flex items-center gap-1 whitespace-nowrap"
                title="Create new folder in current directory"
              >
                <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden xl:inline">New Folder</span>
              </button>
              <button
                onClick={() => {
                  setCreateMode('text');
                  setCreateName('notes.txt');
                }}
                className="min-h-[32px] px-2 py-1 rounded bg-[#2B2B2B] hover:bg-[#383838] text-xs text-zinc-100 flex items-center gap-1 whitespace-nowrap"
                title="Create new text file in current directory"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden xl:inline">New File</span>
              </button>
            </>
          )}

          <input
            ref={uploadRef}
            type="file"
            accept=".nc,.nc4,.cdf,.txt,.snd,.input,*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportLocalFile(f);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => uploadRef.current?.click()}
            className="min-h-[32px] px-2.5 py-1 rounded bg-[#2B2B2B] hover:bg-[#383838] text-xs font-medium text-zinc-100 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-sky-400" />
            <span>Import File</span>
          </button>
          <button
            onClick={onOpenShell}
            className="min-h-[32px] px-2.5 py-1 rounded bg-[#0078D4] hover:bg-[#106EBE] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>StormShell</span>
          </button>
        </div>
      </div>

      {/* Main Split: Left Navigation + Center Content + Right Inspector */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Sidebar Navigation & Live Drive Gauges */}
        <aside className="w-52 border-r border-[#2C2C2C] bg-[#1C1C1C] p-2 shrink-0 hidden md:flex flex-col justify-between overflow-y-auto sci-scroll">
          <div className="space-y-3">
            <div className="space-y-0.5">
              <button
                onClick={() => navigateTo(THIS_PC_ROOT)}
                className={`w-full px-2.5 py-2 rounded text-left text-xs flex items-center gap-2 transition-colors ${
                  currentDir === THIS_PC_ROOT && !search
                    ? 'bg-[#0078D4]/25 text-white font-semibold border-l-2 border-[#0078D4]'
                    : 'text-zinc-200 hover:bg-white/5 font-medium'
                }`}
              >
                <Monitor className="w-4 h-4 shrink-0 text-sky-400" />
                <span>This PC &amp; Disks</span>
              </button>
            </div>

            <div className="space-y-0.5">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Quick Access
              </div>
              {QUICK_ACCESS_LOCATIONS.map((loc) => {
                const Icon = loc.icon;
                const active = currentDir === loc.path && !search;
                return (
                  <button
                    key={loc.path}
                    onClick={() => navigateTo(loc.path)}
                    className={`w-full px-2.5 py-1.5 rounded text-left text-xs flex items-center gap-2 transition-colors ${
                      active
                        ? 'bg-[#0078D4]/25 text-white font-medium border-l-2 border-[#0078D4]'
                        : 'text-zinc-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                    <span className="truncate">{loc.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-1 border-t border-[#2A2A2A]">
              <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Storage Drives
              </div>
              {drives.map((drv) => {
                const active = currentDir.startsWith(drv.path) && !search;
                return (
                  <button
                    key={drv.id}
                    onClick={() => navigateTo(drv.path)}
                    className={`w-full px-2 py-1.5 rounded text-left transition-colors space-y-1 ${
                      active
                        ? 'bg-[#0078D4]/20 text-white border border-[#0078D4]/40'
                        : 'text-zinc-300 hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="flex items-center gap-1.5 font-medium truncate">
                        <HardDrive className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        <span className="truncate">{drv.name}</span>
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {Math.round(drv.usedPct)}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#111111] overflow-hidden">
                      <div
                        className={`h-full ${barColorForPct(drv.usedPct)}`}
                        style={{ width: `${Math.max(2, drv.usedPct)}%` }}
                      />
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500">
                      {formatBytes(drv.freeBytes)} free of {formatBytes(drv.totalBytes)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={onResetWorkspaceFiles}
            className="mt-3 w-full px-2.5 py-2 rounded text-left text-[11px] text-zinc-400 hover:text-zinc-200 hover:bg-white/5 flex items-center gap-2 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset CM1 Config</span>
          </button>
        </aside>

        {/* Center Main Pane */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Mobile quick navigation strip */}
          <div className="flex md:hidden items-center gap-1 px-2 py-1.5 border-b border-[#2C2C2C] bg-[#1C1C1C] overflow-x-auto shrink-0">
            <button
              onClick={() => navigateTo(THIS_PC_ROOT)}
              className={`min-h-[32px] px-2.5 py-1 rounded text-xs whitespace-nowrap shrink-0 ${
                currentDir === THIS_PC_ROOT && !search
                  ? 'bg-[#0078D4] text-white font-semibold'
                  : 'bg-[#2B2B2B] text-zinc-300'
              }`}
            >
              This PC
            </button>
            {drives.map((d) => (
              <button
                key={d.id}
                onClick={() => navigateTo(d.path)}
                className={`min-h-[32px] px-2.5 py-1 rounded text-xs whitespace-nowrap shrink-0 ${
                  currentDir.startsWith(d.path)
                    ? 'bg-[#0078D4] text-white font-semibold'
                    : 'bg-[#2B2B2B] text-zinc-300'
                }`}
              >
                {d.letter}
              </button>
            ))}
            {[
              { label: 'run', path: CM1_RUN },
              { label: 'cm1out', path: CM1_OUT },
              { label: 'Downloads', path: CM1_DOWNLOADS },
            ].map((loc) => (
              <button
                key={loc.path}
                onClick={() => navigateTo(loc.path)}
                className={`min-h-[32px] px-2.5 py-1 rounded text-xs whitespace-nowrap shrink-0 ${
                  currentDir === loc.path && !search
                    ? 'bg-[#0078D4] text-white font-semibold'
                    : 'bg-[#2B2B2B] text-zinc-300'
                }`}
              >
                {loc.label}
              </button>
            ))}
          </div>

          {/* Inline Create Folder / File Bar */}
          {createMode && (
            <form
              onSubmit={handleCreateSubmit}
              className="px-3 py-2 border-b border-[#0078D4]/40 bg-[#1B2536] flex items-center gap-2 shrink-0"
            >
              {createMode === 'folder' ? (
                <FolderPlus className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <FilePlus2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span className="text-xs text-zinc-200 whitespace-nowrap">
                New {createMode === 'folder' ? 'Folder' : 'File'}:
              </span>
              <input
                type="text"
                autoFocus
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                className="flex-1 max-w-xs px-2 py-1 rounded bg-[#111827] border border-[#3B82F6] text-xs font-mono text-white focus:outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-[#0078D4] hover:bg-[#106EBE] text-xs font-semibold text-white"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setCreateMode(null)}
                className="p-1 rounded hover:bg-white/10 text-zinc-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {/* Action / Replace Notice */}
          {replaceNotice && (
            <div className="px-3 py-1.5 border-b border-emerald-500/30 bg-emerald-950/50 text-xs text-emerald-200 flex items-center gap-1.5 shrink-0">
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>{replaceNotice}</span>
            </div>
          )}

          {/* View Body: Either "This PC" Overview (Drives & Disk Capacity) OR Folder Contents */}
          {isThisPcView ? (
            <div className="flex-1 overflow-y-auto sci-scroll p-4 space-y-5">
              {/* Total Workstation Hard Disk Capacity Summary */}
              <div className="p-4 rounded-lg bg-[#21242B] border border-[#323640] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-sky-400" />
                      <span>Workstation Storage &amp; Hard Disk Capacity</span>
                    </h2>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Live capacity across system NVMe, CM1 NetCDF scratch RAID, and observation vault.
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs font-bold text-sky-300">
                      {formatBytes(systemStorage.usedBytes)} used / {formatBytes(systemStorage.totalBytes)}
                    </div>
                    <div className="text-[11px] text-emerald-400">
                      {formatBytes(systemStorage.freeBytes)} available ({(100 - systemStorage.usedPct).toFixed(1)}% free)
                    </div>
                  </div>
                </div>

                {/* Segmented Multi-Drive Capacity Bar */}
                <div className="w-full h-3 rounded-full bg-[#121418] border border-[#2D313B] overflow-hidden flex">
                  {drives.flatMap((d) =>
                    d.breakdown.map((b) => {
                      const pct = (b.bytes / Math.max(1, systemStorage.totalBytes)) * 100;
                      if (pct < 0.2) return null;
                      return (
                        <div
                          key={`${d.id}_${b.label}`}
                          style={{ width: `${pct}%`, backgroundColor: b.color }}
                          title={`${d.letter} ${b.label}: ${formatBytes(b.bytes)}`}
                          className="h-full border-r border-black/25 last:border-r-0"
                        />
                      );
                    })
                  )}
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-300">
                  {drives.flatMap((d) =>
                    d.breakdown.map((b) => (
                      <div key={`${d.id}_${b.label}`} className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: b.color }}
                        />
                        <span className="text-zinc-400">{d.letter} {b.label}:</span>
                        <span className="font-mono text-zinc-200">{formatBytes(b.bytes)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Devices and Drives */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                  Devices and drives ({drives.length})
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
                  {drives.map((drv) => {
                    const isSel = selectedPath === drv.path;
                    return (
                      <div
                        key={drv.id}
                        onClick={() => setSelectedPath(drv.path)}
                        onDoubleClick={() => navigateTo(drv.path)}
                        className={`p-3.5 rounded-lg border cursor-pointer transition-colors space-y-2.5 ${
                          isSel
                            ? 'bg-[#0078D4]/15 border-[#0078D4]'
                            : 'bg-[#21242B] border-[#323640] hover:bg-[#262A33]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-md bg-[#161920] border border-[#353A46] flex items-center justify-center shrink-0">
                              <HardDrive className="w-5 h-5 text-sky-400" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {drv.name}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {drv.driveType} · {drv.filesystem}
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigateTo(drv.path);
                            }}
                            className="px-2 py-1 rounded bg-[#2B2F3A] hover:bg-[#0078D4] text-[11px] font-medium text-zinc-200 hover:text-white shrink-0"
                          >
                            Open
                          </button>
                        </div>

                        <div className="space-y-1">
                          <div className="w-full h-2.5 rounded bg-[#121418] border border-[#2F343E] overflow-hidden flex">
                            {drv.breakdown.map((b) => {
                              const pct = (b.bytes / Math.max(1, drv.totalBytes)) * 100;
                              if (pct < 0.25) return null;
                              return (
                                <div
                                  key={b.label}
                                  style={{ width: `${pct}%`, backgroundColor: b.color }}
                                  className="h-full"
                                  title={`${b.label}: ${formatBytes(b.bytes)}`}
                                />
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                            <span className="text-zinc-300">
                              {formatBytes(drv.freeBytes)} free of {formatBytes(drv.totalBytes)}
                            </span>
                            <span className="text-zinc-400">{drv.usedPct.toFixed(1)}% used</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick Folders */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
                  Workstation Folders
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {quickFolderCards.map((fc) => {
                    const Icon = fc.icon;
                    return (
                      <button
                        key={fc.path}
                        onClick={() => navigateTo(fc.path)}
                        className="p-3 rounded-lg bg-[#21242B] border border-[#323640] hover:bg-[#282C35] hover:border-[#4B5563] text-left flex items-center gap-3 transition-colors"
                      >
                        <div className="w-9 h-9 rounded-md bg-[#161920] border border-[#323640] flex items-center justify-center shrink-0">
                          <Icon className={`w-4 h-4 ${fc.color}`} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100 truncate">
                            {fc.label}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400 truncate">
                            {fc.sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            /* Icon Grid View */
            <div className="flex-1 overflow-y-auto sci-scroll p-3">
              {dirItems.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-500">
                  {currentDir === CM1_DOWNLOADS
                    ? 'No downloaded files yet. Use Download inside StormCord.'
                    : 'This folder is empty.'}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
                  {dirItems.map((entry) => {
                    const isSel = selectedEntry?.path === entry.path;
                    return (
                      <div
                        key={entry.path}
                        onClick={() => setSelectedPath(entry.path)}
                        onDoubleClick={() => handleActivate(entry)}
                        className={`p-3 rounded-lg border cursor-pointer flex flex-col items-center text-center gap-2 transition-colors ${
                          isSel
                            ? 'bg-[#0078D4]/20 border-[#0078D4] text-white'
                            : 'bg-[#202228] border-[#2E313A] hover:bg-white/5 text-zinc-300'
                        }`}
                      >
                        {iconForKind(entry.kind, 'lg')}
                        <div className="w-full">
                          <div className="text-xs font-mono truncate">{entry.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                            {entry.sizeLabel}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Details Table View */
            <div className="flex-1 overflow-y-auto sci-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#202020] border-b border-[#2C2C2C] text-[11px] text-zinc-400 z-10">
                  <tr>
                    <th className="py-2 px-3 font-medium">
                      <button
                        onClick={() => handleSort('name')}
                        className="hover:text-white flex items-center gap-1"
                      >
                        <span>Name</span>
                        {sortBy === 'name' && <span>{sortAsc ? '↑' : '↓'}</span>}
                      </button>
                    </th>
                    <th className="py-2 px-3 font-medium hidden sm:table-cell">
                      <button
                        onClick={() => handleSort('kind')}
                        className="hover:text-white flex items-center gap-1"
                      >
                        <span>Type</span>
                        {sortBy === 'kind' && <span>{sortAsc ? '↑' : '↓'}</span>}
                      </button>
                    </th>
                    <th className="py-2 px-3 font-medium text-right">
                      <button
                        onClick={() => handleSort('size')}
                        className="hover:text-white inline-flex items-center gap-1 ml-auto"
                      >
                        <span>Size / Info</span>
                        {sortBy === 'size' && <span>{sortAsc ? '↑' : '↓'}</span>}
                      </button>
                    </th>
                    <th className="py-2 px-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]">
                  {dirItems.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-zinc-500">
                        {currentDir === CM1_DOWNLOADS
                          ? 'No downloaded files yet. Use Download Namelist or Download Sounding inside StormCord.'
                          : 'No matching files in this folder.'}
                      </td>
                    </tr>
                  ) : (
                    dirItems.map((entry) => {
                      const isSel = selectedEntry?.path === entry.path;
                      return (
                        <tr
                          key={entry.path}
                          onClick={() => setSelectedPath(entry.path)}
                          onDoubleClick={() => handleActivate(entry)}
                          className={`cursor-pointer transition-colors ${
                            isSel
                              ? 'bg-[#0078D4]/20 text-white'
                              : 'hover:bg-white/5 text-zinc-300'
                          }`}
                        >
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2 min-w-0">
                              {iconForKind(entry.kind)}
                              <span className="font-mono truncate">{entry.name}</span>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-zinc-400 hidden sm:table-cell capitalize">
                            {entry.kind}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                            {entry.sizeLabel}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <div className="inline-flex items-center gap-1 justify-end">
                              {entry.isDownloaded && entry.kind !== 'palette' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const msg = onReplaceWithDownloaded(entry);
                                    notifyReplace(msg);
                                  }}
                                  className="px-2 py-1 rounded bg-emerald-600/20 border border-emerald-500/40 hover:bg-emerald-600 hover:text-white text-[11px] font-medium text-emerald-300 transition-colors whitespace-nowrap"
                                  title={
                                    entry.kind === 'namelist'
                                      ? 'Replace run\\namelist.input with this file'
                                      : 'Replace run\\input_sounding with this sounding'
                                  }
                                >
                                  {entry.kind === 'namelist'
                                    ? 'Replace namelist.input'
                                    : 'Replace Sounding'}
                                </button>
                              )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleActivate(entry);
                                }}
                                className="px-2.5 py-1 rounded bg-[#2B2B2B] hover:bg-[#0078D4] hover:text-white text-[11px] font-medium text-zinc-200 transition-colors whitespace-nowrap"
                              >
                                {actionLabelForKind(entry.kind, Boolean(entry.launchAppId))}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Explorer Bottom Status Bar with Live Active Disk Capacity */}
          <div className="h-6 px-3 border-t border-[#2C2C2C] bg-[#1D1D1D] flex items-center justify-between text-[10px] font-mono text-zinc-400 shrink-0">
            <div className="truncate">
              {isThisPcView
                ? `${drives.length} drives · ${formatBytes(systemStorage.freeBytes)} total free`
                : `${dirItems.length} item${dirItems.length === 1 ? '' : 's'}${
                    selectedEntry ? ` · Selected: ${selectedEntry.name}` : ''
                  }`}
            </div>
            <div className="truncate hidden sm:block">
              {activeDrive.letter} {formatBytes(activeDrive.freeBytes)} free /{' '}
              {formatBytes(activeDrive.totalBytes)} ({activeDrive.usedPct.toFixed(1)}% used)
            </div>
          </div>
        </div>

        {/* Right File & Drive Capacity Inspector */}
        {selectedEntry && (
          <aside className="w-72 border-l border-[#2C2C2C] bg-[#1C1C1C] p-3 hidden lg:flex flex-col gap-3 shrink-0 overflow-hidden">
            <div className="flex items-center gap-2">
              {iconForKind(selectedEntry.kind)}
              <div className="min-w-0">
                <div className="text-xs font-mono font-semibold text-zinc-100 truncate">
                  {selectedEntry.name}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {selectedEntry.modifiedAt} · {selectedEntry.sizeLabel}
                </div>
              </div>
            </div>

            {selectedEntry.kind === 'drive' && (
              (() => {
                const drv = drives.find((d) => d.path === selectedEntry.path) ?? activeDrive;
                return (
                  <div className="flex-1 min-h-0 overflow-y-auto sci-scroll space-y-3">
                    <div className="p-2.5 rounded bg-[#23262E] border border-[#323642] space-y-2 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Device Type</span>
                        <span className="text-zinc-100 font-medium">{drv.driveType}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">File System</span>
                        <span className="font-mono text-zinc-100">{drv.filesystem}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Capacity</span>
                        <span className="font-mono text-zinc-100">{formatBytes(drv.totalBytes)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Used Space</span>
                        <span className="font-mono text-sky-300">{formatBytes(drv.usedBytes)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Free Space</span>
                        <span className="font-mono text-emerald-400">{formatBytes(drv.freeBytes)}</span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-[#23262E] border border-[#323642] space-y-2">
                      <div className="text-[11px] font-semibold text-zinc-200">
                        Storage Breakdown
                      </div>
                      {drv.breakdown.map((b) => {
                        const pct = (b.bytes / Math.max(1, drv.totalBytes)) * 100;
                        return (
                          <div key={b.label} className="space-y-1">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-zinc-300 truncate">{b.label}</span>
                              <span className="font-mono text-zinc-400 shrink-0">
                                {formatBytes(b.bytes)}
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#121418] overflow-hidden">
                              <div
                                className="h-full"
                                style={{
                                  width: `${Math.max(1.5, pct)}%`,
                                  backgroundColor: b.color,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()
            )}

            {selectedEntry.isCustom && selectedEntry.kind !== 'folder' && editingCustomContent !== null ? (
              <div className="flex-1 min-h-0 flex flex-col gap-1.5">
                <textarea
                  value={editingCustomContent}
                  onChange={(e) => setEditingCustomContent(e.target.value)}
                  className="flex-1 min-h-0 w-full p-2 rounded bg-[#141414] border border-[#2F2F2F] text-[10px] font-mono text-zinc-200 leading-relaxed resize-none focus:outline-none focus:border-[#0078D4]"
                />
                {onUpdateCustomFile && selectedEntry.customId && (
                  <button
                    onClick={() => {
                      onUpdateCustomFile(selectedEntry.customId!, editingCustomContent);
                      notifyReplace(`Saved ${selectedEntry.name}`);
                    }}
                    className="py-1.5 px-2.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    Save File
                  </button>
                )}
              </div>
            ) : (
              selectedEntry.content &&
              selectedEntry.kind !== 'drive' && (
                <pre className="flex-1 min-h-0 overflow-auto sci-scroll p-2 rounded bg-[#141414] border border-[#2F2F2F] text-[10px] font-mono text-zinc-300 leading-relaxed whitespace-pre-wrap">
                  {selectedEntry.content.slice(0, 1800)}
                </pre>
              )
            )}

            {selectedEntry.kind === 'binary' && (
              <div className="p-2.5 rounded bg-[#242424] border border-[#333333] text-[11px] text-zinc-300 space-y-1.5">
                <div className="font-semibold text-zinc-100">Precompiled CM1 Binary</div>
                <p className="text-zinc-400 leading-relaxed">
                  Modify compiler flags, precision, MPI ranks, or time acceleration inside NamelistPad, or launch directly in StormShell.
                </p>
              </div>
            )}

            {selectedEntry.kind === 'netcdf' && selectedEntry.datasetRef && (
              <div className="p-2.5 rounded bg-[#242424] border border-[#333333] text-[11px] text-zinc-300 space-y-1 font-mono">
                <div className="font-sans font-semibold text-zinc-100">NetCDF Metadata</div>
                <div>
                  Grid: {selectedEntry.datasetRef.grid.nx}×{selectedEntry.datasetRef.grid.ny}×
                  {selectedEntry.datasetRef.grid.nz}
                </div>
                <div>dx: {selectedEntry.datasetRef.grid.dxMeters} m</div>
                <div>
                  Vars: {selectedEntry.datasetRef.availableVars.map((v) => v.name).slice(0, 6).join(', ')}
                </div>
              </div>
            )}

            <div className="space-y-1.5 shrink-0">
              {selectedEntry.isDownloaded && selectedEntry.kind !== 'palette' && (
                <button
                  onClick={() => {
                    const msg = onReplaceWithDownloaded(selectedEntry);
                    notifyReplace(msg);
                  }}
                  className="w-full py-2 px-3 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Replace className="w-3.5 h-3.5" />
                  <span>
                    {selectedEntry.kind === 'namelist'
                      ? 'Replace run\\namelist.input'
                      : 'Replace Current Sounding'}
                  </span>
                </button>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleActivate(selectedEntry)}
                  className="flex-1 py-2 px-3 rounded bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{actionLabelForKind(selectedEntry.kind, Boolean(selectedEntry.launchAppId))}</span>
                </button>
                {selectedEntry.isDownloaded && selectedEntry.downloadedId && (
                  <button
                    onClick={() => onDeleteDownloaded(selectedEntry.downloadedId!)}
                    className="p-2 rounded bg-[#2B2B2B] hover:bg-rose-600 text-zinc-300 hover:text-white"
                    title="Delete from Downloads"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                {selectedEntry.isCustom && selectedEntry.customId && onDeleteCustomEntry && (
                  <button
                    onClick={() => onDeleteCustomEntry(selectedEntry.customId!)}
                    className="p-2 rounded bg-[#2B2B2B] hover:bg-rose-600 text-zinc-300 hover:text-white"
                    title="Delete custom item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
