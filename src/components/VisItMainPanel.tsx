import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  FolderOpen,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Ruler,
  Scissors,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import type { CM1Dataset } from '../types/cm1';
import type {
  ColorTable,
  VisItExpression,
  VisItOperator,
  VisItOperatorType,
  VisItPlot,
  VisItPlotType,
  VisItVariable,
  VisItViewOptions,
} from '../types/visit';
import { VARIABLE_META, colorTableToCssGradient } from '../lib/colorTables';
import { getVariableField } from '../lib/isosurface';

export type MainPanelTab = 'atts' | 'ops' | 'view' | 'expr' | 'query';

function DrawPlotButton({
  hasPending,
  onDrawPlots,
}: {
  hasPending: boolean;
  onDrawPlots: () => void;
}) {
  const [flash, setFlash] = useState(false);

  return (
    <button
      onClick={() => {
        onDrawPlots();
        setFlash(true);
        window.setTimeout(() => setFlash(false), 650);
      }}
      className={`px-2 py-1 rounded-sm text-xs font-semibold text-white transition-all active:scale-95 ${
        flash
          ? 'bg-emerald-500 ring-2 ring-emerald-300/60'
          : hasPending
            ? 'bg-amber-600 hover:bg-amber-500 ring-1 ring-amber-300'
            : 'bg-[#15803D] hover:bg-[#166534]'
      }`}
      title="Draw / Redraw active plots"
    >
      {flash ? 'Drawn ✓' : 'Draw'}
    </button>
  );
}

interface VisItMainPanelProps {
  dataset: CM1Dataset;
  timestepIndex: number;
  onTimestepChange: (idx: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  playSpeed: 1 | 2 | 4;
  onChangePlaySpeed: (spd: 1 | 2 | 4) => void;
  plots: VisItPlot[];
  selectedPlotId: string;
  onSelectPlot: (id: string) => void;
  onAddPlot: (type: VisItPlotType, variable: VisItVariable) => void;
  onUpdatePlot: (id: string, patch: Partial<VisItPlot>) => void;
  onDeletePlot: (id: string) => void;
  onClearAllPlots: () => void;
  onDrawPlots: () => void;
  onAddOperator: (plotId: string, opType: VisItOperatorType) => void;
  onUpdateOperator: (plotId: string, opId: string, patch: Partial<VisItOperator>) => void;
  onMoveOperator: (plotId: string, opId: string, dir: -1 | 1) => void;
  onRemoveOperator: (plotId: string, opId: string) => void;
  colorTables: ColorTable[];
  onOpenColorTableEditor: (tableId?: string) => void;
  onOpenFilePicker: () => void;
  onReopenDatabase?: () => void;
  onCloseDatabase?: () => void;
  hasPendingReopen?: boolean;
  viewOptions: VisItViewOptions;
  onChangeViewOptions: (patch: Partial<VisItViewOptions>) => void;
  onResetView: () => void;
  activeTab: MainPanelTab;
  onChangeTab: (tab: MainPanelTab) => void;
  onQueryPeak: (variable: VisItVariable, snapSlices: boolean) => void;
  onOpenPickLog: () => void;
  onOpenLineoutModal: () => void;
}

const PLOT_TYPES: { type: VisItPlotType; label: string; vars: VisItVariable[] }[] = [
  { type: 'volume', label: 'Volume', vars: ['qcqi', 'dbz', 'vinterp', 'zvort'] },
  {
    type: 'pseudocolor',
    label: 'Pseudocolor',
    vars: ['dbz', 'qcqi', 'vinterp', 'uinterp', 'winterp', 'windmag', 'zvort', 'helicity'],
  },
  {
    type: 'contour',
    label: 'Contour',
    vars: ['qcqi', 'zvort', 'dbz', 'winterp', 'vinterp', 'helicity'],
  },
  { type: 'vector', label: 'Vector', vars: ['windmag', 'vinterp'] },
  { type: 'mesh', label: 'Mesh', vars: ['qcqi'] },
];

const VISIT_EXPRESSIONS: VisItExpression[] = [
  {
    id: 'exp_zvort',
    name: 'zvort',
    definition: 'curl(uinterp, vinterp)[2] = dv/dx - du/dy',
    variable: 'zvort',
    description: 'Vertical vorticity in s⁻¹ for mesocyclone & tornado tubes',
  },
  {
    id: 'exp_helicity',
    name: 'updraft_helicity',
    definition: 'winterp * (dv/dx - du/dy)',
    variable: 'helicity',
    description: 'Local storm-scale updraft helicity proxy (w·ζ in m/s²)',
  },
  {
    id: 'exp_windmag',
    name: 'wind_speed_3d',
    definition: 'sqrt(uinterp^2 + vinterp^2 + winterp^2)',
    variable: 'windmag',
    description: 'Full 3D wind magnitude in m/s',
  },
  {
    id: 'exp_qcqi',
    name: 'total_condensate',
    definition: 'qc + qi',
    variable: 'qcqi',
    description: 'Combined cloud liquid + ice water mixing ratio (g/kg)',
  },
  {
    id: 'exp_dbz',
    name: 'refl_10cm',
    definition: '10 * log10(Z_e)',
    variable: 'dbz',
    description: 'Simulated 10-cm radar reflectivity factor (dBZ)',
  },
];

export function VisItMainPanel({
  dataset,
  timestepIndex,
  onTimestepChange,
  isPlaying,
  onTogglePlay,
  playSpeed,
  onChangePlaySpeed,
  plots,
  selectedPlotId,
  onSelectPlot,
  onAddPlot,
  onUpdatePlot,
  onDeletePlot,
  onClearAllPlots,
  onDrawPlots,
  onAddOperator,
  onUpdateOperator,
  onMoveOperator,
  onRemoveOperator,
  colorTables,
  onOpenColorTableEditor,
  onOpenFilePicker,
  onReopenDatabase,
  onCloseDatabase,
  hasPendingReopen,
  viewOptions,
  onChangeViewOptions,
  onResetView,
  activeTab,
  onChangeTab,
  onQueryPeak,
  onOpenPickLog,
  onOpenLineoutModal,
}: VisItMainPanelProps) {
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [hoveredPlotType, setHoveredPlotType] = useState<VisItPlotType>('contour');
  const [opMenuOpen, setOpMenuOpen] = useState(false);
  const [contourInput, setContourInput] = useState('');

  const selectedPlot = plots.find((p) => p.id === selectedPlotId) ?? plots[0];
  const ts = dataset.timesteps[Math.min(dataset.timesteps.length - 1, timestepIndex)];
  const currentTimeMin = ts ? (ts.timeSec / 60).toFixed(1) : '0.0';
  const hasPending = plots.some((p) => p.status === 'new');
  const zTopKm = Math.max(4, Math.ceil(dataset.grid.zh[dataset.grid.zh.length - 1] ?? 20));

  const fieldStats = useMemo(() => {
    if (!ts || !selectedPlot) return null;
    const arr = getVariableField(ts, selectedPlot.variable, dataset.grid);
    let mn = Infinity;
    let mx = -Infinity;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (Number.isFinite(v)) {
        if (v < mn) mn = v;
        if (v > mx) mx = v;
        sum += v;
        count++;
      }
    }
    return {
      min: Number.isFinite(mn) ? mn : 0,
      max: Number.isFinite(mx) ? mx : 0,
      mean: count > 0 ? sum / count : 0,
    };
  }, [ts, selectedPlot, dataset.grid]);

