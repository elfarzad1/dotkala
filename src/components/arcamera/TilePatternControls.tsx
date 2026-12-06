/**
 * Tile Pattern & Lighting Controls Settings Drawer
 * Renders tuning sliders for tile size, pattern layout, grout color, saturation, contrast,
 * glossiness, specular reflectivity, height offset, and viewport lighting environment.
 */

import React from 'react';
import { TileParams, Category } from '../../types';
import { 
  Sliders, 
  X, 
  Layout, 
  Wallpaper, 
  Sparkles, 
  Sun, 
  RotateCw 
} from 'lucide-react';

const GROUT_COLORS = [
  { value: '#101012', nameFa: 'ذغالی ملایم', nameEn: 'Charcoal' },
  { value: '#78716c', nameFa: 'خاکستری سنگی', nameEn: 'Stone Gray' },
  { value: '#d6d3d1', nameFa: 'کرم پودری', nameEn: 'Warm Cream' },
  { value: '#fafaf9', nameFa: 'سفید صدفی', nameEn: 'Pearl White' },
  { value: '#b45309', nameFa: 'آجری/مسی', nameEn: 'Copper/Terracotta' }
];

export interface TilePatternControlsProps {
  isOpen?: boolean;
  isSettingsOpen?: boolean;
  isLight: boolean;
  isFa: boolean;
  category: Category;
  isRepeating: boolean;
  placementMode: 'floor' | 'wall';
  slabSize: number;
  setSlabSize: (size: number) => void;
  params: TileParams;
  emissive: number;
  metallic: number;
  heightOffset: number;
  arExposure: number;
  arShadowIntensity: number;
  arToneMapping: string;
  arEnvironmentImage: string;
  defaultMetallic: number;
  defaultPattern: 'grid' | 'herringbone' | 'staggered' | 'basketweave' | 'random' | 'single';
  defaultGlossiness: number;
  onClose?: () => void;
  setIsSettingsOpen?: (open: boolean) => void;
  setPlacementMode: React.Dispatch<React.SetStateAction<'floor' | 'wall'>>;
  updateParam: (key: keyof TileParams, value: any) => void;
  setEmissive: (val: number) => void;
  setMetallic: (val: number) => void;
  setHeightOffset: (val: number) => void;
  setArExposure: (val: number) => void;
  setArShadowIntensity: (val: number) => void;
  setArToneMapping: (val: string) => void;
  setArEnvironmentImage: (val: string) => void;
  setParams: React.Dispatch<React.SetStateAction<TileParams>>;
}

