
"use client";
import type React from 'react';
import { Loader2, Save } from "lucide-react"; 
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from '@/components/ui/label';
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
  isFormularioHabilitado: boolean; 
}

const IndicadorLectura: React.FC<{ tieneLectura?: boolean; tipo: 'actual' | 'anterior' }> = ({ tieneLectura, tipo }) => {
  const colorClass = tieneLectura ? 'bg-green-500' : 'bg-red-500';
  const triangleBorderColor = tieneLectura ? '#22c55e' : '#ef4444';

  if (tipo === 'actual') {
    return <span className={cn("h-2 w-2 rounded-full flex-shrink-0", colorClass)} />;
  } else { // anterior
    return <span style={{ width: 0, height: 0, borderLeft: '4px solid transparent', borderRight: '4px solid transparent', borderBottom: `7px solid ${triangleBorderColor}` }} className="inline-block flex-shrink-0" />;
  }
};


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
                  <div className="flex items-center gap-1.5"> {/* Added gap for spacing between indicators */}
                    <IndicadorLectura tieneLectura={depto.tieneLecturaAnterior} tipo="anterior" />
                    <IndicadorLectura tieneLectura={depto.tieneLecturaActual} tipo="actual" />
                    <span className="ml-1">{depto.nombreCompleto}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
           <p className="text-xs text-muted-foreground mt-1">
            Leyenda:
            <span style={{ width: 0, height: 0, borderLeft: '3px solid transparent', borderRight: '3px solid transparent', borderBottom: '5px solid #22c55e' }} className="inline-block mx-0.5" />
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-green-500 mr-1 align-middle" />
             Registrada.
            <span style={{ width: 0, height: 0, borderLeft: '3px solid transparent', borderRight: '3px solid transparent', borderBottom: '5px solid #ef4444' }} className="inline-block ml-2 mx-0.5" />
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500 mr-1 align-middle" />
             Pendiente. (Triángulo: Anterior, Círculo: Actual)
          </p>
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

    