import React from 'react';
import ARCamera from './ARCamera';
import {
  FLOOR_MATERIALS,
  RUG_MATERIALS,
  TABLO_RUG_MATERIALS,
  WALL_MATERIALS,
} from '../data';
import { Language } from '../types';
import { BaseProductType } from '../types/database';

interface StudioARViewerProps {
  simBaseType: BaseProductType;
  onBack: () => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  defaultWidth?: number;
  defaultHeight?: number;
  initialProductId?: string;
}

const VIEWER_CONFIGS: Record<
  BaseProductType,
  {
    initialMaterials: typeof RUG_MATERIALS;
    defaultPlacementMode: 'floor' | 'wall';
    defaultPattern: 'single' | 'grid';
    defaultGlossiness: number;
    defaultMetallic: number;
    isRepeating: boolean;
  }
> = {
  rug: {
    initialMaterials: RUG_MATERIALS,
    defaultPlacementMode: 'floor',
    defaultPattern: 'single',
    defaultGlossiness: 0.15,
    defaultMetallic: 0.02,
    isRepeating: false,
  },
  'table-rug': {
    initialMaterials: TABLO_RUG_MATERIALS,
    defaultPlacementMode: 'wall',
    defaultPattern: 'single',
    defaultGlossiness: 0.25,
    defaultMetallic: 0.03,
    isRepeating: false,
  },
  'wall-covering': {
    initialMaterials: WALL_MATERIALS,
    defaultPlacementMode: 'wall',
    defaultPattern: 'grid',
    defaultGlossiness: 0.0,
    defaultMetallic: 0.15,
    isRepeating: true,
  },
  'floor-covering': {
    initialMaterials: FLOOR_MATERIALS,
    defaultPlacementMode: 'floor',
    defaultPattern: 'grid',
    defaultGlossiness: 0.0,
    defaultMetallic: 0.22,
    isRepeating: true,
  },
};

export default function StudioARViewer({
  simBaseType,
  onBack,
  language,
  setLanguage,
  theme,
  setTheme,
  defaultWidth,
  defaultHeight,
  initialProductId,
}: StudioARViewerProps) {
  const config = VIEWER_CONFIGS[simBaseType] || VIEWER_CONFIGS.rug;
  const isSinglePiece = simBaseType === 'rug' || simBaseType === 'table-rug';

  return (
    <ARCamera
      category={simBaseType}
      initialMaterials={config.initialMaterials}
      defaultPlacementMode={config.defaultPlacementMode}
      defaultPattern={config.defaultPattern}
      defaultGlossiness={config.defaultGlossiness}
      defaultMetallic={config.defaultMetallic}
      isRepeating={config.isRepeating}
      onBackToMenu={onBack}
      language={language}
      setLanguage={setLanguage}
      theme={theme}
      setTheme={setTheme}
      defaultWidth={isSinglePiece ? defaultWidth : undefined}
      defaultHeight={isSinglePiece ? defaultHeight : undefined}
      initialProductId={initialProductId}
    />
  );
}
