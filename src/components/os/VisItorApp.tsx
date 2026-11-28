import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  FolderOpen,
  Layers,
  MapPin,
  MousePointer,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  RotateCcw,
  Ruler,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CM1Dataset,
  ProbeReadout,
  VariableMapping,
} from '../../types/cm1';
import type {
  ColorTable,
  InteractionTool,
  LineoutSegment,
  PickRecord,
  ProjectedAnnotation,
  VisItOperator,
  VisItOperatorType,
  VisItPlot,
  VisItPlotType,
  VisItVariable,
  VisItViewOptions,
  VolumeAnnotationMarker,
} from '../../types/visit';
import {
  VARIABLE_META,
  colorTableToCssGradient,
} from '../../lib/colorTables';
import {
  getSampleVariableValue,
  getVariableField,
  sampleCM1AtNorm,
  type CM1NormSample,
} from '../../lib/isosurface';
import {
  DEFAULT_VISIT_VIEW_OPTIONS,
  VolumeViewport,
  type BackdropMode,
  type CameraPreset,
  type TriadAxes,
  type VolumeViewportHandle,
} from '../VolumeViewport';
import { VisItMainPanel, type MainPanelTab } from '../VisItMainPanel';
import { ColorTableEditor } from '../ColorTableEditor';
import { LineoutModal } from '../LineoutModal';
import { ShareExportModal } from '../ShareExportModal';

interface VisItorAppProps {
  isMobile: boolean;
  dataset: CM1Dataset | null;
  availableDatasets: CM1Dataset[];
  onSelectDataset: (ds: CM1Dataset) => void;
  timestepIndex: number;
  onTimestepChange: (idx: number) => void;
  plots: VisItPlot[];
  onSetPlots: React.Dispatch<React.SetStateAction<VisItPlot[]>>;
  selectedPlotId: string;
  onSelectPlotId: (id: string) => void;
  colorTables: ColorTable[];
  onSaveColorTable: (tbl: ColorTable) => void;
  onDeleteColorTable: (id: string) => void;
  hasRawBuffer: boolean;
  pendingSimFileCount?: number;
  onLoadSimOutputs?: () => void;
  onCloseDatabase?: () => void;
  onRemapVariables: (mapping: Partial<VariableMapping>) => Promise<void>;
  onLoadRemoteUrl: (url: string) => Promise<void>;
  onOpenExplorer: () => void;
  onOpenShell: () => void;
  onOpenFilePicker: () => void;
}

