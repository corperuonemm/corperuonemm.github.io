
"use client";
import React, { useMemo, useEffect } from 'react';
import { Loader2, Save, Hash } from "lucide-react";
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from '@/components/ui/label';
import type { DepartamentoInfo } from '@/app/(authenticated)/facturacion-agua/page';
import { Separator } from '@/components/ui/separator';
import LecturaActualSection from './LecturaActualSection';
import LecturaAnteriorSection from './LecturaAnteriorSection';
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { cn } from '@/lib/utils';

interface FacturacionAguaFormProps {
  registeredDepartamentos: DepartamentoInfo[];
  isLoadingDepartamentos: boolean;
  selectedDepartamentoId: string | undefined;
  setSelectedDepartamentoId: (value: string | undefined) => void;
  currentDepartamento: DepartamentoInfo | undefined;

  meterReading: string;
  setMeterReading: (value: string) => void;
  previewUrl: string | null;
  setPreviewUrl: (url: string | null) => void;
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  fileInputCaptureRef: React.RefObject<HTMLInputElement>;
  handleRetakeOrReupload: () => void;

  showLecturaAnterior: boolean;
  setShowLecturaAnterior: (show: boolean) => void;
  meterReadingAnterior: string;
  setMeterReadingAnterior: (value: string) => void;
  previewUrlAnterior: string | null;
  setPreviewUrlAnterior: (url: string | null) => void;
  handleFileChangeAnterior: (event: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRefAnterior: React.RefObject<HTMLInputElement>;
  fileInputCaptureRefAnterior: React.RefObject<HTMLInputElement>;
  handleRetakeOrReuploadAnterior: () => void;
  handleDeletePhoto: (type: 'actual' | 'anterior') => void;
  fechaLecturaAnteriorSeleccionada: Date | undefined;
  setFechaLecturaAnteriorSeleccionada: (date: Date | undefined) => void;

  handleSubmitReading: () => void;
  isSubmitting: boolean;
  condominioNombre: string;
  condominioId: string | undefined;
  isFormularioHabilitado: boolean;
  isMobile: boolean;
  IndicadorLectura: React.ComponentType<{ estado: 'completo' | 'parcial' | 'pendiente'; tipo: 'actual' | 'anterior' }>;
  // New props for lifted state
  showUploadOptionsActual: boolean;
  setShowUploadOptionsActual: (show: boolean) => void;
  showUploadOptionsAnterior: boolean;
  setShowUploadOptionsAnterior: (show: boolean) => void;
}


const FacturacionAguaForm: React.FC<FacturacionAguaFormProps> = ({
  registeredDepartamentos,
  isLoadingDepartamentos,
  selectedDepartamentoId,
  setSelectedDepartamentoId,
  currentDepartamento,

  meterReading,
  setMeterReading,
  previewUrl,
  setPreviewUrl,
  handleFileChange,
  fileInputRef,
  fileInputCaptureRef,
  handleRetakeOrReupload,

  showLecturaAnterior,
  setShowLecturaAnterior,
  meterReadingAnterior,
  setMeterReadingAnterior,
  previewUrlAnterior,
  setPreviewUrlAnterior,
  handleFileChangeAnterior,
  fileInputRefAnterior,
  fileInputCaptureRefAnterior,
  handleRetakeOrReuploadAnterior,
  handleDeletePhoto,
  fechaLecturaAnteriorSeleccionada,
  setFechaLecturaAnteriorSeleccionada,

  handleSubmitReading,
  isSubmitting,
  condominioNombre,
  isFormularioHabilitado,
  isMobile,
  IndicadorLectura,
  // New props for lifted state
  showUploadOptionsActual,
  setShowUploadOptionsActual,
  showUploadOptionsAnterior,
  setShowUploadOptionsAnterior,
}) => {

  useEffect(() => {
    if (currentDepartamento) {
      setMeterReading(currentDepartamento.lectura_actual_contometro?.toString() || "");
      setPreviewUrl(currentDepartamento.url_foto_lectura_actual || null);

      if (currentDepartamento.lectura_anterior_contometro !== undefined && currentDepartamento.lectura_anterior_contometro !== null) {
        setMeterReadingAnterior(currentDepartamento.lectura_anterior_contometro.toString());
        setShowLecturaAnterior(true);
        setPreviewUrlAnterior(currentDepartamento.url_foto_lectura_anterior || null);
        setFechaLecturaAnteriorSeleccionada(currentDepartamento.fecha_lectura_anterior?.toDate() || undefined);
      } else {
        setMeterReadingAnterior("");
        setShowLecturaAnterior(false);
        setPreviewUrlAnterior(null);
        setFechaLecturaAnteriorSeleccionada(undefined);
      }
    } else {
      setMeterReading("");
      setPreviewUrl(null);
      setMeterReadingAnterior("");
      setShowLecturaAnterior(false);
      setPreviewUrlAnterior(null);
      setFechaLecturaAnteriorSeleccionada(undefined);
    }
  }, [currentDepartamento, setMeterReading, setPreviewUrl, setMeterReadingAnterior, setShowLecturaAnterior, setPreviewUrlAnterior, setFechaLecturaAnteriorSeleccionada]);


  const consumoCalculadoForm = useMemo(() => {
    if (!showLecturaAnterior || !meterReading.trim() || !meterReadingAnterior.trim()) {
      return "0.000";
    }
    const actual = parseFloat(meterReading);
    const anterior = parseFloat(meterReadingAnterior);

    if (isNaN(actual) || isNaN(anterior) || actual < anterior) {
      return "Inválido";
    }
    return (actual - anterior).toFixed(3);
  }, [meterReading, meterReadingAnterior, showLecturaAnterior]);

  const consumoRegistradoFirestore = useMemo(() => {
    if (!currentDepartamento || currentDepartamento.lectura_actual_contometro === undefined || currentDepartamento.lectura_anterior_contometro === undefined || currentDepartamento.lectura_actual_contometro === null || currentDepartamento.lectura_anterior_contometro === null) {
      return "0.000 m³";
    }
    const actual = Number(currentDepartamento.lectura_actual_contometro);
    const anterior = Number(currentDepartamento.lectura_anterior_contometro);

    if (isNaN(actual) || isNaN(anterior) || actual < anterior) {
      return "N/A";
    }
    return `${(actual - anterior).toFixed(3)} m³`;
  }, [currentDepartamento]);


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
              {registeredDepartamentos.map((depto) => {
                const uniqueId = `${depto.etapaId}-${depto.torreId}-${depto.id}`;
                return (
                  <SelectItem key={uniqueId} value={uniqueId}>
                    <div className="flex items-center gap-1.5">
                      <IndicadorLectura estado={depto.estadoLecturaAnterior} tipo="anterior" />
                      <IndicadorLectura estado={depto.estadoLecturaActual} tipo="actual" />
                      <span className="ml-1">{depto.nombreCompleto}</span>
                    </div>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-1 items-center">
            <span>Leyenda:</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full bg-green-500"/> Completo</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full bg-yellow-500"/> Parcial</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full bg-red-500"/> Pendiente</span>
            <span>(Triángulo: Anterior, Círculo: Actual)</span>
          </p>
        </div>

        {selectedDepartamentoId && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="space-y-2">
              <Label htmlFor="consumo-registrado-firestore" className="flex items-center gap-1">
                <Hash className="h-4 w-4 text-muted-foreground" />
                Consumo Registrado en BD (m³)
              </Label>
              <Input
                id="consumo-registrado-firestore"
                type="text"
                value={consumoRegistradoFirestore}
                readOnly
                className="bg-muted font-medium"
                disabled={isSubmitting}
              />
            </div>
            {showLecturaAnterior && (
                <div className="space-y-2">
                    <Label htmlFor="consumo-calculado-form" className="flex items-center gap-1">
                        <Hash className="h-4 w-4 text-muted-foreground" />
                        Consumo Calculado (Formulario Actual)
                    </Label>
                    <Input
                        id="consumo-calculado-form"
                        type="text"
                        value={`${consumoCalculadoForm} m³`}
                        readOnly
                        className="bg-muted font-medium"
                        disabled={isSubmitting}
                    />
                    {consumoCalculadoForm === "Inválido" && <p className="text-xs text-destructive mt-1">La lectura actual debe ser mayor o igual a la anterior.</p>}
                </div>
            )}
          </div>
        )}

        <LecturaActualSection
          meterReading={meterReading}
          setMeterReading={setMeterReading}
          previewUrl={previewUrl}
          handleFileChange={handleFileChange}
          fileInputRef={fileInputRef}
          fileInputCaptureRef={fileInputCaptureRef}
          handleRetakeOrReupload={handleRetakeOrReupload}
          handleDeletePhoto={handleDeletePhoto}
          isSubmitting={isSubmitting}
          isDepartamentoSelected={!!selectedDepartamentoId}
          isMobile={isMobile}
          showUploadOptions={showUploadOptionsActual}
          setShowUploadOptions={setShowUploadOptionsActual}
        />

        <div className="flex items-center space-x-2 py-3">
          <Switch
            id="toggle-lectura-anterior"
            checked={showLecturaAnterior}
            onCheckedChange={setShowLecturaAnterior}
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
              handleFileChangeAnterior={handleFileChangeAnterior}
              fileInputRefAnterior={fileInputRefAnterior}
              fileInputCaptureRefAnterior={fileInputCaptureRefAnterior}
              handleRetakeOrReuploadAnterior={handleRetakeOrReuploadAnterior}
              handleDeletePhoto={handleDeletePhoto}
              fechaLecturaAnteriorSeleccionada={fechaLecturaAnteriorSeleccionada}
              setFechaLecturaAnteriorSeleccionada={setFechaLecturaAnteriorSeleccionada}
              isSubmitting={isSubmitting}
              isDepartamentoSelected={!!selectedDepartamentoId}
              isMobile={isMobile}
              showUploadOptions={showUploadOptionsAnterior}
              setShowUploadOptions={setShowUploadOptionsAnterior}
            />
            {/* "Consumo Calculado" ya se movió arriba */}
          </>
        )}

        <Button
          type="submit"
          className="w-full mt-8"
          disabled={
            !selectedDepartamentoId ||
            (!meterReading.trim() && (!showLecturaAnterior || !meterReadingAnterior.trim())) ||
            isSubmitting ||
            !isFormularioHabilitado ||
            (showLecturaAnterior && consumoCalculadoForm === "Inválido") ||
            showUploadOptionsActual || // Disable save button if upload options are open
            showUploadOptionsAnterior // Disable save button if upload options are open
          }
        >
          {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          {isSubmitting ? "Guardando Lectura(s)..." : "Guardar Lectura(s)"}
        </Button>
      </form>
    </fieldset>
  );
};
export default FacturacionAguaForm;
