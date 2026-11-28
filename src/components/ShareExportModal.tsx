import { useEffect, useState } from 'react';
import { Camera, Check, Copy, Download, Link2, RefreshCw, X } from 'lucide-react';
import type { CM1Dataset, VariableMapping } from '../types/cm1';
import type { VisItPlot } from '../types/visit';
import { exportCM1ToNetCDF3 } from '../lib/netcdfWriter';

interface ShareExportModalProps {
  open: boolean;
  onClose: () => void;
  dataset: CM1Dataset | null;
  timestepIndex: number;
  plots: VisItPlot[];
  onLoadRemoteUrl: (url: string) => Promise<void>;
  onCaptureScreenshot: () => string | null;
  hasRawBuffer: boolean;
  onRemapVariables: (mapping: Partial<VariableMapping>) => Promise<void>;
}

export function ShareExportModal({
  open,
  onClose,
  dataset,
  timestepIndex,
  plots,
  onLoadRemoteUrl,
  onCaptureScreenshot,
  hasRawBuffer,
  onRemapVariables,
}: ShareExportModalProps) {
  const [remoteUrl, setRemoteUrl] = useState('');
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareLinkPreview, setShareLinkPreview] = useState<string | null>(null);

  const [qcVar, setQcVar] = useState(dataset?.mapping.qcVar ?? '');
  const [qiVar, setQiVar] = useState(dataset?.mapping.qiVar ?? '');
  const [dbzVar, setDbzVar] = useState(dataset?.mapping.dbzVar ?? '');
  const [vVar, setVVar] = useState(dataset?.mapping.vVar ?? '');

  useEffect(() => {
    if (!dataset) {
      setQcVar('');
      setQiVar('');
      setDbzVar('');
      setVVar('');
      return;
    }
    setQcVar(dataset.mapping.qcVar ?? '');
    setQiVar(dataset.mapping.qiVar ?? '');
    setDbzVar(dataset.mapping.dbzVar ?? '');
    setVVar(dataset.mapping.vVar ?? '');
  }, [dataset, open]);

  if (!open) return null;

  const vars3D = dataset ? dataset.availableVars.filter((v) => v.shape.length >= 3) : [];

  const handleLoadUrl = async () => {
    if (!remoteUrl.trim()) return;
    setLoadingUrl(true);
    setUrlError(null);
    try {
      await onLoadRemoteUrl(remoteUrl.trim());
      onClose();
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Failed to fetch remote .nc file.');
    } finally {
      setLoadingUrl(false);
    }
  };

  const handleExportNC = () => {
    if (!dataset) return;
    const bytes = exportCM1ToNetCDF3(dataset, [timestepIndex]);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/x-netcdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = dataset.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `${safeName}_t${Math.round(dataset.timesteps[timestepIndex]?.timeSec ?? 0)}s.nc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleScreenshot = () => {
    const dataUrl = onCaptureScreenshot();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `visitor3d_${Date.now()}.png`;
    a.click();
  };

  const handleCopyShareLink = async () => {
    const params = new URLSearchParams();
    if (remoteUrl.trim()) params.set('nc', remoteUrl.trim());
    const hasCloud = plots.some((p) => p.type === 'volume' && p.variable === 'qcqi' && p.visible);
    const hasDbz = plots.some((p) => p.type === 'volume' && p.variable === 'dbz' && p.visible);
    const hasVin = plots.some((p) => p.type === 'volume' && p.variable === 'vinterp' && p.visible);
    params.set('cloud', hasCloud ? '1' : '0');
    params.set('dbz', hasDbz ? '1' : '0');
    params.set('vin', hasVin ? '1' : '0');
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    setShareLinkPreview(url);
    if (copied) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-black/50 p-0 md:p-4 text-[#111827]">
      <div className="w-full md:max-w-xl max-h-[86dvh] bg-[#ECEEF2] border border-[#6B7280] rounded-t-2xl md:rounded-sm flex flex-col overflow-hidden shadow-2xl">
        <div className="md:hidden w-10 h-1.5 bg-[#9CA3AF] rounded-full mx-auto mt-2.5 shrink-0" />

        <div className="flex items-center justify-between px-5 py-3 bg-[#D8DCE3] border-b border-[#9CA3AF]">
          <div>
            <h2 className="text-sm font-bold text-[#111827]">
              Share, Export &amp; Variable Mapping
            </h2>
            <p className="text-xs text-[#374151]">
              Open shared .nc links or export NetCDF-3 / PNG frames
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-sm text-[#374151] hover:text-[#111827] hover:bg-white/60"
            aria-label="Close Share and Export dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto sci-scroll p-5 space-y-5">
          {/* Open Shared Remote .nc URL */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#111827]">
              Load Shared NetCDF (.nc) URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={remoteUrl}
                onChange={(e) => setRemoteUrl(e.target.value)}
                placeholder="https://example.org/cm1out_000012.nc"
                className="flex-1 bg-white border border-[#9CA3AF] rounded-sm px-3 py-2 text-xs text-[#111827] font-mono focus:outline-none focus:border-[#1D4ED8] min-h-[40px]"
              />
              <button
                onClick={handleLoadUrl}
                disabled={loadingUrl || !remoteUrl.trim()}
                className="px-4 py-2 text-xs font-semibold rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white whitespace-nowrap min-h-[40px]"
              >
                {loadingUrl ? 'Loading...' : 'Fetch .nc'}
              </button>
            </div>
            {urlError && <p className="text-xs text-rose-600">{urlError}</p>}
          </div>

          {dataset ? (
            <>
              {/* Export Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#CBD5E1]">
                <button
                  onClick={handleExportNC}
                  className="px-3.5 py-2 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs font-semibold text-[#111827] flex items-center justify-center gap-2 min-h-[40px]"
                >
                  <Download className="w-4 h-4 text-[#1D4ED8]" />
                  Export .nc File
                </button>
                <button
                  onClick={handleScreenshot}
                  className="px-3.5 py-2 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs font-semibold text-[#111827] flex items-center justify-center gap-2 min-h-[40px]"
                >
                  <Camera className="w-4 h-4 text-amber-600" />
                  Save PNG View
                </button>
                <button
                  onClick={handleCopyShareLink}
                  className="px-3.5 py-2 rounded-sm bg-white border border-[#9CA3AF] hover:bg-[#F3F4F6] text-xs font-semibold text-[#111827] flex items-center justify-center gap-2 min-h-[40px]"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4 text-[#15803D]" />
                      Link Copied
                    </>
                  ) : (
                    <>
                      <Link2 className="w-4 h-4 text-[#1D4ED8]" />
                      Copy View Link
                    </>
                  )}
                </button>
              </div>

              {shareLinkPreview && (
                <div className="flex items-center gap-2 bg-white border border-[#CBD5E1] rounded-sm px-2.5 py-1.5">
                  <Copy className="w-3.5 h-3.5 text-[#4B5563] shrink-0" />
                  <input
                    type="text"
                    readOnly
                    value={shareLinkPreview}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Shareable view URL"
                    className="flex-1 bg-transparent text-[11px] font-mono text-[#111827] focus:outline-none"
                  />
                </div>
              )}

              {/* CM1 Variable Mapping Inspector */}
              <div className="pt-3 border-t border-[#CBD5E1] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-[#111827]">
                      Detected NetCDF Variable Mapping
                    </h3>
                    <p className="text-[11px] text-[#374151]">
                      Format: {dataset.sourceType.toUpperCase()} · Grid {dataset.grid.nx}×{dataset.grid.ny}×{dataset.grid.nz}
                      {dataset.wasDownsampled && dataset.originalShape
                        ? ` (GPU-optimized from ${dataset.originalShape.join('×')})`
                        : ''}
                    </p>
                  </div>
                  {hasRawBuffer && (
                    <button
                      onClick={() =>
                        onRemapVariables({
                          qcVar: qcVar || null,
                          qiVar: qiVar || null,
                          dbzVar: dbzVar || null,
                          vVar: vVar || null,
                        })
                      }
                      className="px-3 py-1.5 rounded-sm bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs text-white font-semibold flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Apply Map
                    </button>
                  )}
                </div>

                {vars3D.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    {[
                      { label: 'Cloud Water (qc)', val: qcVar, set: setQcVar },
                      { label: 'Cloud Ice (qi)', val: qiVar, set: setQiVar },
                      { label: 'Reflectivity (dbz)', val: dbzVar, set: setDbzVar },
                      { label: 'Meridional Wind (vinterp)', val: vVar, set: setVVar },
                    ].map((f) => (
                      <label key={f.label} className="block space-y-1">
                        <span className="text-[11px] text-[#374151] font-medium">{f.label}</span>
                        <select
                          value={f.val}
                          disabled={!hasRawBuffer}
                          onChange={(e) => f.set(e.target.value)}
                          className="w-full bg-white border border-[#9CA3AF] rounded-sm px-2.5 py-2 text-xs font-mono text-[#111827] disabled:opacity-70"
                        >
                          <option value="">(None / Derived)</option>
                          {vars3D.map((v) => (
                            <option key={v.name} value={v.name}>
                              {v.name} [{v.shape.join('×')}]
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="pt-3 border-t border-[#CBD5E1] text-xs text-[#4B5563]">
              Open a CM1 NetCDF (.nc) dataset or load a remote URL above to enable NetCDF-3 export, PNG capture, view links, and variable remapping.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
