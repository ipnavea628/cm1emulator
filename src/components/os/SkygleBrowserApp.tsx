import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Captions,
  ChevronRight,
  ExternalLink,
  Home,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { OSAppId } from '../../types/os';
import {
  QUICK_SEARCH_SUGGESTIONS,
  STORMTUBE_VIDEOS,
  WEB_ARTICLES,
  type StormTubeVideo,
  type WebArticle,
} from '../../data/browserKnowledge';

interface SkygleBrowserAppProps {
  onOpenApp: (id: OSAppId) => void;
}

type BrowserRoute =
  | { kind: 'skygle-home' }
  | { kind: 'skygle-results'; query: string; tab: 'all' | 'videos' | 'docs' }
  | { kind: 'article'; articleId: string }
  | { kind: 'stormtube-home'; query?: string }
  | { kind: 'stormtube-watch'; videoId: string; initialTime?: number };

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function routeToUrl(route: BrowserRoute): string {
  switch (route.kind) {
    case 'skygle-home':
      return 'https://skygle.org';
    case 'skygle-results':
      return `https://skygle.org/search?q=${encodeURIComponent(route.query)}`;
    case 'article': {
      const art = WEB_ARTICLES.find((a) => a.id === route.articleId);
      return art ? art.url : 'https://skygle.org';
    }
    case 'stormtube-home':
      return route.query
        ? `https://stormtube.tv/results?search_query=${encodeURIComponent(route.query)}`
        : 'https://stormtube.tv';
    case 'stormtube-watch':
      return `https://stormtube.tv/watch?v=${route.videoId}`;
  }
}

function scoreMatch(query: string, keywords: string[], title: string, text: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const tokens = q.split(/\s+/).filter(Boolean);
  let score = 0;
  const titleL = title.toLowerCase();
  const textL = text.toLowerCase();
  if (titleL.includes(q)) score += 12;
  if (textL.includes(q)) score += 6;
  for (const tok of tokens) {
    if (titleL.includes(tok)) score += 5;
    if (textL.includes(tok)) score += 2;
    if (keywords.some((k) => k.toLowerCase().includes(tok))) score += 4;
  }
  return score;
}

function SkygleWordmark({ size = 'lg' }: { size?: 'sm' | 'lg' }) {
  const cls = size === 'lg' ? 'text-4xl sm:text-5xl font-bold tracking-tight' : 'text-xl font-bold tracking-tight';
  return (
    <span className={cls} aria-label="Skygle">
      <span className="text-[#4285F4]">S</span>
      <span className="text-[#EA4335]">k</span>
      <span className="text-[#FBBC05]">y</span>
      <span className="text-[#4285F4]">g</span>
      <span className="text-[#34A853]">l</span>
      <span className="text-[#EA4335]">e</span>
    </span>
  );
}

function StormTubeLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
      <span className="inline-flex items-center justify-center w-7 h-5 rounded-md bg-[#FF0033] text-white">
        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
      </span>
      <span className={`${compact ? 'text-sm' : 'text-base'} font-bold tracking-tight text-white`}>
        StormTube
      </span>
    </span>
  );
}

