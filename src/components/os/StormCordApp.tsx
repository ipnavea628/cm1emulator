import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Film,
  FolderInput,
  FolderOpen,
  Hash,
  MessageSquare,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
} from 'lucide-react';
import type {
  StormCordAttachment,
  StormCordMessage,
  StormCordPaletteAttachment,
  StormCordServer,
  StormCordVideoAttachment,
} from '../../types/os';
import type { ColorTable } from '../../types/visit';
import { colorTableToCssGradient, VARIABLE_META } from '../../lib/colorTables';
import {
  INITIAL_STORMCORD_MESSAGES,
  STORMCORD_CHANNELS,
  STORMCORD_SERVERS,
} from '../../data/stormCordData';

interface StormCordAppProps {
  messages: StormCordMessage[];
  activeColorTable?: ColorTable;
  chatBusyChannelId?: string | null;
  onSendChatMessage: (channelId: string, text: string) => void;
  onPostCurrentSetup: (channelId: string, note: string) => void;
  onPostColorPalette?: (channelId: string, note: string) => void;
  onPostSimVideo?: (channelId: string, note: string) => void;
  onApplyNamelist: (att: StormCordAttachment) => void;
  onApplySounding: (att: StormCordAttachment) => void;
  onDownloadFile: (att: StormCordAttachment, fileType: 'namelist' | 'sounding') => string;
  onDownloadPalette: (pal: StormCordPaletteAttachment) => string;
  onOpenDownloads: () => void;
  onApplyBothAndRun: (att: StormCordAttachment) => void;
  onInspectAttachmentSounding: (att: StormCordAttachment) => void;
  onLoadColorPalette: (pal: StormCordPaletteAttachment, openVisitor: boolean) => void;
}

function StormCordServerIcon({ icon }: { icon: StormCordServer['icon'] }) {
  switch (icon) {
    case 'stormlab':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none">
          <path
            d="M6.5 14.5C4.8 14.5 3.5 13.2 3.5 11.5C3.5 9.9 4.7 8.6 6.3 8.5C7 6.2 9.1 4.5 11.7 4.5C14.7 4.5 17.2 6.8 17.4 9.8C19.2 10.1 20.5 11.6 20.5 13.4C20.5 15.4 18.9 17 16.9 17H8.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M12.5 13.5L10.5 17H13.5L11.8 20.5"
            stroke="#FBBF24"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'vortex':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none">
          <ellipse cx="12" cy="6.5" rx="7.5" ry="2.4" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M6.5 10.2C8.2 11.3 15.8 11.3 17.5 10.2"
            stroke="#FBBF24"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M8.5 13.8C9.8 14.6 14.2 14.6 15.5 13.8"
            stroke="#FB923C"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M10.4 17.3C11.2 17.9 12.8 17.9 13.6 17.3"
            stroke="#F87171"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="12" cy="20.2" r="1.1" fill="#FCA5A5" />
        </svg>
      );
    case 'sounding':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none">
          <rect x="3.5" y="3.5" width="17" height="17" rx="3" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.5" />
          <path d="M5 17L17 5" stroke="currentColor" strokeWidth="1.1" strokeOpacity="0.35" />
          <path d="M7 18L11.2 13L10.5 9.2L15.5 5.5" stroke="#F87171" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.8 18L9.2 14.2L8.4 10.6L11.8 7" stroke="#34D399" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'simvids':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none">
          <rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 9H21" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.6" />
          <path d="M7.5 5L9.5 9M13.5 5L15.5 9" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.7" />
          <path d="M10.2 11.4L15.2 14.2L10.2 17V11.4Z" fill="#F87171" />
        </svg>
      );
  }
}

