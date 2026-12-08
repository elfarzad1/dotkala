import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Category } from '../types';
import { useCatalog } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { formatLocalizedNumber } from '../utils/i18n';
import {
  DEFAULT_HERO_SLIDES,
  buildHeroGradientOverlay,
  isDarkHexColor,
  resolveHeroSlideImage,
  resolveHeroSurfaceColor,
} from '../utils/heroSlides';
import ResponsiveImage from './common/ResponsiveImage';

interface DecorHeroProps {
  onSelectCategory: (category: Category) => void;
  onOpenStudio: () => void;
}

export default function DecorHero({ onSelectCategory, onOpenStudio }: DecorHeroProps) {
  const { activeHeroSlides } = useCatalog();
  const { language, isFa } = useLanguage();
  const slides = activeHeroSlides.length > 0 ? activeHeroSlides : DEFAULT_HERO_SLIDES;

  const [active, setActive] = useState(0);
  const [interacting, setInteracting] = useState(false);
  const reducedMotion = useReducedMotion();

  const safeActive = slides.length > 0 ? active % slides.length : 0;

  useEffect(() => {
    if (interacting || reducedMotion || slides.length <= 1) return;
    const timer = window.setInterval(
      () => setActive(current => (current + 1) % slides.length),
      7000
    );
    return () => window.clearInterval(timer);
  }, [interacting, reducedMotion, slides.length]);

  const slide = slides[safeActive] || DEFAULT_HERO_SLIDES[0];
  const slideImageSrc = resolveHeroSlideImage(slide.imageUrl);
  const slideTitle = (isFa ? slide.title : (slide.titleEn || slide.title)) || '';
  const slideDescription = isFa ? slide.description : (slide.descriptionEn || slide.description);
  const slideActionLabel =
    (isFa ? slide.actionLabel : (slide.actionLabelEn || slide.actionLabel)) ||
    (isFa ? 'مشاهده' : 'Explore');
  const showCtaButton = slide.actionEnabled !== false && Boolean(slideActionLabel.trim());
  const mobileSurfaceColor =
    slide.overlayEnabled !== false
      ? resolveHeroSurfaceColor(slide.overlayColor)
      : '#14271e';
  const mobileSurfaceDark =
    slide.overlayEnabled !== false ? isDarkHexColor(mobileSurfaceColor) : true;

  const DirectionalArrow = isFa ? ArrowLeft : ArrowRight;
  const PrevChevron = isFa ? ChevronRight : ChevronLeft;
  const NextChevron = isFa ? ChevronLeft : ChevronRight;

  const move = (direction: number) =>
    setActive(current => (current + direction + slides.length) % slides.length);

  const handleSlideAction = () => {
    if (slide.targetType === 'studio') {
      onOpenStudio();
      return;
    }
    if (slide.targetType === 'premade-decor') {
      onSelectCategory('premade-decor');
      return;
    }
    if (slide.targetType === 'category') {
      const val = (slide.targetValue || '').trim();
      if (!val || val === 'categories' || val === '#categories') {
        document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth' });
      } else {
        onSelectCategory(val as Category);
      }
      return;
    }
    if (slide.targetType === 'url') {
      const val = (slide.targetValue || '').trim();
      if (!val) return;
      if (val.startsWith('#')) {
        document.getElementById(val.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      } else if (val.startsWith('/')) {
        window.history.pushState({ npvNavigation: true }, '', val);
        window.dispatchEvent(new PopStateEvent('popstate'));
      } else {
        window.location.assign(val);
      }
    }
  };

  return (
    <section
      aria-label={isFa ? 'برگزیده پاساژ' : 'Featured in DotKala'}
      aria-roledescription="carousel"
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocus={() => setInteracting(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false);
      }}
      style={{ backgroundColor: mobileSurfaceColor }}
      className="relative isolate flex flex-col overflow-hidden rounded-[24px] shadow-[0_18px_42px_-26px_rgba(20,39,30,0.45)] transition-colors duration-300 sm:block sm:min-h-[430px] sm:rounded-[28px]"
    >
      {/* Mobile: Preserves exact desktop landscape framing (1400/765) without side cropping; Desktop: Full-bleed backdrop */}
      <div className="relative aspect-[1400/765] w-full shrink-0 overflow-hidden sm:absolute sm:inset-0 sm:-z-10 sm:aspect-auto sm:h-full">
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={slide.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.65 }}
            className="absolute inset-0"
          >
            <ResponsiveImage
              src={slideImageSrc}
              alt=""
              priority={safeActive === 0}
              widths={[480, 800, 1200, 1600]}
              defaultWidth={1200}
              sizes="100vw"
              onError={() =>
                console.warn('[NPV image] Poster failed to load', {
                  slide: slideTitle,
                  source: slideImageSrc,
                })
              }
              className="h-full w-full object-cover object-center"
            />
            {/* Mobile: Gentle bottom seam blend into text panel; Desktop: Full directional readability gradient */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-10 sm:hidden"
              style={{
                background: `linear-gradient(to top, ${mobileSurfaceColor} 0%, transparent 100%)`,
              }}
            />
            {slide.overlayEnabled !== false && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 hidden sm:block"
                style={{ background: buildHeroGradientOverlay(slide.overlayColor, isFa) }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Text & Primary CTA: Clean panel under image on mobile; Overlaid on desktop */}
      <div
        className={`relative z-10 flex flex-col justify-center px-5 pb-4 pt-3 sm:min-h-[430px] sm:px-12 sm:pb-24 sm:pt-14 sm:text-white ${
          mobileSurfaceDark ? 'text-white' : 'text-[#1e2a24]'
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={slide.id}
            initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.3 }}
            className="max-w-xl"
          >
            <h1 className="max-w-lg text-xl font-black leading-[1.45] sm:text-4xl sm:leading-[1.4]">
              {slideTitle}
            </h1>
            {slideDescription && (
              <p
                className={`mt-2 max-w-md text-xs leading-6 sm:mt-3 sm:text-sm sm:leading-8 sm:text-white/85 ${
                  mobileSurfaceDark ? 'text-white/85' : 'text-[#394b41]'
                }`}
              >
                {slideDescription}
              </p>
            )}
            {showCtaButton && (
              slide.targetType === 'category' &&
              (!slide.targetValue || slide.targetValue === 'categories' || slide.targetValue === '#categories') ? (
                <a
                  href="#categories"
                  className={`mt-4 inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition-colors sm:mt-6 sm:bg-white sm:px-6 sm:py-3 sm:text-[#263c35] sm:hover:bg-[#e5ede5] ${
                    mobileSurfaceDark
                      ? 'bg-white text-[#263c35] hover:bg-[#e5ede5]'
                      : 'bg-[#263c35] text-white hover:bg-[#1b2d27]'
                  }`}
                >
                  {slideActionLabel}
                  <DirectionalArrow size={16} aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleSlideAction}
                  className={`mt-4 inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition-colors cursor-pointer sm:mt-6 sm:bg-white sm:px-6 sm:py-3 sm:text-[#263c35] sm:hover:bg-[#e5ede5] ${
                    mobileSurfaceDark
                      ? 'bg-white text-[#263c35] hover:bg-[#e5ede5]'
                      : 'bg-[#263c35] text-white hover:bg-[#1b2d27]'
                  }`}
                >
                  {slideActionLabel}
                  <DirectionalArrow size={16} aria-hidden="true" />
                </button>
              )
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Carousel Controls: Clean footer bar under text on mobile; Overlaid bottom row on desktop */}
      {slides.length > 1 && (
        <div
          className={`relative z-20 flex items-center justify-between gap-4 border-t px-5 py-3 sm:absolute sm:bottom-7 sm:left-10 sm:right-12 sm:border-t-0 sm:p-0 ${
            mobileSurfaceDark ? 'border-white/10' : 'border-black/10'
          }`}
        >
          <div className="flex items-center gap-2" aria-label={isFa ? 'انتخاب اسلاید' : 'Slide selector'}>
            {slides.map((item, index) => {
              const itemTitle = (isFa ? item.title : (item.titleEn || item.title)) || '';
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setActive(index)}
                  aria-label={
                    isFa
                      ? `نمایش اسلاید ${formatLocalizedNumber(index + 1, language)}: ${itemTitle}`
                      : `Show slide ${formatLocalizedNumber(index + 1, language)}: ${itemTitle}`
                  }
                  aria-current={index === safeActive ? 'true' : undefined}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    index === safeActive
                      ? mobileSurfaceDark
                        ? 'w-8 bg-white'
                        : 'w-8 bg-[#263c35] sm:bg-white'
                      : mobileSurfaceDark
                        ? 'w-2 bg-white/45 hover:bg-white/75'
                        : 'w-2 bg-[#263c35]/35 hover:bg-[#263c35]/65 sm:bg-white/45 sm:hover:bg-white/75'
                  }`}
                />
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label={isFa ? 'اسلاید قبلی' : 'Previous slide'}
              className={`flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer sm:border-white/30 sm:bg-black/15 sm:text-white sm:hover:bg-white/20 ${
                mobileSurfaceDark
                  ? 'border-white/25 bg-black/15 text-white hover:bg-white/20'
                  : 'border-black/15 bg-black/5 text-[#1e2a24] hover:bg-black/10'
              }`}
            >
              <PrevChevron size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label={isFa ? 'اسلاید بعدی' : 'Next slide'}
              className={`flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer sm:border-white/30 sm:bg-black/15 sm:text-white sm:hover:bg-white/20 ${
                mobileSurfaceDark
                  ? 'border-white/25 bg-black/15 text-white hover:bg-white/20'
                  : 'border-black/15 bg-black/5 text-[#1e2a24] hover:bg-black/10'
              }`}
            >
              <NextChevron size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
