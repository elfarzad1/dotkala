import React from 'react';
import ARCamera from './ARCamera';
import { FLOOR_MATERIALS } from '../data';
import { Language } from '../types';

interface FloorCoveringViewerProps {
  onBack: () => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  initialProductId?: string;
}

export default function FloorCoveringViewer({ onBack, language, setLanguage, theme, setTheme, initialProductId }: FloorCoveringViewerProps) {
  return (
    <ARCamera
      category="floor-covering"
      initialMaterials={FLOOR_MATERIALS}
      defaultPlacementMode="floor" // Horizontal alignment by default
      defaultPattern="grid"
      defaultGlossiness={0.0} // Default to flat/matte as requested, can be adjusted by user
      defaultMetallic={0.22} // Refined metallic factor
      isRepeating={true}
      onBackToMenu={onBack}
      language={language}
      setLanguage={setLanguage}
      theme={theme}
      setTheme={setTheme}
      initialProductId={initialProductId}
    />
  );
}
