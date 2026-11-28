import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  LayoutGrid,
  Play,
  Square,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import type {
  CM1Dataset,
  CM1Grid,
  CM1Timestep,
  SimConfig,
  VariableMapping,
} from './types/cm1';
import type {
  ColorTable,
  VisItPlot,
  VisItPlotType,
} from './types/visit';
import type {
  CustomVirtualFile,
  DownloadedVirtualFile,
  LabNoteEntry,
  OSAppId,
  OSWindowState,
  PrecompiledCM1Profile,
  StormCordAttachment,
  StormCordMessage,
  StormCordPaletteAttachment,
  VFileEntry,
} from './types/os';
import { parseCM1NetCDF } from './lib/netcdfParser';
import {
  SOUNDING_PRESETS,
  exportToCM1InputSounding,
  parseSoundingFile,
} from './lib/soundingParser';
import {
  BUILTIN_COLOR_TABLES,
  loadCustomColorTables,
  saveCustomColorTables,
} from './lib/colorTables';
import {
  DEFAULT_NAMELIST_INPUT,
  DEFAULT_PRECOMPILED_PROFILE,
  initModeLabel,
  namelistToSimConfig,
  parseCM1Namelist,
  ptypeLabel,
} from './lib/cm1Namelist';
import {
  CM1_DOWNLOADS,
  CM1_OUT,
  DEFAULT_MAKEFILE_TEXT,
  DEFAULT_PARAM_F_TEXT,
  DEFAULT_SHARPPY_OBS_TEXT,
  buildVirtualFS,
  computeDriveCapacities,
} from './lib/cm1Workspace';
import {
  INITIAL_STORMCORD_MESSAGES,
  STORMCORD_CHANNELS,
  STORMCORD_SERVERS,
} from './data/stormCordData';
import type { SimWorkerOutMessage } from './workers/cm1SimWorker';
import { OSWindow } from './components/os/OSWindow';
import { AppIcon } from './components/os/AppIcons';
import { Cm1ExplorerApp } from './components/os/Cm1ExplorerApp';
import { NamelistPadApp, type EditorTabId } from './components/os/NamelistPadApp';
import { StormShellApp, type ShellLogLine } from './components/os/StormShellApp';
import { StormCordApp } from './components/os/StormCordApp';
import { SharpVueApp } from './components/os/SharpVueApp';
import { VisItorApp } from './components/os/VisItorApp';
import { SkygleBrowserApp } from './components/os/SkygleBrowserApp';
import { TaskManagerApp } from './components/os/TaskManagerApp';
import { LabNotesApp } from './components/os/LabNotesApp';
import {
  isSoundEnabled,
  playMouseDownSound,
  playMouseUpSound,
  setSoundEnabled,
} from './lib/soundEffects';
import desktopWallpaperImg from './assets/images/desktop_supercell_wallpaper_1795784640360.jpg';

const INITIAL_PLOTS: VisItPlot[] = [
  {
    id: 'plot_cloud_contour',
    type: 'contour',
    variable: 'qcqi',
    visible: true,
    status: 'ready',
    colorTableId: 'cloud_ice',
    invertColorTable: false,
    minVal: 0.0,
    maxVal: 4.5,
    opacity: 1.0,
    densityMultiplier: 1.0,
    contourLevels: [0.12],
    wireframe: false,
    vectorDensity: 0.65,
    vectorScale: 1.0,
    operators: [],
  },
  {
    id: 'plot_vinterp_slice',
    type: 'pseudocolor',
    variable: 'vinterp',
    visible: true,
    status: 'ready',
    colorTableId: 'rdbu',
    invertColorTable: false,
    minVal: -48,
    maxVal: 34,
    opacity: 0.96,
    densityMultiplier: 1.0,
    contourLevels: [0],
    wireframe: false,
    vectorDensity: 0.65,
    vectorScale: 1.0,
    operators: [
      {
        id: 'op_slice_init',
        type: 'slice',
        label: 'Slice (XY)',
        slice: {
          enabled: true,
          xyEnabled: true,
          xyPos: 0.04,
          xzEnabled: false,
          xzPos: 0.5,
          yzEnabled: false,
          yzPos: 0.5,
          opacity: 0.96,
        },
      },
    ],
  },
  {
    id: 'plot_cloud_vol',
    type: 'volume',
    variable: 'qcqi',
    visible: true,
    status: 'ready',
    colorTableId: 'cloud_ice',
    invertColorTable: false,
    minVal: 0.05,
    maxVal: 3.8,
    opacity: 1.0,
    densityMultiplier: 1.15,
    contourLevels: [0.8, 2.0],
    wireframe: false,
    vectorDensity: 0.65,
    vectorScale: 1.0,
    operators: [],
  },
  {
    id: 'plot_zvort_contour',
    type: 'contour',
    variable: 'zvort',
    visible: true,
    status: 'ready',
    colorTableId: 'vorticity_orf',
    invertColorTable: false,
    minVal: 0.004,
    maxVal: 0.048,
    opacity: 0.94,
    densityMultiplier: 1.0,
    contourLevels: [0.015],
    wireframe: false,
    vectorDensity: 0.65,
    vectorScale: 1.0,
    operators: [],
  },
  {
    id: 'plot_dbz_vol',
    type: 'volume',
    variable: 'dbz',
    visible: false,
    status: 'ready',
    colorTableId: 'nexrad',
    invertColorTable: false,
    minVal: 20,
    maxVal: 72,
    opacity: 1.0,
    densityMultiplier: 1.1,
    contourLevels: [40, 55],
    wireframe: false,
    vectorDensity: 0.65,
    vectorScale: 1.0,
    operators: [],
  },
];

interface AppMeta {
  id: OSAppId;
  shortLabel: string;
  title: string;
  accentClass: string;
  bgBadge: string;
}

const APPS_META: AppMeta[] = [
  {
    id: 'visitor',
    shortLabel: 'VisItor 3D',
    title: 'VisItor 3D — CM1 Volumetric & Contour Viewer',
    accentClass: 'text-[#60CDFF]',
    bgBadge: 'bg-[#0078D4]/15 border-[#0078D4]/40 text-[#99D9FF]',
  },
  {
    id: 'explorer',
    shortLabel: 'File Explorer',
    title: 'File Explorer — This PC & CM1 Workspace',
    accentClass: 'text-amber-400',
    bgBadge: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  },
  {
    id: 'editor',
    shortLabel: 'NamelistPad',
    title: 'NamelistPad — CM1 Config & Binary Editor',
    accentClass: 'text-[#4FC1FF]',
    bgBadge: 'bg-[#007ACC]/15 border-[#007ACC]/40 text-[#9CDCFE]',
  },
  {
    id: 'shell',
    shortLabel: 'StormShell',
    title: 'StormShell — C:\\CM1\\cm1r21.1\\run',
    accentClass: 'text-emerald-400',
    bgBadge: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
  },
  {
    id: 'discord',
    shortLabel: 'StormCord',
    title: 'StormCord — StormLab CM1 Community',
    accentClass: 'text-[#949CF7]',
    bgBadge: 'bg-[#5865F2]/15 border-[#5865F2]/40 text-[#C9CDFB]',
  },
  {
    id: 'sharpvue',
    shortLabel: 'SHARPvue',
    title: 'SHARPvue — Skew-T & Hodograph Workbench',
    accentClass: 'text-rose-400',
    bgBadge: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
  },
  {
    id: 'browser',
    shortLabel: 'Skygle',
    title: 'Skygle Browser — Web Search & StormTube',
    accentClass: 'text-[#60CDFF]',
    bgBadge: 'bg-[#0078D4]/15 border-[#0078D4]/40 text-[#99D9FF]',
  },
  {
    id: 'sysmon',
    shortLabel: 'Task Manager',
    title: 'Task Manager — CM1 Solver & System Telemetry',
    accentClass: 'text-sky-400',
    bgBadge: 'bg-sky-500/15 border-sky-500/40 text-sky-300',
  },
  {
    id: 'notes',
    shortLabel: 'LabNotes',
    title: 'LabNotes — Simulation Run Log & Research Notebook',
    accentClass: 'text-amber-300',
    bgBadge: 'bg-amber-500/15 border-amber-500/40 text-amber-200',
  },
];

function createInitialWindows(): Record<OSAppId, OSWindowState> {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1360;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 820;

  return {
    visitor: {
      id: 'visitor',
      title: 'VisItor 3D — CM1 Volumetric & Contour Viewer',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      x: Math.min(126, Math.max(20, vw - 1020)),
      y: 18,
      width: Math.max(660, Math.min(1160, vw - 156)),
      height: Math.max(460, Math.min(760, vh - 86)),
      zIndex: 12,
    },
    explorer: {
      id: 'explorer',
      title: 'File Explorer — This PC & CM1 Workspace',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      x: 140,
      y: 44,
      width: Math.min(960, vw - 180),
      height: Math.min(600, vh - 120),
      zIndex: 11,
    },
    editor: {
      id: 'editor',
      title: 'NamelistPad — CM1 Config & Binary Editor',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      x: 180,
      y: 52,
      width: Math.min(940, vw - 200),
      height: Math.min(620, vh - 110),
      zIndex: 10,
    },
    shell: {
      id: 'shell',
      title: 'Windows StormShell',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      x: 210,
      y: 80,
      width: Math.min(860, vw - 220),
      height: Math.min(520, vh - 140),
      zIndex: 10,
    },
    discord: {
      id: 'discord',
      title: 'StormCord — StormLab CM1 Community',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      x: 150,
      y: 34,
      width: Math.min(1040, vw - 180),
      height: Math.min(660, vh - 100),
      zIndex: 10,
    },
    sharpvue: {
      id: 'sharpvue',
      title: 'SHARPvue — Skew-T & Hodograph Workbench',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      x: 170,
      y: 40,
      width: Math.min(1020, vw - 190),
      height: Math.min(650, vh - 105),
      zIndex: 10,
    },
    browser: {
      id: 'browser',
      title: 'Skygle Browser — Web Search & StormTube',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      x: 130,
      y: 26,
      width: Math.min(1080, vw - 170),
      height: Math.min(680, vh - 96),
      zIndex: 10,
    },
    sysmon: {
      id: 'sysmon',
      title: 'Task Manager — CM1 Solver & System Telemetry',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      x: 220,
      y: 72,
      width: Math.min(820, vw - 210),
      height: Math.min(540, vh - 130),
      zIndex: 10,
    },
    notes: {
      id: 'notes',
      title: 'LabNotes — Simulation Run Log & Research Notebook',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      x: 190,
      y: 54,
      width: Math.min(900, vw - 200),
      height: Math.min(580, vh - 120),
      zIndex: 10,
    },
  };
}

