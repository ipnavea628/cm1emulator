import { useState } from 'react';
import { Crosshair, Download, MapPin, Trash2, X } from 'lucide-react';
import type { LineoutSegment, PickRecord } from '../types/visit';

interface LineoutModalProps {
  lineout: LineoutSegment | null;
  picks: PickRecord[];
  openLineout: boolean;
  openPickLog: boolean;
  hasDataset?: boolean;
  onActivateLineoutTool?: () => void;
  onSampleDefaultLineout?: () => void;
  onCloseLineout: () => void;
  onClosePickLog: () => void;
  onClearLineout: () => void;
  onClearPicks: () => void;
  onSnapSlicesToPick?: (pick: PickRecord) => void;
  onPinPickAsMarker?: (pick: PickRecord) => void;
}

type LineoutVarKey = 'dbz' | 'qcqi' | 'vinterp' | 'winterp' | 'zvort' | 'helicity';

export function LineoutModal({
  lineout,
  picks,
  openLineout,
  openPickLog,
  hasDataset = true,
  onActivateLineoutTool,
  onSampleDefaultLineout,
  onCloseLineout,
  onClosePickLog,
  onClearLineout,
  onClearPicks,
  onSnapSlicesToPick,
  onPinPickAsMarker,
}: LineoutModalProps) {
  const [lineVar, setLineVar] = useState<LineoutVarKey>('dbz');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const exportLineoutCSV = () => {
    if (!lineout) return;
    const header =
      'dist_km,x_km,y_km,z_km,qcqi_gkg,dbz,uinterp_ms,vinterp_ms,winterp_ms,windspeed_ms,zvort_s1,helicity_ms2';
    const rows = lineout.samples.map((s) =>
      [
        s.distKm.toFixed(3),
        s.xKm.toFixed(3),
        s.yKm.toFixed(3),
        s.zKm.toFixed(3),
        s.qcqi.toFixed(4),
        s.dbz.toFixed(2),
        s.uinterp.toFixed(2),
        s.vinterp.toFixed(2),
        s.winterp.toFixed(2),
        s.windSpeed.toFixed(2),
        s.zvort.toFixed(5),
        s.helicity.toFixed(4),
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `visit_lineout_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const decimals = lineVar === 'zvort' ? 4 : lineVar === 'helicity' ? 3 : 2;

  return (
    <>
      {openLineout && !lineout && (
        <div className="fixed bottom-16 md:bottom-6 right-4 z-40 w-[min(420px,92vw)] bg-[#ECEEF2] border border-[#6B7280] rounded-sm shadow-2xl overflow-hidden text-[#111827]">
          <div className="flex items-center justify-between px-3 py-2 bg-[#D8DCE3] border-b border-[#9CA3AF]">
            <h3 className="text-xs font-bold text-[#111827]">
              VisItor 3D Lineout — 1D Transect Profile
            </h3>
            <button
              onClick={onCloseLineout}
              className="p-1 rounded-sm text-[#374151] hover:bg-white"
              aria-label="Close Lineout modal"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="p-3.5 space-y-3 text-xs text-[#374151]">
            <p>
              {hasDataset
                ? 'Select two points inside the 3D volume in Lineout mode to plot 1D dBZ, cloud water, wind, and vorticity profiles along the transect.'
                : 'Load a CM1 NetCDF dataset first, then pick two points inside the 3D volume to sample a 1D transect.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {hasDataset && onActivateLineoutTool && (
                <button
                  onClick={() => {
                    onActivateLineoutTool();
                    onCloseLineout();
                  }}
                  className="px-3 py-1.5 rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold"
                >
                  Activate Lineout Tool
                </button>
              )}
              {hasDataset && onSampleDefaultLineout && (
                <button
                  onClick={onSampleDefaultLineout}
                  className="px-3 py-1.5 rounded-sm bg-white hover:bg-[#F3F4F6] border border-[#9CA3AF] text-[#111827] font-semibold"
                >
                  Sample Centerline Transect
                </button>
              )}
              <button
                onClick={onCloseLineout}
                className="px-3 py-1.5 rounded-sm bg-[#E5E7EB] hover:bg-[#D1D5DB] text-[#111827] ml-auto"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {openLineout && lineout && (
        <div className="fixed bottom-16 md:bottom-6 right-4 z-40 w-[min(480px,92vw)] bg-[#ECEEF2] border border-[#6B7280] rounded-sm shadow-2xl overflow-hidden text-[#111827]">
          <div className="flex items-center justify-between px-3 py-2 bg-[#D8DCE3] border-b border-[#9CA3AF]">
            <div>
              <h3 className="text-xs font-bold text-[#111827]">
                VisItor 3D Lineout — 1D Transect Profile
              </h3>
              <p className="text-[10px] font-mono text-[#374151]">
                ({lineout.startKm.map((v) => v.toFixed(1)).join(', ')}) → (
                {lineout.endKm.map((v) => v.toFixed(1)).join(', ')}) km
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={exportLineoutCSV}
                className="p-1.5 rounded-sm text-[#374151] hover:bg-white border border-transparent hover:border-[#9CA3AF]"
                title="Download CSV"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onClearLineout}
                className="p-1.5 rounded-sm text-[#374151] hover:bg-white border border-transparent hover:border-[#9CA3AF]"
                title="Clear Lineout"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onCloseLineout}
                className="p-1.5 rounded-sm text-[#374151] hover:bg-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1 bg-white p-0.5 rounded-sm border border-[#9CA3AF]">
              {(
                [
                  ['dbz', 'dBZ'],
                  ['qcqi', 'qc+qi'],
                  ['vinterp', 'vinterp'],
                  ['winterp', 'winterp'],
                  ['zvort', 'zvort'],
                  ['helicity', 'w*zvort'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setLineVar(k)}
                  className={`flex-1 min-w-[60px] py-1 text-[11px] font-mono rounded-xs ${
                    lineVar === k
                      ? 'bg-[#1D4ED8] text-white font-semibold'
                      : 'text-[#374151] hover:bg-[#E5E7EB]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {(() => {
              const vals = lineout.samples.map((s) => s[lineVar]);
              const minV = Math.min(...vals);
              const maxV = Math.max(...vals);
              const spanV = Math.max(1e-4, maxV - minV);
              const maxDist = lineout.samples[lineout.samples.length - 1]?.distKm || 1;
              const path = lineout.samples
                .map((s, idx) => {
                  const x = 10 + (s.distKm / maxDist) * 280;
                  const y = 108 - ((s[lineVar] - minV) / spanV) * 92;
                  return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                })
                .join(' ');
              const hovered = hoverIdx !== null ? lineout.samples[hoverIdx] : null;

              return (
                <div className="space-y-1.5">
                  <svg
                    viewBox="0 0 300 120"
                    className="w-full h-36 bg-white border border-[#9CA3AF] rounded-sm cursor-crosshair shadow-inner"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const idx = Math.min(
                        lineout.samples.length - 1,
                        Math.round(relX * (lineout.samples.length - 1))
                      );
                      setHoverIdx(idx);
                    }}
                    onMouseLeave={() => setHoverIdx(null)}
                  >
                    <line x1="10" y1="16" x2="290" y2="16" stroke="#E5E7EB" strokeDasharray="2 2" />
                    <line x1="10" y1="62" x2="290" y2="62" stroke="#E5E7EB" strokeDasharray="2 2" />
                    <line x1="10" y1="108" x2="290" y2="108" stroke="#CBD5E1" />
                    <path d={path} fill="none" stroke="#1D4ED8" strokeWidth="2" />
                    {hovered && hoverIdx !== null && (
                      <circle
                        cx={10 + (hovered.distKm / maxDist) * 280}
                        cy={108 - ((hovered[lineVar] - minV) / spanV) * 92}
                        r="3.5"
                        fill="#D97706"
                      />
                    )}
                  </svg>
                  <div className="flex justify-between text-[11px] font-mono text-[#374151]">
                    <span>
                      Min: {minV.toFixed(decimals)} · Max: {maxV.toFixed(decimals)}
                    </span>
                    <span className="text-[#1D4ED8] font-semibold">
                      {hovered
                        ? `d=${hovered.distKm.toFixed(1)} km · val=${hovered[lineVar].toFixed(decimals)}`
                        : `Span: ${maxDist.toFixed(1)} km`}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {openPickLog && (
        <div className="fixed top-14 right-4 z-40 w-[min(390px,92vw)] bg-[#ECEEF2] border border-[#6B7280] rounded-sm shadow-2xl overflow-hidden text-[#111827]">
          <div className="flex items-center justify-between px-3 py-2 bg-[#D8DCE3] border-b border-[#9CA3AF]">
            <h3 className="text-xs font-bold text-[#111827]">
              VisItor 3D Pick Output ({picks.length})
            </h3>
            <div className="flex items-center gap-1">
              <button
                onClick={onClearPicks}
                className="p-1 rounded-sm text-[#374151] hover:bg-white"
                title="Clear Picks"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onClosePickLog}
                className="p-1 rounded-sm text-[#374151] hover:bg-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto sci-scroll divide-y divide-[#CBD5E1] bg-white">
            {picks.length === 0 ? (
              <p className="p-3 text-xs text-[#4B5563]">
                Click or tap on any slice plane or isosurface in Pick mode to record node coordinates and CM1 diagnostics.
              </p>
            ) : (
              picks.map((p) => (
                <div key={p.id} className="p-2.5 text-[11px] font-mono space-y-1">
                  <div className="flex justify-between items-center text-[#1D4ED8] font-semibold">
                    <span>
                      Zone ({p.i}, {p.j}, {p.k})
                    </span>
                    <span className="text-[#4B5563] font-normal">
                      ({p.xKm.toFixed(1)}, {p.yKm.toFixed(1)}, {p.zKm.toFixed(1)}) km
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[#111827]">
                    <span>qc+qi: {p.qcqi.toFixed(2)}</span>
                    <span>dBZ: {p.dbz.toFixed(1)}</span>
                    <span>v: {p.vinterp.toFixed(1)} m/s</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5 text-[#374151]">
                    <span className="truncate">
                      zvort: {p.zvort.toFixed(4)} s^-1 · UH: {p.helicity.toFixed(2)}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {onPinPickAsMarker && (
                        <button
                          onClick={() => onPinPickAsMarker(p)}
                          className="px-2 py-0.5 rounded-sm bg-[#D97706] hover:bg-[#B45309] text-white font-sans font-semibold text-[10px] flex items-center gap-1"
                          title="Place a floating 3D annotation marker at this pick"
                        >
                          <MapPin className="w-2.5 h-2.5" />
                          Pin Marker
                        </button>
                      )}
                      {onSnapSlicesToPick && (
                        <button
                          onClick={() => onSnapSlicesToPick(p)}
                          className="px-2 py-0.5 rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-sans font-semibold text-[10px] flex items-center gap-1"
                          title="Center XY/XZ/YZ Pseudocolor slices at this pick"
                        >
                          <Crosshair className="w-2.5 h-2.5" />
                          Snap Slices
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}
