
"use client";
import type React from 'react';
import { Camera, Upload, RotateCcw } from "lucide-react";
import { Button } from '@/components/ui/button';
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface LecturaActualSectionProps {
  meterReading: string;
  setMeterReading: (value: string) => void;
  previewUrl: string | null;
  selectedFile: File | null; 
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  handleRetakeOrReupload: () => void;
  isSubmitting: boolean;
  isDepartamentoSelected: boolean;
}

const LecturaActualSection: React.FC<LecturaActualSectionProps> = ({
  meterReading,
  setMeterReading,
  previewUrl,
  handleFileChange,
  fileInputRef,
  handleRetakeOrReupload,
  isSubmitting,
  isDepartamentoSelected,
}) => {
  return (
    <div className="space-y-4 p-4 border rounded-2xl">
      <h3 className="text-lg font-semibold text-primary">Lectura Actual</h3>
      <div className="space-y-2">
        <Label htmlFor="meter-reading">Lectura del Contómetro (m³)</Label>
        <Input
          id="meter-reading"
          type="number"
          step="0.001"
          placeholder="Ej: 123.456"
          value={meterReading}
          onChange={(e) => setMeterReading(e.target.value)}
          disabled={!isDepartamentoSelected || isSubmitting}
        />
      </div>
      <div className="space-y-2">
        <Label>Foto del Medidor (Actual)</Label>
        {!previewUrl && (
          <Button 
            type="button" 
            variant="outline" 
            onClick={() => fileInputRef.current?.click()} 
            disabled={isSubmitting || !isDepartamentoSelected}
            className="w-full"
          >
            <Upload className="mr-2 h-4 w-4" /> Subir o Tomar Foto (Actual)
          </Button>
        )}
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          accept="image/*" 
          capture="environment" // Para preferir la cámara trasera en móviles
          className="hidden" 
        />
        
        {previewUrl && (
          <div className="space-y-3">
            <p className="text-sm font-medium">Vista Previa (Actual):</p>
            <div className="relative w-full max-w-md mx-auto aspect-video bg-muted rounded-2xl overflow-hidden border">
              <img src={previewUrl} alt="Vista previa del medidor actual" className="w-full h-full object-contain" />
            </div>
            <Button type="button" variant="outline" onClick={handleRetakeOrReupload} className="w-full" disabled={isSubmitting}>
              <RotateCcw className="mr-2 h-4 w-4" /> Tomar/Subir Otra (Actual)
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default LecturaActualSection;
