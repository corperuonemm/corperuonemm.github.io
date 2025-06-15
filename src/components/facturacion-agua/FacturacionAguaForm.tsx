
"use client";
import type React from 'react';
import { Loader2, Save } from "lucide-react"; 
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import type { DepartamentoInfo } from '@/app/(authenticated)/facturacion-agua/page';
import { Separator } from '@/components/ui/separator';
import LecturaActualSection from './LecturaActualSection'; 
import LecturaAnteriorSection from './LecturaAnteriorSection';
import { Switch } from "@/components/ui/switch";
import { cn } from '@/lib/utils';

interface FacturacionAguaFormProps {
  registeredDepartamentos: DepartamentoInfo[];
  isLoadingDepartamentos: boolean;
  selectedDepartamentoId: string | undefined;
  setSelectedDepartamentoId: (value: string | undefined) => void;
  
  // Props para lectura actual
  meterReading: string;
  setMeterReading: (value: string) => void;
  previewUrl: string | null;
  selectedFile: File | null;
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  isCameraActive: boolean;
  handleActivateCamera: () => void;
  hasCameraPermission: boolean | null;
  videoRef: React.RefObject<HTMLVideoElement>;
  handleTakePhoto: () => void;
  handleRetakeOrReupload: () => void;

  // Props para control de visibilidad y lectura anterior
  showLecturaAnterior: boolean;
  handleToggleLecturaAnterior: () => void;
  meterReadingAnterior: string;
  setMeterReadingAnterior: (value: string) => void;
  previewUrlAnterior: string | null;
  selectedFileAnterior: File | null;
  handleFileChangeAnterior: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRefAnterior: React.RefObject<HTMLInputElement>;
  handleRetakeOrReuploadAnterior: () => void;
  fechaLecturaAnteriorSeleccionada: Date | undefined;
  setFechaLecturaAnteriorSeleccionada: (date: Date | undefined) => void;
  
  handleSubmitReading: () => void;
  isSubmitting: boolean;
  condominioNombre: string;
  condominioId: string | undefined; 
  isFormularioHabilitado: boolean; // Nueva prop
}

const FacturacionAguaForm: React.FC<FacturacionAguaFormProps> = ({
  registeredDepartamentos,
  isLoadingDepartamentos,
  selectedDepartamentoId,
  setSelectedDepartamentoId,
  
  meterReading,
  setMeterReading,
  previewUrl,
  selectedFile,
  handleFileChange,
  fileInputRef,
  isCameraActive,
  handleActivateCamera,
  hasCameraPermission,
  videoRef,
  handleTakePhoto,
  handleRetakeOrReupload,

  showLecturaAnterior,
  handleToggleLecturaAnterior,
  meterReadingAnterior,
  setMeterReadingAnterior,
  previewUrlAnterior,
  selectedFileAnterior,
  handleFileChangeAnterior,
  fileInputRefAnterior,
  handleRetakeOrReuploadAnterior,
  fechaLecturaAnteriorSeleccionada,
  setFechaLecturaAnteriorSeleccionada,
  
  handleSubmitReading,
  isSubmitting,
  condominioNombre,
  isFormularioHabilitado,
}) => {
  return (
    <fieldset disabled={!isFormularioHabilitado}>
      <form 
        onSubmit={(e) => { e.preventDefault(); handleSubmitReading(); }} 
        className={cn("space-y-6 transition-opacity duration-300", {
          "opacity-100": isFormularioHabilitado,
          "opacity-60 pointer-events-none": !isFormularioHabilitado,
        })}
      >
        <div className="space-y-2">
          <Label htmlFor="departamento-select">Seleccionar Departamento en {condominioNombre}</Label>
          <Select
            value={selectedDepartamentoId}
            onValueChange={setSelectedDepartamentoId}
            disabled={isLoadingDepartamentos || registeredDepartamentos.length === 0 || !isFormularioHabilitado}
          >
            <SelectTrigger id="departamento-select">
              <SelectValue placeholder={isLoadingDepartamentos ? "Cargando..." : (registeredDepartamentos.length === 0 ? "No hay deptos." : "Seleccionar departamento")} />
            </SelectTrigger>
            <SelectContent>
              {registeredDepartamentos.map((depto) => (
                <SelectItem key={depto.id} value={depto.id}>
                  <div className="flex items-center">
                    {depto.tieneLecturaActual === true && (
                      <span className="mr-2 h-2 w-2 rounded-full bg-green-500 flex-shrink-0"></span>
                    )}
                    {depto.tieneLecturaActual === false && (
                      <span className="mr-2 h-2 w-2 rounded-full bg-red-500 flex-shrink-0"></span>
                    )}
                    {/* Opcional: Indicador para estado desconocido/no cargado */}
                    {/* {depto.tieneLecturaActual === undefined && (
                      <span className="mr-2 h-2 w-2 rounded-full bg-gray-300"></span>
                    )} */}
                    <span>{depto.nombreCompleto}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <LecturaActualSection
          meterReading={meterReading}
          setMeterReading={setMeterReading}
          previewUrl={previewUrl}
          selectedFile={selectedFile}
          handleFileChange={handleFileChange}
          fileInputRef={fileInputRef}
          isCameraActive={isCameraActive}
          handleActivateCamera={handleActivateCamera}
          hasCameraPermission={hasCameraPermission}
          videoRef={videoRef}
          handleTakePhoto={handleTakePhoto}
          handleRetakeOrReupload={handleRetakeOrReupload}
          isSubmitting={isSubmitting}
          isDepartamentoSelected={!!selectedDepartamentoId}
        />

        <div className="flex items-center space-x-2 py-3">
          <Switch
            id="toggle-lectura-anterior"
            checked={showLecturaAnterior}
            onCheckedChange={handleToggleLecturaAnterior}
            disabled={!selectedDepartamentoId || isSubmitting || !isFormularioHabilitado}
          />
          <Label htmlFor="toggle-lectura-anterior" className="text-sm">
            {showLecturaAnterior ? "Ocultar Lectura Anterior" : "Registrar Lectura Anterior (Opcional)"}
          </Label>
        </div>

        {showLecturaAnterior && (
          <>
            <Separator />
            <LecturaAnteriorSection
              meterReadingAnterior={meterReadingAnterior}
              setMeterReadingAnterior={setMeterReadingAnterior}
              previewUrlAnterior={previewUrlAnterior}
              selectedFileAnterior={selectedFileAnterior}
              handleFileChangeAnterior={handleFileChangeAnterior}
              fileInputRefAnterior={fileInputRefAnterior}
              handleRetakeOrReuploadAnterior={handleRetakeOrReuploadAnterior}
              fechaLecturaAnteriorSeleccionada={fechaLecturaAnteriorSeleccionada}
              setFechaLecturaAnteriorSeleccionada={setFechaLecturaAnteriorSeleccionada}
              isSubmitting={isSubmitting}
              isDepartamentoSelected={!!selectedDepartamentoId}
            />
          </>
        )}
        
        <Button 
          type="submit" 
          className="w-full mt-8" 
          disabled={!selectedDepartamentoId || (!meterReading.trim() && (!showLecturaAnterior || !meterReadingAnterior.trim())) || isSubmitting || !isFormularioHabilitado}
        >
          {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          {isSubmitting ? "Guardando Lectura(s)..." : "Guardar Lectura(s)"}
        </Button>
      </form>
    </fieldset>
  );
};
export default FacturacionAguaForm;

