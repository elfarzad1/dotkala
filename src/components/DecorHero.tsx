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
  resolveHeroSlideImage,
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
      className="relative isolate min-h-[390px] overflow-hidden rounded-[28px] bg-[#263c35] sm:min-h-[430px]"
    >
      <AnimatePresence initial={false} mode="sync">
        <motion.div
          key={slide.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.65 }}
          className="absolute inset-0 -z-10"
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
            className="h-full w-full object-cover"
          />
          {slide.overlayEnabled !== false && (
            <div
              className="absolute inset-0"
              style={{ background: buildHeroGradientOverlay(slide.overlayColor, isFa) }}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <div className="relative z-10 flex min-h-[390px] flex-col justify-center px-7 pb-24 pt-10 text-white sm:min-h-[430px] sm:px-12 sm:pb-24 sm:pt-14">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={slide.id}
            initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.3 }}
            className="max-w-xl"
          >
            <h1 className="max-w-lg text-3xl font-black leading-[1.4] sm:text-4xl">
              {slideTitle}
            </h1>
            {slideDescription && (
              <p className="mt-3 max-w-md text-sm leading-8 text-white/85">
                {slideDescription}
              </p>
            )}
            {showCtaButton && (
              slide.targetType === 'category' &&
              (!slide.targetValue || slide.targetValue === 'categories' || slide.targetValue === '#categories') ? (
                <a
                  href="#categories"
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-bold text-[#263c35] transition-opacity hover:bg-[#e5ede5]"
                >
                  {slideActionLabel}
                  <DirectionalArrow size={16} aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleSlideAction}
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-bold text-[#263c35] transition-opacity hover:bg-[#e5ede5] cursor-pointer"
                >
                  {slideActionLabel}
                  <DirectionalArrow size={16} aria-hidden="true" />
                </button>
              )
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {slides.length > 1 && (
        <div className="absolute bottom-5 left-6 right-6 z-20 flex items-center justify-between gap-4 sm:bottom-7 sm:left-10 sm:right-12">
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
                    index === safeActive ? 'w-8 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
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
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/15 text-white hover:bg-white/20 cursor-pointer"
            >
              <PrevChevron size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label={isFa ? 'اسلاید بعدی' : 'Next slide'}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/15 text-white hover:bg-white/20 cursor-pointer"
            >
              <NextChevron size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
