import React, { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';

const FAB_STORAGE_KEY = 'furista_gps_fab_pos_v1';
const FAB_SIZE = 56;
const EDGE_MARGIN = 12;

interface Position {
  x: number;
  y: number;
}

function getViewportBounds() {
  if (typeof window === 'undefined') {
    return { maxX: 320, maxY: 700, defaultX: 300, defaultY: 680 };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const bottomSafe = w < 1024 ? 76 : 24;
  const maxX = Math.max(EDGE_MARGIN, w - FAB_SIZE - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, h - FAB_SIZE - EDGE_MARGIN);
  const defaultX = Math.max(EDGE_MARGIN, w - FAB_SIZE - 18);
  const defaultY = Math.max(EDGE_MARGIN, h - FAB_SIZE - bottomSafe);
  return { maxX, maxY, defaultX, defaultY };
}

function clampPosition(pos: Position): Position {
  const { maxX, maxY } = getViewportBounds();
  return {
    x: Math.min(maxX, Math.max(EDGE_MARGIN, Math.round(pos.x))),
    y: Math.min(maxY, Math.max(EDGE_MARGIN, Math.round(pos.y))),
  };
}

function loadInitialPosition(): Position {
  const { defaultX, defaultY } = getViewportBounds();
  if (typeof window === 'undefined' || !window.localStorage) {
    return { x: defaultX, y: defaultY };
  }
  try {
    const raw = window.localStorage.getItem(FAB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Position>;
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return clampPosition({ x: parsed.x, y: parsed.y });
      }
    }
  } catch {
    // Ignore storage read issues
  }
  return { x: defaultX, y: defaultY };
}

interface DraggableGpsFabProps {
  onOpenQuickGps: () => void;
}

export const DraggableGpsFab: React.FC<DraggableGpsFabProps> = ({
  onOpenQuickGps,
}) => {
  const [pos, setPos] = useState<Position>(() => loadInitialPosition());
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Keep button safely inside viewport when resizing / rotating phone
  useEffect(() => {
    const handleResize = () => {
      const hasSaved =
        typeof window !== 'undefined' &&
        window.localStorage &&
        window.localStorage.getItem(FAB_STORAGE_KEY);
      if (!hasSaved) {
        const { defaultX, defaultY } = getViewportBounds();
        setPos({ x: defaultX, y: defaultY });
      } else {
        setPos((current) => clampPosition(current));
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const persistPosition = (nextPos: Position) => {
    try {
      window.localStorage.setItem(FAB_STORAGE_KEY, JSON.stringify(nextPos));
    } catch {
      // Ignore quota errors
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) >= 6) {
      drag.moved = true;
    }
    if (drag.moved) {
      const clamped = clampPosition({
        x: drag.originX + dx,
        y: drag.originY + dy,
      });
      setPos(clamped);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasMoved = drag.moved;
    dragRef.current = null;
    setIsDragging(false);

    if (wasMoved) {
      suppressClickRef.current = true;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      const finalPos = clampPosition({
        x: drag.originX + dx,
        y: drag.originY + dy,
      });
      setPos(finalPos);
      persistPosition(finalPos);
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    }
  };

  const handlePointerCancel = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const handleClick = () => {
    if (suppressClickRef.current) return;
    onOpenQuickGps();
  };

  return (
    <button
      type="button"
      data-testid="draggable-gps-fab"
      aria-label="Ātrā GPS atzīme"
      title="Ātrā GPS atzīme (var pārvilkt jebkur uz ekrāna)"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onClick={handleClick}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
      }}
      className={`fixed top-0 left-0 z-40 w-14 h-14 rounded-2xl bg-amber-500 hover:bg-amber-400 text-[#151419] border border-amber-300/60 shadow-xl shadow-black/50 flex items-center justify-center touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
        isDragging ? 'cursor-grabbing scale-105' : 'cursor-grab'
      }`}
    >
      <MapPin className="w-6 h-6" />
    </button>
  );
};
