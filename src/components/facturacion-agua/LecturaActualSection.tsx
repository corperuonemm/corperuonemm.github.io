
"use client";
import React from 'react';
import { Camera, Upload, RotateCcw, Trash2, XCircle } from "lucide-react";
import { Button } from '@/components/ui/button';
import { Label } from "@/components/ui/label";

interface LecturaActualSectionProps {
  meterReading: string;
  setMeterReading: (value: string) => void;
  previewUrl: string | null;
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  fileInputCaptureRef: React.RefObject<HTMLInputElement>;
  handleRetakeOrReupload: () => void;
  handleDeletePhoto: (type: 'actual' | 'anterior') => void;
  isSubmitting: boolean;
  isDepartamentoSelected: boolean;
  isMobile: boolean;
  showUploadOptions: boolean;
  setShowUploadOptions: (show: boolean) => void;
}

const LecturaActualSection: React.FC<LecturaActualSectionProps> = ({
  meterReading,
  setMeterReading,
  previewUrl,
  handleFileChange,
  fileInputRef,
  fileInputCaptureRef,
  handleRetakeOrReupload,
  handleDeletePhoto,
  isSubmitting,
  isDepartamentoSelected,
  isMobile,
  showUploadOptions,
  setShowUploadOptions,
}) => {
  const handleShowOptions = () => {
    handleRetakeOrReupload(); // Clear local file selection
    setShowUploadOptions(true);
  };
  
  const handleCancel = () => {
    setShowUploadOptions(false);
  };


  return (
    <div className="space-y-4 p-4 border rounded-2xl">
      <h3 className="text-lg font-semibold text-primary">Lectura Actual</h3>
      <div className="space-y-2">
        <Label htmlFor="meter-reading">Lectura del Contómetro (m³)</Label>
        <input
          id="meter-reading"
          type="number"
          step="0.001"
          placeholder="Ej: 123.456"
          value={meterReading}
          onChange={(e) => setMeterReading(e.target.value)}
          disabled={!isDepartamentoSelected || isSubmitting}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
        />
      </div>
      <div className="space-y-2">
        <Label>Foto del Medidor (Actual)</Label>
        {(!previewUrl && !showUploadOptions) && (
           <Button
              type="button"
              variant="outline"
              onClick={handleShowOptions}
              disabled={isSubmitting || !isDepartamentoSelected}
              className="w-full"
            >
              <Camera className="mr-2 h-4 w-4" /> Tomar / Subir Foto
            </Button>
        )}
        
        {showUploadOptions && (
           <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => { fileInputCaptureRef.current?.click(); setShowUploadOptions(false); }}
              disabled={!isMobile || isSubmitting || !isDepartamentoSelected}
              className="w-full"
            >
              <Camera className="mr-2 h-4 w-4" /> Tomar Foto
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => { fileInputRef.current?.click(); setShowUploadOptions(false); }}
              disabled={isSubmitting || !isDepartamentoSelected}
              className="w-full"
            >
              <Upload className="mr-2 h-4 w-4" /> Subir Foto
            </Button>
             <Button
                type="button"
                variant="destructive"
                onClick={handleCancel}
                className="w-full sm:col-span-2"
              >
                <XCircle className="mr-2 h-4 w-4" /> Cancelar
              </Button>
          </div>
        )}

        <input
          type="file"
          ref={fileInputCaptureRef}
          onChange={handleFileChange}
          accept="image/*"
          capture="environment"
          style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}
        />
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/*"
          style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}
        />

        {previewUrl && !showUploadOptions && (
          <div className="space-y-3">
            <p className="text-sm font-medium">Vista Previa (Actual):</p>
            <div className="relative w-full max-w-md mx-auto aspect-video bg-muted rounded-2xl overflow-hidden border">
              <img src={previewUrl} alt="Vista previa del medidor actual" className="w-full h-full object-contain" />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
                <Button type="button" variant="outline" onClick={handleShowOptions} className="flex-1" disabled={isSubmitting}>
                    <RotateCcw className="mr-2 h-4 w-4" /> Tomar/Subir Otra
                </Button>
                <Button type="button" variant="destructive" onClick={() => handleDeletePhoto('actual')} className="flex-1" disabled={isSubmitting}>
                    <Trash2 className="mr-2 h-4 w-4" /> Eliminar Foto
                </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LecturaActualSection;
