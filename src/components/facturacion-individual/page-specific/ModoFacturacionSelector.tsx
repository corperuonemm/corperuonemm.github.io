
"use client";

import type React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { FileText, Droplets } from "lucide-react";
import { cn } from '@/lib/utils';

interface ModoFacturacionSelectorProps {
  modoFacturacion: 'general' | 'agua';
  setModoFacturacion: (modo: 'general' | 'agua') => void;
}

const ModoFacturacionSelector: React.FC<ModoFacturacionSelectorProps> = ({ modoFacturacion, setModoFacturacion }) => {
  return (
    <Card className="shadow-lg w-full max-w-5xl rounded-2xl">
      <CardHeader className="p-4">
        <CardTitle className="text-lg">Seleccionar Tipo de Registro</CardTitle>
        <CardDescription className="text-sm">
          Elige si deseas registrar un concepto de gasto general o los datos del suministro de agua del condominio.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            className={cn(
              "flex items-center space-x-3 p-3 border rounded-2xl cursor-pointer transition-colors",
              modoFacturacion === 'general' ? "border-primary ring-2 ring-primary bg-primary/5" : "border-border hover:bg-muted/30"
            )}
            onClick={() => setModoFacturacion('general')}
            tabIndex={0}
            role="radio"
            aria-checked={modoFacturacion === 'general'}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setModoFacturacion('general'); }}
          >
            <Switch
              id="modo-general-switch"
              checked={modoFacturacion === 'general'}
              onCheckedChange={() => setModoFacturacion('general')}
              aria-labelledby="label-modo-general"
            />
            <Label htmlFor="modo-general-switch" id="label-modo-general" className="flex items-center gap-2 cursor-pointer text-sm font-medium flex-1">
              <FileText className="h-5 w-5 text-primary" /> Concepto General de Gasto
            </Label>
          </div>

          <div
            className={cn(
              "flex items-center space-x-3 p-3 border rounded-2xl cursor-pointer transition-colors",
              modoFacturacion === 'agua' ? "border-primary ring-2 ring-primary bg-primary/5" : "border-border hover:bg-muted/30"
            )}
            onClick={() => setModoFacturacion('agua')}
            tabIndex={0}
            role="radio"
            aria-checked={modoFacturacion === 'agua'}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setModoFacturacion('agua'); }}
          >
            <Switch
              id="modo-agua-switch"
              checked={modoFacturacion === 'agua'}
              onCheckedChange={() => setModoFacturacion('agua')}
              aria-labelledby="label-modo-agua"
            />
            <Label htmlFor="modo-agua-switch" id="label-modo-agua" className="flex items-center gap-2 cursor-pointer text-sm font-medium flex-1">
              <Droplets className="h-5 w-5 text-blue-500" /> Datos Recibo de Agua (Condominio)
            </Label>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default ModoFacturacionSelector;
