
"use client";

import type React from 'react';
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { VenetianMask } from "lucide-react";
import type { Palette } from '@/contexts/PaletteContext'; // Assuming ColorTheme is also exported or defined here
import type { ColorTheme } from '@/contexts/PaletteContext';

interface PaletteSelectorProps {
  selectedPaletteId: string;
  setSelectedPaletteId: (paletteId: string) => void;
  availablePalettes: Palette[];
}

const getColorValue = (theme: Partial<ColorTheme>, colorKey: keyof ColorTheme, fallback: string): string => {
  return theme[colorKey] || fallback;
};

const PaletteSelector: React.FC<PaletteSelectorProps> = ({
  selectedPaletteId,
  setSelectedPaletteId,
  availablePalettes,
}) => {
  const defaultLightColors: ColorTheme = { 
    primary: '222.2 47.4% 11.2%', primaryForeground: '210 40% 98%',
    accent: '210 40% 96.1%', accentForeground: '222.2 47.4% 11.2%',
    background: '0 0% 100%', foreground: '222.2 84% 4.9%',
    secondary: '210 40% 96.1%', secondaryForeground: '222.2 47.4% 11.2%',
    muted: '210 40% 96.1%', mutedForeground: '215.4 16.3% 46.9%',
    destructive: '0 84.2% 60.2%', destructiveForeground: '210 40% 98%',
    card: '0 0% 100%', cardForeground: '222.2 84% 4.9%',
    popover: '0 0% 100%', popoverForeground: '222.2 84% 4.9%',
    border: '214.3 31.8% 91.4%', input: '214.3 31.8% 91.4%', ring: '222.2 84% 4.9%',
    sidebarBackground: '0 0% 98%', sidebarForeground: '240 5.3% 26.1%',
    sidebarPrimary: '240 5.9% 10%', sidebarPrimaryForeground: '0 0% 98%',
    sidebarAccent: '240 4.8% 95.9%', sidebarAccentForeground: '240 5.9% 10%',
    sidebarBorder: '220 13% 91%', sidebarRing: '217.2 91.2% 59.8%',
  };

  return (
    <div className="space-y-3">
      <Label className="text-base font-semibold text-foreground">Paleta de Colores</Label>
      <RadioGroup
        value={selectedPaletteId}
        onValueChange={setSelectedPaletteId}
        className="space-y-2"
      >
        {availablePalettes.map((palette: Palette) => {
          const lightTheme = { ...defaultLightColors, ...palette.light };
          return (
            <Label
              key={palette.id}
              htmlFor={`palette-${palette.id}`}
              className={`flex items-center space-x-3 p-3 cursor-pointer border-2 rounded-md transition-colors
                ${selectedPaletteId === palette.id ? 'border-primary bg-primary/10' : 'border-muted hover:border-border hover:bg-muted/50'}`}
            >
              <RadioGroupItem value={palette.id} id={`palette-${palette.id}`} />
              <VenetianMask className="h-5 w-5 text-muted-foreground flex-shrink-0" />
              <span className="font-medium text-foreground flex-1">{palette.name}</span>
              <div className="ml-auto flex items-center gap-1.5 flex-shrink-0">
                {[
                  getColorValue(lightTheme, 'background', defaultLightColors.background),
                  getColorValue(lightTheme, 'foreground', defaultLightColors.foreground),
                  getColorValue(lightTheme, 'primary', defaultLightColors.primary),
                  getColorValue(lightTheme, 'accent', defaultLightColors.accent),
                ].map((colorValue, index) => (
                  <div
                    key={index}
                    className="h-4 w-4 rounded-full border border-border"
                    style={{ backgroundColor: `hsl(${colorValue})` }}
                    title={colorValue}
                  />
                ))}
              </div>
            </Label>
          );
        })}
      </RadioGroup>
    </div>
  );
};

export default PaletteSelector;