function CM1SimVideoPlayer({
  video,
  onLoadLinkedSetup,
  onLoadLinkedPalette,
}: {
  video: StormCordVideoAttachment;
  onLoadLinkedSetup?: (setupId: string) => void;
  onLoadLinkedPalette?: (paletteId: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0.32);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      if (playing) {
        const dtSec = (now - lastTs) / 1000;
        lastTs = now;
        setProgress((prev) => {
          const next = prev + dtSec / Math.max(6, video.durationSec);
          return next >= 1 ? 0 : next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    if (playing) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(rafId);
  }, [playing, video.durationSec]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const t = progress;
    const phase = t * Math.PI * 2;

    // 1. VisIt Sky / Dark Vortex Backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    if (video.presetType === 'wedge_zvort') {
      bg.addColorStop(0, '#0b1220');
      bg.addColorStop(0.55, '#13223b');
      bg.addColorStop(1, '#1e293b');
    } else {
      bg.addColorStop(0, '#006be6');
      bg.addColorStop(0.6, '#2187ff');
      bg.addColorStop(1, '#4ea3ff');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 2. Domain Cage Floor + RdBu / SAMBV Surface Slice
    const cx = w * 0.5 + Math.sin(phase) * (video.presetType === 'derecho_bow' ? 28 : 10);
    const floorY = h * 0.77;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w * 0.14, floorY + 26);
    ctx.lineTo(w * 0.34, floorY - 34);
    ctx.lineTo(w * 0.88, floorY - 22);
    ctx.lineTo(w * 0.68, floorY + 42);
    ctx.closePath();
    ctx.fillStyle =
      video.presetType === 'wedge_zvort' ? 'rgba(30, 41, 59, 0.85)' : 'rgba(226, 232, 240, 0.34)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Surface slice couplet / dBZ core on floor
    const sliceGrad = ctx.createRadialGradient(cx, floorY, 4, cx, floorY, 72);
    if (video.presetType === 'derecho_bow') {
      sliceGrad.addColorStop(0, 'rgba(239, 68, 68, 0.92)');
      sliceGrad.addColorStop(0.35, 'rgba(250, 204, 21, 0.82)');
      sliceGrad.addColorStop(0.7, 'rgba(34, 197, 94, 0.55)');
      sliceGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    } else {
      sliceGrad.addColorStop(0, 'rgba(236, 72, 153, 0.88)');
      sliceGrad.addColorStop(0.28, 'rgba(239, 68, 68, 0.78)');
      sliceGrad.addColorStop(0.62, 'rgba(34, 197, 94, 0.45)');
      sliceGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    }
    ctx.fillStyle = sliceGrad;
    ctx.beginPath();
    ctx.ellipse(cx, floorY + 4, 78, 22, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. Procedural 3D Storm Body per Preset
    if (video.presetType === 'derecho_bow') {
      // Bowed convective line + shelf cloud + spreading anvil
      for (let i = -3; i <= 3; i++) {
        const bx = cx + i * 24 - Math.abs(i) * 4;
        const by = floorY - 22 - (3 - Math.abs(i)) * 8;
        const plume = ctx.createRadialGradient(bx, by - 22, 6, bx, by - 22, 42);
        plume.addColorStop(0, 'rgba(255,255,255,0.95)');
        plume.addColorStop(0.6, 'rgba(218,228,242,0.75)');
        plume.addColorStop(1, 'rgba(148,163,184,0)');
        ctx.fillStyle = plume;
        ctx.beginPath();
        ctx.ellipse(bx, by - 24, 34, 28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Upper anvil deck
      const anvil = ctx.createRadialGradient(cx + 26, h * 0.28, 12, cx + 26, h * 0.28, 145);
      anvil.addColorStop(0, 'rgba(255,255,255,0.94)');
      anvil.addColorStop(0.65, 'rgba(226,232,240,0.68)');
      anvil.addColorStop(1, 'rgba(226,232,240,0)');
      ctx.fillStyle = anvil;
      ctx.beginPath();
      ctx.ellipse(cx + 22, h * 0.29, 138, 30, 0.04, 0, Math.PI * 2);
      ctx.fill();
    } else if (video.presetType === 'wedge_zvort') {
      // Glowing Orf-style helical zvort vortex core + wall cloud shell
      for (let k = 0; k < 18; k++) {
        const frac = k / 17;
        const vy = floorY - frac * (h * 0.44);
        const sway = Math.sin(phase * 2 + frac * 5.2) * (6 + frac * 10);
        const rad = 11 + frac * 18 + Math.sin(phase + k) * 2;
        const vg = ctx.createRadialGradient(cx + sway, vy, 1, cx + sway, vy, rad);
        vg.addColorStop(0, '#ffffff');
        vg.addColorStop(0.32, '#facc15');
        vg.addColorStop(0.68, '#ea580c');
        vg.addColorStop(1, 'rgba(153, 27, 27, 0)');
        ctx.fillStyle = vg;
        ctx.beginPath();
        ctx.arc(cx + sway, vy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      // Translucent wall cloud & mesocyclone collar
      const wall = ctx.createRadialGradient(cx, h * 0.31, 10, cx, h * 0.31, 125);
      wall.addColorStop(0, 'rgba(241,245,249,0.52)');
      wall.addColorStop(0.7, 'rgba(148,163,184,0.34)');
      wall.addColorStop(1, 'rgba(100,116,139,0)');
      ctx.fillStyle = wall;
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.28, 130, 38, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Classic Supercell or LP Barber-Pole striated updraft tower + anvil
      const isLP = video.presetType === 'lp_barberpole';
      const towerTilt = isLP ? 26 : 16;
      const puffs = isLP ? 8 : 11;
      for (let k = 0; k < puffs; k++) {
        const frac = k / (puffs - 1);
        const px = cx + frac * towerTilt + Math.sin(phase + frac * 4.5) * (isLP ? 5 : 3);
        const py = floorY - (isLP ? 44 : 26) - frac * (h * 0.44);
        const pr = (isLP ? 22 : 28) + Math.sin(frac * Math.PI) * 14;
        const cg = ctx.createRadialGradient(px - 6, py - 6, 4, px, py, pr);
        cg.addColorStop(0, 'rgba(255,255,255,0.96)');
        cg.addColorStop(0.6, 'rgba(218,228,242,0.84)');
        cg.addColorStop(1, 'rgba(148,163,184,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      // Sweeping anvil plume + overshooting dome
      const anvil = ctx.createRadialGradient(cx + 38, h * 0.24, 10, cx + 38, h * 0.24, 140);
      anvil.addColorStop(0, 'rgba(255,255,255,0.95)');
      anvil.addColorStop(0.65, 'rgba(226,232,240,0.72)');
      anvil.addColorStop(1, 'rgba(226,232,240,0)');
      ctx.fillStyle = anvil;
      ctx.beginPath();
      ctx.ellipse(cx + 36, h * 0.25, isLP ? 112 : 142, 30, -0.04, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. VisIt-style HUD Stamp inside Video Frame
    const simSec = Math.round(t * 3600);
    const wPeak = (32 + Math.sin(phase) * 14).toFixed(1);
    ctx.fillStyle = 'rgba(10, 14, 23, 0.72)';
    ctx.fillRect(8, 8, 194, 34);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`VisItor 3D Render · t=${simSec}s`, 14, 21);
    ctx.fillStyle = '#60cdff';
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`wmax=${wPeak} m/s · ${video.resolution} ${video.fps}fps`, 14, 35);
  }, [progress, video]);

  const curSec = Math.round(progress * video.durationSec);
  const fmtTime = (s: number) => `00:${String(s).padStart(2, '0')}`;

  return (
    <div className="mt-2 rounded-lg bg-[#2B2D31] border border-[#1E1F22] border-l-4 border-l-rose-500 p-3 space-y-2.5 max-w-2xl">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-rose-400" />
            <span>{video.title}</span>
          </h4>
          <p className="text-[11px] text-[#B5BAC1] mt-0.5">{video.subtitle}</p>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#1E1F22] text-[10px] font-mono text-rose-300">
          {video.resolution} · {video.fps}fps
        </span>
      </div>

      {/* Animated Render Canvas */}
      <div className="relative rounded-md overflow-hidden border border-black/50 bg-black">
        <canvas
          ref={canvasRef}
          width={560}
          height={240}
          onClick={() => setPlaying((p) => !p)}
          className="w-full h-44 sm:h-52 object-cover cursor-pointer block"
        />
        {!playing && (
          <button
            onClick={() => setPlaying(true)}
            className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/15 transition-colors"
            aria-label="Play CM1 simulation video"
          >
            <div className="w-12 h-12 rounded-full bg-black/75 border border-white/25 flex items-center justify-center text-white shadow-xl">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </div>
          </button>
        )}
      </div>

      {/* Player Controls + Scrubber */}
      <div className="flex items-center gap-2 bg-[#1E1F22] px-2.5 py-1.5 rounded">
        <button
          onClick={() => setPlaying((p) => !p)}
          className="p-1 rounded hover:bg-[#313338] text-white"
          title={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>
        <button
          onClick={() => {
            setPlaying(false);
            setProgress(0);
          }}
          className="p-1 rounded hover:bg-[#313338] text-[#B5BAC1]"
          title="Restart clip"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          onChange={(e) => setProgress(Number(e.target.value) / 1000)}
          aria-label="Video timeline"
          className="flex-1 accent-rose-500 h-1.5"
        />
        <span className="text-[10px] font-mono text-[#B5BAC1] tabular-nums">
          {fmtTime(curSec)} / {fmtTime(video.durationSec)}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-mono text-[#949BA4]">{video.simSpecs}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {video.linkedSetupId && onLoadLinkedSetup && (
            <button
              onClick={() => onLoadLinkedSetup(video.linkedSetupId!)}
              className="px-2.5 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-sky-300 font-medium flex items-center gap-1"
            >
              <FolderInput className="w-3 h-3" />
              <span>Load Sim Setup</span>
            </button>
          )}
          {video.linkedPaletteId && onLoadLinkedPalette && (
            <button
              onClick={() => onLoadLinkedPalette(video.linkedPaletteId!)}
              className="px-2.5 py-1 rounded bg-[#5865F2] hover:bg-[#4752C4] text-white font-medium flex items-center gap-1"
            >
              <Palette className="w-3 h-3" />
              <span>Apply Clip Palette</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function StormCordApp({
  messages,
  activeColorTable,
  chatBusyChannelId,
  onSendChatMessage,
  onPostCurrentSetup,
  onPostColorPalette,
  onPostSimVideo,
  onApplyNamelist,
  onApplySounding,
  onDownloadFile,
  onDownloadPalette,
  onOpenDownloads,
  onApplyBothAndRun,
  onInspectAttachmentSounding,
  onLoadColorPalette,
}: StormCordAppProps) {
  const [activeServerId, setActiveServerId] = useState(STORMCORD_SERVERS[0].id);
  const [activeChannelId, setActiveChannelId] = useState(STORMCORD_CHANNELS[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const [composerText, setComposerText] = useState('');
  const [expandedAttachmentId, setExpandedAttachmentId] = useState<string | null>(null);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);

  const serverChannels = useMemo(
    () => STORMCORD_CHANNELS.filter((c) => c.serverId === activeServerId),
    [activeServerId]
  );

  const currentChannel =
    STORMCORD_CHANNELS.find((c) => c.id === activeChannelId) ?? serverChannels[0];

  const isPaletteChannel = currentChannel.id === 'ch_palettes';
  const isChatChannel = Boolean(currentChannel.isChatChannel);
  const isVideoChannel = Boolean(currentChannel.isVideoChannel);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return messages.filter(
        (m) =>
          m.body.toLowerCase().includes(q) ||
          m.author.toLowerCase().includes(q) ||
          m.attachment?.title.toLowerCase().includes(q) ||
          m.attachment?.subtitle.toLowerCase().includes(q) ||
          m.attachment?.tags.some((t) => t.toLowerCase().includes(q)) ||
          m.paletteAttachment?.title.toLowerCase().includes(q) ||
          m.paletteAttachment?.subtitle.toLowerCase().includes(q) ||
          m.paletteAttachment?.tags.some((t) => t.toLowerCase().includes(q)) ||
          m.videoAttachment?.title.toLowerCase().includes(q) ||
          m.videoAttachment?.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return messages.filter((m) => m.channelId === currentChannel.id);
  }, [messages, currentChannel.id, searchQuery]);

  const notifyApplied = (label: string) => {
    setAppliedBanner(label);
    window.setTimeout(() => setAppliedBanner(null), 2800);
  };

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, currentChannel.id, chatBusyChannelId]);

  const lookupSetupById = (setupId: string): StormCordAttachment | undefined => {
    for (const m of [...messages, ...INITIAL_STORMCORD_MESSAGES]) {
      if (m.attachment?.id === setupId) return m.attachment;
    }
    return undefined;
  };

  const lookupPaletteById = (paletteId: string): StormCordPaletteAttachment | undefined => {
    for (const m of [...messages, ...INITIAL_STORMCORD_MESSAGES]) {
      if (m.paletteAttachment?.id === paletteId) return m.paletteAttachment;
    }
    return undefined;
  };

  return (
    <div className="h-full flex bg-[#313338] text-[#DBDEE1] overflow-hidden">
      {/* Left Server Rail (Discord Dark #1E1F22 with Custom Icons) */}
      <nav
        aria-label="StormCord Servers"
        className="w-15 bg-[#1E1F22] border-r border-[#18191C] py-2.5 flex flex-col items-center gap-2.5 shrink-0"
      >
        {STORMCORD_SERVERS.map((srv) => {
          const active = srv.id === activeServerId;
          return (
            <button
              key={srv.id}
              onClick={() => {
                setActiveServerId(srv.id);
                const firstCh = STORMCORD_CHANNELS.find((c) => c.serverId === srv.id);
                if (firstCh) setActiveChannelId(firstCh.id);
                setSearchQuery('');
              }}
              title={srv.name}
              style={{
                backgroundColor: active ? srv.accent : '#2B2D31',
                color: '#FFFFFF',
              }}
              className={`relative w-11 h-11 flex items-center justify-center transition-all ${
                active
                  ? 'rounded-2xl ring-2 ring-white/30 shadow-lg'
                  : 'rounded-3xl hover:rounded-2xl hover:bg-[#383A40]'
              }`}
            >
              {active && (
                <span className="absolute -left-2 top-2 bottom-2 w-1 rounded-r-full bg-white" />
              )}
              <StormCordServerIcon icon={srv.icon} />
            </button>
          );
        })}
      </nav>

      {/* Channel List Sidebar (#2B2D31) */}
      <aside className="w-52 bg-[#2B2D31] border-r border-[#1E1F22] hidden md:flex flex-col shrink-0">
        <div className="px-3 py-3 border-b border-[#1E1F22] font-semibold text-xs text-white truncate">
          {STORMCORD_SERVERS.find((s) => s.id === activeServerId)?.name}
        </div>
        <div className="flex-1 overflow-y-auto sci-scroll p-2 space-y-0.5">
          <div className="px-2 py-1 text-[11px] font-semibold text-[#949BA4] uppercase tracking-wider">
            Channels
          </div>
          {serverChannels.map((ch) => {
            const active = ch.id === currentChannel.id && !searchQuery;
            const count = messages.filter((m) => m.channelId === ch.id).length;
            return (
              <button
                key={ch.id}
                onClick={() => {
                  setActiveChannelId(ch.id);
                  setSearchQuery('');
                }}
                className={`w-full px-2 py-1.5 rounded text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'bg-[#404249] text-white font-medium'
                    : 'text-[#949BA4] hover:bg-[#35373C] hover:text-[#DBDEE1]'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {ch.id === 'ch_palettes' ? (
                    <Palette className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : ch.isVideoChannel ? (
                    <Film className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  ) : ch.isChatChannel ? (
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Hash className="w-3.5 h-3.5 text-[#80848E] shrink-0" />
                  )}
                  <span className="truncate">{ch.name}</span>
                </span>
                <span className="text-[10px] font-mono text-[#80848E] shrink-0">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Channel Feed (#313338) */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#313338]">
        {/* Channel Top Bar */}
        <div className="px-3.5 py-2.5 border-b border-[#232428] bg-[#313338] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              {isPaletteChannel ? (
                <Palette className="w-4 h-4 text-amber-400 shrink-0" />
              ) : isVideoChannel ? (
                <Film className="w-4 h-4 text-rose-400 shrink-0" />
              ) : isChatChannel ? (
                <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Hash className="w-4 h-4 text-[#80848E] shrink-0" />
              )}
              <span className="truncate">
                {searchQuery ? `Search: "${searchQuery}"` : currentChannel.name}
              </span>
            </div>
            <p className="text-[11px] text-[#949BA4] truncate mt-0.5">
              {currentChannel.topic}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {appliedBanner && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-emerald-300 font-medium">
                <Check className="w-3.5 h-3.5" />
                {appliedBanner}
              </span>
            )}
            <button
              onClick={onOpenDownloads}
              className="px-2.5 py-1.5 rounded bg-[#2B2D31] hover:bg-[#383A40] border border-[#1E1F22] text-[11px] font-medium text-[#DBDEE1] flex items-center gap-1.5 whitespace-nowrap"
              title="Open PC Downloads folder in File Explorer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Downloads</span>
            </button>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#949BA4] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chat, palettes & vids..."
                className="w-40 sm:w-52 pl-8 pr-2.5 py-1.5 rounded bg-[#1E1F22] border border-[#18191C] text-xs text-[#DBDEE1] placeholder:text-[#80848E] focus:outline-none focus:border-[#5865F2]"
              />
            </div>
          </div>
        </div>

        {/* Mobile Channel Switcher */}
        <div className="flex md:hidden items-center gap-1 px-2.5 py-1.5 border-b border-[#232428] bg-[#2B2D31] overflow-x-auto shrink-0">
          {serverChannels.map((ch) => {
            const active = ch.id === currentChannel.id && !searchQuery;
            return (
              <button
                key={ch.id}
                onClick={() => {
                  setActiveChannelId(ch.id);
                  setSearchQuery('');
                }}
                className={`min-h-[34px] px-2.5 py-1 rounded text-xs whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#5865F2] text-white font-semibold'
                    : 'bg-[#1E1F22] text-[#B5BAC1]'
                }`}
              >
                #{ch.name}
              </button>
            );
          })}
        </div>

        {/* Messages Feed */}
        <div className="flex-1 min-h-0 overflow-y-auto sci-scroll p-3.5 space-y-4">
          {visibleMessages.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#949BA4]">
              No CM1 presets, palettes, videos, or messages matched "{searchQuery}".
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const att = msg.attachment;
              const pal = msg.paletteAttachment;
              const vid = msg.videoAttachment;
              const isExpanded = att && expandedAttachmentId === att.id;
              const isPalExpanded = pal && expandedAttachmentId === pal.id;
              return (
                <article key={msg.id} className="flex items-start gap-3">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 mt-0.5"
                    style={{ backgroundColor: msg.avatarBg }}
                  >
                    {msg.author.slice(0, 2).toUpperCase()}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-semibold text-white">{msg.author}</span>
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: msg.roleColor }}
                      >
                        {msg.role}
                      </span>
                      <span className="text-[11px] text-[#949BA4]">{msg.timestamp}</span>
                    </div>

                    <p className="text-xs text-[#DBDEE1] leading-relaxed">{msg.body}</p>

                    {/* Sim Video Embed */}
                    {vid && (
                      <CM1SimVideoPlayer
                        video={vid}
                        onLoadLinkedSetup={(setupId) => {
                          const found = lookupSetupById(setupId);
                          if (found) {
                            onApplyNamelist(found);
                            onApplySounding(found);
                            notifyApplied(`Loaded setup: ${found.title}`);
                          }
                        }}
                        onLoadLinkedPalette={(palId) => {
                          const found = lookupPaletteById(palId);
                          if (found) {
                            onLoadColorPalette(found, true);
                            notifyApplied(`Applied ${found.colorTable.name} & opened VisItor`);
                          }
                        }}
                      />
                    )}

                    {/* Real-Life Meteorological Color Palette Embed */}
                    {pal && (
                      <div className="mt-2 rounded-lg bg-[#2B2D31] border border-[#1E1F22] border-l-4 border-l-amber-400 p-3 space-y-2.5 max-w-2xl">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                              <Palette className="w-3.5 h-3.5 text-amber-400" />
                              <span>{pal.title}</span>
                            </h4>
                            <div className="text-[11px] text-[#B5BAC1] mt-0.5">
                              {pal.subtitle} · Target:{' '}
                              <span className="font-mono text-white">
                                {VARIABLE_META[pal.targetVar].label}
                              </span>{' '}
                              [{pal.recommendedMin} .. {pal.recommendedMax} {VARIABLE_META[pal.targetVar].units}]
                            </div>
                          </div>

                          <button
                            onClick={() =>
                              setExpandedAttachmentId(isPalExpanded ? null : pal.id)
                            }
                            className="px-2 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-[11px] text-[#B5BAC1] flex items-center gap-1 whitespace-nowrap"
                          >
                            {isPalExpanded ? (
                              <>
                                <ChevronUp className="w-3 h-3" />
                                <span>Hide Stops</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3 h-3" />
                                <span>Stops ({pal.colorTable.points.length})</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Live Gradient Preview Bar */}
                        <div className="space-y-1">
                          <div
                            className="h-5 w-full rounded border border-black/40"
                            style={{ background: colorTableToCssGradient(pal.colorTable) }}
                          />
                          <div className="flex justify-between text-[10px] font-mono text-[#949BA4]">
                            <span>{pal.recommendedMin}</span>
                            <span>{((pal.recommendedMin + pal.recommendedMax) * 0.5).toFixed(2)}</span>
                            <span>{pal.recommendedMax} {VARIABLE_META[pal.targetVar].units}</span>
                          </div>
                        </div>

                        {isPalExpanded && (
                          <div className="flex flex-wrap gap-1.5 p-2 rounded bg-[#1E1F22] border border-[#18191C]">
                            {pal.colorTable.points.map((pt) => (
                              <span
                                key={pt.id}
                                className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[#2B2D31] text-[10px] font-mono text-[#DBDEE1]"
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-sm border border-white/20"
                                  style={{ backgroundColor: pt.color }}
                                />
                                <span>{Math.round(pt.pos * 100)}%</span>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            onClick={() => {
                              const saved = onDownloadPalette(pal);
                              notifyApplied(`Saved to Downloads\\${saved}`);
                            }}
                            className="min-h-[34px] px-2.5 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-[11px] font-medium text-[#DBDEE1] flex items-center gap-1.5 whitespace-nowrap"
                            title="Save palette (.ct.json) to simulated PC Downloads folder"
                          >
                            <Download className="w-3 h-3 text-amber-300" />
                            <span>Download Palette</span>
                          </button>
                          <button
                            onClick={() => {
                              onLoadColorPalette(pal, false);
                              notifyApplied(`Loaded "${pal.colorTable.name}" into VisItor Palettes`);
                            }}
                            className="min-h-[34px] px-2.5 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-[11px] font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <FolderInput className="w-3 h-3 text-amber-400" />
                            <span>Load into VisItor</span>
                          </button>
                          <button
                            onClick={() => {
                              onLoadColorPalette(pal, true);
                              notifyApplied(`Applied "${pal.colorTable.name}" & opened VisItor 3D`);
                            }}
                            className="min-h-[34px] px-3 py-1 rounded bg-[#5865F2] hover:bg-[#4752C4] text-[11px] font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Apply &amp; Open VisItor</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Namelist + Sounding Embed */}
                    {att && (
                      <div className="mt-2 rounded-lg bg-[#2B2D31] border border-[#1E1F22] border-l-4 border-l-[#5865F2] p-3 space-y-2.5 max-w-2xl">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-semibold text-white">
                              {att.title}
                            </h4>
                            <div className="text-[11px] text-[#B5BAC1] mt-0.5">
                              {att.subtitle} · {att.soundingFormat.toUpperCase()} ·{' '}
                              {att.tags.join(' · ')}
                            </div>
                          </div>

                          <button
                            onClick={() =>
                              setExpandedAttachmentId(isExpanded ? null : att.id)
                            }
                            className="px-2 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-[11px] text-[#B5BAC1] flex items-center gap-1 whitespace-nowrap"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3 h-3" />
                                <span>Hide Raw</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3 h-3" />
                                <span>Inspect Raw</span>
                              </>
                            )}
                          </button>
                        </div>

                        {isExpanded && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <pre className="max-h-44 overflow-auto sci-scroll p-2 rounded bg-[#1E1F22] border border-[#18191C] text-[10px] font-mono text-sky-200 whitespace-pre">
                              {att.namelistText}
                            </pre>
                            <pre className="max-h-44 overflow-auto sci-scroll p-2 rounded bg-[#1E1F22] border border-[#18191C] text-[10px] font-mono text-emerald-200 whitespace-pre">
                              {att.soundingText}
                            </pre>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <button
                            onClick={() => {
                              onApplyNamelist(att);
                              notifyApplied(`Loaded namelist: ${att.title}`);
                            }}
                            className="min-h-[34px] px-2.5 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-[11px] font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <FolderInput className="w-3 h-3 text-sky-400" />
                            <span>Load namelist.input</span>
                          </button>

                          <button
                            onClick={() => {
                              onApplySounding(att);
                              notifyApplied(`Loaded sounding: ${att.title}`);
                            }}
                            className="min-h-[34px] px-2.5 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-[11px] font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <FolderInput className="w-3 h-3 text-emerald-400" />
                            <span>Load Sounding</span>
                          </button>

                          <button
                            onClick={() => {
                              const savedName = onDownloadFile(att, 'namelist');
                              notifyApplied(`Saved to Downloads\\${savedName}`);
                            }}
                            className="min-h-[34px] px-2.5 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-[11px] font-medium text-[#DBDEE1] flex items-center gap-1.5 whitespace-nowrap"
                            title="Download namelist.input to simulated PC Downloads folder"
                          >
                            <Download className="w-3 h-3 text-sky-400" />
                            <span>Download Namelist</span>
                          </button>

                          <button
                            onClick={() => {
                              const savedName = onDownloadFile(att, 'sounding');
                              notifyApplied(`Saved to Downloads\\${savedName}`);
                            }}
                            className="min-h-[34px] px-2.5 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-[11px] font-medium text-[#DBDEE1] flex items-center gap-1.5 whitespace-nowrap"
                            title="Download sounding file to simulated PC Downloads folder"
                          >
                            <Download className="w-3 h-3 text-emerald-300" />
                            <span>Download Sounding</span>
                          </button>

                          <button
                            onClick={() => onInspectAttachmentSounding(att)}
                            className="min-h-[34px] px-2.5 py-1 rounded bg-[#1E1F22] hover:bg-[#383A40] text-[11px] font-medium text-[#DBDEE1] flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Activity className="w-3 h-3 text-violet-400" />
                            <span>Skew-T</span>
                          </button>

                          <button
                            onClick={() => {
                              onApplyBothAndRun(att);
                              notifyApplied(`Applied ${att.title} → StormShell`);
                            }}
                            className="min-h-[34px] px-3 py-1 rounded bg-[#248046] hover:bg-[#1A6334] text-[11px] font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Play className="w-3 h-3" />
                            <span>Apply Both &amp; Run</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
          {chatBusyChannelId === currentChannel.id && (
            <div className="flex items-center gap-2 px-2 py-1 text-xs text-[#949BA4]">
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#5865F2] animate-bounce"
                  style={{ animationDuration: '450ms' }}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#5865F2] animate-bounce"
                  style={{ animationDelay: '90ms', animationDuration: '450ms' }}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#5865F2] animate-bounce"
                  style={{ animationDelay: '180ms', animationDuration: '450ms' }}
                />
              </span>
              <span>Replying fast...</span>
            </div>
          )}
          <div ref={feedEndRef} />
        </div>

        {/* Composer: Normal Chat in #general, Setup/Palette/Video Share in specialized channels */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const txt = composerText.trim();
            if (isChatChannel) {
              if (!txt) return;
              onSendChatMessage(currentChannel.id, txt);
            } else if (isPaletteChannel && onPostColorPalette) {
              onPostColorPalette(
                currentChannel.id,
                txt ||
                  `Sharing active VisItor color palette: ${activeColorTable?.name ?? 'Custom Table'}`
              );
            } else if (isVideoChannel && onPostSimVideo) {
              onPostSimVideo(
                currentChannel.id,
                txt || 'Shared a new CM1 VisItor 3D simulation timelapse render!'
              );
            } else {
              onPostCurrentSetup(
                currentChannel.id,
                txt ||
                  'Sharing my active run\\namelist.input & run\\input_sounding configuration.'
              );
            }
            setComposerText('');
          }}
          className="px-3.5 py-2.5 border-t border-[#232428] bg-[#313338] flex items-center gap-2 shrink-0"
        >
          <input
            value={composerText}
            onChange={(e) => setComposerText(e.target.value)}
            placeholder={
              isChatChannel
                ? `Message #${currentChannel.name}... (members will reply!)`
                : isPaletteChannel
                  ? `Post your active VisItor palette (${activeColorTable?.name ?? 'Palette'}) to #color-palettes...`
                  : isVideoChannel
                    ? `Post a CM1 render clip to #${currentChannel.name}...`
                    : `Post your current namelist + sounding to #${currentChannel.name}...`
            }
            className="flex-1 px-3 py-2 rounded-lg bg-[#383A40] border border-[#1E1F22] text-xs text-[#DBDEE1] placeholder:text-[#949BA4] focus:outline-none focus:border-[#5865F2] min-w-0"
          />
          {isChatChannel && (
            <button
              type="button"
              onClick={() => {
                onPostCurrentSetup(
                  currentChannel.id,
                  composerText.trim() ||
                    'Dropping my active namelist.input & input_sounding setup in chat!'
                );
                setComposerText('');
              }}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#2B2D31] hover:bg-[#383A40] border border-[#1E1F22] text-[11px] font-medium text-[#DBDEE1] whitespace-nowrap shrink-0 hidden sm:flex items-center gap-1"
              title="Attach active namelist & sounding setup"
            >
              <FolderInput className="w-3.5 h-3.5 text-sky-400" />
              <span>Attach Setup</span>
            </button>
          )}
          <button
            type="submit"
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {isChatChannel
                ? 'Send'
                : isPaletteChannel
                  ? 'Share Palette'
                  : isVideoChannel
                    ? 'Post Clip'
                    : 'Share Setup'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
