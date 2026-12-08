import { useEffect, useRef, useState, useCallback, type ReactNode, type MouseEvent } from 'react';
import { ChevronLeft, ChevronRight, Grid2X2, Pause, Play } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';
import { formatLocalizedNumber } from '../utils/i18n';

interface CategoryCarouselProps {
  children: ReactNode;
  count: number;
  onViewAllCategories?: () => void;
}

export default function CategoryCarousel({
  children,
  count,
  onViewAllCategories,
}: CategoryCarouselProps) {
  const { language, isFa } = useLanguage();
  const trackRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [canScroll, setCanScroll] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const reducedMotion = useReducedMotion();

  const updateScrollMetrics = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    setCanScroll(maxScroll > 2);
    if (maxScroll <= 2) {
      setScrollProgress(0);
    } else {
      const ratio = Math.min(1, Math.max(0, Math.abs(track.scrollLeft) / maxScroll));
      setScrollProgress(ratio);
    }
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    updateScrollMetrics();
    const observer = new ResizeObserver(updateScrollMetrics);
    observer.observe(track);
    track.addEventListener('scroll', updateScrollMetrics, { passive: true });
    return () => {
      observer.disconnect();
      track.removeEventListener('scroll', updateScrollMetrics);
    };
  }, [count, isFa, updateScrollMetrics]);

  const move = useCallback(
    (direction: number) => {
      const track = trackRef.current;
      if (!track) return;
      const card = track.firstElementChild as HTMLElement | null;
      const gap = Number.parseFloat(window.getComputedStyle(track).columnGap) || 0;
      const step = (card?.offsetWidth || track.clientWidth / 2) + gap;
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      const absScroll = Math.abs(track.scrollLeft);
      const targetSign = isFa ? -1 : 1;

      if (direction > 0 && absScroll >= maxScroll - 2) {
        track.scrollTo({ left: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
      } else if (direction < 0 && absScroll < 2) {
        track.scrollTo({ left: targetSign * maxScroll, behavior: reducedMotion ? 'instant' : 'smooth' });
      } else {
        track.scrollBy({
          left: targetSign * direction * step,
          behavior: reducedMotion ? 'instant' : 'smooth',
        });
      }
    },
    [isFa, reducedMotion]
  );

  const handleBarJump = (e: MouseEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    const bar = barRef.current;
    if (!track || !bar) return;
    const rect = bar.getBoundingClientRect();
    const pct = isFa
      ? Math.min(1, Math.max(0, (rect.right - e.clientX) / rect.width))
      : Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    const targetLeft = isFa ? -pct * maxScroll : pct * maxScroll;
    track.scrollTo({ left: targetLeft, behavior: reducedMotion ? 'instant' : 'smooth' });
    setPaused(true);
  };

  useEffect(() => {
    if (!canScroll || paused || interacting || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) move(1);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [canScroll, paused, interacting, reducedMotion, move]);

  const PrevChevron = isFa ? ChevronRight : ChevronLeft;
  const NextChevron = isFa ? ChevronLeft : ChevronRight;

  return (
    <div
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocus={() => setInteracting(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false);
      }}
    >
      {/* Mobile: 2 rows flowing horizontally so 4 cards appear at once cleanly; Desktop: single 4-up scrollable row */}
      <div
        ref={trackRef}
        onTouchStart={() => setPaused(true)}
        aria-label={
          isFa
            ? 'دسته‌های محصولات؛ برای دیدن دسته‌های بیشتر ورق بزنید'
            : 'Product categories; swipe or scroll to see more'
        }
        className="no-scrollbar mt-7 grid grid-rows-2 grid-flow-col auto-cols-[calc(50%-6px)] gap-3 overflow-x-auto overscroll-x-contain pb-2 snap-x snap-mandatory [scroll-behavior:smooth] sm:flex sm:flex-nowrap sm:gap-4"
      >
        {children}
      </div>

      {/* Prominent interactive scroll bar + centered "View All Categories" button */}
      <div className="mt-4 space-y-3">
        {canScroll && (
          <div className="flex items-center gap-3">
            <div
              ref={barRef}
              onClick={handleBarJump}
              role="slider"
              aria-label={isFa ? 'نوار پیمایش دسته‌بندی‌ها' : 'Category scroll progress'}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(scrollProgress * 100)}
              tabIndex={0}
              className="relative h-3.5 flex-1 cursor-pointer overflow-hidden rounded-full border border-[#d7ded7] bg-[#e8ede6]"
            >
              <div
                className={`absolute top-0 bottom-0 rounded-full bg-[#304b3d] transition-all duration-150 ${
                  isFa ? 'right-0' : 'left-0'
                }`}
                style={{
                  width: '34%',
                  transform: `translateX(${(isFa ? -1 : 1) * scrollProgress * 194}%)`,
                }}
              />
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((value) => !value)}
                aria-label={
                  paused
                    ? (isFa ? 'پخش خودکار دسته‌ها' : 'Resume category auto-scroll')
                    : (isFa ? 'توقف چرخش دسته‌ها' : 'Pause category auto-scroll')
                }
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d7ded7] bg-white text-[#304b3d] hover:bg-[#edf2ea] transition cursor-pointer"
              >
                {paused ? <Play size={15} /> : <Pause size={15} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaused(true);
                  move(-1);
                }}
                aria-label={isFa ? 'دسته قبلی' : 'Previous category'}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d7ded7] bg-white text-[#304b3d] hover:bg-[#edf2ea] transition cursor-pointer"
              >
                <PrevChevron size={18} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaused(true);
                  move(1);
                }}
                aria-label={isFa ? 'دسته بعدی' : 'Next category'}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d7ded7] bg-white text-[#304b3d] hover:bg-[#edf2ea] transition cursor-pointer"
              >
                <NextChevron size={18} />
              </button>
            </div>
          </div>
        )}

        {onViewAllCategories && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={onViewAllCategories}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#304b3d] bg-white px-6 py-2 text-xs font-black text-[#304b3d] shadow-xs hover:bg-[#304b3d] hover:text-white transition cursor-pointer"
            >
              <Grid2X2 size={15} />
              <span>
                {isFa
                  ? `مشاهده همه دسته‌ها (${formatLocalizedNumber(count, language)})`
                  : `View All Categories (${formatLocalizedNumber(count, language)})`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
