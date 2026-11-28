import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Play, Save, Upload } from 'lucide-react';
import type { SoundingProfile } from '../../types/cm1';
import type { DownloadedVirtualFile } from '../../types/os';
import {
  SOUNDING_PRESETS,
  exportToCM1InputSounding,
  getPresetSounding,
  parseSoundingFile,
} from '../../lib/soundingParser';
import { SkewTHodograph } from '../SkewTHodograph';

interface SharpVueAppProps {
  soundingText: string;
  sharppyText: string;
  downloadedSoundings: DownloadedVirtualFile[];
  onSaveInputSounding: (cm1Text: string) => void;
  onSaveSharppyObs: (rawText: string) => void;
  onRunInShell: () => void;
}

export function SharpVueApp({
  soundingText,
  sharppyText,
  downloadedSoundings,
  onSaveInputSounding,
  onSaveSharppyObs,
  onRunInShell,
}: SharpVueAppProps) {
  const [sourceMode, setSourceMode] = useState<'cm1' | 'sharppy'>('cm1');
  const [draftText, setDraftText] = useState(soundingText);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftText(sourceMode === 'cm1' ? soundingText : sharppyText);
  }, [sourceMode, soundingText, sharppyText]);

  const { parsedProfile, parseError } = useMemo<{
    parsedProfile: SoundingProfile;
    parseError: string | null;
  }>(() => {
    try {
      const p = parseSoundingFile(
        draftText,
        sourceMode === 'sharppy' ? 'sharppy_obs.txt' : 'input_sounding'
      );
      return { parsedProfile: p, parseError: null };
    } catch (err) {
      return {
        parsedProfile: getPresetSounding('moore-ef5'),
        parseError: err instanceof Error ? err.message : 'Unable to parse sounding.',
      };
    }
  }, [draftText, sourceMode]);

  const idx = parsedProfile.indices;

  const showSaved = (msg: string) => {
    setSavedMsg(msg);
    window.setTimeout(() => setSavedMsg(null), 2400);
  };

  return (
    <div className="h-full flex flex-col bg-[#181A1F] text-zinc-200 overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-3.5 py-2 border-b border-white/10 bg-[#20232A] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-0.5 rounded bg-[#14161A] border border-white/10">
            <button
              onClick={() => setSourceMode('cm1')}
              className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                sourceMode === 'cm1'
                  ? 'bg-[#0078D4] text-white font-semibold'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              CM1 input_sounding
            </button>
            <button
              onClick={() => setSourceMode('sharppy')}
              className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                sourceMode === 'sharppy'
                  ? 'bg-[#0078D4] text-white font-semibold'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              SHARPpy %RAW%
            </button>
          </div>

          <select
            aria-label="Load sounding preset"
            value=""
            onChange={(e) => {
              const p = SOUNDING_PRESETS.find((x) => x.id === e.target.value);
              if (p) {
                setSourceMode('cm1');
                setDraftText(p.rawCM1);
                onSaveInputSounding(p.rawCM1);
                showSaved(`Replaced with ${p.label}`);
              }
            }}
            className="px-2.5 py-1.5 rounded bg-[#070A10] border border-slate-700 text-xs text-slate-200"
          >
            <option value="" disabled>
              Load Preset Sounding...
            </option>
            {SOUNDING_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          {downloadedSoundings.length > 0 && (
            <select
              aria-label="Replace with downloaded sounding"
              value=""
              onChange={(e) => {
                const df = downloadedSoundings.find((d) => d.id === e.target.value);
                if (!df) return;
                if (df.kind === 'sharppy') {
                  setSourceMode('sharppy');
                  setDraftText(df.content);
                  onSaveSharppyObs(df.content);
                  try {
                    const parsed = parseSoundingFile(df.content, df.name);
                    onSaveInputSounding(exportToCM1InputSounding(parsed));
                  } catch {
                    // user can inspect parse error in SHARPvue
                  }
                } else {
                  setSourceMode('cm1');
                  setDraftText(df.content);
                  onSaveInputSounding(df.content);
                }
                showSaved(`Replaced current sounding with ${df.name}`);
              }}
              className="px-2.5 py-1.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200"
            >
              <option value="" disabled>
                Replace with Downloaded ({downloadedSoundings.length})...
              </option>
              {downloadedSoundings.map((df) => (
                <option key={df.id} value={df.id}>
                  {df.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {savedMsg && (
            <span className="text-[11px] text-emerald-300 font-medium flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {savedMsg}
            </span>
          )}
          <input
            ref={uploadRef}
            type="file"
            accept=".txt,.snd,*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const txt = await f.text();
              setDraftText(txt);
              if (/%RAW%/i.test(txt)) {
                setSourceMode('sharppy');
                onSaveSharppyObs(txt);
              } else {
                setSourceMode('cm1');
                onSaveInputSounding(txt);
              }
              showSaved(`Loaded ${f.name}`);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => uploadRef.current?.click()}
            className="min-h-[34px] px-2.5 py-1 rounded bg-[#2B2F38] hover:bg-[#363B46] text-xs text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-sky-400" />
            <span>Import File</span>
          </button>

          <button
            onClick={() => {
              if (sourceMode === 'sharppy') {
                onSaveSharppyObs(draftText);
              }
              const cm1Out = exportToCM1InputSounding(parsedProfile);
              onSaveInputSounding(cm1Out);
              showSaved('Saved to run\\input_sounding');
            }}
            className="min-h-[34px] px-2.5 py-1 rounded bg-emerald-600/20 border border-emerald-500/40 hover:bg-emerald-600/30 text-xs font-medium text-emerald-200 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save to input_sounding</span>
          </button>

          <button
            onClick={() => {
              const cm1Out = exportToCM1InputSounding(parsedProfile);
              onSaveInputSounding(cm1Out);
              onRunInShell();
            }}
            className="min-h-[34px] px-3 py-1 rounded bg-[#0078D4] hover:bg-[#106EBE] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Save &amp; Run</span>
          </button>
        </div>
      </div>

      {/* Main Split: Left Skew-T + Hodograph + Indices, Right Raw Sounding Editor */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        <div className="lg:col-span-8 flex flex-col min-h-0 overflow-y-auto sci-scroll p-3 space-y-3 border-b lg:border-b-0 lg:border-r border-slate-800">
          {/* Thermodynamic & Kinematic Readouts */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 bg-[#0D131F] border border-slate-800 rounded p-2.5 text-xs font-mono">
            <div>
              <div className="text-[10px] font-sans text-slate-400">SBCAPE</div>
              <div className="font-semibold text-rose-300">{Math.round(idx.sbcape)} J/kg</div>
            </div>
            <div>
              <div className="text-[10px] font-sans text-slate-400">SBCIN</div>
              <div className="font-semibold text-amber-300">{Math.round(idx.sbcin)} J/kg</div>
            </div>
            <div>
              <div className="text-[10px] font-sans text-slate-400">LCL / LFC</div>
              <div className="font-semibold text-slate-100">
                {Math.round(idx.lclM)} / {idx.lfcM ? Math.round(idx.lfcM) : '—'} m
              </div>
            </div>
            <div>
              <div className="text-[10px] font-sans text-slate-400">0–6 km Shear</div>
              <div className="font-semibold text-cyan-300">{idx.shear06Ms.toFixed(1)} m/s</div>
            </div>
            <div>
              <div className="text-[10px] font-sans text-slate-400">0–3 km SRH</div>
              <div className="font-semibold text-emerald-300">{Math.round(idx.srh03)} m²/s²</div>
            </div>
            <div>
              <div className="text-[10px] font-sans text-slate-400">STP</div>
              <div className="font-semibold text-violet-300">{idx.stp.toFixed(2)}</div>
            </div>
          </div>

          {parseError && (
            <div className="px-3 py-2 rounded bg-rose-950/60 border border-rose-500/40 text-xs font-mono text-rose-200">
              {parseError}
            </div>
          )}

          {/* Interactive Skew-T & Hodograph */}
          <div className="flex-1 min-h-[260px]">
            <SkewTHodograph sounding={parsedProfile} />
          </div>
        </div>

        {/* Raw Sounding Text Editor */}
        <div className="lg:col-span-4 flex flex-col min-h-[220px] lg:min-h-0 bg-[#060910]">
          <div className="px-3 py-2 border-b border-slate-800 bg-[#0D131F] text-[11px] font-mono text-slate-300 flex items-center justify-between">
            <span>
              {sourceMode === 'sharppy'
                ? 'run\\sharppy_obs.txt (%RAW%)'
                : 'run\\input_sounding (z th qv u v)'}
            </span>
            <span className="text-slate-500">{parsedProfile.levels.length} lvls</span>
          </div>
          <textarea
            value={draftText}
            onChange={(e) => {
              const val = e.target.value;
              setDraftText(val);
              if (sourceMode === 'sharppy') onSaveSharppyObs(val);
              else onSaveInputSounding(val);
            }}
            spellCheck={false}
            aria-label="Raw sounding profile editor"
            className="flex-1 w-full resize-none p-3 bg-[#060910] text-emerald-100 font-mono text-[11px] leading-relaxed focus:outline-none sci-scroll"
          />
        </div>
      </div>
    </div>
  );
}
