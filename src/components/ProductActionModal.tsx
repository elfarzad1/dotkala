import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Camera, 
  Sparkles, 
  Layers, 
  Maximize2, 
  Ruler, 
  Building2, 
  Heart, 
  Share2, 
  ChevronLeft, 
  ChevronRight,
  Palette,
  Tag,
  CheckCircle2
} from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { showAppToast } from './common/Toast';

interface ProductActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: any | null;
  language: Language;
  theme: 'light' | 'dark';
  onLaunchAR: (product: any) => void;
  onLaunchDecor: (product: any) => void;
  onLaunchAtelier: (product: any) => void;
  onLaunch3DSim: (product: any) => void;
  onViewSellerBoutique?: (sellerName: string) => void;
}

export default function ProductActionModal({
  isOpen,
  onClose,
  product,
  language,
  theme,
  onLaunchAR,
  onLaunchDecor,
  onLaunchAtelier,
  onLaunch3DSim,
  onViewSellerBoutique
}: ProductActionModalProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';
  const { favorites, toggleFavorite, allUserProfiles } = useAuth();

  if (!isOpen || !product) return null;

  const isFavorited = favorites.includes(product.id);

  // Find seller details
  const sellerProfile = allUserProfiles?.find(
    u => u.displayName?.toLowerCase().trim() === (product.sellerName || product.seller_name || '').toLowerCase().trim()
  );

  const sellerLogo = sellerProfile?.companyLogo || product.sellerLogo;
  const sellerName = product.sellerName || product.seller_name || sellerProfile?.displayName || (isFa ? 'پاساژ دیجیتال dotVisionX' : 'dotVisionX Digital Mall');

  const getCategoryTitle = (cat?: string) => {
    switch (cat) {
      case 'rug':
        return isFa ? 'کفپوش غیرتکرارپذیر (فرش و گلیم)' : 'Non-repeatable Rug';
      case 'table-rug':
        return isFa ? 'دیوارپوش غیرتکرارپذیر (تابلوفرش و نقاشی)' : 'Pictorial Tapestry & Wall Art';
      case 'floor-covering':
        return isFa ? 'کفپوش تکرارپذیر (پارکت و سنگ کف)' : 'Repeatable Flooring';
      case 'wall-covering':
        return isFa ? 'دیوارپوش تکرارپذیر (کاغذ دیواری)' : 'Repeatable Wall Covering';
      default:
        return isFa ? 'کالای دکوراتیو' : 'Decor Item';
    }
  };

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('productId', product.id);
      navigator.clipboard.writeText(url.toString());
      showAppToast({
        type: 'success',
        title: isFa ? 'لینک مستقیم محصول کپی شد' : 'Product link copied!',
      });
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
        {/* Backdrop blur */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/75 backdrop-blur-md"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 20 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className={`relative w-full max-w-4xl max-h-[92vh] rounded-3xl border shadow-2xl overflow-hidden flex flex-col z-10 ${
            isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-[#0d0d12] border-white/10 text-white'
          }`}
          dir={isFa ? 'rtl' : 'ltr'}
        >
          {/* Header */}
          <div className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 ${
            isLight ? 'border-slate-100 bg-slate-50/70' : 'border-white/5 bg-black/20'
          }`}>
            <div className="flex items-center gap-3">
              {sellerLogo ? (
                <div className="h-10 min-w-[40px] max-w-[120px] px-2 py-1 rounded-xl bg-white border border-amber-500/20 shadow-sm flex items-center justify-center overflow-hidden">
                  <img src={sellerLogo} alt={sellerName} className="max-h-full max-w-full object-contain" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold">
                  <Building2 className="w-5 h-5" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase text-amber-500 tracking-wider">
                    {getCategoryTitle(product.category)}
                  </span>
                </div>
                <h3 className="text-sm font-black tracking-tight">{sellerName}</h3>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleCopyLink}
                className={`p-2 rounded-xl border transition active:scale-95 cursor-pointer ${
                  isLight ? 'border-slate-200 hover:bg-slate-100 text-slate-600' : 'border-white/10 hover:bg-white/5 text-gray-300'
                }`}
                title={isFa ? 'کپی لینک مستقیم' : 'Copy link'}
              >
                <Share2 className="w-4 h-4" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(product.id);
                }}
                className={`p-2 rounded-xl border transition active:scale-95 cursor-pointer ${
                  isFavorited
                    ? 'border-red-500/30 bg-red-500/10 text-red-500'
                    : isLight ? 'border-slate-200 hover:bg-slate-100 text-slate-600' : 'border-white/10 hover:bg-white/5 text-gray-300'
                }`}
                title={isFa ? 'افزودن به علاقه‌مندی‌ها' : 'Favorite'}
              >
                <Heart className={`w-4 h-4 ${isFavorited ? 'fill-red-500' : ''}`} />
              </button>
              <button
                onClick={onClose}
                className={`p-2 rounded-xl border transition active:scale-95 cursor-pointer ${
                  isLight ? 'border-slate-200 hover:bg-slate-100 text-slate-600' : 'border-white/10 hover:bg-white/5 text-gray-300'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Modal Content Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              
              {/* Product Photo & Badges (5 cols) */}
              <div className="md:col-span-5 space-y-3">
                <div className={`relative aspect-square rounded-2xl overflow-hidden border shadow-inner ${
                  isLight ? 'border-slate-200 bg-slate-100' : 'border-white/10 bg-black/40'
                }`}>
                  <img
                    src={product.customTextureUrl || product.imageUrl}
                    alt={product.titleFa || product.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                  
                  {/* Floating Badges */}
                  <div className="absolute bottom-3 inset-x-3 flex items-center justify-between text-white text-[11px] font-bold">
                    {product.width && product.height && <span className="flex items-center gap-1.5 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10">
                      <Ruler className="w-3.5 h-3.5 text-amber-400" />
                      <span>{product.width} × {product.height} {isFa ? 'سانتی‌متر' : 'cm'}</span>
                    </span>}
                    {product.material && (
                      <span className="flex items-center gap-1 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10">
                        <Tag className="w-3 h-3 text-sky-400" />
                        <span>{product.material}</span>
                      </span>
                    )}
                  </div>
                </div>

                {onViewSellerBoutique && (
                  <button
                    onClick={() => {
                      onClose();
                      onViewSellerBoutique(sellerName);
                    }}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-black border transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer ${
                      isLight 
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 hover:bg-amber-500/20' 
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                    <span>{isFa ? `ورود به غرفه اختصاصی ${sellerName} (کاتالوگ برند)` : `Visit ${sellerName} Boutique`}</span>
                  </button>
                )}
              </div>

              {/* Product Info & Action Triggers (7 cols) */}
              <div className="md:col-span-7 space-y-5">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight leading-snug">
                    {isFa ? (product.titleFa || product.title) : (product.titleEn || product.titleFa || product.title)}
                  </h2>
                  {product.descriptionFa && (
                    <p className="text-xs text-gray-400 leading-relaxed mt-2 font-medium">
                      {isFa ? product.descriptionFa : (product.descriptionEn || product.descriptionFa)}
                    </p>
                  )}
                </div>

                {/* THE 4 GOLDEN SIMULATION ACTION TRIGGERS */}
                <div className="space-y-2.5 pt-2">
                  <div className="flex items-center gap-2 text-xs font-black text-amber-500 uppercase tracking-wider">
                    <Sparkles className="w-4 h-4 animate-pulse" />
                    <span>{isFa ? 'انتخاب حالت پرو و تست اختصاصی (۴ شیوه نمایش هوشمند):' : 'Select Visualization Mode (4 Smart Modes):'}</span>
                  </div>

                  {/* ACTION 1: AR CAMERA */}
                  <button
                    onClick={() => {
                      onClose();
                      onLaunchAR(product);
                    }}
                    className="group w-full p-4 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-500 hover:to-indigo-600 text-white shadow-lg shadow-blue-500/20 border border-blue-400/30 transition-all active:scale-[0.98] text-right flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Camera className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <div className="text-sm font-black flex items-center gap-2">
                          <span>{isFa ? 'پرو آنلاین با دوربین واقعی (AR Camera)' : 'Live Mobile AR Camera'}</span>
                          <span className="px-1.5 py-0.2 rounded bg-white/20 text-[9px] font-black uppercase">
                            {isFa ? 'پیشنهادی' : 'Instant'}
                          </span>
                        </div>
                        <p className="text-[11px] text-blue-100 font-medium mt-0.5 opacity-90">
                          {isFa 
                            ? 'جانمایی زنده و خودکار ابعاد روی کف یا دیوار واقعی منزل شما با دوربین موبایل' 
                            : 'Project live onto your floor/wall using mobile WebAR'}
                        </p>
                      </div>
                    </div>
                    {isFa ? <ChevronLeft className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:-translate-x-1" /> : <ChevronRight className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:translate-x-1" />}
                  </button>

                  {/* ACTION 2: PREMADE DECOR */}
                  <button
                    onClick={() => {
                      onClose();
                      onLaunchDecor(product);
                    }}
                    className="group w-full p-4 rounded-2xl bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700 hover:from-amber-500 hover:to-yellow-500 text-white shadow-lg shadow-amber-500/20 border border-amber-400/30 transition-all active:scale-[0.98] text-right flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Palette className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <div className="text-sm font-black">
                          {isFa ? 'مشاهده در دکور آماده مبله (سالن پذیرایی)' : 'View in 3D Furnished Living Room'}
                        </div>
                        <p className="text-[11px] text-amber-100 font-medium mt-0.5 opacity-90">
                          {isFa 
                            ? 'تست در دکور سه‌بعدی سالن و اتاق با قابلیت تغییر رنگ مبل و نور محیط' 
                            : 'Simulate with luxury sofas, coffee tables & room lighting'}
                        </p>
                      </div>
                    </div>
                    {isFa ? <ChevronLeft className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:-translate-x-1" /> : <ChevronRight className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:translate-x-1" />}
                  </button>

                  {/* ACTION 3: FINAL ATELIER MULTI-SELECTION */}
                  <button
                    onClick={() => {
                      onClose();
                      onLaunchAtelier(product);
                    }}
                    className="group w-full p-4 rounded-2xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-purple-700 hover:from-purple-500 hover:to-fuchsia-500 text-white shadow-lg shadow-purple-500/20 border border-purple-400/30 transition-all active:scale-[0.98] text-right flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0 shadow-inner group-hover:scale-110 transition-transform">
                        <Layers className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <div className="text-sm font-black">
                          {isFa ? 'آتلیه انتخاب نهایی و مقایسه چندتایی (انیمیشن ۵ ثانیه‌ای)' : 'Multi-Product Atelier Sequencer'}
                        </div>
                        <p className="text-[11px] text-purple-100 font-medium mt-0.5 opacity-90">
                          {isFa 
                            ? 'مقایسه این طرح با سایر طرح‌های گالری به صورت ترانزیشن متحرک سه‌بعدی' 
                            : 'Cross-fade animation comparison with up to 5 items'}
                        </p>
                      </div>
                    </div>
                    {isFa ? <ChevronLeft className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:-translate-x-1" /> : <ChevronRight className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:translate-x-1" />}
                  </button>

                  {/* ACTION 4: 3D SIMULATOR WITH SMART RULER */}
                  <button
                    onClick={() => {
                      onClose();
                      onLaunch3DSim(product);
                    }}
                    className={`group w-full p-3.5 rounded-2xl border transition-all active:scale-[0.98] text-right flex items-center justify-between cursor-pointer ${
                      isLight 
                        ? 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-800' 
                        : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isLight ? 'bg-white text-slate-700 shadow-sm' : 'bg-black/40 text-gray-300'
                      }`}>
                        <Maximize2 className="w-4.5 h-4.5" />
                      </div>
                      <div>
                        <div className="text-xs font-black">
                          {isFa ? 'شبیه‌ساز سه‌بعدی ابعاد با خط‌کش هوشمند' : 'Interactive 3D Dimensional Studio'}
                        </div>
                        <p className="text-[10px] text-gray-400 font-medium">
                          {isFa ? 'بررسی بافت در نور روز، غروب و شب و تنظیم دستی سایز به سانتی‌متر' : 'Inspect fine woven textures under custom day/sunset/night lighting'}
                        </p>
                      </div>
                    </div>
                    {isFa ? <ChevronLeft className="w-4 h-4 text-gray-400 group-hover:text-amber-500 transition-transform group-hover:-translate-x-1" /> : <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-amber-500 transition-transform group-hover:translate-x-1" />}
                  </button>
                </div>
              </div>

            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
