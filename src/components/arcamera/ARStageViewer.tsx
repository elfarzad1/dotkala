/**
 * AR Stage Viewport Component
 * Renders model-viewer WebGL element, floor/wall placement indicators,
 * AR launch overlay, and quick view settings buttons.
 */

import React, { useState } from 'react';
import { Layout, Wallpaper, Sliders, Smartphone, Cpu, Shuffle, Grid } from 'lucide-react';
import AndroidAREngine, { ProductARCategory } from './AndroidAREngine';
import { TileParams } from '../../types';

export interface ARStageViewerProps {
  isLight: boolean;
  isFa: boolean;
  category?: ProductARCategory;
  isRepeating?: boolean;
  params?: TileParams;
  updateParam?: (key: keyof TileParams, value: any) => void;
  placementMode: 'floor' | 'wall';
  gltfUrl: string | null;
  usdzUrl: string | null;
  modelViewerRef: React.RefObject<any>;
  arExposure: number;
  arToneMapping: string;
  arShadowIntensity: number;
  arEnvironmentImage: string;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
  setPlacementMode: React.Dispatch<React.SetStateAction<'floor' | 'wall'>>;
  dimensions?: { widthMeters: number; heightMeters: number };
  productTitle?: string;
}

export const ARStageViewer: React.FC<ARStageViewerProps> = ({
  isLight,
  isFa,
  category = 'floor-non-repeatable',
  isRepeating = false,
  params,
  updateParam,
  placementMode,
  gltfUrl,
  usdzUrl,
  modelViewerRef,
  arExposure,
  arToneMapping,
  arShadowIntensity,
  arEnvironmentImage,
  isSettingsOpen,
  setIsSettingsOpen,
  setPlacementMode,
  dimensions = { widthMeters: 1.5, heightMeters: 2.2 },
  productTitle = 'NPV 3D/AR Model',
}) => {
  const PATTERNS: ('grid' | 'staggered' | 'herringbone' | 'basketweave' | 'random')[] = [
    'grid',
    'staggered',
    'herringbone',
    'basketweave',
    'random',
  ];

  const cyclePattern = () => {
    if (!params || !updateParam) return;
    const currIdx = PATTERNS.indexOf(params.pattern as any);
    const nextIdx = (currIdx + 1) % PATTERNS.length;
    updateParam('pattern', PATTERNS[nextIdx]);
  };

  const toggleRandomRotation = () => {
    if (!params || !updateParam) return;
    updateParam('isRandomRotation', !params.isRandomRotation);
  };

  return (
    <div className="flex-1 relative w-full h-full flex flex-col items-center justify-center overflow-hidden">
      <AndroidAREngine
        isLight={isLight}
        isFa={isFa}
        category={category}
        placementMode={placementMode}
        gltfUrl={gltfUrl}
        usdzUrl={usdzUrl}
        modelViewerRef={modelViewerRef}
        arExposure={arExposure}
        arToneMapping={arToneMapping}
        arShadowIntensity={arShadowIntensity}
        arEnvironmentImage={arEnvironmentImage}
        dimensions={dimensions}
        title={productTitle}
        className="w-full h-full"
      />

      {/* FLOATING ACTION TOGGLES */}
      <div className="absolute top-20 right-3 flex flex-col gap-2 z-[150]">
        {/* Main Settings Opener */}
        <button
          onClick={() => setIsSettingsOpen(!isSettingsOpen)}
          aria-label={isFa ? 'تنظیمات پیشرفته نمایش' : 'Advanced display settings'}
          aria-expanded={isSettingsOpen}
          className={`w-11 h-11 rounded-full flex flex-col items-center justify-center shadow-2xl active:scale-95 transition cursor-pointer ${
            isSettingsOpen 
              ? 'bg-[#304b3d] text-white' 
              : isLight 
                ? 'bg-[#304b3d] hover:bg-[#263c35] text-white' 
                : 'bg-[#dceade] text-[#304b3d]'
          }`}
          title={isFa ? 'تنظیمات پیشرفته و کالیبره کیفیت رنگ' : 'Advanced Settings & Color Calibration'}
        >
          <Sliders className="w-4 h-4" />
          <span className="text-[8px] font-black leading-none mt-0.5">
            {isFa ? 'تنظیمات' : 'SETTINGS'}
          </span>
        </button>

        {/* Vertical/Horizontal Alignment Toggle */}
        <button
          onClick={() => setPlacementMode(prev => prev === 'floor' ? 'wall' : 'floor')}
          aria-label={isFa ? 'تغییر محل نمایش روی زمین یا دیوار' : 'Switch floor or wall placement'}
          className={`w-11 h-11 rounded-full flex flex-col items-center justify-center shadow-2xl active:scale-95 transition cursor-pointer ${
            placementMode === 'wall' 
              ? 'bg-[#526e5c] text-white' 
              : isLight 
                ? 'bg-white/90 hover:bg-white text-[#40574b] border border-[#dce4db]' 
                : 'bg-white/10 hover:bg-white/15 border border-white/10 text-white'
          }`}
          title={isFa ? 'تغییر وضعیت بین افقی (زمین) و عمودی (دیوار/کاغذدیواری)' : 'Switch Floor/Wall Alignment'}
        >
          {placementMode === 'wall' ? (
            <Wallpaper className="w-4 h-4" />
          ) : (
            <Layout className="w-4 h-4" />
          )}
          <span className="text-[8px] font-black leading-none mt-0.5">
            {isFa ? (placementMode === 'wall' ? 'دیوار' : 'زمین') : (placementMode === 'wall' ? 'WALL' : 'FLOOR')}
          </span>
        </button>

        {/* REPEATABLE-ONLY FLOATING CONTROLS */}
        {isRepeating && params && updateParam && (
          <>
            {/* Quick Toggle Random 90° Rotation */}
            <button
              onClick={toggleRandomRotation}
              aria-label={isFa ? 'تغییر چرخش تصادفی کاشی‌ها' : 'Toggle random tile rotation'}
              aria-pressed={params.isRandomRotation}
              className={`w-11 h-11 rounded-full flex flex-col items-center justify-center shadow-2xl active:scale-95 transition cursor-pointer border ${
                params.isRandomRotation 
                  ? 'bg-emerald-500 text-white border-emerald-400' 
                  : isLight 
                    ? 'bg-white/80 hover:bg-white text-slate-700 border-slate-200' 
                    : 'bg-white/10 hover:bg-white/15 border-white/10 text-white'
              }`}
              title={isFa ? 'تغییر حالت چرخش درهم‌ریخته تایل‌ها با ضریب ۹۰°' : 'Toggle Random 90° Tile Rotation'}
            >
              <Shuffle className="w-4 h-4" />
              <span className="text-[6.5px] font-black leading-none mt-0.5 text-center">
                {isFa ? (params.isRandomRotation ? 'درهم' : 'یکدست') : (params.isRandomRotation ? 'SHUFFLE' : 'UNIFORM')}
              </span>
            </button>

            {/* Quick Cycle Pattern Layout */}
            <button
              onClick={cyclePattern}
              aria-label={isFa ? 'تغییر الگوی چیدمان' : 'Change layout pattern'}
              className={`w-11 h-11 rounded-full flex flex-col items-center justify-center shadow-2xl active:scale-95 transition cursor-pointer border ${
                isLight 
                  ? 'bg-white/80 hover:bg-white text-slate-700 border-slate-200' 
                  : 'bg-white/10 hover:bg-white/15 border-white/10 text-white'
              }`}
              title={isFa ? 'تغییر الگوی چیدمان پترن' : 'Cycle Pattern Layout'}
            >
              <Grid className="w-4 h-4 text-cyan-400" />
              <span className="text-[6.5px] font-black leading-none mt-0.5 text-center truncate max-w-[36px]">
                {params.pattern === 'grid' ? (isFa ? 'شبکه' : 'GRID') :
                 params.pattern === 'staggered' ? (isFa ? 'آجری' : 'BRICK') :
                 params.pattern === 'herringbone' ? (isFa ? 'جناغی' : 'HERRING') :
                 params.pattern === 'basketweave' ? (isFa ? 'حصیری' : 'BASKET') : (isFa ? 'درهم' : 'RANDOM')}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
