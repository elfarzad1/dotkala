import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { Language } from '../types';
import { ProductItem, ProductType } from '../types/database';
import { getEffectiveProductCategorySlug } from '../utils/productCategories';
import { rankProducts } from '../utils/rankProducts';
import { useReviews } from '../contexts/ReviewsContext';
import { useCatalog } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { formatLocalizedNumber } from '../utils/i18n';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import SEO from './SEO';
import ResponsiveImage from './common/ResponsiveImage';

const PAGE_SIZE = 12;

export default function BestProducts({
  products,
  selectedCategory,
  language: languageProp,
  onSelectCategory,
  onProduct,
  onBack,
  onOpenCart,
}: {
  products: ProductItem[];
  selectedCategory: string | null;
  language?: Language;
  onSelectCategory: (category: ProductType) => void;
  onProduct: (product: ProductItem) => void;
  onBack: () => void;
  onOpenCart?: () => void;
}) {
  const { language: ctxLanguage } = useLanguage();
  const language = languageProp ?? ctxLanguage;
  const isFa = language === 'fa';
  const dir = isFa ? 'rtl' : 'ltr';
  const BackArrow = isFa ? ArrowRight : ArrowLeft;

  const { getProductRating, loadAllReviews } = useReviews();
  const { categories, activeCategories } = useCatalog();
  const isHeaderVisible = useScrollHeaderVisible(selectedCategory);
  const [seed] = useState(0x51a7c3);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const ranked = useMemo(() => rankProducts(products, getProductRating, seed), [products, getProductRating, seed]);
  const displayCategories = useMemo(() => {
    const source = activeCategories.length > 0 ? activeCategories : categories;
    return source.filter(c => !selectedCategory || c.slug === selectedCategory);
  }, [activeCategories, categories, selectedCategory]);

  const rankedByCategory = useMemo(() => {
    const map = new Map<string, ProductItem[]>();
    for (const p of ranked) {
      const slug = getEffectiveProductCategorySlug(p, categories);
      let list = map.get(slug);
      if (!list) {
        list = [];
        map.set(slug, list);
      }
      list.push(p);
    }
    return map;
  }, [ranked, categories]);

  useEffect(() => {
    loadAllReviews(true);
  }, [loadAllReviews]);

  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [selectedCategory]);

  return (
    <div dir={dir} className={`${isFa ? 'lang-fa' : 'lang-en'} min-h-screen bg-[#f7f6f2] text-[#25332d] pb-24`}>
      <SEO
        title={isFa ? 'محصولات با بالاترین امتیاز | dotVisionX' : 'Top-Rated Products | dotVisionX'}
        description={
          isFa
            ? 'پرامتیازترین محصولات فرش، کف‌پوش، دیوارپوش و تابلوفرش به انتخاب خریداران dotVisionX.'
            : 'Highest-rated rugs, flooring, wall coverings, and wall art curated by dotVisionX shoppers.'
        }
        language={language}
        seoEntityType="page"
        seoEntityKey="/dotkala/best-products"
      />
      <header className={`sticky top-0 z-20 border-b border-[#e6e9e2] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-1.5 text-xs sm:text-sm font-bold text-[#304b3d] hover:underline shrink-0 cursor-pointer">
            <BackArrow size={16} />
            <span>{isFa ? 'بازگشت' : 'Back'}</span>
          </button>
          <TopHeaderTools language={language} onOpenCart={onOpenCart} />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 pt-8">
        <h1 className="text-3xl font-black">
          {isFa ? 'محصولات با بالاترین امتیاز' : 'Top-Rated Products'}
        </h1>
        {displayCategories.map(category => {
          const items = rankedByCategory.get(category.slug) || [];
          const catTitle = isFa ? (category.nameFa || category.nameEn || category.slug) : (category.nameEn || category.nameFa || category.slug);
          return (
            <section key={category.slug} className="mt-10">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">{catTitle}</h2>
                {!selectedCategory && (
                  <button type="button" className="text-sm underline cursor-pointer" onClick={() => onSelectCategory(category.slug)}>
                    {isFa ? 'مشاهده همه' : 'View all'}
                  </button>
                )}
              </div>
              <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
                {items.slice(0, selectedCategory ? visibleCount : 4).map(product => {
                  const r = getProductRating(product.id);
                  const prodTitle = isFa ? (product.titleFa || product.titleEn || '') : (product.titleEn || product.titleFa || '');
                  const prodDesc = (isFa ? product.descriptionFa : (product.descriptionEn || product.descriptionFa))?.trim();
                  return (
                    <button type="button" key={product.id} onClick={() => onProduct(product)} className="overflow-hidden rounded-2xl bg-white text-start shadow-sm cursor-pointer hover:-translate-y-0.5 hover:shadow-md transition">
                      <span className="flex aspect-square w-full items-center justify-center bg-[#eef3ec]">
                        {product.imageUrl ? (
                          <ResponsiveImage
                            src={product.imageUrl}
                            alt={prodTitle}
                            widths={[320, 480, 640]}
                            defaultWidth={480}
                            sizes="(max-width: 768px) 50vw, 25vw"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-xs text-[#78877e]">
                            {isFa ? 'بدون تصویر' : 'No image'}
                          </span>
                        )}
                      </span>
                      <span className="block p-4">
                        <strong className="block line-clamp-1 text-sm">{prodTitle}</strong>
                        {prodDesc && (
                          <span className="mt-1.5 block text-xs leading-5 text-[#66756d] line-clamp-2">
                            {prodDesc}
                          </span>
                        )}
                        <span className="mt-2 block text-xs text-[#78877e] tabular-nums">
                          {r.reviewCount
                            ? isFa
                              ? `★ ${r.avgRating} · ${formatLocalizedNumber(r.reviewCount, language)} رأی`
                              : `★ ${r.avgRating} · ${formatLocalizedNumber(r.reviewCount, language)} reviews`
                            : (isFa ? 'هنوز امتیازی ثبت نشده' : 'No reviews yet')}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {!items.length && (
                <p className="mt-4 text-sm text-slate-500">
                  {isFa ? 'محصولی در این دسته وجود ندارد.' : 'No products in this category yet.'}
                </p>
              )}
              {selectedCategory && visibleCount < items.length && (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount(count => count + PAGE_SIZE)}
                    className="rounded-xl bg-[#25332d] px-6 py-3 text-sm font-bold text-white cursor-pointer"
                  >
                    {isFa ? 'نمایش بیشتر' : 'Show more'}
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </main>
    </div>
  );
}
