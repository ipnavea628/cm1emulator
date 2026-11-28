import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Plus, RotateCcw, Save, Trash2, Upload, Download, X } from 'lucide-react';
import type { ColorControlPoint, ColorTable, OpacityControlPoint } from '../types/visit';
import { colorTableToCssGradient } from '../lib/colorTables';

interface ColorTableEditorProps {
  open: boolean;
  onClose: () => void;
  colorTables: ColorTable[];
  activeTableId: string;
  onSelectTable: (id: string) => void;
  onSaveTable: (table: ColorTable) => void;
  onDeleteTable: (id: string) => void;
  onApplyToSelectedPlot?: (tableId: string) => void;
}

export function ColorTableEditor({
  open,
  onClose,
  colorTables,
  activeTableId,
  onSelectTable,
  onSaveTable,
  onDeleteTable,
  onApplyToSelectedPlot,
}: ColorTableEditorProps) {
  const active = useMemo(
    () => colorTables.find((t) => t.id === activeTableId) ?? colorTables[0],
    [colorTables, activeTableId]
  );

  const [draft, setDraft] = useState<ColorTable>(() => structuredClone(active));
  const [selectedPointId, setSelectedPointId] = useState<string>(
    active.points[0]?.id ?? ''
  );
  const [selectedAlphaId, setSelectedAlphaId] = useState<string>(
    active.opacityPoints[0]?.id ?? ''
  );
  const [draggingStopId, setDraggingStopId] = useState<string | null>(null);
  const [draggingAlphaId, setDraggingAlphaId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const gradBarRef = useRef<HTMLDivElement>(null);
  const alphaSvgRef = useRef<SVGSVGElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const cloned = structuredClone(active);
    setDraft(cloned);
    setSelectedPointId(cloned.points[0]?.id ?? '');
    setSelectedAlphaId(cloned.opacityPoints[0]?.id ?? '');
  }, [open, activeTableId, active]);

  const selectPalette = (tbl: ColorTable) => {
    onSelectTable(tbl.id);
    const cloned = structuredClone(tbl);
    setDraft(cloned);
    setSelectedPointId(cloned.points[0]?.id ?? '');
    setSelectedAlphaId(cloned.opacityPoints[0]?.id ?? '');
  };

  if (!open) return null;

  const gradientCss = colorTableToCssGradient(draft, false);

  const selectedPoint =
    draft.points.find((p) => p.id === selectedPointId) ?? draft.points[0];
  const selectedAlpha =
    draft.opacityPoints.find((p) => p.id === selectedAlphaId) ??
    draft.opacityPoints[0];

  const handleGradPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gradBarRef.current) return;
    if ((e.target as HTMLElement).dataset.stopId) return;
    const rect = gradBarRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const newStop: ColorControlPoint = {
      id: `pt_${Date.now()}`,
      pos: Number(pos.toFixed(3)),
      color: selectedPoint?.color ?? '#1D4ED8',
    };
    const next = {
      ...draft,
      points: [...draft.points, newStop].sort((a, b) => a.pos - b.pos),
    };
    setDraft(next);
    setSelectedPointId(newStop.id);
    if (!draft.isBuiltIn) onSaveTable(next);
  };

  const handleGradPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingStopId || !gradBarRef.current) return;
    const rect = gradBarRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const next = {
      ...draft,
      points: draft.points.map((p) =>
        p.id === draggingStopId ? { ...p, pos: Number(pos.toFixed(3)) } : p
      ),
    };
    setDraft(next);
  };

  const finishStopDrag = () => {
    if (draggingStopId) {
      setDraggingStopId(null);
      if (!draft.isBuiltIn) onSaveTable(draft);
    }
  };

  const handleAlphaPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingAlphaId || !alphaSvgRef.current) return;
    const rect = alphaSvgRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const alpha = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    const next = {
      ...draft,
      opacityPoints: draft.opacityPoints.map((op) =>
        op.id === draggingAlphaId
          ? { ...op, pos: Number(pos.toFixed(3)), alpha: Number(alpha.toFixed(2)) }
          : op
      ),
    };
    setDraft(next);
  };

  const handleAlphaDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!alphaSvgRef.current) return;
    const rect = alphaSvgRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const alpha = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    const node: OpacityControlPoint = {
      id: `op_${Date.now()}`,
      pos: Number(pos.toFixed(3)),
      alpha: Number(alpha.toFixed(2)),
    };
    const next = {
      ...draft,
      opacityPoints: [...draft.opacityPoints, node].sort((a, b) => a.pos - b.pos),
    };
    setDraft(next);
    setSelectedAlphaId(node.id);
    if (!draft.isBuiltIn) onSaveTable(next);
  };

  const handleCreateCustomFromDraft = (customName?: string) => {
    const newId = `custom_${Date.now()}`;
    const copy: ColorTable = {
      ...structuredClone(draft),
      id: newId,
      name: customName || `${draft.name} (Custom)`,
      isBuiltIn: false,
    };
    onSaveTable(copy);
    onSelectTable(newId);
    setDraft(copy);
    onApplyToSelectedPlot?.(newId);
  };

  const handleReverseStops = () => {
    const next = {
      ...draft,
      points: draft.points
        .map((p) => ({ ...p, pos: Number((1 - p.pos).toFixed(3)) }))
        .sort((a, b) => a.pos - b.pos),
    };
    setDraft(next);
    if (!draft.isBuiltIn) onSaveTable(next);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.ct.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const finishAlphaDrag = () => {
    if (draggingAlphaId) {
      setDraggingAlphaId(null);
      if (!draft.isBuiltIn) onSaveTable(draft);
    }
  };

  const handleImportJson = async (file: File) => {
    setImportError(null);
    try {
      const parsed = JSON.parse(await file.text()) as ColorTable;
      if (!parsed.points || !Array.isArray(parsed.points) || parsed.points.length < 2) {
        setImportError('Invalid palette JSON: expected a points array with at least 2 color stops.');
        return;
      }
      const newTbl: ColorTable = {
        ...parsed,
        id: `custom_${Date.now()}`,
        isBuiltIn: false,
        name: parsed.name || file.name.replace(/\.json$/i, ''),
        opacityPoints: parsed.opacityPoints ?? draft.opacityPoints,
      };
      onSaveTable(newTbl);
      selectPalette(newTbl);
    } catch {
      setImportError('Unable to parse palette JSON file.');
    }
  };

  const sortedAlpha = [...draft.opacityPoints].sort((a, b) => a.pos - b.pos);
  const alphaPath = sortedAlpha
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.pos * 100} ${(1 - p.alpha) * 100}`)
    .join(' ');

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 p-0 md:p-4 text-[#111827]">
      <div className="w-full md:max-w-4xl max-h-[90dvh] bg-[#ECEEF2] border border-[#6B7280] rounded-t-2xl md:rounded-sm flex flex-col overflow-hidden shadow-2xl">
        <div className="md:hidden w-10 h-1 bg-[#9CA3AF] rounded-full mx-auto mt-2.5 shrink-0" />

        {/* VisIt Dialog Title Bar */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#D8DCE3] border-b border-[#9CA3AF] shrink-0">
          <div>
            <h2 className="text-sm font-bold text-[#111827]">
              Color Tables — VisItor 3D Palette &amp; Transfer Function Editor
            </h2>
            <p className="text-[11px] text-[#374151]">
              Create custom palettes, edit RGB control points &amp; volume opacity curves in real time
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-sm text-[#374151] hover:text-[#111827] hover:bg-white/60"
            aria-label="Close Color Table Editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-column VisIt Color Table Body */}
        <div className="flex-1 overflow-y-auto sci-scroll grid grid-cols-1 md:grid-cols-12">
          {/* Left: Color Table List */}
          <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#A8B0BC] p-3 space-y-2.5 bg-[#E4E7ED]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#374151]">Color Tables</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleCreateCustomFromDraft(`Custom Palette ${colorTables.filter((t) => !t.isBuiltIn).length + 1}`)}
                  className="px-2 py-1 text-[11px] font-semibold rounded-sm bg-[#1D4ED8] text-white hover:bg-[#1E40AF] flex items-center gap-1"
                  title="Create new custom palette"
                >
                  <Plus className="w-3 h-3" />
                  New
                </button>
                <input
                  ref={importRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportJson(f);
                    e.target.value = '';
                  }}
                />
                <button
                  onClick={() => importRef.current?.click()}
                  className="p-1.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-[#111827]"
                  title="Import .ct.json palette"
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {importError && (
              <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-300 rounded-sm px-2 py-1">
                {importError}
              </p>
            )}

            <div className="space-y-1 max-h-48 md:max-h-[340px] overflow-y-auto sci-scroll pr-1">
              {colorTables.map((tbl) => {
                const isSel = tbl.id === draft.id;
                return (
                  <button
                    key={tbl.id}
                    onClick={() => selectPalette(tbl)}
                    className={`w-full text-left p-2 rounded-sm border transition-colors ${
                      isSel
                        ? 'bg-[#1D4ED8] border-[#1E40AF] text-white'
                        : 'bg-white border-[#9CA3AF] hover:bg-[#F3F4F6] text-[#111827]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold truncate">
                        {tbl.name}
                      </span>
                      <span
                        className={`text-[10px] font-mono shrink-0 ${
                          isSel ? 'text-blue-100' : 'text-[#6B7280]'
                        }`}
                      >
                        {tbl.isBuiltIn ? 'Built-in' : 'Custom'}
                      </span>
                    </div>
                    <div
                      className="h-2.5 w-full rounded-xs border border-black/25"
                      style={{ background: colorTableToCssGradient(tbl, false) }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Control Points & Opacity Editor */}
          <div className="md:col-span-8 p-4 space-y-4 bg-[#ECEEF2]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <label className="text-xs font-semibold text-[#374151] shrink-0">Name:</label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => {
                    const next = { ...draft, name: e.target.value };
                    setDraft(next);
                    if (!draft.isBuiltIn) onSaveTable(next);
                  }}
                  className="flex-1 bg-white border border-[#9CA3AF] rounded-sm px-2.5 py-1.5 text-xs text-[#111827] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center p-0.5 bg-white border border-[#9CA3AF] rounded-sm">
                  {(['continuous', 'discrete'] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => {
                        const next = { ...draft, mode };
                        setDraft(next);
                        if (!draft.isBuiltIn) onSaveTable(next);
                      }}
                      className={`px-2.5 py-1 text-[11px] rounded-xs capitalize ${
                        draft.mode === mode
                          ? 'bg-[#1D4ED8] text-white font-semibold'
                          : 'text-[#374151] hover:bg-[#E5E7EB]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                {draft.mode === 'discrete' && (
                  <label className="flex items-center gap-1.5 text-[11px] text-[#374151]">
                    <span>Bands</span>
                    <input
                      type="number"
                      min={3}
                      max={32}
                      value={draft.discreteSteps}
                      onChange={(e) => {
                        const val = Math.max(3, Math.min(32, Number(e.target.value) || 8));
                        const next = { ...draft, discreteSteps: val };
                        setDraft(next);
                        if (!draft.isBuiltIn) onSaveTable(next);
                      }}
                      className="w-12 bg-white border border-[#9CA3AF] rounded-sm px-1.5 py-1 text-xs font-mono text-[#111827]"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Interactive Gradient Color Stops Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#374151]">
                <span>Color Control Points (click gradient to add, drag stops to shift)</span>
                <button
                  onClick={handleReverseStops}
                  className="text-[#1D4ED8] hover:underline font-semibold flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reverse
                </button>
              </div>

              <div
                ref={gradBarRef}
                onPointerDown={handleGradPointerDown}
                onPointerMove={handleGradPointerMove}
                onPointerUp={finishStopDrag}
                onPointerLeave={finishStopDrag}
                className="relative h-10 rounded-sm border border-[#6B7280] cursor-crosshair select-none touch-none"
                style={{ background: gradientCss }}
              >
                {draft.points.map((pt) => {
                  const isSel = pt.id === selectedPoint?.id;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      data-stop-id={pt.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedPointId(pt.id);
                        setDraggingStopId(pt.id);
                      }}
                      style={{
                        left: `${pt.pos * 100}%`,
                        backgroundColor: pt.color,
                      }}
                      className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-7 rounded-xs border-2 shadow-md cursor-ew-resize ${
                        isSel ? 'border-white ring-2 ring-[#1D4ED8] z-10' : 'border-[#111827]'
                      }`}
                      title={`Stop at ${Math.round(pt.pos * 100)}%: ${pt.color}`}
                    />
                  );
                })}
              </div>

              {selectedPoint && (
                <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-sm bg-white border border-[#9CA3AF] text-xs">
                  <label className="flex items-center gap-2">
                    <span className="text-[#374151]">Color:</span>
                    <input
                      type="color"
                      value={selectedPoint.color}
                      onChange={(e) => {
                        const next = {
                          ...draft,
                          points: draft.points.map((p) =>
                            p.id === selectedPoint.id ? { ...p, color: e.target.value } : p
                          ),
                        };
                        setDraft(next);
                        if (!draft.isBuiltIn) onSaveTable(next);
                      }}
                      className="w-8 h-7 rounded-xs bg-transparent border border-[#9CA3AF] cursor-pointer"
                    />
                    <span className="font-mono text-[#111827]">{selectedPoint.color}</span>
                  </label>

                  <label className="flex items-center gap-2">
                    <span className="text-[#374151]">Position:</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={Math.round(selectedPoint.pos * 100)}
                      onChange={(e) => {
                        const p = Math.max(0, Math.min(100, Number(e.target.value))) / 100;
                        const next = {
                          ...draft,
                          points: draft.points.map((pt) =>
                            pt.id === selectedPoint.id ? { ...pt, pos: p } : pt
                          ),
                        };
                        setDraft(next);
                        if (!draft.isBuiltIn) onSaveTable(next);
                      }}
                      className="w-16 bg-white border border-[#9CA3AF] rounded-sm px-2 py-1 font-mono text-[#111827]"
                    />
                    <span className="text-[#374151]">%</span>
                  </label>

                  <button
                    disabled={draft.points.length <= 2}
                    onClick={() => {
                      if (draft.points.length <= 2) return;
                      const remaining = draft.points.filter(
                        (p) => p.id !== selectedPoint.id
                      );
                      const next = { ...draft, points: remaining };
                      setDraft(next);
                      setSelectedPointId(remaining[0].id);
                      if (!draft.isBuiltIn) onSaveTable(next);
                    }}
                    className="ml-auto px-2.5 py-1 rounded-sm bg-[#E5E7EB] hover:bg-rose-100 disabled:opacity-40 text-[#111827] hover:text-rose-700 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Stop
                  </button>
                </div>
              )}
            </div>

            {/* Volume Opacity Transfer Curve */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#374151]">
                <span>Volume Opacity Transfer Curve (double-click to add node, drag to shape)</span>
                {selectedAlpha && draft.opacityPoints.length > 2 && (
                  <button
                    onClick={() => {
                      const rem = draft.opacityPoints.filter(
                        (o) => o.id !== selectedAlpha.id
                      );
                      const next = { ...draft, opacityPoints: rem };
                      setDraft(next);
                      setSelectedAlphaId(rem[0].id);
                      if (!draft.isBuiltIn) onSaveTable(next);
                    }}
                    className="text-rose-600 hover:underline font-medium"
                  >
                    Delete Node
                  </button>
                )}
              </div>

              <div className="relative h-28 rounded-sm border border-[#9CA3AF] bg-white overflow-hidden shadow-inner">
                <svg
                  ref={alphaSvgRef}
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  onDoubleClick={handleAlphaDoubleClick}
                  onPointerMove={handleAlphaPointerMove}
                  onPointerUp={finishAlphaDrag}
                  onPointerLeave={finishAlphaDrag}
                  className="w-full h-full touch-none cursor-crosshair"
                >
                  <line x1="0" y1="50" x2="100" y2="50" stroke="#E5E7EB" strokeDasharray="2 2" />
                  <line x1="50" y1="0" x2="50" y2="100" stroke="#E5E7EB" strokeDasharray="2 2" />
                  <path
                    d={`${alphaPath} L 100 100 L 0 100 Z`}
                    fill="rgba(29, 78, 216, 0.14)"
                  />
                  <path d={alphaPath} fill="none" stroke="#1D4ED8" strokeWidth="1.5" />
                  {sortedAlpha.map((op) => (
                    <circle
                      key={op.id}
                      cx={op.pos * 100}
                      cy={(1 - op.alpha) * 100}
                      r={op.id === selectedAlpha?.id ? 2.8 : 2.1}
                      fill={op.id === selectedAlpha?.id ? '#111827' : '#1D4ED8'}
                      stroke="#FFFFFF"
                      strokeWidth="0.7"
                      className="cursor-move"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedAlphaId(op.id);
                        setDraggingAlphaId(op.id);
                      }}
                    />
                  ))}
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-[#D8DCE3] border-t border-[#9CA3AF] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportJson}
              className="px-3 py-1.5 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs text-[#111827] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export .ct.json
            </button>
            {!draft.isBuiltIn && (
              <button
                onClick={() => {
                  const fallback = colorTables.find((t) => t.id !== draft.id) ?? colorTables[0];
                  onDeleteTable(draft.id);
                  if (fallback) selectPalette(fallback);
                }}
                className="px-3 py-1.5 rounded-sm bg-rose-50 border border-rose-300 hover:bg-rose-100 text-xs text-rose-700 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Custom
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {draft.isBuiltIn ? (
              <button
                onClick={() => handleCreateCustomFromDraft()}
                className="px-4 py-2 rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                Save as Custom Palette &amp; Apply
              </button>
            ) : (
              <button
                onClick={() => {
                  onSaveTable(draft);
                  onApplyToSelectedPlot?.(draft.id);
                  onClose();
                }}
                className="px-4 py-2 rounded-sm bg-[#15803D] hover:bg-[#166534] text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                Save &amp; Apply to Active Plot
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
