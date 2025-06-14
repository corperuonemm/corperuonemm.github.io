
"use client";

import type React from 'react';
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";

interface SidebarWidthSettingsProps {
  tempExpandedWidthPx: number;
  setTempExpandedWidthPx: (value: number) => void;
  tempCollapsedWidthPx: number;
  setTempCollapsedWidthPx: (value: number) => void;
  pxToRem: (px: number) => string;
}

const SidebarWidthSettings: React.FC<SidebarWidthSettingsProps> = ({
  tempExpandedWidthPx,
  setTempExpandedWidthPx,
  tempCollapsedWidthPx,
  setTempCollapsedWidthPx,
  pxToRem,
}) => {
  return (
    <div className="space-y-2 pt-4 border-t">
      <Label className="text-base font-semibold text-foreground">Ancho de Barra Lateral</Label>
      <div className="space-y-1">
        <Label htmlFor="sidebar-expanded-width" className="text-sm">Expandida: {pxToRem(tempExpandedWidthPx)}</Label>
        <div className="flex items-center gap-2">
          <Slider
            id="sidebar-expanded-width"
            min={200} max={480} step={8} 
            value={[tempExpandedWidthPx]}
            onValueChange={(value) => setTempExpandedWidthPx(value[0])}
            className="flex-1"
          />
          <Input type="number" value={tempExpandedWidthPx} onChange={(e) => setTempExpandedWidthPx(Number(e.target.value))} className="w-20 h-8 text-sm" min={200} max={480} />
          <span className="text-xs text-muted-foreground">px</span>
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="sidebar-collapsed-width" className="text-sm">Colapsada: {pxToRem(tempCollapsedWidthPx)}</Label>
        <div className="flex items-center gap-2">
          <Slider
            id="sidebar-collapsed-width"
            min={56} max={96} step={4}
            value={[tempCollapsedWidthPx]}
            onValueChange={(value) => setTempCollapsedWidthPx(value[0])}
            className="flex-1"
          />
          <Input type="number" value={tempCollapsedWidthPx} onChange={(e) => setTempCollapsedWidthPx(Number(e.target.value))} className="w-20 h-8 text-sm" min={56} max={96} />
          <span className="text-xs text-muted-foreground">px</span>
        </div>
      </div>
    </div>
  );
};

export default SidebarWidthSettings;
