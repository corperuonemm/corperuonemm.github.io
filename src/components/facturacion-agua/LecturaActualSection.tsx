
"use client";
import type React from 'react';
import { Camera, Upload, RotateCcw, XCircle } from "lucide-react";
import { Button } from '@/components/ui/button';
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface LecturaActualSectionProps {
  meterReading: string;
  setMeterReading: (value: string) => void;
  previewUrl: string | null;
  // selectedFile: File | null; // selectedFile prop is not directly used in JSX, but handleFileChange and fileInputRef cover its interaction
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  isCameraActive: boolean;
  handleActivateCamera: () => void;
  hasCameraPermission: boolean | null;
  videoRef: React.RefObject<HTMLVideoElement>;
  handleTakePhoto: () => void;
  handleRetakeOrReupload: () => void;
  isSubmitting: boolean;
  isDepartamentoSelected: boolean;
}

const LecturaActualSection: React.FC<LecturaActualSectionProps> = ({
  meterReading,
  setMeterReading,
  previewUrl,
  // selectedFile,
  handleFileChange,
  fileInputRef,
  isCameraActive,
  handleActivateCamera,
  hasCameraPermission,
  videoRef,
  handleTakePhoto,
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
        {!previewUrl && !isCameraActive && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={isSubmitting || !isDepartamentoSelected}>
              <Upload className="mr-2 h-4 w-4" /> Subir Foto Actual
            </Button>
            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
            
            <Button type="button" variant="outline" onClick={handleActivateCamera} disabled={isSubmitting || hasCameraPermission === false || !isDepartamentoSelected}>
              <Camera className="mr-2 h-4 w-4" /> Abrir Cámara (Actual)
            </Button>
          </div>
        )}

        {hasCameraPermission === false && !isCameraActive && (
          <Alert variant="destructive" className="mt-2 rounded-xl">
              <AlertTitle>Acceso a Cámara Denegado</AlertTitle>
              <AlertDescription>
                No se pudo acceder a la cámara. Verifica los permisos.
              </AlertDescription>
            </Alert>
        )}

        {isCameraActive && (
          <div className="space-y-3">
            <div className="relative w-full aspect-video bg-muted rounded-2xl overflow-hidden border">
              <video 
                ref={videoRef} 
                className="w-full h-full object-cover" 
                autoPlay 
                muted 
                playsInline // Added playsInline attribute
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button type="button" onClick={handleTakePhoto} className="flex-1" disabled={isSubmitting}>
                <Camera className="mr-2 h-4 w-4" /> Capturar Foto Actual
              </Button>
              <Button type="button" variant="outline" onClick={() => { 
                  if (videoRef.current?.srcObject) {
                    const stream = videoRef.current.srcObject as MediaStream;
                    stream.getTracks().forEach(track => track.stop());
                    (videoRef.current as any).srcObject = null; // Type assertion for srcObject
                  }
                  handleRetakeOrReupload(); // Ensure this function also resets camera state if needed
                }} className="flex-1" disabled={isSubmitting}>
                <XCircle className="mr-2 h-4 w-4" /> Cancelar Cámara
              </Button>
            </div>
          </div>
        )}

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