export const TilePatternControls: React.FC<TilePatternControlsProps> = ({
  isOpen,
  isSettingsOpen,
  isLight,
  isFa,
  category,
  isRepeating,
  placementMode,
  slabSize,
  setSlabSize,
  params,
  emissive,
  metallic,
  heightOffset,
  arExposure,
  arShadowIntensity,
  arToneMapping,
  arEnvironmentImage,
  defaultMetallic,
  defaultPattern,
  defaultGlossiness,
  onClose,
  setIsSettingsOpen,
  setPlacementMode,
  updateParam,
  setEmissive,
  setMetallic,
  setHeightOffset,
  setArExposure,
  setArShadowIntensity,
  setArToneMapping,
  setArEnvironmentImage,
  setParams,
}) => {
  const panelOpen = isOpen !== undefined ? isOpen : (isSettingsOpen ?? false);
  const handlePanelClose = () => {
    if (onClose) onClose();
    if (setIsSettingsOpen) setIsSettingsOpen(false);
  };

  return (
    <div 
      className={`fixed inset-0 bg-black/60 backdrop-blur-xs z-[10000] transition-all duration-300 flex justify-end ${
        panelOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      onClick={handlePanelClose}
    >
      <div 
        className={`w-full max-w-lg h-full p-6 space-y-5 overflow-y-auto overscroll-contain transition-all duration-300 ease-out transform ${
          isLight 
            ? 'bg-[#f7f6f2] border-l border-[#dce4db] shadow-[-10px_0_40px_rgba(0,0,0,0.06)] text-[#25332d] [&_.text-gray-300]:text-[#40574b] [&_.text-gray-400]:text-[#627569] [&_.text-cyan-300]:text-[#40574b] [&_.text-cyan-400]:text-[#526e5c]' 
            : 'bg-[#17231b] border-l border-white/10 shadow-[-10px_0_40px_rgba(0,0,0,0.2)] text-white'
        } ${
          panelOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`flex items-center justify-between pb-3 border-b ${isLight ? 'border-slate-200' : 'border-white/5'}`}>
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-cyan-500" />
            <div>
              <h3 className={`text-xs md:text-sm font-black ${isLight ? 'text-slate-800' : 'text-white'}`}>
                {isFa ? 'تنظیمات شبیه‌ساز و AR' : 'Simulator & AR settings'}
              </h3>
              <p className="text-[9px] text-cyan-400 font-bold leading-none mt-0.5">
                {isFa ? 'اعمال آنی و زنده تغییرات (بدون دکمه ثبت)' : 'Live Auto-Applied Parameters'}
              </p>
            </div>
          </div>
          <button
            onClick={handlePanelClose}
            aria-label={isFa ? 'بستن تنظیمات' : 'Close settings'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${isLight ? 'bg-white text-[#40574b] border border-[#dce4db]' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Explanatory Banner */}
        <p className={`text-[10px] leading-relaxed p-3 rounded-xl border ${
          isLight 
            ? 'bg-cyan-50/50 border-cyan-200/50 text-slate-700 font-medium' 
            : 'bg-cyan-400/5 border-cyan-400/10 text-gray-400'
        }`}>
          {isFa 
            ? 'ابعاد، رنگ و نور پیش‌نمایش را متناسب با فضای خود تنظیم کنید.' 
            : 'Adjust the dimensions, color, and lighting for your space.'}
        </p>

        {/* 1. SECTION: PLACEMENT & PHYSICAL LAYOUT */}
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 pb-1 border-b border-dashed border-white/5">
            <Layout className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-[10.5px] font-black uppercase text-gray-300">
              {isFa ? '۱. ابعاد فیزیکی و تراز چیدمان' : '1. Physical Layout & Alignment'}
            </span>
          </div>

          {/* Alignment Mode */}
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-gray-400 block">
              {isFa ? 'محل نصب واقعیت افزوده:' : 'AR Placement Alignment Mode:'}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setPlacementMode('floor')}
                className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-[10px] font-black transition cursor-pointer ${
                  placementMode === 'floor'
                    ? 'bg-cyan-500/10 border-cyan-400 text-cyan-300'
                    : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                }`}
              >
                <Layout className="w-4 h-4" />
                <span>{isFa ? 'زمین (افقی)' : 'Floor Slab (Horizontal)'}</span>
              </button>
              <button
                onClick={() => setPlacementMode('wall')}
                className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-[10px] font-black transition cursor-pointer ${
                  placementMode === 'wall'
                    ? 'bg-amber-500/10 border-amber-400 text-amber-300'
                    : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                }`}
              >
                <Wallpaper className="w-4 h-4" />
                <span>{isFa ? 'دیوار (عمودی)' : 'Wall & Wallpaper (Vertical)'}</span>
              </button>
            </div>
          </div>

        {isRepeating && <>
          <div className="space-y-2 rounded-xl border border-[#dce4db] p-3">
            <label className="block text-xs font-bold">{isFa ? 'اندازه سطح ساخته‌شده (متر)' : 'Generated surface size (meters)'}</label>
            <div className="grid grid-cols-3 gap-2">
              {[2.5, 5, 8].map(size => <button type="button" key={size} onClick={() => setSlabSize(size)} aria-pressed={slabSize === size} className={`min-h-11 rounded-lg border text-sm font-bold ${slabSize === size ? 'border-cyan-500 bg-cyan-500 text-white' : 'border-slate-300'}`}>{size} × {size}</button>)}
            </div>
          </div>

        {/* Sliders Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Length */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>
                  {isRepeating 
                    ? (isFa ? 'طول سنگ یا تایل کاغذ دیواری' : 'Tile Length / Strip Width')
                    : (isFa ? 'طول فیزیکی (سانتی‌متر)' : 'Physical Length (cm)')}
                </span>
                <span className="font-mono text-cyan-400 font-bold">{params.width} cm</span>
              </div>
              <input
                type="range"
                min={isRepeating ? "10" : "50"}
                max={isRepeating ? "150" : "400"}
                step={isRepeating ? "5" : "10"}
                value={params.width}
                onChange={(e) => updateParam('width', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>{isRepeating ? "10 cm" : "50 cm"}</span>
                <span>{isRepeating ? "150 cm" : "400 cm"}</span>
              </div>
            </div>

            {/* Width */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>
                  {isRepeating 
                    ? (isFa ? 'عرض سنگ یا تایل کاغذ دیواری' : 'Tile Width / Strip Height')
                    : (isFa ? 'عرض فیزیکی (سانتی‌متر)' : 'Physical Width (cm)')}
                </span>
                <span className="font-mono text-cyan-400 font-bold">{params.height} cm</span>
              </div>
              <input
                type="range"
                min={isRepeating ? "10" : "50"}
                max={isRepeating ? "150" : "400"}
                step={isRepeating ? "5" : "10"}
                value={params.height}
                onChange={(e) => updateParam('height', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>{isRepeating ? "10 cm" : "50 cm"}</span>
                <span>{isRepeating ? "150 cm" : "400 cm"}</span>
              </div>
            </div>

            {/* Pure HD Texture vs 3D Bevel Shadow Filter Toggle */}
            {isRepeating && (
              <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 col-span-1 md:col-span-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs text-gray-300 font-semibold block">
                    {isFa ? 'فیلتر برجستگی لبه تایل‌ها (۳D Bevel):' : '3D Bevel Shadow Filter:'}
                  </label>
                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                    params.disableBevel ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  }`}>
                    {params.disableBevel ? (isFa ? 'صاف و بدون فیلتر (HD)' : 'Pure HD (Flat)') : (isFa ? 'برجستگی سه بعدی' : '3D Bevel On')}
                  </span>
                </div>
                <p className="text-[9px] text-gray-400 leading-normal">
                  {isFa 
                    ? 'غیرفعال‌سازی فیلتر برجستگی باعث می‌شود تصویر تکسچر بدون تغییر کیفیت و کاملاً یک‌دست و شفاف تکرار شود.' 
                    : 'Disable 3D bevel edge shadows to keep the image texture completely flat, pristine HD, and seamless.'}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => updateParam('disableBevel', true)}
                    className={`py-2 px-3 rounded-xl border text-[10px] font-black transition cursor-pointer text-center ${
                      params.disableBevel
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300 ring-1 ring-amber-400/30'
                        : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    {isFa ? 'تصویر صاف و شفاف (HD بدون برجستگی)' : 'Pure HD Flat (No Bevel)'}
                  </button>
                  <button
                    onClick={() => updateParam('disableBevel', false)}
                    className={`py-2 px-3 rounded-xl border text-[10px] font-black transition cursor-pointer text-center ${
                      !params.disableBevel
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 ring-1 ring-cyan-400/30'
                        : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    {isFa ? 'با خطوط برجستگی (3D Bevel)' : '3D Edge Relief'}
                  </button>
                </div>
              </div>
            )}

            {/* Seamless vs Troughed Grout Toggle - Only Repeating */}
            {isRepeating && (
              <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 col-span-1 md:col-span-2">
                <label className="text-xs text-gray-300 font-semibold block">
                  {isFa ? 'حالت چیدمان و درز کاشی‌ها:' : 'Tile Joint Mode:'}
                </label>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => {
                      updateParam('hasGrout', false);
                    }}
                    className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-[10px] font-bold transition cursor-pointer ${
                      params.hasGrout === false
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 ring-1 ring-cyan-400/30'
                        : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    <span>{isFa ? 'چسبیده / بدون درز (Seamless)' : 'Seamless (No Gap)'}</span>
                  </button>
                  <button
                    onClick={() => {
                      updateParam('hasGrout', true);
                      if (params.groutWidth === 0) updateParam('groutWidth', 3);
                    }}
                    className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-[10px] font-bold transition cursor-pointer ${
                      params.hasGrout !== false
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 ring-1 ring-cyan-400/30'
                        : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    <span>{isFa ? 'با فاصله و بندکشی (Grout)' : 'Troughed Grout Gap'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Spacing Grout Slider - Only Repeating & when hasGrout is true */}
            {isRepeating && params.hasGrout !== false && (
              <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
                <div className="flex justify-between text-xs text-gray-300 font-semibold">
                  <span>{isFa ? 'فاصله تایل‌ها (بند ملات)' : 'Spacing Gap / Grout Width'}</span>
                  <span className="font-mono text-cyan-400 font-bold">{params.groutWidth} mm</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="12"
                  step="1"
                  value={params.groutWidth || 3}
                  onChange={(e) => updateParam('groutWidth', Number(e.target.value))}
                  className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
                <div className="flex justify-between text-[8px] text-gray-500">
                  <span>1 mm</span>
                  <span>12 mm</span>
                </div>
              </div>
            )}

            {/* Rotation Angle */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>{isFa ? 'زاویه چرخش کلی طرح' : 'Overall Pattern Rotation'}</span>
                <span className="font-mono text-cyan-400 font-bold">{params.rotation}°</span>
              </div>
              <input
                type="range"
                min="0"
                max="180"
                step="45"
                value={params.rotation}
                onChange={(e) => updateParam('rotation', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>0°</span>
                <span>90°</span>
                <span>180°</span>
              </div>
            </div>

            {/* Random 90° Tile Rotation Toggle - Only Repeating */}
            {isRepeating && (
              <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 col-span-1 md:col-span-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs text-gray-300 font-semibold block">
                    {isFa ? 'چیدمان تکسچر درهم‌ریخته (چرخش تصادفی ضریب ۹°):' : 'Random 90° Texture Rotation:'}
                  </label>
                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                    params.isRandomRotation ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-gray-500/20 text-gray-400'
                  }`}>
                    {params.isRandomRotation ? (isFa ? 'درهم‌ریخته (۹۰°)' : 'Shuffled (90°)') : (isFa ? 'یکدست' : 'Uniform')}
                  </span>
                </div>
                <p className="text-[9px] text-gray-400 leading-normal">
                  {isFa 
                    ? 'هر تایل به صورت مجزا با ضرایب تصادفی (۹۰°، ۱۸۰°، ۲۷۰°، ۳۶۰°) می‌چرخد تا شکل سنگ/چوب طبیعی و غیرتکراری شود.' 
                    : 'Rotates individual tile textures by random 90-degree steps (0°, 90°, 180°, 270°) for natural realistic variation.'}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => updateParam('isRandomRotation', true)}
                    className={`py-2 px-3 rounded-xl border text-[10px] font-black transition cursor-pointer text-center ${
                      params.isRandomRotation
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 ring-1 ring-emerald-400/30'
                        : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    {isFa ? 'فعال (درهم‌ریخته با ضریب ۹۰°)' : 'Enabled (Random 90°)'}
                  </button>
                  <button
                    onClick={() => updateParam('isRandomRotation', false)}
                    className={`py-2 px-3 rounded-xl border text-[10px] font-black transition cursor-pointer text-center ${
                      !params.isRandomRotation
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 ring-1 ring-cyan-400/30'
                        : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    {isFa ? 'غیرفعال (جهت یکدست)' : 'Disabled (Uniform)'}
                  </button>
                </div>
              </div>
            )}

            {/* Pattern Layouts - Only Repeating */}
            {isRepeating && (
              <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 col-span-1 md:col-span-2">
                <label className="text-xs text-gray-300 font-semibold block">
                  {isFa ? 'طرح الگوی چیدمان پترن:' : 'Tile Layout Pattern:'}
                </label>
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {[
                    { id: 'grid', fa: 'ساده (شبکه‌ای)', en: 'Grid' },
                    { id: 'staggered', fa: 'آجری / نیم‌بند', en: 'Staggered' },
                    { id: 'herringbone', fa: 'جناغی', en: 'Herringbone' },
                    { id: 'basketweave', fa: 'حصیری', en: 'Basketweave' },
                    { id: 'random', fa: 'درهم‌ریخته', en: 'Random' },
                  ].map((pat) => {
                    const isSelected = params.pattern === pat.id;
                    return (
                      <button
                        key={pat.id}
                        onClick={() => updateParam('pattern', pat.id as any)}
                        className={`py-2 px-2 text-[9.5px] font-black rounded-xl border transition cursor-pointer text-center ${
                          isSelected 
                            ? 'bg-cyan-400 text-black border-cyan-400 shadow-md font-black' 
                            : 'bg-white/5 text-gray-300 border-white/5 hover:border-white/15'
                        }`}
                      >
                        {isFa ? pat.fa : pat.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Grout Color Selection - Only Repeating & when hasGrout is true */}
          {isRepeating && params.hasGrout !== false && (
            <div className="bg-white/5 p-4 rounded-xl border border-white/5 space-y-2.5">
              <div className="text-xs font-semibold text-gray-300">
                {isFa ? 'رنگ ملات یا پودر بندکشی بین کاشی‌ها:' : 'Cement Grout Line Color:'}
              </div>
              <div className="flex gap-3 flex-wrap">
                {GROUT_COLORS.map((col) => {
                  const isSelected = params.groutColor.toLowerCase() === col.value.toLowerCase();
                  return (
                    <button
                      key={col.value}
                      onClick={() => updateParam('groutColor', col.value)}
                      className={`py-1.5 px-3 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 text-[10px] font-bold ${
                        isSelected 
                          ? 'bg-cyan-500/10 border-cyan-400 text-cyan-300 ring-1 ring-cyan-400/20' 
                          : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                      }`}
                    >
                      <div className="w-3.5 h-3.5 rounded-full border border-black/50" style={{ backgroundColor: col.value }} />
                      <span>{isFa ? col.nameFa : col.nameEn}</span>
                      {isSelected && <span className="text-[8px] text-cyan-400">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          </>}
        </div>

        {isRepeating && <>
        {/* 2. SECTION: COLOR, SHINE & CALIBRATION (BAKED TO TEXTURE) */}
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 pb-1 border-b border-dashed border-white/5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-[10.5px] font-black uppercase text-gray-300">
              {isFa ? '۲. کالیبراسیون رنگ و بافت سه‌بعدی (Bake شده)' : '2. Color & Material Calibration (Baked)'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Anti-Gray Color Boost */}
            <div className="space-y-1.5 bg-cyan-950/20 p-3 rounded-xl border border-cyan-500/20 col-span-1 md:col-span-2 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-cyan-500/15 border border-cyan-400/30 px-1.5 py-0.5 rounded text-[8px] font-bold text-cyan-300">
                <Sparkles className="w-2.5 h-2.5 text-cyan-400 animate-pulse" />
                <span>{isFa ? 'تکنولوژی خودتابشی رفع سفیدی مرده' : 'Self-Illumination Color Fidelity'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-200 font-bold pt-4">
                <span>{isFa ? 'رفع لایه خاکستری و تطابق زنده رنگ (iOS/Android)' : 'Anti-Gray Color Boost (Fidelity)'}</span>
                <span className="font-mono text-cyan-400 font-black">{Math.round(emissive * 100)}%</span>
              </div>
              <p className="text-[9px] text-gray-400 leading-normal">
                {isFa 
                  ? 'موتور شبیه‌ساز ما با فعال‌سازی کانال خودتابشی (Emission) روی بافت PBR، لایه خاکستری iOS را خنثی می‌کند تا رنگ‌های تیره، عمیق بمانند و سفیدها کاملاً درخشان و زنده باشند.'
                  : 'Overrides iOS Quick Look grey shadows. Makes blacks stay true deep charcoal and whites remain pure bright white.'}
              </p>
              <input
                type="range"
                min="0.0"
                max="1.2"
                step="0.05"
                value={emissive}
                onChange={(e) => setEmissive(Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <div className="flex justify-between text-[8px] text-gray-400">
                <span>0% ({isFa ? 'سایه طبیعی محیط' : 'Natural Shading'})</span>
                <span>90% ({isFa ? 'پیش‌فرض طلایی' : 'Golden Default'})</span>
                <span>120% ({isFa ? 'حداکثر درخشندگی' : 'Max Luminosity'})</span>
              </div>
            </div>

            {/* Texture Saturation */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold text-emerald-400">
                <span>{isFa ? 'Bake در فایل' : 'Baked Texture'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'غلظت رنگ طرح (سچوریشن)' : 'Color Saturation'}</span>
                <span className="font-mono text-emerald-400 font-bold">{params.saturation ?? 1.55}</span>
              </div>
              <input
                type="range"
                min="1.0"
                max="2.5"
                step="0.05"
                value={params.saturation ?? 1.55}
                onChange={(e) => updateParam('saturation', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-emerald-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>1.0 (ساده)</span>
                <span>1.55 (پیش‌فرض)</span>
                <span>2.5 (شدید)</span>
              </div>
            </div>

            {/* Texture Contrast */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold text-emerald-400">
                <span>{isFa ? 'Bake در فایل' : 'Baked Texture'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'تباین و کنتراست طرح' : 'Texture Contrast'}</span>
                <span className="font-mono text-emerald-400 font-bold">{params.contrast ?? 1.08}</span>
              </div>
              <input
                type="range"
                min="0.8"
                max="1.5"
                step="0.02"
                value={params.contrast ?? 1.08}
                onChange={(e) => updateParam('contrast', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-emerald-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>0.8 (نرم)</span>
                <span>1.08 (پیش‌فرض)</span>
                <span>1.5 (شدید)</span>
              </div>
            </div>

            {/* Glossiness Slider */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>{isFa ? 'میزان براق بودن (جلا)' : 'Glossiness / Surface Shine'}</span>
                <span className="font-mono text-cyan-400 font-bold">
                  {params.glossiness === 0 ? (isFa ? 'مات' : 'Matte') : params.glossiness > 0.8 ? (isFa ? 'بسیار براق' : 'High Gloss') : `${Math.round(params.glossiness * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min="0.0"
                max="1.0"
                step="0.1"
                value={params.glossiness}
                onChange={(e) => updateParam('glossiness', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>{isFa ? 'مات کامل' : 'Matte (0)'}</span>
                <span>{isFa ? 'شیشه‌ای' : 'Glossy (1)'}</span>
              </div>
            </div>

            {/* Metallic Reflection */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>{isFa ? 'شدت انعکاس و متالیک' : 'Specular Reflectivity'}</span>
                <span className="font-mono text-cyan-400 font-bold">
                  {metallic === 0 ? (isFa ? 'بدون انعکاس' : 'No Specular') : `${Math.round(metallic * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min="0.0"
                max="0.9"
                step="0.05"
                value={metallic}
                onChange={(e) => setMetallic(Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>{isFa ? 'بدون انعکاس' : 'Off'}</span>
                <span>{isFa ? 'انعکاس زیاد' : 'High'}</span>
              </div>
            </div>

            {/* Opacity Blending */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>{isFa ? 'شفافیت تلفیق با واقعیت' : 'AR Opacity blending'}</span>
                <span className="font-mono text-cyan-400 font-bold">{Math.round(params.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="1.0"
                step="0.05"
                value={params.opacity}
                onChange={(e) => updateParam('opacity', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>20%</span>
                <span>100%</span>
              </div>
            </div>

            {/* Height Offset (Ground Clearance) */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold text-emerald-400">
                <span>{isFa ? 'حل مشکل سایه آیفون' : 'iOS Shadow Fix'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'فاصله از زمین (میلی‌متر)' : 'Ground Clearance (mm)'}</span>
                <span className="font-mono text-emerald-400 font-bold">{(heightOffset * 1000).toFixed(0)} mm</span>
              </div>
              <input
                type="range"
                min="1"
                max="50"
                step="1"
                value={heightOffset * 1000}
                onChange={(e) => setHeightOffset(Number(e.target.value) / 1000)}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-emerald-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>1 mm</span>
                <span>8 mm (پیش‌فرض)</span>
                <span>50 mm</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. SECTION: WEB DESKTOP LIGHTING ENVIRONMENT */}
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 pb-1 border-b border-dashed border-white/5">
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-[10.5px] font-black uppercase text-gray-300">
              {isFa ? '۳. نورپردازی پیش‌نمایش وب (کامپیوتر)' : '3. Web Preview Lighting (Viewport)'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Exposure */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold text-amber-400">
                <span>{isFa ? 'فقط وب' : 'Web Only'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'روشنایی کلی پیش‌نمایش' : 'Preview Exposure'}</span>
                <span className="font-mono text-amber-400 font-bold">{arExposure}</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.5"
                step="0.05"
                value={arExposure}
                onChange={(e) => setArExposure(Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-amber-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>0.5 (تیره)</span>
                <span>1.35 (پیش‌فرض)</span>
                <span>2.5 (روشن)</span>
              </div>
            </div>

            {/* Shadow Intensity */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold text-amber-400">
                <span>{isFa ? 'فقط وب' : 'Web Only'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'شدت سایه زیر محصول' : 'Contact Shadow Intensity'}</span>
                <span className="font-mono text-amber-400 font-bold">{arShadowIntensity}</span>
              </div>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={arShadowIntensity}
                onChange={(e) => setArShadowIntensity(Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-amber-400"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>0 (بدون سایه)</span>
                <span>1.0 (پیش‌فرض)</span>
                <span>2.0 (شدید)</span>
              </div>
            </div>

            {/* Tone Mapping */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden col-span-1 md:col-span-2">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold text-amber-400">
                <span>{isFa ? 'فقط وب' : 'Web Only'}</span>
              </div>
              <label className="text-xs text-gray-300 font-semibold block pt-4">
                {isFa ? 'نگاشت تن رنگ (Tone Mapping):' : 'Color Tone Mapping Style:'}
              </label>
              <div className="grid grid-cols-3 gap-1 pt-1">
                {['commerce', 'neutral', 'aces', 'linear', 'none'].map((tm) => {
                  const isSelected = arToneMapping === tm;
                  return (
                    <button
                      key={tm}
                      onClick={() => setArToneMapping(tm)}
                      className={`py-1 text-[9px] font-black rounded-lg border transition cursor-pointer text-center ${
                        isSelected 
                          ? 'bg-amber-400 text-black border-amber-400' 
                          : 'bg-white/5 text-gray-300 border-white/5 hover:border-white/15'
                      }`}
                    >
                      {tm.toUpperCase()}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Environment Image */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden col-span-1 md:col-span-2">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold text-amber-400">
                <span>{isFa ? 'فقط وب' : 'Web Only'}</span>
              </div>
              <label className="text-xs text-gray-300 font-semibold block pt-4">
                {isFa ? 'منبع نورپردازی محیطی (Environment):' : 'Lighting Environment:'}
              </label>
              <div className="grid grid-cols-2 gap-2 pt-1">
                {['neutral', 'legacy'].map((env) => {
                  const isSelected = arEnvironmentImage === env;
                  return (
                    <button
                      key={env}
                      onClick={() => setArEnvironmentImage(env)}
                      className={`py-1.5 text-[10px] font-black rounded-lg border transition cursor-pointer text-center ${
                        isSelected 
                          ? 'bg-amber-400 text-black border-amber-400' 
                          : 'bg-white/5 text-gray-300 border-white/5 hover:border-white/15'
                      }`}
                    >
                      {env === 'neutral' ? (isFa ? 'آتلیه خنثی (Neutral)' : 'Neutral Studio') : (isFa ? 'نورپردازی قدیمی (Legacy)' : 'Legacy')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        </>}

        {/* Bottom Reset & Close buttons */}
        <div className="space-y-2.5 pt-4 border-t border-white/5">
          {isRepeating && <button
            onClick={() => {
              setArExposure(1.35);
              setMetallic(defaultMetallic);
              setHeightOffset(0.008);
              setArToneMapping('commerce');
              setArShadowIntensity(1.0);
              setArEnvironmentImage('neutral');
              setParams({
                width: defaultPattern === 'single' ? 150 : (category === 'wall-covering' ? 100 : 60),
                height: defaultPattern === 'single' ? 220 : (category === 'wall-covering' ? 100 : 60),
                groutWidth: (defaultPattern === 'single' || category === 'wall-covering') ? 0 : 3,
                groutColor: '#101012',
                rotation: 0,
                pattern: defaultPattern,
                glossiness: defaultGlossiness,
                opacity: 0.95,
                blendMode: 'normal',
                saturation: 1.55,
                contrast: 1.08,
              });
            }}
            className="w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shadow-md"
          >
            <RotateCw className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isFa ? 'بازنشانی تمام مقادیر به پیش‌فرض' : 'Reset All to Defaults'}</span>
          </button>}

          <button
            onClick={handlePanelClose}
            className="w-full h-11 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-black font-black text-xs transition cursor-pointer active:scale-95 flex items-center justify-center shadow-lg"
          >
            {isFa ? 'بستن منوی تنظیمات' : 'Close Settings Panel'}
          </button>
        </div>

      </div>
    </div>
  );
};