export function VisItorApp({
  isMobile,
  dataset,
  availableDatasets,
  onSelectDataset,
  timestepIndex,
  onTimestepChange,
  plots,
  onSetPlots,
  selectedPlotId,
  onSelectPlotId,
  colorTables,
  onSaveColorTable,
  onDeleteColorTable,
  hasRawBuffer,
  pendingSimFileCount = 0,
  onLoadSimOutputs,
  onCloseDatabase,
  onRemapVariables,
  onLoadRemoteUrl,
  onOpenExplorer,
  onOpenShell,
  onOpenFilePicker,
}: VisItorAppProps) {
  const [panelOpen, setPanelOpen] = useState(() => !isMobile);
  const [panelTab, setPanelTab] = useState<MainPanelTab>('atts');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState<1 | 2 | 4>(1);
  const [colorEditorOpen, setColorEditorOpen] = useState(false);
  const [activeColorTableId, setActiveColorTableId] = useState('nexrad');
  const [tool, setTool] = useState<InteractionTool>('navigate');
  const [probe, setProbe] = useState<ProbeReadout | null>(null);
  const [picks, setPicks] = useState<PickRecord[]>([]);
  const [pickLogOpen, setPickLogOpen] = useState(false);
  const [lineout, setLineout] = useState<LineoutSegment | null>(null);
  const [lineoutOpen, setLineoutOpen] = useState(false);
  const [annotations, setAnnotations] = useState<VolumeAnnotationMarker[]>([]);
  const [projectedAnnotations, setProjectedAnnotations] = useState<ProjectedAnnotation[]>([]);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null);
  const [editingLabelDraft, setEditingLabelDraft] = useState('');
  const [qualityMode, setQualityMode] = useState<'auto' | 'high' | 'mobile'>('auto');
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('sky');
  const [viewOptions, setViewOptions] = useState<VisItViewOptions>(
    DEFAULT_VISIT_VIEW_OPTIONS
  );
  const [triadAxes, setTriadAxes] = useState<TriadAxes>({
    x: [1, 0],
    y: [-0.45, 0.45],
    z: [0, -1],
  });
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const viewportRef = useRef<VolumeViewportHandle>(null);
  const markerSeqRef = useRef(1);

  useEffect(() => {
    setAnnotations([]);
    setProjectedAnnotations([]);
    setSelectedAnnotationId(null);
    setEditingAnnotationId(null);
    markerSeqRef.current = 1;
  }, [dataset?.id]);

  useEffect(() => {
    const closeMenu = () => setOpenMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  useEffect(() => {
    if (!dataset || !isPlaying || dataset.timesteps.length <= 1) return;
    const intervalMs = Math.max(180, Math.round(900 / playSpeed));
    const timer = window.setInterval(() => {
      onTimestepChange((timestepIndex + 1) % dataset.timesteps.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [dataset, isPlaying, playSpeed, timestepIndex, onTimestepChange]);

  const handleAddPlot = (type: VisItPlotType, variable: VisItVariable) => {
    const meta = VARIABLE_META[variable];
    const id = `plot_${type}_${variable}_${Date.now()}`;
    const operators: VisItOperator[] = [];
    if (type === 'pseudocolor') {
      operators.push({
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
      });
    }
    const defaultContours =
      variable === 'qcqi'
        ? [0.12]
        : variable === 'zvort'
          ? [0.015]
          : variable === 'helicity'
            ? [0.35]
            : variable === 'dbz'
              ? [35, 50]
              : variable === 'winterp'
                ? [12, 22]
                : [15];

    const newPlot: VisItPlot = {
      id,
      type,
      variable,
      visible: true,
      status: 'ready',
      colorTableId: meta.defaultColorTable,
      invertColorTable: false,
      minVal: meta.defaultMin,
      maxVal: meta.defaultMax,
      opacity: type === 'contour' ? (variable === 'zvort' ? 0.92 : 1.0) : 0.95,
      densityMultiplier: 1.25,
      contourLevels: defaultContours,
      wireframe: false,
      vectorDensity: 0.65,
      vectorScale: 1.0,
      operators,
    };
    onSetPlots((prev) => [...prev, newPlot]);
    onSelectPlotId(id);
  };

  const handleUpdatePlot = (id: string, patch: Partial<VisItPlot>) => {
    onSetPlots((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleDeletePlot = (id: string) => {
    onSetPlots((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (selectedPlotId === id && next.length > 0) {
        onSelectPlotId(next[0].id);
      }
      return next;
    });
  };

  const handleDrawPlots = () => {
    onSetPlots((prev) => prev.map((p) => ({ ...p, status: 'ready' })));
  };

  const handleAddOperator = (plotId: string, opType: VisItOperatorType) => {
    const zTop = dataset
      ? Math.round(dataset.grid.zh[dataset.grid.zh.length - 1] ?? 20)
      : 20;
    const op: VisItOperator = {
      id: `op_${opType}_${Date.now()}`,
      type: opType,
      label:
        opType === 'slice'
          ? 'Slice (XY/XZ/YZ)'
          : opType === 'isovolume'
            ? 'Isovolume'
            : opType === 'threshold'
              ? 'Threshold'
              : opType === 'clip'
                ? 'Clip Box'
                : opType === 'elevation'
                  ? 'Elevation'
                  : opType === 'transform'
                    ? 'Transform (Z)'
                    : 'Smooth',
      slice:
        opType === 'slice'
          ? {
              enabled: true,
              xyEnabled: true,
              xyPos: 0.04,
              xzEnabled: false,
              xzPos: 0.5,
              yzEnabled: false,
              yzPos: 0.5,
              opacity: 0.96,
            }
          : undefined,
      isovolume:
        opType === 'isovolume'
          ? { enabled: true, min: 25, max: 75 }
          : undefined,
      threshold:
        opType === 'threshold'
          ? { enabled: true, min: 15, max: 75 }
          : undefined,
      clip:
        opType === 'clip'
          ? {
              enabled: true,
              xMin: 0.1,
              xMax: 0.9,
              yMin: 0.1,
              yMax: 0.9,
              zMin: 0,
              zMax: 1,
            }
          : undefined,
      elevation:
        opType === 'elevation'
          ? { enabled: true, minKm: 0, maxKm: Math.max(8, zTop) }
          : undefined,
      transform:
        opType === 'transform'
          ? { enabled: true, zScale: 1.4 }
          : undefined,
      smooth:
        opType === 'smooth'
          ? { enabled: true, passes: 1 }
          : undefined,
    };
    onSetPlots((prev) =>
      prev.map((p) =>
        p.id === plotId ? { ...p, operators: [...p.operators, op] } : p
      )
    );
  };

  const handleUpdateOperator = (
    plotId: string,
    opId: string,
    patch: Partial<VisItOperator>
  ) => {
    onSetPlots((prev) =>
      prev.map((p) =>
        p.id === plotId
          ? {
              ...p,
              operators: p.operators.map((op) =>
                op.id === opId ? { ...op, ...patch } : op
              ),
            }
          : p
      )
    );
  };

  const handleMoveOperator = (plotId: string, opId: string, dir: -1 | 1) => {
    onSetPlots((prev) =>
      prev.map((p) => {
        if (p.id !== plotId) return p;
        const idx = p.operators.findIndex((o) => o.id === opId);
        const swapIdx = idx + dir;
        if (idx < 0 || swapIdx < 0 || swapIdx >= p.operators.length) return p;
        const nextOps = [...p.operators];
        [nextOps[idx], nextOps[swapIdx]] = [nextOps[swapIdx], nextOps[idx]];
        return { ...p, operators: nextOps };
      })
    );
  };

  const handleRemoveOperator = (plotId: string, opId: string) => {
    onSetPlots((prev) =>
      prev.map((p) =>
        p.id === plotId
          ? { ...p, operators: p.operators.filter((op) => op.id !== opId) }
          : p
      )
    );
  };

  const handleClearAllPlots = () => {
    onSetPlots([]);
  };

  const handleQueryPeak = (variable: VisItVariable, snapSlices: boolean) => {
    if (!dataset) return;
    const ts = dataset.timesteps[Math.min(dataset.timesteps.length - 1, timestepIndex)];
    if (!ts) return;
    const { nx, ny, nz, xh, yh, zh, dxMeters, dyMeters } = dataset.grid;
    const arr = getVariableField(ts, variable, dataset.grid);
    let bestIdx = 0;
    let bestVal = -Infinity;
    for (let m = 0; m < arr.length; m++) {
      if (arr[m] > bestVal) {
        bestVal = arr[m];
        bestIdx = m;
      }
    }
    const k = Math.floor(bestIdx / (ny * nx));
    const rem = bestIdx % (ny * nx);
    const j = Math.floor(rem / nx);
    const i = rem % nx;

    const im = Math.max(0, i - 1);
    const ip = Math.min(nx - 1, i + 1);
    const jm = Math.max(0, j - 1);
    const jp = Math.min(ny - 1, j + 1);
    const dxSpan = Math.max(100, (ip - im) * dxMeters);
    const dySpan = Math.max(100, (jp - jm) * dyMeters);
    const dvdx = (ts.vinterp[k * ny * nx + j * nx + ip] - ts.vinterp[k * ny * nx + j * nx + im]) / dxSpan;
    const dudy = (ts.uinterp[k * ny * nx + jp * nx + i] - ts.uinterp[k * ny * nx + jm * nx + i]) / dySpan;
    const zvort = dvdx - dudy;

    const pk: PickRecord = {
      id: `pick_peak_${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      xKm: xh[i] ?? 0,
      yKm: yh[j] ?? 0,
      zKm: zh[k] ?? 0,
      i,
      j,
      k,
      qcqi: ts.qcqi[bestIdx],
      dbz: ts.dbz[bestIdx],
      uinterp: ts.uinterp[bestIdx],
      vinterp: ts.vinterp[bestIdx],
      winterp: ts.winterp[bestIdx],
      windSpeed: Math.hypot(ts.uinterp[bestIdx], ts.vinterp[bestIdx], ts.winterp[bestIdx]),
      zvort,
      helicity: ts.winterp[bestIdx] * zvort,
      uNorm: i / Math.max(1, nx - 1),
      vNorm: j / Math.max(1, ny - 1),
      wNorm: k / Math.max(1, nz - 1),
    };
    setPicks((prev) => [pk, ...prev].slice(0, 20));
    if (snapSlices) {
      handleSnapSlicesToPick(pk);
    }
    setPickLogOpen(true);
  };

  const handleSnapSlicesToPick = (pk: PickRecord) => {
    if (!dataset) return;
    const u =
      pk.uNorm ?? pk.i / Math.max(1, dataset.grid.nx - 1);
    const v =
      pk.vNorm ?? pk.j / Math.max(1, dataset.grid.ny - 1);
    const w =
      pk.wNorm ?? pk.k / Math.max(1, dataset.grid.nz - 1);

    onSetPlots((prev) => {
      const idx = prev.findIndex((p) => p.type === 'pseudocolor');
      if (idx >= 0) {
        return prev.map((p, i) => {
          if (i !== idx) return p;
          const hasSlice = p.operators.some((o) => o.type === 'slice');
          const nextOps: VisItOperator[] = hasSlice
            ? p.operators.map((o) =>
                o.type === 'slice'
                  ? {
                      ...o,
                      slice: {
                        ...(o.slice ?? { opacity: 0.96 }),
                        enabled: true,
                        xyEnabled: true,
                        xyPos: Math.max(0.01, Math.min(0.99, w)),
                        xzEnabled: true,
                        xzPos: Math.max(0.01, Math.min(0.99, v)),
                        yzEnabled: true,
                        yzPos: Math.max(0.01, Math.min(0.99, u)),
                        opacity: o.slice?.opacity ?? 0.96,
                      },
                    }
                  : o
              )
            : [
                ...p.operators,
                {
                  id: `op_slice_${Date.now()}`,
                  type: 'slice',
                  label: 'Slice (XY/XZ/YZ)',
                  slice: {
                    enabled: true,
                    xyEnabled: true,
                    xyPos: Math.max(0.01, Math.min(0.99, w)),
                    xzEnabled: true,
                    xzPos: Math.max(0.01, Math.min(0.99, v)),
                    yzEnabled: true,
                    yzPos: Math.max(0.01, Math.min(0.99, u)),
                    opacity: 0.96,
                  },
                },
              ];
          return { ...p, visible: true, operators: nextOps };
        });
      }
      const newPlot: VisItPlot = {
        id: `plot_slice_${Date.now()}`,
        type: 'pseudocolor',
        variable: 'dbz',
        visible: true,
        status: 'ready',
        colorTableId: 'nexrad',
        invertColorTable: false,
        minVal: 10,
        maxVal: 72,
        opacity: 0.95,
        densityMultiplier: 1.0,
        contourLevels: [35],
        wireframe: false,
        vectorDensity: 0.65,
        vectorScale: 1.0,
        operators: [
          {
            id: `op_slice_${Date.now()}`,
            type: 'slice',
            label: 'Slice (XY/XZ/YZ)',
            slice: {
              enabled: true,
              xyEnabled: true,
              xyPos: Math.max(0.01, Math.min(0.99, w)),
              xzEnabled: true,
              xzPos: Math.max(0.01, Math.min(0.99, v)),
              yzEnabled: true,
              yzPos: Math.max(0.01, Math.min(0.99, u)),
              opacity: 0.96,
            },
          },
        ],
      };
      return [...prev, newPlot];
    });
  };

  const toggleMeshCage = () => {
    onSetPlots((prev) => {
      const existing = prev.find((p) => p.type === 'mesh');
      if (existing) {
        return prev.map((p) =>
          p.id === existing.id ? { ...p, visible: !p.visible } : p
        );
      }
      const meshPlot: VisItPlot = {
        id: `plot_mesh_${Date.now()}`,
        type: 'mesh',
        variable: 'qcqi',
        visible: true,
        status: 'ready',
        colorTableId: 'grayscale',
        invertColorTable: false,
        minVal: 0,
        maxVal: 1,
        opacity: 1,
        densityMultiplier: 1,
        contourLevels: [0],
        wireframe: true,
        vectorDensity: 0.5,
        vectorScale: 1,
        operators: [],
      };
      return [...prev, meshPlot];
    });
  };

  const applyViewPreset = (
    mode: 'clouds_slice' | 'vol_clouds' | 'radar_dbz' | 'wind_3d' | 'clouds_zvort' | 'zvort_core'
  ) => {
    const ts = dataset
      ? dataset.timesteps[Math.min(dataset.timesteps.length - 1, timestepIndex)]
      : null;
    const qMax = ts ? Math.max(0.5, ts.ranges.qcqiMax) : 3.8;
    const iso = ts && ts.ranges.qcqiMax < 0.35
      ? Number(Math.max(0.03, ts.ranges.qcqiMax * 0.25).toFixed(3))
      : 0.12;
    const dbzMax = ts ? Math.max(45, ts.ranges.dbzMax) : 72;

    onSetPlots((prev) => {
      let next = prev.map((p) => {
        if (mode === 'clouds_slice') {
          if (p.variable === 'qcqi' && p.type === 'contour') {
            return { ...p, visible: true, opacity: 1.0, contourLevels: [iso], maxVal: Number(qMax.toFixed(2)) };
          }
          if (p.variable === 'qcqi' && p.type === 'volume') {
            return { ...p, visible: true, minVal: 0.05, maxVal: Number(qMax.toFixed(2)) };
          }
          if (p.type === 'pseudocolor' && p.variable === 'vinterp') {
            return { ...p, visible: true };
          }
          return { ...p, visible: p.type === 'mesh' ? p.visible : false };
        }
        if (mode === 'vol_clouds') {
          if (p.variable === 'qcqi' && p.type === 'volume') {
            return { ...p, visible: true, minVal: 0.03, maxVal: Number(qMax.toFixed(2)), densityMultiplier: 1.45 };
          }
          if (p.variable === 'qcqi' && p.type === 'contour') {
            return { ...p, visible: false };
          }
          return { ...p, visible: p.type === 'mesh' ? p.visible : false };
        }
        if (mode === 'radar_dbz') {
          if (p.variable === 'dbz' && p.type === 'volume') {
            return { ...p, visible: true, minVal: 12, maxVal: Number(dbzMax.toFixed(1)), densityMultiplier: 1.25 };
          }
          if (p.variable === 'qcqi' && p.type === 'contour') {
            return { ...p, visible: true, opacity: 0.35, contourLevels: [iso] };
          }
          return { ...p, visible: p.type === 'mesh' ? p.visible : false };
        }
        if (mode === 'clouds_zvort') {
          if (p.variable === 'qcqi' && p.type === 'contour') {
            return { ...p, visible: true, opacity: 0.36, contourLevels: [iso] };
          }
          if (p.variable === 'zvort' && p.type === 'contour') {
            return { ...p, visible: true, opacity: 0.94, contourLevels: [0.014, 0.028] };
          }
          if (p.type === 'pseudocolor' && p.variable === 'vinterp') {
            return { ...p, visible: true };
          }
          return { ...p, visible: p.type === 'mesh' ? p.visible : false };
        }
        if (mode === 'zvort_core') {
          if (p.variable === 'zvort' && p.type === 'contour') {
            return { ...p, visible: true, opacity: 0.95, contourLevels: [0.012, 0.025] };
          }
          if (p.variable === 'zvort' && p.type === 'volume') {
            return { ...p, visible: true };
          }
          return { ...p, visible: p.type === 'mesh' ? p.visible : false };
        }
        // wind_3d
        if (p.type === 'vector') {
          return { ...p, visible: true };
        }
        if (p.variable === 'qcqi' && p.type === 'contour') {
          return { ...p, visible: true, opacity: 0.45, contourLevels: [iso] };
        }
        return { ...p, visible: p.type === 'pseudocolor' && p.variable === 'vinterp' };
      });

      if (mode === 'radar_dbz' && !next.some((p) => p.type === 'volume' && p.variable === 'dbz')) {
        next = [
          ...next,
          {
            id: `plot_dbz_vol_${Date.now()}`,
            type: 'volume',
            variable: 'dbz',
            visible: true,
            status: 'ready',
            colorTableId: 'nexrad',
            invertColorTable: false,
            minVal: 12,
            maxVal: Number(dbzMax.toFixed(1)),
            opacity: 1.0,
            densityMultiplier: 1.25,
            contourLevels: [40, 55],
            wireframe: false,
            vectorDensity: 0.65,
            vectorScale: 1.0,
            operators: [],
          },
        ];
      }

      if (
        (mode === 'clouds_zvort' || mode === 'zvort_core') &&
        !next.some((p) => p.type === 'contour' && p.variable === 'zvort')
      ) {
        next = [
          ...next,
          {
            id: `plot_zvort_contour_${Date.now()}`,
            type: 'contour',
            variable: 'zvort',
            visible: true,
            status: 'ready',
            colorTableId: 'vorticity_orf',
            invertColorTable: false,
            minVal: 0.004,
            maxVal: 0.045,
            opacity: 0.94,
            densityMultiplier: 1.2,
            contourLevels: [0.014, 0.028],
            wireframe: false,
            vectorDensity: 0.65,
            vectorScale: 1.0,
            operators: [],
          },
        ];
      }

      if (mode === 'zvort_core' && !next.some((p) => p.type === 'volume' && p.variable === 'zvort')) {
        next = [
          ...next,
          {
            id: `plot_zvort_vol_${Date.now()}`,
            type: 'volume',
            variable: 'zvort',
            visible: true,
            status: 'ready',
            colorTableId: 'vorticity_orf',
            invertColorTable: false,
            minVal: 0.005,
            maxVal: 0.045,
            opacity: 0.95,
            densityMultiplier: 1.35,
            contourLevels: [0.015],
            wireframe: false,
            vectorDensity: 0.65,
            vectorScale: 1.0,
            operators: [],
          },
        ];
      }

      if (mode === 'wind_3d' && !next.some((p) => p.type === 'vector')) {
        next = [
          ...next,
          {
            id: `plot_wind_vec_${Date.now()}`,
            type: 'vector',
            variable: 'windmag',
            visible: true,
            status: 'ready',
            colorTableId: 'hot',
            invertColorTable: false,
            minVal: 0,
            maxVal: 45,
            opacity: 1.0,
            densityMultiplier: 1.0,
            contourLevels: [15],
            wireframe: false,
            vectorDensity: 0.72,
            vectorScale: 1.15,
            operators: [],
          },
        ];
      }

      return next;
    });
  };

  const currentTs = dataset
    ? dataset.timesteps[Math.min(dataset.timesteps.length - 1, timestepIndex)]
    : null;
  const visibleLegendPlots = plots.filter((p) => p.visible && p.type !== 'mesh');
  const meshVisible = plots.some((p) => p.type === 'mesh' && p.visible);

  const MARKER_COLORS = ['#f59e0b', '#ef4444', '#10b981', '#06b6d4', '#a855f7', '#ec4899'];

  const handleAddAnnotationFromSample = (sample: CM1NormSample) => {
    const num = markerSeqRef.current++;
    const color = MARKER_COLORS[(num - 1) % MARKER_COLORS.length];
    const marker: VolumeAnnotationMarker = {
      id: `marker_${Date.now()}_${num}`,
      label: `M${num}`,
      color,
      uNorm: sample.uNorm,
      vNorm: sample.vNorm,
      wNorm: sample.wNorm,
      xKm: sample.xKm,
      yKm: sample.yKm,
      zKm: sample.zKm,
      i: sample.i,
      j: sample.j,
      k: sample.k,
      expanded: false,
      createdAt: Date.now(),
    };
    setAnnotations((prev) => [...prev, marker]);
    setSelectedAnnotationId(marker.id);
    setShowAnnotations(true);
  };

  const handlePinPickAsMarker = (pk: PickRecord) => {
    if (!dataset) return;
    const u = pk.uNorm ?? pk.i / Math.max(1, dataset.grid.nx - 1);
    const v = pk.vNorm ?? pk.j / Math.max(1, dataset.grid.ny - 1);
    const w = pk.wNorm ?? pk.k / Math.max(1, dataset.grid.nz - 1);
    const s = sampleCM1AtNorm(dataset, timestepIndex, u, v, w);
    if (s) {
      handleAddAnnotationFromSample(s);
    }
  };

  const handleUpdateMarkerAltitude = (markerId: string, nextWNorm: number) => {
    if (!dataset) return;
    const marker = annotations.find((m) => m.id === markerId);
    if (!marker) return;
    const s = sampleCM1AtNorm(dataset, timestepIndex, marker.uNorm, marker.vNorm, nextWNorm);
    if (!s) return;
    setAnnotations((prev) =>
      prev.map((m) =>
        m.id === markerId
          ? {
              ...m,
              wNorm: s.wNorm,
              zKm: s.zKm,
              k: s.k,
            }
          : m
      )
    );
  };

  const activeAnnotationVariable: VisItVariable = useMemo(() => {
    const selectedVisible = plots.find((p) => p.id === selectedPlotId && p.visible && p.type !== 'mesh');
    if (selectedVisible) return selectedVisible.variable;
    const firstVisible = plots.find((p) => p.visible && p.type !== 'mesh');
    return firstVisible?.variable ?? 'dbz';
  }, [plots, selectedPlotId]);

  const formatVarValue = (variable: VisItVariable, val: number) => {
    if (variable === 'zvort') return val.toFixed(4);
    if (variable === 'helicity') return val.toFixed(3);
    if (variable === 'qcqi') return val.toFixed(2);
    return val.toFixed(1);
  };

  const projectedMap = useMemo(() => {
    const map = new Map<string, ProjectedAnnotation>();
    for (const p of projectedAnnotations) {
      map.set(p.id, p);
    }
    return map;
  }, [projectedAnnotations]);

  return (
    <div className="h-full flex flex-col bg-[#D8DCE3] text-[#111827] overflow-hidden select-none">
      {/* Classic LLNL VisIt Steel-Gray Qt Menu Bar */}
      <div className="h-9 px-2.5 border-b border-[#9CA3AF] bg-[#ECEEF2] flex items-center justify-between gap-3 shrink-0 z-30">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0">
            VisItor 3D
          </span>

          <nav className="hidden md:flex items-center gap-0.5 text-xs text-[#1F2937]">
            {/* File Menu */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setOpenMenu(openMenu === 'file' ? null : 'file')}
                className="px-2 py-1 rounded-sm hover:bg-[#D1D5DB] whitespace-nowrap"
              >
                File
              </button>
              {openMenu === 'file' && (
                <div className="absolute left-0 top-full mt-0.5 w-56 bg-white border border-[#6B7280] rounded-sm shadow-xl py-1 z-50 text-[#111827]">
                  {pendingSimFileCount > 0 && onLoadSimOutputs && (
                    <button
                      onClick={() => {
                        onLoadSimOutputs();
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white font-semibold text-[#15803D]"
                    >
                      Load StormShell .nc ({pendingSimFileCount} files)
                    </button>
                  )}
                  <button
                    onClick={() => {
                      onOpenFilePicker();
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Open CM1 .nc File...
                  </button>
                  <button
                    onClick={() => {
                      onOpenExplorer();
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Browse run\cm1out\ Folder...
                  </button>
                  {dataset && (
                    <>
                      {onCloseDatabase && (
                        <button
                          onClick={() => {
                            onCloseDatabase();
                            setOpenMenu(null);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                        >
                          Close Active Database
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setShareOpen(true);
                          setOpenMenu(null);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                      >
                        Export NetCDF-3 / Share URL...
                      </button>
                      <button
                        onClick={() => {
                          const url = viewportRef.current?.captureScreenshot();
                          if (url) {
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `visitor3d_cm1_${Date.now()}.png`;
                            a.click();
                          }
                          setOpenMenu(null);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                      >
                        Save Window (PNG)
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Controls Menu */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setOpenMenu(openMenu === 'controls' ? null : 'controls')}
                className="px-2 py-1 rounded-sm hover:bg-[#D1D5DB] whitespace-nowrap"
              >
                Controls
              </button>
              {openMenu === 'controls' && (
                <div className="absolute left-0 top-full mt-0.5 w-56 bg-white border border-[#6B7280] rounded-sm shadow-xl py-1 z-50 text-[#111827]">
                  <button
                    onClick={() => {
                      setPanelOpen(true);
                      setPanelTab('view');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Annotation &amp; View...
                  </button>
                  <button
                    onClick={() => {
                      setPanelOpen(true);
                      setPanelTab('expr');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Expressions...
                  </button>
                  <button
                    onClick={() => {
                      setPanelOpen(true);
                      setPanelTab('query');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Query &amp; Peak Finder...
                  </button>
                  <button
                    onClick={() => {
                      setColorEditorOpen(true);
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white font-semibold text-[#1D4ED8]"
                  >
                    Color Tables...
                  </button>
                  <div className="my-1 border-t border-[#E5E7EB]" />
                  <button
                    onClick={() => {
                      setTool('navigate');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Navigate Mode
                  </button>
                  <button
                    onClick={() => {
                      setTool('pick');
                      setPickLogOpen(true);
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Pick (Query Zone/Node)
                  </button>
                  <button
                    onClick={() => {
                      setTool('lineout');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Lineout (1D Profile)
                  </button>
                  <button
                    onClick={() => {
                      setTool('annotate');
                      setShowAnnotations(true);
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Annotate (3D Marker)
                  </button>
                </div>
              )}
            </div>

            {/* Plot Menu */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setOpenMenu(openMenu === 'plot' ? null : 'plot')}
                className="px-2 py-1 rounded-sm hover:bg-[#D1D5DB] whitespace-nowrap"
              >
                Plot
              </button>
              {openMenu === 'plot' && (
                <div className="absolute left-0 top-full mt-0.5 w-60 bg-white border border-[#6B7280] rounded-sm shadow-xl py-1 z-50 text-[#111827]">
                  <button
                    onClick={() => {
                      handleAddPlot('contour', 'qcqi');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Contour → qc + qi (Clouds)
                  </button>
                  <button
                    onClick={() => {
                      handleAddPlot('contour', 'zvort');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white font-medium"
                  >
                    Contour → zvort (Vorticity)
                  </button>
                  <button
                    onClick={() => {
                      handleAddPlot('pseudocolor', 'vinterp');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Pseudocolor Slice → vinterp
                  </button>
                  <button
                    onClick={() => {
                      handleAddPlot('pseudocolor', 'dbz');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Pseudocolor Slice → dBZ
                  </button>
                  <button
                    onClick={() => {
                      handleAddPlot('pseudocolor', 'zvort');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Pseudocolor Slice → zvort
                  </button>
                  <button
                    onClick={() => {
                      handleAddPlot('pseudocolor', 'helicity');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Pseudocolor Slice → w*zvort
                  </button>
                  <button
                    onClick={() => {
                      handleAddPlot('volume', 'qcqi');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Volume → qc + qi
                  </button>
                  <button
                    onClick={() => {
                      handleAddPlot('volume', 'dbz');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Volume → dBZ
                  </button>
                  <button
                    onClick={() => {
                      handleAddPlot('volume', 'zvort');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Volume → zvort (Vorticity)
                  </button>
                </div>
              )}
            </div>

            {/* Operators Menu */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setOpenMenu(openMenu === 'operator' ? null : 'operator')}
                className="px-2 py-1 rounded-sm hover:bg-[#D1D5DB] whitespace-nowrap"
              >
                Operators
              </button>
              {openMenu === 'operator' && (
                <div className="absolute left-0 top-full mt-0.5 w-52 bg-white border border-[#6B7280] rounded-sm shadow-xl py-1 z-50 text-[#111827]">
                  {(
                    [
                      ['slice', 'Slice / ThreeSlice'],
                      ['isovolume', 'Isovolume'],
                      ['threshold', 'Threshold'],
                      ['clip', 'Clip Box'],
                      ['elevation', 'Elevation Crop'],
                      ['transform', 'Transform (Z Scale)'],
                      ['smooth', 'Smooth Contours'],
                    ] as [VisItOperatorType, string][]
                  ).map(([opType, label]) => (
                    <button
                      key={opType}
                      disabled={!selectedPlotId}
                      onClick={() => {
                        if (selectedPlotId) {
                          handleAddOperator(selectedPlotId, opType);
                          setPanelOpen(true);
                          setPanelTab('ops');
                        }
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white disabled:opacity-40"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Window Menu */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setOpenMenu(openMenu === 'window' ? null : 'window')}
                className="px-2 py-1 rounded-sm hover:bg-[#D1D5DB] whitespace-nowrap"
              >
                Window
              </button>
              {openMenu === 'window' && (
                <div className="absolute left-0 top-full mt-0.5 w-56 bg-white border border-[#6B7280] rounded-sm shadow-xl py-1 z-50 text-[#111827]">
                  <button
                    disabled={!dataset}
                    onClick={() => {
                      viewportRef.current?.resetView();
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white disabled:opacity-40"
                  >
                    Reset View (Iso)
                  </button>
                  <button
                    onClick={() => {
                      setViewOptions((v) => ({ ...v, spinMode: !v.spinMode }));
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    {viewOptions.spinMode ? 'Stop Spin Mode' : 'Start Spin Mode'}
                  </button>
                  <button
                    onClick={() => {
                      setViewOptions((v) => ({ ...v, orthographic: !v.orthographic }));
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Projection: {viewOptions.orthographic ? 'Switch to Perspective' : 'Switch to Orthographic'}
                  </button>
                  <button
                    onClick={() => {
                      setBackdropMode((m) => (m === 'sky' ? 'dark' : 'sky'));
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#1D4ED8] hover:text-white"
                  >
                    Invert Background ({backdropMode === 'sky' ? 'Dark' : 'VisIt Sky'})
                  </button>
                  <div className="my-1 border-t border-[#E5E7EB]" />
                  <button
                    onClick={() => {
                      handleClearAllPlots();
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-rose-600 hover:text-white"
                  >
                    Clear All Plots
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={() => setHelpOpen(true)}
              className="px-2 py-1 rounded-sm hover:bg-[#D1D5DB] whitespace-nowrap"
            >
              Help
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {dataset && availableDatasets.length > 0 && (
            <select
              value={dataset.id}
              onChange={(e) => {
                const picked = availableDatasets.find((d) => d.id === e.target.value);
                if (picked) onSelectDataset(picked);
              }}
              aria-label="Active CM1 Database"
              className="hidden lg:block max-w-[175px] bg-white border border-[#9CA3AF] rounded-sm px-2 py-1 text-[11px] font-mono text-[#111827] truncate"
            >
              {availableDatasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => setColorEditorOpen(true)}
            className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs text-[#111827] whitespace-nowrap"
          >
            <Palette className="w-3.5 h-3.5 text-[#1D4ED8]" />
            <span>Palettes</span>
          </button>
          <button
            onClick={onOpenShell}
            className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs text-[#111827] whitespace-nowrap"
          >
            <Terminal className="w-3.5 h-3.5 text-[#15803D]" />
            <span>StormShell</span>
          </button>
          <button
            onClick={onOpenFilePicker}
            className="px-2.5 py-1 text-xs font-semibold rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] text-white flex items-center gap-1.5 whitespace-nowrap shadow-2xs"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Open .nc</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 flex overflow-hidden relative min-h-0">
        {!isMobile && panelOpen && (
          <aside className="w-[326px] border-r border-[#9CA3AF] shrink-0 h-full overflow-hidden">
            {dataset ? (
              <VisItMainPanel
                dataset={dataset}
                timestepIndex={timestepIndex}
                onTimestepChange={onTimestepChange}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                playSpeed={playSpeed}
                onChangePlaySpeed={setPlaySpeed}
                plots={plots}
                selectedPlotId={selectedPlotId}
                onSelectPlot={onSelectPlotId}
                onAddPlot={handleAddPlot}
                onUpdatePlot={handleUpdatePlot}
                onDeletePlot={handleDeletePlot}
                onClearAllPlots={handleClearAllPlots}
                onDrawPlots={handleDrawPlots}
                onAddOperator={handleAddOperator}
                onUpdateOperator={handleUpdateOperator}
                onMoveOperator={handleMoveOperator}
                onRemoveOperator={handleRemoveOperator}
                colorTables={colorTables}
                onOpenColorTableEditor={(tid) => {
                  if (tid) setActiveColorTableId(tid);
                  setColorEditorOpen(true);
                }}
                onOpenFilePicker={onOpenFilePicker}
                onReopenDatabase={onLoadSimOutputs}
                onCloseDatabase={onCloseDatabase}
                hasPendingReopen={pendingSimFileCount > 0}
                viewOptions={viewOptions}
                onChangeViewOptions={(patch) =>
                  setViewOptions((prev) => ({ ...prev, ...patch }))
                }
                onResetView={() => viewportRef.current?.resetView()}
                activeTab={panelTab}
                onChangeTab={setPanelTab}
                onQueryPeak={handleQueryPeak}
                onOpenPickLog={() => setPickLogOpen(true)}
                onOpenLineoutModal={() => setLineoutOpen(true)}
              />
            ) : (
              <div className="h-full flex flex-col bg-[#D8DCE3] text-[#111827] select-none">
                <div className="p-2.5 border-b border-[#A8B0BC] space-y-1.5 bg-[#ECEEF2]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#374151] uppercase tracking-wide">
                      Active source
                    </span>
                    <button
                      onClick={onOpenFilePicker}
                      className="px-2 py-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-[11px] font-medium text-[#111827] flex items-center gap-1"
                    >
                      <FolderOpen className="w-3 h-3 text-[#1D4ED8]" />
                      Open
                    </button>
                  </div>
                  <div className="px-2 py-1.5 rounded-sm bg-white border border-[#9CA3AF] text-xs font-mono text-[#6B7280] shadow-inner">
                    (No database open)
                  </div>
                </div>

                <div className="p-4 text-xs text-[#374151] space-y-3">
                  <div className="font-bold text-[#111827]">Plot Pipeline Empty</div>
                  <p className="leading-relaxed">
                    {pendingSimFileCount > 0 ? (
                      <>
                        StormShell has generated{' '}
                        <strong className="text-[#111827]">{pendingSimFileCount}</strong> NetCDF (
                        <code className="px-1 bg-white rounded-xs border border-[#CBD5E1]">.nc</code>) files in{' '}
                        <code className="px-1 bg-white rounded-xs border border-[#CBD5E1]">run\cm1out\</code>. Load them below to start visualizing.
                      </>
                    ) : (
                      <>
                        Open a NetCDF (<code className="px-1 bg-white rounded-xs border border-[#CBD5E1]">.nc</code>) file from{' '}
                        <code className="px-1 bg-white rounded-xs border border-[#CBD5E1]">run\cm1out\</code> or run{' '}
                        <code className="px-1 bg-white rounded-xs border border-[#CBD5E1]">.\cm1.exe</code> inside StormShell to render 3D clouds, reflectivity, vorticity, and wind slices.
                      </>
                    )}
                  </p>
                  <div className="space-y-1.5 pt-1">
                    {pendingSimFileCount > 0 && onLoadSimOutputs && (
                      <button
                        onClick={onLoadSimOutputs}
                        className="w-full py-2 px-3 rounded-sm bg-[#15803D] hover:bg-[#166534] text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Load {pendingSimFileCount} .nc Files</span>
                      </button>
                    )}
                    <button
                      onClick={onOpenExplorer}
                      className="w-full py-2 px-3 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs font-semibold text-[#111827] flex items-center justify-center gap-1.5"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                      <span>Browse cm1out\ Folder</span>
                    </button>
                    <button
                      onClick={onOpenShell}
                      className="w-full py-2 px-3 rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      <span>Open StormShell</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}

        <section className="flex-1 flex flex-col relative overflow-hidden min-w-0">
          {/* Classic VisIt Viewport Toolbar */}
          <div className="h-9 px-2 border-b border-[#9CA3AF] bg-[#E4E7ED] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto">
              <button
                onClick={() => setPanelOpen((v) => !v)}
                className="p-1 rounded-sm hover:bg-[#D1D5DB] text-[#111827] shrink-0"
                title={panelOpen ? 'Hide Controls' : 'Show Controls'}
              >
                {panelOpen ? (
                  <PanelLeftClose className="w-4 h-4" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4" />
                )}
              </button>

              <div className="h-4 w-px bg-[#A8B0BC] mx-0.5 shrink-0" />

              {(
                [
                  ['navigate', 'Navigate', MousePointer],
                  ['pick', 'Pick', Crosshair],
                  ['lineout', 'Lineout', Ruler],
                  ['annotate', 'Annotate', MapPin],
                ] as const
              ).map(([mode, lbl, Icon]) => (
                <button
                  key={mode}
                  disabled={!dataset}
                  onClick={() => {
                    setTool(mode);
                    if (mode === 'pick') setPickLogOpen(true);
                    if (mode === 'annotate') setShowAnnotations(true);
                  }}
                  className={`px-2 py-1 rounded-sm text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-40 ${
                    tool === mode
                      ? 'bg-[#1D4ED8] text-white font-semibold shadow-2xs'
                      : 'text-[#1F2937] hover:bg-[#D1D5DB]'
                  }`}
                  title={
                    mode === 'annotate'
                      ? 'Click anywhere in the 3D volume to place floating coordinate & value markers'
                      : undefined
                  }
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{lbl}</span>
                </button>
              ))}

              {dataset && annotations.length > 0 && (
                <div className="flex items-center gap-0.5 ml-0.5 shrink-0">
                  <button
                    onClick={() => setShowAnnotations((v) => !v)}
                    className={`px-1.5 py-1 rounded-sm border text-[11px] flex items-center gap-1 whitespace-nowrap ${
                      showAnnotations
                        ? 'bg-[#FEF3C7] border-[#D97706] text-[#92400E] font-medium'
                        : 'bg-white border-[#9CA3AF] text-[#374151] hover:bg-[#F3F4F6]'
                    }`}
                    title={showAnnotations ? 'Hide floating 3D markers' : 'Show floating 3D markers'}
                  >
                    {showAnnotations ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>{annotations.length}</span>
                  </button>
                  <button
                    onClick={() => {
                      setAnnotations([]);
                      setProjectedAnnotations([]);
                      setSelectedAnnotationId(null);
                    }}
                    className="p-1 rounded-sm border border-[#9CA3AF] bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 text-[#374151]"
                    title="Clear all 3D annotation markers"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}

              <div className="h-4 w-px bg-[#A8B0BC] mx-0.5 shrink-0 hidden sm:block" />

              <div className="hidden sm:flex items-center gap-0.5">
                {(
                  [
                    ['iso', 'Iso'],
                    ['top', '+Z Top'],
                    ['xz', '+Y Front'],
                    ['yz', '+X Side'],
                    ['hook', 'Hook Zoom'],
                  ] as [CameraPreset, string][]
                ).map(([preset, lbl]) => (
                  <button
                    key={preset}
                    disabled={!dataset}
                    onClick={() => viewportRef.current?.setCameraPreset(preset)}
                    className="px-1.5 py-1 rounded-sm text-[11px] text-[#1F2937] hover:bg-[#D1D5DB] disabled:opacity-40 whitespace-nowrap"
                  >
                    {lbl}
                  </button>
                ))}
                <button
                  disabled={!dataset}
                  onClick={() => viewportRef.current?.resetView()}
                  className="p-1 rounded-sm text-[#1F2937] hover:bg-[#D1D5DB] disabled:opacity-40"
                  title="Reset View"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="h-4 w-px bg-[#A8B0BC] mx-0.5 shrink-0 hidden md:block" />

              <div className="hidden md:flex items-center gap-1">
                {(
                  [
                    ['clouds_slice', 'Clouds+Slice'],
                    ['clouds_zvort', 'Clouds+ZVort'],
                    ['zvort_core', 'ZVort Core'],
                    ['radar_dbz', 'Radar dBZ'],
                    ['wind_3d', '3D Wind'],
                  ] as const
                ).map(([mode, lbl]) => (
                  <button
                    key={mode}
                    disabled={!dataset}
                    onClick={() => applyViewPreset(mode)}
                    className="px-2 py-0.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#1D4ED8] hover:text-white hover:border-[#1E40AF] text-[11px] text-[#111827] disabled:opacity-40 whitespace-nowrap font-medium"
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                disabled={!dataset}
                onClick={toggleMeshCage}
                className={`px-2 py-0.5 rounded-sm border text-[11px] flex items-center gap-1 whitespace-nowrap disabled:opacity-40 ${
                  meshVisible
                    ? 'bg-[#1D4ED8] text-white border-[#1E40AF]'
                    : 'bg-white text-[#111827] border-[#9CA3AF] hover:bg-[#F3F4F6]'
                }`}
                title="Toggle 3D Domain Grid Cage"
              >
                <Box className="w-3 h-3" />
                <span className="hidden xl:inline">Grid</span>
              </button>

              <button
                onClick={() => setViewOptions((v) => ({ ...v, spinMode: !v.spinMode }))}
                className={`px-2 py-0.5 rounded-sm border text-[11px] whitespace-nowrap ${
                  viewOptions.spinMode
                    ? 'bg-[#15803D] text-white border-[#166534]'
                    : 'bg-white text-[#111827] border-[#9CA3AF] hover:bg-[#F3F4F6]'
                }`}
                title="Toggle VisIt Camera Spin Mode"
              >
                Spin
              </button>

              <button
                onClick={() => setBackdropMode((m) => (m === 'sky' ? 'dark' : 'sky'))}
                className="px-2 py-0.5 rounded-sm border border-[#9CA3AF] bg-white hover:bg-[#F3F4F6] text-[11px] text-[#111827] whitespace-nowrap"
              >
                {backdropMode === 'sky' ? 'VisIt Sky' : 'Dark Lab'}
              </button>

              <select
                value={qualityMode}
                onChange={(e) =>
                  setQualityMode(e.target.value as 'auto' | 'high' | 'mobile')
                }
                aria-label="Raymarch step quality"
                className="bg-white border border-[#9CA3AF] rounded-sm px-1.5 py-0.5 text-[11px] text-[#111827]"
              >
                <option value="auto">Auto Steps</option>
                <option value="high">High Steps</option>
                <option value="mobile">Mobile Eco</option>
              </select>

              <button
                disabled={!dataset}
                onClick={() => {
                  const url = viewportRef.current?.captureScreenshot();
                  if (url) {
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `visitor3d_cm1_${Date.now()}.png`;
                    a.click();
                  }
                }}
                className="p-1 rounded-sm hover:bg-[#D1D5DB] disabled:opacity-40 text-[#111827]"
                title="Save PNG"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 3D Canvas or Empty State */}
          {dataset ? (
            <div className="flex-1 relative overflow-hidden">
              <VolumeViewport
                ref={viewportRef}
                dataset={dataset}
                timestepIndex={timestepIndex}
                plots={plots}
                colorTables={colorTables}
                tool={tool}
                picks={picks}
                lineout={lineout}
                annotations={annotations}
                showAnnotations={showAnnotations}
                selectedAnnotationId={selectedAnnotationId}
                qualityMode={qualityMode}
                backdropMode={backdropMode}
                viewOptions={viewOptions}
                isMobile={isMobile}
                onProbeChange={setProbe}
                onTriadChange={setTriadAxes}
                onPick={(pk) => {
                  setPicks((prev) => [pk, ...prev].slice(0, 20));
                  setPickLogOpen(true);
                }}
                onLineout={(seg) => {
                  setLineout(seg);
                  setLineoutOpen(true);
                }}
                onAddAnnotation={handleAddAnnotationFromSample}
                onSelectAnnotation={(id) => setSelectedAnnotationId(id)}
                onProjectedAnnotations={setProjectedAnnotations}
              />

              {/* Floating 3D Volume Annotation Marker Callouts */}
              {showAnnotations && annotations.length > 0 && (
                <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
                  {annotations.map((marker) => {
                    const proj = projectedMap.get(marker.id);
                    if (!proj || !proj.visible) return null;
                    const liveSample = sampleCM1AtNorm(
                      dataset,
                      timestepIndex,
                      marker.uNorm,
                      marker.vNorm,
                      marker.wNorm
                    );
                    if (!liveSample) return null;

                    const isSelected = marker.id === selectedAnnotationId;
                    const isExpanded = Boolean(marker.expanded);
                    const isEditing = editingAnnotationId === marker.id;
                    const activeMeta = VARIABLE_META[activeAnnotationVariable];
                    const activeVal = getSampleVariableValue(liveSample, activeAnnotationVariable);

                    return (
                      <div
                        key={marker.id}
                        style={{
                          left: `${proj.screenX}px`,
                          top: `${proj.screenY}px`,
                          transform: 'translate(-50%, calc(-100% - 12px))',
                        }}
                        className={`pointer-events-auto absolute flex flex-col items-center ${
                          isSelected ? 'z-30' : 'z-20'
                        }`}
                      >
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAnnotationId(marker.id);
                          }}
                          className={`rounded-sm border shadow-lg text-[10px] font-mono tabular-nums transition-colors ${
                            isExpanded ? 'w-[228px]' : 'min-w-[172px] max-w-[208px]'
                          } ${
                            backdropMode === 'dark'
                              ? 'bg-[#0B111E]/95 text-slate-100 border-slate-600'
                              : 'bg-[#ECEEF2]/95 text-[#111827] border-[#475569]'
                          } ${isSelected ? 'ring-2 ring-[#F59E0B]' : ''}`}
                        >
                          {/* Header Bar */}
                          <div
                            className={`px-2 py-1 flex items-center justify-between gap-1.5 border-b ${
                              backdropMode === 'dark'
                                ? 'bg-[#151E32] border-slate-700'
                                : 'bg-[#D8DCE3] border-[#9CA3AF]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/25"
                                style={{ backgroundColor: marker.color }}
                              />
                              {isEditing ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingLabelDraft}
                                  onChange={(e) => setEditingLabelDraft(e.target.value)}
                                  onClick={(e) => e.stopPropagation()}
                                  onBlur={() => {
                                    const clean = editingLabelDraft.trim();
                                    if (clean) {
                                      setAnnotations((prev) =>
                                        prev.map((m) =>
                                          m.id === marker.id ? { ...m, label: clean } : m
                                        )
                                      );
                                    }
                                    setEditingAnnotationId(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      (e.target as HTMLInputElement).blur();
                                    } else if (e.key === 'Escape') {
                                      setEditingAnnotationId(null);
                                    }
                                  }}
                                  className="w-full px-1 py-0 text-[10px] font-sans font-bold bg-white text-[#111827] border border-[#1D4ED8] rounded-xs outline-none"
                                />
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedAnnotationId(marker.id);
                                    setEditingAnnotationId(marker.id);
                                    setEditingLabelDraft(marker.label);
                                  }}
                                  className="font-sans font-bold truncate hover:underline text-left flex items-center gap-1"
                                  title="Click to rename marker"
                                >
                                  <span className="truncate">{marker.label}</span>
                                  <Pencil className="w-2.5 h-2.5 opacity-60 shrink-0" />
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAnnotations((prev) =>
                                    prev.map((m) =>
                                      m.id === marker.id ? { ...m, expanded: !m.expanded } : m
                                    )
                                  );
                                  setSelectedAnnotationId(marker.id);
                                }}
                                className="p-0.5 rounded-xs hover:bg-black/15"
                                title={isExpanded ? 'Compact view' : 'Expand all variables & Z control'}
                              >
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAnnotations((prev) => prev.filter((m) => m.id !== marker.id));
                                  if (selectedAnnotationId === marker.id) {
                                    setSelectedAnnotationId(null);
                                  }
                                }}
                                className="p-0.5 rounded-xs hover:bg-rose-600 hover:text-white"
                                title="Remove marker"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Coordinates & Live Variable Values */}
                          <div className="px-2 py-1.5 space-y-1">
                            <div
                              className={`text-[9.5px] font-semibold ${
                                backdropMode === 'dark' ? 'text-sky-300' : 'text-[#1D4ED8]'
                              }`}
                            >
                              X {liveSample.xKm.toFixed(1)} · Y {liveSample.yKm.toFixed(1)} · Z{' '}
                              {liveSample.zKm.toFixed(1)} km
                            </div>

                            <div
                              className={`px-1.5 py-0.5 rounded-xs flex items-center justify-between gap-2 border ${
                                backdropMode === 'dark'
                                  ? 'bg-[#162238] border-slate-700 text-amber-300'
                                  : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                              }`}
                            >
                              <span className="truncate font-semibold">{activeMeta.label}</span>
                              <span className="font-bold whitespace-nowrap">
                                {formatVarValue(activeAnnotationVariable, activeVal)}{' '}
                                <span className="opacity-75 font-normal">{activeMeta.units}</span>
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9.5px]">
                              <div className="flex justify-between">
                                <span className="opacity-70">dBZ</span>
                                <span>{liveSample.dbz.toFixed(1)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="opacity-70">qc+qi</span>
                                <span>{liveSample.qcqi.toFixed(2)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="opacity-70">w</span>
                                <span>{liveSample.winterp.toFixed(1)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="opacity-70">zvort</span>
                                <span>{liveSample.zvort.toFixed(4)}</span>
                              </div>
                            </div>

                            {isExpanded && (
                              <div
                                className={`pt-1 mt-1 border-t space-y-1.5 ${
                                  backdropMode === 'dark' ? 'border-slate-700' : 'border-[#CBD5E1]'
                                }`}
                              >
                                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9.5px]">
                                  <div className="flex justify-between">
                                    <span className="opacity-70">u</span>
                                    <span>{liveSample.uinterp.toFixed(1)} m/s</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="opacity-70">v</span>
                                    <span>{liveSample.vinterp.toFixed(1)} m/s</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="opacity-70">|V|</span>
                                    <span>{liveSample.windSpeed.toFixed(1)} m/s</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="opacity-70">w*ζ</span>
                                    <span>{liveSample.helicity.toFixed(3)}</span>
                                  </div>
                                </div>

                                <div className="space-y-0.5">
                                  <div className="flex items-center justify-between text-[9px] opacity-80">
                                    <span>Adjust Z Altitude</span>
                                    <span>
                                      k={liveSample.k} ({liveSample.zKm.toFixed(1)} km)
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={0}
                                    max={1}
                                    step={0.01}
                                    value={marker.wNorm}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) =>
                                      handleUpdateMarkerAltitude(marker.id, Number(e.target.value))
                                    }
                                    className="w-full h-1.5 accent-[#1D4ED8] cursor-pointer"
                                  />
                                </div>

                                <div className="flex items-center justify-between gap-1 text-[9px]">
                                  <span className="opacity-70">
                                    Zone ({liveSample.i},{liveSample.j},{liveSample.k})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSnapSlicesToPick({
                                        id: marker.id,
                                        timestamp: '',
                                        xKm: liveSample.xKm,
                                        yKm: liveSample.yKm,
                                        zKm: liveSample.zKm,
                                        i: liveSample.i,
                                        j: liveSample.j,
                                        k: liveSample.k,
                                        qcqi: liveSample.qcqi,
                                        dbz: liveSample.dbz,
                                        uinterp: liveSample.uinterp,
                                        vinterp: liveSample.vinterp,
                                        winterp: liveSample.winterp,
                                        windSpeed: liveSample.windSpeed,
                                        zvort: liveSample.zvort,
                                        helicity: liveSample.helicity,
                                        uNorm: marker.uNorm,
                                        vNorm: marker.vNorm,
                                        wNorm: marker.wNorm,
                                      });
                                    }}
                                    className="px-1.5 py-0.5 rounded-xs bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-sans font-semibold flex items-center gap-1"
                                  >
                                    <Crosshair className="w-2.5 h-2.5" />
                                    Snap Slices
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Stem connecting card cleanly to 3D projected pin */}
                        <div
                          className="w-px h-3"
                          style={{ backgroundColor: marker.color }}
                        />
                        <div
                          className="w-2 h-2 rounded-full border border-white/80"
                          style={{ backgroundColor: marker.color }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Top-Left VisIt Database, Cycle, Time & Plot Legends */}
              <div
                className={`absolute top-2.5 left-3 z-10 flex flex-col gap-2 max-w-[230px] ${
                  backdropMode === 'sky' ? 'text-[#050914]' : 'text-slate-100'
                }`}
              >
                {(viewOptions.showDatabaseInfo || viewOptions.showTimeInfo) && (
                  <div className="pointer-events-none space-y-0.5 leading-tight">
                    {viewOptions.showDatabaseInfo && (
                      <div className="text-xs sm:text-sm font-semibold tracking-tight truncate">
                        DB: {dataset.name}
                      </div>
                    )}
                    {viewOptions.showTimeInfo && (
                      <div className="text-[11px] font-mono font-medium tabular-nums">
                        Cycle: {timestepIndex}&nbsp;&nbsp;Time:{' '}
                        {currentTs ? Math.round(currentTs.timeSec) : 0}
                      </div>
                    )}
                  </div>
                )}

                {viewOptions.showLegends && visibleLegendPlots.length > 0 && (
                  <div className="flex flex-col gap-2 items-start">
                    {visibleLegendPlots.slice(0, isMobile ? 2 : 3).map((lp) => {
                      const tbl =
                        colorTables.find((t) => t.id === lp.colorTableId) ??
                        colorTables[0];
                      const meta = VARIABLE_META[lp.variable];
                      const vGrad = colorTableToCssGradient(
                        tbl,
                        lp.invertColorTable
                      ).replace('90deg,', '0deg,');
                      const dec = lp.variable === 'zvort' ? 3 : Math.abs(lp.maxVal - lp.minVal) < 5 ? 2 : 1;
                      const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) =>
                        (lp.maxVal - (lp.maxVal - lp.minVal) * f).toFixed(dec)
                      );

                      return (
                        <button
                          key={lp.id}
                          onClick={() => {
                            onSelectPlotId(lp.id);
                            setActiveColorTableId(tbl.id);
                            setColorEditorOpen(true);
                          }}
                          className={`text-left rounded-xs px-1.5 py-1 transition-colors ${
                            backdropMode === 'sky'
                              ? 'hover:bg-white/25'
                              : 'bg-[#1F242D]/85 hover:bg-[#2A303C] border border-white/15 px-2'
                          }`}
                          title="Click to edit Color Table"
                        >
                          <div className="text-[10px] font-semibold leading-tight">
                            {lp.type.charAt(0).toUpperCase() + lp.type.slice(1)}
                          </div>
                          <div className="text-[10px] font-mono leading-tight">
                            Var: {meta.label}
                          </div>
                          <div className="text-[10px] font-mono leading-tight mb-1 opacity-85">
                            Units: {meta.units}
                          </div>

                          {lp.type === 'contour' ? (
                            <div className="space-y-0.5 text-[10px] font-mono tabular-nums">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="inline-block w-4 h-2.5 border border-slate-900/50"
                                  style={{
                                    backgroundColor:
                                      lp.variable === 'zvort' ? '#ef4444' : '#dbe2ec',
                                  }}
                                />
                                <span>{lp.contourLevels.join(', ')}</span>
                              </div>
                              <div className="opacity-85">Max: {lp.maxVal.toFixed(dec)}</div>
                              <div className="opacity-85">Min: {lp.minVal.toFixed(dec)}</div>
                            </div>
                          ) : (
                            <div className="flex items-stretch gap-1.5">
                              <div
                                className="w-4 h-20 border border-slate-900/40 shrink-0"
                                style={{ background: vGrad }}
                              />
                              <div className="flex flex-col justify-between text-[10px] font-mono tabular-nums leading-none py-0.5">
                                {ticks.map((tk, idx) => (
                                  <span key={idx}>{tk}</span>
                                ))}
                              </div>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Classic LLNL VisIt Bottom-Left 3D Axis Triad */}
              {viewOptions.showTriad && (
                <div className="pointer-events-none absolute bottom-3 left-3 z-10 w-16 h-16">
                  <svg viewBox="-34 -34 68 68" className="w-full h-full overflow-visible">
                    <circle cx="0" cy="0" r="2.5" fill={backdropMode === 'sky' ? '#0f172a' : '#e2e8f0'} />
                    {(
                      [
                        ['X', triadAxes.x, '#ef4444'],
                        ['Y', triadAxes.y, '#22c55e'],
                        ['Z', triadAxes.z, '#2563eb'],
                      ] as const
                    ).map(([axis, vec, color]) => {
                      const ex = vec[0] * 24;
                      const ey = vec[1] * 24;
                      const lx = vec[0] * 31;
                      const ly = vec[1] * 31;
                      return (
                        <g key={axis}>
                          <line x1="0" y1="0" x2={ex} y2={ey} stroke={color} strokeWidth="2.4" strokeLinecap="round" />
                          <text
                            x={lx}
                            y={ly}
                            fill={color}
                            fontSize="9"
                            fontWeight="700"
                            fontFamily="monospace"
                            textAnchor="middle"
                            dominantBaseline="central"
                          >
                            {axis}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}

              {/* Bottom-Center Domain Extents */}
              {viewOptions.showAxesTicks && (
                <div
                  className={`pointer-events-none hidden sm:block absolute bottom-2 left-1/2 -translate-x-1/2 z-10 px-2.5 py-0.5 rounded-xs text-[10px] font-mono tabular-nums ${
                    backdropMode === 'sky'
                      ? 'bg-white/75 text-[#0f172a] border border-slate-900/20'
                      : 'bg-[#111827]/80 text-slate-200 border border-white/15'
                  }`}
                >
                  X [{Math.round(dataset.grid.xh[0] ?? -90)}..{Math.round(dataset.grid.xh[dataset.grid.xh.length - 1] ?? 90)}] km · Y [{Math.round(dataset.grid.yh[0] ?? -90)}..{Math.round(dataset.grid.yh[dataset.grid.yh.length - 1] ?? 90)}] km · Z [0..{Math.round(dataset.grid.zh[dataset.grid.zh.length - 1] ?? 20)}] km
                </div>
              )}

              {probe && (
                <div className="pointer-events-none absolute top-2.5 right-3 z-10 px-2.5 py-1.5 rounded-sm bg-[#ECEEF2]/95 border border-[#6B7280] text-[10px] font-mono tabular-nums text-[#111827] space-y-0.5 shadow-md">
                  <div className="text-[#1D4ED8] font-bold">
                    ({probe.xKm.toFixed(1)}, {probe.yKm.toFixed(1)}, {probe.zKm.toFixed(1)}) km
                  </div>
                  <div>
                    qc+qi {probe.qcqi.toFixed(2)} g/kg · {probe.dbz.toFixed(1)} dBZ · v{' '}
                    {probe.vinterp.toFixed(1)} m/s
                  </div>
                  <div className="text-[#374151]">
                    zvort {probe.zvort.toFixed(4)} s^-1 · w*zvort {probe.helicity.toFixed(3)} m/s^2
                  </div>
                </div>
              )}

              {/* Mobile Controls Drawer */}
              {isMobile && panelOpen && (
                <div className="absolute inset-0 z-30 bg-[#D8DCE3] flex flex-col overflow-hidden">
                  <div className="px-3 py-2 border-b border-[#9CA3AF] bg-[#ECEEF2] flex items-center justify-between shrink-0">
                    <span className="text-xs font-bold text-[#111827]">
                      Plots &amp; Operators
                    </span>
                    <button
                      onClick={() => setPanelOpen(false)}
                      className="min-h-[36px] px-3 py-1 rounded-sm bg-[#1D4ED8] text-white text-xs font-semibold"
                    >
                      Done
                    </button>
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <VisItMainPanel
                      dataset={dataset}
                      timestepIndex={timestepIndex}
                      onTimestepChange={onTimestepChange}
                      isPlaying={isPlaying}
                      onTogglePlay={() => setIsPlaying((p) => !p)}
                      playSpeed={playSpeed}
                      onChangePlaySpeed={setPlaySpeed}
                      plots={plots}
                      selectedPlotId={selectedPlotId}
                      onSelectPlot={onSelectPlotId}
                      onAddPlot={handleAddPlot}
                      onUpdatePlot={handleUpdatePlot}
                      onDeletePlot={handleDeletePlot}
                      onClearAllPlots={handleClearAllPlots}
                      onDrawPlots={handleDrawPlots}
                      onAddOperator={handleAddOperator}
                      onUpdateOperator={handleUpdateOperator}
                      onMoveOperator={handleMoveOperator}
                      onRemoveOperator={handleRemoveOperator}
                      colorTables={colorTables}
                      onOpenColorTableEditor={(tid) => {
                        if (tid) setActiveColorTableId(tid);
                        setColorEditorOpen(true);
                      }}
                      onOpenFilePicker={onOpenFilePicker}
                      onReopenDatabase={onLoadSimOutputs}
                      onCloseDatabase={onCloseDatabase}
                      hasPendingReopen={pendingSimFileCount > 0}
                      viewOptions={viewOptions}
                      onChangeViewOptions={(patch) =>
                        setViewOptions((prev) => ({ ...prev, ...patch }))
                      }
                      onResetView={() => viewportRef.current?.resetView()}
                      activeTab={panelTab}
                      onChangeTab={setPanelTab}
                      onQueryPeak={handleQueryPeak}
                      onOpenPickLog={() => setPickLogOpen(true)}
                      onOpenLineoutModal={() => setLineoutOpen(true)}
                    />
                  </div>
                </div>
              )}

              {isMobile && !panelOpen && (
                <button
                  onClick={() => setPanelOpen(true)}
                  className="absolute bottom-3 right-3 z-20 min-h-[42px] px-3.5 py-2 rounded-md bg-[#ECEEF2] border border-[#6B7280] text-xs font-semibold text-[#111827] flex items-center gap-1.5 shadow-xl"
                >
                  <Layers className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Plots &amp; Operators</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex-1 bg-[#B8C4D4] flex items-center justify-center p-6">
              <div className="max-w-md w-full rounded-sm bg-[#ECEEF2] border border-[#9CA3AF] p-6 text-center space-y-4 shadow-lg">
                <div className="space-y-1.5">
                  <h2 className="text-sm font-bold text-[#111827]">
                    VisItor 3D — Ready (No Database Open)
                  </h2>
                  <p className="text-xs text-[#374151] leading-relaxed">
                    {pendingSimFileCount > 0 ? (
                      <>
                        <strong className="text-[#111827]">{pendingSimFileCount} NetCDF (.nc)</strong>{' '}
                        output files are ready in{' '}
                        <code className="px-1 bg-white rounded-xs border border-[#CBD5E1]">run\cm1out\</code>. Click{' '}
                        <strong className="text-[#15803D]">Load .nc Outputs</strong> or browse{' '}
                        <code className="px-1 bg-white rounded-xs border border-[#CBD5E1]">cm1out\</code> to start visualizing.
                      </>
                    ) : (
                      <>
                        No database is loaded yet. Run{' '}
                        <code className="px-1 bg-white rounded-xs border border-[#CBD5E1]">.\cm1.exe</code> inside StormShell, then load your generated{' '}
                        <code className="px-1 bg-white rounded-xs border border-[#CBD5E1]">.nc</code> files here or via File Explorer.
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {pendingSimFileCount > 0 && onLoadSimOutputs && (
                    <button
                      onClick={onLoadSimOutputs}
                      className="min-h-[38px] px-3.5 py-2 rounded-sm bg-[#15803D] hover:bg-[#166534] text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Load .nc Outputs ({pendingSimFileCount})</span>
                    </button>
                  )}
                  <button
                    onClick={onOpenFilePicker}
                    className="min-h-[38px] px-3.5 py-2 rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs font-semibold text-white flex items-center gap-1.5"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Open .nc File</span>
                  </button>
                  <button
                    onClick={onOpenExplorer}
                    className="min-h-[38px] px-3.5 py-2 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs font-semibold text-[#111827]"
                  >
                    Browse cm1out\
                  </button>
                  <button
                    onClick={onOpenShell}
                    className="min-h-[38px] px-3.5 py-2 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs font-semibold text-[#111827] flex items-center gap-1.5"
                  >
                    <Terminal className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>Open StormShell</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Classic LLNL VisIt Bottom Status Bar */}
          <div className="h-6 px-2.5 border-t border-[#9CA3AF] bg-[#ECEEF2] flex items-center justify-between text-[10px] font-mono tabular-nums text-[#374151] shrink-0">
            <div className="flex items-center gap-3 truncate">
              <span>{viewOptions.orthographic ? 'Orthographic' : 'Perspective'}</span>
              <span>·</span>
              <span>Mode: {tool === 'pick' ? 'Zone Pick' : tool === 'lineout' ? 'Lineout 1D' : tool === 'annotate' ? 'Annotate 3D (Click volume to place marker)' : 'Navigate'}</span>
              {viewOptions.spinMode && (
                <>
                  <span>·</span>
                  <span className="text-[#15803D] font-semibold">Spin Active</span>
                </>
              )}
              {viewOptions.lockView && (
                <>
                  <span>·</span>
                  <span className="text-[#B45309] font-semibold">View Locked</span>
                </>
              )}
            </div>
            <div className="truncate">
              {dataset
                ? probe
                  ? `Cursor (${probe.xKm.toFixed(1)}, ${probe.yKm.toFixed(1)}, ${probe.zKm.toFixed(1)}) km`
                  : `Cycle ${timestepIndex} · t=${currentTs ? Math.round(currentTs.timeSec) : 0}s`
                : 'No database open'}
            </div>
          </div>
        </section>
      </div>

      {/* Modals */}
      <ColorTableEditor
        open={colorEditorOpen}
        onClose={() => setColorEditorOpen(false)}
        colorTables={colorTables}
        activeTableId={activeColorTableId}
        onSelectTable={setActiveColorTableId}
        onSaveTable={onSaveColorTable}
        onDeleteTable={onDeleteColorTable}
        onApplyToSelectedPlot={(tid) => handleUpdatePlot(selectedPlotId, { colorTableId: tid })}
      />

      <LineoutModal
        lineout={lineout}
        picks={picks}
        openLineout={lineoutOpen}
        openPickLog={pickLogOpen}
        onCloseLineout={() => setLineoutOpen(false)}
        onClosePickLog={() => setPickLogOpen(false)}
        onClearLineout={() => setLineout(null)}
        onClearPicks={() => setPicks([])}
        onSnapSlicesToPick={handleSnapSlicesToPick}
        onPinPickAsMarker={handlePinPickAsMarker}
      />

      {dataset && (
        <ShareExportModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          dataset={dataset}
          timestepIndex={timestepIndex}
          plots={plots}
          onLoadRemoteUrl={onLoadRemoteUrl}
          onCaptureScreenshot={() => viewportRef.current?.captureScreenshot() ?? null}
          hasRawBuffer={hasRawBuffer}
          onRemapVariables={onRemapVariables}
        />
      )}

      {helpOpen && (
        <div
          onClick={() => setHelpOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full bg-[#ECEEF2] border border-[#6B7280] rounded-sm shadow-2xl p-4 text-xs text-[#111827] space-y-3"
          >
            <div className="flex items-center justify-between border-b border-[#CBD5E1] pb-2">
              <span className="font-bold text-sm">VisItor 3D — LLNL VisIt Guide</span>
              <button
                onClick={() => setHelpOpen(false)}
                className="px-2 py-0.5 bg-white border border-[#9CA3AF] rounded-sm text-xs"
              >
                Close
              </button>
            </div>
            <div className="space-y-1.5 leading-relaxed text-[#374151]">
              <div><strong className="text-[#111827]">Navigate:</strong> Drag to orbit, Scroll to zoom, Right-drag to pan.</div>
              <div><strong className="text-[#111827]">Pick &amp; Query:</strong> Switch to Pick tool and click any cloud, slice, or vortex tube to inspect values and snap 3D slices.</div>
              <div><strong className="text-[#111827]">Annotate 3D:</strong> Switch to Annotate tool and click directly inside the 3D volume to place floating markers that track coordinates and live variable values across timesteps.</div>
              <div><strong className="text-[#111827]">Lineout:</strong> Switch to Lineout tool and click two points to plot a 1D cross-profile.</div>
              <div><strong className="text-[#111827]">Operators:</strong> Stack Slice (ThreeSlice), Isovolume, Threshold, Clip, Elevation, Transform (Z), and Smooth on any plot.</div>
              <div><strong className="text-[#111827]">View/Annot &amp; Expressions:</strong> Toggle the 3D Axis Triad, Bounding Box, Spin Mode, Orthographic projection, and derived expressions (`zvort`, `helicity`).</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
