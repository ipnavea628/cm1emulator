import { useEffect, useRef } from 'react';
import type { SoundingProfile } from '../types/cm1';

interface SkewTHodographProps {
  sounding: SoundingProfile;
}

export function SkewTHodograph({ sounding }: SkewTHodographProps) {
  const skewCanvasRef = useRef<HTMLCanvasElement>(null);
  const hodoCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = skewCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 360;
    const h = canvas.clientHeight || 240;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, w, h);

    const padL = 34;
    const padR = 10;
    const padT = 10;
    const padB = 22;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    const pMin = 100;
    const pMax = 1050;
    const logPMin = Math.log(pMin);
    const logPMax = Math.log(pMax);

    const yForP = (p: number) => {
      const clamped = Math.max(pMin, Math.min(pMax, p));
      return padT + ((Math.log(clamped) - logPMin) / (logPMax - logPMin)) * ph;
    };

    const skewFactor = 0.85;
    const xForTP = (tC: number, p: number) => {
      const y = yForP(p);
      const yFrac = 1 - (y - padT) / ph; // 0 at bottom, 1 at top
      const tMin = -45;
      const tMax = 45;
      return padL + ((tC - tMin) / (tMax - tMin)) * pw + yFrac * pw * 0.42 * skewFactor;
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();

    // Isobars
    const isobars = [1000, 850, 700, 500, 300, 200, 100];
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#1E293B';
    for (const p of isobars) {
      const y = yForP(p);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + pw, y);
      ctx.stroke();
    }

    // Skewed isotherms
    for (let t = -80; t <= 50; t += 10) {
      ctx.strokeStyle = t === 0 ? 'rgba(56, 189, 248, 0.35)' : '#151E2E';
      ctx.beginPath();
      ctx.moveTo(xForTP(t, pMax), yForP(pMax));
      ctx.lineTo(xForTP(t, pMin), yForP(pMin));
      ctx.stroke();
    }

    // Temperature trace
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    sounding.levels.forEach((lv, idx) => {
      const x = xForTP(lv.tempC, lv.pressureHpa);
      const y = yForP(lv.pressureHpa);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Dewpoint trace
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 2;
    ctx.beginPath();
    sounding.levels.forEach((lv, idx) => {
      const x = xForTP(lv.dewpointC, lv.pressureHpa);
      const y = yForP(lv.pressureHpa);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Approximate Surface Parcel Trace
    const sfc = sounding.levels[0];
    if (sfc) {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      const lclZ = sounding.indices.lclM;
      let tP = sfc.tempC + 273.15;
      ctx.moveTo(xForTP(sfc.tempC, sfc.pressureHpa), yForP(sfc.pressureHpa));
      for (let i = 1; i < sounding.levels.length; i++) {
        const lv = sounding.levels[i];
        const dz = lv.zM - sounding.levels[i - 1].zM;
        const gamma = lv.zM <= lclZ ? 0.00976 : 0.0056;
        tP -= gamma * dz;
        ctx.lineTo(xForTP(tP - 273.15, lv.pressureHpa), yForP(lv.pressureHpa));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();

    // Border & pressure labels
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(padL, padT, pw, ph);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const p of isobars) {
      ctx.fillText(String(p), padL - 4, yForP(p));
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const t of [-30, -10, 10, 30]) {
      const x = xForTP(t, pMax);
      if (x >= padL && x <= padL + pw) {
        ctx.fillText(`${t}°`, x, padT + ph + 5);
      }
    }
  }, [sounding]);

  useEffect(() => {
    const canvas = hodoCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.min(canvas.clientWidth || 180, canvas.clientHeight || 180);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, size, size);

    const cx = size * 0.45;
    const cy = size * 0.55;
    const maxWind = 42; // m/s
    const scale = (size * 0.44) / maxWind;

    // Range rings (10, 20, 30, 40 m/s)
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    for (const spd of [10, 20, 30, 40]) {
      ctx.beginPath();
      ctx.arc(cx, cy, spd * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Axes
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(size, cy);
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, size);
    ctx.stroke();

    // Color-coded height segments (0-1 red, 1-3 amber, 3-6 green, 6-12 cyan)
    const colorForZ = (zM: number) => {
      if (zM < 1000) return '#F43F5E';
      if (zM < 3000) return '#F59E0B';
      if (zM < 6000) return '#10B981';
      return '#38BDF8';
    };

    const filtered = sounding.levels.filter((lv) => lv.zM <= 12500);
    ctx.lineWidth = 2;
    for (let i = 0; i < filtered.length - 1; i++) {
      const a = filtered[i];
      const b = filtered[i + 1];
      ctx.strokeStyle = colorForZ(a.zM);
      ctx.beginPath();
      ctx.moveTo(cx + a.uMs * scale, cy - a.vMs * scale);
      ctx.lineTo(cx + b.uMs * scale, cy - b.vMs * scale);
      ctx.stroke();
    }

    // Bunkers Right Mover marker
    const bx = cx + sounding.indices.bunkersRightU * scale;
    const by = cy - sounding.indices.bunkersRightV * scale;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.fillText('RM', bx + 5, by + 3);
    ctx.fillText('m/s', 4, 11);
  }, [sounding]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      <div className="sm:col-span-2 h-52 rounded border border-slate-800 overflow-hidden bg-[#090D16] relative">
        <canvas ref={skewCanvasRef} className="w-full h-full block" />
        <div className="absolute top-1.5 right-2 flex items-center gap-2 text-[10px] font-mono text-slate-400">
          <span className="text-rose-400">T</span>
          <span className="text-emerald-400">Td</span>
          <span className="text-amber-400">Parcel</span>
        </div>
      </div>
      <div className="h-52 rounded border border-slate-800 overflow-hidden bg-[#090D16] flex items-center justify-center relative">
        <canvas ref={hodoCanvasRef} className="w-44 h-44 block" />
        <div className="absolute bottom-1.5 right-2 text-[9px] font-mono text-slate-400">
          0–12 km
        </div>
      </div>
    </div>
  );
}