function VideoThumbnail({
  video,
  compact = false,
}: {
  video: StormTubeVideo;
  compact?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const showImage = Boolean(video.thumbnailSrc) && !imgFailed;

  useEffect(() => {
    if (showImage) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#071123');
    g.addColorStop(0.55, '#0f172a');
    g.addColorStop(1, '#030712');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle coordinate grid
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 24; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (video.thumbStyle === 'namelist') {
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(18, 16, w - 36, h - 32);
      ctx.strokeStyle = video.accentColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 16, w - 36, h - 32);
      const code = ['&param1', '  nx=320, ny=320, nz=56', '  dx=500.0, dtl=2.0', '&param2', '  ptype=5, iinit=1'];
      code.forEach((line, idx) => {
        ctx.fillStyle = idx === 1 || idx === 4 ? '#38bdf8' : '#cbd5e1';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(line, 30, 46 + idx * 23);
      });
    } else if (video.thumbStyle === 'microphysics') {
      // Three comparative radar cores (ptype=5 vs 6 vs 55)
      const cols = ['#22c55e', '#facc15', '#ef4444', '#f43f5e'];
      [75, 160, 245].forEach((cx, i) => {
        const rad = 26 + i * 5;
        const rg = ctx.createRadialGradient(cx, 92, 4, cx, 92, rad);
        rg.addColorStop(0, '#ffffff');
        rg.addColorStop(0.3, cols[i + 1]);
        rg.addColorStop(0.7, cols[0]);
        rg.addColorStop(1, 'rgba(15,23,42,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(cx, 92, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(i === 0 ? 'ptype=5' : i === 1 ? 'ptype=6' : 'ptype=55', cx, 146);
      });
      ctx.textAlign = 'left';
    } else if (video.thumbStyle === 'les') {
      // CFL wave stability chart + threshold curve
      ctx.strokeStyle = '#ef4444';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(24, 52);
      ctx.lineTo(w - 24, 52);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 24; x <= w - 24; x += 6) {
        const t = (x - 24) / (w - 48);
        const y = 124 - Math.sin(t * 14) * (16 + t * 22) - t * 24;
        if (x === 24) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('CFL <= 0.85  ·  dtl = dx / 200', 26, 36);
    } else {
      // Supercell/VisItor stylized hook echo + cloud anvil
      const rg = ctx.createRadialGradient(170, 96, 6, 170, 96, 72);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.25, '#ec4899');
      rg.addColorStop(0.5, '#ef4444');
      rg.addColorStop(0.75, '#22c55e');
      rg.addColorStop(1, 'rgba(15,23,42,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(170, 96, 72, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [showImage, video.accentColor, video.thumbStyle]);

  return (
    <div
      className={`relative overflow-hidden bg-[#071123] ${
        compact ? 'w-28 h-16 rounded border border-neutral-800 shrink-0' : 'aspect-video w-full'
      }`}
    >
      {showImage ? (
        <img
          src={video.thumbnailSrc}
          alt={video.title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
        />
      ) : (
        <canvas
          ref={canvasRef}
          width={320}
          height={180}
          className="w-full h-full object-cover block group-hover:scale-[1.03] transition-transform duration-300"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent pointer-events-none" />
      <div
        className={`absolute inset-0 flex items-center justify-center transition-transform group-hover:scale-105 ${
          compact ? 'opacity-90' : 'opacity-90 group-hover:opacity-100'
        }`}
      >
        <div
          className={`${
            compact ? 'w-7 h-5 rounded-md' : 'w-11 h-8 rounded-lg'
          } bg-[#FF0033]/90 text-white flex items-center justify-center shadow-lg`}
        >
          <Play className={`${compact ? 'w-3 h-3' : 'w-4 h-4'} fill-current ml-0.5`} />
        </div>
      </div>
      {!compact && (
        <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-sky-300 border border-white/10">
          {video.chapters.length} Chapters
        </span>
      )}
      <span
        className={`absolute ${
          compact ? 'bottom-1 right-1 text-[9px] px-1' : 'bottom-2 right-2 text-[11px] px-1.5'
        } py-0.5 rounded bg-black/85 font-mono text-white`}
      >
        {formatTime(video.durationSec)}
      </span>
    </div>
  );
}

function VideoCanvasPlayer({
  video,
  currentTime,
  isPlaying,
  showCaptions,
}: {
  video: StormTubeVideo;
  currentTime: number;
  isPlaying: boolean;
  showCaptions: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const activeChapter = useMemo(() => {
    let ch = video.chapters[0];
    for (const c of video.chapters) {
      if (currentTime >= c.timeSec) ch = c;
    }
    return ch;
  }, [video.chapters, currentTime]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const t = currentTime;
    const scene = activeChapter.scene;

    // Background workstation gradient
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#071123');
    bg.addColorStop(1, '#040914');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle grid backdrop
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Top tutorial banner inside video
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(20, 16, w - 40, 34);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.strokeRect(20, 16, w - 40, 34);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(activeChapter.label.toUpperCase(), 34, 38);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(video.channel, w - 34, 38);
    ctx.textAlign = 'left';

    const localT = Math.max(0, t - activeChapter.timeSec);

    if (scene === 'intro') {
      // Simulated PC desktop showing app icons + mouse pointer
      const apps = [
        { name: 'File Explorer', color: '#f59e0b', x: 90, y: 110 },
        { name: 'NamelistPad', color: '#22d3ee', x: 245, y: 110 },
        { name: 'SHARPvue', color: '#10b981', x: 400, y: 110 },
        { name: 'StormShell', color: '#3b82f6', x: 555, y: 110 },
      ];
      apps.forEach((a, i) => {
        const hover = Math.floor(localT / 2.5) % apps.length === i;
        ctx.fillStyle = hover ? 'rgba(56,189,248,0.22)' : 'rgba(15,23,42,0.85)';
        ctx.fillRect(a.x, a.y, 120, 118);
        ctx.strokeStyle = hover ? '#38bdf8' : '#334155';
        ctx.lineWidth = hover ? 2 : 1;
        ctx.strokeRect(a.x, a.y, 120, 118);

        ctx.fillStyle = a.color;
        ctx.beginPath();
        ctx.roundRect(a.x + 36, a.y + 20, 48, 48, 10);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(a.name, a.x + 60, a.y + 94);
        ctx.textAlign = 'left';
      });

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '14px sans-serif';
      ctx.fillText('Workflow: Edit namelist.input  ->  Pick Sounding  ->  cd run\\ & .\\cm1.exe  ->  VisItor 3D', 90, 290);

      // Animated pointer
      const px = 150 + ((localT * 42) % 460);
      const py = 160 + Math.sin(localT * 2.2) * 18;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 14, py + 10);
      ctx.lineTo(px + 6, py + 12);
      ctx.lineTo(px + 3, py + 20);
      ctx.closePath();
      ctx.fill();
    } else if (scene === 'namelist') {
      // NamelistPad mock editor window
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(54, 72, w - 108, h - 135);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(54, 72, w - 108, h - 135);

      ctx.fillStyle = '#131d31';
      ctx.fillRect(54, 72, w - 108, 28);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 12px monospace';
      ctx.fillText('NamelistPad — C:\\CM1\\cm1r21.1\\run\\namelist.input', 68, 90);

      const lines = [
        '&param1',
        '  nx = 96,   ny = 96,   nz = 42,',
        '  dx = 500.0, dy = 500.0, dz = 400.0,',
        '  dtl = 2.0, timax = 3600.0, tapfrq = 300.0,',
        '/',
        '&param2',
        '  ptype = 5,    ! Morrison 2-moment microphysics',
        '  iinit = 1,    ! Warm thermal bubble',
        '/',
      ];
      const highlightIdx = Math.min(lines.length - 1, Math.floor(localT * 1.1) % lines.length);
      lines.forEach((line, idx) => {
        const y = 126 + idx * 24;
        if (idx === highlightIdx) {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
          ctx.fillRect(66, y - 16, w - 132, 22);
        }
        ctx.fillStyle = idx === highlightIdx ? '#67e8f9' : '#cbd5e1';
        ctx.font = '13px monospace';
        ctx.fillText(line, 76, y);
      });
    } else if (scene === 'sounding') {
      // SHARPvue Skew-T + Hodograph animation
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(54, 72, w - 108, h - 135);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(54, 72, w - 108, h - 135);

      // Skewed isotherms
      ctx.strokeStyle = 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(80 + i * 55, 315);
        ctx.lineTo(180 + i * 55, 95);
        ctx.stroke();
      }

      // Dewpoint (emerald) & Temperature (rose) curves
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(190, 305);
      ctx.quadraticCurveTo(215, 220, 210, 120);
      ctx.stroke();

      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(225, 305);
      ctx.quadraticCurveTo(260, 215, 245, 115);
      ctx.stroke();

      // Hodograph ring on right
      const hx = 560;
      const hy = 205;
      ctx.strokeStyle = 'rgba(148,163,184,0.3)';
      ctx.lineWidth = 1;
      [35, 65].forEach((r) => {
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(hx - 18, hy + 24);
      ctx.quadraticCurveTo(hx - 24, hy - 35, hx + 48, hy - 18);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('SBCAPE: 3180 J/kg', 475, 112);
      ctx.fillStyle = '#34d399';
      ctx.fillText('0-3km SRH: 340 m2/s2', 475, 134);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('0-6km Shear: 28.4 m/s', 475, 298);
    } else if (scene === 'shell') {
      // StormShell animation typing cd + .\cm1.exe + streaming output
      ctx.fillStyle = '#041026';
      ctx.fillRect(54, 72, w - 108, h - 135);
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(54, 72, w - 108, h - 135);

      ctx.fillStyle = '#0a1830';
      ctx.fillRect(54, 72, w - 108, 28);
      ctx.fillStyle = '#bae6fd';
      ctx.font = '600 12px monospace';
      ctx.fillText('Windows StormShell — Required: cd into run\\', 68, 90);

      const cmd1 = 'cd C:\\CM1\\cm1r21.1\\run';
      const cmd2 = '.\\cm1.exe';
      const typed1 = cmd1.slice(0, Math.min(cmd1.length, Math.floor(localT * 10)));
      const showStep2 = localT > 2.8;
      const typed2 = showStep2
        ? cmd2.slice(0, Math.min(cmd2.length, Math.floor((localT - 2.8) * 9)))
        : '';

      ctx.font = '13px monospace';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(`PS C:\\Users\\Researcher> ${typed1}`, 72, 128);

      if (localT > 2.4) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(`PS C:\\CM1\\cm1r21.1\\run> ${typed2}`, 72, 154);
      }

      if (localT > 4.2) {
        const solverLines = [
          '[CM1r21.1] Launching precompiled binary (ifx, 8 MPI ranks)',
          '  Allocated 3D solver grid: 320x320x56 (500m). Integrating...',
          't=  600s  wmax=18.4 m/s  qcmax=2.14 g/kg  -> cm1out_000002.nc',
          't= 1200s  wmax=34.8 m/s  dbzmax=62.5 dBZ  -> cm1out_000004.nc',
          't= 1800s  wmax=41.2 m/s  dbzmax=66.1 dBZ  -> cm1out_000006.nc',
        ];
        const visibleCount = Math.min(
          solverLines.length,
          1 + Math.floor((localT - 4.2) * 0.9)
        );
        for (let i = 0; i < visibleCount; i++) {
          ctx.fillStyle = i === 0 ? '#38bdf8' : i === visibleCount - 1 ? '#34d399' : '#e2e8f0';
          ctx.fillText(solverLines[i], 72, 186 + i * 24);
        }
      }
    } else if (scene === 'tornado') {
      // Animated tornado hook echo + ZVort core
      ctx.fillStyle = '#070f1d';
      ctx.fillRect(54, 72, w - 108, h - 135);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(54, 72, w - 108, h - 135);

      const spin = localT * 2.5;
      // Hook reflectivity body
      const rg = ctx.createRadialGradient(340, 210, 12, 370, 200, 130);
      rg.addColorStop(0, '#ec4899');
      rg.addColorStop(0.28, '#ef4444');
      rg.addColorStop(0.55, '#facc15');
      rg.addColorStop(0.8, '#22c55e');
      rg.addColorStop(1, 'rgba(7,15,29,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(380, 195, 135, 85, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Ground-touching ZVort tornado ring
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(315, 240, 18 + Math.sin(spin) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(315, 240, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('SURFACE ZVORT: 0.048 s^-1  |  COUPLET DV: 82 m/s', 74, 102);
    } else if (scene === 'derecho') {
      // Animated Bow Echo & Rear Inflow Jet
      ctx.fillStyle = '#070f1d';
      ctx.fillRect(54, 72, w - 108, h - 135);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(54, 72, w - 108, h - 135);

      const bowShift = Math.sin(localT * 1.1) * 14;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(310, 105);
      ctx.quadraticCurveTo(465 + bowShift, 200, 325, 305);
      ctx.stroke();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(312, 112);
      ctx.quadraticCurveTo(460 + bowShift, 200, 325, 298);
      ctx.stroke();

      // Rear-inflow jet vector arrow
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(190, 200);
      ctx.lineTo(395 + bowShift, 200);
      ctx.stroke();
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('REAR INFLOW JET  ->  36 m/s  (iinit=3 Cold-Pool Line)', 74, 102);
    } else if (scene === 'microphysics' || scene === 'les') {
      // Microphysics / CFL comparison bar + curve view
      ctx.fillStyle = '#09111f';
      ctx.fillRect(54, 72, w - 108, h - 135);
      ctx.strokeStyle = video.accentColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(54, 72, w - 108, h - 135);

      const items =
        scene === 'microphysics'
          ? [
              { label: 'ptype=5 Morrison', val: '68 dBZ · Wide Anvil', bar: 0.82, col: '#38bdf8' },
              { label: 'ptype=6 Thompson', val: '64 dBZ · Crisp Cold Pool', bar: 0.74, col: '#34d399' },
              { label: 'ptype=55 NSSL Hail', val: '74 dBZ · Dense Hail Core', bar: 0.94, col: '#ec4899' },
            ]
          : [
              { label: 'dx=500m (Safe)', val: 'dtl=2.0s · CFL=0.38', bar: 0.38, col: '#34d399' },
              { label: 'dx=250m (Tuning)', val: 'dtl=1.2s · CFL=0.58', bar: 0.58, col: '#facc15' },
              { label: 'dx=150m LES', val: 'dtl=0.6s · CFL=0.64', bar: 0.64, col: '#38bdf8' },
            ];
      items.forEach((it, idx) => {
        const y = 115 + idx * 62;
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(it.label, 84, y);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(it.val, 350, y);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(84, y + 10, w - 168, 16);
        const animW = (w - 168) * it.bar * Math.min(1, 0.35 + localT * 0.25);
        ctx.fillStyle = it.col;
        ctx.fillRect(84, y + 10, animW, 16);
      });
    } else {
      // VisItor 3D Supercell Cloud + vinterp Surface Slice preview
      const sky = ctx.createLinearGradient(54, 72, 54, h - 63);
      sky.addColorStop(0, '#023e8a');
      sky.addColorStop(0.7, '#0077b6');
      sky.addColorStop(1, '#0096c7');
      ctx.fillStyle = sky;
      ctx.fillRect(54, 72, w - 108, h - 135);
      ctx.strokeStyle = '#38bdf8';
      ctx.strokeRect(54, 72, w - 108, h - 135);

      // Perspective vinterp slice plane
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.moveTo(130, 275);
      ctx.lineTo(610, 275);
      ctx.lineTo(680, 325);
      ctx.lineTo(80, 325);
      ctx.closePath();
      ctx.fill();

      // Cool pool / rear-flank blue wind pocket
      const pulse = Math.sin(localT * 2.5) * 8;
      ctx.fillStyle = 'rgba(37, 99, 235, 0.85)';
      ctx.beginPath();
      ctx.ellipse(360 + pulse * 0.3, 296, 68, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Sculpted supercell updraft + anvil cloud (qc+qi)
      const drift = Math.sin(localT * 1.4) * 10;
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(355 + drift, 240, 48, 28, -0.1, 0, Math.PI * 2);
      ctx.ellipse(380 + drift, 200, 42, 34, 0.1, 0, Math.PI * 2);
      ctx.ellipse(425 + drift, 152, 165, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.ellipse(425 + drift, 164, 152, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // VisItor legend overlay
      ctx.fillStyle = '#050914';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('DB: cm1out_000006.nc   Time: 1800s', 72, 96);
      ctx.font = '11px monospace';
      ctx.fillText('Contour: qc+qi (0.12 g/kg)', 72, 114);
      ctx.fillText('Pseudocolor: vinterp (m/s)', 72, 130);
    }

    // Caption scrim
    if (showCaptions) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(60, h - 56, w - 120, 38);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(activeChapter.caption, w / 2, h - 32);
      ctx.textAlign = 'left';
    }

    // Play/pause water badge when paused
    if (!isPlaying) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(w / 2 - 8, h / 2 - 12);
      ctx.lineTo(w / 2 + 13, h / 2);
      ctx.lineTo(w / 2 - 8, h / 2 + 12);
      ctx.closePath();
      ctx.fill();
    }
  }, [activeChapter, currentTime, isPlaying, showCaptions, video.channel]);

  return (
    <canvas
      ref={canvasRef}
      width={760}
      height={420}
      className="w-full h-full object-contain bg-black block"
    />
  );
}

export function SkygleBrowserApp({ onOpenApp }: SkygleBrowserAppProps) {
  const [history, setHistory] = useState<BrowserRoute[]>([{ kind: 'skygle-home' }]);
  const [histIndex, setHistIndex] = useState(0);
  const currentRoute = history[histIndex];

  const [omnibox, setOmnibox] = useState('https://skygle.org');
  const [searchInput, setSearchInput] = useState('');
  const [tubeSearchInput, setTubeSearchInput] = useState('');

  // StormTube player state
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [showCaptions, setShowCaptions] = useState(true);
  const [muted, setMuted] = useState(true);
  const [likedVideos, setLikedVideos] = useState<Record<string, boolean>>({});
  const [subscribedChannels, setSubscribedChannels] = useState<Record<string, boolean>>({});
  const [userComments, setUserComments] = useState<
    Record<string, { author: string; timeAgo: string; text: string; likes: number }[]>
  >({});
  const [commentDraft, setCommentDraft] = useState('');
  const [isReloading, setIsReloading] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);

  const handleReloadPage = () => {
    setIsReloading(true);
    setOmnibox(routeToUrl(currentRoute));
    viewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (currentRoute.kind === 'stormtube-watch') {
      setCurrentTime(0);
      setIsPlaying(true);
    }
    window.setTimeout(() => setIsReloading(false), 320);
  };

  const navigateTo = (next: BrowserRoute) => {
    setHistory((prev) => [...prev.slice(0, histIndex + 1), next]);
    setHistIndex((prev) => prev + 1);
    setOmnibox(routeToUrl(next));
    if (next.kind === 'skygle-results') {
      setSearchInput(next.query);
    } else if (next.kind === 'stormtube-watch') {
      setCurrentTime(next.initialTime ?? 0);
      setIsPlaying(true);
    } else if (next.kind === 'stormtube-home') {
      setTubeSearchInput(next.query ?? '');
    }
  };

  const canGoBack = histIndex > 0;
  const canGoForward = histIndex < history.length - 1;

  const goBack = () => {
    if (!canGoBack) return;
    const idx = histIndex - 1;
    setHistIndex(idx);
    setOmnibox(routeToUrl(history[idx]));
  };

  const goForward = () => {
    if (!canGoForward) return;
    const idx = histIndex + 1;
    setHistIndex(idx);
    setOmnibox(routeToUrl(history[idx]));
  };

  const activeVideo: StormTubeVideo | null =
    currentRoute.kind === 'stormtube-watch'
      ? STORMTUBE_VIDEOS.find((v) => v.id === currentRoute.videoId) ?? STORMTUBE_VIDEOS[0]
      : null;

  const lastChapterRef = useRef<string>('');

  // Advance video playback timer when watching StormTube
  useEffect(() => {
    if (currentRoute.kind !== 'stormtube-watch' || !activeVideo || !isPlaying) return;
    const tickMs = 80;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + (tickMs / 1000) * playbackRate;
        if (next >= activeVideo.durationSec) {
          setIsPlaying(false);
          return activeVideo.durationSec;
        }
        return next;
      });
    }, tickMs);
    return () => window.clearInterval(timer);
  }, [currentRoute.kind, activeVideo, isPlaying, playbackRate]);

  useEffect(() => {
    if (!activeVideo || !isPlaying || muted) return;
    let ch = activeVideo.chapters[0]?.label ?? '';
    for (const c of activeVideo.chapters) {
      if (currentTime >= c.timeSec) ch = c.label;
    }
    const key = `${activeVideo.id}:${ch}`;
    if (lastChapterRef.current && lastChapterRef.current !== key) {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ac = new AudioCtx();
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(523.25, ac.currentTime);
          osc.frequency.exponentialRampToValueAtTime(659.25, ac.currentTime + 0.14);
          gain.gain.setValueAtTime(0.04, ac.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.22);
          osc.connect(gain);
          gain.connect(ac.destination);
          osc.start();
          osc.stop(ac.currentTime + 0.24);
          osc.onended = () => void ac.close();
        }
      } catch {
        // Ignore audio context restrictions
      }
    }
    lastChapterRef.current = key;
  }, [activeVideo, currentTime, isPlaying, muted]);

  const runSkygleSearch = (q: string, tab: 'all' | 'videos' | 'docs' = 'all') => {
    const trimmed = q.trim();
    if (!trimmed) {
      navigateTo({ kind: 'skygle-home' });
      return;
    }
    navigateTo({ kind: 'skygle-results', query: trimmed, tab });
  };

  const handleOmniboxSubmit = (raw: string) => {
    const val = raw.trim();
    if (!val) return;
    const lower = val.toLowerCase();
    if (lower === 'skygle.org' || lower === 'https://skygle.org') {
      navigateTo({ kind: 'skygle-home' });
      return;
    }
    if (lower.includes('stormtube.tv')) {
      const watchMatch = val.match(/v=([a-z0-9-]+)/i);
      if (watchMatch) {
        navigateTo({ kind: 'stormtube-watch', videoId: watchMatch[1] });
      } else {
        navigateTo({ kind: 'stormtube-home' });
      }
      return;
    }
    const matchedArticle = WEB_ARTICLES.find((a) => lower.includes(a.url.toLowerCase()));
    if (matchedArticle) {
      navigateTo({ kind: 'article', articleId: matchedArticle.id });
      return;
    }
    runSkygleSearch(val);
  };

  const matchedArticles: WebArticle[] = useMemo(() => {
    if (currentRoute.kind !== 'skygle-results') return WEB_ARTICLES;
    return [...WEB_ARTICLES]
      .map((a) => ({
        article: a,
        score: scoreMatch(
          currentRoute.query,
          a.keywords,
          a.title,
          `${a.snippet} ${a.sections.map((s) => s.body).join(' ')}`
        ),
      }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.article);
  }, [currentRoute]);

  const matchedVideos: StormTubeVideo[] = useMemo(() => {
    const q =
      currentRoute.kind === 'skygle-results'
        ? currentRoute.query
        : currentRoute.kind === 'stormtube-home'
          ? currentRoute.query ?? ''
          : '';
    return [...STORMTUBE_VIDEOS]
      .map((v) => ({
        video: v,
        score: scoreMatch(q, v.keywords, v.title, v.summary),
      }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.video);
  }, [currentRoute]);

  return (
    <div className="h-full flex flex-col bg-[#0F1420] text-slate-100 overflow-hidden select-none">
      {/* Browser Tabs Strip */}
      <div className="px-2 pt-1.5 bg-[#0A0F1A] border-b border-slate-800 flex items-center gap-1.5 shrink-0">
        <button
          onClick={() => navigateTo({ kind: 'skygle-home' })}
          className={`px-3 py-1.5 rounded-t-lg text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
            currentRoute.kind === 'skygle-home' ||
            currentRoute.kind === 'skygle-results' ||
            currentRoute.kind === 'article'
              ? 'bg-[#172033] text-slate-100 border-t border-x border-slate-700/80'
              : 'text-slate-400 hover:bg-slate-800/50'
          }`}
        >
          <Search className="w-3.5 h-3.5 text-sky-400" />
          <span>Skygle Search</span>
        </button>

        <button
          onClick={() => navigateTo({ kind: 'stormtube-watch', videoId: 'cm1-full-tutorial' })}
          className={`px-3 py-1.5 rounded-t-lg text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
            currentRoute.kind === 'stormtube-home' || currentRoute.kind === 'stormtube-watch'
              ? 'bg-[#172033] text-slate-100 border-t border-x border-slate-700/80'
              : 'text-slate-400 hover:bg-slate-800/50'
          }`}
        >
          <span className="w-3.5 h-2.5 rounded-sm bg-[#FF0033] flex items-center justify-center">
            <Play className="w-2 h-2 fill-white text-white" />
          </span>
          <span>StormTube Tutorials</span>
        </button>
      </div>

      {/* Navigation & Address Bar */}
      <div className="px-2.5 py-1.5 bg-[#172033] border-b border-slate-800 flex items-center gap-1.5 shrink-0">
        <button
          onClick={goBack}
          disabled={!canGoBack}
          className="p-1.5 rounded hover:bg-slate-700/60 disabled:opacity-35 text-slate-200"
          title="Back"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={goForward}
          disabled={!canGoForward}
          className="p-1.5 rounded hover:bg-slate-700/60 disabled:opacity-35 text-slate-200"
          title="Forward"
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleReloadPage}
          className="p-1.5 rounded hover:bg-slate-700/60 text-slate-200"
          title="Reload Page"
        >
          <RotateCw className={`w-3.5 h-3.5 ${isReloading ? 'animate-spin text-sky-400' : ''}`} />
        </button>
        <button
          onClick={() => navigateTo({ kind: 'skygle-home' })}
          className="p-1.5 rounded hover:bg-slate-700/60 text-slate-200"
          title="Skygle Home"
        >
          <Home className="w-3.5 h-3.5" />
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleOmniboxSubmit(omnibox);
          }}
          className="flex-1 min-w-0"
        >
          <input
            value={omnibox}
            onChange={(e) => setOmnibox(e.target.value)}
            placeholder="Search Skygle or type a URL (skygle.org, stormtube.tv)..."
            className="w-full h-7 px-3 rounded-full bg-[#0B111E] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 font-mono"
          />
        </form>
      </div>

      {/* Bookmarks Bar */}
      <div className="px-3 py-1 bg-[#121A2B] border-b border-slate-800/80 flex items-center gap-2 overflow-x-auto text-[11px] shrink-0">
        <span className="text-slate-500 flex items-center gap-1 shrink-0">
          <Bookmark className="w-3 h-3" />
        </span>
        <button
          onClick={() => navigateTo({ kind: 'stormtube-watch', videoId: 'cm1-full-tutorial' })}
          className="px-2 py-0.5 rounded hover:bg-slate-800 text-rose-300 font-medium whitespace-nowrap shrink-0"
        >
          CM1 Video Tutorial
        </button>
        <button
          onClick={() => navigateTo({ kind: 'stormtube-home' })}
          className="px-2 py-0.5 rounded hover:bg-slate-800 text-slate-200 whitespace-nowrap shrink-0"
        >
          All StormTube Videos (8)
        </button>
        <button
          onClick={() => navigateTo({ kind: 'article', articleId: 'cm1-quickstart-docs' })}
          className="px-2 py-0.5 rounded hover:bg-slate-800 text-slate-300 whitespace-nowrap shrink-0"
        >
          CM1r21.1 Quickstart
        </button>
        <button
          onClick={() => navigateTo({ kind: 'article', articleId: 'namelist-reference' })}
          className="px-2 py-0.5 rounded hover:bg-slate-800 text-slate-300 whitespace-nowrap shrink-0"
        >
          namelist.input Reference
        </button>
        <button
          onClick={() => navigateTo({ kind: 'article', articleId: 'nws-radar-palettes-spec' })}
          className="px-2 py-0.5 rounded hover:bg-slate-800 text-sky-300 whitespace-nowrap shrink-0"
        >
          NWS / SamBV Palettes
        </button>
        <button
          onClick={() => navigateTo({ kind: 'article', articleId: 'tornado-les-domain-guide' })}
          className="px-2 py-0.5 rounded hover:bg-slate-800 text-amber-300 whitespace-nowrap shrink-0"
        >
          Tornado LES Guide
        </button>
        <button
          onClick={() => navigateTo({ kind: 'article', articleId: 'visitor-3d-guide' })}
          className="px-2 py-0.5 rounded hover:bg-slate-800 text-slate-300 whitespace-nowrap shrink-0"
        >
          VisItor 3D Cloud Guide
        </button>
      </div>

      {/* Browser Viewport */}
      <div
        ref={viewportRef}
        className={`flex-1 min-h-0 overflow-y-auto sci-scroll select-text transition-opacity duration-200 ${
          isReloading ? 'opacity-60' : 'opacity-100'
        }`}
      >
        {/* 1. SKYGLE HOME */}
        {currentRoute.kind === 'skygle-home' && (
          <div className="min-h-full bg-white text-slate-900 flex flex-col">
            <header className="px-6 py-3 flex items-center justify-end gap-5 text-xs font-medium text-slate-600">
              <button
                onClick={() => navigateTo({ kind: 'article', articleId: 'cm1-quickstart-docs' })}
                className="hover:underline whitespace-nowrap"
              >
                CM1 Docs
              </button>
              <button
                onClick={() => navigateTo({ kind: 'stormtube-home' })}
                className="hover:underline whitespace-nowrap"
              >
                StormTube
              </button>
            </header>

            <div className="flex-1 flex flex-col items-center justify-center px-6 pb-14">
              <div className="mb-6">
                <SkygleWordmark size="lg" />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runSkygleSearch(searchInput);
                }}
                className="w-full max-w-xl space-y-5"
              >
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
                  <input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Research CM1 namelist.input, soundings, StormShell errors, or tutorials..."
                    className="w-full h-11 pl-11 pr-4 rounded-full border border-slate-300 bg-white text-sm text-slate-900 shadow-sm hover:shadow focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 border border-slate-200 whitespace-nowrap"
                  >
                    Skygle Search
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo({ kind: 'stormtube-watch', videoId: 'cm1-full-tutorial' })
                    }
                    className="px-4 py-2 rounded bg-[#FF0033] hover:bg-[#e1002d] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Watch CM1 Tutorial Video</span>
                  </button>
                </div>
              </form>

              <div className="mt-8 w-full max-w-xl">
                <div className="text-[11px] font-medium text-slate-500 mb-2 text-center">
                  Popular CM1 research queries
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {QUICK_SEARCH_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => runSkygleSearch(s)}
                      className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-[11px] text-slate-700 transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. SKYGLE SEARCH RESULTS */}
        {currentRoute.kind === 'skygle-results' && (
          <div className="min-h-full bg-white text-slate-900">
            {/* Search Header */}
            <div className="px-4 sm:px-8 pt-4 pb-2 border-b border-slate-200 space-y-3 bg-white sticky top-0 z-10">
              <div className="flex flex-wrap items-center gap-4">
                <button onClick={() => navigateTo({ kind: 'skygle-home' })}>
                  <SkygleWordmark size="sm" />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runSkygleSearch(searchInput, currentRoute.tab);
                  }}
                  className="flex-1 max-w-xl min-w-[220px] relative flex items-center"
                >
                  <input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="w-full h-9 pl-4 pr-10 rounded-full border border-slate-300 text-xs text-slate-900 shadow-sm focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    className="absolute right-3 text-blue-600 hover:text-blue-700"
                    title="Search"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                </form>
              </div>

              <div className="flex items-center gap-5 text-xs font-medium text-slate-600">
                {(
                  [
                    ['all', 'All'],
                    ['videos', 'Videos (StormTube)'],
                    ['docs', 'Docs & Q&A'],
                  ] as const
                ).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    onClick={() =>
                      navigateTo({
                        kind: 'skygle-results',
                        query: currentRoute.query,
                        tab: tabId,
                      })
                    }
                    className={`pb-2 border-b-2 transition-colors whitespace-nowrap ${
                      currentRoute.tab === tabId
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 sm:px-8 py-5 max-w-4xl space-y-6">
              {/* Featured Quick-Answer Snippet */}
              {currentRoute.tab !== 'videos' && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    Featured CM1 Answer · Quick Command Reference
                  </div>
                  <div className="text-sm font-semibold text-slate-900">
                    Running a CM1 simulation in StormShell
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Open <strong>StormShell</strong>, change into the CM1 run folder first, and run the compiled binary. You can stop anytime with <code className="px-1 py-0.5 rounded bg-slate-200 font-mono">Ctrl+C</code> or <code className="px-1 py-0.5 rounded bg-slate-200 font-mono">stop</code>.
                  </p>
                  <pre className="p-2.5 rounded-lg bg-slate-900 text-emerald-300 text-xs font-mono overflow-x-auto">
                    cd C:\CM1\cm1r21.1\run{'\n'}.\cm1.exe
                  </pre>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      onClick={() => onOpenApp('shell')}
                      className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <span>Open StormShell</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() =>
                        navigateTo({ kind: 'stormtube-watch', videoId: 'cm1-full-tutorial' })
                      }
                      className="px-3 py-1.5 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-medium flex items-center gap-1.5"
                    >
                      <Play className="w-3 h-3 text-[#FF0033] fill-current" />
                      <span>Watch Video Walkthrough</span>
                    </button>
                  </div>
                </div>
              )}

              {/* StormTube Video Results Section */}
              {currentRoute.tab !== 'docs' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      StormTube Tutorial Videos
                    </h2>
                    <button
                      onClick={() =>
                        navigateTo({ kind: 'stormtube-home', query: currentRoute.query })
                      }
                      className="text-xs text-blue-700 hover:underline flex items-center gap-0.5"
                    >
                      <span>View all on StormTube</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchedVideos.slice(0, currentRoute.tab === 'videos' ? 6 : 2).map((vid) => (
                      <button
                        key={vid.id}
                        onClick={() =>
                          navigateTo({ kind: 'stormtube-watch', videoId: vid.id })
                        }
                        className="text-left rounded-lg border border-slate-200 hover:border-blue-400 overflow-hidden bg-white transition-colors group"
                      >
                        <VideoThumbnail video={vid} />
                        <div className="p-3 space-y-1">
                          <div className="text-xs font-semibold text-blue-800 group-hover:underline line-clamp-2">
                            {vid.title}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {vid.channel} · {vid.views} · {vid.uploaded}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Web Article Results */}
              {currentRoute.tab !== 'videos' && (
                <div className="space-y-5">
                  {matchedArticles.map((art) => (
                    <article key={art.id} className="space-y-1">
                      <div className="text-[11px] text-slate-500 truncate">
                        {art.siteName} · {art.url}
                      </div>
                      <button
                        onClick={() => navigateTo({ kind: 'article', articleId: art.id })}
                        className="text-left text-base font-medium text-blue-700 hover:underline block"
                      >
                        {art.title}
                      </button>
                      <p className="text-xs text-slate-700 leading-relaxed max-w-2xl">
                        {art.snippet}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. WEB ARTICLE READER */}
        {currentRoute.kind === 'article' && (
          <div className="min-h-full bg-white text-slate-900">
            {(() => {
              const art =
                WEB_ARTICLES.find((a) => a.id === currentRoute.articleId) ?? WEB_ARTICLES[0];
              return (
                <div className="max-w-3xl mx-auto px-6 py-6 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                    <div>
                      <div className="text-xs text-slate-500">
                        {art.siteName} · {art.updated}
                      </div>
                      <h1 className="text-xl font-bold text-slate-900 mt-1">{art.title}</h1>
                    </div>
                    {art.quickAction && (
                      <button
                        onClick={() => onOpenApp(art.quickAction!.appId)}
                        className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                      >
                        <span>{art.quickAction.label}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-5">
                    {art.sections.map((sec, idx) => (
                      <section key={idx} className="space-y-2">
                        <h2 className="text-sm font-bold text-slate-900">{sec.heading}</h2>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                          {sec.body}
                        </p>
                        {sec.code && (
                          <pre className="p-3 rounded-lg bg-slate-900 text-sky-200 text-xs font-mono overflow-x-auto">
                            {sec.code}
                          </pre>
                        )}
                      </section>
                    ))}
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                    <button
                      onClick={() => navigateTo({ kind: 'skygle-home' })}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Back to Skygle Search
                    </button>
                    <button
                      onClick={() =>
                        navigateTo({ kind: 'stormtube-watch', videoId: 'cm1-full-tutorial' })
                      }
                      className="text-xs font-medium text-[#FF0033] hover:underline flex items-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Watch related StormTube tutorial</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* 4. STORMTUBE HOME */}
        {currentRoute.kind === 'stormtube-home' && (
          <div className="min-h-full bg-[#0F0F0F] text-slate-100">
            <div className="px-4 py-3 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-3 sticky top-0 bg-[#0F0F0F] z-10">
              <button onClick={() => navigateTo({ kind: 'stormtube-home' })}>
                <StormTubeLogo />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  navigateTo({ kind: 'stormtube-home', query: tubeSearchInput });
                }}
                className="flex-1 max-w-md flex items-center"
              >
                <input
                  value={tubeSearchInput}
                  onChange={(e) => setTubeSearchInput(e.target.value)}
                  placeholder="Search CM1 video tutorials..."
                  className="w-full h-8 px-3.5 rounded-l-full bg-[#121212] border border-neutral-700 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  className="h-8 px-4 rounded-r-full bg-[#222222] border border-l-0 border-neutral-700 hover:bg-neutral-700 text-slate-200"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>

            <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-5xl mx-auto">
              {matchedVideos.map((vid) => (
                <button
                  key={vid.id}
                  onClick={() => navigateTo({ kind: 'stormtube-watch', videoId: vid.id })}
                  className="text-left rounded-xl overflow-hidden bg-[#181818] hover:bg-[#222222] border border-neutral-800 transition-colors group"
                >
                  <VideoThumbnail video={vid} />
                  <div className="p-3.5 space-y-1">
                    <div className="text-sm font-semibold text-white line-clamp-2">
                      {vid.title}
                    </div>
                    <div className="text-xs text-neutral-400">
                      {vid.channel} · {vid.views} · {vid.uploaded}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 5. STORMTUBE WATCH PAGE */}
        {currentRoute.kind === 'stormtube-watch' && activeVideo && (
          <div className="min-h-full bg-[#0F0F0F] text-slate-100">
            {/* StormTube Top Bar */}
            <div className="px-4 py-2.5 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-3 sticky top-0 bg-[#0F0F0F] z-20">
              <button onClick={() => navigateTo({ kind: 'stormtube-home' })}>
                <StormTubeLogo />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  navigateTo({ kind: 'stormtube-home', query: tubeSearchInput });
                }}
                className="flex-1 max-w-md flex items-center"
              >
                <input
                  value={tubeSearchInput}
                  onChange={(e) => setTubeSearchInput(e.target.value)}
                  placeholder="Search StormTube..."
                  className="w-full h-8 px-3.5 rounded-l-full bg-[#121212] border border-neutral-700 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-r-full bg-[#222222] border border-l-0 border-neutral-700 hover:bg-neutral-700 text-slate-200"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>

            <div className="p-4 flex flex-col lg:flex-row gap-5 max-w-[1160px] mx-auto">
              {/* Main Video Column */}
              <div className="flex-1 min-w-0 space-y-3.5">
                {/* Video Stage */}
                <div className="rounded-xl overflow-hidden bg-black border border-neutral-800">
                  <div
                    onClick={() => {
                      if (currentTime >= activeVideo.durationSec) {
                        setCurrentTime(0);
                        setIsPlaying(true);
                      } else {
                        setIsPlaying((p) => !p);
                      }
                    }}
                    className="aspect-video w-full cursor-pointer relative"
                  >
                    <VideoCanvasPlayer
                      video={activeVideo}
                      currentTime={currentTime}
                      isPlaying={isPlaying}
                      showCaptions={showCaptions}
                    />
                  </div>

                  {/* Player Scrubber & Controls */}
                  <div className="px-3 py-2 bg-[#141414] border-t border-neutral-800 space-y-2">
                    <input
                      type="range"
                      min={0}
                      max={activeVideo.durationSec}
                      step={0.1}
                      value={currentTime}
                      onChange={(e) => setCurrentTime(Number(e.target.value))}
                      aria-label="Video playback progress"
                      className="w-full accent-[#FF0033] cursor-pointer h-1.5"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            if (currentTime >= activeVideo.durationSec) {
                              setCurrentTime(0);
                              setIsPlaying(true);
                            } else {
                              setIsPlaying((p) => !p);
                            }
                          }}
                          className="p-1.5 rounded hover:bg-neutral-800 text-white"
                          title={isPlaying ? 'Pause' : 'Play'}
                        >
                          {isPlaying ? (
                            <Pause className="w-4 h-4 fill-current" />
                          ) : (
                            <Play className="w-4 h-4 fill-current" />
                          )}
                        </button>
                        <button
                          onClick={() => {
                            setCurrentTime(0);
                            setIsPlaying(true);
                          }}
                          className="p-1.5 rounded hover:bg-neutral-800 text-neutral-300"
                          title="Restart video"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setMuted((m) => !m)}
                          className="p-1.5 rounded hover:bg-neutral-800 text-neutral-300"
                          title={muted ? 'Unmute' : 'Mute'}
                        >
                          {muted ? (
                            <VolumeX className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </button>
                        <span className="font-mono text-[11px] text-neutral-300 tabular-nums ml-1">
                          {formatTime(currentTime)} / {formatTime(activeVideo.durationSec)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setShowCaptions((c) => !c)}
                          className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 ${
                            showCaptions
                              ? 'bg-neutral-700 text-white'
                              : 'text-neutral-400 hover:bg-neutral-800'
                          }`}
                          title="Toggle Captions"
                        >
                          <Captions className="w-3.5 h-3.5" />
                          <span>CC</span>
                        </button>
                        <button
                          onClick={() =>
                            setPlaybackRate((r) => (r === 1 ? 1.5 : r === 1.5 ? 2 : 1))
                          }
                          className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-[11px] font-mono text-neutral-200"
                          title="Playback Speed"
                        >
                          {playbackRate}x
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Title & Channel Actions */}
                <div className="space-y-2.5">
                  <h1 className="text-base font-bold text-white leading-snug">
                    {activeVideo.title}
                  </h1>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-sky-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
                        DM
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-white">
                          {activeVideo.channel}
                        </div>
                        <div className="text-[11px] text-neutral-400">
                          {activeVideo.subscribers}
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          setSubscribedChannels((prev) => ({
                            ...prev,
                            [activeVideo.channel]: !prev[activeVideo.channel],
                          }))
                        }
                        className={`ml-1 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                          subscribedChannels[activeVideo.channel]
                            ? 'bg-neutral-800 text-neutral-200'
                            : 'bg-white text-black hover:bg-neutral-200'
                        }`}
                      >
                        {subscribedChannels[activeVideo.channel] ? 'Subscribed' : 'Subscribe'}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setLikedVideos((prev) => ({
                            ...prev,
                            [activeVideo.id]: !prev[activeVideo.id],
                          }))
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors ${
                          likedVideos[activeVideo.id]
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                            : 'bg-[#272727] hover:bg-[#333333] text-neutral-200'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span>{likedVideos[activeVideo.id] ? '4.2K' : '4.1K'}</span>
                      </button>
                      {activeVideo.relatedApp && (
                        <button
                          onClick={() => onOpenApp(activeVideo.relatedApp!.appId)}
                          className="px-3 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <span>{activeVideo.relatedApp.label}</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Video Description & Clickable Chapters */}
                <div className="p-3.5 rounded-xl bg-[#1C1C1C] space-y-2.5 text-xs">
                  <div className="font-semibold text-neutral-200">
                    {activeVideo.views} · {activeVideo.uploaded}
                  </div>
                  <p className="text-neutral-300 leading-relaxed">{activeVideo.summary}</p>
                  <div className="pt-1 space-y-1">
                    <div className="text-[11px] font-semibold text-neutral-400">
                      Video Chapters (click to jump):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeVideo.chapters.map((ch) => (
                        <button
                          key={ch.label}
                          onClick={() => {
                            setCurrentTime(ch.timeSec);
                            setIsPlaying(true);
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-mono transition-colors ${
                            currentTime >= ch.timeSec &&
                            (activeVideo.chapters.find((c) => c.timeSec > ch.timeSec)?.timeSec ??
                              Infinity) > currentTime
                              ? 'bg-sky-500/25 text-sky-300 border border-sky-500/40'
                              : 'bg-[#272727] hover:bg-[#333333] text-neutral-200'
                          }`}
                        >
                          {formatTime(ch.timeSec)} {ch.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Comments */}
                <div className="space-y-3 pt-1">
                  <div className="text-xs font-semibold text-neutral-200">
                    {(userComments[activeVideo.id]?.length ?? 0) + activeVideo.comments.length}{' '}
                    Comments
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const txt = commentDraft.trim();
                      if (!txt) return;
                      setUserComments((prev) => ({
                        ...prev,
                        [activeVideo.id]: [
                          {
                            author: '@Researcher_PC',
                            timeAgo: 'Just now',
                            text: txt,
                            likes: 1,
                          },
                          ...(prev[activeVideo.id] ?? []),
                        ],
                      }));
                      setCommentDraft('');
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder="Add a comment or question about CM1..."
                      className="flex-1 h-8 px-3 rounded-lg bg-[#181818] border border-neutral-800 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="submit"
                      className="h-8 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-1"
                    >
                      <Send className="w-3 h-3" />
                      <span>Comment</span>
                    </button>
                  </form>

                  <div className="space-y-2.5">
                    {[
                      ...(userComments[activeVideo.id] ?? []),
                      ...activeVideo.comments,
                    ].map((c, idx) => (
                      <div key={idx} className="text-xs space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-neutral-200">{c.author}</span>
                          <span className="text-[11px] text-neutral-500">{c.timeAgo}</span>
                        </div>
                        <p className="text-neutral-300 leading-relaxed">{c.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Up-Next Playlist */}
              <aside className="w-full lg:w-72 shrink-0 space-y-2.5">
                <div className="text-xs font-semibold text-neutral-300">
                  Up Next · CM1 Tutorials
                </div>
                {STORMTUBE_VIDEOS.filter((v) => v.id !== activeVideo.id).map((vid) => (
                  <button
                    key={vid.id}
                    onClick={() => navigateTo({ kind: 'stormtube-watch', videoId: vid.id })}
                    className="w-full text-left flex gap-2.5 p-1.5 rounded-lg hover:bg-[#1E1E1E] transition-colors group"
                  >
                    <VideoThumbnail video={vid} compact />
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-semibold text-neutral-100 line-clamp-2 leading-snug">
                        {vid.title}
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate">
                        {vid.channel}
                      </div>
                      <div className="text-[10px] text-neutral-500">{vid.views}</div>
                    </div>
                  </button>
                ))}
              </aside>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
