import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { buildMediaWidthUrl } from '../../utils/responsiveImage';

interface ProductImageZoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  images: string[];
  initialIndex?: number;
  title?: string;
  isFa?: boolean;
}

const ZOOM_LEVELS = [1, 2, 3] as const;

export const ProductImageZoomModal: React.FC<ProductImageZoomModalProps> = ({
  isOpen,
  onClose,
  images,
  initialIndex = 0,
  title,
  isFa = true,
}) => {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveIndex(Math.min(Math.max(0, initialIndex), Math.max(0, images.length - 1)));
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }, [isOpen, initialIndex, images.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (images.length > 1) {
        if (e.key === 'ArrowRight') {
          setActiveIndex((prev) => (prev + 1) % images.length);
          setZoom(1);
          setPan({ x: 0, y: 0 });
        } else if (e.key === 'ArrowLeft') {
          setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
          setZoom(1);
          setPan({ x: 0, y: 0 });
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, images.length, onClose]);

  if (!isOpen || images.length === 0) return null;

  const activeSrc = buildMediaWidthUrl(images[activeIndex] || images[0], 1200);

  const setZoomClamped = (nextZoom: number) => {
    const clamped = Math.min(3.5, Math.max(1, Number(nextZoom.toFixed(2))));
    setZoom(clamped);
    if (clamped <= 1) {
      setPan({ x: 0, y: 0 });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || zoom <= 1) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const maxOffset = (zoom - 1) * 260;
    setPan({
      x: Math.max(-maxOffset, Math.min(maxOffset, dragStartRef.current.originX + dx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, dragStartRef.current.originY + dy)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    dragStartRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    setZoomClamped(zoom + delta);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-[#141d18]/95 backdrop-blur-md text-white select-none"
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'بزرگنمایی تصویر محصول' : 'Product image zoom lightbox'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top bar */}
      <div
        dir={isFa ? 'rtl' : 'ltr'}
        className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-black/25"
      >
        <div className="min-w-0">
          {title && <p className="text-xs sm:text-sm font-bold text-white truncate">{title}</p>}
          <p className="text-[11px] text-white/65">
            {isFa
              ? 'برای بزرگنمایی کلیک کنید یا اسکرول نمایید — در حالت زوم می‌توانید تصویر را جابجا کنید'
              : 'Click or scroll to zoom, drag to pan'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {ZOOM_LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setZoomClamped(level)}
              className={`min-h-9 min-w-9 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                Math.abs(zoom - level) < 0.15
                  ? 'bg-[#304b3d] text-white border border-white/25'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              {level}x
            </button>
          ))}
          <button
            type="button"
            onClick={() => setZoomClamped(zoom - 0.5)}
            disabled={zoom <= 1}
            aria-label={isFa ? 'کوچک‌نمایی' : 'Zoom out'}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoomClamped(zoom + 0.5)}
            disabled={zoom >= 3.5}
            aria-label={isFa ? 'بزرگ‌نمایی' : 'Zoom in'}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={() => setZoomClamped(1)}
              aria-label={isFa ? 'بازنشانی زوم' : 'Reset zoom'}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 hover:bg-rose-500/80 text-white transition-colors cursor-pointer ms-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Zoom Viewport */}
      <div
        className={`relative flex-1 overflow-hidden flex items-center justify-center p-4 ${
          zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onClick={() => {
          if (zoom === 1) setZoomClamped(2);
        }}
      >
        <img
          src={activeSrc}
          alt={title || (isFa ? 'تصویر محصول' : 'Product photo')}
          draggable={false}
          className="max-h-full max-w-full object-contain rounded-xl transition-transform duration-150 ease-out"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
        />

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
                setZoomClamped(1);
              }}
              aria-label={isFa ? 'تصویر قبلی' : 'Previous photo'}
              className="absolute left-3 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex((prev) => (prev + 1) % images.length);
                setZoomClamped(1);
              }}
              aria-label={isFa ? 'تصویر بعدی' : 'Next photo'}
              className="absolute right-3 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="flex items-center justify-center gap-2 py-3 px-4 border-t border-white/10 bg-black/30 overflow-x-auto">
          {images.map((src, idx) => (
            <button
              key={`${src}-${idx}`}
              type="button"
              onClick={() => {
                setActiveIndex(idx);
                setZoomClamped(1);
              }}
              className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition-all cursor-pointer ${
                idx === activeIndex ? 'border-white scale-105' : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              <img
                src={buildMediaWidthUrl(src, 320)}
                alt=""
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
