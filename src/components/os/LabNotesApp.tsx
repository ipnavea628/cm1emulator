import { useMemo, useState } from 'react';
import {
  Camera,
  Download,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { LabNoteEntry } from '../../types/os';

interface LabNotesAppProps {
  notes: LabNoteEntry[];
  onChangeNotes: React.Dispatch<React.SetStateAction<LabNoteEntry[]>>;
  onBuildSnapshot: () => { titleSuggestion: string; snapshotBody: string; metaLine: string };
}

export function LabNotesApp({
  notes,
  onChangeNotes,
  onBuildSnapshot,
}: LabNotesAppProps) {
  const [selectedId, setSelectedId] = useState<string>(notes[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<'All' | LabNoteEntry['category']>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      .filter((n) => {
        if (filterCat !== 'All' && n.category !== filterCat) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          (n.snapshotMeta ?? '').toLowerCase().includes(q)
        );
      });
  }, [notes, search, filterCat]);

  const activeNote =
    notes.find((n) => n.id === selectedId) ?? filtered[0] ?? null;

  const updateActive = (patch: Partial<LabNoteEntry>) => {
    if (!activeNote) return;
    const nowStr = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    onChangeNotes((prev) =>
      prev.map((n) =>
        n.id === activeNote.id ? { ...n, ...patch, updatedAt: nowStr } : n
      )
    );
  };

  const handleCreateNote = () => {
    const id = `note_${Date.now()}`;
    const nowStr = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const newEntry: LabNoteEntry = {
      id,
      title: 'Untitled CM1 Experiment',
      category: 'Run Log',
      updatedAt: nowStr,
      body: '',
    };
    onChangeNotes((prev) => [newEntry, ...prev]);
    setSelectedId(id);
  };

  const handleCaptureSnapshot = () => {
    const snap = onBuildSnapshot();
    const nowStr = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const id = `note_snap_${Date.now()}`;
    const newEntry: LabNoteEntry = {
      id,
      title: snap.titleSuggestion,
      category: 'Run Log',
      updatedAt: nowStr,
      pinned: false,
      body: snap.snapshotBody,
      snapshotMeta: snap.metaLine,
    };
    onChangeNotes((prev) => [newEntry, ...prev]);
    setSelectedId(id);
  };

  const handleExportTxt = () => {
    if (!activeNote) return;
    const content = [
      activeNote.title,
      `Category: ${activeNote.category} | Updated: ${activeNote.updatedAt}`,
      activeNote.snapshotMeta ? `Snapshot: ${activeNote.snapshotMeta}` : '',
      '----------------------------------------',
      activeNote.body,
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNote.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full flex flex-col sm:flex-row bg-[#181B22] text-slate-100 select-none overflow-hidden">
      {/* Left Note List */}
      <aside className="w-full sm:w-64 max-h-48 sm:max-h-none border-b sm:border-b-0 sm:border-r border-slate-800 bg-[#12151B] flex flex-col shrink-0">
        <div className="p-2.5 border-b border-slate-800 space-y-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleCreateNote}
              className="flex-1 py-1.5 px-2.5 rounded bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Note</span>
            </button>
            <button
              onClick={handleCaptureSnapshot}
              title="Capture active CM1 sounding, namelist & VisItor snapshot"
              className="py-1.5 px-2.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Log Run</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded bg-[#1B2029] border border-slate-700/80 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#0078D4]"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {(['All', 'Run Log', 'Sounding', 'VisIt Recipe'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCat(cat)}
                className={`px-2 py-0.5 rounded text-[11px] whitespace-nowrap ${
                  filterCat === cat
                    ? 'bg-slate-200 text-slate-900 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto sci-scroll divide-y divide-slate-800/70">
          {filtered.map((note) => {
            const active = note.id === activeNote?.id;
            return (
              <button
                key={note.id}
                onClick={() => setSelectedId(note.id)}
                className={`w-full text-left p-2.5 space-y-1 transition-colors ${
                  active ? 'bg-[#0078D4]/20' : 'hover:bg-white/5'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-slate-100 truncate">
                    {note.title}
                  </span>
                  {note.pinned && <Pin className="w-3 h-3 text-amber-400 shrink-0" />}
                </div>
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <span>{note.category}</span>
                  <span>·</span>
                  <span className="font-mono">{note.updatedAt}</span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Note Editor */}
      <section className="flex-1 min-w-0 flex flex-col bg-[#181B22]">
        {activeNote ? (
          <>
            <div className="px-4 py-2.5 border-b border-slate-800 bg-[#14171E] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <input
                  value={activeNote.title}
                  onChange={(e) => updateActive({ title: e.target.value })}
                  className="flex-1 bg-transparent text-sm font-semibold text-slate-100 focus:outline-none border-b border-transparent focus:border-[#0078D4] py-0.5 min-w-0"
                />
                <select
                  value={activeNote.category}
                  onChange={(e) =>
                    updateActive({ category: e.target.value as LabNoteEntry['category'] })
                  }
                  className="bg-[#222733] border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
                >
                  <option value="Run Log">Run Log</option>
                  <option value="Sounding">Sounding</option>
                  <option value="VisIt Recipe">VisIt Recipe</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => updateActive({ pinned: !activeNote.pinned })}
                  className={`p-1.5 rounded border text-xs ${
                    activeNote.pinned
                      ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                      : 'bg-[#222733] border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                  title="Pin note"
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleExportTxt}
                  className="px-2.5 py-1.5 rounded bg-[#222733] hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export .txt</span>
                </button>
                <button
                  onClick={() => {
                    const remaining = notes.filter((n) => n.id !== activeNote.id);
                    onChangeNotes(remaining);
                    setSelectedId(remaining[0]?.id ?? '');
                  }}
                  className="p-1.5 rounded bg-rose-900/50 hover:bg-rose-600 text-rose-200"
                  title="Delete note"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {activeNote.snapshotMeta && (
              <div className="px-4 py-1.5 border-b border-slate-800 bg-[#12161E] text-[11px] font-mono text-sky-300 truncate shrink-0">
                {activeNote.snapshotMeta}
              </div>
            )}

            <textarea
              value={activeNote.body}
              onChange={(e) => updateActive({ body: e.target.value })}
              placeholder="Write simulation observations, sounding notes, or VisItor plotting steps..."
              className="flex-1 w-full p-4 bg-transparent text-xs md:text-sm leading-relaxed text-slate-200 font-mono focus:outline-none resize-none sci-scroll select-text"
            />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
            Create a note or click Log Run to record your current CM1 configuration.
          </div>
        )}
      </section>
    </div>
  );
}
