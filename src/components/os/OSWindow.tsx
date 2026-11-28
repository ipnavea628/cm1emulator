import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Minus, X } from 'lucide-react';
import type { OSAppId, OSWindowState } from '../../types/os';

interface OSWindowProps {
  win: OSWindowState;
  isActive: boolean;
  isMobile: boolean;
  icon: React.ReactNode;
  accentClass?: string;
  onFocus: (id: OSAppId) => void;
  onMinimize: (id: OSAppId) => void;
  onToggleMaximize: (id: OSAppId) => void;
  onClose: (id: OSAppId) => void;
  onMove: (id: OSAppId, x: number, y: number) => void;
  onResize: (id: OSAppId, width: number, height: number) => void;
  children: React.ReactNode;
}

export function OSWindow({
  win,
  isActive,
  isMobile,
  icon,
  accentClass = 'text-sky-400',
  onFocus,
  onMinimize,
  onToggleMaximize,
  onClose,
  onMove,
  onResize,
  children,
}: OSWindowProps) {
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const resizeRef = useRef<{
    startX: number;
    startY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (dragRef.current) {
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        const nextX = Math.max(-win.width + 120, Math.min(window.innerWidth - 120, dragRef.current.origX + dx));
        const nextY = Math.max(4, Math.min(window.innerHeight - 90, dragRef.current.origY + dy));
        onMove(win.id, nextX, nextY);
      } else if (resizeRef.current) {
        const dx = e.clientX - resizeRef.current.startX;
        const dy = e.clientY - resizeRef.current.startY;
        const nextW = Math.max(420, resizeRef.current.origW + dx);
        const nextH = Math.max(320, resizeRef.current.origH + dy);
        onResize(win.id, nextW, nextH);
      }
    };

    const handlePointerUp = () => {
      if (dragRef.current || resizeRef.current) {
        dragRef.current = null;
        resizeRef.current = null;
        setDragging(false);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [win.id, win.width, onMove, onResize]);

  if (!win.isOpen || win.isMinimized) return null;

  if (isMobile) {
    return (
      <section
        className="absolute inset-0 flex flex-col bg-[#181A1F] overflow-hidden"
        style={{ zIndex: win.zIndex }}
        aria-label={win.title}
      >
        <div className="h-11 px-3 border-b border-white/10 bg-[#202228] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className={accentClass}>{icon}</span>
            <span className="text-xs font-semibold text-zinc-100 truncate">
              {win.title}
            </span>
          </div>
          <button
            onClick={() => onClose(win.id)}
            className="min-w-[40px] min-h-[36px] px-2 rounded hover:bg-[#C42B1C] text-zinc-300 hover:text-white flex items-center justify-center"
            title="Close App"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
      </section>
    );
  }

  const maximizedStyle = {
    left: 0,
    top: 0,
    width: '100%',
    height: '100%',
    zIndex: win.zIndex,
  };

  const floatingStyle = {
    left: `${win.x}px`,
    top: `${win.y}px`,
    width: `${win.width}px`,
    height: `${win.height}px`,
    zIndex: win.zIndex,
  };

  return (
    <section
      onPointerDown={() => onFocus(win.id)}
      style={win.isMaximized ? maximizedStyle : floatingStyle}
      aria-label={win.title}
      className={`absolute flex flex-col overflow-hidden bg-[#181A1F] transition-shadow ${
        win.isMaximized
          ? 'rounded-none border-0'
          : 'rounded-lg border shadow-2xl'
      } ${
        isActive
          ? 'border-white/20 shadow-black/75'
          : 'border-white/10 shadow-black/50'
      }`}
    >
      {/* Window Title Bar */}
      <div
        onPointerDown={(e) => {
          if (win.isMaximized) return;
          if ((e.target as HTMLElement).closest('button')) return;
          onFocus(win.id);
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: win.x,
            origY: win.y,
          };
          setDragging(true);
        }}
        onDoubleClick={() => onToggleMaximize(win.id)}
        className={`h-9 px-3 border-b flex items-center justify-between gap-3 shrink-0 select-none ${
          isActive
            ? 'bg-[#20232A] border-white/10'
            : 'bg-[#17191E] border-white/5'
        } ${win.isMaximized ? 'cursor-default' : dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={accentClass}>{icon}</span>
          <span className="text-xs font-medium text-zinc-100 truncate">
            {win.title}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={() => onMinimize(win.id)}
            className="w-8 h-7 rounded hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center"
            title="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onToggleMaximize(win.id)}
            className="w-8 h-7 rounded hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center"
            title={win.isMaximized ? 'Restore' : 'Maximize'}
          >
            {win.isMaximized ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            onClick={() => onClose(win.id)}
            className="w-8 h-7 rounded hover:bg-[#C42B1C] text-zinc-300 hover:text-white flex items-center justify-center"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Window Content */}
      <div className="flex-1 min-h-0 overflow-hidden relative">{children}</div>

      {/* Bottom-right resize grip when floating */}
      {!win.isMaximized && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            onFocus(win.id);
            resizeRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origW: win.width,
              origH: win.height,
            };
          }}
          className="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize z-30"
          title="Resize window"
        />
      )}
    </section>
  );
}
