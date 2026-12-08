import { Box, Camera, LayoutGrid, Layers, Sparkles } from 'lucide-react';

interface ProductArToolbarProps {
  isFa: boolean;
  isRug: boolean;
  isRepeatable: boolean;
  isGeneratingAR: boolean;
  showARSettings: boolean;
  onToggleARSettings: () => void;
  onTriggerLiveAR: () => void;
  onChooseCompare: () => void;
  onChooseDecor: () => void;
  placementMode: 'floor' | 'wall';
  onChangePlacementMode: (mode: 'floor' | 'wall') => void;
  pattern: 'grid' | 'staggered' | 'herringbone' | 'basketweave' | 'random';
  onChangePattern: (pattern: 'grid' | 'staggered' | 'herringbone' | 'basketweave' | 'random') => void;
  surfacePreset: '2.5' | '5' | '8' | 'custom';
  onChangeSurfacePreset: (preset: '2.5' | '5' | '8' | 'custom') => void;
  manualWidthM: string;
  onChangeManualWidthM: (val: string) => void;
  manualHeightM: string;
  onChangeManualHeightM: (val: string) => void;
  tileWidthCm: number;
  tileHeightCm: number;
}

export default function ProductArToolbar({
  isFa,
  isRug,
  isRepeatable,
  isGeneratingAR,
  showARSettings,
  onToggleARSettings,
  onTriggerLiveAR,
  onChooseCompare,
  onChooseDecor,
  placementMode,
  onChangePlacementMode,
  pattern,
  onChangePattern,
  surfacePreset,
  onChangeSurfacePreset,
  manualWidthM,
  onChangeManualWidthM,
  manualHeightM,
  onChangeManualHeightM,
  tileWidthCm,
  tileHeightCm,
}: ProductArToolbarProps) {
  return (
    <div className="mt-5 rounded-[24px] border-2 border-[#304b3d]/30 bg-gradient-to-b from-white via-[#f7faf6] to-[#ebf2e9] p-4 sm:p-5 shadow-md">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-black text-[#243b2f] flex items-center gap-1.5">
          <Sparkles size={16} className="text-[#a18b67]" />
          <span>{isFa ? 'نمایش زنده در محیط واقعی منزل' : 'Live Room View & 3D Studio'}</span>
        </span>
        <span className="rounded-lg bg-[#304b3d] px-2.5 py-0.5 text-[10px] font-black text-white">
          {isFa ? 'پرو هوشمند' : 'Live View'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {/* 1. Live Room View (Primary Highlight) */}
        <button
          type="button"
          onClick={onTriggerLiveAR}
          disabled={isGeneratingAR}
          className="flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border-2 border-[#304b3d] bg-gradient-to-r from-[#243b2f] via-[#304b3d] to-[#3f5f4d] px-3.5 py-2.5 text-start text-xs font-black text-white shadow-sm hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
        >
          {isGeneratingAR ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
          ) : (
            <Camera size={20} className="text-amber-200 shrink-0" />
          )}
          <div>
            <span className="block">
              {isGeneratingAR
                ? isFa
                  ? 'در حال آماده‌سازی نمایش...'
                  : 'Preparing view...'
                : isFa
                  ? 'نمایش در محیط شما'
                  : 'View in Your Space'}
            </span>
            <span className="block text-[10px] font-medium text-emerald-100">
              {isFa ? 'مشاهده زنده محصول با دوربین گوشی' : 'Instant camera preview'}
            </span>
          </div>
        </button>

        {/* 2. Compare Atelier */}
        <button
          type="button"
          onClick={onChooseCompare}
          className="flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border border-[#b9cbbd] bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#25332d] shadow-2xs hover:border-[#304b3d] hover:bg-[#f4f8f3] transition cursor-pointer"
        >
          <Layers size={19} className="text-[#304b3d] shrink-0" />
          <div>
            <span className="block">{isFa ? 'آتلیه و مقایسه طرح‌ها' : 'Compare Atelier'}</span>
            <span className="block text-[10px] font-normal text-[#6d7f74]">
              {isFa ? 'بررسی هم‌زمان چند محصول' : 'Compare with others'}
            </span>
          </div>
        </button>

        {/* 3. Room Decor Fitting (for Rugs) */}
        {isRug && (
          <button
            type="button"
            onClick={onChooseDecor}
            className="flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border border-[#b9cbbd] bg-white px-3.5 py-2.5 text-start text-xs font-bold text-[#25332d] shadow-2xs hover:border-[#304b3d] hover:bg-[#f4f8f3] transition cursor-pointer"
          >
            <LayoutGrid size={19} className="text-[#8a6f42] shrink-0" />
            <div>
              <span className="block">{isFa ? 'پرو در دکور آماده' : 'Room Scene Fitting'}</span>
              <span className="block text-[10px] font-normal text-[#6d7f74]">
                {isFa ? 'زیر پایه مبل و سالن' : 'In furnished scene'}
              </span>
            </div>
          </button>
        )}

        {/* 4. Layout Mode Settings */}
        <button
          type="button"
          onClick={onToggleARSettings}
          aria-expanded={showARSettings}
          className={`flex min-h-13 shrink-0 items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-start text-xs font-bold shadow-2xs transition cursor-pointer ${
            showARSettings
              ? 'border-[#304b3d] bg-[#edf5ef] text-[#243b2f]'
              : 'border-[#b9cbbd] bg-white text-[#25332d] hover:border-[#304b3d] hover:bg-[#f4f8f3]'
          }`}
        >
          <Box size={19} className="text-[#304b3d] shrink-0" />
          <div>
            <span className="block">{isFa ? 'تغییر حالت چیدمان و اندازه' : 'Layout Mode & Surface Size'}</span>
            <span className="block text-[10px] font-normal text-[#6d7f74]">
              {isFa ? 'تنظیم جهت نمایش، چیدمان و متراژ' : 'Configure placement, layout & size'}
            </span>
          </div>
        </button>
      </div>

      {showARSettings && (
        <div className="mt-4 space-y-4 rounded-xl border border-[#dce4db] bg-[#f7f9f6] p-4">
          <div>
            <p className="mb-2 text-xs font-bold">
              {isFa ? 'جهت نمایش در فضای شما' : 'Placement in your space'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(['floor', 'wall'] as const).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  aria-pressed={placementMode === mode}
                  onClick={() => onChangePlacementMode(mode)}
                  className={`min-h-11 rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                    placementMode === mode
                      ? 'border-[#304b3d] bg-[#304b3d] text-white'
                      : 'border-[#dce4db] bg-white'
                  }`}
                >
                  {mode === 'floor'
                    ? isFa
                      ? 'افقی (زمین)'
                      : 'Horizontal (floor)'
                    : isFa
                      ? 'عمودی (دیوار)'
                      : 'Vertical (wall)'}
                </button>
              ))}
            </div>
          </div>

          {isRepeatable && (
            <>
              <label className="block text-xs font-bold">
                {isFa ? 'نوع چیدمان' : 'Layout pattern'}
                <select
                  value={pattern}
                  onChange={(e) => onChangePattern(e.target.value as typeof pattern)}
                  className="mt-2 min-h-11 w-full rounded-xl border border-[#dce4db] bg-white px-3"
                >
                  <option value="grid">{isFa ? 'ساده' : 'Grid'}</option>
                  <option value="staggered">{isFa ? 'آجری' : 'Staggered'}</option>
                  <option value="herringbone">{isFa ? 'جناغی' : 'Herringbone'}</option>
                  <option value="basketweave">{isFa ? 'حصیری' : 'Basketweave'}</option>
                  <option value="random">{isFa ? 'تصادفی' : 'Random'}</option>
                </select>
              </label>

              <label className="block text-xs font-bold">
                {isFa ? 'اندازه سطح ساخته‌شده' : 'Generated surface size'}
                <select
                  value={surfacePreset}
                  onChange={(e) =>
                    onChangeSurfacePreset(e.target.value as '2.5' | '5' | '8' | 'custom')
                  }
                  className="mt-2 min-h-11 w-full rounded-xl border border-[#dce4db] bg-white px-3"
                >
                  {[2.5, 5, 8].map((size) => (
                    <option key={size} value={String(size)}>
                      {size} × {size} {isFa ? 'متر' : 'm'}
                    </option>
                  ))}
                  <option value="custom">{isFa ? 'اندازه دستی (دلخواه)' : 'Manual custom size'}</option>
                </select>
              </label>

              {surfacePreset === 'custom' && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs font-bold">
                    {isFa ? 'عرض سطح (متر)' : 'Surface width (m)'}
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      max="25"
                      maxLength={6}
                      value={manualWidthM}
                      onChange={(e) => onChangeManualWidthM(e.target.value.slice(0, 6))}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-[#dce4db] bg-white px-3 tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-bold">
                    {isFa ? 'طول / ارتفاع سطح (متر)' : 'Surface length (m)'}
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      max="25"
                      maxLength={6}
                      value={manualHeightM}
                      onChange={(e) => onChangeManualHeightM(e.target.value.slice(0, 6))}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-[#dce4db] bg-white px-3 tabular-nums"
                    />
                  </label>
                </div>
              )}

              <div className="rounded-xl border border-[#dce4db] bg-white px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
                <span className="font-bold text-[#617368]">
                  {isFa ? 'اندازه استاندارد تایل / رول ثبت‌شده:' : 'Registered Tile / Roll Size:'}
                </span>
                <span className="font-black text-[#243b2f] tabular-nums">
                  {tileWidthCm.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ×{' '}
                  {tileHeightCm.toLocaleString(isFa ? 'fa-IR' : 'en-US')}{' '}
                  {isFa ? 'سانتی‌متر' : 'cm'}
                </span>
              </div>
            </>
          )}

          <p className="text-xs text-[#526e5c]">
            {isFa
              ? 'این تنظیمات هنگام انتخاب «نمایش در محیط شما» اعمال می‌شوند.'
              : 'These settings apply when you start View in Your Space.'}
          </p>
        </div>
      )}
    </div>
  );
}
