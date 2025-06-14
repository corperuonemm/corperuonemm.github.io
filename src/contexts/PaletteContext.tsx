
"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useTheme as useNextTheme } from 'next-themes';

export interface ColorTheme {
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  border: string;
  input: string;
  ring: string;
  sidebarBackground: string;
  sidebarForeground: string;
  sidebarPrimary: string;
  sidebarPrimaryForeground: string;
  sidebarAccent: string;
  sidebarAccentForeground: string;
  sidebarBorder: string;
  sidebarRing: string;
}

export interface Palette {
  id: string;
  name: string;
  light: Partial<ColorTheme>; 
  dark: Partial<ColorTheme>;  
}

export const palettes: Palette[] = [
  {
    id: 'kossli-default', name: 'Kossli Original',
    light: {}, 
    dark: {}   
  },
  {
    id: 'oceanic', name: 'Oceánico',
    light: { primary: '205 65% 45%', primaryForeground: '0 0% 100%', accent: '180 50% 60%', accentForeground: '210 10% 20%', secondary: '210 30% 85%', secondaryForeground: '205 65% 45%', background: '200 50% 98%', foreground: '210 25% 25%', card: '0 0% 100%', cardForeground: '210 25% 25%', popover: '0 0% 100%', popoverForeground: '210 25% 25%', muted: '200 40% 93%', mutedForeground: '210 25% 45%', border: '200 30% 85%', input: '200 30% 90%', ring: '205 65% 45%', sidebarBackground: '200 50% 97%', sidebarForeground: '210 25% 20%', sidebarPrimary: '205 65% 45%', sidebarPrimaryForeground: '0 0% 100%', sidebarAccent: '210 30% 90%', sidebarAccentForeground: '205 65% 45%', sidebarBorder: '200 30% 80%', sidebarRing: '205 65% 45%', },
    dark: { primary: '200 70% 75%', primaryForeground: '210 25% 15%', accent: '180 50% 50%', accentForeground: '0 0% 100%', secondary: '210 30% 20%', secondaryForeground: '200 70% 75%', background: '210 30% 10%', foreground: '200 40% 90%', card: '210 30% 15%', cardForeground: '200 40% 90%', popover: '210 30% 15%', popoverForeground: '200 40% 90%', muted: '210 30% 25%', mutedForeground: '200 40% 70%', border: '210 30% 30%', input: '210 30% 22%', ring: '200 70% 75%', sidebarBackground: '210 30% 12%', sidebarForeground: '200 40% 85%', sidebarPrimary: '200 70% 75%', sidebarPrimaryForeground: '210 25% 15%', sidebarAccent: '210 30% 25%', sidebarAccentForeground: '200 70% 75%', sidebarBorder: '210 30% 28%', sidebarRing: '200 70% 75%', },
  },
  {
    id: 'forest', name: 'Bosque',
    light: { primary: '120 39% 40%', primaryForeground: '0 0% 100%', accent: '40 56% 51%', accentForeground: '0 0% 100%', secondary: '90 20% 88%', secondaryForeground: '120 39% 40%', background: '80 30% 97%', foreground: '120 25% 20%', card: '0 0% 100%', cardForeground: '120 25% 20%', popover: '0 0% 100%', popoverForeground: '120 25% 20%', muted: '90 25% 92%', mutedForeground: '120 25% 40%', border: '90 20% 85%', input: '90 20% 90%', ring: '120 39% 40%', sidebarBackground: '80 30% 96%', sidebarForeground: '120 25% 15%', sidebarPrimary: '120 39% 40%', sidebarPrimaryForeground: '0 0% 100%', sidebarAccent: '90 20% 90%', sidebarAccentForeground: '120 39% 40%', sidebarBorder: '90 20% 80%', sidebarRing: '120 39% 40%', },
    dark: { primary: '100 45% 65%', primaryForeground: '120 25% 10%', accent: '40 50% 60%', accentForeground: '20 10% 15%', secondary: '90 20% 20%', secondaryForeground: '100 45% 65%', background: '100 15% 10%', foreground: '90 30% 85%', card: '100 15% 15%', cardForeground: '90 30% 85%', popover: '100 15% 15%', popoverForeground: '90 30% 85%', muted: '90 15% 25%', mutedForeground: '90 30% 65%', border: '90 15% 30%', input: '90 15% 22%', ring: '100 45% 65%', sidebarBackground: '100 15% 12%', sidebarForeground: '90 30% 80%', sidebarPrimary: '100 45% 65%', sidebarPrimaryForeground: '120 25% 10%', sidebarAccent: '90 15% 25%', sidebarAccentForeground: '100 45% 65%', sidebarBorder: '90 15% 28%', sidebarRing: '100 45% 65%', },
  },
  {
    id: 'sunset', name: 'Atardecer',
    light: { primary: '25 85% 55%', primaryForeground: '0 0% 100%', accent: '50 90% 60%', accentForeground: '20 10% 20%', secondary: '10 50% 90%', secondaryForeground: '25 85% 55%', background: '0 0% 98%', foreground: '20 30% 20%', card: '0 0% 100%', cardForeground: '20 30% 20%', popover: '0 0% 100%', popoverForeground: '20 30% 20%', muted: '10 40% 94%', mutedForeground: '20 30% 40%', border: '10 40% 88%', input: '10 40% 92%', ring: '25 85% 55%', sidebarBackground: '0 0% 97%', sidebarForeground: '20 30% 15%', sidebarPrimary: '25 85% 55%', sidebarPrimaryForeground: '0 0% 100%', sidebarAccent: '10 50% 92%', sidebarAccentForeground: '25 85% 55%', sidebarBorder: '10 40% 85%', sidebarRing: '25 85% 55%', },
    dark: { primary: '30 90% 70%', primaryForeground: '0 0% 10%', accent: '55 95% 75%', accentForeground: '20 20% 10%', secondary: '15 40% 25%', secondaryForeground: '30 90% 70%', background: '20 20% 12%', foreground: '15 30% 90%', card: '20 20% 18%', cardForeground: '15 30% 90%', popover: '20 20% 18%', popoverForeground: '15 30% 90%', muted: '15 30% 30%', mutedForeground: '15 30% 70%', border: '15 30% 35%', input: '15 30% 28%', ring: '30 90% 70%', sidebarBackground: '20 20% 15%', sidebarForeground: '15 30% 85%', sidebarPrimary: '30 90% 70%', sidebarPrimaryForeground: '0 0% 10%', sidebarAccent: '15 30% 30%', sidebarAccentForeground: '30 90% 70%', sidebarBorder: '15 30% 32%', sidebarRing: '30 90% 70%', },
  },
  {
    id: 'mono-blue', name: 'Azul Mono',
    light: { primary: '210 80% 55%', primaryForeground: '0 0% 100%', accent: '210 60% 70%', accentForeground: '210 20% 20%', secondary: '210 40% 90%', secondaryForeground: '210 80% 55%', background: '210 30% 98%', foreground: '210 50% 20%', card: '0 0% 100%', cardForeground: '210 50% 20%', popover: '0 0% 100%', popoverForeground: '210 50% 20%', muted: '210 35% 94%', mutedForeground: '210 50% 40%', border: '210 35% 88%', input: '210 35% 92%', ring: '210 80% 55%', sidebarBackground: '210 30% 97%', sidebarForeground: '210 50% 15%', sidebarPrimary: '210 80% 55%', sidebarPrimaryForeground: '0 0% 100%', sidebarAccent: '210 35% 92%', sidebarAccentForeground: '210 80% 55%', sidebarBorder: '210 35% 85%', sidebarRing: '210 80% 55%', },
    dark: { primary: '210 90% 75%', primaryForeground: '210 30% 10%', accent: '210 70% 85%', accentForeground: '210 30% 5%', secondary: '210 50% 25%', secondaryForeground: '210 90% 75%', background: '210 60% 10%', foreground: '210 40% 95%', card: '210 60% 15%', cardForeground: '210 40% 95%', popover: '210 60% 15%', popoverForeground: '210 40% 95%', muted: '210 50% 30%', mutedForeground: '210 40% 75%', border: '210 50% 35%', input: '210 50% 28%', ring: '210 90% 75%', sidebarBackground: '210 60% 12%', sidebarForeground: '210 40% 90%', sidebarPrimary: '210 90% 75%', sidebarPrimaryForeground: '210 30% 10%', sidebarAccent: '210 50% 30%', sidebarAccentForeground: '210 90% 75%', sidebarBorder: '210 50% 32%', sidebarRing: '210 90% 75%', },
  },
  {
    id: 'high-contrast', name: 'Alto Contraste',
    light: { primary: '260 70% 50%', primaryForeground: '0 0% 100%', accent: '150 80% 45%', accentForeground: '0 0% 0%', secondary: '0 0% 85%', secondaryForeground: '260 70% 50%', background: '0 0% 100%', foreground: '0 0% 5%', card: '0 0% 97%', cardForeground: '0 0% 5%', popover: '0 0% 97%', popoverForeground: '0 0% 5%', muted: '0 0% 90%', mutedForeground: '0 0% 25%', border: '0 0% 80%', input: '0 0% 90%', ring: '260 70% 50%', sidebarBackground: '0 0% 98%', sidebarForeground: '0 0% 3%', sidebarPrimary: '260 70% 50%', sidebarPrimaryForeground: '0 0% 100%', sidebarAccent: '0 0% 90%', sidebarAccentForeground: '260 70% 50%', sidebarBorder: '0 0% 75%', sidebarRing: '260 70% 50%', },
    dark: { primary: '260 80% 70%', primaryForeground: '0 0% 0%', accent: '150 90% 60%', accentForeground: '0 0% 100%', secondary: '0 0% 20%', secondaryForeground: '260 80% 70%', background: '0 0% 3%', foreground: '0 0% 97%', card: '0 0% 8%', cardForeground: '0 0% 97%', popover: '0 0% 8%', popoverForeground: '0 0% 97%', muted: '0 0% 25%', mutedForeground: '0 0% 75%', border: '0 0% 30%', input: '0 0% 22%', ring: '260 80% 70%', sidebarBackground: '0 0% 5%', sidebarForeground: '0 0% 98%', sidebarPrimary: '260 80% 70%', sidebarPrimaryForeground: '0 0% 0%', sidebarAccent: '0 0% 25%', sidebarAccentForeground: '260 80% 70%', sidebarBorder: '0 0% 28%', sidebarRing: '260 80% 70%', },
  },
  {
    id: 'warm-cozy', name: 'Cálido',
    light: { primary: '30 70% 50%', primaryForeground: '0 0% 100%', accent: '45 80% 55%', accentForeground: '30 30% 20%', secondary: '35 40% 90%', secondaryForeground: '30 70% 50%', background: '30 20% 98%', foreground: '30 50% 15%', card: '35 30% 96%', cardForeground: '30 50% 15%', popover: '35 30% 96%', popoverForeground: '30 50% 15%', muted: '35 35% 93%', mutedForeground: '30 50% 35%', border: '35 35% 87%', input: '35 35% 91%', ring: '30 70% 50%', sidebarBackground: '30 20% 97%', sidebarForeground: '30 50% 10%', sidebarPrimary: '30 70% 50%', sidebarPrimaryForeground: '0 0% 100%', sidebarAccent: '35 35% 91%', sidebarAccentForeground: '30 70% 50%', sidebarBorder: '35 35% 84%', sidebarRing: '30 70% 50%', },
    dark: { primary: '35 75% 65%', primaryForeground: '0 0% 10%', accent: '50 85% 70%', accentForeground: '30 20% 5%', secondary: '30 30% 25%', secondaryForeground: '35 75% 65%', background: '25 15% 12%', foreground: '30 40% 92%', card: '25 15% 18%', cardForeground: '30 40% 92%', popover: '25 15% 18%', popoverForeground: '30 40% 92%', muted: '30 25% 30%', mutedForeground: '30 40% 72%', border: '30 25% 35%', input: '30 25% 28%', ring: '35 75% 65%', sidebarBackground: '25 15% 15%', sidebarForeground: '30 40% 88%', sidebarPrimary: '35 75% 65%', sidebarPrimaryForeground: '0 0% 10%', sidebarAccent: '30 25% 30%', sidebarAccentForeground: '35 75% 65%', sidebarBorder: '30 25% 32%', sidebarRing: '35 75% 65%', },
  },
  {
    id: 'cool-modern', name: 'Moderno',
    light: { primary: '190 70% 50%', primaryForeground: '0 0% 100%', accent: '280 60% 65%', accentForeground: '280 20% 20%', secondary: '220 25% 92%', secondaryForeground: '190 70% 50%', background: '0 0% 99%', foreground: '210 30% 18%', card: '0 0% 100%', cardForeground: '210 30% 18%', popover: '0 0% 100%', popoverForeground: '210 30% 18%', muted: '220 30% 95%', mutedForeground: '210 30% 38%', border: '220 30% 90%', input: '220 30% 94%', ring: '190 70% 50%', sidebarBackground: '0 0% 98%', sidebarForeground: '210 30% 15%', sidebarPrimary: '190 70% 50%', sidebarPrimaryForeground: '0 0% 100%', sidebarAccent: '220 30% 94%', sidebarAccentForeground: '190 70% 50%', sidebarBorder: '220 30% 88%', sidebarRing: '190 70% 50%', },
    dark: { primary: '190 75% 70%', primaryForeground: '210 20% 10%', accent: '280 65% 75%', accentForeground: '280 15% 5%', secondary: '220 30% 22%', secondaryForeground: '190 75% 70%', background: '210 40% 8%', foreground: '220 25% 95%', card: '210 40% 12%', cardForeground: '220 25% 95%', popover: '210 40% 12%', popoverForeground: '220 25% 95%', muted: '220 30% 28%', mutedForeground: '220 25% 75%', border: '220 30% 32%', input: '220 30% 25%', ring: '190 75% 70%', sidebarBackground: '210 40% 10%', sidebarForeground: '220 25% 90%', sidebarPrimary: '190 75% 70%', sidebarPrimaryForeground: '210 20% 10%', sidebarAccent: '220 30% 28%', sidebarAccentForeground: '190 75% 70%', sidebarBorder: '220 30% 30%', sidebarRing: '190 75% 70%', },
  }
];

