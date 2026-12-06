/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { 
  ArrowRight, 
  ArrowLeft, 
  Sparkles, 
  Layout, 
  Layers, 
  Eye, 
  Palette,
  CheckCircle2
} from 'lucide-react';
import { Language } from '../../types';
import { PREMADE_DECOR_SCENES, PremadeDecorScene } from '../../data/premadeDecorScenes';

interface SelectDecorSceneStepProps {
  onBack: () => void;
  onSelectScene: (scene: PremadeDecorScene) => void;
  language: Language;
  theme: 'light' | 'dark';
  selectedRugsCount: number;
}

export default function SelectDecorSceneStep({
  onBack,
  onSelectScene,
  language,
  theme,
  selectedRugsCount
}: SelectDecorSceneStepProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className={`min-h-[100dvh] ${isLight ? 'bg-[#f7f6f2] text-[#25332d]' : 'bg-[#101813] text-white'} p-4 md:p-8 transition-colors`}>
      {/* Header */}
      <div className="max-w-6xl mx-auto mb-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <button
            onClick={onBack}
            className={`min-h-11 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
              isLight ? 'bg-white hover:bg-slate-100 text-slate-700 shadow-sm border border-slate-200' : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800'
            }`}
          >
            {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span>{isFa ? 'بازگشت به تغییر لیست فرش‌ها' : 'Back to Rug Selection'}</span>
          </button>

          <div className="px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-semibold flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>{isFa ? 'مرحله دوم: انتخاب محیط دکور آماده' : 'Step 2: Select Decor Room Scene'}</span>
          </div>
        </div>

        <div className="text-center max-w-2xl mx-auto">
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mb-3">
            {isFa ? 'انتخاب دکور آماده جهت تست چیدمان' : 'Choose a Premade Room Decor Scene'}
          </h1>
          <p className="text-sm md:text-base text-slate-500 dark:text-slate-400">
            {isFa 
              ? 'یکی از محیط‌های دکوراسیون آماده زیر را انتخاب کنید. در صفحه بعد می‌توانید پارچه مبل و فرش کف را به صورت آنی تغییر دهید.'
              : 'Select a premade room scene below. You can instantly switch sofa fabrics and carpet textures on the floor in the visualizer.'}
          </p>
        </div>
      </div>

      {/* Room Scenes Grid */}
      <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
        {PREMADE_DECOR_SCENES.map((scene) => {
          return (
            <motion.div
              key={scene.id}
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.985 }}
              onClick={() => onSelectScene(scene)}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectScene(scene); } }}
              role="button"
              tabIndex={0}
              className={`rounded-3xl border overflow-hidden cursor-pointer transition-all shadow-xl group ${
                isLight 
                  ? 'bg-white border-[#dce4db] hover:border-[#8da795] hover:shadow-2xl' 
                  : 'bg-[#17231b] border-white/10 hover:border-[#8da795] hover:shadow-2xl'
              }`}
            >
              {/* Room Image Banner */}
              <div className="aspect-[16/9] relative overflow-hidden bg-slate-200 dark:bg-slate-800">
                <img
                  src={scene.thumbnailUrl}
                  alt={isFa ? scene.titleFa : scene.titleEn}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent opacity-80 group-hover:opacity-60 transition-opacity" />

                {/* Badge Top */}
                <div className="absolute top-4 right-4 bg-slate-950/80 backdrop-blur-md border border-white/20 text-white text-xs px-3 py-1.5 rounded-full font-medium flex items-center gap-2">
                  <Layout className="w-3.5 h-3.5 text-amber-400" />
                  <span>{isFa ? `ابعاد فرش: ${scene.baseWidthMeters} × ${scene.baseHeightMeters} متر` : `${scene.baseWidthMeters}m × ${scene.baseHeightMeters}m Rug Zone`}</span>
                </div>

                {/* Fabrics Color Circles Preview */}
                <div className="absolute bottom-4 right-4 flex items-center gap-1.5 bg-slate-950/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                  <Palette className="w-3.5 h-3.5 text-amber-400 ml-1" />
                  <span className="text-[11px] text-white/80 font-medium ml-1">
                    {isFa ? `${scene.sofaFabrics.length} رنگ مبل` : `${scene.sofaFabrics.length} Fabrics`}
                  </span>
                  {scene.sofaFabrics.slice(0, 5).map((f) => (
                    <span
                      key={f.id}
                      className="w-3.5 h-3.5 rounded-full border border-white/40 shadow-sm"
                      style={{ backgroundColor: f.colorHex }}
                    />
                  ))}
                </div>
              </div>

              {/* Card Footer Info */}
              <div className="p-6">
                <h3 className="text-lg font-bold mb-2 text-slate-900 dark:text-slate-100 group-hover:text-amber-500 transition-colors">
                  {isFa ? scene.titleFa : scene.titleEn}
                </h3>
                <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
                  {isFa ? scene.descriptionFa : scene.descriptionEn}
                </p>

                <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isFa ? 'آماده ورود به آتلیه تست' : 'Ready for Visualizer'}</span>
                  </div>

                  <span className="min-h-11 px-5 py-2 rounded-xl bg-[#304b3d] text-white font-bold text-xs flex items-center gap-2 group-hover:bg-[#405f4d] transition-colors">
                    <span>{isFa ? 'ورود به دکور' : 'Enter Visualizer'}</span>
                    {isFa ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
