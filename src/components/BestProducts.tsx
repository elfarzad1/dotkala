import { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ProductItem, ProductType } from '../types/database';
import { getEffectiveProductCategorySlug } from '../utils/productCategories';
import { rankProducts } from '../utils/rankProducts';
import { useReviews } from '../contexts/ReviewsContext';
import { useCatalog } from '../contexts/AuthContext';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import SEO from './SEO';
import ResponsiveImage from './common/ResponsiveImage';

const PAGE_SIZE = 12;

export default function BestProducts({ products, selectedCategory, onSelectCategory, onProduct, onBack, onOpenCart }: { products: ProductItem[]; selectedCategory: string | null; onSelectCategory: (category: ProductType) => void; onProduct: (product: ProductItem) => void; onBack: () => void; onOpenCart?: () => void }) {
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

  return <div dir="rtl" className="min-h-screen bg-[#f7f6f2] text-[#25332d] pb-24">
    <SEO
      title="محصولات با بالاترین امتیاز | dotVisionX"
      description="پرامتیازترین محصولات فرش، کف‌پوش، دیوارپوش و تابلوفرش به انتخاب خریداران dotVisionX."
      language="fa"
      seoEntityType="page"
      seoEntityKey="/dotkala/best-products"
    />
    <header className={`sticky top-0 z-20 border-b border-[#e6e9e2] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
        <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-1.5 text-xs sm:text-sm font-bold text-[#304b3d] hover:underline shrink-0 cursor-pointer">
          <ArrowRight size={16} />
          <span>بازگشت</span>
        </button>
        <TopHeaderTools language="fa" onOpenCart={onOpenCart} />
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-5 pt-8">
      <h1 className="text-3xl font-black">محصولات با بالاترین امتیاز</h1>
      {displayCategories.map(category => {
        const items = rankedByCategory.get(category.slug) || [];
        return <section key={category.slug} className="mt-10">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">{category.nameFa}</h2>
            {!selectedCategory && <button type="button" className="text-sm underline" onClick={() => onSelectCategory(category.slug)}>مشاهده همه</button>}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
            {items.slice(0, selectedCategory ? visibleCount : 4).map(product => {
              const r = getProductRating(product.id);
              return <button type="button" key={product.id} onClick={() => onProduct(product)} className="overflow-hidden rounded-2xl bg-white text-right shadow-sm">
                <span className="flex aspect-square w-full items-center justify-center bg-[#eef3ec]">
                  {product.imageUrl ? <ResponsiveImage src={product.imageUrl} alt={product.titleFa || ''} widths={[320, 480, 640]} defaultWidth={480} sizes="(max-width: 768px) 50vw, 25vw" className="h-full w-full object-cover" /> : <span className="text-xs text-[#78877e]">بدون تصویر</span>}
                </span>
                <span className="block p-4">
                  <strong className="block line-clamp-1 text-sm">{product.titleFa}</strong>
                  {product.descriptionFa?.trim() && (
                    <span className="mt-1.5 block text-xs leading-5 text-[#66756d] line-clamp-2">
                      {product.descriptionFa.trim()}
                    </span>
                  )}
                  <span className="mt-2 block text-xs text-[#78877e]">{r.reviewCount ? `★ ${r.avgRating} · ${r.reviewCount} رأی` : 'هنوز امتیازی ثبت نشده'}</span>
                </span>
              </button>;
            })}
          </div>
          {!items.length && <p className="mt-4 text-sm text-slate-500">محصولی در این دسته وجود ندارد.</p>}
          {selectedCategory && visibleCount < items.length && <div className="mt-8 flex justify-center"><button type="button" onClick={() => setVisibleCount(count => count + PAGE_SIZE)} className="rounded-xl bg-[#25332d] px-6 py-3 text-sm font-bold text-white">نمایش بیشتر</button></div>}
        </section>;
      })}
    </main>
  </div>;
}
