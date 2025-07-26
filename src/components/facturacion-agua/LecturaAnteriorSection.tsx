
"use client";
import React, { useState } from 'react';
import { Camera, Upload, RotateCcw, CalendarIcon, Trash2, XCircle } from "lucide-react";
import { Button } from '@/components/ui/button';
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface LecturaAnteriorSectionProps {
  meterReadingAnterior: string;
  setMeterReadingAnterior: (value: string) => void;
  previewUrlAnterior: string | null;
  handleFileChangeAnterior: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRefAnterior: React.RefObject<HTMLInputElement>;
  fileInputCaptureRefAnterior: React.RefObject<HTMLInputElement>;
  handleRetakeOrReuploadAnterior: () => void;
  handleDeletePhoto: (type: 'actual' | 'anterior') => void;
  fechaLecturaAnteriorSeleccionada: Date | undefined;
  setFechaLecturaAnteriorSeleccionada: (date: Date | undefined) => void;
  isSubmitting: boolean;
  isDepartamentoSelected: boolean;
  isMobile: boolean;
  showUploadOptions: boolean;
  setShowUploadOptions: (show: boolean) => void;
}

const LecturaAnteriorSection: React.FC<LecturaAnteriorSectionProps> = ({
  meterReadingAnterior,
  setMeterReadingAnterior,
  previewUrlAnterior,
  handleFileChangeAnterior,
  fileInputRefAnterior,
  fileInputCaptureRefAnterior,
  handleRetakeOrReuploadAnterior,
  handleDeletePhoto,
  fechaLecturaAnteriorSeleccionada,
  setFechaLecturaAnteriorSeleccionada,
  isSubmitting,
  isDepartamentoSelected,
  isMobile,
  showUploadOptions,
  setShowUploadOptions,
}) => {
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

  const handleShowOptions = () => {
    handleRetakeOrReuploadAnterior(); // Clear local file selection
    setShowUploadOptions(true);
  };
  
  const handleCancel = () => {
    setShowUploadOptions(false);
  };


  return (
    <div className="space-y-4 p-4 border rounded-2xl">
      <h3 className="text-lg font-semibold text-primary">Lectura Anterior (Opcional)</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="meter-reading-anterior">Lectura del Contómetro (m³)</Label>
          <Input
            id="meter-reading-anterior"
            type="number"
            step="0.001"
            placeholder="Ej: 110.200"
            value={meterReadingAnterior}
            onChange={(e) => setMeterReadingAnterior(e.target.value)}
            disabled={!isDepartamentoSelected || isSubmitting}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="fecha-lectura-anterior">Fecha Lectura Anterior</Label>
          <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
            <PopoverTrigger asChild>
              <Button
                id="fecha-lectura-anterior"
                variant={"outline"}
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !fechaLecturaAnteriorSeleccionada && "text-muted-foreground"
                )}
                disabled={!isDepartamentoSelected || isSubmitting}
                onClick={() => setIsDatePickerOpen(true)}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {fechaLecturaAnteriorSeleccionada ? format(fechaLecturaAnteriorSeleccionada, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar
                mode="single"
                selected={fechaLecturaAnteriorSeleccionada}
                onSelect={(date) => {
                  setFechaLecturaAnteriorSeleccionada(date);
                  setIsDatePickerOpen(false);
                }}
                initialFocus
                disabled={(date) => date > new Date() || date < new Date("1900-01-01")}
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="space-y-2">
        <Label>Foto del Medidor (Anterior)</Label>
        {!previewUrlAnterior && !showUploadOptions && (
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
              onClick={() => { fileInputCaptureRefAnterior.current?.click(); setShowUploadOptions(false); }}
              disabled={!isMobile || isSubmitting || !isDepartamentoSelected}
              className="w-full"
            >
              <Camera className="mr-2 h-4 w-4" /> Tomar Foto
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => { fileInputRefAnterior.current?.click(); setShowUploadOptions(false); }}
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
          ref={fileInputCaptureRefAnterior}
          onChange={handleFileChangeAnterior}
          accept="image/*"
          capture="environment"
          style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}
        />
        <input
          type="file"
          ref={fileInputRefAnterior}
          onChange={handleFileChangeAnterior}
          accept="image/*"
          style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', overflow: 'hidden' }}
        />

        {previewUrlAnterior && !showUploadOptions && (
          <div className="space-y-3 mt-2">
            <p className="text-sm font-medium">Vista Previa (Anterior):</p>
            <div className="relative w-full max-w-md mx-auto aspect-video bg-muted rounded-2xl overflow-hidden border">
              <img src={previewUrlAnterior} alt="Vista previa del medidor anterior" className="w-full h-full object-contain" />
            </div>
             <div className="flex flex-col sm:flex-row gap-2">
                <Button type="button" variant="outline" onClick={handleShowOptions} className="flex-1" disabled={isSubmitting}>
                    <RotateCcw className="mr-2 h-4 w-4" /> Tomar/Subir Otra
                </Button>
                 <Button type="button" variant="destructive" onClick={() => handleDeletePhoto('anterior')} className="flex-1" disabled={isSubmitting}>
                    <Trash2 className="mr-2 h-4 w-4" /> Eliminar Foto
                </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LecturaAnteriorSection;
