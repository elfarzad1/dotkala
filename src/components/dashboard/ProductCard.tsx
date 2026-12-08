import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ProductItem, ProductType } from '../../types/database';
import { Heart, Image as ImageIcon, Sparkles, Loader2 } from 'lucide-react';
import { preloadImage } from '../../utils/imageCompressor';
import { useCatalog } from '../../contexts/AuthContext';
import { getEffectiveProductCategorySlug, resolveCategoryDef } from '../../utils/productCategories';
import ResponsiveImage from '../common/ResponsiveImage';

export interface ProductCardProps {
  key?: string;
  product: ProductItem;
  isFa: boolean;
  onLaunch: (category: ProductType, presetId: string) => void;
  onFavToggle: (productId: string) => void;
  isFav: boolean;
  isLight?: boolean;
}

export const ProductCard = React.memo(function ProductCard({ product, isFa, onLaunch, onFavToggle, isFav, isLight = false }: ProductCardProps) {
  const { categories } = useCatalog();
  const [isLoading, setIsLoading] = useState(false);
  const catDef = resolveCategoryDef(getEffectiveProductCategorySlug(product, categories), categories);

  const handleLaunchClick = async () => {
    setIsLoading(true);
    try {
      if (product.imageUrl) {
        await preloadImage(product.imageUrl);
      }
    } catch {
      // preload fallback handled quietly
    } finally {
      setIsLoading(false);
    }
    onLaunch(product.category, product.id);
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      className={`p-3 sm:p-4 rounded-[22px] border transition-all flex flex-col justify-between ${
        isLight
          ? 'bg-white border-[#dce4db] hover:border-[#304b3d] text-[#25332d] shadow-xs'
          : 'bg-white/[0.03] border-white/10 hover:border-[#91ad98] text-slate-100'
      }`}
    >
      <div className="space-y-3.5">
        {/* Visual Showcase */}
        <div
          className={`relative aspect-square rounded-xl overflow-hidden border flex items-center justify-center ${
            isLight ? 'bg-[#f7f6f2] border-[#dce4db]' : 'bg-slate-950 border-white/5'
          }`}
        >
          {product.imageUrl ? (
            <ResponsiveImage
              src={product.imageUrl}
              alt={product.titleFa || product.titleEn || ''}
              widths={[320, 480, 640]}
              defaultWidth={480}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageIcon className={`w-8 h-8 ${isLight ? 'text-[#9aa8a0]' : 'text-slate-700'}`} />
          )}

          {/* Action Heart button */}
          <button
            type="button"
            onClick={() => onFavToggle(product.id)}
            aria-label={isFa ? 'تغییر علاقه‌مندی' : 'Toggle favorite'}
            aria-pressed={isFav}
            className={`absolute top-2 right-2 w-11 h-11 flex items-center justify-center rounded-full backdrop-blur-md border transition-all cursor-pointer ${
              isFav
                ? 'bg-rose-500/20 border-rose-500 text-rose-500'
                : isLight
                  ? 'bg-white/85 border-[#dce4db] text-[#4c5e56] hover:text-[#25332d]'
                  : 'bg-black/40 border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
          </button>

          {/* Category Tag */}
          <div
            className={`absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded text-[10px] font-bold border ${
              isLight
                ? 'bg-white/90 border-[#dce4db] text-[#304b3d]'
                : 'bg-black/65 border-white/10 text-cyan-300'
            }`}
          >
            {catDef ? (isFa ? catDef.nameFa : catDef.nameEn) : product.category}
          </div>
        </div>

        {/* Title and Seller details */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <h4 className={`text-sm font-black truncate ${isLight ? 'text-[#25332d]' : 'text-slate-100'}`}>
              {isFa ? product.titleFa : product.titleEn}
            </h4>
          </div>
          <div className={`flex items-center gap-1 text-[11px] ${isLight ? 'text-[#64756d]' : 'text-slate-400'}`}>
            <span className="font-bold">{isFa ? 'فروشنده:' : 'Partner:'}</span>
            <span className="truncate">{product.sellerName}</span>
          </div>
          {(isFa ? product.descriptionFa : product.descriptionEn || product.descriptionFa)?.trim() && (
            <p className={`text-[11px] leading-5 line-clamp-2 ${isLight ? 'text-[#5b6c63]' : 'text-slate-300'}`}>
              {(isFa ? product.descriptionFa : product.descriptionEn || product.descriptionFa)?.trim()}
            </p>
          )}
          {product.price != null && (
            <p className={`pt-1 text-xs font-bold tabular-nums ${isLight ? 'text-[#304b3d]' : 'text-slate-200'}`}>
              {Number(product.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
            </p>
          )}
        </div>

        {/* Dynamic Hashtags/Tags Cloud */}
        <div className="flex flex-wrap gap-1">
          {(product.tags || []).slice(0, 4).map((tag, idx) => (
            <span
              key={idx}
              className={`text-[10px] px-1.5 py-0.5 rounded border ${
                isLight
                  ? 'bg-[#f7f6f2] text-[#4c5e56] border-[#dce4db]'
                  : 'bg-white/5 text-slate-300 border-white/5'
              }`}
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>

      <button
        type="button"
        disabled={isLoading}
        onClick={handleLaunchClick}
        className={`w-full mt-4 min-h-11 py-2.5 rounded-xl bg-[#304b3d] hover:bg-[#405f4d] text-[#ffffff] font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
          isLoading ? 'opacity-80 cursor-wait' : ''
        }`}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{isFa ? 'در حال بارگذاری تصویر...' : 'Loading HD Image...'}</span>
          </>
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isFa ? 'مشاهده و بررسی' : 'View and explore'}</span>
          </>
        )}
      </button>
    </motion.div>
  );
});

export default ProductCard;