  return (
    <div className="h-full flex flex-col bg-[#D8DCE3] text-[#111827] select-none overflow-hidden">
      {/* 1. Selected Files / Active Source Box (Classic VisIt Qt) */}
      <div className="p-2 border-b border-[#A8B0BC] space-y-1.5 shrink-0 bg-[#ECEEF2]">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold text-[#374151]">
            Selected files
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={onOpenFilePicker}
              className="px-2 py-0.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-[11px] font-medium text-[#111827] flex items-center gap-1"
              title="Open CM1 .nc file"
            >
              <FolderOpen className="w-3 h-3 text-[#1D4ED8]" />
              Open
            </button>
            {onReopenDatabase && (
              <button
                onClick={onReopenDatabase}
                disabled={!hasPendingReopen}
                className="px-1.5 py-0.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] disabled:opacity-40 text-[11px] font-medium text-[#111827] flex items-center gap-1"
                title="Reopen database to pull latest StormShell .nc frames"
              >
                <RefreshCw className="w-3 h-3 text-[#15803D]" />
                Reopen
              </button>
            )}
            {onCloseDatabase && (
              <button
                onClick={onCloseDatabase}
                className="px-1.5 py-0.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-rose-50 hover:border-rose-400 text-[11px] font-medium text-[#374151] hover:text-rose-700 flex items-center gap-0.5"
                title="Close active database"
              >
                <X className="w-3 h-3" />
                Close
              </button>
            )}
          </div>
        </div>
        <div className="px-2 py-1 rounded-sm bg-white border border-[#9CA3AF] text-xs font-mono text-[#111827] truncate shadow-inner">
          {dataset.name}
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#4B5563]">
          <span>
            {dataset.grid.nx}×{dataset.grid.ny}×{dataset.grid.nz} · Δx {dataset.grid.dxMeters}m
          </span>
          <span>{dataset.sourceType.toUpperCase()}</span>
        </div>
      </div>

      {/* 2. VisIt Time Slider & VCR Animation Controls */}
      <div className="px-2 py-1.5 border-b border-[#A8B0BC] space-y-1 shrink-0 bg-[#E4E7ED]">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className="text-[#374151] font-sans font-semibold">Time</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[#1D4ED8] font-semibold">
              {timestepIndex + 1}/{dataset.timesteps.length} · {currentTimeMin} min
            </span>
            <button
              onClick={() =>
                onChangePlaySpeed(playSpeed === 1 ? 2 : playSpeed === 2 ? 4 : 1)
              }
              className="px-1.5 py-0.2 rounded-xs bg-white border border-[#9CA3AF] text-[10px] font-mono text-[#111827] hover:bg-[#F3F4F6]"
              title="Playback speed multiplier"
            >
              {playSpeed}×
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onTimestepChange(0)}
            disabled={dataset.timesteps.length <= 1}
            className="p-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] disabled:opacity-40 text-[#111827]"
            title="First state"
          >
            <ChevronFirst className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onTimestepChange(Math.max(0, timestepIndex - 1))}
            disabled={dataset.timesteps.length <= 1}
            className="p-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] disabled:opacity-40 text-[#111827]"
            title="Previous state"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onTogglePlay}
            disabled={dataset.timesteps.length <= 1}
            className="flex-1 py-1 rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 text-white flex items-center justify-center shadow-2xs"
            title={isPlaying ? 'Stop' : 'Play'}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
          </button>
          <button
            onClick={() =>
              onTimestepChange(Math.min(dataset.timesteps.length - 1, timestepIndex + 1))
            }
            disabled={dataset.timesteps.length <= 1}
            className="p-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] disabled:opacity-40 text-[#111827]"
            title="Next state"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onTimestepChange(Math.max(0, dataset.timesteps.length - 1))}
            disabled={dataset.timesteps.length <= 1}
            className="p-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] disabled:opacity-40 text-[#111827]"
            title="Last state"
          >
            <ChevronLast className="w-3.5 h-3.5" />
          </button>
        </div>
        {dataset.timesteps.length > 1 && (
          <input
            type="range"
            min={0}
            max={dataset.timesteps.length - 1}
            value={timestepIndex}
            onChange={(e) => onTimestepChange(Number(e.target.value))}
            className="w-full sci-slider"
          />
        )}
      </div>

      {/* 3. VisIt Plot List & Pipeline Action Buttons */}
      <div className="p-2 border-b border-[#A8B0BC] space-y-1.5 shrink-0 bg-[#ECEEF2]">
        <div className="flex items-center justify-between gap-1 relative">
          <div className="flex items-center gap-1">
            {/* Add Plot Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setAddMenuOpen((v) => !v);
                  setOpMenuOpen(false);
                }}
                className="px-2 py-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs font-semibold text-[#111827] flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 text-[#15803D]" />
                Add
              </button>

              {addMenuOpen && (
                <div className="absolute left-0 top-full mt-1 z-50 w-56 bg-white border border-[#6B7280] rounded-sm shadow-xl p-1 text-[#111827]">
                  {PLOT_TYPES.map((pt) => (
                    <div
                      key={pt.type}
                      onMouseEnter={() => setHoveredPlotType(pt.type)}
                      className="relative"
                    >
                      <button
                        onClick={() => setHoveredPlotType(pt.type)}
                        className={`w-full text-left px-2 py-1.5 text-xs rounded-sm flex items-center justify-between ${
                          hoveredPlotType === pt.type
                            ? 'bg-[#1D4ED8] text-white'
                            : 'text-[#111827] hover:bg-[#E5E7EB]'
                        }`}
                      >
                        <span>{pt.label}</span>
                        <span className="text-[10px]">▸</span>
                      </button>
                      {hoveredPlotType === pt.type && (
                        <div className="ml-2 mt-0.5 mb-1 pl-2 border-l border-[#CBD5E1] space-y-0.5">
                          {pt.vars.map((v) => (
                            <button
                              key={v}
                              onClick={() => {
                                onAddPlot(pt.type, v);
                                setAddMenuOpen(false);
                              }}
                              className="w-full text-left px-2 py-1 text-[11px] font-mono text-[#1F2937] hover:bg-[#1D4ED8] hover:text-white rounded-sm"
                            >
                              {VARIABLE_META[v].label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Operators Dropdown */}
            <div className="relative">
              <button
                disabled={!selectedPlot}
                onClick={() => {
                  setOpMenuOpen((v) => !v);
                  setAddMenuOpen(false);
                }}
                className="px-2 py-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] disabled:opacity-40 text-xs font-semibold text-[#111827] flex items-center gap-1"
              >
                <Sliders className="w-3 h-3 text-[#B45309]" />
                Operators
              </button>
              {opMenuOpen && selectedPlot && (
                <div className="absolute left-0 top-full mt-1 z-50 w-56 bg-white border border-[#6B7280] rounded-sm shadow-xl p-1 space-y-0.5 text-[#111827]">
                  {(
                    [
                      ['slice', 'Slice / ThreeSlice (XY/XZ/YZ)'],
                      ['isovolume', 'Isovolume (Value Band)'],
                      ['threshold', 'Threshold (Scalar Range)'],
                      ['clip', 'Clip (Sub-Volume Box)'],
                      ['elevation', 'Elevation (Z Altitude Crop)'],
                      ['transform', 'Transform (Z Scale)'],
                      ['smooth', 'Smooth (Isosurface Filter)'],
                    ] as [VisItOperatorType, string][]
                  ).map(([opType, label]) => (
                    <button
                      key={opType}
                      onClick={() => {
                        onAddOperator(selectedPlot.id, opType);
                        setOpMenuOpen(false);
                        onChangeTab('ops');
                      }}
                      className="w-full text-left px-2 py-1.5 text-xs text-[#111827] hover:bg-[#1D4ED8] hover:text-white rounded-sm"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              disabled={!selectedPlot}
              onClick={() =>
                selectedPlot && onUpdatePlot(selectedPlot.id, { visible: !selectedPlot.visible })
              }
              className="p-1.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] disabled:opacity-40 text-[#111827]"
              title="Hide / Show Plot"
            >
              {selectedPlot?.visible ? (
                <Eye className="w-3.5 h-3.5 text-[#1D4ED8]" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-[#6B7280]" />
              )}
            </button>
            <button
              disabled={!selectedPlot}
              onClick={() => selectedPlot && onDeletePlot(selectedPlot.id)}
              className="p-1.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-rose-50 hover:border-rose-400 disabled:opacity-40 text-[#374151] hover:text-rose-700"
              title="Delete Selected Plot"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onClearAllPlots}
              disabled={plots.length === 0}
              className="px-1.5 py-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] disabled:opacity-40 text-[11px] font-medium text-[#374151]"
              title="Clear all plots"
            >
              Clear
            </button>
            <DrawPlotButton hasPending={hasPending} onDrawPlots={onDrawPlots} />
          </div>
        </div>

        {/* Classic VisIt Active Plots Sunken Tree */}
        <div className="max-h-36 overflow-y-auto sci-scroll space-y-0.5 bg-white border border-[#9CA3AF] rounded-sm p-1 shadow-inner">
          {plots.length === 0 ? (
            <div className="px-2 py-2 text-[11px] text-[#6B7280] text-center">
              Plot list empty. Click Add above to create a plot.
            </div>
          ) : (
            plots.map((p) => {
              const isSel = p.id === selectedPlot?.id;
              return (
                <div key={p.id} className="space-y-0.5">
                  <button
                    onClick={() => onSelectPlot(p.id)}
                    className={`w-full text-left px-2 py-1 rounded-xs text-xs flex items-center justify-between gap-2 ${
                      isSel
                        ? 'bg-[#1D4ED8] text-white'
                        : p.visible
                          ? 'text-[#111827] hover:bg-[#E5E7EB]'
                          : 'text-[#6B7280] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    <span className="font-medium truncate">
                      {p.type.charAt(0).toUpperCase() + p.type.slice(1)} –{' '}
                      <span className="font-mono">{VARIABLE_META[p.variable].label}</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono shrink-0 ${
                        isSel
                          ? 'text-blue-100'
                          : p.status === 'new'
                            ? 'text-[#15803D] font-bold'
                            : 'text-[#6B7280]'
                      }`}
                    >
                      {!p.visible ? 'hidden' : p.status === 'new' ? 'new' : 'drawn'}
                    </span>
                  </button>

                  {p.operators.length > 0 && (
                    <div className="pl-3 space-y-0.5">
                      {p.operators.map((op, opIdx) => (
                        <div
                          key={op.id}
                          className="flex items-center justify-between px-1.5 py-0.5 text-[11px] font-mono text-[#92400E] bg-[#FEF3C7] rounded-xs border border-[#F59E0B]/40"
                        >
                          <button
                            onClick={() => {
                              onSelectPlot(p.id);
                              onChangeTab('ops');
                            }}
                            className="truncate text-left flex-1"
                          >
                            ↳ {op.label}
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {opIdx > 0 && (
                              <button
                                onClick={() => onMoveOperator(p.id, op.id, -1)}
                                className="p-0.5 hover:text-[#111827]"
                                title="Move operator up"
                              >
                                <ArrowUp className="w-2.5 h-2.5" />
                              </button>
                            )}
                            {opIdx < p.operators.length - 1 && (
                              <button
                                onClick={() => onMoveOperator(p.id, op.id, 1)}
                                className="p-0.5 hover:text-[#111827]"
                                title="Move operator down"
                              >
                                <ArrowDown className="w-2.5 h-2.5" />
                              </button>
                            )}
                            <button
                              onClick={() => onRemoveOperator(p.id, op.id)}
                              className="text-[#92400E] hover:text-rose-700 px-1 font-bold"
                              title="Remove operator"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 4. Classic VisIt Tabbed Controls (Plot Atts | Operators | View & Annot | Expressions | Query) */}
      <div className="px-1.5 pt-1.5 border-b border-[#A8B0BC] bg-[#CBD1DB] flex items-center gap-0.5 shrink-0 overflow-x-auto">
        {(
          [
            ['atts', 'Plot Atts'],
            ['ops', 'Operators'],
            ['view', 'View/Annot'],
            ['expr', 'Expressions'],
            ['query', 'Query'],
          ] as [MainPanelTab, string][]
        ).map(([tid, lbl]) => (
          <button
            key={tid}
            onClick={() => onChangeTab(tid)}
            className={`px-2 py-1 text-[11px] font-medium rounded-t-sm border-t border-x whitespace-nowrap ${
              activeTab === tid
                ? 'bg-[#D8DCE3] border-[#9CA3AF] text-[#111827] font-semibold -mb-px pb-1.5'
                : 'bg-[#E4E7ED]/70 border-transparent text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* 5. Tab Content */}
      <div className="flex-1 overflow-y-auto sci-scroll p-2.5 space-y-2.5 text-xs bg-[#D8DCE3]">
        {activeTab === 'atts' && (
          <>
            {!selectedPlot ? (
              <p className="text-[#4B5563]">Add a plot above to inspect attributes.</p>
            ) : (
              <>
                <div className="flex items-center justify-between px-0.5">
                  <span className="font-bold text-[#111827]">
                    {selectedPlot.type.toUpperCase()} ({VARIABLE_META[selectedPlot.variable].label})
                  </span>
                  <span className="text-[10px] font-mono text-[#4B5563]">
                    {VARIABLE_META[selectedPlot.variable].units}
                  </span>
                </div>

                {selectedPlot.type !== 'mesh' && (
                  <div className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[#374151] font-semibold">Color table</span>
                      <button
                        onClick={() => onOpenColorTableEditor(selectedPlot.colorTableId)}
                        className="text-[11px] text-[#1D4ED8] hover:text-[#1E40AF] flex items-center gap-1 font-semibold"
                      >
                        <Palette className="w-3.5 h-3.5" />
                        Edit Palette
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={selectedPlot.colorTableId}
                        onChange={(e) =>
                          onUpdatePlot(selectedPlot.id, { colorTableId: e.target.value })
                        }
                        className="flex-1 bg-white border border-[#9CA3AF] rounded-sm px-2 py-1 text-xs text-[#111827]"
                      >
                        {colorTables.map((ct) => (
                          <option key={ct.id} value={ct.id}>
                            {ct.name} {ct.isBuiltIn ? '' : '(Custom)'}
                          </option>
                        ))}
                      </select>

                      <label className="flex items-center gap-1 text-[11px] text-[#374151] cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={selectedPlot.invertColorTable}
                          onChange={(e) =>
                            onUpdatePlot(selectedPlot.id, {
                              invertColorTable: e.target.checked,
                            })
                          }
                          className="accent-[#1D4ED8]"
                        />
                        Invert
                      </label>
                    </div>

                    {(() => {
                      const tbl = colorTables.find((t) => t.id === selectedPlot.colorTableId);
                      return tbl ? (
                        <div
                          onClick={() => onOpenColorTableEditor(tbl.id)}
                          className="h-3 rounded-xs border border-[#6B7280] cursor-pointer"
                          style={{
                            background: colorTableToCssGradient(
                              tbl,
                              selectedPlot.invertColorTable
                            ),
                          }}
                          title="Click to edit palette"
                        />
                      ) : null;
                    })()}
                  </div>
                )}

                {selectedPlot.type !== 'mesh' && selectedPlot.type !== 'vector' && (
                  <div className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#374151]">Data Limits</span>
                      {ts && (
                        <button
                          onClick={() => {
                            if (!fieldStats) return;
                            const decimals = selectedPlot.variable === 'zvort' ? 4 : 2;
                            onUpdatePlot(selectedPlot.id, {
                              minVal: Number(fieldStats.min.toFixed(decimals)),
                              maxVal: Number(fieldStats.max.toFixed(decimals)),
                            });
                          }}
                          className="text-[10px] font-mono text-[#1D4ED8] hover:underline font-semibold"
                        >
                          Fit Data Min/Max
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-0.5">
                        <span className="text-[11px] text-[#4B5563]">Min</span>
                        <input
                          type="number"
                          step="any"
                          value={selectedPlot.minVal}
                          onChange={(e) =>
                            onUpdatePlot(selectedPlot.id, {
                              minVal: Number(e.target.value),
                            })
                          }
                          className="w-full bg-white border border-[#9CA3AF] rounded-sm px-2 py-1 font-mono text-[#111827]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[11px] text-[#4B5563]">Max</span>
                        <input
                          type="number"
                          step="any"
                          value={selectedPlot.maxVal}
                          onChange={(e) =>
                            onUpdatePlot(selectedPlot.id, {
                              maxVal: Number(e.target.value),
                            })
                          }
                          className="w-full bg-white border border-[#9CA3AF] rounded-sm px-2 py-1 font-mono text-[#111827]"
                        />
                      </label>
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-[#4B5563]">
                        <span>Opacity</span>
                        <span className="font-mono tabular-nums text-[#111827] font-medium">
                          {selectedPlot.opacity.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1.5}
                        step={0.05}
                        value={selectedPlot.opacity}
                        onChange={(e) =>
                          onUpdatePlot(selectedPlot.id, { opacity: Number(e.target.value) })
                        }
                        className="w-full sci-slider"
                      />
                    </div>

                    {selectedPlot.type === 'volume' && (
                      <div>
                        <div className="flex justify-between text-[11px] text-[#4B5563]">
                          <span>Attenuation / Density</span>
                          <span className="font-mono tabular-nums text-[#111827] font-medium">
                            {selectedPlot.densityMultiplier.toFixed(2)}×
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={3.5}
                          step={0.05}
                          value={selectedPlot.densityMultiplier}
                          onChange={(e) =>
                            onUpdatePlot(selectedPlot.id, {
                              densityMultiplier: Number(e.target.value),
                            })
                          }
                          className="w-full sci-slider"
                        />
                      </div>
                    )}
                  </div>
                )}

                {selectedPlot.type === 'contour' && (
                  <div className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[#374151] font-semibold">Contour Levels</span>
                      <label className="flex items-center gap-1.5 text-[11px] text-[#374151] cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={selectedPlot.wireframe}
                          onChange={(e) =>
                            onUpdatePlot(selectedPlot.id, { wireframe: e.target.checked })
                          }
                          className="accent-[#1D4ED8]"
                        />
                        Wireframe
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {selectedPlot.contourLevels.map((lv, idx) => (
                        <span
                          key={`${lv}_${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-white border border-[#9CA3AF] font-mono text-[11px] text-[#1D4ED8] font-semibold"
                        >
                          {lv}
                          <button
                            onClick={() =>
                              onUpdatePlot(selectedPlot.id, {
                                contourLevels: selectedPlot.contourLevels.filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                            className="text-[#6B7280] hover:text-rose-600"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        step="any"
                        value={contourInput}
                        onChange={(e) => setContourInput(e.target.value)}
                        placeholder="Add iso value..."
                        className="flex-1 bg-white border border-[#9CA3AF] rounded-sm px-2 py-1 font-mono text-xs text-[#111827]"
                      />
                      <button
                        onClick={() => {
                          const val = Number(contourInput);
                          if (!Number.isFinite(val)) return;
                          onUpdatePlot(selectedPlot.id, {
                            contourLevels: [...selectedPlot.contourLevels, val],
                          });
                          setContourInput('');
                        }}
                        className="px-2.5 py-1 rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}

                {selectedPlot.type === 'vector' && (
                  <div className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-2">
                    <div>
                      <div className="flex justify-between text-[11px] text-[#4B5563]">
                        <span>Streamline Density</span>
                        <span className="font-mono text-[#111827] font-medium">
                          {Math.round(selectedPlot.vectorDensity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={1.0}
                        step={0.05}
                        value={selectedPlot.vectorDensity}
                        onChange={(e) =>
                          onUpdatePlot(selectedPlot.id, {
                            vectorDensity: Number(e.target.value),
                          })
                        }
                        className="w-full sci-slider"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-[#4B5563]">
                        <span>Advection Scale</span>
                        <span className="font-mono text-[#111827] font-medium">
                          {selectedPlot.vectorScale.toFixed(1)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.3}
                        max={2.5}
                        step={0.1}
                        value={selectedPlot.vectorScale}
                        onChange={(e) =>
                          onUpdatePlot(selectedPlot.id, {
                            vectorScale: Number(e.target.value),
                          })
                        }
                        className="w-full sci-slider"
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {activeTab === 'ops' && (
          <>
            {!selectedPlot ? (
              <p className="text-[#4B5563]">Select a plot above to configure operators.</p>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['slice', '+ Slice'],
                      ['isovolume', '+ Isovolume'],
                      ['threshold', '+ Threshold'],
                      ['clip', '+ Clip'],
                      ['elevation', '+ Elevation'],
                      ['transform', '+ Transform'],
                      ['smooth', '+ Smooth'],
                    ] as [VisItOperatorType, string][]
                  ).map(([opType, lbl]) => (
                    <button
                      key={opType}
                      onClick={() => onAddOperator(selectedPlot.id, opType)}
                      className="px-2 py-1 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#1D4ED8] hover:text-white text-[11px] font-medium text-[#111827]"
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {selectedPlot.operators.length === 0 && (
                  <p className="text-[11px] text-[#4B5563]">
                    No operators attached to {selectedPlot.type}. Click a button above to add one.
                  </p>
                )}

                {selectedPlot.operators.map((op) => (
                  <div
                    key={op.id}
                    className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#B45309]/40 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[#92400E] font-bold">
                      <span className="flex items-center gap-1.5">
                        <Scissors className="w-3.5 h-3.5" />
                        {op.label}
                      </span>
                      <button
                        onClick={() => onRemoveOperator(selectedPlot.id, op.id)}
                        className="text-[11px] font-normal text-rose-700 hover:underline"
                      >
                        Remove
                      </button>
                    </div>

                    {op.type === 'slice' && op.slice && (
                      <div className="space-y-2 text-[11px]">
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 font-medium text-[#111827]">
                            <input
                              type="checkbox"
                              checked={op.slice.enabled}
                              onChange={(e) =>
                                onUpdateOperator(selectedPlot.id, op.id, {
                                  slice: { ...op.slice!, enabled: e.target.checked },
                                })
                              }
                              className="accent-[#1D4ED8]"
                            />
                            Enable Slice
                          </label>
                          <button
                            onClick={() =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                slice: {
                                  ...op.slice!,
                                  enabled: true,
                                  xyEnabled: true,
                                  xzEnabled: true,
                                  yzEnabled: true,
                                },
                              })
                            }
                            className="px-2 py-0.5 rounded-xs bg-[#1D4ED8] text-white text-[10px] font-semibold"
                          >
                            ThreeSlice (All 3)
                          </button>
                        </div>

                        <label className="block space-y-0.5">
                          <div className="flex justify-between">
                            <span className="flex items-center gap-1.5 font-medium">
                              <input
                                type="checkbox"
                                checked={op.slice.xyEnabled}
                                onChange={(e) =>
                                  onUpdateOperator(selectedPlot.id, op.id, {
                                    slice: { ...op.slice!, xyEnabled: e.target.checked },
                                  })
                                }
                                className="accent-[#1D4ED8]"
                              />
                              XY Plane (Z)
                            </span>
                            <span className="font-mono text-[#1D4ED8] font-semibold">
                              {(
                                dataset.grid.zh[
                                  Math.round(op.slice.xyPos * (dataset.grid.zh.length - 1))
                                ] ?? 0
                              ).toFixed(1)}{' '}
                              km
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={op.slice.xyPos}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                slice: { ...op.slice!, xyPos: Number(e.target.value) },
                              })
                            }
                            className="w-full sci-slider"
                          />
                        </label>

                        <label className="block space-y-0.5">
                          <div className="flex justify-between">
                            <span className="flex items-center gap-1.5 font-medium">
                              <input
                                type="checkbox"
                                checked={op.slice.xzEnabled}
                                onChange={(e) =>
                                  onUpdateOperator(selectedPlot.id, op.id, {
                                    slice: { ...op.slice!, xzEnabled: e.target.checked },
                                  })
                                }
                                className="accent-[#B45309]"
                              />
                              XZ Plane (Y)
                            </span>
                            <span className="font-mono text-[#92400E] font-semibold">
                              {(
                                dataset.grid.yh[
                                  Math.round(op.slice.xzPos * (dataset.grid.yh.length - 1))
                                ] ?? 0
                              ).toFixed(1)}{' '}
                              km
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={op.slice.xzPos}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                slice: { ...op.slice!, xzPos: Number(e.target.value) },
                              })
                            }
                            className="w-full sci-slider"
                          />
                        </label>

                        <label className="block space-y-0.5">
                          <div className="flex justify-between">
                            <span className="flex items-center gap-1.5 font-medium">
                              <input
                                type="checkbox"
                                checked={op.slice.yzEnabled}
                                onChange={(e) =>
                                  onUpdateOperator(selectedPlot.id, op.id, {
                                    slice: { ...op.slice!, yzEnabled: e.target.checked },
                                  })
                                }
                                className="accent-[#15803D]"
                              />
                              YZ Plane (X)
                            </span>
                            <span className="font-mono text-[#15803D] font-semibold">
                              {(
                                dataset.grid.xh[
                                  Math.round(op.slice.yzPos * (dataset.grid.xh.length - 1))
                                ] ?? 0
                              ).toFixed(1)}{' '}
                              km
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={op.slice.yzPos}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                slice: { ...op.slice!, yzPos: Number(e.target.value) },
                              })
                            }
                            className="w-full sci-slider"
                          />
                        </label>
                      </div>
                    )}

                    {(op.type === 'threshold' || op.type === 'isovolume') &&
                      (op.threshold || op.isovolume) && (() => {
                        const fieldKey = op.type === 'isovolume' ? 'isovolume' : 'threshold';
                        const valObj = op[fieldKey]!;
                        return (
                          <div className="space-y-2 text-[11px]">
                            <label className="flex items-center gap-1.5 font-medium text-[#111827]">
                              <input
                                type="checkbox"
                                checked={valObj.enabled}
                                onChange={(e) =>
                                  onUpdateOperator(selectedPlot.id, op.id, {
                                    [fieldKey]: { ...valObj, enabled: e.target.checked },
                                  })
                                }
                                className="accent-[#1D4ED8]"
                              />
                              Enable {op.type === 'isovolume' ? 'Isovolume' : 'Threshold'}
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <label className="space-y-0.5">
                                <span className="text-[#4B5563]">Lower bound</span>
                                <input
                                  type="number"
                                  step="any"
                                  value={valObj.min}
                                  onChange={(e) =>
                                    onUpdateOperator(selectedPlot.id, op.id, {
                                      [fieldKey]: { ...valObj, min: Number(e.target.value) },
                                    })
                                  }
                                  className="w-full bg-white border border-[#9CA3AF] rounded-sm px-2 py-1 font-mono text-[#111827]"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-[#4B5563]">Upper bound</span>
                                <input
                                  type="number"
                                  step="any"
                                  value={valObj.max}
                                  onChange={(e) =>
                                    onUpdateOperator(selectedPlot.id, op.id, {
                                      [fieldKey]: { ...valObj, max: Number(e.target.value) },
                                    })
                                  }
                                  className="w-full bg-white border border-[#9CA3AF] rounded-sm px-2 py-1 font-mono text-[#111827]"
                                />
                              </label>
                            </div>
                          </div>
                        );
                      })()}

                    {op.type === 'clip' && op.clip && (
                      <div className="space-y-1.5 text-[11px]">
                        <div className="flex justify-between text-[#4B5563]">
                          <span>X Span</span>
                          <span className="font-mono font-semibold text-[#111827]">
                            {Math.round(op.clip.xMin * 100)}%–{Math.round(op.clip.xMax * 100)}%
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="range"
                            min={0}
                            max={0.9}
                            step={0.02}
                            value={op.clip.xMin}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                clip: {
                                  ...op.clip!,
                                  xMin: Math.min(Number(e.target.value), op.clip!.xMax - 0.05),
                                },
                              })
                            }
                            className="w-full sci-slider"
                          />
                          <input
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.02}
                            value={op.clip.xMax}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                clip: {
                                  ...op.clip!,
                                  xMax: Math.max(Number(e.target.value), op.clip!.xMin + 0.05),
                                },
                              })
                            }
                            className="w-full sci-slider"
                          />
                        </div>
                        <div className="flex justify-between text-[#4B5563]">
                          <span>Y Span</span>
                          <span className="font-mono font-semibold text-[#111827]">
                            {Math.round(op.clip.yMin * 100)}%–{Math.round(op.clip.yMax * 100)}%
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="range"
                            min={0}
                            max={0.9}
                            step={0.02}
                            value={op.clip.yMin}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                clip: {
                                  ...op.clip!,
                                  yMin: Math.min(Number(e.target.value), op.clip!.yMax - 0.05),
                                },
                              })
                            }
                            className="w-full sci-slider"
                          />
                          <input
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.02}
                            value={op.clip.yMax}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                clip: {
                                  ...op.clip!,
                                  yMax: Math.max(Number(e.target.value), op.clip!.yMin + 0.05),
                                },
                              })
                            }
                            className="w-full sci-slider"
                          />
                        </div>
                        <div className="flex justify-between text-[#4B5563]">
                          <span>Z Altitude</span>
                          <span className="font-mono font-semibold text-[#111827]">
                            {Math.round(op.clip.zMin * 100)}%–{Math.round(op.clip.zMax * 100)}%
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="range"
                            min={0}
                            max={0.9}
                            step={0.02}
                            value={op.clip.zMin}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                clip: {
                                  ...op.clip!,
                                  zMin: Math.min(Number(e.target.value), op.clip!.zMax - 0.05),
                                },
                              })
                            }
                            className="w-full sci-slider"
                          />
                          <input
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.02}
                            value={op.clip.zMax}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                clip: {
                                  ...op.clip!,
                                  zMax: Math.max(Number(e.target.value), op.clip!.zMin + 0.05),
                                },
                              })
                            }
                            className="w-full sci-slider"
                          />
                        </div>
                      </div>
                    )}

                    {op.type === 'elevation' && op.elevation && (
                      <div className="space-y-2 text-[11px]">
                        <label className="flex items-center gap-1.5 font-medium text-[#111827]">
                          <input
                            type="checkbox"
                            checked={op.elevation.enabled}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                elevation: { ...op.elevation!, enabled: e.target.checked },
                              })
                            }
                            className="accent-[#1D4ED8]"
                          />
                          Enable Z-Altitude Crop
                        </label>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[#4B5563]">
                            <span>Height Floor (km)</span>
                            <span className="font-mono font-semibold text-[#111827]">
                              {op.elevation.minKm.toFixed(1)} km
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(4, zTopKm - 2)}
                            step={0.5}
                            value={op.elevation.minKm}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                elevation: {
                                  ...op.elevation!,
                                  minKm: Math.min(Number(e.target.value), op.elevation!.maxKm - 0.5),
                                },
                              })
                            }
                            className="w-full sci-slider"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[#4B5563]">
                            <span>Height Ceiling (km)</span>
                            <span className="font-mono font-semibold text-[#111827]">
                              {op.elevation.maxKm.toFixed(1)} km
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={Math.max(20, zTopKm)}
                            step={0.5}
                            value={op.elevation.maxKm}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                elevation: {
                                  ...op.elevation!,
                                  maxKm: Math.max(Number(e.target.value), op.elevation!.minKm + 0.5),
                                },
                              })
                            }
                            className="w-full sci-slider"
                          />
                        </div>
                      </div>
                    )}

                    {op.type === 'transform' && op.transform && (
                      <div className="space-y-2 text-[11px]">
                        <label className="flex items-center gap-1.5 font-medium text-[#111827]">
                          <input
                            type="checkbox"
                            checked={op.transform.enabled}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                transform: { ...op.transform!, enabled: e.target.checked },
                              })
                            }
                            className="accent-[#1D4ED8]"
                          />
                          Enable Vertical Exaggeration
                        </label>
                        <div className="space-y-1">
                          <div className="flex justify-between text-[#4B5563]">
                            <span>Z-Axis Scale</span>
                            <span className="font-mono font-semibold text-[#1D4ED8]">
                              {op.transform.zScale.toFixed(1)}×
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.4}
                            max={3.0}
                            step={0.1}
                            value={op.transform.zScale}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                transform: { ...op.transform!, zScale: Number(e.target.value) },
                              })
                            }
                            className="w-full sci-slider"
                          />
                        </div>
                      </div>
                    )}

                    {op.type === 'smooth' && op.smooth && (
                      <div className="space-y-2 text-[11px]">
                        <label className="flex items-center gap-1.5 font-medium text-[#111827]">
                          <input
                            type="checkbox"
                            checked={op.smooth.enabled}
                            onChange={(e) =>
                              onUpdateOperator(selectedPlot.id, op.id, {
                                smooth: { ...op.smooth!, enabled: e.target.checked },
                              })
                            }
                            className="accent-[#1D4ED8]"
                          />
                          Enable 3D Contour Smoothing
                        </label>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#4B5563]">Passes</span>
                          <div className="flex gap-1">
                            {[1, 2, 3].map((p) => (
                              <button
                                key={p}
                                onClick={() =>
                                  onUpdateOperator(selectedPlot.id, op.id, {
                                    smooth: { ...op.smooth!, passes: p },
                                  })
                                }
                                className={`px-2 py-0.5 rounded-sm border font-mono ${
                                  op.smooth?.passes === p
                                    ? 'bg-[#1D4ED8] text-white border-[#1E40AF]'
                                    : 'bg-white text-[#111827] border-[#9CA3AF]'
                                }`}
                              >
                                {p}×
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'view' && (
          <div className="space-y-2.5 text-[11px]">
            <div className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-1.5">
              <div className="font-bold text-[#111827] mb-1">VisIt Annotations</div>
              {(
                [
                  ['showBoundingBox', 'Bounding Box (Domain Cage)'],
                  ['showTriad', '3D Axis Triad (X/Y/Z)'],
                  ['showDatabaseInfo', 'Database Filename'],
                  ['showTimeInfo', 'Cycle & Time Display'],
                  ['showLegends', 'Plot Color Legends'],
                  ['showAxesTicks', 'Domain Extents (km)'],
                ] as [keyof VisItViewOptions, string][]
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(viewOptions[key])}
                    onChange={(e) => onChangeViewOptions({ [key]: e.target.checked })}
                    className="accent-[#1D4ED8]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#111827]">Camera &amp; Projection</span>
                <button
                  onClick={onResetView}
                  className="px-2 py-0.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-[11px] font-medium text-[#111827] flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3 text-[#1D4ED8]" />
                  Reset View
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex items-center gap-1.5 text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={viewOptions.spinMode}
                    onChange={(e) => onChangeViewOptions({ spinMode: e.target.checked })}
                    className="accent-[#1D4ED8]"
                  />
                  <span>Spin Mode</span>
                </label>
                <label className="flex items-center gap-1.5 text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={viewOptions.orthographic}
                    onChange={(e) => onChangeViewOptions({ orthographic: e.target.checked })}
                    className="accent-[#1D4ED8]"
                  />
                  <span>Orthographic</span>
                </label>
                <label className="flex items-center gap-1.5 text-[#1F2937] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={viewOptions.lockView}
                    onChange={(e) => onChangeViewOptions({ lockView: e.target.checked })}
                    className="accent-[#1D4ED8]"
                  />
                  <span>Lock View</span>
                </label>
              </div>
            </div>

            <div className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-2">
              <div className="font-bold text-[#111827]">Scene Lighting</div>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[#4B5563]">
                  <span>Ambient Intensity</span>
                  <span className="font-mono text-[#111827]">
                    {viewOptions.ambientLight.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1.6}
                  step={0.05}
                  value={viewOptions.ambientLight}
                  onChange={(e) => onChangeViewOptions({ ambientLight: Number(e.target.value) })}
                  className="w-full sci-slider"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[#4B5563]">
                  <span>Key Light Azimuth</span>
                  <span className="font-mono text-[#111827]">{viewOptions.sunAzimuthDeg}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={viewOptions.sunAzimuthDeg}
                  onChange={(e) => onChangeViewOptions({ sunAzimuthDeg: Number(e.target.value) })}
                  className="w-full sci-slider"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[#4B5563]">
                  <span>Key Light Elevation</span>
                  <span className="font-mono text-[#111827]">{viewOptions.sunElevationDeg}°</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={85}
                  step={3}
                  value={viewOptions.sunElevationDeg}
                  onChange={(e) =>
                    onChangeViewOptions({ sunElevationDeg: Number(e.target.value) })
                  }
                  className="w-full sci-slider"
                />
              </label>
            </div>
          </div>
        )}

        {activeTab === 'expr' && (
          <div className="space-y-2 text-[11px]">
            <p className="text-[#4B5563]">
              Derived VisIt CM1 expressions available for plotting and slice queries:
            </p>
            {VISIT_EXPRESSIONS.map((exp) => (
              <div
                key={exp.id}
                className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#1D4ED8]">{exp.name}</span>
                  <span className="font-mono text-[10px] text-[#4B5563]">
                    {VARIABLE_META[exp.variable].units}
                  </span>
                </div>
                <div className="px-2 py-1 bg-white border border-[#CBD5E1] rounded-xs font-mono text-[10px] text-[#111827] truncate">
                  {exp.definition}
                </div>
                <div className="text-[#4B5563]">{exp.description}</div>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    onClick={() => onAddPlot('contour', exp.variable)}
                    className="px-2 py-0.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#1D4ED8] hover:text-white text-[10px] font-semibold"
                  >
                    + Contour
                  </button>
                  <button
                    onClick={() => onAddPlot('pseudocolor', exp.variable)}
                    className="px-2 py-0.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#1D4ED8] hover:text-white text-[10px] font-semibold"
                  >
                    + Slice
                  </button>
                  {(exp.variable === 'qcqi' ||
                    exp.variable === 'dbz' ||
                    exp.variable === 'zvort') && (
                    <button
                      onClick={() => onAddPlot('volume', exp.variable)}
                      className="px-2 py-0.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#1D4ED8] hover:text-white text-[10px] font-semibold"
                    >
                      + Volume
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'query' && (
          <div className="space-y-2.5 text-[11px]">
            {fieldStats && selectedPlot && (
              <div className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-1.5">
                <div className="font-bold text-[#111827]">
                  Active Field Query ({VARIABLE_META[selectedPlot.variable].label})
                </div>
                <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-xs p-2 text-center">
                  <div>
                    <div className="text-[10px] text-[#6B7280] font-sans">Min</div>
                    <div className="font-semibold text-[#111827]">
                      {fieldStats.min.toFixed(selectedPlot.variable === 'zvort' ? 4 : 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#6B7280] font-sans">Mean</div>
                    <div className="font-semibold text-[#1D4ED8]">
                      {fieldStats.mean.toFixed(selectedPlot.variable === 'zvort' ? 4 : 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#6B7280] font-sans">Max</div>
                    <div className="font-semibold text-[#B45309]">
                      {fieldStats.max.toFixed(selectedPlot.variable === 'zvort' ? 4 : 2)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="p-2.5 rounded-sm bg-[#ECEEF2] border border-[#A8B0BC] space-y-2">
              <div className="font-bold text-[#111827]">Peak Feature Locator (Pick &amp; Snap)</div>
              <p className="text-[#4B5563]">
                Automatically find global 3D maxima, drop a Pick marker, and center slices on the core:
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  onClick={() => onQueryPeak('dbz', true)}
                  className="px-2.5 py-1.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#1D4ED8] hover:text-white text-left font-medium"
                >
                  Locate Max Radar dBZ &amp; Snap Slices
                </button>
                <button
                  onClick={() => onQueryPeak('zvort', true)}
                  className="px-2.5 py-1.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#1D4ED8] hover:text-white text-left font-medium"
                >
                  Locate Max ZVort Core &amp; Snap Slices
                </button>
                <button
                  onClick={() => onQueryPeak('winterp', true)}
                  className="px-2.5 py-1.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#1D4ED8] hover:text-white text-left font-medium"
                >
                  Locate Peak Updraft (w) &amp; Snap Slices
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={onOpenPickLog}
                className="flex-1 py-1.5 px-2 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] font-semibold text-[#111827] flex items-center justify-center gap-1"
              >
                <Crosshair className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>Pick Log</span>
              </button>
              <button
                onClick={onOpenLineoutModal}
                className="flex-1 py-1.5 px-2 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] font-semibold text-[#111827] flex items-center justify-center gap-1"
              >
                <Ruler className="w-3.5 h-3.5 text-[#B45309]" />
                <span>Lineout 1D</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
