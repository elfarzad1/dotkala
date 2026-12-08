import { History, ImageOff, Sparkles } from 'lucide-react';
import { CategoryDefinition, ProductItem, StoreCollection } from '../../types/database';
import { resolveEffectiveDiscount } from '../../utils/discount';
import {
  getEffectiveProductCategorySlug,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../../utils/productCategories';
import { SmartRelatedProductItem } from '../../utils/recommendations';
import ResponsiveImage from '../common/ResponsiveImage';

interface RelatedProductsSectionProps {
  isFa: boolean;
  smartRelated: SmartRelatedProductItem[];
  recentProducts: ProductItem[];
  categories: CategoryDefinition[];
  storeCollections: StoreCollection[];
  onSelectItem: (item: ProductItem) => void;
}

export default function RelatedProductsSection({
  isFa,
  smartRelated,
  recentProducts,
  categories,
  storeCollections,
  onSelectItem,
}: RelatedProductsSectionProps) {
  return (
    <>
      {smartRelated.length > 0 && (
        <section className="mt-12 border-t border-[#e3e9e1] pt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-xl font-black text-[#1e2a24]">
                {isFa ? 'پیشنهاد هوشمند مکمل و ست‌کردن فضا' : 'Smart Complementary Pairings'}
              </h2>
              <p className="mt-1 text-xs text-[#78877e]">
                {isFa
                  ? 'انتخاب‌های مکمل دست‌چین‌شده از دسته‌های هماهنگ برای تکمیل دکوراسیون بدون سردرگمی'
                  : 'Curated cross-category pairings to complete your space without choice overload'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#304b3d] bg-[#edf2ea] px-3 py-1 rounded-full tabular-nums">
              <Sparkles size={13} className="text-[#a18b67]" />
              <span>
                {smartRelated.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                {isFa ? 'پیشنهاد دست‌چین' : 'curated picks'}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {smartRelated.map(({ product: relItem, categoryLabelFa, categoryLabelEn, reasonFa, reasonEn }) => {
              const relTitle = isFa
                ? relItem.titleFa || (relItem as any).nameFa || relItem.titleEn
                : relItem.titleEn || (relItem as any).nameEn || relItem.titleFa;
              const relDesc = (isFa
                ? relItem.descriptionFa
                : relItem.descriptionEn || relItem.descriptionFa
              )?.trim();
              const relImg = relItem.imageUrl;
              const relRules = resolveProductOrderingRules(relItem, categories);
              const relHasPrice =
                relItem.price != null && Number.isFinite(Number(relItem.price)) && Number(relItem.price) > 0;
              const relDisc = resolveEffectiveDiscount(relItem, storeCollections);

              return (
                <button
                  key={relItem.id}
                  type="button"
                  onClick={() => onSelectItem(relItem)}
                  className="relative flex flex-col overflow-hidden rounded-2xl border border-[#e4ebe2] bg-white text-start transition-all duration-200 hover:-translate-y-1 hover:border-[#859c8e] hover:shadow-md group cursor-pointer"
                >
                  {!relRules.priceInquiryOnly && relDisc.hasDiscount && (
                    <span className="absolute start-2 top-2 z-10 rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white shadow-sm tabular-nums">
                      {isFa
                        ? `${relDisc.discountPercent.toLocaleString('fa-IR')}٪`
                        : `-${relDisc.discountPercent}%`}
                    </span>
                  )}
                  <span className="absolute end-2 top-2 z-10 rounded-lg border border-[#dce4db] bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#304b3d] backdrop-blur-xs">
                    {isFa ? categoryLabelFa : categoryLabelEn}
                  </span>

                  <div className="aspect-square w-full overflow-hidden bg-[#eef3ec]">
                    {relImg ? (
                      <ResponsiveImage
                        src={relImg}
                        alt={relTitle}
                        widths={[160, 320, 480]}
                        defaultWidth={320}
                        sizes="(max-width: 640px) 50vw, 25vw"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#9aae9e]">
                        <ImageOff size={24} />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div>
                      <span className="block text-[10px] font-bold text-[#8a6f42] truncate">
                        {isFa ? reasonFa : reasonEn}
                      </span>
                      <span className="mt-1 line-clamp-1 text-xs font-black text-[#1e2a24] group-hover:text-[#304b3d]">
                        {relTitle}
                      </span>
                      {relDesc && (
                        <span className="mt-1 block text-[11px] leading-4 text-[#66756d] line-clamp-2">
                          {relDesc}
                        </span>
                      )}
                      <span className="mt-1 block truncate text-[10px] text-[#78877e]">
                        {relItem.sellerName || (isFa ? 'فروشگاه همکار' : 'Partner')}
                      </span>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-[#f0f4ee] flex items-center justify-between gap-2">
                      {!relRules.priceInquiryOnly && relHasPrice ? (
                        relDisc.hasDiscount && relDisc.originalPrice != null && relDisc.finalPrice != null ? (
                          <span className="flex flex-wrap items-center gap-1 tabular-nums">
                            <span className="text-[10px] text-[#8a998e] line-through">
                              {relDisc.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                            </span>
                            <span className="text-xs font-black text-rose-700">
                              {relDisc.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                              {isFa ? 'تومان' : 'T'}
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-[#304b3d] tabular-nums">
                            {Number(relItem.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                            {isFa ? 'تومان' : 'T'}
                          </span>
                        )
                      ) : (
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                          {isFa ? 'استعلام قیمت' : 'Inquiry'}
                        </span>
                      )}
                      <span className="text-[10px] text-[#52705e] font-bold group-hover:underline shrink-0">
                        {isFa ? 'مشاهده' : 'View'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {recentProducts.length > 0 && (
        <section className="mt-10 border-t border-[#e3e9e1] pt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <History size={18} className="text-[#304b3d]" />
              <div>
                <h2 className="text-lg font-black text-[#1e2a24]">
                  {isFa ? 'بازدیدهای اخیر شما' : 'Recently Viewed'}
                </h2>
                <p className="text-xs text-[#78877e]">
                  {isFa
                    ? 'بازگشت سریع به محصولاتی که پیش‌تر بررسی کرده‌اید'
                    : 'Quick access to items you recently explored'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {recentProducts.map((recentItem) => {
              const catSlug = getEffectiveProductCategorySlug(recentItem, categories);
              const catDef = resolveCategoryDef(catSlug, categories);
              const recTitle = isFa
                ? recentItem.titleFa || recentItem.titleEn
                : recentItem.titleEn || recentItem.titleFa;
              const recDesc = (isFa
                ? recentItem.descriptionFa
                : recentItem.descriptionEn || recentItem.descriptionFa
              )?.trim();
              const recImg = recentItem.imageUrl;
              const recRules = resolveProductOrderingRules(recentItem, categories);
              const recHasPrice =
                recentItem.price != null && Number.isFinite(Number(recentItem.price)) && Number(recentItem.price) > 0;

              return (
                <button
                  key={recentItem.id}
                  type="button"
                  onClick={() => onSelectItem(recentItem)}
                  className="relative flex flex-col overflow-hidden rounded-2xl border border-[#e4ebe2] bg-white text-start transition-all duration-200 hover:-translate-y-1 hover:border-[#859c8e] hover:shadow-md group cursor-pointer"
                >
                  {catDef && (
                    <span className="absolute end-2 top-2 z-10 rounded-lg border border-[#dce4db] bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#304b3d]">
                      {isFa ? catDef.nameFa : catDef.nameEn}
                    </span>
                  )}
                  <div className="aspect-square w-full overflow-hidden bg-[#eef3ec]">
                    {recImg ? (
                      <ResponsiveImage
                        src={recImg}
                        alt={recTitle}
                        widths={[160, 320, 480]}
                        defaultWidth={320}
                        sizes="(max-width: 640px) 50vw, 25vw"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#9aae9e]">
                        <ImageOff size={24} />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div>
                      <span className="line-clamp-1 text-xs font-black text-[#1e2a24]">
                        {recTitle}
                      </span>
                      {recDesc && (
                        <span className="mt-1 block text-[11px] leading-4 text-[#66756d] line-clamp-2">
                          {recDesc}
                        </span>
                      )}
                    </div>
                    <span className="mt-2 block text-[11px] font-bold text-[#304b3d] tabular-nums">
                      {!recRules.priceInquiryOnly && recHasPrice
                        ? `${Number(recentItem.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'T'}`
                        : isFa
                          ? 'استعلام قیمت'
                          : 'Price Inquiry'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