const PALETTE_STORAGE_KEY = "kosslisoft_selected_palette_id";
const DEFAULT_PALETTE_ID = 'cool-modern'; // Changed default palette

interface PaletteContextType {
  selectedPaletteId: string;
  setSelectedPaletteId: (paletteId: string) => void;
  availablePalettes: Palette[];
}

const PaletteContext = createContext<PaletteContextType | undefined>(undefined);

export const PaletteProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { resolvedTheme } = useNextTheme(); 
  const [selectedPaletteId, setSelectedPaletteIdState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(PALETTE_STORAGE_KEY) || DEFAULT_PALETTE_ID; // Use DEFAULT_PALETTE_ID as fallback
    }
    return DEFAULT_PALETTE_ID; // Use DEFAULT_PALETTE_ID as fallback
  });

  useEffect(() => {
    if (typeof window === 'undefined') return; 

    const root = window.document.documentElement;
    // console.log(`[PaletteProvider] Effect triggered. Selected Palette ID: ${selectedPaletteId}, Resolved Next Theme: ${resolvedTheme}`);
    // console.log('[PaletteProvider] Current HTML classes BEFORE modification:', root.className);

    palettes.forEach(palette => {
      if (root.classList.contains(`theme-${palette.id}`)) {
        root.classList.remove(`theme-${palette.id}`);
        // console.log(`[PaletteProvider] Removed class: theme-${palette.id}`);
      }
    });
    
    root.classList.add(`theme-${selectedPaletteId}`);
    // console.log(`[PaletteProvider] Added class: theme-${selectedPaletteId}`);
    // console.log('[PaletteProvider] Current HTML classes AFTER modification:', root.className);
    
    localStorage.setItem(PALETTE_STORAGE_KEY, selectedPaletteId);

  }, [selectedPaletteId, resolvedTheme]);

  const setSelectedPaletteId = useCallback((paletteId: string) => {
    const paletteExists = palettes.some(p => p.id === paletteId);
    if (paletteExists) {
      // console.log(`[PaletteProvider] Setting selected palette to: ${paletteId}`);
      setSelectedPaletteIdState(paletteId);
    } else {
      console.warn(`[PaletteProvider] Palette with id "${paletteId}" not found. Defaulting to ${DEFAULT_PALETTE_ID}`);
      setSelectedPaletteIdState(DEFAULT_PALETTE_ID);
    }
  }, []);

  return (
    <PaletteContext.Provider value={{ selectedPaletteId, setSelectedPaletteId, availablePalettes: palettes }}>
      {children}
    </PaletteContext.Provider>
  );
};

export const usePalette = (): PaletteContextType => {
  const context = useContext(PaletteContext);
  if (context === undefined) {
    throw new Error('usePalette must be used within a PaletteProvider');
  }
  return context;
};
