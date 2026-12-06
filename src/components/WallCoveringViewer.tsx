import React from 'react';
import ARCamera from './ARCamera';
import { WALL_MATERIALS } from '../data';
import { Language } from '../types';

interface WallCoveringViewerProps {
  onBack: () => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  initialProductId?: string;
}

export default function WallCoveringViewer({ onBack, language, setLanguage, theme, setTheme, initialProductId }: WallCoveringViewerProps) {
  return (
    <ARCamera
      category="wall-covering"
      initialMaterials={WALL_MATERIALS}
      defaultPlacementMode="wall" // Vertical alignment by default
      defaultPattern="grid"
      defaultGlossiness={0.0} // Default to flat/matte as requested, can be adjusted by user
      defaultMetallic={0.15} // Slightly more refined metallic reflectivity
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