export default function App() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [windows, setWindows] = useState<Record<OSAppId, OSWindowState>>(
    createInitialWindows
  );
  const [activeAppId, setActiveAppId] = useState<OSAppId>('visitor');
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [clockStr, setClockStr] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );
  const [dateStr] = useState(() =>
    new Date().toLocaleDateString([], { month: '2-digit', day: '2-digit', year: 'numeric' })
  );
  const [selectedDesktopIcon, setSelectedDesktopIcon] = useState<OSAppId | null>(null);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => isSoundEnabled());
  const [wifiPopoverOpen, setWifiPopoverOpen] = useState(false);
  const [mobileCursor, setMobileCursor] = useState<{
    x: number;
    y: number;
    visible: boolean;
    pressed: boolean;
  }>({ x: 160, y: 240, visible: false, pressed: false });

  // Virtual CM1 Workstation Files
  const [namelistText, setNamelistText] = useState(DEFAULT_NAMELIST_INPUT);
  const [soundingText, setSoundingText] = useState(SOUNDING_PRESETS[0].rawCM1);
  const [sharppyText, setSharppyText] = useState(DEFAULT_SHARPPY_OBS_TEXT);
  const [makefileText, setMakefileText] = useState(DEFAULT_MAKEFILE_TEXT);
  const [paramFText, setParamFText] = useState(DEFAULT_PARAM_F_TEXT);
  const [precompiled, setPrecompiled] = useState<PrecompiledCM1Profile>(
    DEFAULT_PRECOMPILED_PROFILE
  );
  const [editorTab, setEditorTab] = useState<EditorTabId>('namelist');

  // Datasets & VisItor 3D State (starts empty with no simulation running or loaded)
  const [simDataset, setSimDataset] = useState<CM1Dataset | null>(null);
  const [importedDatasets, setImportedDatasets] = useState<CM1Dataset[]>([]);
  const [activeDataset, setActiveDataset] = useState<CM1Dataset | null>(null);
  const [timestepIndex, setTimestepIndex] = useState(0);
  const [plots, setPlots] = useState<VisItPlot[]>(INITIAL_PLOTS);
  const [selectedPlotId, setSelectedPlotId] = useState<string>(INITIAL_PLOTS[0].id);
  const [colorTables, setColorTables] = useState<ColorTable[]>(() => [
    ...BUILTIN_COLOR_TABLES,
    ...loadCustomColorTables(),
  ]);

  // StormShell & Live Worker Simulation State
  const [shellLogs, setShellLogs] = useState<ShellLogLine[]>([
    {
      id: 'boot_1',
      tone: 'info',
      text: 'Windows StormShell · CM1 Emulator (CM1r21.1)',
    },
    {
      id: 'boot_2',
      tone: 'normal',
      text: 'Working directory: C:\\Users\\Researcher. Enter "cd C:\\CM1\\cm1r21.1\\run" before running ".\\cm1.exe".',
    },
  ]);
  const [simRunning, setSimRunning] = useState(false);
  const [simProgress, setSimProgress] = useState(0);
  const [simFileCount, setSimFileCount] = useState(0);
  const [simStatsText, setSimStatsText] = useState('');

  // StormCord Messages & Virtual PC Downloads Folder
  const [cordMessages, setCordMessages] = useState<StormCordMessage[]>(
    INITIAL_STORMCORD_MESSAGES
  );
  const [cordChatBusyChannel, setCordChatBusyChannel] = useState<string | null>(null);
  const [downloadedFiles, setDownloadedFiles] = useState<DownloadedVirtualFile[]>([]);
  const [customFiles, setCustomFiles] = useState<CustomVirtualFile[]>([]);
  const [requestedExplorerDir, setRequestedExplorerDir] = useState<{
    path: string;
    nonce: number;
  } | null>(null);
  const [labNotes, setLabNotes] = useState<LabNoteEntry[]>([
    {
      id: 'note_moore_checklist',
      title: 'Moore EF5 Supercell Run Checklist',
      category: 'Run Log',
      updatedAt: '09:15',
      pinned: true,
      snapshotMeta: 'ptype=5 (Morrison 2-mom) · 200km×200km domain · 250m grid',
      body:
        'Checklist before launching long CM1 runs in StormShell:\n' +
        '1. Verify domain extent in run\\namelist.input is >=160 km so forward-flank anvil does not wrap or hit lateral boundaries.\n' +
        '2. Inspect LCL, 0-3km SRH, and hodograph curvature in SHARPvue before compiling.\n' +
        '3. Let StormShell stream cm1out_000001.nc+ in the background, then explicitly load outputs into VisItor 3D.\n' +
        '4. Add Surface ZVort Contour (0.015 s^-1) + qc/qi Volume + dBZ Isovolume to highlight tornadic hook-echo coupling.',
    },
    {
      id: 'note_visitor_recipes',
      title: 'VisItor 3D LLNL Operator & Query Notes',
      category: 'VisIt Recipe',
      updatedAt: '09:40',
      pinned: false,
      snapshotMeta: 'ThreeSlice + Isovolume + Lineout + Hook Zoom',
      body:
        'Recommended VisItor 3D workflow after loading NetCDF frames:\n' +
        '- Use Operators -> Add Operator -> ThreeSlice for simultaneous XY, XZ, YZ planes through the mesocyclone.\n' +
        '- Use Isovolume on dbz (45–75 dBZ) to isolate the bounded weak echo region (BWER) and hook core.\n' +
        '- Switch to the Query tab -> Locate Max dBZ / Max ZVort / Snap Slices to center all slices on the tornadic core.\n' +
        '- Load SamBV, NWS WSR-88D, or AWIPS N0Q/SRM palettes directly from StormCord #color-palettes.',
    },
  ]);

  // Loading & Error Notifications
  const [loadProgress, setLoadProgress] = useState<{ msg: string; pct: number } | null>(
    null
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const zCounterRef = useRef(20);
  const workerRef = useRef<Worker | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawBufferRef = useRef<{ buffer: ArrayBuffer; name: string } | null>(null);
  const activeDatasetRef = useRef<CM1Dataset | null>(null);
  const cordMessagesRef = useRef<StormCordMessage[]>(cordMessages);
  const hasAutoFittedSimRef = useRef(false);

  useEffect(() => {
    activeDatasetRef.current = activeDataset;
  }, [activeDataset]);

  useEffect(() => {
    cordMessagesRef.current = cordMessages;
  }, [cordMessages]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockStr(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const closeMenus = () => {
      setStartMenuOpen(false);
      setWifiPopoverOpen(false);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, []);

  // Global PC mouse switch press/release click sounds for all devices
  useEffect(() => {
    if (!soundEnabled) return;
    let pointerIsDown = false;
    const onDown = () => {
      pointerIsDown = true;
      playMouseDownSound();
    };
    const onUp = () => {
      if (!pointerIsDown) return;
      pointerIsDown = false;
      playMouseUpSound();
    };
    window.addEventListener('pointerdown', onDown, { capture: true, passive: true });
    window.addEventListener('pointerup', onUp, { capture: true, passive: true });
    window.addEventListener('pointercancel', onUp, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
    };
  }, [soundEnabled]);

  // Mobile-only custom workstation cursor tracking
  useEffect(() => {
    if (!isMobile) {
      setMobileCursor((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const updateFromTouchOrPointer = (x: number, y: number, pressed?: boolean) => {
      setMobileCursor((prev) => ({
        x,
        y,
        visible: true,
        pressed: pressed !== undefined ? pressed : prev.pressed,
      }));
    };
    const onPointerDown = (e: PointerEvent) => updateFromTouchOrPointer(e.clientX, e.clientY, true);
    const onPointerMove = (e: PointerEvent) => updateFromTouchOrPointer(e.clientX, e.clientY);
    const onPointerUp = (e: PointerEvent) => updateFromTouchOrPointer(e.clientX, e.clientY, false);
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) updateFromTouchOrPointer(t.clientX, t.clientY, true);
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) updateFromTouchOrPointer(t.clientX, t.clientY);
    };
    const onTouchEnd = () => {
      setMobileCursor((prev) => ({ ...prev, pressed: false }));
    };

    window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    window.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
    window.addEventListener('pointerup', onPointerUp, { capture: true, passive: true });
    window.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    window.addEventListener('touchmove', onTouchMove, { capture: true, passive: true });
    window.addEventListener('touchend', onTouchEnd, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('touchstart', onTouchStart, true);
      window.removeEventListener('touchmove', onTouchMove, true);
      window.removeEventListener('touchend', onTouchEnd, true);
    };
  }, [isMobile]);

  const toggleSoundEnabled = useCallback(() => {
    setSoundEnabledState((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      return next;
    });
  }, []);

  const appendShellLog = useCallback(
    (text: string, tone: ShellLogLine['tone'] = 'normal') => {
      setShellLogs((prev) => [
        ...prev.slice(-180),
        { id: `log_${Date.now()}_${Math.random()}`, text, tone },
      ]);
    },
    []
  );

  const openOrFocusApp = useCallback((id: OSAppId) => {
    zCounterRef.current += 1;
    const z = zCounterRef.current;
    setActiveAppId(id);
    setWindows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isOpen: true,
        isMinimized: false,
        zIndex: z,
      },
    }));
  }, []);

  const handleMinimizeWindow = useCallback((id: OSAppId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isMinimized: true },
    }));
  }, []);

  const handleToggleMaximizeWindow = useCallback((id: OSAppId) => {
    zCounterRef.current += 1;
    const z = zCounterRef.current;
    setActiveAppId(id);
    setWindows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isMaximized: !prev[id].isMaximized,
        zIndex: z,
      },
    }));
  }, []);

  const handleAbortSimulation = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.postMessage({ type: 'abort' });
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setSimRunning(false);
    setSimStatsText((prev) => (prev ? `${prev} (Stopped)` : 'Simulation stopped.'));
    appendShellLog(
      '^C — StormShell solver halted. All completed cm1out_*.nc frames preserved in run\\cm1out\\.',
      'warn'
    );
  }, [appendShellLog]);

  const handleCloseWindow = useCallback(
    (id: OSAppId) => {
      if (id === 'shell' && workerRef.current) {
        handleAbortSimulation();
      }
      setWindows((prev) => ({
        ...prev,
        [id]: { ...prev[id], isOpen: false, isMinimized: false },
      }));
    },
    [handleAbortSimulation]
  );

  const handleMoveWindow = useCallback((id: OSAppId, x: number, y: number) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], x, y },
    }));
  }, []);

  const handleResizeWindow = useCallback(
    (id: OSAppId, width: number, height: number) => {
      setWindows((prev) => ({
        ...prev,
        [id]: { ...prev[id], width, height },
      }));
    },
    []
  );

  const fitPlotsToDataset = useCallback((ds: CM1Dataset, idx: number) => {
    const ts = ds.timesteps[Math.min(ds.timesteps.length - 1, idx)];
    if (!ts) return;
    let vMin = Infinity;
    let vMax = -Infinity;
    for (let i = 0; i < ts.vinterp.length; i++) {
      const v = ts.vinterp[i];
      if (v < vMin) vMin = v;
      if (v > vMax) vMax = v;
    }
    const qMax = ts.ranges.qcqiMax;
    const iso = qMax < 0.35 ? Number(Math.max(0.03, qMax * 0.25).toFixed(3)) : 0.12;
    const dbzMax = Math.max(45, ts.ranges.dbzMax);

    const vSpan = Number.isFinite(vMin) ? vMax - vMin : 0;
    const fittedVMin = !Number.isFinite(vMin)
      ? -30
      : vSpan < 4
        ? Number((vMin - 6).toFixed(2))
        : Number(vMin.toFixed(2));
    const fittedVMax = !Number.isFinite(vMax)
      ? 30
      : vSpan < 4
        ? Number((vMax + 6).toFixed(2))
        : Number(vMax.toFixed(2));

    setPlots((prev) =>
      prev.map((p) => {
        if (p.type === 'contour' && p.variable === 'qcqi') {
          return {
            ...p,
            maxVal: Number(Math.max(0.5, qMax).toFixed(2)),
            contourLevels: [iso],
          };
        }
        if (p.type === 'volume' && p.variable === 'qcqi') {
          return {
            ...p,
            minVal: Number(Math.max(0.02, Math.min(0.14, qMax * 0.08)).toFixed(3)),
            maxVal: Number(Math.max(1.2, qMax).toFixed(2)),
          };
        }
        if (p.type === 'volume' && p.variable === 'dbz') {
          return {
            ...p,
            maxVal: Number(dbzMax.toFixed(1)),
          };
        }
        if (p.type === 'pseudocolor' && p.variable === 'vinterp') {
          return {
            ...p,
            minVal: fittedVMin,
            maxVal: fittedVMax,
          };
        }
        return p;
      })
    );
  }, []);

  const loadNetCDFBuffer = useCallback(
    async (
      buffer: ArrayBuffer,
      name: string,
      overrideMapping?: Partial<VariableMapping>
    ) => {
      setErrorBanner(null);
      rawBufferRef.current = { buffer, name };
      try {
        setLoadProgress({ msg: 'Opening NetCDF file...', pct: 5 });
        const parsed = await parseCM1NetCDF(buffer, name, {
          overrideMapping,
          isMobile: window.innerWidth < 768,
          onProgress: (msg, pct) => setLoadProgress({ msg, pct }),
        });
        setImportedDatasets((prev) => [
          parsed,
          ...prev.filter((d) => d.name !== parsed.name),
        ]);
        const lastIdx = Math.max(0, parsed.timesteps.length - 1);
        setActiveDataset(parsed);
        setTimestepIndex(lastIdx);
        fitPlotsToDataset(parsed, lastIdx);
        openOrFocusApp('visitor');
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'Unable to parse NetCDF (.nc) file.'
        );
      } finally {
        setLoadProgress(null);
      }
    },
    [fitPlotsToDataset, openOrFocusApp]
  );

  const loadRemoteNetCDF = useCallback(
    async (url: string) => {
      setLoadProgress({ msg: 'Downloading shared NetCDF file...', pct: 8 });
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
      const buffer = await res.arrayBuffer();
      const name = url.split('/').pop()?.split('?')[0] || 'shared_cm1.nc';
      await loadNetCDFBuffer(buffer, name);
    },
    [loadNetCDFBuffer]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ncUrl = params.get('nc');
    if (ncUrl) {
      loadRemoteNetCDF(ncUrl).catch((err) => {
        setErrorBanner(
          err instanceof Error ? err.message : 'Failed to load shared .nc URL.'
        );
        setLoadProgress(null);
      });
    }
  }, [loadRemoteNetCDF]);

  const handleImportFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.input') || lower === 'namelist.input') {
        const txt = await file.text();
        setNamelistText(txt);
        setEditorTab('namelist');
        openOrFocusApp('editor');
        return;
      }
      if (lower.endsWith('.txt') || lower.endsWith('.snd') || lower.includes('sounding')) {
        try {
          const txt = await file.text();
          const parsed = parseSoundingFile(txt, file.name);
          if (parsed.format === 'sharppy') {
            setSharppyText(txt);
            setSoundingText(exportToCM1InputSounding(parsed));
          } else {
            setSoundingText(txt);
          }
          openOrFocusApp('sharpvue');
        } catch (err) {
          setErrorBanner(
            err instanceof Error ? err.message : 'Could not parse sounding file.'
          );
        }
        return;
      }
      const buffer = await file.arrayBuffer();
      await loadNetCDFBuffer(buffer, file.name);
    },
    [loadNetCDFBuffer, openOrFocusApp]
  );

  const handleStartSimulation = useCallback(() => {
    if (workerRef.current) workerRef.current.terminate();
    openOrFocusApp('shell');

    let parsedSounding;
    try {
      parsedSounding = parseSoundingFile(soundingText, 'input_sounding');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid input_sounding.';
      appendShellLog(`ERROR reading run\\input_sounding: ${msg}`, 'err');
      setErrorBanner(msg);
      return;
    }

    const parsedNl = parseCM1Namelist(namelistText);
    const simConfig: SimConfig = {
      ...namelistToSimConfig(parsedNl, precompiled),
      endless: true,
    };

    appendShellLog(
      `[CM1r21.1] Launching precompiled binary (${precompiled.compiler} ${precompiled.precision}, ${precompiled.mpiRanks} MPI × ${precompiled.ompThreads} OMP)`,
      'info'
    );
    appendShellLog(
      `  Namelist: nx=${parsedNl.nx} ny=${parsedNl.ny} nz=${parsedNl.nz} dx=${parsedNl.dxMeters}m | ${ptypeLabel(parsedNl.ptype)} | ${initModeLabel(parsedNl.iinit)} | mode=ENDLESS (.nc stream)`,
      'normal'
    );
    appendShellLog(
      `  Sounding: ${parsedSounding.title} | SBCAPE=${Math.round(parsedSounding.indices.sbcape)} J/kg | 0-6km=${parsedSounding.indices.shear06Ms.toFixed(1)} m/s | 0-3km SRH=${Math.round(parsedSounding.indices.srh03)} m2/s2`,
      'normal'
    );

    const worker = new Worker(
      new URL('./workers/cm1SimWorker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;
    setSimRunning(true);
    setSimProgress(0);
    setSimFileCount(0);
    setSimDataset(null);
    setActiveDataset(null);
    activeDatasetRef.current = null;
    setTimestepIndex(0);
    setSimStatsText('Initializing base state & 3D domain...');
    rawBufferRef.current = null;
    hasAutoFittedSimRef.current = false;

    let activeGrid: CM1Grid | null = null;
    const frames: CM1Timestep[] = [];
    const simId = `sim_${Date.now()}`;

    worker.onmessage = (e: MessageEvent<SimWorkerOutMessage>) => {
      const msg = e.data;
      if (msg.type === 'init' && msg.grid) {
        activeGrid = msg.grid;
        appendShellLog(
          `  Allocated 3D solver grid: ${msg.grid.nx}×${msg.grid.ny}×${msg.grid.nz} (${msg.grid.dxMeters}m). Streaming cm1out_*.nc until stopped or closed...`,
          'info'
        );
      } else if (msg.type === 'frame' && msg.timestep && activeGrid) {
        const fileNum = msg.fileNumber ?? frames.length + 1;
        const tsWithNum: CM1Timestep = {
          ...msg.timestep,
          fileNumber: fileNum,
        };
        frames.push(tsWithNum);
        const padded = String(fileNum).padStart(6, '0');
        const nextDataset: CM1Dataset = {
          id: simId,
          name: `cm1out_${padded}.nc`,
          sourceType: 'simulation',
          grid: activeGrid,
          timesteps: [...frames],
          availableVars: [
            { name: 'qc', shape: [frames.length, activeGrid.nz, activeGrid.ny, activeGrid.nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'kg/kg' },
            { name: 'qi', shape: [frames.length, activeGrid.nz, activeGrid.ny, activeGrid.nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'kg/kg' },
            { name: 'dbz', shape: [frames.length, activeGrid.nz, activeGrid.ny, activeGrid.nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'dBZ' },
            { name: 'uinterp', shape: [frames.length, activeGrid.nz, activeGrid.ny, activeGrid.nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'm/s' },
            { name: 'vinterp', shape: [frames.length, activeGrid.nz, activeGrid.ny, activeGrid.nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'm/s' },
            { name: 'winterp', shape: [frames.length, activeGrid.nz, activeGrid.ny, activeGrid.nx], dimensions: ['time', 'nk', 'nj', 'ni'], units: 'm/s' },
          ],
          mapping: {
            qcVar: 'qc',
            qiVar: 'qi',
            dbzVar: 'dbz',
            uVar: 'uinterp',
            vVar: 'vinterp',
            wVar: 'winterp',
            xVar: 'xh',
            yVar: 'yh',
            zVar: 'zh',
            timeVar: 'time',
          },
        };

        const latestIdx = frames.length - 1;
        setSimDataset(nextDataset);
        setSimFileCount(fileNum);

        // Only update VisItor if the user has already explicitly loaded this simulation's .nc dataset
        const currActive = activeDatasetRef.current;
        if (currActive && currActive.id === simId) {
          setActiveDataset(nextDataset);
          setTimestepIndex(latestIdx);
          if (!hasAutoFittedSimRef.current && ((msg.qcMax ?? 0) >= 0.14 || frames.length >= 3)) {
            fitPlotsToDataset(nextDataset, latestIdx);
            if ((msg.qcMax ?? 0) >= 0.14) {
              hasAutoFittedSimRef.current = true;
            }
          }
        }

        setSimProgress(msg.progress ?? 0);

        const statsLine = `t=${String(msg.simTimeSec ?? 0).padStart(5)}s  dt=${(msg.dtUsed ?? 2).toFixed(2)}s  wmax=${(msg.wMax ?? 0).toFixed(1)} m/s  qcmax=${(msg.qcMax ?? 0).toFixed(2)} g/kg  dbzmax=${(msg.dbzMax ?? 0).toFixed(1)} dBZ  -> cm1out_${padded}.nc`;
        setSimStatsText(statsLine);
        appendShellLog(statsLine, 'normal');
      } else if (msg.type === 'done') {
        setSimRunning(false);
        setSimProgress(1);
        appendShellLog(
          `[CM1r21.1] Simulation finished: ${frames.length} NetCDF outputs in ${((msg.computeMs ?? 0) / 1000).toFixed(1)}s.`,
          'ok'
        );
        worker.terminate();
        workerRef.current = null;
      } else if (msg.type === 'error') {
        setSimRunning(false);
        appendShellLog(`ERROR: ${msg.error || 'Simulation failed.'}`, 'err');
        setErrorBanner(msg.error || 'Simulation worker failed.');
        worker.terminate();
        workerRef.current = null;
      }
    };

    worker.postMessage({
      type: 'start',
      sounding: parsedSounding,
      config: simConfig,
    });
  }, [namelistText, soundingText, precompiled, appendShellLog, fitPlotsToDataset, openOrFocusApp]);

  const virtualFiles = useMemo(
    () =>
      buildVirtualFS(
        {
          namelistText,
          soundingText,
          sharppyText,
          makefileText,
          paramFText,
          precompiled,
        },
        simDataset,
        importedDatasets,
        downloadedFiles,
        customFiles,
        labNotes
      ),
    [
      namelistText,
      soundingText,
      sharppyText,
      makefileText,
      paramFText,
      precompiled,
      simDataset,
      importedDatasets,
      downloadedFiles,
      customFiles,
      labNotes,
    ]
  );

  const virtualDrives = useMemo(
    () => computeDriveCapacities(virtualFiles, simDataset, importedDatasets),
    [virtualFiles, simDataset, importedDatasets]
  );

  const handleDownloadFromStormCord = useCallback(
    (att: StormCordAttachment, fileType: 'namelist' | 'sounding') => {
      const slug = att.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32);

      const fileKind: DownloadedVirtualFile['kind'] =
        fileType === 'namelist'
          ? 'namelist'
          : att.soundingFormat === 'sharppy'
            ? 'sharppy'
            : 'sounding';

      const filename =
        fileType === 'namelist'
          ? `${slug}_namelist.input`
          : att.soundingFormat === 'sharppy'
            ? `${slug}_sharppy.txt`
            : `${slug}_input_sounding`;

      const content = fileType === 'namelist' ? att.namelistText : att.soundingText;
      const nowStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      setDownloadedFiles((prev) => {
        const filtered = prev.filter((f) => f.name !== filename);
        return [
          {
            id: `dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: filename,
            kind: fileKind,
            content,
            sourceTitle: att.title,
            downloadedAt: nowStr,
          },
          ...filtered,
        ];
      });

      return filename;
    },
    []
  );

  const handleDownloadPaletteFromStormCord = useCallback(
    (pal: StormCordPaletteAttachment) => {
      const slug = pal.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32);
      const filename = `${slug}.ct.json`;
      const content = JSON.stringify(pal, null, 2);
      const nowStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      setDownloadedFiles((prev) => {
        const filtered = prev.filter((f) => f.name !== filename);
        return [
          {
            id: `dl_pal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: filename,
            kind: 'palette',
            content,
            sourceTitle: pal.title,
            downloadedAt: nowStr,
          },
          ...filtered,
        ];
      });

      return filename;
    },
    []
  );

  const handleReplaceWithDownloaded = useCallback((entry: VFileEntry): string => {
    if (!entry.content) return 'Empty file.';
    if (entry.kind === 'namelist') {
      setNamelistText(entry.content);
      return `Replaced run\\namelist.input with ${entry.name}`;
    }
    if (entry.kind === 'sharppy') {
      setSharppyText(entry.content);
      try {
        const parsed = parseSoundingFile(entry.content, entry.name);
        setSoundingText(exportToCM1InputSounding(parsed));
      } catch {
        setSoundingText(entry.content);
      }
      return `Replaced run\\input_sounding & sharppy_obs.txt with ${entry.name}`;
    }
    setSoundingText(entry.content);
    return `Replaced run\\input_sounding with ${entry.name}`;
  }, []);

  const handleDeleteDownloaded = useCallback((downloadedId: string) => {
    setDownloadedFiles((prev) => prev.filter((f) => f.id !== downloadedId));
  }, []);

  const handleCreateCustomEntry = useCallback(
    (parentPath: string, name: string, kind: 'folder' | 'text', content?: string) => {
      const nowStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      setCustomFiles((prev) => [
        ...prev,
        {
          id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          parentPath,
          kind,
          content,
          createdAt: nowStr,
        },
      ]);
    },
    []
  );

  const handleUpdateCustomFile = useCallback((customId: string, content: string) => {
    setCustomFiles((prev) =>
      prev.map((cf) => (cf.id === customId ? { ...cf, content } : cf))
    );
  }, []);

  const handleDeleteCustomEntry = useCallback((customId: string) => {
    setCustomFiles((prev) => prev.filter((cf) => cf.id !== customId));
  }, []);

  const handleOpenVirtualFile = useCallback(
    (entry: VFileEntry) => {
      if (entry.launchAppId) {
        openOrFocusApp(entry.launchAppId);
        return;
      }

      if (entry.isDownloaded && entry.content) {
        if (entry.kind === 'palette') {
          try {
            const pal = JSON.parse(entry.content) as StormCordPaletteAttachment;
            if (pal?.colorTable) {
              handleLoadColorPalette(pal, true);
            }
          } catch {
            // ignore malformed palette json
          }
          return;
        }
        if (entry.kind === 'namelist') {
          setNamelistText(entry.content);
          setEditorTab('namelist');
          openOrFocusApp('editor');
        } else if (entry.kind === 'sharppy') {
          setSharppyText(entry.content);
          try {
            const parsed = parseSoundingFile(entry.content, entry.name);
            setSoundingText(exportToCM1InputSounding(parsed));
          } catch {
            setSoundingText(entry.content);
          }
          openOrFocusApp('sharpvue');
        } else {
          setSoundingText(entry.content);
          openOrFocusApp('sharpvue');
        }
        return;
      }

      if (entry.kind === 'namelist') {
        if (entry.content && entry.isCustom) setNamelistText(entry.content);
        setEditorTab('namelist');
        openOrFocusApp('editor');
      } else if (entry.kind === 'sounding') {
        if (entry.content && entry.isCustom) setSoundingText(entry.content);
        setEditorTab('sounding');
        openOrFocusApp('editor');
      } else if (entry.kind === 'sharppy') {
        if (entry.content) {
          setSharppyText(entry.content);
          try {
            const parsed = parseSoundingFile(entry.content, entry.name);
            setSoundingText(exportToCM1InputSounding(parsed));
          } catch {
            // ignore
          }
        }
        openOrFocusApp('sharpvue');
      } else if (entry.kind === 'makefile') {
        setEditorTab('makefile');
        openOrFocusApp('editor');
      } else if (entry.kind === 'fortran') {
        setEditorTab('paramf');
        openOrFocusApp('editor');
      } else if (entry.kind === 'binary') {
        setEditorTab('binary');
        openOrFocusApp('editor');
      } else if (entry.kind === 'netcdf' && entry.datasetRef) {
        const idx = entry.timestepIdx ?? Math.max(0, entry.datasetRef.timesteps.length - 1);
        setActiveDataset(entry.datasetRef);
        setTimestepIndex(idx);
        fitPlotsToDataset(entry.datasetRef, idx);
        openOrFocusApp('visitor');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fitPlotsToDataset, openOrFocusApp]
  );

  const applySoundingFromAttachment = useCallback(
    (att: StormCordAttachment) => {
      if (att.soundingFormat === 'sharppy') {
        setSharppyText(att.soundingText);
        try {
          const parsed = parseSoundingFile(att.soundingText, att.title);
          setSoundingText(exportToCM1InputSounding(parsed));
        } catch {
          setSoundingText(att.soundingText);
        }
      } else {
        setSoundingText(att.soundingText);
      }
    },
    []
  );

  const handleSaveColorTable = (tbl: ColorTable) => {
    setColorTables((prev) => {
      const exists = prev.some((t) => t.id === tbl.id);
      const next = exists ? prev.map((t) => (t.id === tbl.id ? tbl : t)) : [...prev, tbl];
      saveCustomColorTables(next);
      return next;
    });
  };

  const handleDeleteColorTable = (id: string) => {
    setColorTables((prev) => {
      const next = prev.filter((t) => t.id !== id || t.isBuiltIn);
      saveCustomColorTables(next);
      return next;
    });
    setPlots((prev) =>
      prev.map((p) => (p.colorTableId === id ? { ...p, colorTableId: 'nexrad' } : p))
    );
  };

  const selectedPlot = useMemo(
    () => plots.find((p) => p.id === selectedPlotId) ?? plots[0],
    [plots, selectedPlotId]
  );

  const activeColorTable = useMemo(
    () => colorTables.find((t) => t.id === selectedPlot?.colorTableId) ?? colorTables[0],
    [colorTables, selectedPlot]
  );

  const handleLoadColorPalette = useCallback(
    (pal: StormCordPaletteAttachment, openVisitor: boolean) => {
      const tbl: ColorTable = {
        ...structuredClone(pal.colorTable),
        isBuiltIn: false,
      };
      setColorTables((prev) => {
        const exists = prev.some((t) => t.id === tbl.id);
        const next = exists ? prev.map((t) => (t.id === tbl.id ? tbl : t)) : [...prev, tbl];
        saveCustomColorTables(next);
        return next;
      });
      setPlots((prev) => {
        const exactIdx = prev.findIndex(
          (p) => p.variable === pal.targetVar && p.type !== 'mesh' && p.type !== 'vector'
        );
        if (exactIdx >= 0) {
          const targetId = prev[exactIdx].id;
          setSelectedPlotId(targetId);
          return prev.map((p, idx) =>
            idx === exactIdx
              ? {
                  ...p,
                  visible: true,
                  colorTableId: tbl.id,
                  minVal: pal.recommendedMin,
                  maxVal: pal.recommendedMax,
                }
              : p
          );
        }
        const newPlotId = `plot_${pal.targetVar}_${Date.now()}`;
        const plotType: VisItPlotType =
          pal.targetVar === 'zvort' || pal.targetVar === 'helicity'
            ? 'contour'
            : pal.targetVar === 'vinterp' || pal.targetVar === 'uinterp'
              ? 'pseudocolor'
              : 'volume';
        const newPlot: VisItPlot = {
          id: newPlotId,
          type: plotType,
          variable: pal.targetVar,
          visible: true,
          status: 'ready',
          colorTableId: tbl.id,
          invertColorTable: false,
          minVal: pal.recommendedMin,
          maxVal: pal.recommendedMax,
          opacity: plotType === 'contour' ? 0.92 : 0.96,
          densityMultiplier: 1.25,
          contourLevels:
            pal.targetVar === 'zvort'
              ? [0.015]
              : pal.targetVar === 'helicity'
                ? [0.35]
                : [0.12],
          wireframe: false,
          vectorDensity: 0.65,
          vectorScale: 1.0,
          operators:
            plotType === 'pseudocolor'
              ? [
                  {
                    id: `op_slice_${Date.now()}`,
                    type: 'slice',
                    label: 'Slice (XY)',
                    slice: {
                      enabled: true,
                      xyEnabled: true,
                      xyPos: 0.04,
                      xzEnabled: false,
                      xzPos: 0.5,
                      yzEnabled: false,
                      yzPos: 0.5,
                      opacity: 0.96,
                    },
                  },
                ]
              : [],
        };
        setSelectedPlotId(newPlotId);
        return [...prev, newPlot];
      });
      if (openVisitor) {
        openOrFocusApp('visitor');
      }
    },
    [openOrFocusApp]
  );

  const handleLoadSimOutputsInVisitor = useCallback(() => {
    if (!simDataset) return;
    const idx = Math.max(0, simDataset.timesteps.length - 1);
    setActiveDataset(simDataset);
    setTimestepIndex(idx);
    fitPlotsToDataset(simDataset, idx);
    openOrFocusApp('visitor');
  }, [simDataset, fitPlotsToDataset, openOrFocusApp]);

  const appLabels = useMemo(() => {
    const map = {} as Record<OSAppId, string>;
    for (const m of APPS_META) {
      map[m.id] = m.shortLabel;
    }
    return map;
  }, []);

  const handleBuildNoteSnapshot = useCallback(() => {
    let soundingTitle = 'Custom Sounding';
    let sbcape = 0;
    let shear06 = 0;
    let srh03 = 0;
    try {
      const parsed = parseSoundingFile(soundingText, 'input_sounding');
      soundingTitle = parsed.title;
      sbcape = Math.round(parsed.indices.sbcape);
      shear06 = parsed.indices.shear06Ms;
      srh03 = Math.round(parsed.indices.srh03);
    } catch {
      // ignore invalid sounding text
    }

    let nlSummary = 'namelist.input';
    try {
      const nl = parseCM1Namelist(namelistText);
      const domKm = Math.round((nl.nx * nl.dxMeters) / 1000);
      nlSummary = `${nl.nx}×${nl.ny}×${nl.nz} (${domKm}km, dx=${nl.dxMeters}m), ${ptypeLabel(nl.ptype)}`;
    } catch {
      // ignore parse errors
    }

    const activeTs = activeDataset?.timesteps[
      Math.min(Math.max(0, timestepIndex), Math.max(0, (activeDataset?.timesteps.length ?? 1) - 1))
    ];
    const visiblePlots = plots
      .filter((p) => p.visible)
      .map((p) => `${p.type}:${p.variable}`)
      .join(', ');

    const snapshotBody = [
      `Sounding: ${soundingTitle} (SBCAPE=${sbcape} J/kg, 0-6km=${shear06.toFixed(1)} m/s, 0-3km SRH=${srh03} m2/s2)`,
      `Domain: ${nlSummary}`,
      `StormShell: ${simRunning ? 'RUNNING' : 'IDLE'} · ${simFileCount} NetCDF frames generated`,
      activeDataset && activeTs
        ? `VisItor Active DB: ${activeDataset.name} [t=${activeTs.timeSec}s, max dBZ=${activeTs.ranges.dbzMax.toFixed(1)}, max |W|=${activeTs.ranges.winterpAbsMax.toFixed(1)} m/s, max qc+qi=${activeTs.ranges.qcqiMax.toFixed(2)} g/kg]`
        : 'VisItor Active DB: None loaded (empty)',
      `Visible VisItor Plots: ${visiblePlots || 'None'}`,
    ].join('\n');

    return {
      titleSuggestion: `${soundingTitle.slice(0, 28)} Run Snapshot`,
      snapshotBody,
      metaLine: `${nlSummary} · ${simFileCount} .nc`,
    };
  }, [soundingText, namelistText, simRunning, simFileCount, activeDataset, timestepIndex, plots]);

  const handleSendStormCordChat = useCallback(
    async (channelId: string, text: string) => {
      const userMsg: StormCordMessage = {
        id: `user_chat_${Date.now()}`,
        channelId,
        author: 'You (LocalLab)',
        role: 'Researcher',
        roleColor: '#60CDFF',
        avatarBg: '#0078D4',
        timestamp: 'Just now',
        body: text,
      };
      const priorHistory = cordMessagesRef.current
        .filter((m) => m.channelId === channelId)
        .slice(-10)
        .map((m) => ({
          author: m.author,
          role: m.role,
          body: m.body,
        }));

      setCordMessages((prev) => [...prev, userMsg]);
      setCordChatBusyChannel(channelId);

      const channelMeta = STORMCORD_CHANNELS.find((c) => c.id === channelId);
      const serverMeta = channelMeta
        ? STORMCORD_SERVERS.find((s) => s.id === channelMeta.serverId)
        : undefined;

      let soundingCtx: Record<string, unknown> = {};
      try {
        const parsedSounding = parseSoundingFile(soundingText, 'input_sounding');
        soundingCtx = {
          soundingTitle: parsedSounding.title,
          sbcape: parsedSounding.indices.sbcape,
          lclM: parsedSounding.indices.lclM,
          elM: parsedSounding.indices.elM,
          shear06Ms: parsedSounding.indices.shear06Ms,
          srh01: parsedSounding.indices.srh01,
          stp: parsedSounding.indices.stp,
        };
      } catch {
        // leave sounding summary omitted if sounding text is invalid
      }

      let namelistSummary: string | undefined;
      try {
        const nl = parseCM1Namelist(namelistText);
        const domKm = Math.round((nl.nx * nl.dxMeters) / 1000);
        namelistSummary = `${nl.nx}x${nl.ny}x${nl.nz} (${domKm}km, dx=${nl.dxMeters}m), ${ptypeLabel(nl.ptype)}, ${initModeLabel(nl.iinit)}`;
      } catch {
        // ignore parse errors
      }

      try {
        const res = await fetch('/api/stormcord/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serverName: serverMeta?.name ?? 'StormLab CM1 Community',
            channelId,
            channelName: channelMeta?.name ?? 'general',
            channelTopic: channelMeta?.topic ?? 'CM1 discussion',
            userMessage: text,
            history: priorHistory.slice(-6),
            workstationContext: {
              ...soundingCtx,
              namelistSummary,
              simRunning,
              simFileCount,
              visitorLoadedName: activeDataset?.name ?? null,
            },
          }),
        });

        const contentType = res.headers.get('content-type') ?? '';
        if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
          const payload = (await res.json().catch(() => ({}))) as {
            author?: string;
            role?: string;
            roleColor?: string;
            avatarBg?: string;
            body?: string;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(payload.error || `HTTP ${res.status} from StormCord AI`);
          }
          setCordMessages((prev) => [
            ...prev,
            {
              id: `reply_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              channelId,
              author: payload.author || 'kessler_kid',
              role: payload.role || 'CM1 Maintainer',
              roleColor: payload.roleColor || '#38bdf8',
              avatarBg: payload.avatarBg || '#0e7490',
              timestamp: 'Just now',
              body: payload.body || 'Received!',
            },
          ]);
          return;
        }

        const replyId = `reply_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
        let replyMeta = {
          author: 'kessler_kid',
          role: 'CM1 Maintainer',
          roleColor: '#38bdf8',
          avatarBg: '#0e7490',
        };
        let messageInserted = false;
        let accumulatedBody = '';

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const upsertStreamingMessage = () => {
          setCordMessages((prev) => {
            if (!messageInserted) {
              messageInserted = true;
              return [
                ...prev,
                {
                  id: replyId,
                  channelId,
                  author: replyMeta.author,
                  role: replyMeta.role,
                  roleColor: replyMeta.roleColor,
                  avatarBg: replyMeta.avatarBg,
                  timestamp: 'Just now',
                  body: accumulatedBody,
                },
              ];
            }
            return prev.map((m) =>
              m.id === replyId
                ? {
                    ...m,
                    author: replyMeta.author,
                    role: replyMeta.role,
                    roleColor: replyMeta.roleColor,
                    avatarBg: replyMeta.avatarBg,
                    body: accumulatedBody,
                  }
                : m
            );
          });
        };

        const processEventBlock = (block: string) => {
          const lines = block.split('\n');
          let eventName = 'message';
          let dataLine = '';
          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLine += line.slice(5).trim();
            }
          }
          if (!dataLine) return;
          const parsed = JSON.parse(dataLine) as {
            author?: string;
            role?: string;
            roleColor?: string;
            avatarBg?: string;
            text?: string;
            error?: string;
          };

          if (eventName === 'meta') {
            replyMeta = {
              author: parsed.author || replyMeta.author,
              role: parsed.role || replyMeta.role,
              roleColor: parsed.roleColor || replyMeta.roleColor,
              avatarBg: parsed.avatarBg || replyMeta.avatarBg,
            };
          } else if (eventName === 'chunk' && typeof parsed.text === 'string') {
            accumulatedBody += parsed.text;
            setCordChatBusyChannel((curr) => (curr === channelId ? null : curr));
            upsertStreamingMessage();
          } else if (eventName === 'error') {
            throw new Error(parsed.error || 'StormCord AI stream error');
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let sepIdx = buffer.indexOf('\n\n');
          while (sepIdx !== -1) {
            const block = buffer.slice(0, sepIdx).trim();
            buffer = buffer.slice(sepIdx + 2);
            if (block) processEventBlock(block);
            sepIdx = buffer.indexOf('\n\n');
          }
        }
        if (buffer.trim()) {
          processEventBlock(buffer.trim());
        }
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : 'Unable to reach StormCord AI service.';
        setCordMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            channelId,
            author: 'System Notice',
            role: 'API Error',
            roleColor: '#f87171',
            avatarBg: '#991b1b',
            timestamp: 'Just now',
            body: errMsg,
          },
        ]);
      } finally {
        setCordChatBusyChannel((curr) => (curr === channelId ? null : curr));
      }
    },
    [soundingText, namelistText, simRunning, simFileCount, activeDataset]
  );

  return (
    <div
      className="h-[100dvh] w-screen flex flex-col bg-[#111317] text-slate-100 overflow-hidden select-none relative"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) handleImportFile(f);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".nc,.nc4,.cdf,.h5,.txt,.snd,.input,*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportFile(f);
          e.target.value = '';
        }}
      />

      {/* Desktop Canvas Area */}
      <main
        onClick={() => setSelectedDesktopIcon(null)}
        className="flex-1 min-h-0 relative overflow-hidden"
      >
        {/* Photorealistic Great Plains Supercell Dusk Workstation Wallpaper */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(160deg, #0b111b 0%, #111b2b 52%, #090d14 100%)',
          }}
        />
        <img
          src={desktopWallpaperImg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none opacity-90"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#060912]/55 via-[#070B14]/35 to-[#05080F]/75"
        />

        {/* Centered Desktop Wallpaper Credit */}
        <div
          aria-label="Wallpaper credits"
          className="hidden md:flex absolute inset-0 items-center justify-center pointer-events-none px-8 z-[1]"
        >
          <p className="px-4 py-1.5 rounded-lg bg-slate-950/55 border border-white/15 backdrop-blur-xs text-center text-sm md:text-base font-medium tracking-tight text-slate-100 max-w-xl select-none shadow-lg">
            Credits to HappydudeOnYT/peak_sz on roblox and discord for inspiration.
          </p>
        </div>

        {/* Desktop Shortcuts Grid */}
        <div className="hidden md:grid grid-flow-col auto-cols-[5.5rem] grid-rows-5 gap-1.5 p-3 w-fit max-h-[calc(100%-0.5rem)] relative z-[2]">
          {APPS_META.map((app) => {
            const isSel = selectedDesktopIcon === app.id;
            return (
              <button
                key={app.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDesktopIcon(app.id);
                  openOrFocusApp(app.id);
                }}
                className={`p-2 rounded-md border flex flex-col items-center gap-1.5 text-center transition-colors ${
                  isSel
                    ? 'bg-[#0078D4]/30 border-[#60CDFF]/60 backdrop-blur-xs'
                    : 'border-transparent hover:bg-slate-950/45 active:bg-slate-950/60'
                }`}
              >
                <AppIcon id={app.id} className="w-11 h-11 drop-shadow-md" />
                <span className="text-[11px] font-medium text-slate-100 leading-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                  {app.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Mobile Home Launcher when no app is open */}
        {isMobile && Object.values(windows).every((w) => !w.isOpen || w.isMinimized) && (
          <div className="absolute inset-0 z-[2] p-5 flex flex-col justify-center overflow-y-auto">
            <div className="mb-4 text-center px-3 py-2.5 rounded-xl bg-slate-950/60 border border-white/10 backdrop-blur-xs">
              <h1 className="text-lg font-bold text-slate-100">CM1 Emulator</h1>
              <p className="text-xs text-slate-200/90 mt-1">
                Credits to HappydudeOnYT/peak_sz on roblox and discord for inspiration.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {APPS_META.map((app) => (
                <button
                  key={app.id}
                  onClick={() => openOrFocusApp(app.id)}
                  className="p-3.5 rounded-xl bg-[#141923]/90 backdrop-blur-xs border border-white/15 hover:border-[#0078D4] flex items-center gap-3 text-left min-h-[58px]"
                >
                  <AppIcon id={app.id} className="w-10 h-10 shrink-0" />
                  <span className="text-xs font-semibold text-slate-100">
                    {app.shortLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Windows */}
        {APPS_META.map((meta) => {
          const win = windows[meta.id];
          const isVisItorOpen = win.isOpen && !win.isMinimized;
          // On mobile only render active focused window
          if (isMobile && activeAppId !== meta.id) return null;

          return (
            <OSWindow
              key={meta.id}
              win={win}
              isActive={activeAppId === meta.id}
              isMobile={isMobile}
              icon={<AppIcon id={meta.id} className="w-4 h-4 shrink-0" />}
              accentClass={meta.accentClass}
              onFocus={openOrFocusApp}
              onMinimize={handleMinimizeWindow}
              onToggleMaximize={handleToggleMaximizeWindow}
              onClose={handleCloseWindow}
              onMove={handleMoveWindow}
              onResize={handleResizeWindow}
            >
              {meta.id === 'explorer' && (
                <Cm1ExplorerApp
                  entries={virtualFiles}
                  drives={virtualDrives}
                  requestedDir={requestedExplorerDir}
                  onOpenFile={handleOpenVirtualFile}
                  onReplaceWithDownloaded={handleReplaceWithDownloaded}
                  onDeleteDownloaded={handleDeleteDownloaded}
                  onCreateCustomEntry={handleCreateCustomEntry}
                  onUpdateCustomFile={handleUpdateCustomFile}
                  onDeleteCustomEntry={handleDeleteCustomEntry}
                  onImportLocalFile={handleImportFile}
                  onResetWorkspaceFiles={() => {
                    setNamelistText(DEFAULT_NAMELIST_INPUT);
                    setSoundingText(SOUNDING_PRESETS[0].rawCM1);
                    setSharppyText(DEFAULT_SHARPPY_OBS_TEXT);
                    setMakefileText(DEFAULT_MAKEFILE_TEXT);
                    setParamFText(DEFAULT_PARAM_F_TEXT);
                    setPrecompiled(DEFAULT_PRECOMPILED_PROFILE);
                  }}
                  onOpenShell={() => openOrFocusApp('shell')}
                />
              )}

              {meta.id === 'editor' && (
                <NamelistPadApp
                  activeTab={editorTab}
                  onSelectTab={setEditorTab}
                  namelistText={namelistText}
                  onChangeNamelist={setNamelistText}
                  soundingText={soundingText}
                  onChangeSounding={setSoundingText}
                  sharppyText={sharppyText}
                  onChangeSharppy={setSharppyText}
                  makefileText={makefileText}
                  onChangeMakefile={setMakefileText}
                  paramFText={paramFText}
                  onChangeParamF={setParamFText}
                  precompiled={precompiled}
                  onChangePrecompiled={setPrecompiled}
                  onConvertSharppyToInputSounding={() => {
                    try {
                      const p = parseSoundingFile(sharppyText, 'sharppy_obs.txt');
                      setSoundingText(exportToCM1InputSounding(p));
                      return { ok: true, msg: 'Converted to run\\input_sounding' };
                    } catch (err) {
                      return {
                        ok: false,
                        msg: err instanceof Error ? err.message : 'Conversion failed',
                      };
                    }
                  }}
                  onOpenSharpVue={() => openOrFocusApp('sharpvue')}
                  onRunInShell={handleStartSimulation}
                />
              )}

              {meta.id === 'shell' && (
                <StormShellApp
                  logs={shellLogs}
                  simRunning={simRunning}
                  simProgress={simProgress}
                  simFileCount={simFileCount}
                  simStatsText={simStatsText}
                  precompiled={precompiled}
                  entries={virtualFiles}
                  hasSimOutput={Boolean(simDataset)}
                  onAppendLog={appendShellLog}
                  onClearLogs={() => setShellLogs([])}
                  onStartSim={handleStartSimulation}
                  onAbortSim={handleAbortSimulation}
                  onOpenVisitorLatest={() => openOrFocusApp('visitor')}
                  onOpenSharpVue={() => openOrFocusApp('sharpvue')}
                  onOpenEditor={() => {
                    setEditorTab('namelist');
                    openOrFocusApp('editor');
                  }}
                />
              )}

              {meta.id === 'discord' && (
                <StormCordApp
                  messages={cordMessages}
                  activeColorTable={activeColorTable}
                  chatBusyChannelId={cordChatBusyChannel}
                  onSendChatMessage={handleSendStormCordChat}
                  onPostCurrentSetup={(channelId, note) => {
                    const parsedNl = parseCM1Namelist(namelistText);
                    const newMsg: StormCordMessage = {
                      id: `user_post_${Date.now()}`,
                      channelId,
                      author: 'You (LocalLab)',
                      role: 'Researcher',
                      roleColor: '#60CDFF',
                      avatarBg: '#0078D4',
                      timestamp: 'Just now',
                      body: note,
                      attachment: {
                        id: `att_user_${Date.now()}`,
                        title: `Custom ${parsedNl.dxMeters}m Run (${parsedNl.nx}×${parsedNl.ny}×${parsedNl.nz})`,
                        subtitle: `${ptypeLabel(parsedNl.ptype)} · ${initModeLabel(parsedNl.iinit)}`,
                        tags: [`${parsedNl.dxMeters}m`, `ptype=${parsedNl.ptype}`, `iinit=${parsedNl.iinit}`],
                        namelistText,
                        soundingText,
                        soundingFormat: 'cm1',
                      },
                    };
                    setCordMessages((prev) => [...prev, newMsg]);
                  }}
                  onPostColorPalette={(channelId, note) => {
                    if (!activeColorTable) return;
                    const targetVar = selectedPlot?.variable ?? 'qcqi';
                    const newMsg: StormCordMessage = {
                      id: `user_pal_${Date.now()}`,
                      channelId,
                      author: 'You (LocalLab)',
                      role: 'Researcher',
                      roleColor: '#60CDFF',
                      avatarBg: '#0078D4',
                      timestamp: 'Just now',
                      body: note,
                      paletteAttachment: {
                        id: `pal_user_${Date.now()}`,
                        title: activeColorTable.name,
                        subtitle: `Exported from active VisItor 3D ${selectedPlot?.type ?? 'plot'} (${targetVar})`,
                        targetVar,
                        recommendedMin: selectedPlot?.minVal ?? 0,
                        recommendedMax: selectedPlot?.maxVal ?? 1,
                        tags: ['VisItor Export', targetVar, activeColorTable.mode],
                        colorTable: structuredClone(activeColorTable),
                      },
                    };
                    setCordMessages((prev) => [...prev, newMsg]);
                  }}
                  onPostSimVideo={(channelId, note) => {
                    const parsedNl = parseCM1Namelist(namelistText);
                    const framesCount = simDataset?.timesteps.length ?? activeDataset?.timesteps.length ?? 24;
                    const isZvort = channelId === 'ch_vids_tornado';
                    const newMsg: StormCordMessage = {
                      id: `user_vid_${Date.now()}`,
                      channelId,
                      author: 'You (LocalLab)',
                      role: 'Researcher',
                      roleColor: '#60CDFF',
                      avatarBg: '#0078D4',
                      timestamp: 'Just now',
                      body: note,
                      videoAttachment: {
                        id: `vid_user_${Date.now()}`,
                        title: `Custom ${Math.round((parsedNl.nx * parsedNl.dxMeters) / 1000)}km CM1 VisItor Render`,
                        subtitle: `${parsedNl.nx}×${parsedNl.ny}×${parsedNl.nz} · dx=${parsedNl.dxMeters}m · ${ptypeLabel(parsedNl.ptype)}`,
                        durationSec: 20,
                        resolution: '1440p',
                        fps: 60,
                        presetType: isZvort ? 'wedge_zvort' : 'supercell_classic',
                        tags: ['User Render', `${parsedNl.dxMeters}m`, `${framesCount} .nc`],
                        simSpecs: `${parsedNl.nx}×${parsedNl.ny}×${parsedNl.nz} · ${framesCount} .nc frames`,
                        linkedSetupId: 'att_moore_ef5',
                        linkedPaletteId: isZvort ? 'pal_orf_zvort' : 'pal_sambv_br',
                      },
                    };
                    setCordMessages((prev) => [...prev, newMsg]);
                  }}
                  onApplyNamelist={(att) => setNamelistText(att.namelistText)}
                  onApplySounding={applySoundingFromAttachment}
                  onDownloadFile={handleDownloadFromStormCord}
                  onDownloadPalette={handleDownloadPaletteFromStormCord}
                  onOpenDownloads={() => {
                    setRequestedExplorerDir({
                      path: CM1_DOWNLOADS,
                      nonce: Date.now(),
                    });
                    openOrFocusApp('explorer');
                  }}
                  onApplyBothAndRun={(att) => {
                    setNamelistText(att.namelistText);
                    applySoundingFromAttachment(att);
                    openOrFocusApp('shell');
                  }}
                  onInspectAttachmentSounding={(att) => {
                    applySoundingFromAttachment(att);
                    openOrFocusApp('sharpvue');
                  }}
                  onLoadColorPalette={handleLoadColorPalette}
                />
              )}

              {meta.id === 'sharpvue' && (
                <SharpVueApp
                  soundingText={soundingText}
                  sharppyText={sharppyText}
                  downloadedSoundings={downloadedFiles.filter(
                    (f) => f.kind === 'sounding' || f.kind === 'sharppy'
                  )}
                  onSaveInputSounding={setSoundingText}
                  onSaveSharppyObs={setSharppyText}
                  onRunInShell={handleStartSimulation}
                />
              )}

              {meta.id === 'visitor' && isVisItorOpen && (
                <VisItorApp
                  isMobile={isMobile}
                  dataset={activeDataset}
                  availableDatasets={[
                    ...(simDataset ? [simDataset] : []),
                    ...importedDatasets,
                  ]}
                  onSelectDataset={(ds) => {
                    const idx = Math.max(0, ds.timesteps.length - 1);
                    setActiveDataset(ds);
                    setTimestepIndex(idx);
                    fitPlotsToDataset(ds, idx);
                  }}
                  timestepIndex={timestepIndex}
                  onTimestepChange={setTimestepIndex}
                  plots={plots}
                  onSetPlots={setPlots}
                  selectedPlotId={selectedPlotId}
                  onSelectPlotId={setSelectedPlotId}
                  colorTables={colorTables}
                  onSaveColorTable={handleSaveColorTable}
                  onDeleteColorTable={handleDeleteColorTable}
                  hasRawBuffer={Boolean(rawBufferRef.current)}
                  pendingSimFileCount={simDataset?.timesteps.length ?? 0}
                  onLoadSimOutputs={handleLoadSimOutputsInVisitor}
                  onRemapVariables={async (mapping) => {
                    if (!rawBufferRef.current) return;
                    await loadNetCDFBuffer(
                      rawBufferRef.current.buffer,
                      rawBufferRef.current.name,
                      mapping
                    );
                  }}
                  onLoadRemoteUrl={loadRemoteNetCDF}
                  onCloseDatabase={() => {
                    setActiveDataset(null);
                    setTimestepIndex(0);
                  }}
                  onOpenExplorer={() => {
                    setRequestedExplorerDir({
                      path: CM1_OUT,
                      nonce: Date.now(),
                    });
                    openOrFocusApp('explorer');
                  }}
                  onOpenShell={() => openOrFocusApp('shell')}
                  onOpenFilePicker={() => fileInputRef.current?.click()}
                />
              )}

              {meta.id === 'browser' && (
                <SkygleBrowserApp onOpenApp={openOrFocusApp} />
              )}

              {meta.id === 'sysmon' && (
                <TaskManagerApp
                  windows={windows}
                  appLabels={appLabels}
                  simRunning={simRunning}
                  simFileCount={simFileCount}
                  visitorLoadedName={activeDataset?.name ?? null}
                  precompiled={precompiled}
                  onChangePrecompiled={setPrecompiled}
                  onFocusApp={openOrFocusApp}
                  onCloseApp={handleCloseWindow}
                  onAbortSim={handleAbortSimulation}
                  onOpenShell={() => openOrFocusApp('shell')}
                />
              )}

              {meta.id === 'notes' && (
                <LabNotesApp
                  notes={labNotes}
                  onChangeNotes={setLabNotes}
                  onBuildSnapshot={handleBuildNoteSnapshot}
                />
              )}
            </OSWindow>
          );
        })}

        {/* NetCDF Progress Toast */}
        {loadProgress && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[100] bg-[#20232A] border border-[#0078D4]/50 rounded-lg px-4 py-2.5 shadow-2xl min-w-[260px]">
            <div className="text-xs font-medium text-slate-100 flex items-center justify-between mb-1.5">
              <span>{loadProgress.msg}</span>
              <span className="font-mono text-[#60CDFF]">{loadProgress.pct}%</span>
            </div>
            <div className="h-1.5 bg-[#121418] rounded overflow-hidden">
              <div
                className="h-full bg-[#0078D4] transition-all"
                style={{ width: `${loadProgress.pct}%` }}
              />
            </div>
          </div>
        )}

        {/* Error Toast */}
        {errorBanner && (
          <div className="absolute top-3 right-3 z-[100] bg-rose-950/95 border border-rose-500/50 rounded-lg px-3.5 py-2.5 shadow-2xl max-w-sm flex items-start gap-2.5">
            <span className="text-xs text-rose-100 leading-snug">{errorBanner}</span>
            <button
              onClick={() => setErrorBanner(null)}
              className="text-xs text-rose-300 hover:text-white font-semibold shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Drag & Drop Overlay */}
        {dragOver && (
          <div className="absolute inset-0 z-[110] bg-[#0078D4]/25 backdrop-blur-xs border-2 border-dashed border-[#60CDFF] flex items-center justify-center pointer-events-none">
            <div className="bg-[#1F2229] border border-[#0078D4] rounded-xl px-6 py-4 text-center space-y-1">
              <div className="text-sm font-semibold text-white">
                Drop CM1 .nc, namelist.input, or Sounding File
              </div>
              <div className="text-xs text-slate-300">
                Opens in VisItor 3D, NamelistPad, or SHARPvue automatically
              </div>
            </div>
          </div>
        )}

        {/* Windows 11 Start Menu Popover */}
        {startMenuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-2 left-2 z-[95] w-80 rounded-xl bg-[#1F2229] border border-white/10 shadow-2xl overflow-hidden"
          >
            <div className="px-3.5 py-2.5 border-b border-white/10 bg-[#252932] flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-100">CM1 Emulator</span>
              <span className="text-[11px] font-mono text-slate-400">CM1r21.1</span>
            </div>

            <div className="p-2.5 grid grid-cols-3 gap-1.5">
              {APPS_META.map((app) => (
                <button
                  key={app.id}
                  onClick={() => {
                    openOrFocusApp(app.id);
                    setStartMenuOpen(false);
                  }}
                  className="p-2.5 rounded-lg hover:bg-white/10 flex flex-col items-center gap-1.5 text-center transition-colors"
                >
                  <AppIcon id={app.id} className="w-9 h-9" />
                  <span className="text-[11px] font-medium text-slate-200 leading-tight">
                    {app.shortLabel}
                  </span>
                </button>
              ))}
            </div>

            <div className="px-3 py-2 border-t border-white/10 bg-[#181A1F] flex items-center justify-between gap-2">
              <div className="text-[11px] text-slate-300 font-medium truncate">
                Researcher · CM1 Emulator
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    fileInputRef.current?.click();
                    setStartMenuOpen(false);
                  }}
                  className="px-2.5 py-1 rounded bg-[#2B2F3A] hover:bg-[#363B48] text-[11px] text-slate-100 flex items-center gap-1"
                >
                  <Upload className="w-3 h-3 text-[#60CDFF]" />
                  <span>Import</span>
                </button>
                {simRunning ? (
                  <button
                    onClick={() => {
                      handleAbortSimulation();
                      setStartMenuOpen(false);
                    }}
                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-[11px] font-semibold text-white flex items-center gap-1"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      openOrFocusApp('shell');
                      setStartMenuOpen(false);
                    }}
                    className="px-2.5 py-1 rounded bg-[#0078D4] hover:bg-[#198CE6] text-[11px] font-semibold text-white flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span>Shell</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
        {/* Taskbar Wi-Fi / AtmosNet Quick Status Popover */}
        {wifiPopoverOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-2 right-3 z-[96] w-72 rounded-xl bg-[#1F2229] border border-white/10 shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-3.5 py-2.5 border-b border-white/10 bg-[#252932] flex items-center justify-between">
              <span className="font-semibold text-slate-100 flex items-center gap-2">
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                AtmosNet 10GbE Lab Link
              </span>
              <span className="text-[10px] font-mono text-emerald-300">ONLINE</span>
            </div>
            <div className="p-3 space-y-2.5 text-slate-300">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">StormCord AI Relay</span>
                <span className="text-emerald-300 font-mono">Connected</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Remote NetCDF Fetch</span>
                <span className="text-sky-300 font-mono">Ready</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Mouse Click Audio</span>
                <button
                  onClick={toggleSoundEnabled}
                  className="px-2 py-0.5 rounded bg-[#2B2F3A] hover:bg-[#363B48] text-slate-100 font-mono text-[10px]"
                >
                  {soundEnabled ? 'Enabled' : 'Muted'}
                </button>
              </div>
              <div className="pt-1 flex items-center gap-1.5">
                <button
                  onClick={() => {
                    openOrFocusApp('discord');
                    setWifiPopoverOpen(false);
                  }}
                  className="flex-1 py-1.5 rounded bg-[#5865F2] hover:bg-[#4752C4] text-white font-semibold text-[11px]"
                >
                  Open StormCord
                </button>
                <button
                  onClick={() => {
                    openOrFocusApp('browser');
                    setWifiPopoverOpen(false);
                  }}
                  className="flex-1 py-1.5 rounded bg-[#2B2F3A] hover:bg-[#363B48] text-slate-100 font-semibold text-[11px]"
                >
                  Open Skygle
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom OS Taskbar (Desktop) / Mobile App Dock */}
      {isMobile ? (
        <footer className="h-14 px-1.5 border-t border-white/10 bg-[#16181D] flex items-center gap-1 overflow-x-auto shrink-0 z-[90]">
          {APPS_META.map((app) => {
            const active =
              activeAppId === app.id && windows[app.id].isOpen && !windows[app.id].isMinimized;
            return (
              <button
                key={app.id}
                onClick={() => openOrFocusApp(app.id)}
                className={`min-h-[44px] min-w-[54px] flex-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] shrink-0 transition-colors ${
                  active
                    ? 'bg-[#0078D4]/25 text-[#99D9FF] font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <AppIcon id={app.id} className="w-5 h-5" />
                <span className="truncate max-w-[54px]">{app.shortLabel.split(' ')[0]}</span>
              </button>
            );
          })}
          <button
            onClick={toggleSoundEnabled}
            className={`min-h-[44px] px-2.5 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] shrink-0 transition-colors ${
              soundEnabled ? 'text-slate-300 hover:bg-white/5' : 'text-rose-300 bg-rose-950/40'
            }`}
            title={soundEnabled ? 'Mute mouse click audio' : 'Unmute mouse click audio'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{soundEnabled ? 'Sound' : 'Muted'}</span>
          </button>
          {simRunning && (
            <button
              onClick={handleAbortSimulation}
              className="min-h-[44px] px-2.5 rounded-lg bg-rose-600 text-white text-[10px] font-semibold flex flex-col items-center justify-center gap-0.5 shrink-0"
              title="Stop Simulation"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          )}
        </footer>
      ) : (
        <footer className="h-12 px-3 border-t border-white/10 bg-[#16181D]/95 flex items-center justify-between gap-3 shrink-0 z-[90]">
          {/* Left Start + Pinned/Open Apps */}
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setWifiPopoverOpen(false);
                setStartMenuOpen((v) => !v);
              }}
              className={`h-9 px-3 rounded-md text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                startMenuOpen
                  ? 'bg-[#0078D4] text-white'
                  : 'bg-[#23262E] hover:bg-[#2E323C] text-slate-100 border border-white/10'
              }`}
              title="Start"
            >
              <LayoutGrid className={`w-4 h-4 ${startMenuOpen ? 'text-white' : 'text-[#60CDFF]'}`} />
              <span>Start</span>
            </button>

            <div className="h-5 w-px bg-white/10 mx-1 shrink-0" />

            {APPS_META.map((app) => {
              const win = windows[app.id];
              const isFocused = win.isOpen && !win.isMinimized && activeAppId === app.id;
              return (
                <button
                  key={app.id}
                  onClick={() => {
                    if (isFocused) {
                      handleMinimizeWindow(app.id);
                    } else {
                      openOrFocusApp(app.id);
                    }
                  }}
                  title={app.shortLabel}
                  className={`relative h-9 px-2.5 rounded-md text-xs flex items-center gap-2 whitespace-nowrap shrink-0 border transition-colors ${
                    isFocused
                      ? 'bg-[#282C34] border-white/15 text-white font-medium'
                      : win.isOpen
                        ? 'bg-[#1F2229] border-white/5 text-slate-200 hover:bg-[#282C34]'
                        : 'bg-transparent border-transparent text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <AppIcon id={app.id} className="w-5 h-5 shrink-0" />
                  <span className="hidden lg:inline">{app.shortLabel}</span>
                  {win.isOpen && (
                    <span
                      className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 rounded-full ${
                        isFocused ? 'w-5 bg-[#60CDFF]' : 'w-2.5 bg-slate-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Right PC System Tray */}
          <div className="flex items-center gap-2.5 shrink-0">
            {simRunning && (
              <div className="flex items-center gap-2 pl-2.5 pr-1 py-1 rounded-md bg-emerald-950/60 border border-emerald-500/40 text-[11px] font-mono text-emerald-200">
                <span>CM1 #{simFileCount}.nc</span>
                <button
                  onClick={handleAbortSimulation}
                  className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-sans font-semibold text-[11px] flex items-center gap-1"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop Sim</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-md text-slate-300">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setStartMenuOpen(false);
                  setWifiPopoverOpen((v) => !v);
                }}
                className={`p-1.5 rounded hover:bg-white/10 transition-colors ${
                  wifiPopoverOpen ? 'bg-white/15 text-[#60CDFF]' : 'text-slate-300'
                }`}
                title="AtmosNet Network Status"
              >
                <Wifi className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleSoundEnabled();
                }}
                className={`p-1.5 rounded hover:bg-white/10 transition-colors ${
                  soundEnabled ? 'text-slate-200' : 'text-rose-400'
                }`}
                title={soundEnabled ? 'Mouse Click Audio: On (click to mute)' : 'Mouse Click Audio: Muted (click to unmute)'}
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                onClick={() => openOrFocusApp('sysmon')}
                className="p-1.5 rounded hover:bg-white/10 transition-colors text-emerald-400"
                title="Workstation AC Power · Open Task Manager"
              >
                <BatteryCharging className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={() => openOrFocusApp('notes')}
              className="px-2 py-0.5 rounded hover:bg-white/10 text-right leading-tight font-mono tabular-nums"
              title="Open LabNotes Research Log"
            >
              <div className="text-[11px] text-slate-100">{clockStr}</div>
              <div className="text-[10px] text-slate-400">{dateStr}</div>
            </button>
          </div>
        </footer>
      )}

      {/* Mobile-Only Custom Workstation Pointer Cursor */}
      {isMobile && mobileCursor.visible && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 z-[9999] pointer-events-none transition-transform duration-75 ease-out"
          style={{
            transform: `translate3d(${mobileCursor.x}px, ${mobileCursor.y}px, 0) scale(${
              mobileCursor.pressed ? 0.88 : 1
            })`,
          }}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            className="drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] -translate-x-0.5 -translate-y-0.5"
          >
            <path
              d="M3 2L19 13L11.5 14.2L14.8 21.2L12.1 22.4L8.8 15.3L3 19.6V2Z"
              fill="#FFFFFF"
              stroke="#0F172A"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
}
